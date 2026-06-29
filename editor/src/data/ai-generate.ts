/**
 * editor/src/data/ai-generate.ts
 * ──────────────────────────────────────────────────────────────────────────
 * 编辑器端 AI 对话生成 — localStorage 读配置 + 浏览器 fetch 发请求。
 * 核心管线在 shared/aiPipeline.js，这里只提供 I/O 原语 + 编辑器专属函数。
 */

import { createAiPipeline, AiError, NPC_LANGUAGE_RULES } from '../../../shared/aiPipeline.js';

// ═══════════════════════════ Types ═══════════════════════════

export interface ApiConfig {
  endpoint: string;
  apiKey: string;
  model: string;
  translationModel?: string;
  planningModel?: string;
}

export interface NpcReply {
  en: string;
  zh: string;
  action_zh: string;
  stage_done: boolean;
  dialogue_end: boolean;
  phrase_done: boolean;
  phrase_json_raw?: boolean;
  phrase_keyword_hit?: boolean;
  phrase_score?: number;
  slots?: Record<string, string>;
  proposed_action?: string | null;
}

// ═══════════════════════════ Config (localStorage) ═══════════════════════════

const STORAGE_KEY = 'languagetour_api_config';

function encode(s: string): string {
  try { return btoa(s); } catch { return s; }
}
function decode(s: string): string {
  try { return atob(s); } catch { return s; }
}

function getApiConfig(): ApiConfig {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) throw new AiError('no_config', '请先在 ⚙️ API 设置中配置 API Key');
  const cfg = JSON.parse(raw) as ApiConfig;
  if (cfg.apiKey) cfg.apiKey = decode(cfg.apiKey);
  return cfg;
}

export { getApiConfig };

export function saveApiConfig(cfg: ApiConfig) {
  const safe = { ...cfg, apiKey: encode(cfg.apiKey) };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
}

// ═══════════════════════════ HTTP (browser fetch + AbortController) ═══════════════════════════

const DEFAULT_TIMEOUT = 60000;

