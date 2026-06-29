export type ChoiceCompatibilityResolution =
  | { kind: 'advance_linear' }
  | { kind: 'compat_jump_to_scene'; sceneId: string }
  | { kind: 'compat_room_interaction'; sceneId: string };

type ResolveChoiceCompatibilityParams = {
  nextSceneId?: string | null;
  inRoom?: boolean;
};

export function resolveChoiceCompatibility({
  nextSceneId,
  inRoom = false,
}: ResolveChoiceCompatibilityParams): ChoiceCompatibilityResolution {
  if (nextSceneId) {
    if (inRoom) {
      return { kind: 'compat_room_interaction', sceneId: nextSceneId };
    }
    return { kind: 'compat_jump_to_scene', sceneId: nextSceneId };
  }

  return { kind: 'advance_linear' };
}
