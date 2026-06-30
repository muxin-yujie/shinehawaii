import { describe, expect, it } from 'vitest';
import { resolveChoiceCompatibility } from '../choiceFlow';

describe('resolveChoiceCompatibility', () => {
  it('没有 nextSceneId 时返回 advance_linear', () => {
    expect(
      resolveChoiceCompatibility({ nextSceneId: '' })
    ).toEqual({
      kind: 'advance_linear',
    });
  });

  it('room 内有 nextSceneId 时返回 room_interaction', () => {
    expect(
      resolveChoiceCompatibility({ nextSceneId: 'scene-room', inRoom: true })
    ).toEqual({
      kind: 'compat_room_interaction',
      sceneId: 'scene-room',
    });
  });

  // ── 边界测试 ──

  it('nextSceneId 为 null 时返回 advance_linear', () => {
    expect(
      resolveChoiceCompatibility({ nextSceneId: null })
    ).toEqual({ kind: 'advance_linear' });
  });

  it('nextSceneId 为 undefined 时返回 advance_linear', () => {
    expect(
      resolveChoiceCompatibility({ nextSceneId: undefined })
    ).toEqual({ kind: 'advance_linear' });
  });

  it('room 内无 nextSceneId 时返回 advance_linear', () => {
    expect(
      resolveChoiceCompatibility({ nextSceneId: '', inRoom: true })
    ).toEqual({ kind: 'advance_linear' });
  });

  it('默认 inRoom=false 且无 nextSceneId 时返回 advance_linear', () => {
    expect(
      resolveChoiceCompatibility({})
    ).toEqual({ kind: 'advance_linear' });
  });

  it('非 room choice: nextSceneId 不再产生 compat_jump_to_scene（已删除）', () => {
    // 非 room choice 跳转改由 mainFlowNodes 管理
    expect(
      resolveChoiceCompatibility({ nextSceneId: 'scene-legacy', inRoom: false })
    ).toEqual({ kind: 'advance_linear' });
  });

  it('room 内 choice 走 compat_room_interaction 路径', () => {
    expect(
      resolveChoiceCompatibility({ nextSceneId: 'scene-room', inRoom: true })
    ).toEqual({ kind: 'compat_room_interaction', sceneId: 'scene-room' });
  });
});