async function fetchImpl(url: string, options: { method: string; headers: Record<string, string>; body: string }): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT);
  try {
    const res = await fetch(url, {
      method: options.method,
      headers: options.headers,
      body: options.body,
      signal: controller.signal,
    });
    return res;
  } catch (err: any) {
    if (err.name === 'AbortError') {
      throw new AiError('timeout', `AI 请求超时 (${DEFAULT_TIMEOUT / 1000}s)`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// ═══════════════════════════ Editor-specific prompt overrides ═══════════════════════════

const EDITOR_LANGUAGE_RULES = `# How to speak
- English ONLY in the [REPLY] block. Never write any Chinese in [REPLY].
- Guide the conversation to be fun, engaging, and natural. Make the player want to keep talking — be playful, curious, surprising. A good conversation feels like a ping-pong, not a lecture.
- ALWAYS pass the ball back. End with a question, a tease, or an unfinished thought. Never close with a complete, self-contained statement — leave something for the player to grab onto.
- React to what the player JUST said before moving on. If they said something interesting, dig into it. If they were vague, ask. Show you're listening.
- Don't dump information all at once. Hold something back. Let the player pull the story out of you — a secret half-revealed is better than a full answer.
- Vary your length by the beat. A sharp one-liner can pull harder than three smooth sentences. Don't pad.
- Always include at least one spoken line — never reply with only an action.
- Address the player directly as "you". NEVER use he/she/they/him/her to refer to the player — you are talking TO them, not ABOUT them.
- In the [ACTION] block, write 1-2 sentences in Chinese describing YOUR OWN (the NPC's) body language, facial expressions, and atmosphere — like a visual novel or galgame narration. Use third person for yourself (他/她 based on your character card's gender). Write vivid, natural descriptions. Do NOT write short action tags like "smiles" or "leans" — write full narrative sentences.
- If there's no notable action this turn, leave [ACTION] block blank.
- Set [DONE] to "yes" ONLY when you have spoken the target line this turn. Otherwise "no".
- Set [END] to "yes" ONLY when the conversation should wrap up naturally. Otherwise "no". Do NOT set both [DONE] and [END] to "yes" in the same reply.
- Do NOT guess or invent the player's name or gender.`;

function editorPlanSystemPrompt(charName: string, charLines: string): string {
  return `You are a theatre director running an immersive improv scene. The actor plays ${charName || 'an NPC'}. This is a GAME, not a lecture — every line must make the player want to hit the reply button.

${charLines}

The player just spoke. The actor needs to steer toward this target line: see the user message.

Give the actor a tactical direction that fuses character truth, emotional drive, and an irresistible hook into a concrete action.

Your direction must answer three questions in one breath:
- What does THIS specific character really feel right now? (given their personality + the player's last line — never generic)
- What inner need pulls them toward saying the target line? (the authentic emotional path, not a mechanical push)
- What move will make the player HAVE to respond? (a tease, a half-reveal, a challenging question, unexpected vulnerability, playful provocation — anything that creates pull)

Crucial:
- The hook is non-negotiable. Every direction MUST end with a concrete "pull" move that makes the next line impossible to ignore. If the scene goes flat, it's your fault.
- Prioritize fun, tension, surprise, or emotional heat. A conversation without friction or spark is a dead conversation.
- Talk directly to the actor. Use "you".
- No more than 100 words.
- Never write the target line or dialogue.`;
}

// ═══════════════════════════ Wire up shared pipeline ═══════════════════════════

const { generateNpcReply: _generateNpcReply, translateText: _translateText } = createAiPipeline({
  getConfig: getApiConfig,
  fetchImpl,
  languageRules: EDITOR_LANGUAGE_RULES,
  planSystemPrompt: editorPlanSystemPrompt,
  outputContractInSystem: true,
});

// ═══════════════════════════ Editor-only: simple AI fetch helper ═══════════════════════════

async function aiFetchContent(cfg: ApiConfig, body: Record<string, unknown>): Promise<string> {
  const res = await fetchImpl(cfg.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let detail = '';
    try { detail = (await res.text()).slice(0, 200); } catch { /* ignore */ }
    throw new AiError('api_error', `API 返回错误 (${res.status})${detail ? ': ' + detail : ''}`, res.status);
  }
  const data = await res.json();
  const content = (data.choices?.[0]?.message?.content || '').trim();
  if (!content) throw new AiError('empty_response', 'AI 返回了空内容，请重试');
  return content;
}

// ═══════════════════════════ Public API ═══════════════════════════

export { AiError, NPC_LANGUAGE_RULES };

/** NPC 对话生成 — 来自共享管线 */
export async function generateNpcReply(params: {
  charName: string; charRole: string;
  charBackground: string;
  charGender?: string;
  charPersonality?: string;
  charSpeaking?: string;
  charExample?: string;
  sceneContext: string;
  dialogueContext: string;
  completionCondition: string;
  stateGoals: { label: string; goal: string; prompt: string; key_lines?: string[]; director_note?: string }[];
  mood: string; allowedTopics: string[]; forbiddenTopics: string[];
  sceneExample?: string;
  currentState: string; statePrompt: string; remainingTurns: number;
  history: { role: string; en: string; zh: string }[];
  playerMessage: string;
  onEnglishReady?: (en: string) => void;
  skipTranslation?: boolean;
  aiConfig?: import('./types').AiNpcConfig | null;
}): Promise<NpcReply> {
  const reply = await _generateNpcReply(params);
  if (params.onEnglishReady) params.onEnglishReady(reply.en);
  return reply;
}

/** 单条翻译 — 来自共享管线 */
export async function translateText(text: string, context?: string): Promise<string> {
  return _translateText(text, context);
}

/**
 * 批量翻译 — 一次 API 调用翻译多条，大幅提速（编辑器专属）
 */
export async function translateBatch(texts: string[]): Promise<string[]> {
  const cfg = getApiConfig();
  const model = cfg.translationModel || cfg.model;

  const needsTranslation: { idx: number; text: string }[] = [];
  texts.forEach((t, i) => {
    if (!(/[一-龥]/.test(t) && t.length > 10)) {
      needsTranslation.push({ idx: i, text: t });
    }
  });
  if (needsTranslation.length === 0) return texts;

  const result = [...texts];
  const BATCH_SIZE = 8;
  for (let b = 0; b < needsTranslation.length; b += BATCH_SIZE) {
    const slice = needsTranslation.slice(b, b + BATCH_SIZE);
    try {
      const items = slice.map((s, j) => `[${j + 1}] ${s.text}`).join('\n\n---\n\n');
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 20000);
      const res = await fetch(cfg.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: '你是专业翻译助手。将每条英文翻译成中文。严格按编号 [1] [2] ... 返回翻译，每条之间用 --- 分隔。只返回翻译文本，不要加解释。' },
            { role: 'user', content: `请逐条翻译（保持编号格式）：\n\n${items}` },
          ],
          temperature: 0.3,
          max_tokens: 2000,
          thinking: { type: 'disabled' },
        }),
        signal: ctrl.signal,
      });
      clearTimeout(t);
      if (res.ok) {
        const data = await res.json();
        const content = data.choices?.[0]?.message?.content?.trim();
        if (content) {
          const parts = content.split(/\n*---+\n*/);
          parts.forEach((part: string, j: number) => {
            const match = part.match(/^\[?\d+\]?\s*(.+)/s);
            if (match && slice[j]) {
              result[slice[j].idx] = match[1].trim();
            } else if (slice[j] && j < parts.length) {
              const clean = part.replace(/^\[?\d+\]?\s*/, '').trim();
              if (clean) result[slice[j].idx] = clean;
            }
          });
        }
      }
    } catch (e: any) {
      console.warn('[translateBatch] batch failed, fallback to single:', e.message);
      for (const s of slice) {
        try {
          result[s.idx] = await _translateText(s.text);
        } catch { /* keep original */ }
      }
    }
  }
  return result;
}

