/**
 * shared/aiPipeline.js
 * ──────────────────────────────────────────────────────────────────────────
 * AI 对话生成的公共管线 — server/ai.js 与 editor/ai-generate.ts 的唯一真相来源。
 *
 * 纯函数(无副作用):
 *   AiError, NPC_LANGUAGE_RULES, buildOutputContract, parseNpcContent
 *
 * 工厂函数(注入 I/O 后返回异步管线):
 *   createAiPipeline({ getConfig, fetchImpl })
 *     → { generateNpcReply, translateText, planConversationTurn }
 *
 * 两边只需提供:
 *   - getConfig()  → { endpoint, apiKey, model, planningModel, translationModel }
 *   - fetchImpl(url, options) → Promise<{ ok, status, json(), text() }>
 */

import { matchAnyKeyLine } from './keyLineMatch.js';

// ═══════════════════════════ Error types ═══════════════════════════

export class AiError extends Error {
  constructor(code, message, status) {
    super(message);
    this.name = 'AiError';
    this.code = code;
    this.status = status;
  }
}

// ═══════════════════════════ Constants ═══════════════════════════

export const NPC_LANGUAGE_RULES = `# How to speak
- English ONLY in the [REPLY] block. Never write any Chinese in [REPLY].
- Guide the conversation to be fun, engaging, and natural. Make the player want to keep talking — be playful, curious, surprising. A good conversation feels like a ping-pong, not a lecture.
- ALWAYS pass the ball back. End with a question, a tease, or an unfinished thought. Never close with a complete, self-contained statement — leave something for the player to grab onto.
- React to what the player JUST said before moving on. If they said something interesting, dig into it. If they were vague, ask. Show you're listening.
- Don't dump information all at once. Hold something back. Let the player pull the story out of you — a secret half-revealed is better than a full answer.
- Always include at least one spoken line — never reply with only an action.
- Address the player directly as "you". NEVER use he/she/they/him/her to refer to the player — you are talking TO them, not ABOUT them.
- In the [ACTION] block, write 1-2 sentences in Chinese describing YOUR OWN (the NPC's) body language, facial expressions, and atmosphere — like a visual novel or galgame narration. Use third person for yourself (他/她 based on your character card's gender). Write vivid, natural descriptions. Do NOT write short action tags like "smiles" or "leans" — write full narrative sentences.
- If there's no notable action this turn, leave [ACTION] block blank.
- Set [DONE] to "yes" ONLY when you have spoken the target line this turn. Otherwise "no".
- Set [END] to "yes" ONLY when the conversation should wrap up naturally. Otherwise "no". Do NOT set both [DONE] and [END] to "yes" in the same reply.
- Do NOT guess or invent the player's name or gender.`;

// ═══════════════════════════ Pure: Output Contract ═══════════════════════════

export function buildOutputContract(hasAiConfig) {
  let contract =
`Reply in EXACTLY this format. Nothing before [ACTION] or after [END].

[ACTION]
<Chinese narration, 1-2 sentences. Or leave blank if nothing notable.>
[REPLY]
<your English dialogue only — spoken lines, no narration, no Chinese.
For EACH sentence with a distinct emotion, insert a mood tag BEFORE it like this: [mood:cheerful] Hey! [mood:sad] But I miss home. If the tone doesn't change much, just use one [mood:xxx] at the very start. Valid moods: cheerful, sad, excited, friendly, angry, hopeful, whispering, gentle, sincere, flirtatious, nervous, calm, surprised.>`;
  if (hasAiConfig) {
    contract += `

[SLOTS]
<Extract what the player JUST said. One key=value per line. Only extract the fields listed in your instructions. Output NONE if the player didn't mention any.>
<Example: color=pink>
<Example: sticker=NONE>
[GAME_ACTION]
<Propose ONE action ID from your allowed list, or NONE if nothing fits. Do NOT invent action IDs.>
<Example: REVEAL_LADY_CLUE>
<Example: NONE>
[DONE]
<yes or no>`;
  } else {
    contract += `
[DONE]
<yes or no>
[END]
<yes or no>`;
  }
  return contract;
}

// ═══════════════════════════ Pure: Tag Parser ═══════════════════════════

/**
 * 从 AI 原始输出中按 [TAG] 标签提取结构化字段。
 * 兜底：标签逃逸时用中英文段落启发式拆分。
 */
