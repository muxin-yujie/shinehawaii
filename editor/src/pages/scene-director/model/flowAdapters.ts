// scene-director/model/flowAdapters.ts
//
// 从 SceneDirector.tsx 抽出的 FlowNodeView 适配器,纯函数。
import type { ScenePrompt, SceneBlock } from '../../../data/types';
import type { FlowNodeView } from '../../../components/LinearFlowEditor';

/** 将 sceneBlocks 的 order 按 mainFlowNodes 链重排，让 Player 和 FlowEditor 同一顺序 */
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

export function toMainFlowNodes(
  scene: ScenePrompt | null,
  selectedRoomId: string | null,
  activeSceneId: string | null,
): FlowNodeView[] {
  const sceneBlocks = scene?.sceneBlocks || [];
    const raw = (scene?.mainFlowNodes||[]).length > 0
      ? scene!.mainFlowNodes!
      : (() => {
          const auto: any[] = sceneBlocks.filter((b: any) => !b.positionVariantId).map((b: any) => ({ id: b.id, kind: 'block', blockId: b.id }));
          // 自动连边：按 order 串成链，FlowEditor 才能画出箭头
          for (let i = 0; i < auto.length - 1; i++) auto[i].nextNodeId = auto[i + 1].id;
          return auto;
        })();
    // 建立 block/scene_id → flow node ID 映射
    const blockIdToFlowId = new Map<string,string>();
    for (const n of raw) { if (n.kind==='block') { blockIdToFlowId.set(n.blockId, n.id); const sb=sceneBlocks.find((b:any)=>b.id===n.blockId); if(sb?.scene_id) blockIdToFlowId.set(sb.scene_id, n.id); } }

    return raw.map((n:any) => {
      const isRoom = n.kind === 'room';
      const room = isRoom ? (scene?.rooms||[]).find((r:any)=>r.id===n.roomId) : null;
      const block = !isRoom ? sceneBlocks.find((b:any)=>b.id===n.blockId) : null;
      const edges: any[] = [];
      const issues: string[] = [];
      // 普通出口
      if (n.nextNodeId) {
        if (n.nextNodeId === n.id) issues.push('nextNodeId 指向自己');
        else if (!raw.some((x:any)=>x.id===n.nextNodeId)) issues.push(`nextNodeId 目标 ${n.nextNodeId} 不存在`);
        else edges.push({ id: `next:${n.id}`, type: 'next', targetId: n.nextNodeId });
      }
      // choice 分支（跳过 menu 模式）
      if (block) {
        let hasChoice = false, hasRandom = false;
        for (const el of (block.elements||[])) {
          if (el.type==='choice' && el.choiceMode!=='menu' && (el.choiceOptions||[]).length>0) {
            for (const opt of el.choiceOptions) {
              if (!opt.next_scene_id) continue;
              if (opt.next_scene_id === n.blockId || opt.next_scene_id === n.id) { issues.push('选项目标指向自己'); continue; }
              const tgtFlowId = blockIdToFlowId.get(opt.next_scene_id);
              if (!tgtFlowId) { const tgtBlock = sceneBlocks.find((b:any)=>b.scene_id===opt.next_scene_id||b.id===opt.next_scene_id); if(tgtBlock){issues.push(`选项「${opt.text}」目标 Block 未加入主流程`);}else{issues.push(`选项「${opt.text}」目标不存在`);} continue; }
              edges.push({ id: `choice:${opt.id}`, type: 'choice', targetId: tgtFlowId, label: opt.text || '?', optionId: opt.id });
              hasChoice = true;
            }
          }
        }
        // random 分支
        if ((block.branches||[]).length>0) {
          const total = (block.branches||[]).reduce((s:number,br:any)=>s+br.weight,0);
          for (const br of (block.branches||[])) {
            if (!br.next_scene_id) continue;
            if (br.next_scene_id === n.blockId || br.next_scene_id === n.id) { issues.push('随机分支目标指向自己'); continue; }
            const tgtFlowId = blockIdToFlowId.get(br.next_scene_id);
            if (!tgtFlowId) { const tgtBlock = sceneBlocks.find((b:any)=>b.scene_id===br.next_scene_id||b.id===br.next_scene_id); if(tgtBlock){issues.push('随机分支目标 Block 未加入主流程');}else{issues.push('随机分支目标不存在');} continue; }
            edges.push({ id: `random:${br.id}`, type: 'random', targetId: tgtFlowId, weight: br.weight, percentage: total>0?Math.round(br.weight/total*100):0, branchId: br.id });
            hasRandom = true;
          }
        }
        if (hasChoice && hasRandom) issues.push('同时存在玩家选项和随机分支');
      }
      if (n.nextNodeId && edges.length>1) issues.push('同时存在普通出口和分支');
      return {
        id: n.id,
        kind: isRoom ? 'room' as const : 'block' as const,
        label: isRoom ? (room?.name||n.roomId||'?') : (block?.scene_name||block?.scene_id||n.blockId||'?'),
        subLabel: isRoom && room ? `${(scene?.positions||[]).filter((p:any)=>p.roomId===room.id).length||0}地点` : undefined,
        icon: isRoom ? '🏠' : '🎬',
        isEntry: raw[0]?.id === n.id,
        isActive: isRoom ? (selectedRoomId === n.roomId) : (activeSceneId === n.blockId),
        edges,
        issues: issues.length>0 ? issues : undefined,
      };
    });
}