/**
 * AI 旁白生成 — 一次 API 同时出英文+中文（编辑器专属）
 */
export async function generateNarrationAi(params: {
  prompt: string; location: string; timeOfDay: string;
  mood: string; eventContext: string;
}): Promise<{ en: string; zh: string }> {
  const cfg = getApiConfig();

  const systemPrompt = `你是游戏场景旁白生成器。根据场景信息生成一段英文旁白和中文翻译。

【场景信息】
${[params.location, params.timeOfDay, `氛围：${params.mood}`, params.eventContext].filter(Boolean).join(' · ')}

【旁白要求】
${params.prompt || '写一段有画面感的场景旁白，2-3句'}

回复JSON：{"en":"...","zh":"..."} 只返回JSON`;

  const content = await aiFetchContent(cfg, {
    model: cfg.model,
    messages: [{ role: 'user', content: systemPrompt }],
    temperature: 0.8,
    thinking: { type: 'disabled' },
  });
  const match = content.match(/\{[\s\S]*\}/);
  if (match) {
    try { return JSON.parse(match[0]); }
    catch { return { en: content, zh: '' }; }
  }
  return { en: content, zh: '' };
}

/**
 * 玩家内心独白生成（编辑器专属）
 */
export async function generateMonologue(params: {
  monologuePrompt: string; dialogueContext: string;
  eventContext: string;
  recentHistory: { role: string; en: string; zh: string }[];
}): Promise<{ en: string; zh: string }> {
  const cfg = getApiConfig();

  const historyText = params.recentHistory.length > 0
    ? params.recentHistory.map(h =>
        h.role === 'player' ? `玩家："${h.en}"` : h.role === 'npc' ? `NPC："${h.en}"` : `旁白："${h.en}"`
      ).join('\n')
    : '无前文';

  const systemPrompt = `你是游戏中玩家角色的内心独白生成器。根据前面的对话和场景，生成一段玩家的内心独白。

【场景背景】
${[params.dialogueContext, params.eventContext].filter(Boolean).join('；') || '无'}

【前文】
${historyText}

【独白要求】
${params.monologuePrompt || '根据前文自然地想一段内心想法'}

生成2-3句内心独白，反映玩家此刻的真实想法和感受。
回复JSON：{"en":"...","zh":"..."} 只返回JSON`;

  const content = await aiFetchContent(cfg, {
    model: cfg.model,
    messages: [{ role: 'system', content: systemPrompt }],
    temperature: 0.9,
    thinking: { type: 'disabled' },
  });
  const match = content.match(/\{[\s\S]*\}/);
  if (match) {
    try { return JSON.parse(match[0]); }
    catch { return { en: content, zh: '' }; }
  }
  return { en: content, zh: '' };
}
