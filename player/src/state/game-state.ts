/**
 * game-state.ts — 纯游戏规则函数
 * 零 React 依赖，可直接单元测试。
 * 所有函数返回新对象，不修改入参。
 */

import type {
  ConditionGroup,
  ConditionNode,
  EventEndResult,
  GameData,
  GameEvent,
  LocationPoint,
  RuntimeGameState,
  ScenePrompt,
} from '../data/types';

// ══════════════════════════ 常量 ══════════════════════════

export const TIME_SLOTS = ['上午', '下午', '晚上'] as const;
export const MAX_DAY = 6;
export const POINTS_PER_SLOT = 3;

// ══════════════════════════ 工具 ══════════════════════════

function dayLabel(n: number): string {
  return `Day${n}`;
}

function dayFromLabel(label: string): number {
  const m = label.match(/^Day(\d+)$/i);
  return m ? parseInt(m[1], 10) : 1;
}

// ══════════════════════════ 查询 ══════════════════════════

export function findPointById(data: GameData, pointId: string): LocationPoint | undefined {
  return data.points?.find(p => p.id === pointId);
}

export function findScenePromptByEventId(data: GameData, eventId: string): ScenePrompt | undefined {
  return data.scenePrompts?.find(sp => sp.eventId === eventId);
}

export function findEventById(data: GameData, eventId: string): GameEvent | undefined {
  return data.events?.find(e => e.id === eventId);
}

/** 根据 pointId 找到它所属的 zoneId */
export function findZoneIdByPointId(data: GameData, pointId: string): string {
  const point = findPointById(data, pointId);
  return point?.zoneId || '';
}

/** 某 zone 下所有 point ids */
export function getPointsInZone(data: GameData, zoneId: string): string[] {
  return (data.points || []).filter(p => p.zoneId === zoneId).map(p => p.id);
}

/** 某 zone 是否在当前天数范围内可用 */
function isZoneAvailableInDay(data: GameData, zoneId: string, day: number): boolean {
  const zone = data.zones?.find(z => z.id === zoneId);
  if (!zone) return false;
  if (!zone.availableDays || zone.availableDays.length === 0) return true;
  return zone.availableDays.includes(dayLabel(day));
}

// ══════════════════════════ 核心规则 ══════════════════════════

/** 创建初始状态 */
export function createInitialState(data: GameData): RuntimeGameState {
  const allPointIds = (data.points || []).map(p => p.id);

  return {
    phase: 'map',
    currentEventId: null,
    day: 1,
    slot: '上午',
    pointsLeft: POINTS_PER_SLOT,
    unlockedPointIds: allPointIds,
    completedEventIds: [],
    collectedRewardIds: [],
    metCharacterIds: [],
    learnedWordIds: [],
  };
}

/** 玩家能否前往该地点？ */
export function canTravelTo(state: RuntimeGameState, pointId: string, data: GameData): boolean {
  if (!state.unlockedPointIds.includes(pointId)) return false;
  const point = findPointById(data, pointId);
  if (!point) return false;

  if (point.availableDays && point.availableDays.length > 0) {
    if (!point.availableDays.includes(dayLabel(state.day))) return false;
  }

  if (point.availableTimeSlots && point.availableTimeSlots.length > 0) {
    if (!point.availableTimeSlots.includes(state.slot)) return false;
  }

  return true;
}

/** 获取当前可前往的所有地点 */
export function getAvailablePoints(state: RuntimeGameState, data: GameData): LocationPoint[] {
  return (data.points || []).filter(p => canTravelTo(state, p.id, data));
}

/** 在某地点寻找当前可触发的事件 */
export function findTriggeredEvents(state: RuntimeGameState, pointId: string, data: GameData): GameEvent[] {
  const label = dayLabel(state.day);
  return (data.events || []).filter(e => {
    if (e.pointId !== pointId) return false;
    if (e.day !== label) return false;
    if (e.timeSlot !== state.slot) return false;
    if (state.completedEventIds.includes(e.id)) return false;

    const prereqs = e.prerequisiteEventIds || [];
    if (prereqs.length > 0 && !prereqs.every(pid => state.completedEventIds.includes(pid))) {
      return false;
    }

    return true;
  });
}

/** 获取所有当前可触发的事件（全局扫描） */
export function getAllAvailableEvents(state: RuntimeGameState, data: GameData): GameEvent[] {
  const points = getAvailablePoints(state, data);
  const pointIds = new Set(points.map(p => p.id));
  const label = dayLabel(state.day);

  return (data.events || []).filter(e => {
    if (!pointIds.has(e.pointId)) return false;
    if (e.day !== label) return false;
    if (e.timeSlot !== state.slot) return false;
    if (state.completedEventIds.includes(e.id)) return false;

    const prereqs = e.prerequisiteEventIds || [];
    if (prereqs.length > 0 && !prereqs.every(pid => state.completedEventIds.includes(pid))) {
      return false;
    }

    return true;
  });
}

