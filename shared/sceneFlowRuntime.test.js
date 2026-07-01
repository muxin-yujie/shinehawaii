/**
 * sceneFlowRuntime.test.js — Room 生命周期状态机测试
 * 运行: node shared/sceneFlowRuntime.test.js
 */

import assert from 'node:assert';
import { createSceneFlowRuntime } from './sceneFlowRuntime.js';

let passed = 0; let failed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (e) { failed++; console.error(`FAIL: ${name}\n  ${e.message}`); }
}

// ═══════════ Airport test data ═══════════

const blocks = [
  { id: 'belt_start',    positionVariantId: 'v6', scene_name: '行李转盘初始' },
  { id: 'belt_done',     positionVariantId: 'v6', scene_name: '行李转盘已交流' },
  { id: 'desk_empty',    positionVariantId: 'v3', scene_name: '问讯处无人' },
  { id: 'desk_staff',    positionVariantId: 'v2', scene_name: '问讯处工作人员' },
  { id: 'desk_done',     positionVariantId: 'v1', scene_name: '问讯处已处理' },
  { id: 'hall_empty',    positionVariantId: 'v5', scene_name: '到达大厅空' },
  { id: 'hall_guide',    positionVariantId: 'v4', scene_name: '到达大厅导游' },
  // 互动 Block
  { id: 'lady_talk',     positionVariantId: 'v6', completionAction: { type: 'return_position' }, scene_name: 'Lady对话' },
  { id: 'staff_talk',    positionVariantId: 'v2', completionAction: { type: 'return_position' }, scene_name: '工作人员对话' },
  { id: 'guide_talk',    positionVariantId: 'v4', completionAction: { type: 'leave_room' }, scene_name: '导游对话' },
  // 主流程
  { id: 'before_airport', scene_name: '到达机场前' },
  { id: 'after_airport',  scene_name: '离开机场后' },
];

const rooms = [
  { id: 'airport', name: '机场', entryPositionId: 'belt',
    variableDefinitions: [
      { key: 'talkedToLady', type: 'boolean', initialValue: false },
      { key: 'hasLuggage',   type: 'boolean', initialValue: false },
      { key: 'hasTicket',    type: 'boolean', initialValue: false },
    ] },
];

const positions = [
  { id: 'belt', roomId: 'airport', name: '行李转盘', mapX: 30, mapY: 50 },
  { id: 'desk', roomId: 'airport', name: '问讯处',   mapX: 50, mapY: 50 },
  { id: 'hall', roomId: 'airport', name: '到达大厅', mapX: 70, mapY: 50 },
  { id: 'exit', roomId: 'airport', name: '出口',     mapX: 70, mapY: 80,
    unlockConditions: [{ source: 'room_variable', key: 'hasTicket', operator: 'equals', value: true }] },
];

const variants = [
  { id: 'v1', positionId: 'desk', name: '已处理完毕', isDefault: false,
    conditions: [{ source:'room_variable', key:'hasLuggage', operator:'equals', value:true }], entryBlockId:'desk_done' },
  { id: 'v2', positionId: 'desk', name: '工作人员', isDefault: false,
    conditions: [
      { source:'room_variable', key:'talkedToLady', operator:'equals', value:true },
      { source:'room_variable', key:'hasLuggage', operator:'equals', value:false },
    ], entryBlockId:'desk_staff' },
  { id: 'v3', positionId: 'desk', name: '无人', isDefault: true, entryBlockId:'desk_empty' },

  { id: 'v4', positionId: 'hall', name: '导游出现', isDefault: false,
    conditions: [{ source:'room_variable', key:'hasLuggage', operator:'equals', value:true }], entryBlockId:'hall_guide' },
  { id: 'v5', positionId: 'hall', name: '无导游', isDefault: true, entryBlockId:'hall_empty' },

  { id: 'v6', positionId: 'belt', name: '已交流', isDefault: false,
    conditions: [{ source:'room_variable', key:'talkedToLady', operator:'equals', value:true }], entryBlockId:'belt_done' },
  { id: 'v7', positionId: 'belt', name: '默认', isDefault: true, entryBlockId:'belt_start' },
];

