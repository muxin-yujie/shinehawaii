// scene-director/model/flowAdapters.ts
//
// 从 ScenePrompt 到 FlowNodeView 的适配器，纯函数。
// Round 2: 边只从 mainFlowNodes 结构产生，不再扫描旧字段。

import type { ScenePrompt } from '../../../data/types';
import type { FlowNodeView } from '../../../components/LinearFlowEditor';

/** 将 sceneBlocks 的 order 按 mainFlowNodes 链重排 */
export function resyncBlockOrder(scene: ScenePrompt): ScenePrompt {
  const nodes = scene.mainFlowNodes;
  if (!nodes || nodes.length === 0) return scene;
  const orderMap = new Map<string, number>();
  let idx = 0;
  for (const n of nodes) {
    if (n.kind === 'block') orderMap.set(n.blockId, idx++);
  }
  const updated = scene.sceneBlocks.map(b =>
    orderMap.has(b.id) ? { ...b, order: orderMap.get(b.id)! } : b
  ).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  return { ...scene, sceneBlocks: updated };
}

/** 主流程 → FlowNodeView[] */
export function toMainFlowNodes(
  scene: ScenePrompt | null,
  selectedRoomId: string | null,
  activeSceneId: string | null,
): FlowNodeView[] {
  const sceneBlocks = scene?.sceneBlocks || [];
  const raw = scene?.mainFlowNodes || [];
  if (raw.length === 0) return [];

  // 建立 nodeId / blockId / scene_id → node 的映射
  const nodeById = new Map<string, typeof raw[0]>();
  for (const n of raw) nodeById.set(n.id, n);

  // blockId / scene_id → flowNodeId
  const blockIdToFlowId = new Map<string, string>();
  for (const n of raw) {
    if (n.kind === 'block') {
      blockIdToFlowId.set(n.blockId, n.id);
      const sb = sceneBlocks.find((b: any) => b.id === n.blockId);
      if (sb?.scene_id) blockIdToFlowId.set(sb.scene_id, n.id);
    }
  }

  return raw.map((n: any) => {
    const edges: any[] = [];
    const issues: string[] = [];

    if (n.kind === 'block') {
      // 默认线性出口
      if (n.nextNodeId) {
        if (n.nextNodeId === n.id) issues.push('nextNodeId 指向自己');
        else if (!nodeById.has(n.nextNodeId)) issues.push(`nextNodeId 目标 ${n.nextNodeId} 不存在`);
        else edges.push({ id: `next:${n.id}`, type: 'next', targetId: n.nextNodeId });
      }
    }

    if (n.kind === 'choice_branch') {
      const block = sceneBlocks.find((b: any) => b.id === n.sourceBlockId);
      const el = block?.elements?.find((e: any) => e.id === n.sourceElementId);
      const optionMap = new Map<string, string>();
      if (el?.choiceOptions) {
        for (const opt of el.choiceOptions) optionMap.set(opt.id, opt.text || '?');
      }
      for (const br of (n.branches || [])) {
        if (!br.targetNodeId) continue;
        if (br.targetNodeId === n.id) { issues.push(`选项目标指向自己`); continue; }
        if (!nodeById.has(br.targetNodeId)) { issues.push(`选项「${optionMap.get(br.optionId) || br.optionId}」目标节点 ${br.targetNodeId} 不存在`); continue; }
        edges.push({
          id: `choice:${br.id}`,
          type: 'choice',
          targetId: br.targetNodeId,
          label: optionMap.get(br.optionId) || br.optionId,
          optionId: br.optionId,
        });
      }
      if (n.nextNodeId) {
        if (!nodeById.has(n.nextNodeId)) issues.push(`nextNodeId 目标 ${n.nextNodeId} 不存在`);
        else edges.push({ id: `next:${n.id}`, type: 'next', targetId: n.nextNodeId });
      }
    }

    if (n.kind === 'random_branch') {
      const total = (n.branches || []).reduce((s: number, br: any) => s + br.weight, 0);
      for (const br of (n.branches || [])) {
        if (!br.targetNodeId) continue;
        if (br.targetNodeId === n.id) { issues.push('随机分支目标指向自己'); continue; }
        if (!nodeById.has(br.targetNodeId)) { issues.push(`随机分支目标节点 ${br.targetNodeId} 不存在`); continue; }
        edges.push({
          id: `random:${br.id}`,
          type: 'random',
          targetId: br.targetNodeId,
          weight: br.weight,
          percentage: total > 0 ? Math.round(br.weight / total * 100) : 0,
          branchId: br.id,
        });
      }
      if (n.nextNodeId) {
        if (!nodeById.has(n.nextNodeId)) issues.push(`nextNodeId 目标 ${n.nextNodeId} 不存在`);
        else edges.push({ id: `next:${n.id}`, type: 'next', targetId: n.nextNodeId });
      }
    }

    if (n.kind === 'room') {
      if (n.nextNodeId) {
        if (n.nextNodeId === n.id) issues.push('nextNodeId 指向自己');
        else if (!nodeById.has(n.nextNodeId)) issues.push(`nextNodeId 目标 ${n.nextNodeId} 不存在`);
        else edges.push({ id: `next:${n.id}`, type: 'next', targetId: n.nextNodeId });
      }
    }

    const block = ['block', 'choice_branch'].includes(n.kind) ? sceneBlocks.find((b: any) => b.id === n.blockId || b.id === n.sourceBlockId) : null;
    const room = n.kind === 'room' ? (scene?.rooms || []).find((r: any) => r.id === n.roomId) : null;

    return {
      id: n.id,
      kind: n.kind === 'room' ? 'room' as const : n.kind === 'choice_branch' ? 'choice_branch' as const : n.kind === 'random_branch' ? 'random_branch' as const : 'block' as const,
      label: n.kind === 'room' ? (room?.name || n.roomId || '?')
        : n.kind === 'choice_branch' ? '🔀 分叉'
        : n.kind === 'random_branch' ? '🎲 随机'
        : (block?.scene_name || block?.scene_id || n.blockId || '?'),
      subLabel: n.kind === 'room' && room ? `${(scene?.positions || []).filter((p: any) => p.roomId === room.id).length || 0}地点`
        : n.kind === 'choice_branch' ? `${(n.branches || []).length}个选项`
        : n.kind === 'random_branch' ? `${(n.branches || []).length}个分支`
        : undefined,
      icon: n.kind === 'room' ? '🏠' : n.kind === 'choice_branch' ? '🔀' : n.kind === 'random_branch' ? '🎲' : '🎬',
      isEntry: raw[0]?.id === n.id,
      isActive: n.kind === 'room' ? (selectedRoomId === n.roomId) : (activeSceneId === n.blockId),
      edges,
      issues: issues.length > 0 ? issues : undefined,
    };
  });
}

