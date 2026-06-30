/**
 * game-state.ts 单元测试
 * 覆盖：时间推进、事件匹配、路由分流、解锁链、结局检测、applyExit 边界
 */
import { describe, expect, it } from 'vitest';
import {
  POINTS_PER_SLOT,
  advanceTimeSlot,
  applyExit,
  canTravelTo,
  checkUnlocks,
  completeEvent,
  createInitialState,
  findTriggeredEvents,
  isEndingReached,
  maybeAdvanceSlot,
  route,
  spendPoint,
} from '../game-state';
import type { GameData, GameEvent } from '../../data/types';

function makeMinimalData(overrides: Partial<GameData> = {}): GameData {
  return {
    areas: [],
    zones: [],
    points: [],
    characters: [],
    events: [],
    scenePrompts: [],
    rewards: [],
    assets: [],
    dictionary: [],
    endingRules: [],
    ...overrides,
  };
}

function makeEvent(overrides: Partial<GameEvent> = {}): GameEvent {
  return {
    id: 'ev_1',
    name: '测试',
    type: '普通事件',
    day: 'Day1',
    timeSlot: '上午',
    pointId: 'p1',
    zoneId: '',
    characterIds: [],
    prerequisiteEventIds: [],
    rewardIds: [],
    nextEventIds: [],
    dialogueId: '',
    description: '',
    ...overrides,
  };
}

describe('createInitialState', () => {
  it('初始为 map phase, Day 1 上午, AP=3', () => {
    const s = createInitialState(makeMinimalData());
    expect(s.phase).toBe('map');
    expect(s.day).toBe(1);
    expect(s.slot).toBe('上午');
    expect(s.pointsLeft).toBe(POINTS_PER_SLOT);
  });

  it('自动解锁所有 points', () => {
    const data = makeMinimalData({
      points: [
        { id: 'p1', name: 'A', emoji: 'X', zoneId: 'z1', description: '', availableDays: [], availableTimeSlots: [], mainFunction: '', backgroundAssetId: '' },
        { id: 'p2', name: 'B', emoji: 'X', zoneId: 'z1', description: '', availableDays: [], availableTimeSlots: [], mainFunction: '', backgroundAssetId: '' },
      ],
    });
    expect(createInitialState(data).unlockedPointIds).toEqual(['p1', 'p2']);
  });
});

describe('时间推进', () => {
  it('spendPoint -1', () => {
    const s = createInitialState(makeMinimalData());
    expect(spendPoint(s).pointsLeft).toBe(POINTS_PER_SLOT - 1);
  });

  it('spendPoint 不下穿 0', () => {
    const s = { ...createInitialState(makeMinimalData()), pointsLeft: 0 };
    expect(spendPoint(s).pointsLeft).toBe(0);
  });

  it('上午→下午', () => {
    const s = { ...createInitialState(makeMinimalData()), slot: '上午', pointsLeft: 0 };
    const s2 = advanceTimeSlot(s);
    expect(s2.slot).toBe('下午');
    expect(s2.pointsLeft).toBe(POINTS_PER_SLOT);
    expect(s2.day).toBe(1);
  });

  it('下午→晚上', () => {
    const s = { ...createInitialState(makeMinimalData()), slot: '下午' };
    expect(advanceTimeSlot(s).slot).toBe('晚上');
  });

  it('晚上→次日上午', () => {
    const s = { ...createInitialState(makeMinimalData()), slot: '晚上', day: 1 };
    const s2 = advanceTimeSlot(s);
    expect(s2.day).toBe(2);
    expect(s2.slot).toBe('上午');
  });

  it('maybeAdvanceSlot: AP>0 不进', () => {
    const s = { ...createInitialState(makeMinimalData()), pointsLeft: 2 };
    expect(maybeAdvanceSlot(s).slot).toBe(s.slot);
  });

  it('maybeAdvanceSlot: AP=0 进', () => {
    const s = { ...createInitialState(makeMinimalData()), slot: '上午', pointsLeft: 0 };
    expect(maybeAdvanceSlot(s).slot).toBe('下午');
  });
});

describe('isEndingReached', () => {
  it('day > 6 true', () => {
    const s = { ...createInitialState(makeMinimalData()), day: 7 };
    expect(isEndingReached(s, makeMinimalData())).toBe(true);
  });

  it('day <= 6 false', () => {
    const s = { ...createInitialState(makeMinimalData()), day: 6 };
    expect(isEndingReached(s, makeMinimalData())).toBe(false);
  });
});

