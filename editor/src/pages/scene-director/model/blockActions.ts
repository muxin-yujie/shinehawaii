// scene-director/model/blockActions.ts
//
// 从 SceneDirector.tsx 抽出的「scene 变换」纯函数。逐行照搬原逻辑,零行为改动。
//   - 原 addSceneBlock      (1414–1432)  → addBlock
//   - 原 updateSceneBlock    (1434–1437)  → updateBlockInScene
//   - 原 delSceneBlock       (1441–1467)  → findEntryVariant + deleteBlockAndReconnect
//   - 原 addElement          (1479–1490)  → addElementToBlock
//   - 原 updateElement       (1492–1497)  → updateElementInScene
//   - 原 delElement          (1499–1503)  → deleteElementFromBlock
//   - 原 moveElement         (1505–1512)  → moveElementInBlock
//
// 故意留在调用点(组件)的「脏东西」:
//   - idGen / emptySceneBlock / emptyElement 造新节点(非确定性)→ 调用点先建好再传进来
//   - alert(入口 Block 守卫)、setActiveSceneId / setEditingElemId(UI 状态)
// 因此本文件全部确定性,golden test 不需要注入任何东西。
//
// ⚠️ 路径假设:本文件在 <原 SceneDirector 目录>/scene-director/model/ 下。
//    按你的实际层级调整下面这一行的 ../ 数量即可(本文件只依赖类型,import 面很小)。
import type { MainFlowNode, ScenePrompt, SceneBlock, SceneElement } from '../../../data/types';

// ───────────────────────── Block ─────────────────────────

/** 插入新 Block。afterBlockId 命中则插在其后并整体重排 order;否则追加到末尾(order=length)。
 *  返回新 scene 和新 block 的 id(调用点用它 setActiveSceneId)。 */
export function addBlock(
  scene: ScenePrompt,
  newBlock: SceneBlock,
  afterBlockId?: string,
): { scene: ScenePrompt; blockId: string } {
  const blocks = scene.sceneBlocks || [];
  if (afterBlockId) {
    const idx = blocks.findIndex(b => b.id === afterBlockId);
    if (idx >= 0) {
      const next = [...blocks];
      next.splice(idx + 1, 0, newBlock);
      return {
        scene: { ...scene, sceneBlocks: next.map((b, i) => ({ ...b, order: i })) },
        blockId: newBlock.id,
      };
    }
  }
  const appended: SceneBlock = { ...newBlock, order: blocks.length };
  return {
    scene: { ...scene, sceneBlocks: [...blocks, appended] },
    blockId: appended.id,
  };
}

/** 用同 id 的新 Block 整体替换。 */
export function updateBlockInScene(scene: ScenePrompt, block: SceneBlock): ScenePrompt {
  const blocks = scene.sceneBlocks || [];
  return { ...scene, sceneBlocks: blocks.map(x => (x.id === block.id ? block : x)) };
}

/** 守卫:若该 Block 是某 Variant 的入口,返回那个 Variant(调用点弹 alert 阻止删除)。 */
export function findEntryVariant(scene: ScenePrompt, blockId: string) {
  return (scene.variants || []).find((v: any) => v.entryBlockId === blockId);
}

export interface RoomDeletionImpact {
  positionIds: string[];
  variantIds: string[];
  affectedBlockIds: string[];
  affectedMainFlowNodeIds: string[];
}

export function getRoomDeletionImpact(scene: ScenePrompt, roomId: string): RoomDeletionImpact {
  const positionIds = (scene.positions || [])
    .filter((position: any) => position.roomId === roomId)
    .map((position: any) => position.id);
  const variantIds = (scene.variants || [])
    .filter((variant: any) => positionIds.includes(variant.positionId))
    .map((variant: any) => variant.id);
  const affectedBlockIds = (scene.sceneBlocks || [])
    .filter((block: any) => variantIds.includes(block.positionVariantId || ''))
    .map((block: any) => block.id);
  const affectedMainFlowNodeIds = (scene.mainFlowNodes || [])
    .filter((node: any) => (
      (node.kind === 'room' && node.roomId === roomId) ||
      (node.kind === 'block' && affectedBlockIds.includes(node.blockId))
    ))
    .map((node: any) => node.id);

  return {
    positionIds,
    variantIds,
    affectedBlockIds,
    affectedMainFlowNodeIds,
  };
}

