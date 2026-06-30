export type ChoiceCompatibilityResolution =
  | { kind: 'advance_linear' }
  | { kind: 'compat_room_interaction'; sceneId: string };

type ResolveChoiceCompatibilityParams = {
  nextSceneId?: string | null;
  inRoom?: boolean;
};

export function resolveChoiceCompatibility({
  nextSceneId,
  inRoom = false,
}: ResolveChoiceCompatibilityParams): ChoiceCompatibilityResolution {
  if (nextSceneId && inRoom) {
    return { kind: 'compat_room_interaction', sceneId: nextSceneId };
  }

  return { kind: 'advance_linear' };
}
