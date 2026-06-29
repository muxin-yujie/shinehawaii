/**
 * Non-room block exit resolver.
 *
 * This is the single decision point for non-room block completion.
 * All exit paths — linear, jump, finish — return through this function.
 * Compat fields (next_scene_id, branches) are consumed HERE, not in components.
 *
 * Phase 4: handleAdvance() delegates here. Do not add scattered exit logic in ScenePlayer.
 */
import type { SceneBlock, SceneElement } from '../data/types';

export type NonRoomExitResolution =
  | { kind: 'advance_linear' }
  | { kind: 'finish_block' }
  | { kind: 'jump_to_scene'; sceneId: string; source: 'branch' | 'element' };

type ResolveNonRoomExitParams = {
  currentElement?: Pick<SceneElement, 'next_scene_id'> | null;
  block?: Pick<SceneBlock, 'branches'> | null;
  isBlockEnd: boolean;
  random?: () => number;
};

export function resolveNonRoomExit({
  currentElement,
  block,
  isBlockEnd,
  random = Math.random,
}: ResolveNonRoomExitParams): NonRoomExitResolution {
  if (isBlockEnd && block?.branches?.length) {
    const totalWeight = block.branches.reduce((sum, branch) => sum + (branch.weight || 0), 0);
    if (totalWeight > 0) {
      let roll = random() * totalWeight;
      for (const branch of block.branches) {
        roll -= branch.weight || 0;
        if (roll <= 0) {
          return { kind: 'jump_to_scene', sceneId: branch.next_scene_id, source: 'branch' };
        }
      }
    }
  }

  if (currentElement?.next_scene_id) {
    return { kind: 'jump_to_scene', sceneId: currentElement.next_scene_id, source: 'element' };
  }

  return isBlockEnd ? { kind: 'finish_block' } : { kind: 'advance_linear' };
}
