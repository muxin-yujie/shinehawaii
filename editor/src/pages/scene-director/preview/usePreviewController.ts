// scene-director/preview/usePreviewController.ts
//
// 全屏预览 + Room runtime 的活引擎,从 SceneDirector.tsx 抽出。已删的旧线性预览残骸不在此列。
// 注意:这个 controller 不碰编辑选择(editingElemId 等)—— 那些只存在于已删的死代码里,所以
// 它跟编辑器完全解耦,入参只要 selectedScene / sceneBlocks / characters。
//
// 与原文件的唯一结构差异:fullPreviewAdvance 的定义挪到了用它的 effect 之前,消除原 1612←1652
// 的前向引用。其余逐行照搬,行号见注释。
//
// ⚠️ shared/* 相对路径按你的层级调整或用别名(见 useDialoguePreview.ts 同样的注意)。
import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import type { ScenePrompt, SceneBlock, SceneElement, Character } from '../../../data/types';
import { filterVisibleElements } from '../../../../../shared/roomRuntime.js';
import { useDialoguePreview } from './useDialoguePreview';

interface Args {
  selectedScene: ScenePrompt | null;
  sceneBlocks: SceneBlock[];
  characters: Character[];
}

export function usePreviewController({ selectedScene, sceneBlocks, characters }: Args) {
  // ── state (原 1070/1072/1074/1075/1076/1112) ──
  const [showFullPreview, setShowFullPreview] = useState(false);
  const [previewBlockIdx, setPreviewBlockIdx] = useState(0);
  const [previewElemIdx, setPreviewElemIdx] = useState(0);
  const [currentStateIdx, setCurrentStateIdx] = useState(0);
  const [turnCount, setTurnCount] = useState(0);
  const [aiNarration, setAiNarration] = useState<{ en: string; zh: string } | null>(null);
  const stateIdxRef = useRef(0);

  // ── turn / phrase 计数 (原 1141 / 1149) ──
  const handleTurnComplete = useCallback((_elem: SceneElement) => {
    setTurnCount(prev => {
      const next = prev + 1;
      console.log(`🔄 Turn: ${prev} → ${next}`);
      return next;
    });
  }, []);
  const handlePhraseDone = useCallback(() => {
    const old = stateIdxRef.current;
    stateIdxRef.current += 1;
    setCurrentStateIdx(stateIdxRef.current);
    console.log(`🔑 PHRASE_DONE! State: ${old} → ${stateIdxRef.current}`);
  }, []);

  // ── dl 运行时 + onRoomCompleted (原 1175–1188) ──
  const sceneContext = selectedScene
    ? [selectedScene.aiContext, selectedScene.aiPrompt].filter(Boolean).join('\n')
    : '';
  const dl = useDialoguePreview(sceneContext, characters, selectedScene, (result: any) => {
    const roomNode = (selectedScene?.mainFlowNodes || []).find(
      (n: any) => n.kind === 'room' && n.roomId === result.roomId,
    );
    const nextNodeId = roomNode?.nextNodeId;
    if (!nextNodeId) { setShowFullPreview(false); return; }
    const nextNode = (selectedScene?.mainFlowNodes || []).find((n: any) => n.id === nextNodeId);
    if (!nextNode) { setShowFullPreview(false); return; }
    if (nextNode.kind === 'room') {
      dl.flowRef.current?.enterRoom(nextNode.roomId);
    } else if (nextNode.kind === 'block') {
      const targetIdx = (selectedScene?.sceneBlocks || []).findIndex(b => b.id === nextNode.blockId);
      if (targetIdx >= 0) { setPreviewBlockIdx(targetIdx); setPreviewElemIdx(0); }
    }
  });

  // ── Room 模式:切 block 时重置元素索引 (原 1190–1196) ──
  const lastRoomBlockRef = useRef<string | null>(null);
  useEffect(() => {
    if (dl.flowSnap?.currentBlockId && dl.flowSnap.currentBlockId !== lastRoomBlockRef.current) {
      lastRoomBlockRef.current = dl.flowSnap.currentBlockId;
      const roomBlockIdx = sceneBlocks.findIndex(b => b.id === dl.flowSnap?.currentBlockId);
      if (roomBlockIdx >= 0) setPreviewBlockIdx(roomBlockIdx);
      setPreviewElemIdx(0);
    }
    // 依赖故意只放 currentBlockId,承重,别让 lint 补全
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dl.flowSnap?.currentBlockId]);

  // ── 全屏可见元素 map (原 1220–1227) ──
  const visibleByBlock = useMemo(() => {
    const state = {
      variables: dl.eventState?.variables || {},
      eventVariables: dl.eventState?.variables || {},
      roomVariables: dl.eventState?.roomVariables || {},
    };
    const map = new Map<string, SceneElement[]>();
    for (const b of sceneBlocks) {
      map.set(b.id, filterVisibleElements(b.elements || [], state));
    }
    return map;
  }, [sceneBlocks, dl.eventState]);

  // ── 推进 (原 1652–1680);定义提前到下面那个 effect 之前 ──
  const fullPreviewAdvance = () => {
    setAiNarration(null);
    dl.reset();
    setCurrentStateIdx(0); stateIdxRef.current = 0; setTurnCount(0);
    // Room 模式：先在 block 内推进元素，播完再 completeBlock
    if (dl.flowSnap?.currentRoomId) {
      const roomBlock = sceneBlocks.find(b => b.id === dl.flowSnap?.currentBlockId);
      const roomElems = roomBlock
        ? filterVisibleElements(roomBlock.elements || [], {
          variables: {
            ...(dl.eventState?.variables || {}),
            ...(dl.flowSnap.roomVariables || {}),
          },
        })
        : [];
      if (previewElemIdx + 1 < roomElems.length) {
        setPreviewElemIdx(previewElemIdx + 1);
      } else {
        dl.flowRef.current?.completeBlock();
      }
      return;
    }
    // 旧线性模式
    const block = sceneBlocks[previewBlockIdx];
    if (!block) { setShowFullPreview(false); return; }
    const els = visibleByBlock.get(block.id) || [];
    const curElem = els[previewElemIdx];
    let nextBlockIdx = previewBlockIdx;
    let nextElemIdx = previewElemIdx;
    if (curElem?.next_scene_id) {
      const targetIdx = sceneBlocks.findIndex(b => b.scene_id === curElem.next_scene_id);
      if (targetIdx >= 0) { nextBlockIdx = targetIdx; nextElemIdx = 0; }
    } else if (previewElemIdx < els.length - 1) {
      nextElemIdx = previewElemIdx + 1;
    } else if (previewBlockIdx < sceneBlocks.length - 1) {
      nextBlockIdx = previewBlockIdx + 1; nextElemIdx = 0;
    } else {
      setShowFullPreview(false); return;
    }
    setPreviewBlockIdx(nextBlockIdx);
    setPreviewElemIdx(nextElemIdx);
  };

  // ── 全屏对话元素自动触发开场白 (原 1604–1614) ──
  const fullBlock = showFullPreview
    ? (dl.flowSnap?.currentRoomId
      ? (sceneBlocks.find(b => b.id === dl.flowSnap?.currentBlockId) || sceneBlocks[previewBlockIdx])
      : sceneBlocks[previewBlockIdx])
    : null;
  const fullVisibleEls = fullBlock
    ? (dl.flowSnap?.currentRoomId
      ? filterVisibleElements(fullBlock.elements || [], {
        variables: {
          ...(dl.eventState?.variables || {}),
          ...(dl.flowSnap.roomVariables || {}),
        },
      })
      : (visibleByBlock.get(fullBlock.id) || []))
    : [];
  const fullElem = fullVisibleEls[previewElemIdx] || null;
  const fullPreviewOpenRef = useRef(false);
  useEffect(() => {
    if (!showFullPreview) { fullPreviewOpenRef.current = false; return; }
    if (!fullElem || fullElem.type !== 'dialogue') return;
    dl.reset();
    setCurrentStateIdx(0); stateIdxRef.current = 0; setTurnCount(0);
    dl.genFirstLine(fullElem, fullPreviewAdvance, handlePhraseDone);
    return () => { dl.reset(); };
    // 依赖故意只放这几个关键 identity,承重,别让 lint 补全
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showFullPreview, fullBlock?.id, fullElem?.id]);

  return {
    dl,
    showFullPreview, setShowFullPreview,
    previewBlockIdx, setPreviewBlockIdx,
    previewElemIdx, setPreviewElemIdx,
    aiNarration, setAiNarration,
    currentStateIdx, turnCount,
    visibleByBlock,
    handleTurnComplete, handlePhraseDone, fullPreviewAdvance,
  };
}
