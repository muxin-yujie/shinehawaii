import { describe, expect, it } from 'vitest';
import { resolveChoiceCompatibility } from '../choiceFlow';

describe('resolveChoiceCompatibility', () => {
  it('有 nextSceneId 时返回 jump_to_scene', () => {
    expect(
      resolveChoiceCompatibility({ nextSceneId: 'scene-1' })
    ).toEqual({
      kind: 'compat_jump_to_scene',
      sceneId: 'scene-1',
    });
  });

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

  // ── Phase 5: compat path must still work for legacy data ──

  it('Phase 5 compat: non-room choice jump via next_scene_id 仍然工作', () => {
    // When old scene data has choiceOptions[].next_scene_id and inRoom=false,
    // the compat path resolves to compat_jump_to_scene. This is the SINGLE
    // compat entry point for non-room choices — do not add new ones.
    expect(
      resolveChoiceCompatibility({ nextSceneId: 'scene-legacy', inRoom: false })
    ).toEqual({ kind: 'compat_jump_to_scene', sceneId: 'scene-legacy' });
  });

  it('Phase 5 compat: room 内 choice 走 compat_room_interaction 路径', () => {
    // Room choice compat must remain functional — room is out of scope for Phase 5.
    expect(
      resolveChoiceCompatibility({ nextSceneId: 'scene-room', inRoom: true })
    ).toEqual({ kind: 'compat_room_interaction', sceneId: 'scene-room' });
  });
});