const connections = [
  { id: 'c1', roomId:'airport', fromPositionId:'belt', toPositionId:'desk', fromDirection:'right',toDirection:'left' },
  { id: 'c2', roomId:'airport', fromPositionId:'desk', toPositionId:'belt', fromDirection:'left',toDirection:'right' },
  { id: 'c3', roomId:'airport', fromPositionId:'desk', toPositionId:'hall', fromDirection:'right',toDirection:'left' },
  { id: 'c4', roomId:'airport', fromPositionId:'hall', toPositionId:'desk', fromDirection:'left',toDirection:'right' },
];

const mainFlowNodes = [
  { id: 'n1', kind: 'block', blockId: 'before_airport', nextNodeId: 'n2' },
  { id: 'n2', kind: 'room', roomId: 'airport', nextNodeId: 'n3' },
  { id: 'n3', kind: 'block', blockId: 'after_airport' },
];

function makeRuntime() {
  let completed = null;
  const rt = createSceneFlowRuntime({
    blocks, rooms, positions, variants, connections, mainFlowNodes,
    onRoomCompleted: (roomId) => { completed = roomId; },
    onStateChanged: () => {},
  });
  return { rt, getCompleted: () => completed };
}

// ═══════════ Helpers ═══════════

/** enterRoom 后自动播放入口 block → completeBlock 回到 idle */
function enterRoomAndSettle(rt) {
  rt.enterRoom('airport');
  rt.completeBlock(); // 播完入口 block → idle
}

/** navigateRoom 后自动播放入口 block → completeBlock 回到 idle */
function navigateAndSettle(rt, dir) {
  const ok = rt.navigateRoom(dir);
  if (ok) rt.completeBlock(); // 播完目标 position 入口 block → idle
  return ok;
}

// ═══════════ Tests ═══════════

test('enterRoom 后自动播放入口 block（phase=interaction）', () => {
  const { rt } = makeRuntime();
  rt.enterRoom('airport');
  const s = rt.getState();
  assert.strictEqual(s.phase, 'interaction');
  assert.strictEqual(s.currentPositionId, 'belt');
  assert.strictEqual(s.currentBlockId, 'belt_start');
  assert.strictEqual(s.roomVariables.talkedToLady, false);
});

test('入口 block 播完后回到 idle', () => {
  const { rt } = makeRuntime();
  enterRoomAndSettle(rt);
  const s = rt.getState();
  assert.strictEqual(s.phase, 'idle');
  assert.strictEqual(s.currentPositionId, 'belt');
  assert.strictEqual(s.currentBlockId, 'belt_start');
});

test('interaction 中不能导航', () => {
  const { rt } = makeRuntime();
  enterRoomAndSettle(rt);
  rt.startInteraction('lady_talk');
  assert.strictEqual(rt.getState().phase, 'interaction');
  assert.strictEqual(rt.navigateRoom('right'), false);
});

test('idle 可以导航到邻接 Position', () => {
  const { rt } = makeRuntime();
  enterRoomAndSettle(rt);
  assert.strictEqual(navigateAndSettle(rt, 'right'), true);
  assert.strictEqual(rt.getState().currentPositionId, 'desk');
  assert.strictEqual(rt.getState().currentBlockId, 'desk_empty');
});

test('谈话后 return_position 刷新 Variant', () => {
  const { rt } = makeRuntime();
  enterRoomAndSettle(rt);
  assert.strictEqual(rt.getState().currentPositionId, 'belt');
  rt.startInteraction('lady_talk');
  assert.strictEqual(rt.getState().phase, 'interaction');
  rt.applyRoomVariablePatch({ talkedToLady: true });
  rt.completeBlock(); // return_position → 重选 Variant → 自动播放入口 block
  rt.completeBlock(); // 播完入口 block → idle
  const s = rt.getState();
  assert.strictEqual(s.phase, 'idle');
  assert.strictEqual(s.currentPositionId, 'belt');
  assert.strictEqual(s.currentBlockId, 'belt_done');
});

test('拿到行李后问讯处显示已处理', () => {
  const { rt } = makeRuntime();
  enterRoomAndSettle(rt);
  rt.applyRoomVariablePatch({ talkedToLady: true });
  rt.applyRoomVariablePatch({ hasLuggage: true });
  navigateAndSettle(rt, 'right'); // belt → desk
  assert.strictEqual(rt.getState().currentBlockId, 'desk_done');
});

