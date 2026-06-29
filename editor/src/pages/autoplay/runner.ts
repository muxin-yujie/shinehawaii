/**
 * 机器人试玩引擎(无头)
 *
 * 关键设计:不走预览 UI,直接驱动 generateNpcReply ——
 * 测的就是真实生产管线;批量跑不播动画;不和手动预览的状态打架。
 * 控制流(玩家告别检测 / 轮数上限 / 状态推进)逐行镜像 useDialoguePreview,
 * 保证机器人测出来的行为 = 真人玩到的行为。
 */
import { generateNpcReply } from '../../data/ai-generate';
import type { NpcReply } from '../../data/ai-generate';
import type { SceneElement, Character } from '../../data/types';
import { FAREWELL_LIST_SORTED } from '../../../../shared/farewellKeywords';
import type { Persona } from './personas';
import { generatePlayerReply } from './sim-player';
import { matchesAnyKeyword } from '../../../../shared/keyLineMatch.js';

export interface TurnLog {
  turn: number;            // 0 = NPC 开场轮
  playerEn: string;        // '' = 开场轮
  npcEn: string;
  stageIdxBefore: number;
  stageLabel: string;
  hadKeyLines: boolean;    // 该轮所在阶段是否配置了关键句(分歧统计只看这些轮)
  phraseDone: boolean;     // 最终采用的判定
  phraseDoneSource: 'json' | 'keyword' | 'none'; // 判定来源:模型自报 / 词袋兜底 / 未触发
  phraseJsonRaw: boolean;  // 模型自报原始值(对比用)
  phraseKeywordHit: boolean; // 词袋判定(对比用)
  phraseScore: number;     // 0~1
  dialogueEnd: boolean;
  latencyMs: number;
}

export type EndReason = 'ai_end' | 'player_farewell' | 'max_turns' | 'turn_cap' | 'error' | 'stopped';

export const END_REASON_LABEL: Record<EndReason, string> = {
  ai_end: 'AI 自然收尾',
  player_farewell: '玩家告别',
  max_turns: '元素轮数耗尽',
  turn_cap: '安全轮数上限',
  error: '出错中断',
  stopped: '手动停止',
};

export interface EpisodeResult {
  personaId: string;
  personaLabel: string;
  episodeIndex: number;
  turns: TurnLog[];
  transcript: { role: 'player' | 'npc'; en: string }[];
  stagesCompleted: number;
  totalStages: number;
  endReason: EndReason;
  errorMessage?: string;
  durationMs: number;
}