export function deleteRoomAndCascade(scene: ScenePrompt, roomId: string): ScenePrompt {
  const { positionIds, variantIds, affectedBlockIds, affectedMainFlowNodeIds } = getRoomDeletionImpact(scene, roomId);
  const deletedBlockIds = new Set<string>(affectedBlockIds);

  // 只删 Room 子树中的 block，不清理幸存 block 的外部引用
  const cleanedBlocks = (scene.sceneBlocks || [])
    .filter((block: any) => !deletedBlockIds.has(block.id))
    .map((block: any, index: number) => ({ ...block, order: index }));

  const mainFlowNodes = scene.mainFlowNodes?.length
    ? scene.mainFlowNodes
        .filter((node: any) => !(node.kind === 'room' && node.roomId === roomId) && !(node.kind === 'block' && deletedBlockIds.has(node.blockId)))
        .map((node: any, index: number, nodes: any[]) => ({ ...node, nextNodeId: nodes[index + 1]?.id }))
    : scene.mainFlowNodes;

  return {
    ...scene,
    rooms: (scene.rooms || []).filter((room: any) => room.id !== roomId),
    positions: (scene.positions || []).filter((position: any) => position.roomId !== roomId),
    variants: (scene.variants || []).filter((variant: any) => !positionIds.includes(variant.positionId)),
    connections: (scene.connections || []).filter((connection: any) => connection.roomId !== roomId),
    sceneBlocks: cleanedBlocks,
    ...(affectedMainFlowNodeIds.length > 0 ? { mainFlowNodes } : {}),
  };
}

function relinkMainFlowNodes(scene: ScenePrompt, blockId: string): MainFlowNode[] | undefined {
  const nodes = scene.mainFlowNodes;
  if (!nodes || nodes.length === 0) return nodes;

  const filtered = nodes.filter(n => n.kind !== 'block' || n.blockId !== blockId);
  if (filtered.length === nodes.length) return nodes;

  return filtered.map((node, i) => ({ ...node, nextNodeId: filtered[i + 1]?.id }));
}

/**
 * 删除 Block 并把流程接回去 —— 这是高危逻辑,逐行照搬原 1450–1467。
 *
 * 规则:任何 completionAction=next_block 且指向被删 Block 的「前驱」,
 *   1. 被删 Block 自己也指向某个 next_block(delTarget) → 前驱继承该 target;
 *   2. 否则被删 Block 有非 next_block 的结束动作(delAction) → 前驱继承该结束动作;
 *   3. 否则 → 前驱的 completionAction 置为 undefined。
 * 最后移除被删 Block,并对剩余 Block 的 order 重排为 0..n-1。
 *
 * 注意:调用点应先用 findEntryVariant 做入口守卫,本函数不重复检查。
 */
