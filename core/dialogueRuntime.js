/**
 * core/dialogueRuntime.js
 * ──────────────────────────────────────────────────────────────────────────
 * 框架无关的对话引擎。从 editor 的 useDialoguePreview hook 逐行移植而来。
 *
 * 与 hook 的唯一差异:
 *   - React useState/useRef  →  普通闭包变量
 *   - 每次状态变更后调用注入的 onChange()，由宿主(editor 薄 hook / player)触发重渲染
 *   - 直连 generateNpcReply  →  注入的 transport(params) => Promise<NpcReply>
 *
 * ④a 目标:行为与原 hook 完全一致(包括原有怪癖与 send/genFirstLine 的字段差异)。
 *          send 与 genFirstLine 的 transport 入参刻意分别内联,保持与原代码逐行对应,
 *          不做"统一/补全"——那些留待 parity 验证通过后再单独改。
 *
 * 纯 .js + 只 import shared 下的 .js —— editor(Vite) 与 player.html(无打包) 都能直接 import。
 */

import { matchesAnyKeyword } from '../shared/keyLineMatch.js';
import { FAREWELL_LIST_SORTED } from '../shared/farewellKeywords.ts';
import { evaluateCondition } from '../shared/conditionEvaluator.js';

// ═══════════════════════════════ Action Engine ═══════════════════════════════

function isStructuredAiNpc(elem) {
  return elem?.aiConfig?.responseSchemaVersion === 'v1';
}

function buildFilteredSlots(reply, elem) {
  const whitelist = elem.aiConfig.extractableSlots || [];
  const filteredSlots = {};
  for (const [k, v] of Object.entries(reply.slots || {})) {
    if (whitelist.includes(k) && v) filteredSlots[k] = v;
  }
  return filteredSlots;
}

function buildStructuredConditionState(eventState, filteredSlots) {
  const eventVariables = eventState?.variables || {};
  const roomVariables = eventState?.roomVariables || {};
  return {
    slots: filteredSlots,
    roomVariables,
    eventVariables,
    // backward compat: old callers and old conditions may still read from variables
    variables: eventVariables,
  };
}

function getRuleClueLine(rule) {
  return {
    clueLineEn: rule?.clueLineEn || rule?.successLineEn || null,
    clueLineZh: rule?.clueLineZh || rule?.successLineZh || null,
  };
}

