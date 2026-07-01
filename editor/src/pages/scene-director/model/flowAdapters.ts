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
  const rooms = scene?.rooms || [];
  const raw = scene?.mainFlowNodes || [];
  if (raw.length === 0) return [];

  const nodeById = new Map<string, typeof raw[0]>();
  for (const n of raw) nodeById.set(n.id, n);

  const blockIdToFlowId = new Map<string, string>();
  const roomIdToFlowId = new Map<string, string>();
  for (const n of raw) {
    if (n.kind === 'block') {
      blockIdToFlowId.set(n.blockId, n.id);
      const sb = sceneBlocks.find((b: any) => b.id === n.blockId);
      if (sb?.scene_id) blockIdToFlowId.set(sb.scene_id, n.id);
    } else if (n.kind === 'room') {
      roomIdToFlowId.set(n.roomId, n.id);
    }
  }

  return raw.map((n: any) => {
    const edges: any[] = [];
    const issues: string[] = [];

    const block = n.kind === 'block' ? sceneBlocks.find((b: any) => b.id === n.blockId) : null;
    const room = n.kind === 'room' ? rooms.find((r: any) => r.id === n.roomId) : null;
    let hasChoice = false;

    if (block) {
      for (const el of (block.elements || [])) {
        if (el.type !== 'choice') continue;
        for (const opt of (el.choiceOptions || [])) {
          if (!opt.target) continue;
          let targetId: string | undefined;
          if (opt.target.kind === 'block') targetId = blockIdToFlowId.get(opt.target.blockId);
          if (opt.target.kind === 'room') targetId = roomIdToFlowId.get(opt.target.roomId);
          if (!targetId) {
            issues.push(`选项 "${opt.text || opt.id}" 目标不存在`);
            continue;
          }
          if (targetId === n.id) {
            issues.push(`选项 "${opt.text || opt.id}" 指向自己`);
            continue;
          }
          edges.push({
            id: `choice:${n.id}:${opt.id}`,
            type: 'choice',
            targetId,
            label: opt.text || '选项',
            optionId: opt.id,
          });
          hasChoice = true;
        }
      }
    }

    if (!hasChoice && (n.kind === 'block' || n.kind === 'room') && n.nextNodeId) {
      if (n.nextNodeId === n.id) issues.push('nextNodeId 指向自己');
      else if (!nodeById.has(n.nextNodeId)) issues.push(`nextNodeId 目标 ${n.nextNodeId} 不存在`);
      else edges.push({ id: `next:${n.id}`, type: 'next', targetId: n.nextNodeId });
    }

    return {
      id: n.id,
      kind: n.kind === 'room' ? 'room' as const : 'block' as const,
      label: n.kind === 'room' ? (room?.name || n.roomId || '?')
        : (block?.scene_name || block?.scene_id || n.blockId || '?'),
      subLabel: n.kind === 'room' && room ? `${(scene?.positions || []).filter((p: any) => p.roomId === room.id).length || 0}地点` : undefined,
      icon: n.kind === 'room' ? '🏠' : '🎬',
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

    for (const el of (b.elements || [])) {
      if (el.type !== 'choice') continue;
      for (const opt of (el.choiceOptions || [])) {
        if (!opt.target || opt.target.kind !== 'block') continue;
        const tid = targetIdMap.get(opt.target.blockId);
        if (!tid) {
          issues.push(`选项 "${opt.text || opt.id}" 目标不存在`);
          continue;
        }
        if (tid === b.id) {
          issues.push(`选项 "${opt.text || opt.id}" 指向自己`);
          continue;
        }
        edges.push({
          id: `choice:${b.id}:${opt.id}`,
          type: 'choice',
          targetId: tid,
          label: opt.text || '选项',
          optionId: opt.id,
        });
        hasChoice = true;
      }
    }

    const ca = b.completionAction as any;
    if (!hasChoice && ca?.targetBlockId) {
      const tid = targetIdMap.get(ca.targetBlockId);
      if (!tid) issues.push(`${ca.type || 'next_block'} 目标不存在`);
      else if (tid === b.id) issues.push(`${ca.type || 'next_block'} 指向自己`);
      else if (ca.type === 'random_branch') {
        edges.push({ id: `random:${b.id}`, type: 'random', targetId: tid, weight: 1, branchId: `random:${b.id}` });
        hasRandom = true;
      } else edges.push({ id: `next:${b.id}`, type: 'next', targetId: tid });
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