describe('findTriggeredEvents', () => {
  it('day+slot+pointId 全匹配返回', () => {
    const data = makeMinimalData({
      events: [makeEvent({ id: 'ev1', day: 'Day1', timeSlot: '上午', pointId: 'p1' })],
      points: [{ id: 'p1', name: 'X', emoji: '', zoneId: 'z1', description: '', availableDays: [], availableTimeSlots: [], mainFunction: '', backgroundAssetId: '' }],
    });
    const s = createInitialState(data);
    expect(findTriggeredEvents(s, 'p1', data)).toHaveLength(1);
  });

  it('已完成不返回', () => {
    const data = makeMinimalData({
      events: [makeEvent({ id: 'ev1', day: 'Day1', timeSlot: '上午', pointId: 'p1' })],
    });
    const s = { ...createInitialState(data), completedEventIds: ['ev1'] };
    expect(findTriggeredEvents(s, 'p1', data)).toHaveLength(0);
  });

  it('前置不满足不返回(AND)', () => {
    const data = makeMinimalData({
      events: [makeEvent({ id: 'ev2', day: 'Day1', timeSlot: '上午', pointId: 'p1', prerequisiteEventIds: ['ev1'] })],
    });
    const s = createInitialState(data);
    expect(findTriggeredEvents(s, 'p1', data)).toHaveLength(0);
  });

  it('前置满足返回', () => {
    const data = makeMinimalData({
      events: [makeEvent({ id: 'ev2', day: 'Day1', timeSlot: '上午', pointId: 'p1', prerequisiteEventIds: ['ev1'] })],
    });
    const s = { ...createInitialState(data), completedEventIds: ['ev1'] };
    expect(findTriggeredEvents(s, 'p1', data)).toHaveLength(1);
  });

  it('day 不匹配不返回', () => {
    const data = makeMinimalData({
      events: [makeEvent({ id: 'ev1', day: 'Day2', timeSlot: '上午', pointId: 'p1' })],
    });
    expect(findTriggeredEvents(createInitialState(data), 'p1', data)).toHaveLength(0);
  });
});

describe('canTravelTo', () => {
  it('已解锁无时间限制可前往', () => {
    const data = makeMinimalData({
      points: [{ id: 'p1', name: 'X', emoji: '', zoneId: 'z1', description: '', availableDays: [], availableTimeSlots: [], mainFunction: '', backgroundAssetId: '' }],
    });
    expect(canTravelTo(createInitialState(data), 'p1', data)).toBe(true);
  });

  it('未解锁不可前往', () => {
    const data = makeMinimalData({
      points: [{ id: 'p2', name: 'X', emoji: '', zoneId: 'z1', description: '', availableDays: [], availableTimeSlots: [], mainFunction: '', backgroundAssetId: '' }],
    });
    const s = { ...createInitialState(data), unlockedPointIds: ['p1'] };
    expect(canTravelTo(s, 'p2', data)).toBe(false);
  });

  it('时段不匹配不可前往', () => {
    const data = makeMinimalData({
      points: [{ id: 'p1', name: 'X', emoji: '', zoneId: 'z1', description: '', availableDays: [], availableTimeSlots: ['晚上'], mainFunction: '', backgroundAssetId: '' }],
    });
    const s = { ...createInitialState(data), slot: '上午' };
    expect(canTravelTo(s, 'p1', data)).toBe(false);
  });
});

describe('completeEvent + checkUnlocks', () => {
  it('标记完成', () => {
    const s = createInitialState(makeMinimalData());
    expect(completeEvent(s, 'ev1', makeMinimalData()).completedEventIds).toContain('ev1');
  });

  it('重复完成无副作用', () => {
    const s = { ...createInitialState(makeMinimalData()), completedEventIds: ['ev1'] };
    expect(completeEvent(s, 'ev1', makeMinimalData()).completedEventIds).toEqual(['ev1']);
  });

  it('解锁后继地点', () => {
    const data = makeMinimalData({
      points: [
        { id: 'pA', name: 'A', emoji: '', zoneId: 'z1', description: '', availableDays: [], availableTimeSlots: [], mainFunction: '', backgroundAssetId: '' },
        { id: 'pB', name: 'B', emoji: '', zoneId: 'z2', description: '', availableDays: [], availableTimeSlots: [], mainFunction: '', backgroundAssetId: '' },
      ],
      zones: [
        { id: 'z1', name: 'Z1', emoji: '', areaId: 'a1', description: '', availableDays: [], availableTimeSlots: [] },
        { id: 'z2', name: 'Z2', emoji: '', areaId: 'a1', description: '', availableDays: [], availableTimeSlots: [] },
      ],
      events: [
        makeEvent({ id: 'evA', pointId: 'pA', nextEventIds: ['evB'] }),
        makeEvent({ id: 'evB', pointId: 'pB' }),
      ],
    });
    const s = { ...createInitialState(data), completedEventIds: ['evA'] };
    expect(checkUnlocks(s, data).unlockedPointIds).toContain('pB');
  });
});