export function parseNpcContent(content) {
  const grab = (label) => {
    const m = content.match(new RegExp(`\\[${label}\\][^\\S\\n]*\\n?([\\s\\S]*?)(?=\\n\\[[A-Z_]+\\]|$)`, 'i'));
    return m ? m[1].trim() : '';
  };
  let replyEn = grab('REPLY');
  let actionZh = grab('ACTION');

  // ── 解析 [SLOTS] ──
  let slots = {};
  const slotsRaw = grab('SLOTS');
  if (slotsRaw && slotsRaw.toUpperCase() !== 'NONE') {
    for (const line of slotsRaw.split('\n').map(s => s.trim()).filter(Boolean)) {
      const eq = line.indexOf('=');
      if (eq > 0) {
        const key = line.slice(0, eq).trim();
        const val = line.slice(eq + 1).trim();
        if (key && val.toUpperCase() !== 'NONE') slots[key] = val;
      }
    }
  }

  // ── 解析 [GAME_ACTION] ──
  let proposed_action = null;
  const gaRaw = grab('GAME_ACTION');
  if (gaRaw && gaRaw.toUpperCase() !== 'NONE') {
    const m = gaRaw.match(/^(\w+)/);
    if (m) proposed_action = m[1];
  }

  let phrase_done = /^\s*(yes|true|是)/i.test(grab('DONE'));
  let dialogue_end = /^\s*(yes|true|是)/i.test(grab('END'));

  console.log('[parse] 标签解析(初扫):', {
    replyLen: replyEn.length, actionLen: actionZh.length,
    DONE: grab('DONE'), END: grab('END'),
    phrase_done, dialogue_end,
    slots: Object.keys(slots).length, proposed_action,
  });

  // 兜底：标签逃逸时用启发式规则拆中英文
  if (!replyEn) {
    console.warn('[parse] 标签逃逸，启用段落兜底...');
    const paragraphs = content.split(/\n\n+/).map(s => s.trim()).filter(Boolean);
    let fallbackAction = '';
    let fallbackReply = '';
    for (const p of paragraphs) {
      const hasCJK = /[一-鿿]/.test(p);
      if (hasCJK && !fallbackAction) {
        fallbackAction = p;
      } else if (!hasCJK && !fallbackReply) {
        fallbackReply = p;
      }
    }
    if (!fallbackReply && paragraphs.length > 0) {
      fallbackReply = paragraphs[paragraphs.length - 1];
    }
    if (fallbackReply) {
      replyEn = fallbackReply;
      actionZh = fallbackAction || actionZh;
      phrase_done = false;
      dialogue_end = false;
      console.log('[parse] 兜底结果:', { replyLen: replyEn.length, actionLen: actionZh.length });
    } else {
      console.error('[parse] 兜底也失败了, 原始输出:', content.slice(0, 300));
    }
  }

  // ── mood 提取与清洗（在 fallback 之后做，保证 replyClean 不空）──
  const moodRegex = /\[mood:(\w+)\]/gi;
  let mood = 'friendly';
  const moodMatch = replyEn.match(moodRegex);
  if (moodMatch) {
    const firstMood = moodMatch[0].replace(/\[mood:/i, '').replace(/\]/, '').toLowerCase();
    const validStyles = ['cheerful','sad','excited','friendly','angry','hopeful','whispering','gentle','sincere','calm','fearful','surprised'];
    if (validStyles.includes(firstMood)) mood = firstMood;
  }
  const replyClean = replyEn.replace(moodRegex, '').replace(/\s{2,}/g, ' ').trim();

  return { replyEn, actionZh, phrase_done, dialogue_end, mood, replyClean, slots, proposed_action };
}

// ═══════════════════════════ Pure: Plan Prompt Builders ═══════════════════════════

export function buildPlanSystemPrompt(charName, charLines) {
  return `You are a theatre director. The actor plays ${charName || 'an NPC'}.

${charLines}

Look at what the player just said, and the target line the actor needs to reach.
Give a short direction covering:

1. In character — based on their personality and background, what would THIS specific person feel right now? Never break character.
2. Inner drive — what psychological need would naturally make them say the target line? Find the authentic emotional path, not a mechanical push.
3. Hook — how to make the next line irresistible for the player to respond? Leave a question, a tease, an unfinished thought, or a surprise.

Rules:
- Two sentences, no more than 30 words total.
- Talk directly to the actor. Use "you".
- Never repeat the target line or write dialogue.`;
}

