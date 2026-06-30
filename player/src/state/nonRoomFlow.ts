/**
 * Non-room block exit resolver — Round 2.
 *
 * All non-room exit paths (linear, choice branch, random branch, finish) return through here.
 * MainFlowNode is the single authority — no more scanning block.branches or element fields.
 */
import type { MainFlowNode } from '../data/types';

export type NonRoomExitResolution =
  | { kind: 'advance_linear' }
  | { kind: 'finish_block' }
  | { kind: 'await_choice'; sourceBlockId: string; sourceElementId: string }
  | { kind: 'random_jump'; targetBlockId: string };

type ResolveNonRoomExitParams = {
  isBlockEnd: boolean;
  mainFlowNode?: MainFlowNode | null;
  random?: () => number;
};

export function resolveNonRoomExit({
  isBlockEnd,
  mainFlowNode,
  random = Math.random,
}: ResolveNonRoomExitParams): NonRoomExitResolution {
  if (!isBlockEnd) return { kind: 'advance_linear' };

  const node = mainFlowNode;
  if (!node) return { kind: 'finish_block' };

  // choice_branch：停住等玩家选
  if (node.kind === 'choice_branch') {
    return {
      kind: 'await_choice',
      sourceBlockId: node.sourceBlockId,
      sourceElementId: node.sourceElementId,
    };
  }

  // random_branch：按权重随机选
  if (node.kind === 'random_branch') {
    const branches = node.branches || [];
    const totalWeight = branches.reduce((sum, br) => sum + (br.weight || 0), 0);
    if (totalWeight > 0) {
      let roll = random() * totalWeight;
      for (const br of branches) {
        roll -= br.weight || 0;
        if (roll <= 0) {
          // targetNodeId → 找到对应的 blockId
          return { kind: 'random_jump', targetBlockId: br.targetNodeId };
        }
      }
    }
    // 无有效分支 → 结束 block
    return { kind: 'finish_block' };
  }

  // block / room → 默认结束
  return { kind: 'finish_block' };
}