function evaluateStructuredAction(reply, elem, eventRules, eventState) {
  const filteredSlots = buildFilteredSlots(reply, elem);
  const actionId = reply.proposed_action || null;

  if (!elem.aiConfig || !eventRules?.length) {
    return {
      filteredSlots,
      proposedAction: actionId,
      accepted: false,
      reason: 'no_rules',
      failedCondition: null,
      actionResult: null,
    };
  }

  // 2. Validate proposed_action against allowedActionIds
  if (!actionId) {
    return {
      filteredSlots,
      proposedAction: null,
      accepted: false,
      reason: 'no_action',
      failedCondition: null,
      actionResult: null,
    };
  }
  if (!(elem.aiConfig.allowedActionIds || []).includes(actionId)) {
    console.warn('[actionEngine] action not in allowlist:', actionId);
    return {
      filteredSlots,
      proposedAction: actionId,
      accepted: false,
      reason: 'not_allowed',
      failedCondition: null,
      actionResult: null,
    };
  }

  // 3. Find matching rule
  const rule = eventRules.find(r => r.id === actionId);
  if (!rule) {
    console.warn('[actionEngine] no rule found for action:', actionId);
    return {
      filteredSlots,
      proposedAction: actionId,
      accepted: false,
      reason: 'rule_missing',
      failedCondition: null,
      actionResult: null,
    };
  }

  // 4. Check once
  if (rule.once && (eventState.triggeredActionIds || []).includes(actionId)) {
    console.log('[actionEngine] action already triggered (once):', actionId);
    return {
      filteredSlots,
      proposedAction: actionId,
      accepted: false,
      reason: 'already_triggered',
      failedCondition: null,
      actionResult: null,
    };
  }

  // 5. Check speaker allowlist
  if (rule.allowedSpeakerIds?.length && !rule.allowedSpeakerIds.includes(elem.speakerId)) {
    console.warn('[actionEngine] speaker not in allowlist for action:', actionId);
    return {
      filteredSlots,
      proposedAction: actionId,
      accepted: false,
      reason: 'speaker_not_allowed',
      failedCondition: null,
      actionResult: null,
    };
  }

  // 6. Check conditions
  for (const cond of (rule.conditions || [])) {
    if (!evaluateCondition(cond, buildStructuredConditionState(eventState, filteredSlots))) {
      console.log('[actionEngine] condition failed:', cond.key, cond.operator, cond.value);
      return {
        filteredSlots,
        proposedAction: actionId,
        accepted: false,
        reason: 'condition_failed',
        failedCondition: {
          key: cond.key,
          operator: cond.operator,
          value: cond.value,
        },
        actionResult: null,
      };
    }
  }

  // 7. All checks passed — build effects
  const effects = {
    variables: { ...(eventState.variables || {}) },
    triggeredActionIds: [...(eventState.triggeredActionIds || [])],
    roomVariables: { ...(eventState.roomVariables || {}) },
  };
  if (rule.once) effects.triggeredActionIds.push(actionId);

  for (const eff of (rule.effects || [])) {
    if (eff.type === 'set_variable' && eff.key) {
      if (eff.scope === 'room') effects.roomVariables[eff.key] = eff.value;
      else effects.variables[eff.key] = eff.value;
    }
    // unlock_scene handled by caller (ScenePlayer)
  }

  console.log('[actionEngine] ✅ action passed:', actionId);

  // 提取变量变更 patch — 按作用域分离
  const roomPatch = {};
  const eventPatch = {};
  const seenKeys = new Set();
  for (const eff of (rule.effects || [])) {
    if (eff.type === 'set_variable' && eff.key !== undefined) {
      if (seenKeys.has(eff.key)) {
        console.warn(`[actionEngine] duplicate set_variable key "${eff.key}" in rule "${actionId}" — last value wins`);
      }
      seenKeys.add(eff.key);
      if (eff.scope === 'room') {
        roomPatch[eff.key] = eff.value;
      } else {
        // 默认 event（向后兼容无 scope 的旧数据）
        eventPatch[eff.key] = eff.value;
      }
    }
  }

  const { clueLineEn, clueLineZh } = getRuleClueLine(rule);

  return {
    filteredSlots,
    proposedAction: actionId,
    accepted: true,
    reason: 'passed',
    failedCondition: null,
    actionResult: {
      actionId,
      clueLineEn,
      clueLineZh,
      // backward compat: legacy UI/runtime still reads successLine*
      successLineEn: clueLineEn,
      successLineZh: clueLineZh,
      updatedState: effects,
      unlockSceneId: (rule.effects || []).find(e => e.type === 'unlock_scene')?.targetSceneId || null,
      roomVariablePatch: Object.keys(roomPatch).length > 0 ? roomPatch : undefined,
      eventVariablePatch: Object.keys(eventPatch).length > 0 ? eventPatch : undefined,
    },
  };
}

// ═══════════════════════ 纯函数(从 SceneDirector 原样搬来) ═══════════════════════