export function buildPlanUserPrompt(goal, approach, keyLine, directorNote, historySummary, playerMessage) {
  const directorLine = directorNote ? `\nHint: ${directorNote}` : '';
  return `Scene goal: ${goal}
Approach: ${approach}
Target line: "${keyLine}"${directorLine}

Recent talk:
${historySummary}

Player just said: "${playerMessage}"`;
}

// ═══════════════════════════ Pure: Reply Post-Processing ═══════════════════════════

/**
 * 词袋裁决 + 标记清洗 + canEnd 覆写。
 * 返回最终 phrase_done / dialogue_end 及审计字段。
 */
export function resolvePhraseDone(replyEn, currentStateInfo, phraseJsonRaw) {
  let phrase_done = phraseJsonRaw;
  let phraseKeywordHit = false;
  let phraseScore = 0;
  let phrase_reason = '';

  const allKeys = (currentStateInfo?.key_lines || []).filter(Boolean);
  if (allKeys.length > 0) {
    const m = matchAnyKeyLine(replyEn, allKeys, 0.8);
    phraseKeywordHit = m.hit;
    phraseScore = m.score;
    if (phraseJsonRaw !== m.hit) {
      console.warn('[phrase] 自报与词袋分歧', {
        json: phraseJsonRaw, keyword: m.hit,
        score: +m.score.toFixed(2), best: m.sentence.slice(0, 60),
      });
    }
    phrase_done = m.hit;
    phrase_reason = m.hit ? (m.exact ? '(exact match)' : `(keyword ${Math.round(m.score * 100)}%)`) : '';
  }

  return { phrase_done, phraseKeywordHit, phraseScore, phrase_reason };
}

/**
 * 清洗残余控制标记 + 非末状态忽略 end。
 */
export function cleanReplyMarkers(replyEn, canEnd, dialogue_end) {
  const cleaned = replyEn.replace(/\[END\]/gi, '').replace(/\[PHRASE_DONE\]/gi, '').trim();
  const finalEnd = canEnd ? dialogue_end : false;
  return { replyEn: cleaned, dialogue_end: finalEnd };
}

// ═══════════════════════════ Pure: Character Lines Builder ═══════════════════════════

function buildCharLines(charRole, charPersonality, charSpeaking, charBackground) {
  return [
    charRole ? `Role: ${charRole}` : '',
    charPersonality ? `Personality: ${charPersonality}` : '',
    charSpeaking ? `Speaking style: ${charSpeaking}` : '',
    charBackground ? `Background: ${charBackground}` : '',
  ].filter(Boolean).join('\n');
}

// ═══════════════════════════ Factory ═══════════════════════════

/**
 * createAiPipeline({ getConfig, fetchImpl })
 *
 * @param {function} getConfig  () => { endpoint, apiKey, model, planningModel, translationModel }
 *        server 从 process.env 读，editor 从 localStorage 读。
 *        API key 缺失时应抛出 AiError('no_config', ...)。
 * @param {function} fetchImpl (url, options) => Promise<{ ok, status, json(), text() }>
 *        server 用 node:https，editor 用浏览器 fetch + AbortController。
 *        options: { method, headers, body }
 *        超时 / 网络错误应 reject。
 *
 * @returns {{ generateNpcReply, translateText }}
 */