// ══════════════════════════ 时间 ══════════════════════════

export function spendPoint(state: RuntimeGameState): RuntimeGameState {
  if (state.pointsLeft <= 0) return state;
  return { ...state, pointsLeft: state.pointsLeft - 1 };
}

export function advanceTimeSlot(state: RuntimeGameState): RuntimeGameState {
  const idx = TIME_SLOTS.indexOf(state.slot as any);
  if (idx < 0) return { ...state, slot: TIME_SLOTS[0], pointsLeft: POINTS_PER_SLOT };

  if (idx < TIME_SLOTS.length - 1) {
    return { ...state, slot: TIME_SLOTS[idx + 1], pointsLeft: POINTS_PER_SLOT };
  }

  const nextDay = state.day + 1;
  return {
    ...state,
    day: nextDay,
    slot: TIME_SLOTS[0],
    pointsLeft: POINTS_PER_SLOT,
  };
}

/** 时段结束时自动推进（AP 耗尽时调用） */
export function maybeAdvanceSlot(state: RuntimeGameState): RuntimeGameState {
  if (state.pointsLeft <= 0) return advanceTimeSlot(state);
  return state;
}

// ══════════════════════════ 结局条件评估 ══════════════════════════

/** 评估单个 ConditionNode */
function evaluateConditionNode(node: ConditionNode, state: RuntimeGameState, _data: GameData): boolean {
  switch (node.type) {
    case 'event':
      return state.completedEventIds.includes(node.eventId || '');
    case 'item':
      return state.collectedRewardIds.includes(node.itemId || '');
    case 'day': {
      if (!node.dayOp || !node.dayValue) return false;
      const targetDay = parseInt(node.dayValue, 10);
      if (Number.isNaN(targetDay)) return false;

      switch (node.dayOp) {
        case '>=':
          return state.day >= targetDay;
        case '<=':
          return state.day <= targetDay;
        case '==':
          return state.day === targetDay;
        case '>':
          return state.day > targetDay;
        case '<':
          return state.day < targetDay;
        default:
          return false;
      }
    }
    case 'time':
      return state.slot === node.timeValue;
    case 'affection':
      return false;
    case 'flag':
      return false;
    default:
      return false;
  }
}

/** 递归评估 ConditionGroup 树 */
function evaluateConditionGroup(group: ConditionGroup, state: RuntimeGameState, data: GameData): boolean {
  const groupResults = (group.groups || []).map(g => evaluateConditionGroup(g, state, data));
  const nodeResults = (group.nodes || []).map(n => evaluateConditionNode(n, state, data));
  const allResults = [...groupResults, ...nodeResults];

  if (allResults.length === 0) return true;
  if (group.operator === 'AND') return allResults.every(Boolean);
  return allResults.some(Boolean);
}

// ══════════════════════════ 结算 ══════════════════════════

export function isEndingReached(state: RuntimeGameState, data: GameData): boolean {
  if (state.day > MAX_DAY) return true;

  const rules = data.endingRules || [];
  for (const rule of rules) {
    if (!rule.conditions || rule.conditions.length === 0) return true;
    const allPass = rule.conditions.every(group => evaluateConditionGroup(group, state, data));
    if (allPass) return true;
  }

  return false;
}

/** 记录事件完成 */
export function completeEvent(state: RuntimeGameState, eventId: string, data: GameData): RuntimeGameState {
  if (state.completedEventIds.includes(eventId)) return state;

  const next = {
    ...state,
    completedEventIds: [...state.completedEventIds, eventId],
  };

  const sp = findScenePromptByEventId(data, eventId);
  if (sp && sp.sceneBlocks) {
    const newRewards: string[] = [];
    for (const block of sp.sceneBlocks) {
      for (const el of block.elements || []) {
        if (el.rewardAssetId && !next.collectedRewardIds.includes(el.rewardAssetId)) {
          newRewards.push(el.rewardAssetId);
        }
      }
    }

    if (newRewards.length > 0) {
      return {
        ...next,
        collectedRewardIds: [...next.collectedRewardIds, ...newRewards],
      };
    }
  }

  return next;
}

/** 检查解锁——事件完成后解锁后继地点 */
export function checkUnlocks(state: RuntimeGameState, data: GameData): RuntimeGameState {
  const newPointIds = [...state.unlockedPointIds];

  for (const eventId of state.completedEventIds) {
    const ev = findEventById(data, eventId);
    if (!ev || !ev.nextEventIds) continue;

    for (const nextEventId of ev.nextEventIds) {
      const nextEv = findEventById(data, nextEventId);
      if (nextEv && nextEv.pointId && !newPointIds.includes(nextEv.pointId)) {
        newPointIds.push(nextEv.pointId);

        const zoneId = findZoneIdByPointId(data, nextEv.pointId);
        if (zoneId && isZoneAvailableInDay(data, zoneId, state.day)) {
          for (const pid of getPointsInZone(data, zoneId)) {
            if (!newPointIds.includes(pid)) newPointIds.push(pid);
          }
        }
      }
    }
  }

  if (newPointIds.length !== state.unlockedPointIds.length) {
    return { ...state, unlockedPointIds: newPointIds };
  }

  return state;
}