/** 把一段 en/zh 拆成多个气泡。导出:SceneDirector 渲染旁白时也直接用。 */
export function splitDialogueText(en, zh) {
  if (!en && !zh) return [];

  const splitBySentence = (text) => {
    if (!text) return [];
    const parts = text.split(/(?<=[.!?。！？])\s*/);
    return parts.filter((s) => s.trim());
  };

  // 1. 按空行切段(优先,AI 被要求用空行分隔)
  const enParas = en.split(/\n\n+/).map((s) => s.trim()).filter(Boolean);
  const zhParas = zh.split(/\n\n+/).map((s) => s.trim()).filter(Boolean);
  if (enParas.length === zhParas.length && enParas.length > 1) {
    return enParas.map((enp, i) => ({ en: enp, zh: zhParas[i] }));
  }

  // 2. 段落数不匹配 → 按单行切
  const enLines = en.split(/\n/).map((s) => s.trim()).filter(Boolean);
  const zhLines = zh.split(/\n/).map((s) => s.trim()).filter(Boolean);
  if (enLines.length === zhLines.length && enLines.length > 1) {
    return enLines.map((enl, i) => ({ en: enl, zh: zhLines[i] }));
  }

  // 3. 行数相等才配对，否则落到兜底
  if (enLines.length > 1 && enLines.length === zhLines.length) {
    return enLines.map((enl, i) => ({ en: enl, zh: zhLines[i] }));
  }

  // 4. 按句子切分 — 句子数相等才拆，不等就整段兜底，不错位
  const enSents = splitBySentence(en);
  const zhSents = splitBySentence(zh);
  if (enSents.length > 1 && enSents.length === zhSents.length) {
    return enSents.map((s, i) => ({ en: s, zh: zhSents[i] }));
  }

  // 5. 兜底:整段单气泡，宁长不错
  return en || zh ? [{ en: en ? en.trim() : '', zh: zh ? zh.trim() : '' }] : [];
}

/** 去掉 [END] / [PHRASE_DONE] 残留标记。引擎内部用。 */
function stripEndMarker(text) {
  return text.replace(/\[END\]/gi, '').replace(/\[PHRASE_DONE\]/gi, '').trim();
}

/** 去 *...* 只保留纯台词。导出:SceneDirector 渲染时也直接用。 */
export function stripStars(text) {
  return text.replace(/\*[^*]+\*/g, '').replace(/\s{2,}/g, ' ').trim();
}

/** 判断玩家这句话是否触发"结束对话"。引擎内部用。 */
function checkDialogueStop(text, stopKeywords) {
  // AI 显式结束标记(最高优先级,不需要问号检查)
  if (/\[END\]/i.test(text)) return true;
  // 问句不触发关键词停止(告别应当是陈述,不是提问)
  if (text.includes('?') || text.includes('？')) return false;
  // 词边界匹配 — 消灭子串误杀(如 "maybe" 命中 "bye")
  if (matchesAnyKeyword(text, FAREWELL_LIST_SORTED)) return true;
  // 自定义关键词(场景特定,也走词边界)
  if (stopKeywords.length > 0 && matchesAnyKeyword(text, stopKeywords)) return true;
  return false;
}

// ═══════════════════════════════ 引擎工厂 ═══════════════════════════════

/**
 * @param {object}   config
 * @param {function} config.transport     (params) => Promise<NpcReply>。editor 注入 generateNpcReply;player 注入 POST 服务器。
 * @param {string}   config.sceneContext  初始场景上下文(可后续用 setContext 更新)
 * @param {Array}    config.characters    初始角色列表(可后续用 setContext 更新)
 * @param {function} [config.onChange]    内部状态(queue/idx/line/loading/input)变更后调用,宿主据此重渲染
 */
