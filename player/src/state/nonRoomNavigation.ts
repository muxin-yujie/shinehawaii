type SceneTargetLike = {
  scene_id?: string;
  id?: string;
  elements?: Array<unknown>;
};

type NextSceneElementLike = {
  next_scene_id?: string;
};

export function getBlockStartGlobalIndexBySceneId(
  blocks: SceneTargetLike[],
  sceneId?: string
) {
  if (!sceneId) return null;
  const targetIdx = blocks.findIndex((b) => b.scene_id === sceneId || b.id === sceneId);
  if (targetIdx < 0) return null;
  let globalIdx = 0;
  for (let bi = 0; bi < targetIdx; bi++) globalIdx += blocks[bi]?.elements?.length || 0;
  return globalIdx;
}

export function getNextNonRoomIndexFromElement(
  blocks: SceneTargetLike[],
  element: NextSceneElementLike | null | undefined,
  fallbackIndex: number
) {
  const targetIdx = getBlockStartGlobalIndexBySceneId(blocks, element?.next_scene_id);
  return targetIdx ?? fallbackIndex;
}

export function isLastElementOfBlock(
  blockForElement: number[],
  elementsLength: number,
  elemIdx: number,
  blockIdx: number
) {
  return elemIdx >= elementsLength - 1 || blockForElement[elemIdx + 1] !== blockIdx;
}
