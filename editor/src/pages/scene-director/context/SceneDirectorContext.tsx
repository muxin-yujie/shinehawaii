// scene-director/context/SceneDirectorContext.tsx
//
// 唯一的「共享核心」:选择 + 路由 + selectedScene + updateScene。
// 这是每个 workspace / panel 都要的一组(原 SceneDirector.tsx 976–982 + 1122–1129、
// 派生 1162),所以放进 context。注意:预览子系统 / 栏宽 / 角色舞台 的那 ~30 个 state
// 各自拥有,不进这里 —— 它们走 usePreviewController / useResizableColumns 等独立 hook。
//
// 实现成 Context + useState 只是其一;切片边界不变的前提下,换 useReducer 或 zustand
// 都行,消费侧 useSceneDirector() / useSceneActions() 的接口可以保持不动。
//
// ⚠️ 路径假设:本文件在 <原 SceneDirector 目录>/scene-director/context/ 下,按实际层级调 ../。
import React, { createContext, useContext, useMemo, useState } from 'react';
import type { ScenePrompt, SceneBlock, SceneElement } from '../../../data/types';
import {
  addBlock,
  updateBlockInScene,
  deleteBlockAndReconnect,
  findEntryVariant,
  addElementToBlock,
  updateElementInScene,
  deleteElementFromBlock,
  moveElementInBlock,
} from '../model/blockActions';

// 原 1122 的内联 union 提到这里并导出,四层 workspace 共用。
export type WorkspaceView =
  | { kind: 'mainFlow' }
  | { kind: 'roomMap'; roomId: string }
  | { kind: 'positionStates'; roomId: string; positionId: string }
  | { kind: 'variantContent'; roomId: string; positionId: string; variantId: string };

// 一次改一个或多个选择;传 null 表示清空。只列出 patch 里有的 key 才会动。
export interface SelectionPatch {
  event?: string | null;
  room?: string | null;
  position?: string | null;
  variant?: string | null;
  block?: string | null; // 原 activeSceneId
  elem?: string | null;  // 原 editingElemId
}

export interface SceneDirectorContextValue {
  // ── 选择 + 路由 ──
  selectedEventId: string | null;
  activeSceneId: string | null;
  editingElemId: string | null;
  selectedRoomId: string | null;
  selectedPositionId: string | null;
  selectedVariantId: string | null;
  workspaceView: WorkspaceView;
  // ── 派生 ──
  selectedScene: ScenePrompt | null;
  // ── 操作 ──
  select: (patch: SelectionPatch) => void;
  goto: (view: WorkspaceView) => void;
  updateScene: (next: ScenePrompt) => void; // 唯一写口
}

const Ctx = createContext<SceneDirectorContextValue | null>(null);

export function useSceneDirector(): SceneDirectorContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSceneDirector 必须在 <SceneDirectorProvider> 内使用');
  return v;
}

export const SceneDirectorProvider: React.FC<{
  scenes: ScenePrompt[];
  onChange: (scenes: ScenePrompt[]) => void;
  children: React.ReactNode;
}> = ({ scenes, onChange, children }) => {
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [activeSceneId, setActiveSceneId] = useState<string | null>(null);
  const [editingElemId, setEditingElemId] = useState<string | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [selectedPositionId, setSelectedPositionId] = useState<string | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [workspaceView, setWorkspaceView] = useState<WorkspaceView>({ kind: 'mainFlow' });

  // 原 1162
  const selectedScene = useMemo(
    () => scenes.find(s => s.eventId === selectedEventId) || null,
    [scenes, selectedEventId],
  );

  const select = (p: SelectionPatch) => {
    if ('event' in p) setSelectedEventId(p.event ?? null);
    if ('room' in p) setSelectedRoomId(p.room ?? null);
    if ('position' in p) setSelectedPositionId(p.position ?? null);
    if ('variant' in p) setSelectedVariantId(p.variant ?? null);
    if ('block' in p) setActiveSceneId(p.block ?? null);
    if ('elem' in p) setEditingElemId(p.elem ?? null);
  };

  // 原 1277
  const updateScene = (s: ScenePrompt) => { if (!s?.id) return; onChange(scenes.map(x => (x.id === s.id ? s : x))); };

  const value: SceneDirectorContextValue = {
    selectedEventId,
    activeSceneId,
    editingElemId,
    selectedRoomId,
    selectedPositionId,
    selectedVariantId,
    workspaceView,
    selectedScene,
    select,
    goto: setWorkspaceView,
    updateScene,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};

// ─────────────────────────────────────────────────────────────
// 把纯函数 blockActions 接到 context 的 selectedScene / updateScene 上,
// workspace / panel 直接拿 ready-to-call 的动作,不必各自重复 selectedScene 守卫。
//
// 注意分层:UI 副作用不进这里。
//   - deleteBlock 不弹 alert,而是返回 { ok, blockedByEntryVariant },由组件决定怎么提示。
//   - 造新节点的工厂 emptySceneBlock / emptyElement 暂留在组件(含 idGen,非确定性);
//     下一步挪到 model/factories.ts 后,addBlock/addElement 可改成只收 (afterBlockId?) / (type)。
// ─────────────────────────────────────────────────────────────
export function useSceneActions() {
  const { selectedScene, activeSceneId, updateScene, select } = useSceneDirector();

  return {
    // Block
    addBlock(newBlock: SceneBlock, afterBlockId?: string) {
      if (!selectedScene) return;
      const { scene, blockId } = addBlock(selectedScene, newBlock, afterBlockId);
      updateScene(scene);
      select({ block: blockId });
    },
    updateBlock(block: SceneBlock) {
      if (!selectedScene) return;
      updateScene(updateBlockInScene(selectedScene, block));
      select({ block: block.id });
    },
    /** 返回 { ok }。ok=false 且带 blockedByEntryVariant 时,组件负责弹「不能删入口 Block」提示。 */
    deleteBlock(id: string): { ok: boolean; blockedByEntryVariant?: string } {
      if (!selectedScene) return { ok: false };
      const entry = findEntryVariant(selectedScene, id);
      if (entry) return { ok: false, blockedByEntryVariant: (entry as any).name };
      if (activeSceneId === id) select({ block: null, elem: null });
      updateScene(deleteBlockAndReconnect(selectedScene, id));
      return { ok: true };
    },

    // Element(blockId 显式传入;原版用派生 activeBlock,语义一致)
    addElement(blockId: string, newElement: SceneElement) {
      if (!selectedScene) return;
      updateScene(addElementToBlock(selectedScene, blockId, newElement));
      select({ elem: newElement.id });
    },
    updateElement(blockId: string, element: SceneElement) {
      if (!selectedScene) return;
      updateScene(updateElementInScene(selectedScene, blockId, element));
      select({ elem: element.id });
    },
    deleteElement(blockId: string, elementId: string) {
      if (!selectedScene) return;
      updateScene(deleteElementFromBlock(selectedScene, blockId, elementId));
    },
    moveElement(blockId: string, elementId: string, dir: number) {
      if (!selectedScene) return;
      const next = moveElementInBlock(selectedScene, blockId, elementId, dir);
      if (next !== selectedScene) updateScene(next);
    },
  };
}