export function createDialogueRuntime({ transport, sceneContext, characters, onChange }) {
  // —— 可变上下文:原 hook 每次渲染都捕获最新的 sceneContext/characters,
  //    这里由宿主每次渲染调 setContext 刷新,保持同样的"总是用最新值"语义。
  let ctx = sceneContext;
  let chars = characters || [];

  // —— 事件级状态（action engine 用）——
  let eventRules = [];
  let eventState = { variables: {}, triggeredActionIds: [] };
  let onEventStateChange = null; // 宿主回调：state 变更后通知
  let onActionApplied = null;    // 宿主回调：action 通过后通知（含 unlockSceneId）
  let onStructuredDebug = null;  // 宿主回调：结构化对话调试事件

  // —— 内部状态(原来是 useState/useRef,现在是普通变量)——
  let queue = [];
  let idx = 0;
  let line = null;
  let input = '';
  let loading = false;
  let history = [];
  let gen = 0; // 取消令牌:await 期间若 reset/新 send 把它 +1,旧响应作废
  let pendingEnd = false;
  let onDialogueEndCb;

  const notify = () => { if (onChange) onChange(); };

  const show = (items) => {
    queue = items;
    idx = 0;
    line = items[0] || null;
    notify();
  };

  const advance = () => {
    if (idx + 1 <= queue.length) {
      idx = idx + 1;
      line = idx < queue.length ? queue[idx] : null;
      // 对话已结束且用户越过了最后一个气泡 → 触发场景跳转
      if (pendingEnd && !line) {
        pendingEnd = false;
        if (onDialogueEndCb) onDialogueEndCb();
      }
      notify();
    }
  };

  const reset = () => {
    gen++;
    pendingEnd = false;
    queue = [];
    idx = 0;
    line = null;
    input = '';
    loading = false;
    history = [];
    notify();
  };

  const send = async (text, elem, stateIdx, turnCount, onTurnComplete, onDialogueEnd, onPhraseDone) => {
    if (!text.trim() || elem.type !== 'dialogue') return;
    const ch = elem.speakerId ? chars.find((c) => c.id === elem.speakerId) : null;
    if (!ch) return;

    const g = ++gen;
    pendingEnd = false;
    onDialogueEndCb = onDialogueEnd;
    const states = elem.states || [];
    const curState = states.length ? states[Math.min(stateIdx, states.length - 1)] : null;
    const playerTriggeredStop = checkDialogueStop(text, elem.stop_keywords || []);

    const playerMsg = { type: 'player', en: text, zh: '' };
    const placeholder = { type: 'npc', en: '…', zh: '' };
    const preQueue = [...queue, playerMsg, placeholder];
    queue = preQueue;
    idx = preQueue.length - 2;
    line = playerMsg;
    input = '';
    loading = true;
    notify();

    // 玩家触发结束:不等 AI,直接显示一句系统收尾
    if (playerTriggeredStop) {
      loading = false;
      const closeLine = { type: 'npc', en: 'Goodbye!', zh: '再见！' };
      const full = [...preQueue.slice(0, -1), closeLine];
      queue = full;
      idx = full.length - 1;
      line = closeLine;
      history = full;
      notify();
      if (onTurnComplete) onTurnComplete();
      if (onDialogueEnd) onDialogueEnd();
      return;
    }

    const maxTurns = isStructuredAiNpc(elem) ? 0 : (elem.max_turns || 0);
    const hasLimit = maxTurns > 0;
    const remaining = hasLimit ? maxTurns - turnCount : 99;

    // 强制结束:轮数耗尽（新 AI NPC 不启用）
    if (hasLimit && remaining <= 0) {
      loading = false;
      const closeLine = { type: 'npc', en: 'Goodbye for now!', zh: '再见！' };
      const full = [...preQueue.slice(0, -1), closeLine];
      queue = full;
      idx = full.length - 1;
      line = closeLine;
      history = full;
      notify();
      if (onTurnComplete) onTurnComplete();
      if (onDialogueEnd) onDialogueEnd();
      return;
    }

    try {
      const hist = preQueue
        .filter((m) => m.type === 'player' || m.type === 'npc')
        .slice(-13, -1)
        .map((m) => ({ role: m.type === 'player' ? 'player' : 'npc', en: m.en, zh: m.zh }));

      // —— send 的 transport 入参(逐行对应原 hook send,含 personality/speaking/example)——
      const reply = await transport({
        charName: ch.name,
        charRole: ch.role || '',
        charBackground: ch.background || '',
        charGender: ch.gender || '',
        charPersonality: ch.personality || '',
        charSpeaking: ch.speaking || '',
        charExample: ch.exampleDialogue || '',
        sceneContext: ctx,
        dialogueContext: elem.goal || '',
        completionCondition: elem.completion_condition || '',
        stateGoals: states.map((s) => ({
          label: s.label,
          goal: s.goal || '',
          prompt: s.prompt || '',
          key_lines: s.key_lines || [],
          director_note: s.director_note || '',
        })),
        mood: elem.mood || '',
        allowedTopics: elem.allowed_topics || [],
        forbiddenTopics: elem.forbidden_topics || [],
        sceneExample: elem.example_dialogue || '',
        currentState: curState?.label || curState?.name || '',
        statePrompt: curState?.prompt || '',
        remainingTurns: Math.max(1, remaining),
        history: hist,
        playerMessage: text,
        aiConfig: elem.aiConfig || null,
      });

      if (g !== gen) return; // 过期响应,作废
      loading = false;
      if (reply.phrase_done && onPhraseDone) onPhraseDone();

      // ── Action Engine ──
      let actionResult = null;
      if (elem.aiConfig) {
        console.log('[AI NPC] reply.slots:', JSON.stringify(reply.slots || {}), 'proposed_action:', reply.proposed_action || '(none)');
        const structuredEval = evaluateStructuredAction(reply, elem, eventRules, eventState);
        actionResult = structuredEval.actionResult;
        if (onStructuredDebug) {
          onStructuredDebug({
            kind: 'structured_dialogue',
            phase: 'send',
            speakerId: elem.speakerId,
            speakerName: ch.name,
            playerMessage: text,
            rawSlots: { ...(reply.slots || {}) },
            filteredSlots: structuredEval.filteredSlots,
            proposedAction: structuredEval.proposedAction,
            actionAccepted: structuredEval.accepted,
            actionReason: structuredEval.reason,
            failedCondition: structuredEval.failedCondition,
            clueLineEn: actionResult?.clueLineEn || null,
            clueLineZh: actionResult?.clueLineZh || null,
            successLineEn: actionResult?.successLineEn || null,
            successLineZh: actionResult?.successLineZh || null,
            roomVariablePatch: actionResult?.roomVariablePatch,
            eventVariablePatch: actionResult?.eventVariablePatch,
          });
        }
        if (structuredEval.accepted && actionResult) {
          console.log('[AI NPC] ✅ action ACCEPTED:', actionResult.actionId, 'clueLine:', (actionResult.clueLineEn || '').slice(0, 60));
          if (actionResult.updatedState) {
            eventState = actionResult.updatedState;
            if (onEventStateChange) onEventStateChange(eventState);
          }
          if (onActionApplied) onActionApplied({
            actionId: actionResult.actionId,
            updatedState: actionResult.updatedState,
            unlockSceneId: actionResult.unlockSceneId,
            roomVariablePatch: actionResult.roomVariablePatch, eventVariablePatch: actionResult.eventVariablePatch,
          });
        } else {
          console.log('[AI NPC] ❌ action REJECTED or none proposed');
        }
      }

      const cleanEn = stripEndMarker(reply.en);
      const parts = splitDialogueText(cleanEn, reply.zh);
      const npcItems = parts.map((p) => ({ type: 'npc', en: p.en, zh: p.zh, speaker: ch.name, kind: ch.role || '' }));
      const actionItem = reply.action_zh ? { type: 'npc_action', en: '', zh: reply.action_zh, speaker: ch.name } : null;
      // Append clueLine if action passed
      const clueItems = (actionResult?.clueLineEn)
        ? [{ type: 'npc', en: actionResult.clueLineEn, zh: actionResult.clueLineZh || '', speaker: ch.name, kind: ch.role || '' }]
        : [];
      const allItems = actionItem ? [actionItem, ...npcItems, ...clueItems] : [...npcItems, ...clueItems];
      const base2 = preQueue.slice(0, -1);
      const full2 = [...base2, ...allItems];
      queue = full2;
      idx = full2.length - allItems.length;
      line = allItems[0] || null;
      history = full2;
      notify();
      if (onTurnComplete) onTurnComplete();

      // ── 结束逻辑 ──
      const allowEnd = !elem.states || elem.states.length <= 1 || stateIdx >= elem.states.length - 1;
      const npcTriggeredStop = checkDialogueStop(cleanEn, elem.stop_keywords || []);
      if (elem.aiConfig) {
        // AI NPC: 只信任 farewell 关键词，不信任 dialogue_end
        if (npcTriggeredStop && allowEnd) pendingEnd = true;
      } else {
        // 旧逻辑
        if ((reply.dialogue_end || npcTriggeredStop) && allowEnd) pendingEnd = true;
      }
    } catch (e) {
      if (g !== gen) return;
      loading = false;
      const err = { type: 'npc', en: `[错误] ${e.message}`, zh: `[错误] ${e.message}` };
      // 注:保留原 hook 行为 —— 此处 queue 即 preQueue(已含 playerMsg+placeholder),
      //     再 push playerMsg+err。这是原代码既有写法,④a 不改,留待 parity 验证后再议。
      const updated = [...queue, playerMsg, err];
      queue = updated;
      idx = updated.length - 1;
      line = err;
      notify();
    }
  };

  const genFirstLine = async (elem, onDialogueEnd, onPhraseDone) => {
    if (elem.type !== 'dialogue') return;
    const g = ++gen;
    pendingEnd = false;
    onDialogueEndCb = onDialogueEnd;
    const ch = elem.speakerId ? chars.find((c) => c.id === elem.speakerId) : null;

    // ── 定死开场白：填了就直接用，不走 AI ──
    if (elem.firstLineEn) {
      loading = true;
      notify();
      // 微小延迟让 loading 状态渲染一下
      await new Promise(r => setTimeout(r, 100));
      if (g !== gen) return;
      loading = false;
      const cleanEn = stripEndMarker(elem.firstLineEn);
      const parts = splitDialogueText(cleanEn, elem.firstLineZh || '');
      const npcItems = parts.map((p) => ({ type: 'npc', en: p.en, zh: p.zh, speaker: ch?.name || '', kind: ch?.role || '' }));
      queue = npcItems;
      idx = 0;
      line = npcItems[0] || null;
      notify();
      // Check farewell in preset firstLine too
      const flStop = checkDialogueStop(cleanEn, elem.stop_keywords || []);
      const allowEndFL = !elem.states || elem.states.length <= 1;
      if (flStop && allowEndFL) pendingEnd = true;
      return;
    }

    const firstState = elem.states?.[0];
    const states = elem.states || [];
    const statePrompt = firstState?.prompt || elem.goal || '作为NPC角色，主动说出第一句话';

    const placeholder = { type: 'npc', en: '…', zh: '' };
    queue = [placeholder];
    idx = 0;
    line = placeholder;
    loading = true;
    notify();

    try {
      // —— genFirstLine 的 transport 入参(逐行对应原 hook,刻意不含 personality/speaking/example)——
      const reply = await transport({
        charName: ch?.name || '',
        charRole: ch?.role || '',
        charBackground: ch?.background || '',
        charGender: ch?.gender || '',
        sceneContext: ctx,
        dialogueContext: elem.goal || '',
        completionCondition: elem.completion_condition || '',
        stateGoals: states.map((s) => ({
          label: s.label,
          goal: s.goal || '',
          prompt: s.prompt || '',
          key_lines: s.key_lines || [],
          director_note: s.director_note || '',
        })),
        mood: elem.mood || '',
        allowedTopics: elem.allowed_topics || [],
        forbiddenTopics: elem.forbidden_topics || [],
        sceneExample: elem.example_dialogue || '',
        currentState: firstState?.label || firstState?.name || '',
        statePrompt,
        remainingTurns: elem.max_turns || 99,
        history: [],
        playerMessage: '(The player has just arrived. Initiate conversation.)',
        aiConfig: elem.aiConfig || null,
      });

      if (g !== gen) return;
      loading = false;
      if (reply.phrase_done && onPhraseDone) onPhraseDone();

      // ── Action Engine (genFirstLine) ──
      let actionResultFL = null;
      if (elem.aiConfig) {
        console.log('[AI NPC genFirstLine] reply.slots:', JSON.stringify(reply.slots || {}), 'proposed_action:', reply.proposed_action || '(none)');
        const structuredEval = evaluateStructuredAction(reply, elem, eventRules, eventState);
        actionResultFL = structuredEval.actionResult;
        if (onStructuredDebug) {
          onStructuredDebug({
            kind: 'structured_dialogue',
            phase: 'genFirstLine',
            speakerId: elem.speakerId,
            speakerName: ch?.name || '',
            playerMessage: '',
            rawSlots: { ...(reply.slots || {}) },
            filteredSlots: structuredEval.filteredSlots,
            proposedAction: structuredEval.proposedAction,
            actionAccepted: structuredEval.accepted,
            actionReason: structuredEval.reason,
            failedCondition: structuredEval.failedCondition,
            clueLineEn: actionResultFL?.clueLineEn || null,
            clueLineZh: actionResultFL?.clueLineZh || null,
            successLineEn: actionResultFL?.successLineEn || null,
            successLineZh: actionResultFL?.successLineZh || null,
            roomVariablePatch: actionResultFL?.roomVariablePatch,
            eventVariablePatch: actionResultFL?.eventVariablePatch,
          });
        }
        if (structuredEval.accepted && actionResultFL) {
          console.log('[AI NPC genFirstLine] ✅ action ACCEPTED:', actionResultFL.actionId, 'clueLine:', (actionResultFL.clueLineEn || '').slice(0, 60));
          if (actionResultFL.updatedState) {
            eventState = actionResultFL.updatedState;
            if (onEventStateChange) onEventStateChange(eventState);
          }
          if (onActionApplied) onActionApplied({
            actionId: actionResultFL.actionId,
            updatedState: actionResultFL.updatedState,
            unlockSceneId: actionResultFL.unlockSceneId,
            roomVariablePatch: actionResultFL.roomVariablePatch,
            eventVariablePatch: actionResultFL.eventVariablePatch,
          });
        } else {
          console.log('[AI NPC genFirstLine] ❌ action REJECTED or none proposed');
        }
      }

      const cleanEn = stripEndMarker(reply.en);
      const parts = splitDialogueText(cleanEn, reply.zh);
      const npcItems = parts.map((p) => ({ type: 'npc', en: p.en, zh: p.zh, speaker: ch?.name || '', kind: ch?.role || '' }));
      const actionItem = reply.action_zh ? { type: 'npc_action', en: '', zh: reply.action_zh, speaker: ch?.name || '' } : null;
      const clueItemsFL = (actionResultFL?.clueLineEn)
        ? [{ type: 'npc', en: actionResultFL.clueLineEn, zh: actionResultFL.clueLineZh || '', speaker: ch?.name || '', kind: ch?.role || '' }]
        : [];
      const items = actionItem ? [actionItem, ...npcItems, ...clueItemsFL] : [...npcItems, ...clueItemsFL];
      queue = items;
      idx = 0;
      line = items[0] || null;
      history = items;
      notify();

      const allowEndFL = !elem.states || elem.states.length <= 1;
      const npcFLStop = checkDialogueStop(cleanEn, elem.stop_keywords || []);
      if (elem.aiConfig) {
        if (npcFLStop && allowEndFL) pendingEnd = true;
      } else {
        if ((reply.dialogue_end || npcFLStop) && allowEndFL) pendingEnd = true;
      }
    } catch (e) {
      if (g !== gen) return;
      loading = false;
      const err = { type: 'npc', en: `[错误] ${e.message}`, zh: `[错误] ${e.message}` };
      queue = [err];
      idx = 0;
      line = err;
      notify();
    }
  };

  // —— 读写接口 ——
  const getState = () => ({ queue, idx, line, loading });
  const getInput = () => input;
  const setInput = (v) => { input = v; notify(); };
  const setContext = (newSceneContext, newCharacters) => {
    ctx = newSceneContext;
    chars = newCharacters || [];
  };

  const setEventState = (rules, state) => {
    eventRules = rules || [];
    eventState = state || { variables: {}, triggeredActionIds: [] };
  };

  const getEventState = () => eventState;

  const setOnEventStateChange = (cb) => { onEventStateChange = cb; };
  const setOnActionApplied = (cb) => { onActionApplied = cb; };
  const setOnStructuredDebug = (cb) => { onStructuredDebug = cb; };

  return { send, genFirstLine, advance, reset, show, getState, getInput, setInput, setContext,
    setEventState, getEventState, setOnEventStateChange, setOnActionApplied, setOnStructuredDebug, history: () => history };
}
