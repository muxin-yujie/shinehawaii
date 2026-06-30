import { describe, expect, it } from 'vitest';
import { resolveNonRoomExit } from '../nonRoomFlow';

describe('resolveNonRoomExit (Round 2)', () => {
  // ── 线性推进 ──

  it('非 block 末尾默认线性前进', () => {
    expect(resolveNonRoomExit({ isBlockEnd: false })).toEqual({ kind: 'advance_linear' });
  });

  it('block 末尾无下一个节点 → finish_block', () => {
    expect(resolveNonRoomExit({ isBlockEnd: true, mainFlowNode: null })).toEqual({ kind: 'finish_block' });
  });

  it('block 末尾下一个是 block 节点 → finish_block', () => {
    expect(resolveNonRoomExit({
      isBlockEnd: true,
      mainFlowNode: { id: 'n1', kind: 'block', blockId: 'b1' } as any,
    })).toEqual({ kind: 'finish_block' });
  });

  it('block 末尾下一个是 room 节点 → finish_block', () => {
    expect(resolveNonRoomExit({
      isBlockEnd: true,
      mainFlowNode: { id: 'n1', kind: 'room', roomId: 'r1' } as any,
    })).toEqual({ kind: 'finish_block' });
  });

  // ── choice_branch ──

  it('下一个是 choice_branch → await_choice', () => {
    expect(resolveNonRoomExit({
      isBlockEnd: true,
      mainFlowNode: {
        id: 'n1',
        kind: 'choice_branch',
        sourceBlockId: 'b1',
        sourceElementId: 'e1',
        branches: [
          { id: 'br1', optionId: 'opt1', targetNodeId: 'n2' },
          { id: 'br2', optionId: 'opt2', targetNodeId: 'n3' },
        ],
      } as any,
    })).toEqual({ kind: 'await_choice', sourceBlockId: 'b1', sourceElementId: 'e1' });
  });

  // ── random_branch ──

  it('下一个是 random_branch → 按权重随机选', () => {
    const result = resolveNonRoomExit({
      isBlockEnd: true,
      mainFlowNode: {
        id: 'n1',
        kind: 'random_branch',
        branches: [
          { id: 'br1', weight: 1, targetNodeId: 'n2' },
          { id: 'br2', weight: 3, targetNodeId: 'n3' },
        ],
      } as any,
      random: () => 0.6,
    });
    // 0.6 * 4 = 2.4 → roll through br1(1) → remaining 1.4 → br2(3) → returns n3
    expect(result).toEqual({ kind: 'random_jump', targetBlockId: 'n3' });
  });

  it('random_branch 权重全为零 → finish_block', () => {
    expect(resolveNonRoomExit({
      isBlockEnd: true,
      mainFlowNode: {
        id: 'n1',
        kind: 'random_branch',
        branches: [
          { id: 'br1', weight: 0, targetNodeId: 'n2' },
        ],
      } as any,
    })).toEqual({ kind: 'finish_block' });
  });

  it('random_branch 空分支列表 → finish_block', () => {
    expect(resolveNonRoomExit({
      isBlockEnd: true,
      mainFlowNode: {
        id: 'n1',
        kind: 'random_branch',
        branches: [],
      } as any,
    })).toEqual({ kind: 'finish_block' });
  });
});