export function toContentFlowNodes(
  allBlocks: any[],
  entryBlockId: string | undefined,
  activeSceneId: string | null,
): FlowNodeView[] {
    // 建立 scene_id → block.id 映射
    const targetIdMap = new Map<string,string>();
    for (const b of allBlocks) { targetIdMap.set(b.id, b.id); if (b.scene_id) targetIdMap.set(b.scene_id, b.id); }
    return allBlocks.map((b:any) => {
      const edges: any[] = [];
      const issues: string[] = [];
      let hasChoice = false, hasRandom = false;
      const ca = b.completionAction as any;
      if (ca?.targetBlockId) {
        const tid = targetIdMap.get(ca.targetBlockId);
        if (!tid) issues.push(`${ca.type || 'next_block'} 目标不存在`);
        else if (tid === b.id) issues.push(`${ca.type || 'next_block'} 指向自己`);
        else if (ca.type === 'choice_branch') { edges.push({ id: `choice:${b.id}`, type: 'choice', targetId: tid, label: '选项出口' }); hasChoice = true; }
        else if (ca.type === 'random_branch') { edges.push({ id: `random:${b.id}`, type: 'random', targetId: tid, weight: 1 }); hasRandom = true; }
        else edges.push({ id: `next:${b.id}`, type: 'next', targetId: tid });
      }
      for (const el of (b.elements||[])) {
        if (el.type==='choice' && el.choiceMode!=='menu' && (el.choiceOptions||[]).length>0) {
          for (const opt of el.choiceOptions) {
            if (!opt.next_scene_id) continue;
            const tid = targetIdMap.get(opt.next_scene_id);
            if (!tid) { issues.push(`选项「${opt.text}」目标不存在`); continue; }
            if (tid === b.id) { issues.push(`选项「${opt.text}」指向自己`); continue; }
            edges.push({ id: `choice:${opt.id}`, type: 'choice', targetId: tid, label: opt.text || '?', optionId: opt.id });
            hasChoice = true;
          }
        }
      }
      if ((b.branches||[]).length>0) {
        const total = (b.branches||[]).reduce((s:number,br:any)=>s+br.weight,0);
        for (const br of (b.branches||[])) {
          if (!br.next_scene_id) continue;
          const tid = targetIdMap.get(br.next_scene_id);
          if (!tid) { issues.push('随机分支目标不存在'); continue; }
          if (tid === b.id) { issues.push('随机分支指向自己'); continue; }
          edges.push({ id: `random:${br.id}`, type: 'random', targetId: tid, weight: br.weight, percentage: total>0?Math.round(br.weight/total*100):0, branchId: br.id });
          hasRandom = true;
        }
      }
      if (b.completionAction?.type==='next_block' && edges.length>1) issues.push('同时存在 next_block 和分支');
      if (hasChoice && hasRandom) issues.push('同时存在玩家选项和随机分支');
      return {
        id: b.id,
        kind: 'block' as const,
        label: b.scene_name || (b.id===entryBlockId ? '起始内容' : `内容步骤`),
        subLabel: `${(b.elements||[]).length}元素`,
        icon: (()=>{const types=(b.elements||[]).map((e:any)=>e.type);if(types.includes('dialogue'))return'💬';if(types.includes('choice'))return'🔀';if(types.includes('narration'))return'📖';return'🎬';})(),
        isEntry: b.id === entryBlockId,
        isActive: activeSceneId === b.id,
        edges,
        issues: issues.length>0 ? issues : undefined,
      };
    });
}