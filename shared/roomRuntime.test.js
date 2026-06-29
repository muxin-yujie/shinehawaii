/**
 * roomRuntime.test.js — v2 Room 运行时纯函数测试
 * 运行: node shared/roomRuntime.test.js
 */

import assert from 'node:assert';
import {
  resolveRoomConnection,
  resolvePositionVariant,
  resolvePositionEntry,
  canNavigateRoom,
  resolveNavigablePosition,
} from './roomRuntime.js';

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (e) {
    failed++;
    console.error(`FAIL: ${name}`);
    console.error(`  ${e.message}`);
  }
}

// ═══════════════════════ Test Data ═══════════════════════

const connections = [
  { id: 'c1', roomId: 'airport', fromPositionId: 'belt', toPositionId: 'desk', direction: 'right' },
  { id: 'c2', roomId: 'airport', fromPositionId: 'desk', toPositionId: 'belt', direction: 'left' },
  { id: 'c3', roomId: 'airport', fromPositionId: 'desk', toPositionId: 'hall', direction: 'right' },
  { id: 'c4', roomId: 'airport', fromPositionId: 'hall', toPositionId: 'desk', direction: 'left' },
  // 有条件连接：hall → exit 需要 hasTicket
  { id: 'c5', roomId: 'airport', fromPositionId: 'hall', toPositionId: 'exit', direction: 'right',
    conditions: [{ source: 'variable', key: 'hasTicket', operator: 'equals', value: true }] },
];

const positions = [
  { id: 'belt', roomId: 'airport', name: '行李转盘', mapX: 30, mapY: 50 },
  { id: 'desk', roomId: 'airport', name: '问讯处', mapX: 50, mapY: 50 },
  { id: 'hall', roomId: 'airport', name: '到达大厅', mapX: 70, mapY: 50 },
  { id: 'exit', roomId: 'airport', name: '出口', mapX: 70, mapY: 80,
    unlockConditions: [{ source: 'variable', key: 'hasTicket', operator: 'equals', value: true }] },
];

const variants = [
  // 问讯处 — 3 个 Variant
  { id: 'v1', positionId: 'desk', name: '已处理完毕', isDefault: false,
    conditions: [{ source: 'variable', key: 'hasLuggage', operator: 'equals', value: true }],
    entryBlockId: 'desk_done' },
  { id: 'v2', positionId: 'desk', name: '工作人员出现', isDefault: false,
    conditions: [
      { source: 'variable', key: 'talkedToLady', operator: 'equals', value: true },
      { source: 'variable', key: 'hasLuggage', operator: 'equals', value: false },
    ],
    entryBlockId: 'desk_staff' },
  { id: 'v3', positionId: 'desk', name: '无人', isDefault: true, entryBlockId: 'desk_empty' },

  // 到达大厅
  { id: 'v4', positionId: 'hall', name: '导游出现', isDefault: false,
    conditions: [{ source: 'variable', key: 'hasLuggage', operator: 'equals', value: true }],
    entryBlockId: 'hall_guide' },
  { id: 'v5', positionId: 'hall', name: '无导游', isDefault: true, entryBlockId: 'hall_empty' },

  // 行李转盘
  { id: 'v6', positionId: 'belt', name: '已交流', isDefault: false,
    conditions: [{ source: 'variable', key: 'talkedToLady', operator: 'equals', value: true }],
    entryBlockId: 'belt_done' },
  { id: 'v7', positionId: 'belt', name: '尚未交流', isDefault: true, entryBlockId: 'belt_start' },
];

// ═══════════════════════ Connection Tests ═══════════════════════

test('连接存在 → 返回目标', () => {
  const r = resolveRoomConnection('belt', 'right', connections, { variables: {} });
  assert.strictEqual(r, 'desk');
});

test('连接存在但条件不满足 → null', () => {
  const r = resolveRoomConnection('hall', 'right', connections, { variables: { hasTicket: false } });
  assert.strictEqual(r, null);
});

test('连接存在且条件满足 → 返回目标', () => {
  const r = resolveRoomConnection('hall', 'right', connections, { variables: { hasTicket: true } });
  assert.strictEqual(r, 'exit');
});

test('没有对应方向 → null', () => {
  const r = resolveRoomConnection('belt', 'up', connections, { variables: {} });
  assert.strictEqual(r, null);
});

