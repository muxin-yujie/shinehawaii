/**
 * 场景推进纯函数 — Block 结束后的流转决策和主流程前进。
 * 零 React 依赖，可直接单元测试。
 *
 * 对应 SP 中 finishBlock、advanceMainFlow 的决策部分。
 */
import type { MainFlowNode, SceneBlock } from '../data/types';

// ═══════════ Types ═══════════

export type BlockExitAction =
  | { kind: 'advance_linear'; targetIndex: number }
  | { kind: 'advance_main_flow'; targetNodeId: string }
  | { kind: 'end_event' }
  | { kind: 'do_nothing' };

export type MainFlowNextAction =
  | { kind: 'enter_room'; roomId: string }
  | { kind: 'advance_to_block'; blockId: string }
  | { kind: 'end_event' };

// ═══════════ computeGlobalIndex ═══════════

/** 将 block ID 转换为全局可见元素的起始索引。未找到返回 null。 */
export function computeGlobalIndex(
  blocks: Array<{ id: string; elements?: any[] }>,
  blockId: string,
): number | null {
  let gi = 0;
  for (const b of blocks) {
    if (b.id === blockId) return gi;
    gi += (b.elements || []).length;
  }
  return null;
}

// ═══════════ resolveMainFlowNext ═══════════

/** 沿 MainFlowNodes 链找到 fromNodeId 的后继节点并返回动作。 */
export function resolveMainFlowNext(
  fromNodeId: string,
  mainFlowNodes: MainFlowNode[] | undefined | null,
  blocks: Array<{ id: string }>,
): MainFlowNextAction {
  const mfn = mainFlowNodes || [];
  const node = mfn.find((n: any) => n.id === fromNodeId);
  if (!node?.nextNodeId) return { kind: 'end_event' };

  const next = mfn.find((n: any) => n.id === node.nextNodeId);
  if (!next) return { kind: 'end_event' };

  if (next.kind === 'room') {
    return { kind: 'enter_room', roomId: (next as any).roomId as string };
  }
  if ((next as any).kind === 'block') {
    const blockId = (next as any).blockId as string;
    if (blocks.some((b: any) => b.id === blockId)) {
      return { kind: 'advance_to_block', blockId };
    }
    return { kind: 'end_event' };
  }
  return { kind: 'end_event' };
}

// ═══════════ resolveBlockExit ═══════════

/** Block 结束后决定下一步做什么。不执行副作用，只返回动作指令。 */
export function resolveBlockExit(
  blockIdx: number,
  blocks: SceneBlock[],
  elemIdx: number,
  mainFlowNodes: MainFlowNode[] | undefined | null,
): BlockExitAction {
  // 无效 block → 前进到下一个元素
  if (blockIdx < 0) return { kind: 'advance_linear', targetIndex: elemIdx + 1 };

  const block = blocks[blockIdx] as any;
  if (!block) return { kind: 'advance_linear', targetIndex: elemIdx + 1 };

  // ── L1 block（无 positionVariantId）──
  if (!block.positionVariantId) {
    // 优先走 mainFlowNodes 链（能正确处理 room 节点）
    const currentNode = (mainFlowNodes || []).find(
      (n: any) => n.kind === 'block' && n.blockId === block.id,
    );
    if (currentNode?.id) {
      return { kind: 'advance_main_flow', targetNodeId: currentNode.id };
    }
    // Fallback: 按 L1 order 找下一个 block（兼容无 mainFlowNodes 的旧数据）
    const l1Blocks = blocks
      .filter((b: any) => !b.positionVariantId)
      .sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0));
    const myIdx = l1Blocks.findIndex((b: any) => b.id === block.id);
    const nextBlock = l1Blocks[myIdx + 1];
    if (nextBlock) {
      const gi = computeGlobalIndex(blocks, nextBlock.id);
      if (gi != null) return { kind: 'advance_linear', targetIndex: gi };
    }
    return { kind: 'end_event' };
  }

  // ── Room block ──
  const ca = block.completionAction as any;
  if (ca) {
    if (ca.type === 'hold') return { kind: 'do_nothing' };
    if (
      ca.targetBlockId &&
      (ca.type === 'next_block' || ca.type === 'random_branch')
    ) {
      const gi = computeGlobalIndex(blocks, ca.targetBlockId);
      if (gi != null) return { kind: 'advance_linear', targetIndex: gi };
    }
    // return_position / leave_room → Room-only，此函数不处理
    return { kind: 'do_nothing' };
  }

  // Room block 无 CA → 不动
  return { kind: 'do_nothing' };
}