test('leave_room 触发 onRoomCompleted + 跳转主流程后继', () => {
  const { rt, getCompleted } = makeRuntime();
  enterRoomAndSettle(rt);
  rt.applyRoomVariablePatch({ hasLuggage: true });
  navigateAndSettle(rt, 'right'); // belt → desk
  navigateAndSettle(rt, 'right'); // desk → hall
  assert.strictEqual(rt.getState().currentBlockId, 'hall_guide');
  rt.startInteraction('guide_talk');
  rt.completeBlock(); // leave_room
  assert.deepStrictEqual(getCompleted(), { type: 'room_completed', roomId: 'airport' });
  assert.strictEqual(rt.getState().currentRoomId, null);
  assert.strictEqual(rt.getState().currentBlockId, 'after_airport');
});

test('没有解锁条件的 Position 可以直接进入', () => {
  const { rt } = makeRuntime();
  enterRoomAndSettle(rt);
  assert.strictEqual(navigateAndSettle(rt, 'right'), true);
});

// ═══════════ Integration: Dialogue → Room boundary ═══════════

test('patch 不立刻切换 Variant — 等 completeBlock return_position', () => {
  const { rt } = makeRuntime();
  enterRoomAndSettle(rt);
  navigateAndSettle(rt, 'right'); // belt → desk（默认无人）

  rt.applyRoomVariablePatch({ talkedToLady: true });
  // 变量变了但 Variant 不变 — 还没 return_position
  assert.strictEqual(rt.getState().currentBlockId, 'desk_empty');
  assert.strictEqual(rt.getState().phase, 'idle');

  // 玩家走到问讯处，点击 staff_talk 互动
  rt.startInteraction('staff_talk');
  assert.strictEqual(rt.getState().phase, 'interaction');
  assert.strictEqual(rt.getState().currentBlockId, 'staff_talk');

  // AI action 修改变量
  rt.applyRoomVariablePatch({ hasLuggage: true });
  assert.strictEqual(rt.getState().phase, 'interaction');
  assert.strictEqual(rt.getState().currentBlockId, 'staff_talk');

  // 对话结束 → completeBlock: return_position → 重新选 Variant → 已处理完毕
  rt.completeBlock(); // return_position → 自动播放入口 block
  rt.completeBlock(); // 播完入口 block → idle
  assert.strictEqual(rt.getState().phase, 'idle');
  assert.strictEqual(rt.getState().currentBlockId, 'desk_done');
});

test('没有活跃 Room 时 applyRoomVariablePatch 返回 false', () => {
  const { rt } = makeRuntime();
  assert.strictEqual(rt.applyRoomVariablePatch({ x: 1 }), false);
});

// ═══════════ Connection layer tests ═══════════
import { applyDialogueVariablePatch } from './sceneFlowRuntime.js';

test('Room 内 action → Room variables 更新，eventVariables 不变', () => {
  const { rt } = makeRuntime();
  let eventVarsCalled = false;
  rt.enterRoom('airport');
  applyDialogueVariablePatch({
    roomVariablePatch: { hasLuggage: true },
    flowRuntime: rt,
    onUpdateEventVariables: () => { eventVarsCalled = true; },
  });
  assert.strictEqual(rt.getState().roomVariables.hasLuggage, true);
  assert.strictEqual(eventVarsCalled, false);
});

test('Room 外 action → eventVariables 更新，不调 applyRoomVariablePatch', () => {
  let eventVars = {};
  applyDialogueVariablePatch({
    eventVariablePatch: { trust: 2 },
    flowRuntime: null,
    onUpdateEventVariables: (patch) => { eventVars = { ...eventVars, ...patch }; },
  });
  assert.strictEqual(eventVars.trust, 2);
});

test('对话结束时机：action 后仍是 interaction，completeBlock 后才变 idle', () => {
  const { rt } = makeRuntime();
  enterRoomAndSettle(rt);
  navigateAndSettle(rt, 'right'); // belt → desk empty
  rt.applyRoomVariablePatch({ talkedToLady: true });

  rt.startInteraction('staff_talk');
  assert.strictEqual(rt.getState().phase, 'interaction');
  assert.strictEqual(rt.getState().currentBlockId, 'staff_talk');

  rt.applyRoomVariablePatch({ hasLuggage: true });
  assert.strictEqual(rt.getState().phase, 'interaction');
  assert.strictEqual(rt.getState().currentBlockId, 'staff_talk');

  rt.completeBlock(); // return_position → 自动播放入口 block
  rt.completeBlock(); // 播完入口 block → idle
  assert.strictEqual(rt.getState().phase, 'idle');
  assert.strictEqual(rt.getState().currentBlockId, 'desk_done');
});

// ═══════════ Summary ═══════════

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
