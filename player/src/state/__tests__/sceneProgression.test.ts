import { describe, it, expect } from 'vitest';
import { resolveBlockExit, resolveMainFlowNext, computeGlobalIndex } from '../sceneProgression';

// 轻量工厂
const blk = (id: string, overrides: any = {}): any => ({
  id, order: 0, elements: [{ id: `${id}_e1`, type: 'narration' }], ...overrides,
});
const room = (id: string, overrides: any = {}): any => ({
  ...blk(id, overrides), positionVariantId: 'v1',
});

describe('computeGlobalIndex', () => {
  it('空 blocks → null', () => {
    expect(computeGlobalIndex([], 'b1')).toBeNull();
  });

  it('单个 block → 返回 0', () => {
    const blocks = [blk('b1')];
    expect(computeGlobalIndex(blocks, 'b1')).toBe(0);
  });

  it('多个 block → 累加前面 block 的元素数', () => {
    const blocks = [
      { ...blk('b1'), elements: [{ id: 'a' }, { id: 'b' }] },
      { ...blk('b2'), elements: [{ id: 'c' }] },
      { ...blk('b3'), elements: [{ id: 'd' }, { id: 'e' }, { id: 'f' }] },
    ];
    expect(computeGlobalIndex(blocks, 'b1')).toBe(0);
    expect(computeGlobalIndex(blocks, 'b2')).toBe(2);
    expect(computeGlobalIndex(blocks, 'b3')).toBe(3);
  });

  it('不存在 → null', () => {
    expect(computeGlobalIndex([blk('b1')], 'b99')).toBeNull();
  });

  it('无 elements 属性 → 元素数算 0', () => {
    const blocks = [{ id: 'b1' }, { id: 'b2', elements: [{ id: 'x' }] }];
    expect(computeGlobalIndex(blocks, 'b2')).toBe(0);
  });
});

describe('resolveMainFlowNext', () => {
  it('空 mainFlowNodes → end_event', () => {
    expect(resolveMainFlowNext('n1', [], []).kind).toBe('end_event');
  });

  it('找不到 fromNodeId → end_event', () => {
    const mfn = [{ id: 'n1', kind: 'block', blockId: 'b1' }];
    expect(resolveMainFlowNext('n99', mfn as any, []).kind).toBe('end_event');
  });

  it('节点无 nextNodeId → end_event', () => {
    const mfn = [{ id: 'n1', kind: 'block', blockId: 'b1' }];
    expect(resolveMainFlowNext('n1', mfn as any, []).kind).toBe('end_event');
  });

  it('后继是 block → advance_to_block', () => {
    const mfn = [
      { id: 'n1', kind: 'block', blockId: 'b1', nextNodeId: 'n2' },
      { id: 'n2', kind: 'block', blockId: 'b2' },
    ];
    const result = resolveMainFlowNext('n1', mfn as any, [blk('b2')]);
    expect(result.kind).toBe('advance_to_block');
    expect((result as any).blockId).toBe('b2');
  });

  it('后继是 room → enter_room', () => {
    const mfn = [
      { id: 'n1', kind: 'block', blockId: 'b1', nextNodeId: 'n2' },
      { id: 'n2', kind: 'room', roomId: 'r1' },
    ];
    const result = resolveMainFlowNext('n1', mfn as any, []);
    expect(result.kind).toBe('enter_room');
    expect((result as any).roomId).toBe('r1');
  });

  it('后继的 blockId 在 blocks 中不存在 → end_event', () => {
    const mfn = [
      { id: 'n1', kind: 'block', blockId: 'b1', nextNodeId: 'n2' },
      { id: 'n2', kind: 'block', blockId: 'b_missing' },
    ];
    expect(resolveMainFlowNext('n1', mfn as any, [blk('b1')]).kind).toBe('end_event');
  });
});

describe('resolveBlockExit', () => {
  it('blockIdx < 0 → advance_linear 到下一个元素', () => {
    const r = resolveBlockExit(-1, [blk('b1')], 3, []);
    expect(r.kind).toBe('advance_linear');
    expect((r as any).targetIndex).toBe(4);
  });

  it('block 不存在 → advance_linear', () => {
    const r = resolveBlockExit(99, [blk('b1')], 3, []);
    expect(r.kind).toBe('advance_linear');
    expect((r as any).targetIndex).toBe(4);
  });

  // ── L1 block（无 positionVariantId）──
  it('L1 block 在 mainFlowNodes 中 → advance_main_flow', () => {
    const blocks = [blk('b1'), blk('b2')];
    const mfn = [
      { id: 'n1', kind: 'block', blockId: 'b1', nextNodeId: 'n2' },
      { id: 'n2', kind: 'block', blockId: 'b2' },
    ];
    const r = resolveBlockExit(0, blocks, 0, mfn as any);
    expect(r.kind).toBe('advance_main_flow');
    expect((r as any).targetNodeId).toBe('n1');
  });

  it('L1 block 不在 mainFlowNodes 中 → 按 order fallback 找下一个', () => {
    const blocks = [
      { ...blk('b0'), order: 0 },
      { ...blk('b1'), order: 1 },
    ];
    const r = resolveBlockExit(0, blocks, 0, []);
    expect(r.kind).toBe('advance_linear');
    expect((r as any).targetIndex).toBe(1); // b1 在全局索引 1
  });

  it('L1 block 是链尾且不在 mainFlowNodes → end_event', () => {
    const r = resolveBlockExit(0, [blk('b1')], 0, []);
    expect(r.kind).toBe('end_event');
  });

  // ── Room block ──
  it('Room block completionAction=hold → do_nothing', () => {
    const blocks = [room('r1', { completionAction: { type: 'hold' } })];
    const r = resolveBlockExit(0, blocks, 0, []);
    expect(r.kind).toBe('do_nothing');
  });

  it('Room block completionAction=next_block → advance_linear', () => {
    const blocks = [
      room('r1', { completionAction: { type: 'next_block', targetBlockId: 'r2' } }),
      room('r2'),
    ];
    const r = resolveBlockExit(0, blocks, 0, []);
    expect(r.kind).toBe('advance_linear');
  });

  it('Room block completionAction=leave_room → do_nothing (由 Room runtime 处理)', () => {
    const blocks = [room('r1', { completionAction: { type: 'leave_room' } })];
    const r = resolveBlockExit(0, blocks, 0, []);
    expect(r.kind).toBe('do_nothing');
  });

  it('Room block 无 completionAction → do_nothing', () => {
    const r = resolveBlockExit(0, [room('r1')], 0, []);
    expect(r.kind).toBe('do_nothing');
  });
});
