import { describe, expect, it } from 'vitest';
import { resolveNonRoomExit } from '../nonRoomFlow';

describe('resolveNonRoomExit', () => {
  it('block 末尾优先走随机 branch', () => {
    const result = resolveNonRoomExit({
      isBlockEnd: true,
      currentElement: { next_scene_id: 'scene-fallback' } as any,
      block: {
        branches: [
          { id: 'a', next_scene_id: 'scene-a', weight: 1 },
          { id: 'b', next_scene_id: 'scene-b', weight: 3 },
        ],
      } as any,
      random: () => 0.6,
    });

    expect(result).toEqual({
      kind: 'jump_to_scene',
      sceneId: 'scene-b',
      source: 'branch',
    });
  });

  it('非 block 末尾可以按元素 next_scene_id 跳转', () => {
    const result = resolveNonRoomExit({
      isBlockEnd: false,
      currentElement: { next_scene_id: 'scene-next' } as any,
      block: null,
    });

    expect(result).toEqual({
      kind: 'jump_to_scene',
      sceneId: 'scene-next',
      source: 'element',
    });
  });

  it('block 末尾没有 branch 时兼容元素 next_scene_id', () => {
    const result = resolveNonRoomExit({
      isBlockEnd: true,
      currentElement: { next_scene_id: 'scene-tail' } as any,
      block: { branches: [] } as any,
    });

    expect(result).toEqual({
      kind: 'jump_to_scene',
      sceneId: 'scene-tail',
      source: 'element',
    });
  });

  it('block 末尾默认结束 block', () => {
    expect(
      resolveNonRoomExit({
        isBlockEnd: true,
        currentElement: null,
        block: null,
      })
    ).toEqual({ kind: 'finish_block' });
  });

  it('中间元素默认线性前进', () => {
    expect(
      resolveNonRoomExit({
        isBlockEnd: false,
        currentElement: null,
        block: null,
      })
    ).toEqual({ kind: 'advance_linear' });
  });

  // ── 边界测试 ──

  it('branch totalWeight 为 0 时降级到元素 next_scene_id', () => {
    const result = resolveNonRoomExit({
      isBlockEnd: true,
      currentElement: { next_scene_id: 'scene-fallback' } as any,
      block: {
        branches: [
          { id: 'a', next_scene_id: 'scene-a', weight: 0 },
          { id: 'b', next_scene_id: 'scene-b', weight: 0 },
        ],
      } as any,
    });

    expect(result).toEqual({
      kind: 'jump_to_scene',
      sceneId: 'scene-fallback',
      source: 'element',
    });
  });

  it('branch 权重和为 0 且无 next_scene_id 时结束 block', () => {
    expect(
      resolveNonRoomExit({
        isBlockEnd: true,
        currentElement: { next_scene_id: '' } as any,
        block: {
          branches: [{ id: 'a', next_scene_id: 'scene-a', weight: 0 }],
        } as any,
      })
    ).toEqual({ kind: 'finish_block' });
  });

  it('currentElement 为 null 时默认线性', () => {
    expect(
      resolveNonRoomExit({
        isBlockEnd: false,
        currentElement: null,
        block: { branches: [] } as any,
      })
    ).toEqual({ kind: 'advance_linear' });
  });

  it('next_scene_id 为 undefined 时不会触发跳转', () => {
    expect(
      resolveNonRoomExit({
        isBlockEnd: false,
        currentElement: {} as any,
        block: null,
      })
    ).toEqual({ kind: 'advance_linear' });
  });

  it('单元素 block 末尾无分支无跳转时结束', () => {
    expect(
      resolveNonRoomExit({
        isBlockEnd: true,
        currentElement: { next_scene_id: null } as any,
        block: { branches: null as any } as any,
      })
    ).toEqual({ kind: 'finish_block' });
  });

  // ── Phase 5: CA is Room-only ──

  it('non-room block: completionAction is NOT in resolver contract (CA is Room-only)', () => {
    // resolveNonRoomExit does NOT accept completionAction as input.
    // This test confirms the resolver contract: only branches + element.next_scene_id
    // are consumed. CA is handled separately in finishBlock() for Room blocks only.
    const result = resolveNonRoomExit({
      isBlockEnd: true,
      currentElement: null,
      block: { branches: [] } as any,
    });
    // Even if this block had a completionAction, the resolver would not see it.
    // Non-room block end → finish_block → mainFlowNode chain.
    expect(result).toEqual({ kind: 'finish_block' });
  });

  it('non-room linear block: 无分支无跳转 → advance_linear（中间元素）', () => {
    // Middle of a non-room block, no branch, no next_scene_id → keep advancing.
    expect(
      resolveNonRoomExit({
        isBlockEnd: false,
        currentElement: { next_scene_id: '' } as any,
        block: { branches: [] } as any,
      })
    ).toEqual({ kind: 'advance_linear' });
  });

  it('non-room block end: 随机 branch 生效', () => {
    // Block end with weighted branches → random branch jump.
    const result = resolveNonRoomExit({
      isBlockEnd: true,
      currentElement: null,
      block: {
        branches: [
          { id: 'b1', next_scene_id: 'scene-a', weight: 1 },
          { id: 'b2', next_scene_id: 'scene-b', weight: 1 },
        ],
      } as any,
      random: () => 0.3,
    });
    expect(result).toEqual({
      kind: 'jump_to_scene',
      sceneId: 'scene-a',
      source: 'branch',
    });
  });
});