export function deleteBlockAndReconnect(scene: ScenePrompt, blockId: string): ScenePrompt {
  const blocks = scene.sceneBlocks || [];
  const delBlock = blocks.find(b => b.id === blockId);
  const delTarget =
    delBlock?.completionAction?.type === 'next_block'
      ? (delBlock.completionAction as any).targetBlockId
      : null;
  const delAction = delBlock?.completionAction;

  const cleaned = blocks
    .map(b => {
      let block = b;
      // 1) 重连 completionAction（原逻辑）
      if (
        b.completionAction?.type === 'next_block' &&
        (b.completionAction as any).targetBlockId === blockId
      ) {
        if (delTarget) {
          block = { ...block, completionAction: { type: 'next_block', targetBlockId: delTarget } as any };
        } else if (delAction && delAction.type !== 'next_block') {
          block = { ...block, completionAction: delAction as any };
        } else {
          block = { ...block, completionAction: undefined };
        }
      }
      // 级联清理 choice / branch 中对被删 Block 的引用
      let elModified = false;
      const cleanedElements = (block.elements || []).map(el => {
        if (el.type === 'choice' && (el.choiceOptions || []).length > 0) {
          const nextOptions = el.choiceOptions.map((opt: any) => {
            if (opt?.target?.kind === 'block' && opt.target.blockId === blockId) {
              return { ...opt, target: undefined };
            }
            return opt;
          });
          if (JSON.stringify(nextOptions) !== JSON.stringify(el.choiceOptions || [])) {
            elModified = true;
            return { ...el, choiceOptions: nextOptions };
          }
        }
        return el;
      });
      const cleanedBranches = (block.branches || []).filter((br: any) => br.next_scene_id !== blockId);
      const brModified = cleanedBranches.length !== (block.branches || []).length;
      if (elModified || brModified) {
        return { ...block, elements: cleanedElements, branches: cleanedBranches };
      }
      return block;
    })
    .filter(b => b.id !== blockId)
    .map((b, i) => ({ ...b, order: i }));

  const mainFlowNodes = relinkMainFlowNodes(scene, blockId);

  return {
    ...scene,
    sceneBlocks: cleaned,
    ...(mainFlowNodes ? { mainFlowNodes } : {}),
  };
}

// ──────────────────────── Element ────────────────────────
// 原版操作的是派生的 activeBlock;这里改成显式按 blockId 定位,语义一致。
// 注意:element 的构造(含 choice 默认项 / idGen)留在调用点,函数只负责挂载。

/** 把已建好的 element 追加到指定 Block 末尾。 */
export function addElementToBlock(
  scene: ScenePrompt,
  blockId: string,
  newElement: SceneElement,
): ScenePrompt {
  const blocks = scene.sceneBlocks || [];
  return {
    ...scene,
    sceneBlocks: blocks.map(b =>
      b.id === blockId ? { ...b, elements: [...(b.elements || []), newElement] } : b,
    ),
  };
}

/** 用同 id 的新 element 替换 Block 内对应项。 */
export function updateElementInScene(
  scene: ScenePrompt,
  blockId: string,
  element: SceneElement,
): ScenePrompt {
  const blocks = scene.sceneBlocks || [];
  return {
    ...scene,
    sceneBlocks: blocks.map(b =>
      b.id === blockId
        ? { ...b, elements: (b.elements || []).map(x => (x.id === element.id ? element : x)) }
        : b,
    ),
  };
}

/** 删除 element 并对剩余 element 重排 order。 */
export function deleteElementFromBlock(
  scene: ScenePrompt,
  blockId: string,
  elementId: string,
): ScenePrompt {
  const blocks = scene.sceneBlocks || [];
  return {
    ...scene,
    sceneBlocks: blocks.map(b =>
      b.id === blockId
        ? {
            ...b,
            elements: (b.elements || [])
              .filter(e => e.id !== elementId)
              .map((e, i) => ({ ...e, order: i })),
          }
        : b,
    ),
  };
}

/** 上/下移 element,越界返回原 scene。 */
export function moveElementInBlock(
  scene: ScenePrompt,
  blockId: string,
  elementId: string,
  dir: number,
): ScenePrompt {
  const blocks = scene.sceneBlocks || [];
  const block = blocks.find(b => b.id === blockId);
  if (!block) return scene;
  const els = [...(block.elements || [])];
  const idx = els.findIndex(e => e.id === elementId);
  if (idx < 0 || idx + dir < 0 || idx + dir >= els.length) return scene;
  [els[idx], els[idx + dir]] = [els[idx + dir], els[idx]];
  const reordered = els.map((e, i) => ({ ...e, order: i }));
  return {
    ...scene,
    sceneBlocks: blocks.map(b => (b.id === blockId ? { ...b, elements: reordered } : b)),
  };
}