test('不存在的 positionId → null', () => {
  const r = resolveRoomConnection('nope', 'right', connections, { variables: {} });
  assert.strictEqual(r, null);
});

test('空 connections → null', () => {
  const r = resolveRoomConnection('belt', 'right', [], { variables: {} });
  assert.strictEqual(r, null);
});

// ═══════════════════════ Variant Tests ═══════════════════════

test('talkedToLady=false → 问讯处默认无人', () => {
  const r = resolvePositionVariant('desk', variants, { variables: { talkedToLady: false, hasLuggage: false } });
  assert.strictEqual(r.variantId, 'v3');
  assert.strictEqual(r.entryBlockId, 'desk_empty');
});

test('talkedToLady=true, hasLuggage=false → 工作人员出现', () => {
  const r = resolvePositionVariant('desk', variants, { variables: { talkedToLady: true, hasLuggage: false } });
  assert.strictEqual(r.variantId, 'v2');
  assert.strictEqual(r.entryBlockId, 'desk_staff');
});

test('hasLuggage=true → 已处理完毕', () => {
  const r = resolvePositionVariant('desk', variants, { variables: { talkedToLady: true, hasLuggage: true } });
  assert.strictEqual(r.variantId, 'v1');
  assert.strictEqual(r.entryBlockId, 'desk_done');
});

test('Variant 多条件必须全部满足 (AND)', () => {
  // v2 需要 talkedToLady=true AND hasLuggage=false
  const r = resolvePositionVariant('desk', variants, { variables: { talkedToLady: false, hasLuggage: false } });
  // 两个条件都满足才算 v2 — 但 talkedToLady=false 不满足 v2
  assert.strictEqual(r.variantId, 'v3'); // 回退到默认
});

test('默认 Variant 作为兜底', () => {
  const r = resolvePositionVariant('hall', variants, { variables: { hasLuggage: false } });
  assert.strictEqual(r.variantId, 'v5');
  assert.strictEqual(r.entryBlockId, 'hall_empty');
});

test('没有命中且没有默认 → null', () => {
  // 没有默认 variant，且 non-default 有条件不满足
  const noDefault = [{ id: 'nx', positionId: 'x', name: 'only', isDefault: false,
    conditions: [{ source: 'variable', key: 'impossible', operator: 'equals', value: true }] }];
  const r = resolvePositionVariant('x', noDefault, { variables: {} });
  assert.strictEqual(r, null);
});

test('resolvePositionEntry 组合正确', () => {
  const pos = positions.find(p => p.id === 'belt');
  const r = resolvePositionEntry(pos, variants, { variables: { talkedToLady: true } });
  assert.strictEqual(r, 'belt_done');
});

// ═══════════════════════ Phase Tests ═══════════════════════

test('phase=interaction → canNavigateRoom=false', () => {
  const r = canNavigateRoom('interaction', 'belt', 'right', connections, { variables: {} });
  assert.strictEqual(r, false);
});

test('phase=idle 连接存在 → true', () => {
  const r = canNavigateRoom('idle', 'belt', 'right', connections, { variables: {} });
  assert.strictEqual(r, true);
});

test('phase=idle 连接不存在 → false', () => {
  const r = canNavigateRoom('idle', 'belt', 'up', connections, { variables: {} });
  assert.strictEqual(r, false);
});

// ═══════════════════════ Position Unlock Tests ═══════════════════════

test('连接允许但目标 Position 未解锁 → null', () => {
  // hall → exit 连接有条件 (hasTicket=true)，且 exit 自身 unlockConditions 也要求 hasTicket=true
  const r = resolveNavigablePosition('idle', 'hall', 'right', connections, positions, { variables: { hasTicket: false } });
  assert.strictEqual(r, null);
});

test('连接允许且目标 Position 已解锁 → 返回目标', () => {
  const r = resolveNavigablePosition('idle', 'hall', 'right', connections, positions, { variables: { hasTicket: true } });
  assert.strictEqual(r, 'exit');
});

test('phase≠idle → resolveNavigablePosition 直接 null', () => {
  const r = resolveNavigablePosition('interaction', 'belt', 'right', connections, positions, { variables: {} });
  assert.strictEqual(r, null);
});

// ═══════════════════════ Summary ═══════════════════════

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