/** Room 内 Variant 内容流图 → FlowNodeView[] */
export function toContentFlowNodes(
  allBlocks: any[],
  entryBlockId: string | undefined,
  activeSceneId: string | null,
): FlowNodeView[] {
  const targetIdMap = new Map<string, string>();
  for (const b of allBlocks) { targetIdMap.set(b.id, b.id); if (b.scene_id) targetIdMap.set(b.scene_id, b.id); }

  return allBlocks.map((b: any) => {
    const edges: any[] = [];
    const issues: string[] = [];
    let hasChoice = false, hasRandom = false;

    // completionAction（Room 正式机制）
    const ca = b.completionAction as any;
    if (ca?.targetBlockId) {
      const tid = targetIdMap.get(ca.targetBlockId);
      if (!tid) issues.push(`${ca.type || 'next_block'} 目标不存在`);
      else if (tid === b.id) issues.push(`${ca.type || 'next_block'} 指向自己`);
      else if (ca.type === 'choice_branch') { edges.push({ id: `choice:${b.id}`, type: 'choice', targetId: tid, label: '选项出口' }); hasChoice = true; }
      else if (ca.type === 'random_branch') { edges.push({ id: `random:${b.id}`, type: 'random', targetId: tid, weight: 1 }); hasRandom = true; }
      else edges.push({ id: `next:${b.id}`, type: 'next', targetId: tid });
    }

    if (b.completionAction?.type === 'next_block' && edges.length > 1) issues.push('同时存在 next_block 和分支');
    if (hasChoice && hasRandom) issues.push('同时存在玩家选项和随机分支');

    return {
      id: b.id,
      kind: 'block' as const,
      label: b.scene_name || (b.id === entryBlockId ? '起始内容' : `内容步骤`),
      subLabel: `${(b.elements || []).length}元素`,
      icon: (() => {
        const types = (b.elements || []).map((e: any) => e.type);
        if (types.includes('dialogue')) return '💬';
        if (types.includes('choice')) return '🔀';
        if (types.includes('narration')) return '📖';
        return '🎬';
      })(),
      isEntry: b.id === entryBlockId,
      isActive: activeSceneId === b.id,
      edges,
      issues: issues.length > 0 ? issues : undefined,
    };
  });
}