export function createAiPipeline({ getConfig, fetchImpl, languageRules, planSystemPrompt, outputContractInSystem }) {
  // 允许两边注入自己的常量，默认用 server 版本
  const RULES = languageRules || NPC_LANGUAGE_RULES;
  const buildPlanSP = planSystemPrompt || buildPlanSystemPrompt;

  // ── HTTP helpers (use injected fetchImpl) ──

  async function fetchAI(cfg, body) {
    try {
      const res = await fetchImpl(cfg.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify(body),
      });
      return res;
    } catch (err) {
      if (err instanceof AiError) throw err;
      throw new AiError('network', `网络请求失败: ${err.message || '未知错误'}`);
    }
  }

  async function fetchWithRetry(cfg, body, retries = 1) {
    let lastErr = null;
    for (let i = 0; i <= retries; i++) {
      try {
        return await fetchAI(cfg, body);
      } catch (err) {
        lastErr = err;
        if (err instanceof AiError && (err.code === 'timeout' || err.code === 'network' || err.code === 'empty_response') && i < retries) {
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  }

  async function parseJsonResponse(res) {
    if (!res.ok) {
      let detail = '';
      try { detail = (await res.text()).slice(0, 200); } catch { /* ignore */ }
      throw new AiError('api_error', `API 返回错误 (${res.status})${detail ? ': ' + detail : ''}`, res.status);
    }
    const data = await res.json();
    const msg = data.choices?.[0]?.message;
    const content = (msg?.content || '').trim();
    if (!content) {
      console.error('[empty] finish_reason:', data.choices?.[0]?.finish_reason);
      console.error('[empty] content 原始值:', JSON.stringify(msg?.content));
      console.error('[empty] reasoning_content 有货吗:', msg?.reasoning_content?.length || 0);
      console.error('[empty] usage:', JSON.stringify(data.usage));
      throw new AiError('empty_response', 'AI 返回了空内容，请重试');
    }
    return { data, content };
  }

  // ── Translation ──

  async function translateText(text, _context) {
    if (!text || !text.trim()) return '';
    // 已经是中文，直接返回
    if (/[一-鿿]/.test(text) && text.length > 10) return text;

    const cfg = getConfig();
    const model = cfg.translationModel || cfg.model;
    const ctxLine = _context ? `\n上下文：${_context}` : '';

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetchImpl(cfg.endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${cfg.apiKey}`,
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: '你是专业翻译助手。请将英文翻译成中文。注意结合上下文理解多义词和俚语。已中文则直接返回原文。只返回译文，不要加任何解释。' },
              { role: 'user', content: `请翻译：\n\n${text}${ctxLine}` },
            ],
            temperature: 0.3,
            max_tokens: 500,
            thinking: { type: 'disabled' },
          }),
        });
        if (!res.ok) { console.warn('[translate] API status:', res.status); continue; }
        const data = await res.json();
        const translation = data.choices?.[0]?.message?.content?.trim();
        if (!translation || translation.includes('翻译失败') || translation.includes('无法翻译')) continue;
        return translation;
      } catch (e) {
        console.warn(`[translate] attempt ${attempt + 1} failed:`, e.message || e);
      }
    }
    return ''; // 翻译失败返回空，不拿英文冒充中文
  }

  // ── Planning ──

  async function planConversationTurn(cfg, goal, approach, keyLine, directorNote, historySummary, playerMessage, charName, charRole, charPersonality, charSpeaking, charBackground) {
    const charLines = buildCharLines(charRole, charPersonality, charSpeaking, charBackground);
    const systemPrompt = buildPlanSP(charName, charLines);
    const userPrompt = buildPlanUserPrompt(goal, approach, keyLine, directorNote, historySummary, playerMessage);

    try {
      const res = await fetchImpl(cfg.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${cfg.apiKey}` },
        body: JSON.stringify({
          model: cfg.planningModel || cfg.model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          max_tokens: 300,
          temperature: 0.7,
          thinking: { type: 'disabled' },
        }),
      });
      if (!res.ok) { console.warn('🧭 Plan API error:', res.status, await res.text().catch(() => '')); return null; }
      const data = await res.json();
      const msg = data.choices?.[0]?.message;
      const strategy = (msg?.content || msg?.reasoning_content || '').trim();
      if (!strategy) { console.warn('🧭 Plan empty'); return null; }
      console.log('🧭 Plan:', strategy.slice(0, 80) || '(empty)');
      return strategy;
    } catch (e) {
      console.warn('🧭 Plan failed:', e.message || e);
      return null;
    }
  }

  // ── Main: NPC Reply Generation ──

  async function generateNpcReply(params) {
    const cfg = getConfig();
    const aiCfg = params.aiConfig;
    const hasAiConfig = aiCfg?.responseSchemaVersion === 'v1';

    const stateIdx = params.stateGoals.findIndex(g => g.label === params.currentState);
    const currentStateInfo = stateIdx >= 0 ? params.stateGoals[stateIdx] : null;
    const isLastState = stateIdx >= 0 && stateIdx === params.stateGoals.length - 1;
    const canEnd = params.stateGoals.length <= 1 || (isLastState && stateIdx >= 0);

    // ── 当前阶段指令 ──
    const stageLines = [];
    if (currentStateInfo) {
      stageLines.push(`# Current stage: ${currentStateInfo.label || 'this stage'}`);
      if (currentStateInfo.goal) stageLines.push(`Goal of this stage: ${currentStateInfo.goal}`);
      const how = currentStateInfo.prompt || params.statePrompt;
      if (how) stageLines.push(`How to play it: ${how}`);
      const keyLines = (currentStateInfo.key_lines || []).filter(Boolean);
      if (keyLines.length > 0) {
        stageLines.push(`🎯 Your mission: you MUST say this line before this stage ends — ${keyLines.map(l => `"${l}"`).join(' OR ')}`);
        stageLines.push('Each reply, move the conversation closer to saying it. Don\'t wait for the player to bring it up — you lead. When you finally say it, set [DONE] to "yes".');
      }
      if (keyLines.length === 0) {
        stageLines.push('Set [DONE] to "yes" on the turn where this stage\'s goal is clearly met. Otherwise keep it "no".');
      }
      if (isLastState && params.stateGoals.length > 1) stageLines.push('(This is the FINAL stage. On the final stage, prefer setting [END] to "yes" rather than [DONE].)');
    } else if (canEnd && params.stateGoals.length > 0) {
      stageLines.push('# All stages complete — wrap up warmly and end now (set [END] to "yes").');
    } else if (params.statePrompt) {
      stageLines.push(`How to play it: ${params.statePrompt}`);
    }

    // ── 意图规划（只在有关键句时）──
    const unsaidKeys = (currentStateInfo?.key_lines || []).filter(Boolean);
    let turnStrategy = '';
    if (unsaidKeys.length > 0 && currentStateInfo) {
      const histSummary = params.history.slice(-6).map(h =>
        `${h.role === 'player' ? 'Player' : 'NPC'}: ${h.en.slice(0, 120)}`
      ).join('\n');
      const strat = await planConversationTurn(
        cfg, currentStateInfo.goal || '', currentStateInfo.prompt || params.statePrompt || '',
        unsaidKeys[0], currentStateInfo.director_note || '', histSummary,
        params.playerMessage, params.charName, params.charRole || '',
        params.charPersonality || '', params.charSpeaking || '', params.charBackground || ''
      );
      if (strat) turnStrategy = strat;
    }

    // ── 场景示例 ──
    const sceneExampleBlock = params.sceneExample ? `# Scene example — this is how the conversation should feel:\n${params.sceneExample}` : '';

    // ── 氛围 / 话题边界 ──
    const constraintLines = [];
    if (params.mood) constraintLines.push(`Mood / tone: ${params.mood}`);
    if (params.allowedTopics?.length) constraintLines.push(`You may talk about: ${params.allowedTopics.join(', ')}.`);
    if (params.forbiddenTopics?.length) constraintLines.push(`Never bring up: ${params.forbiddenTopics.join(', ')}.`);

    // ── 结束规则（新 AI NPC 不输出 [END]，完全依赖 farewell）──
    const endLines = [];
    if (!hasAiConfig && canEnd) {
      endLines.push(params.completionCondition
        ? `Set [END] to "yes" when: ${params.completionCondition}`
        : 'Set [END] to "yes" when the conversation naturally concludes (goodbyes said, topic finished).');
      if (params.remainingTurns <= 2) endLines.push('The conversation must wrap up very soon.');
    }

    // ── 人设卡 ──
    const card = [];
    card.push('# Character Card');
    card.push(`Name: ${params.charName}`);
    if (params.charRole) card.push(`Role: ${params.charRole}`);
    if (params.charGender) card.push(`Gender: ${params.charGender} (use "${params.charGender === '男' ? '他' : params.charGender === '女' ? '她' : 'TA'}" in action narration)`);
    if (params.charPersonality) card.push(`Personality: ${params.charPersonality}`);
    if (params.charSpeaking) card.push(`Speaking style: ${params.charSpeaking}`);
    if (params.charExample) card.push(`Example dialogue:\n${params.charExample}`);
    if (params.charBackground) card.push(`Background: ${params.charBackground}`);
    if (params.sceneContext) card.push(`\n# Current Scene\n${params.sceneContext}`);
    if (params.dialogueContext) card.push(`Context: ${params.dialogueContext}`);

    // ── AI NPC 配置（结构化输出）──
    if (hasAiConfig) {
      const aiLines = [];
      aiLines.push('\n# AI NPC Configuration');
      if (aiCfg.knowledge?.length) aiLines.push(`Things you KNOW:\n${aiCfg.knowledge.map(k => `- ${k}`).join('\n')}`);
      if (aiCfg.unknownFacts?.length) aiLines.push(`Things you do NOT know (admit it honestly):\n${aiCfg.unknownFacts.map(f => `- ${f}`).join('\n')}`);
      if (aiCfg.forbiddenBehaviors?.length) aiLines.push(`FORBIDDEN behaviors:\n${aiCfg.forbiddenBehaviors.map(f => `- ${f}`).join('\n')}`);
      if (aiCfg.extractableSlots?.length) {
        aiLines.push(`You may extract these slots from the player's words in the [SLOTS] block. Only output what the player JUST mentioned. Use NONE for missing info. Valid keys: ${aiCfg.extractableSlots.join(', ')}`);
      }
      if (aiCfg.allowedActionIds?.length) {
        aiLines.push(`You may propose ONE of these action IDs in [GAME_ACTION], or NONE: ${aiCfg.allowedActionIds.join(', ')}. Do NOT invent new action IDs.`);
      }
      if (aiCfg.actionHints?.length) {
        aiLines.push('Action hints — these tell you WHEN to propose an action. Do NOT reveal the result or consequence of the action in [REPLY]. The game will append the result after validation.');
        for (const hint of aiCfg.actionHints) {
          aiLines.push(`- Propose ${hint.id} when: ${hint.proposeWhen}`);
        }
      }
      card.push(aiLines.join('\n\n'));
    }
    const persona = card.join('\n');

    const ocBlock = buildOutputContract(hasAiConfig);
    const systemPrompt = [
      persona, turnStrategy, sceneExampleBlock,
      stageLines.join('\n'), constraintLines.join('\n'), endLines.join('\n'),
      RULES,
      outputContractInSystem ? ocBlock : '',
    ].filter(Boolean).join('\n\n');

    // ── 消息数组 ──
    const messages = [{ role: 'system', content: systemPrompt }];
    for (const h of params.history) {
      if (h.role === 'player') messages.push({ role: 'user', content: h.en });
      else messages.push({ role: 'assistant', content: h.en });
    }
    messages.push({ role: 'user', content: params.playerMessage });
    if (!outputContractInSystem) messages.push({ role: 'user', content: ocBlock });

    // ── 调用 AI（带重试）──
    console.log(`🤖 ${params.charName} | Stage: ${params.currentState || '(none)'} | Turn: ${params.history.length / 2}`);
    console.log('👤 Player says:', params.playerMessage);

    let content = '';
    for (let attempt = 0; attempt <= 1; attempt++) {
      const res = await fetchWithRetry(cfg, {
        model: cfg.model, messages, temperature: 0.8,
        max_tokens: 600, thinking: { type: 'disabled' },
      });
      try {
        const parsed = await parseJsonResponse(res);
        content = parsed.content;
        break;
      } catch (err) {
        if (err instanceof AiError && err.code === 'empty_response' && attempt < 1) {
          console.warn('[generateNpcReply] 空返回，重试...');
          continue;
        }
        throw err;
      }
    }

    console.log('📨 Raw AI response:', content);

    // ── 解析 ──
    let { replyEn, actionZh, phrase_done, dialogue_end, mood, replyClean, slots, proposed_action } = parseNpcContent(content);

    // ── 词袋裁决（关键句匹配）──
    const phraseJsonRaw = phrase_done;
    const resolved = resolvePhraseDone(replyEn, currentStateInfo, phraseJsonRaw);
    phrase_done = resolved.phrase_done;
    const phraseKeywordHit = resolved.phraseKeywordHit;
    const phraseScore = resolved.phraseScore;
    const phrase_reason = resolved.phrase_reason;

    // ── 清洗标记残余 ──
    const cleaned = cleanReplyMarkers(replyEn, canEnd, dialogue_end);
    replyEn = cleaned.replyEn;
    dialogue_end = cleaned.dialogue_end;

    console.log('✅ Parsed:', { replyEn: replyEn.slice(0, 60) + (replyEn.length > 60 ? '…' : ''), phrase_done, dialogue_end, canEnd, phrase_reason: phrase_reason || '(none)' });

    // ── 翻译中文 ──
    let zh = '';
    if (!params.skipTranslation) {
      const transCtx = [params.charName && `说话者是${params.charName}(${params.charRole})`, params.sceneContext].filter(Boolean).join('；');
      zh = await translateText(replyClean, transCtx);
    }

    return {
      en: replyClean, tts_text: replyEn, zh, action_zh: actionZh, mood: mood || 'friendly', stage_done: false,
      dialogue_end, phrase_done,
      phrase_json_raw: phraseJsonRaw,
      phrase_keyword_hit: phraseKeywordHit,
      phrase_score: phraseScore,
      slots: slots || {},
      proposed_action: proposed_action || null,
    };
  }

  return { generateNpcReply, translateText };
}
