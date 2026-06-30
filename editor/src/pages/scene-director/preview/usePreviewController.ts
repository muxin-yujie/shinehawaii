// scene-director/preview/usePreviewController.ts
//
// 鍏ㄥ睆棰勮 + Room runtime 鐨勬椿寮曟搸,浠?SceneDirector.tsx 鎶藉嚭銆傚凡鍒犵殑鏃х嚎鎬ч瑙堟畫楠镐笉鍦ㄦ鍒椼€?
// 娉ㄦ剰:杩欎釜 controller 涓嶇缂栬緫閫夋嫨(editingElemId 绛?鈥斺€?閭ｄ簺鍙瓨鍦ㄤ簬宸插垹鐨勬浠ｇ爜閲?鎵€浠?
// 瀹冭窡缂栬緫鍣ㄥ畬鍏ㄨВ鑰?鍏ュ弬鍙 selectedScene / sceneBlocks / characters銆?
//
// 涓庡師鏂囦欢鐨勫敮涓€缁撴瀯宸紓:fullPreviewAdvance 鐨勫畾涔夋尓鍒颁簡鐢ㄥ畠鐨?effect 涔嬪墠,娑堥櫎鍘?1612鈫?652
// 鐨勫墠鍚戝紩鐢ㄣ€傚叾浣欓€愯鐓ф惉,琛屽彿瑙佹敞閲娿€?
//
// 鈿狅笍 shared/* 鐩稿璺緞鎸変綘鐨勫眰绾ц皟鏁存垨鐢ㄥ埆鍚?瑙?useDialoguePreview.ts 鍚屾牱鐨勬敞鎰?銆?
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
  // 鈹€鈹€ state (鍘?1070/1072/1074/1075/1076/1112) 鈹€鈹€
  const [showFullPreview, setShowFullPreview] = useState(false);
  const [previewBlockIdx, setPreviewBlockIdx] = useState(0);
  const [previewElemIdx, setPreviewElemIdx] = useState(0);
  const [currentStateIdx, setCurrentStateIdx] = useState(0);
  const [turnCount, setTurnCount] = useState(0);
  const [aiNarration, setAiNarration] = useState<{ en: string; zh: string } | null>(null);
  const stateIdxRef = useRef(0);

  // 鈹€鈹€ turn / phrase 璁℃暟 (鍘?1141 / 1149) 鈹€鈹€
  const handleTurnComplete = useCallback((_elem: SceneElement) => {
    setTurnCount(prev => {
      const next = prev + 1;
      console.log(`馃攧 Turn: ${prev} 鈫?${next}`);
      return next;
    });
  }, []);
  const handlePhraseDone = useCallback(() => {
    const old = stateIdxRef.current;
    stateIdxRef.current += 1;
    setCurrentStateIdx(stateIdxRef.current);
    console.log(`馃攽 PHRASE_DONE! State: ${old} 鈫?${stateIdxRef.current}`);
  }, []);

  // 鈹€鈹€ dl 杩愯鏃?+ onRoomCompleted (鍘?1175鈥?188) 鈹€鈹€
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

  // 鈹€鈹€ Room 妯″紡:鍒?block 鏃堕噸缃厓绱犵储寮?(鍘?1190鈥?196) 鈹€鈹€
  const lastRoomBlockRef = useRef<string | null>(null);
  useEffect(() => {
    if (dl.flowSnap?.currentBlockId && dl.flowSnap.currentBlockId !== lastRoomBlockRef.current) {
      lastRoomBlockRef.current = dl.flowSnap.currentBlockId;
      const roomBlockIdx = sceneBlocks.findIndex(b => b.id === dl.flowSnap?.currentBlockId);
      if (roomBlockIdx >= 0) setPreviewBlockIdx(roomBlockIdx);
      setPreviewElemIdx(0);
    }
    // 渚濊禆鏁呮剰鍙斁 currentBlockId,鎵块噸,鍒 lint 琛ュ叏
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dl.flowSnap?.currentBlockId]);

  // 鈹€鈹€ 鍏ㄥ睆鍙鍏冪礌 map (鍘?1220鈥?227) 鈹€鈹€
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

  // 鈹€鈹€ 鎺ㄨ繘 (鍘?1652鈥?680);瀹氫箟鎻愬墠鍒颁笅闈㈤偅涓?effect 涔嬪墠 鈹€鈹€
  const fullPreviewAdvance = () => {
    setAiNarration(null);
    dl.reset();
    setCurrentStateIdx(0); stateIdxRef.current = 0; setTurnCount(0);
    // Room 妯″紡锛氬厛鍦?block 鍐呮帹杩涘厓绱狅紝鎾畬鍐?completeBlock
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
    // 鏃х嚎鎬фā寮?
    const block = sceneBlocks[previewBlockIdx];
    if (!block) { setShowFullPreview(false); return; }
    const els = visibleByBlock.get(block.id) || [];
    const curElem = els[previewElemIdx];
    let nextBlockIdx = previewBlockIdx;
    let nextElemIdx = previewElemIdx;    if (previewElemIdx < els.length - 1) {
      nextElemIdx = previewElemIdx + 1;
    } else if (previewBlockIdx < sceneBlocks.length - 1) {
      nextBlockIdx = previewBlockIdx + 1; nextElemIdx = 0;
    } else {
      setShowFullPreview(false); return;
    }
    setPreviewBlockIdx(nextBlockIdx);
    setPreviewElemIdx(nextElemIdx);
  };

  // 鈹€鈹€ 鍏ㄥ睆瀵硅瘽鍏冪礌鑷姩瑙﹀彂寮€鍦虹櫧 (鍘?1604鈥?614) 鈹€鈹€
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
    // 渚濊禆鏁呮剰鍙斁杩欏嚑涓叧閿?identity,鎵块噸,鍒 lint 琛ュ叏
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