describe('route 三分支', () => {
  it('day>6 → ending', () => {
    const s = { ...createInitialState(makeMinimalData()), day: 7 };
    expect(route(s, makeMinimalData()).phase).toBe('ending');
  });

  it('强制事件未完成 → scene', () => {
    const data = makeMinimalData({
      events: [makeEvent({ id: 'tut', type: '强制事件', day: 'Day1', timeSlot: '上午' })],
    });
    const r = route(createInitialState(data), data);
    expect(r.phase).toBe('scene');
    expect(r.currentEventId).toBe('tut');
  });

  it('无强制无结局 → map', () => {
    expect(route(createInitialState(makeMinimalData()), makeMinimalData()).phase).toBe('map');
  });

  it('scene phase 保留有效 currentEventId', () => {
    const data = makeMinimalData({
      events: [makeEvent({ id: 'ev_scene' })],
    });
    const s = { ...createInitialState(data), phase: 'scene' as const, currentEventId: 'ev_scene' };
    const r = route(s, data);
    expect(r.phase).toBe('scene');
    expect(r.currentEventId).toBe('ev_scene');
  });
});

describe('applyExit', () => {
  it('return_map → 扣点并回 map', () => {
    const s = { ...createInitialState(makeMinimalData()), phase: 'scene' as const, currentEventId: 'ev1' };
    const out = applyExit(s, { route: 'return_map', rewards: [] });
    expect(out.phase).toBe('map');
    expect(out.currentEventId).toBeNull();
    expect(out.pointsLeft).toBe(POINTS_PER_SLOT - 1);
  });

  it('next_event → 切到 scene 且不扣点', () => {
    const s = createInitialState(makeMinimalData());
    const out = applyExit(s, { route: 'next_event', targetEventId: 'ev2', rewards: [] });
    expect(out.phase).toBe('scene');
    expect(out.currentEventId).toBe('ev2');
    expect(out.pointsLeft).toBe(POINTS_PER_SLOT);
  });

  it('ending → 进入 ending', () => {
    const s = { ...createInitialState(makeMinimalData()), phase: 'scene' as const, currentEventId: 'ev1' };
    const out = applyExit(s, { route: 'ending', rewards: [] });
    expect(out.phase).toBe('ending');
    expect(out.currentEventId).toBeNull();
  });

  it('next_event 缺 targetEventId → 回 map', () => {
    const s = { ...createInitialState(makeMinimalData()), phase: 'scene' as const, currentEventId: 'ev1' };
    const out = applyExit(s, { route: 'next_event', rewards: [] });
    expect(out.phase).toBe('map');
    expect(out.currentEventId).toBeNull();
    expect(out.pointsLeft).toBe(POINTS_PER_SLOT);
  });

  it('next_event 不校验 target 是否存在', () => {
    const s = createInitialState(makeMinimalData());
    const out = applyExit(s, { route: 'next_event', targetEventId: 'missing-event', rewards: [] });
    expect(out.phase).toBe('scene');
    expect(out.currentEventId).toBe('missing-event');
  });

  it('rewards 去重', () => {
    const s = { ...createInitialState(makeMinimalData()), collectedRewardIds: ['r1'] };
    const out = applyExit(s, { route: 'return_map', rewards: ['r1', 'r2'] });
    expect(out.collectedRewardIds).toEqual(['r1', 'r2']);
  });
});

/** 模拟 ScenePlayer handleAdvance 的 block 出口优先级 */
function resolveBlockExit(block: any): string {
  if (block.completionAction) {
    const ca = block.completionAction;
    if (ca.type === 'hold') return 'hold';
    if (ca.targetBlockId && ['next_block', 'choice_branch', 'random_branch'].includes(ca.type)) {
      return `completionAction:${ca.type}→${ca.targetBlockId}`;
    }
  }

  if (block.branches?.length > 0) return 'branches:random';

  const lastEl = block.elements?.slice(-1)[0];
  if (lastEl?.next_scene_id) return `next_scene_id→${lastEl.next_scene_id}`;

  return 'default:next_element';
}

describe('Block 出口优先级', () => {
  it('completionAction 优先于 branches', () => {
    const block = {
      completionAction: { type: 'next_block', targetBlockId: 'blockB' },
      branches: [{ id: 'br1', next_scene_id: 'blockC', weight: 1 }],
      elements: [],
    };
    expect(resolveBlockExit(block)).toBe('completionAction:next_block→blockB');
  });

  it('branches 优先于 next_scene_id', () => {
    const block = {
      branches: [{ id: 'br1', next_scene_id: 'blockC', weight: 1 }],
      elements: [{ type: 'narration', next_scene_id: 'blockD' }],
    };
    expect(resolveBlockExit(block)).toBe('branches:random');
  });

  it('hold 停住不继续', () => {
    const block = {
      completionAction: { type: 'hold' },
      branches: [{ id: 'br1', next_scene_id: 'blockC', weight: 1 }],
    };
    expect(resolveBlockExit(block)).toBe('hold');
  });

  it('choice_branch 和 random_branch 也参与出口', () => {
    expect(resolveBlockExit({ completionAction: { type: 'choice_branch', targetBlockId: 'blockX' } })).toBe('completionAction:choice_branch→blockX');
    expect(resolveBlockExit({ completionAction: { type: 'random_branch', targetBlockId: 'blockY' } })).toBe('completionAction:random_branch→blockY');
  });
});
