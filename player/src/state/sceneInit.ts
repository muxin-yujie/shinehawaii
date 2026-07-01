/**
 * 场景初始化纯函数 — 从 ScenePrompt 提取主流程元素列表和入口节点。
 * 零 React 依赖，可直接单元测试。
 */
import { buildVisibleElementMap } from '../../../shared/roomRuntime.js';
import type { MainFlowNode, SceneBlock } from '../data/types';

// ═══════════ Types ═══════════

export interface AcquireResult {
  mainBlocks: SceneBlock[];
  allBlocks: SceneBlock[];
  elements: any[];
  blockForElem: number[];
  initVars: Record<string, boolean | string | number>;
}

// ═══════════ acquireBlocksAndElements ═══════════

/**
 * 从 ScenePrompt 提取 L1 主流程 blocks、初始化事件变量、构建可见元素列表。
 * 对应 SP init effect 中 462-474 行的纯计算部分。
 */
export function acquireBlocksAndElements(scenePrompt: {
  sceneBlocks?: SceneBlock[];
  eventVariables?: Array<{ key: string; type: string; initialValue: any }>;
}): AcquireResult {
  const allBlocks: SceneBlock[] = (scenePrompt.sceneBlocks || []) as SceneBlock[];
  // 主流程 blocks：只包含无 positionVariantId 的 L1 block
  const mainBlocks = allBlocks
    .filter((b: any) => !b.positionVariantId)
    .sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0));

  // 初始化事件变量
  const initVars: Record<string, boolean | string | number> = {};
  (scenePrompt.eventVariables || []).forEach((v: any) => {
    initVars[v.key] = v.initialValue;
  });
  const initState = { variables: initVars };

  // 构建可见元素列表
  const built = buildVisibleElementMap(mainBlocks, initState);

  return {
    mainBlocks,
    allBlocks,
    elements: built.elems,
    blockForElem: built.blockForElem,
    initVars,
  };
}

// ═══════════ findEntryNode ═══════════

/**
 * 找到 MainFlowNodes 的入口节点：不被任何其他节点的 nextNodeId 引用的节点。
 * 无匹配时返回第一个节点，无节点时返回 null。
 * 对应 SP init effect 中 605-625 行的入口查找部分。
 */
export function findEntryNode(
  mainFlowNodes: MainFlowNode[] | undefined | null,
): MainFlowNode | null {
  const mfn = mainFlowNodes || [];
  if (mfn.length === 0) return null;
  // 收集所有被引用为 nextNodeId 的节点
  const refTargets = new Set(
    mfn.map((n: any) => n.nextNodeId).filter(Boolean),
  );
  // 入口 = 不被任何节点引用的第一个
  return mfn.find((n: any) => !refTargets.has(n.id)) || mfn[0];
}