// ══════════════════════════ 词典收集 ══════════════════════════

/**
 * 从文本里提取 {word} 标记，匹配 dictionary 里的词条，
 * 返回匹配到的 entry id 列表，用于对话/旁白播放时自动收集。
 */
export function collectWordsFromText(text: string, dictionary: { id: string; word: string }[]): string[] {
  if (!text || dictionary.length === 0) return [];

  const re = /\{([^}]+)\}/g;
  const ids: string[] = [];
  let m: RegExpExecArray | null;

  while ((m = re.exec(text)) !== null) {
    const word = m[1].trim();
    const entry = dictionary.find(d => d.word === word);
    if (entry && !ids.includes(entry.id)) ids.push(entry.id);
  }

  return ids;
}

/** 批量添加已学词条 */
export function addLearnedWords(state: RuntimeGameState, wordIds: string[]): RuntimeGameState {
  if (wordIds.length === 0) return state;
  const newIds = wordIds.filter(id => !state.learnedWordIds.includes(id));
  if (newIds.length === 0) return state;
  return { ...state, learnedWordIds: [...state.learnedWordIds, ...newIds] };
}

// ══════════════════════════ 退出分流 ══════════════════════════

/** 场景播完后按事件退出路由处理 */
export function applyExit(state: RuntimeGameState, exit: EventEndResult): RuntimeGameState {
  let next = { ...state };

  if (exit.rewards.length > 0) {
    const newRewards = exit.rewards.filter(r => !next.collectedRewardIds.includes(r));
    if (newRewards.length > 0) {
      next = { ...next, collectedRewardIds: [...next.collectedRewardIds, ...newRewards] };
    }
  }

  switch (exit.route) {
    case 'return_map':
      return maybeAdvanceSlot(spendPoint({ ...next, phase: 'map', currentEventId: null }));
    case 'next_event':
      if (!exit.targetEventId) {
        return { ...next, phase: 'map', currentEventId: null };
      }
      return { ...next, phase: 'scene', currentEventId: exit.targetEventId };
    case 'ending':
      return { ...next, phase: 'ending', currentEventId: null };
    default:
      return next;
  }
}

// ══════════════════════════ 路由 ══════════════════════════

/** 单一决策点：启动时跑，每次场景播完也跑 */
export function route(state: RuntimeGameState, data: GameData): RuntimeGameState {
  if (isEndingReached(state, data)) {
    return { ...state, phase: 'ending', currentEventId: null };
  }

  if (state.phase === 'scene' && state.currentEventId) {
    if (findEventById(data, state.currentEventId)) {
      return state;
    }
    state = { ...state, phase: 'map', currentEventId: null };
  }

  const forced = (data.events || []).find(e =>
    e.type === '强制事件' &&
    !state.completedEventIds.includes(e.id) &&
    e.day === dayLabel(state.day) &&
    e.timeSlot === state.slot
  );

  if (forced) {
    return { ...state, phase: 'scene', currentEventId: forced.id };
  }

  return { ...state, phase: 'map', currentEventId: null };
}

// ══════════════════════════ Reducer ══════════════════════════

/** GameLoop 的状态变更指令类型 */
export type GameAction =
  | { type: 'START_EVENT'; eventId: string }
  | { type: 'SCENE_COMPLETE'; eventId: string; exit: EventEndResult }
  | { type: 'COLLECT_WORDS'; wordIds: string[] }
  | { type: 'ADVANCE_TIME' };

/**
 * 游戏状态 reducer — 编排纯规则函数的调用顺序。
 * 本身不实现任何业务规则，只负责按顺序串起 game-state 里的函数。
 */
export function makeReducer(data: GameData) {
  return (state: RuntimeGameState, action: GameAction): RuntimeGameState => {
    switch (action.type) {
      case 'START_EVENT':
        return { ...state, phase: 'scene', currentEventId: action.eventId };
      case 'SCENE_COMPLETE': {
        const afterReward = checkUnlocks(completeEvent(state, action.eventId, data), data);
        const afterExit = applyExit(afterReward, action.exit);
        return route(afterExit, data);
      }
      case 'COLLECT_WORDS':
        return addLearnedWords(state, action.wordIds);
      case 'ADVANCE_TIME':
        return route(advanceTimeSlot(state), data);
      default:
        return state;
    }
  };
}