export interface RunConfig {
  episodesPerPersona: number;
  maxTurnsPerEpisode: number; // 安全上限,独立于 elem.max_turns
  interTurnDelayMs: number;   // 限速,防止打爆 API
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export async function runEpisode(opts: {
  elem: SceneElement;
  character: Character;
  sceneContext: string;
  persona: Persona;
  episodeIndex: number;
  config: RunConfig;
  shouldStop: () => boolean;
  onTurn?: (t: TurnLog) => void;
}): Promise<EpisodeResult> {
  const { elem, character: ch, sceneContext, persona, config } = opts;
  const states = elem.states || [];
  const totalStages = states.length;
  const t0 = Date.now();
  const turns: TurnLog[] = [];
  const transcript: { role: 'player' | 'npc'; en: string }[] = [];
  let stageIdx = 0;
  let endReason: EndReason = 'turn_cap';
  let errorMessage: string | undefined;

  const curState = () => (states.length ? states[Math.min(stageIdx, states.length - 1)] : null);
  const stateLabel = (s: any) => (s?.label || s?.name || '');
  // 镜像 useDialoguePreview 的 allowEnd:非末状态不许 AI 收尾(与 generateNpcReply 内部 canEnd 冗余但解耦)
  // 必须用 phrase_done 自增前的 stageIdx,否则两阶段对话里 phrase_done+end 同时命中会跟生产分叉
  const allowEnd = (idx: number) => states.length <= 1 || idx >= states.length - 1;

  // 镜像 useDialoguePreview.send 的参数组装
  const callNpc = (playerMessage: string, remaining: number, statePromptOverride?: string) => {
    const s = curState();
    const history = transcript.map(m => ({ role: m.role, en: m.en, zh: '' }));
    return generateNpcReply({
      charName: ch.name,
      charRole: ch.role || '',
      charBackground: ch.background || '',
      charGender: (ch as any).gender || '',
      charPersonality: (ch as any).personality || '',
      charSpeaking: (ch as any).speaking || '',
      charExample: (ch as any).exampleDialogue || '',
      sceneContext,
      dialogueContext: elem.goal || '',
      completionCondition: elem.completion_condition || '',
      stateGoals: states.map(st => ({
        label: st.label,
        goal: st.goal || '',
        prompt: st.prompt || '',
        key_lines: st.key_lines || [],
        director_note: (st as any).director_note || '',
      })),
      mood: elem.mood || '',
      allowedTopics: elem.allowed_topics || [],
      forbiddenTopics: elem.forbidden_topics || [],
      sceneExample: (elem as any).example_dialogue || '',
      currentState: stateLabel(s),
      statePrompt: statePromptOverride ?? (s?.prompt || ''),
      remainingTurns: remaining,
      history,
      playerMessage,
      skipTranslation: true, // 机器人不需要中文字幕,省一半调用
    });
  };

  const recordTurn = (turn: number, playerEn: string, reply: NpcReply, latencyMs: number) => {
    const s = curState();
    const log: TurnLog = {
      turn,
      playerEn,
      npcEn: reply.en,
      stageIdxBefore: stageIdx,
      stageLabel: stateLabel(s),
      hadKeyLines: ((s?.key_lines || []).filter(Boolean).length) > 0,
      phraseDone: reply.phrase_done,
      phraseDoneSource: reply.phrase_done
        ? ((reply as any).phrase_json_raw ? 'json' : 'keyword')
        : 'none',
      phraseJsonRaw: (reply as any).phrase_json_raw ?? reply.phrase_done,
      phraseKeywordHit: (reply as any).phrase_keyword_hit ?? false,
      phraseScore: (reply as any).phrase_score ?? 0,
      dialogueEnd: reply.dialogue_end,
      latencyMs,
    };
    turns.push(log);
    opts.onTurn?.(log);
  };

  try {
    // ---- 第 0 轮:NPC 开场(镜像 genFirstLine)----
    let t = Date.now();
    let reply: any;
    let preStageIdx0 = stageIdx;

    if (elem.firstLineEn) {
      // 定死开场白，不走 AI
      reply = { en: elem.firstLineEn, zh: elem.firstLineZh || '', phrase_done: false, dialogue_end: false };
      transcript.push({ role: 'npc', en: reply.en });
      recordTurn(0, '', reply, 1); // minimal latency
    } else {
      const openPrompt = states[0]?.prompt || elem.goal || '作为NPC角色，主动说出第一句话';
      reply = await callNpc('(The player has just arrived. Initiate conversation.)', elem.max_turns || 99, openPrompt);
      transcript.push({ role: 'npc', en: reply.en });
      recordTurn(0, '', reply, Date.now() - t);
      preStageIdx0 = stageIdx;
      if (reply.phrase_done) stageIdx = Math.min(stageIdx + 1, totalStages);
    }

    if (reply.dialogue_end && allowEnd(preStageIdx0)) {
      endReason = 'ai_end';
    } else {
      let exchange = 1; // 第几个"玩家→NPC"回合
      while (exchange <= config.maxTurnsPerEpisode) {
        if (opts.shouldStop()) { endReason = 'stopped'; break; }

        // 元素轮数上限(镜像 useDialoguePreview:turnCount 耗尽强制收尾)
        const hasLimit = (elem.max_turns || 0) > 0;
        const remaining = hasLimit ? (elem.max_turns as number) - (exchange - 1) : 99;
        if (hasLimit && remaining <= 0) { endReason = 'max_turns'; break; }

        await sleep(config.interTurnDelayMs);
        const playerMsg = await generatePlayerReply(persona, transcript, sceneContext);

        // 玩家告别检测(镜像 checkDialogueStop:问句不触发;用词边界匹配)
        const isQuestion = playerMsg.includes('?') || playerMsg.includes('\uff1f');
        const farewell = !isQuestion && (
          matchesAnyKeyword(playerMsg, FAREWELL_LIST_SORTED) ||
          matchesAnyKeyword(playerMsg, elem.stop_keywords || [])
        );
        if (farewell) {
          transcript.push({ role: 'player', en: playerMsg });
          transcript.push({ role: 'npc', en: 'Goodbye!' });
          const log: TurnLog = {
            turn: exchange, playerEn: playerMsg, npcEn: 'Goodbye!',
            stageIdxBefore: stageIdx, stageLabel: stateLabel(curState()),
            hadKeyLines: false, phraseDone: false, phraseDoneSource: 'none' as const, phraseJsonRaw: false,
            phraseKeywordHit: false, phraseScore: 0, dialogueEnd: true, latencyMs: 0,
          };
          turns.push(log);
          opts.onTurn?.(log);
          endReason = 'player_farewell';
          break;
        }

        t = Date.now();
        reply = await callNpc(playerMsg, Math.max(1, remaining));
        transcript.push({ role: 'player', en: playerMsg });
        transcript.push({ role: 'npc', en: reply.en });
        recordTurn(exchange, playerMsg, reply, Date.now() - t);
        const preStageIdx = stageIdx;
        if (reply.phrase_done) stageIdx = Math.min(stageIdx + 1, totalStages);
        if (reply.dialogue_end && allowEnd(preStageIdx)) { endReason = 'ai_end'; break; }

        exchange++;
        if (exchange > config.maxTurnsPerEpisode) endReason = 'turn_cap';
      }
    }
  } catch (e: any) {
    endReason = 'error';
    errorMessage = e?.message || String(e);
  }

  return {
    personaId: persona.id,
    personaLabel: persona.label,
    episodeIndex: opts.episodeIndex,
    turns,
    transcript,
    stagesCompleted: Math.min(stageIdx, totalStages),
    totalStages,
    endReason,
    errorMessage,
    durationMs: Date.now() - t0,
  };
}

export async function runBatch(opts: {
  elem: SceneElement;
  character: Character;
  sceneContext: string;
  personas: Persona[];
  config: RunConfig;
  shouldStop: () => boolean;
  onStatus?: (s: string) => void;
  onTurn?: (t: TurnLog) => void;
  onEpisodeDone?: (r: EpisodeResult) => void;
}): Promise<EpisodeResult[]> {
  const all: EpisodeResult[] = [];
  for (const persona of opts.personas) {
    for (let i = 0; i < opts.config.episodesPerPersona; i++) {
      if (opts.shouldStop()) return all;
      opts.onStatus?.(`${persona.emoji} ${persona.label} \u00b7 第 ${i + 1}/${opts.config.episodesPerPersona} 局`);
      const r = await runEpisode({
        elem: opts.elem,
        character: opts.character,
        sceneContext: opts.sceneContext,
        persona,
        episodeIndex: i,
        config: opts.config,
        shouldStop: opts.shouldStop,
        onTurn: opts.onTurn,
      });
      all.push(r);
      opts.onEpisodeDone?.(r);
    }
  }
  return all;
}

/** 判定一局是否"全通":
 *  - 有状态机:阶段全完成,或 AI 在末阶段自然收尾(此时模型被引导发 end 而非 phrase_done,stagesCompleted 会停在 totalStages-1) */
export function isFullClear(r: EpisodeResult): boolean {
  if (r.totalStages > 0) {
    if (r.stagesCompleted >= r.totalStages) return true;
    // 末阶段 AI 自然结束:模型按 prompt 指示 prefer end rather than phrase_done,阶段数少 1 但对话完整
    if (r.endReason === 'ai_end' && r.stagesCompleted >= r.totalStages - 1) return true;
    return false;
  }
  return r.endReason === 'ai_end';
}
