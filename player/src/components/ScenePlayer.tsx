import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { createDialogueRuntime, splitDialogueText } from '@shared/dialogueRuntime.js';
import { fitStageBox, spriteHeightPx } from '@shared/stageLayout.js';
import { refilterElements, canNavigateRoom, filterVisibleElements } from '../../../shared/roomRuntime.js';
import { createSceneFlowRuntime, applyDialogueVariablePatch } from '../../../shared/sceneFlowRuntime.js';
import { resolveAssetUrl } from '../data/game-loader';
import { collectWordsFromText } from '../state/game-state';
import {
  isLastElementOfBlock,
} from '../state/nonRoomNavigation';

import { acquireBlocksAndElements, findEntryNode } from '../state/sceneInit';
import { resolveBlockExit, resolveMainFlowNext, computeGlobalIndex } from '../state/sceneProgression';
import { buildEventEndPayload } from '../state/eventExit';
import { buildCharPortraits, computeCharDiff } from '../state/portraits';
import { useBGM } from '../hooks/useBGM';
import { useTTS } from '../hooks/useTTS';
import { useChatHistory } from '../hooks/useChatHistory';
import { useSTT } from '../hooks/useSTT';
import { DictionaryOverlay } from '../ui/DictionaryOverlay';
import { SettingsOverlay } from '../ui/SettingsOverlay';
import { SceneHud } from './SceneHud';
import { SceneSidebar } from './SceneSidebar';
import { SceneRightRail } from './SceneRightRail';
import { DialogueTextbox } from './DialogueTextbox';
import type { GameData, SceneBlock, SceneElement, Character, EventEndResult, DictionaryEntry } from '../data/types';
import type { GameEvent, ScenePrompt } from '../data/types';

// ─── Transport: call AI server ───
declare const __SERVER_URL__: string;
const SERVER = typeof __SERVER_URL__ !== 'undefined' ? __SERVER_URL__ : 'http://localhost:3000';

async function postToServer(params: any) {
  console.log('POST /api/chat', params.charName, '"' + (params.playerMessage || '').slice(0, 40) + '"');
  try {
    const r = await fetch(`${SERVER}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!r.ok) throw new Error(`AI server error: HTTP ${r.status}`);
    const data = await r.json();
    if (data.error) throw new Error(data.error);
    console.log('NPC:', data.en?.slice(0, 60));
    return data;
  } catch (e: any) {
    console.error('AI transport failed:', e.message);
    // Return a placeholder reply so the scene can continue after network failure.
    return { en: '(Connection lost, please try again)', zh: 'Connection lost, please try again.', action_zh: '', dialogue_end: false, phrase_done: false };
  }
}

// ─── Props ───
interface ScenePlayerProps {
  gameData: GameData;
  event: GameEvent;
  scenePrompt: ScenePrompt;
  learnedWordIds: string[];
  settings?: { musicVol: number; sfxVol: number; speechVol: number };
  onEventEnd: (result: EventEndResult) => void;
  onWordsCollected: (wordIds: string[]) => void;
}

// ─── Main ───
export function ScenePlayer({ gameData, event, scenePrompt, learnedWordIds, settings, onEventEnd, onWordsCollected }: ScenePlayerProps) {
  const [bgUrl, setBgUrl] = useState('');
  const [dark, setDark] = useState(() => new Date().getHours() < 6 || new Date().getHours() >= 18);
  const [eventName] = useState(event.name || '');
  const [eventDesc] = useState(event.description || '');
  const [day] = useState(event.day || 'Day 1');
  const [timeSlot] = useState(event.timeSlot || '');
  const [sceneIdx, setSceneIdx] = useState(1);
  const [sceneTotal, setSceneTotal] = useState(1);
  const [input, setInput] = useState('');
  const [dq, setDq] = useState<{queue: any[]; idx: number; line: any; loading: boolean}>({queue:[], idx:0, line:null, loading:false});
  const [charPortraits, setCharPortraits] = useState<Array<{cid:string; url:string; x:number; y:number; s:number; entering:boolean; exiting:boolean}>>([]);
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const [stageW, setStageW] = useState(0);
  const [stageH, setStageH] = useState(0);

  // Dictionary and history panels
  const [showDictPanel, setShowDictPanel] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  // chatLog — 由 useChatHistory hook 管理
  const dict = gameData.dictionary || [];

  // Settings
  const [showSettings, setShowSettings] = useState(false);
  const [volumes, setVolumes] = useState(() => {
    try {
      const s = localStorage.getItem('langtour-settings');
      return s ? JSON.parse(s) : { musicVol: 60, sfxVol: 80, speechVol: 80 };
    } catch { return { musicVol: 60, sfxVol: 80, speechVol: 80 }; }
  });
  const updateVolume = (key: string, value: number) => {
    const next = { ...volumes, [key]: value };
    setVolumes(next);
    try { localStorage.setItem('langtour-settings', JSON.stringify(next)); } catch {}
  };

  // Refs for game state
  const rtRef = useRef<ReturnType<typeof createDialogueRuntime> | null>(null);
  const flowRef = useRef<ReturnType<typeof createSceneFlowRuntime> | null>(null);
  const [flowSnapshot, setFlowSnapshot] = useState<any>(null);
  const flowSnapshotRef = useRef<any>(null); flowSnapshotRef.current = flowSnapshot;
  const roomElemIdxRef = useRef(0);
  const refreshFlow = (resetRoomElem = false) => {
    if (!flowRef.current) return;
    if (resetRoomElem) roomElemIdxRef.current = 0;
    setFlowSnapshot(flowRef.current.getState());
  };
  const elementsRef = useRef<any[]>([]);
  const elemIdxRef = useRef(0);
  const blocksRef = useRef<SceneBlock[]>([]);    // allBlocks — room 查找用
  const mainBlocksRef = useRef<SceneBlock[]>([]); // mainBlocks — 非 room 元素推进用（索引与 blockForElem 对齐）
  const blockForElementRef = useRef<number[]>([]);
  const turnCountRef = useRef(0);
  const stateIdxRef = useRef(0);
  const pendingEndRef = useRef(false);
  const nonDialogueRef = useRef(false);
  const prevCharsRef = useRef<Set<string>>(new Set());
  const roomElementInitKeyRef = useRef('');
  const eventRuntimeRef = useRef<{ variables: Record<string, any>; triggeredActionIds: string[] }>({ variables: {}, triggeredActionIds: [] });
  // Collected reward ids for this event.
  const collectedRewardsRef = useRef<string[]>([]);
  const jumpCountRef = useRef(0);  // Prevent infinite loops from legacy scene jumps.
  // BGM — 由 useBGM hook 管理
  // TTS — 由 useTTS hook 管理
  // STT voice input — hook 封装 Azure Speech SDK 全生命周期
  const { listening, toggleSTT } = useSTT({
    serverUrl: SERVER,
    onRecognized: (text: string) => handleSendWithText(text),
    onInterimText: (text: string) => setInput(text),
  });

  async function handleSendWithText(text: string) {
    if (!text.trim()) return;
    const rt = rtRef.current;
    if (!rt) return;
    setInput('');
    const el = flowSnapshotRef.current?.currentRoomId
      ? currentElement
      : elementsRef.current[elemIdxRef.current];
    if (!el || el.type !== 'dialogue') return;
    await rt.send(
      text.trim(), el, stateIdxRef.current, turnCountRef.current,
      () => { turnCountRef.current++; },
      () => { pendingEndRef.current = true; },
      () => { stateIdxRef.current++; },
    );
  }

  useEffect(() => { document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light'); }, [dark]);

  // ─── 对话历史重置令牌 — 每次进入新对话元素时 +1 ───
  const [chatResetToken, setChatResetToken] = useState(0);

  const getMergedActiveVariables = (snapshot: any = flowSnapshotRef.current) => (
    snapshot?.currentRoomId
      ? { ...eventRuntimeRef.current.variables, ...(snapshot.roomVariables || {}) }
      : eventRuntimeRef.current.variables
  );

  const getRoomBlock = (snapshot: any = flowSnapshotRef.current) => {
    if (!snapshot?.currentRoomId || !snapshot.currentBlockId) return null;
    return blocksRef.current.find((b: any) => b.id === snapshot.currentBlockId) || null;
  };

  const getVisibleRoomElements = (snapshot: any = flowSnapshotRef.current) => {
    const roomBlock = getRoomBlock(snapshot);
    if (!roomBlock) return [];
    return filterVisibleElements(roomBlock.elements || [], { variables: getMergedActiveVariables(snapshot) });
  };

  const getActiveElement = (snapshot: any = flowSnapshotRef.current) => {
    if (snapshot?.currentRoomId) {
      return getVisibleRoomElements(snapshot)[roomElemIdxRef.current] || null;
    }
    return elementsRef.current[elemIdxRef.current] || null;
  };

  const syncSceneVisuals = (el: any, block: any) => {
    if (!block) return;
    const bgAssetId = el?.backgroundAssetId || block.backgroundAssetId;
    const bg = resolveAssetUrl(gameData, bgAssetId);
    if (bg) setBgUrl(bg);

    const charIds = el?.characterAssetIds || block.characterAssetIds;
    const effectiveBlock = charIds !== block.characterAssetIds ? { ...block, characterAssetIds: charIds } : block;
    const newChars = buildCharPortraits(effectiveBlock, gameData.assets || []);
    const { portraits: merged, newCharIds: newIds } = computeCharDiff(newChars, prevCharsRef.current, charPortraits);
    prevCharsRef.current = newIds;
    setCharPortraits(merged);
  };

  /** 分发元素内容到 dialogue runtime — enterElement 与 Room useEffect 共用。返回 true 表示已处理。 */
  function dispatchElementContent(el: any): boolean {
    if (el.type === 'dialogue') {
      stateIdxRef.current = 0;
      turnCountRef.current = 0;
      setChatResetToken(t => t + 1);
      pendingEndRef.current = false;
      nonDialogueRef.current = false;
      rtRef.current?.reset();
      rtRef.current?.genFirstLine(
        el,
        () => { pendingEndRef.current = true; },
        () => { stateIdxRef.current++; },
      );
      return true;
    }

    if (el.type === 'narration' || el.type === 'monologue' || el.type === 'system') {
      pendingEndRef.current = false;
      nonDialogueRef.current = true;
      const parts = splitDialogueText(el.textEn || '', el.textZh || '');
      const items = parts.length
        ? parts.map((p: any) => ({ type: 'narration' as const, en: p.en, zh: p.zh }))
        : [{ type: 'narration' as const, en: el.textEn || '', zh: el.textZh || '' }];
      rtRef.current?.show(items);
      return true;
    }

    if (el.type === 'choice') {
      pendingEndRef.current = false;
      nonDialogueRef.current = true;
      rtRef.current?.show([{ type: 'narration' as const, en: '', zh: '' }]);
      return true;
    }

    return false;
  }

  const enterElement = (el: any) => {
    if (!el) return;
    if (dispatchElementContent(el)) return;

    if (el.type === 'reward') {
      if (el.rewardAssetId) collectedRewardsRef.current.push(el.rewardAssetId);
      pendingEndRef.current = false;
      nonDialogueRef.current = true;
      rtRef.current?.show([{ type: 'narration' as const, en: `获得 ${el.rewardName || 'Reward'}`, zh: `获得 ${el.rewardName || '奖励'}` }]);
      return;
    }

    pendingEndRef.current = false;
    nonDialogueRef.current = true;
    rtRef.current?.show([{ type: 'narration' as const, en: '[' + (el.type || '?') + ']', zh: '' }]);
  };

  const advanceRoomElement = () => {
    const visibleEls = getVisibleRoomElements();
    if (roomElemIdxRef.current + 1 < visibleEls.length) {
      roomElemIdxRef.current++;
      setFlowSnapshot((snap: any) => snap ? { ...snap } : snap);
      return true;
    }
    flowRef.current?.completeBlock();
    refreshFlow();
    return true;
  };

  const resolveAndAdvanceNonRoomExit = (
    curBlockIdx: number,
    resolvedIsBlockEnd: boolean,
    fallbackLinearIndex: number
  ) => {
    if (!resolvedIsBlockEnd) {
      advanceToElement(fallbackLinearIndex);
      return true;
    }

    finishBlock(curBlockIdx);
    return true;
  };

  /** 非 Room 模式下检测 block 是否结束，结束则触发 exit；未结束则线性前进。返回 true 表示已处理。 */
  function tryAdvancePastBlockEnd(): boolean {
    if (!pendingEndRef.current || flowSnapshot?.currentRoomId) return false;
    pendingEndRef.current = false;
    const curBlockIdx = blockForElementRef.current[elemIdxRef.current];
    const resolvedIsBlockEnd = isLastElementOfBlock(
      blockForElementRef.current,
      elementsRef.current.length,
      elemIdxRef.current,
      curBlockIdx
    );
    return resolveAndAdvanceNonRoomExit(curBlockIdx, resolvedIsBlockEnd, elemIdxRef.current + 1);
  }

  // ─── BGM — hook 自动扫描 block 链、播放、切换、卸载清理 ───
  useBGM(gameData, blocksRef.current, blockForElementRef.current, elemIdxRef.current, volumes.musicVol);

  useEffect(() => {
    const el = sceneRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const { w, h } = fitStageBox(el.clientWidth, el.clientHeight);
      setStageW(w);
      setStageH(h);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const entering = charPortraits.filter(c => c.entering);
    if (entering.length === 0) return;
    const frame = requestAnimationFrame(() => {
      setCharPortraits(prev => prev.map(c => c.entering ? { ...c, entering: false } : c));
    });
    return () => cancelAnimationFrame(frame);
  }, [charPortraits]);

  // ─── Init: build flat main-flow element list ───
  useEffect(() => {
    const { allBlocks, mainBlocks, elements, blockForElem, initVars } = acquireBlocksAndElements(scenePrompt);
    blocksRef.current = allBlocks;
    mainBlocksRef.current = mainBlocks;
    elementsRef.current = elements;
    blockForElementRef.current = blockForElem;
    elemIdxRef.current = 0;
    stateIdxRef.current = 0;
    turnCountRef.current = 0;
    pendingEndRef.current = false;
    nonDialogueRef.current = false;
    collectedRewardsRef.current = [];

    // Initialize first block visuals.
    const firstBlock = mainBlocks[0];
    if (firstBlock) {
      const bg = resolveAssetUrl(gameData, firstBlock.backgroundAssetId);
      if (bg) setBgUrl(bg);
      const chars = buildCharPortraits(firstBlock, gameData.assets || []);
      prevCharsRef.current = new Set(chars.map(c => c.cid));
      setCharPortraits(chars);
    }
    setSceneIdx(1);
    setSceneTotal(elements.length);

    // ── 回调：dialogue runtime 状态变更 ──
    const onDialogueChange = () => {
      const rt = rtRef.current;
      if (!rt) return;
      const s = rt.getState();
      setDq(s);
      if (nonDialogueRef.current && !s.loading && !s.line) {
        nonDialogueRef.current = false;
        if (flowSnapshotRef.current?.currentRoomId) {
          const currentBlockId = flowSnapshotRef.current.currentBlockId;
          const block = blocksRef.current.find((b: any) => b.id === currentBlockId);
          const roomActiveVars = {
            ...eventRuntimeRef.current.variables,
            ...(flowSnapshotRef.current.roomVariables || {}),
          };
          const visibleEls = filterVisibleElements(block?.elements || [], { variables: roomActiveVars });
          if (roomElemIdxRef.current + 1 < visibleEls.length) {
            roomElemIdxRef.current++;
            setFlowSnapshot((snap: any) => snap ? { ...snap } : snap);
          } else {
            flowRef.current?.completeBlock();
            refreshFlow();
          }
          return;
        }
        // Non-room：非对话内容播完 — 推进或结束 block
        const curBlockIdx = blockForElementRef.current[elemIdxRef.current];
        const resolvedIsBlockEnd = isLastElementOfBlock(
          blockForElementRef.current, elementsRef.current.length, elemIdxRef.current, curBlockIdx
        );
        resolveAndAdvanceNonRoomExit(curBlockIdx, resolvedIsBlockEnd, elemIdxRef.current + 1);
      }
    };

    // ── 回调：event state 变更 → 重过滤可见元素 ──
    const onEventStateChange = (newState: any) => {
      eventRuntimeRef.current = newState;
      const currentElemId = elementsRef.current[elemIdxRef.current]?.id || null;
      const currentBlockIdx = blockForElementRef.current[elemIdxRef.current] ?? -1;
      const roomVars = flowSnapshotRef.current?.roomVariables || {};
      const mergedState = flowSnapshotRef.current?.currentRoomId
        ? { variables: { ...newState.variables, ...roomVars } }
        : newState;
      const rebuilt = refilterElements(blocksRef.current, mergedState, currentElemId, currentBlockIdx);
      elementsRef.current = rebuilt.elems;
      blockForElementRef.current = rebuilt.blockForElem;
      elemIdxRef.current = rebuilt.newIdx;
    };

    // ── 回调：room 完成 → 回主流程 ──
    const onRoomCompleted = (result: any) => {
      roomElemIdxRef.current = 0;
      pendingEndRef.current = false;
      const roomNode = (scenePrompt.mainFlowNodes || []).find(
        (n: any) => n.kind === 'room' && n.roomId === result.roomId
      );
      if (roomNode?.id) advanceMainFlow(roomNode.id);
      else endEvent();
    };

    // ── 回调：dialogue action 生效 → 写入变量 patch + 刷新 ──
    const onActionApplied = (result: any) => {
      applyDialogueVariablePatch({
        roomVariablePatch: result?.roomVariablePatch,
        eventVariablePatch: result?.eventVariablePatch,
        flowRuntime: flowRef.current,
        onUpdateEventVariables: (patch: Record<string, any>) => {
          const ev = { ...eventRuntimeRef.current.variables, ...patch };
          eventRuntimeRef.current = { ...eventRuntimeRef.current, variables: ev };
        },
      });
      refreshFlow();
      if (result?.unlockSceneId) {
        const targetIdx = blocksRef.current.findIndex(b => b.scene_id === result.unlockSceneId);
        if (targetIdx >= 0) console.log('[ScenePlayer] unlock_scene:', result.unlockSceneId);
      }
    };

    // ── 组装：创建 dialogue runtime ──
    rtRef.current = createDialogueRuntime({
      transport: postToServer,
      sceneContext: scenePrompt.aiContext || scenePrompt.aiPrompt || '',
      characters: gameData.characters || [],
      onChange: onDialogueChange,
    });

    // ── 组装：初始化 event state ──
    const initEventState = { variables: initVars, triggeredActionIds: [] };
    eventRuntimeRef.current = initEventState;
    (rtRef.current as any).setEventState(scenePrompt.actionRules || [], initEventState);
    (rtRef.current as any).setOnEventStateChange(onEventStateChange);

    // ── 组装：创建 scene flow runtime ──
    flowRef.current = createSceneFlowRuntime({
      blocks: scenePrompt.sceneBlocks || [],
      rooms: scenePrompt.rooms || [],
      positions: scenePrompt.positions || [],
      variants: scenePrompt.variants || [],
      connections: (scenePrompt.connections || []) as any[],
      mainFlowNodes: (scenePrompt.mainFlowNodes || []) as any[],
      onRoomCompleted,
      onStateChanged: () => { refreshFlow(); },
    });
    setFlowSnapshot(flowRef.current.getState());

    // ── 组装：绑定 action 回调 ──
    (rtRef.current as any).setOnActionApplied(onActionApplied);

    // ── 入口：找主流程入口节点并进入 ──
    setChatResetToken(t => t + 1);
    jumpCountRef.current = 0;
    const entryNode = findEntryNode(scenePrompt.mainFlowNodes);
    if (entryNode) {
      if (entryNode.kind === 'room') {
        flowRef.current?.enterRoom(entryNode.roomId);
        refreshFlow(true);
      } else if ((entryNode as any).kind === 'block') {
        const bi = blocksRef.current.findIndex((b: any) => b.id === (entryNode as any).blockId);
        if (bi >= 0) {
          let gi = 0;
          for (let j = 0; j < bi; j++) gi += (blocksRef.current[j]?.elements?.length || 0);
          advanceToElement(gi);
        } else {
          advanceToElement(0);
        }
      }
    } else {
      advanceToElement(0);
    }
  }, [gameData, event, scenePrompt]);

  // ─── Main-flow progression: 用 resolveMainFlowNext 决策，SP 只执行副作用 ───
  function advanceMainFlow(fromNodeId: string) {
    const action = resolveMainFlowNext(fromNodeId, scenePrompt.mainFlowNodes, mainBlocksRef.current);
    if (action.kind === 'enter_room') {
      flowRef.current?.enterRoom(action.roomId);
      refreshFlow(true);
    } else if (action.kind === 'advance_to_block') {
      const gi = computeGlobalIndex(mainBlocksRef.current, action.blockId);
      if (gi != null) advanceToElement(gi);
      else endEvent();
    } else {
      endEvent();
    }
  }

  // ─── Block end: 用 resolveBlockExit 决策，SP 只执行副作用 ───
  function finishBlock(blockIdx: number) {
    const action = resolveBlockExit(blockIdx, mainBlocksRef.current, elemIdxRef.current, scenePrompt.mainFlowNodes);
    if (action.kind === 'advance_linear') {
      advanceToElement(action.targetIndex);
    } else if (action.kind === 'advance_main_flow') {
      advanceMainFlow(action.targetNodeId);
    } else if (action.kind === 'end_event') {
      endEvent();
    }
    // do_nothing → 不执行任何操作
  }

  // ─── Advance to element ───
  function advanceToElement(i: number) {
    const elems = elementsRef.current;

    // End the scene if we move beyond the visible element list.
    if (i >= elems.length) {
      endEvent();
      return;
    }

    const el = elems[i];
    if (!el) { endEvent(); return; }

    elemIdxRef.current = i;
    setSceneIdx(i + 1);
    setSceneTotal(elems.length);

    // Auto-collect dictionary words from this element.
    const dictEntries = gameData.dictionary || [];
    let newWords: string[] = [];
    if (el.textEn) newWords = newWords.concat(collectWordsFromText(el.textEn, dictEntries));
    if (el.textZh) newWords = newWords.concat(collectWordsFromText(el.textZh, dictEntries));
    // dedup against already-learned
    newWords = newWords.filter(id => !learnedWordIds.includes(id));
    if (newWords.length > 0) onWordsCollected(newWords);

    // Background and characters: element-level overrides win over block defaults.
    const bi = blockForElementRef.current[i];
    const block = bi >= 0 ? mainBlocksRef.current[bi] : null;
    if (block) {
      const bgAssetId = el.backgroundAssetId || block.backgroundAssetId;
      const bg = resolveAssetUrl(gameData, bgAssetId);
      if (bg) setBgUrl(bg);
      const charIds = el.characterAssetIds || block.characterAssetIds;
      const effectiveBlock = charIds !== block.characterAssetIds ? { ...block, characterAssetIds: charIds } : block;
      const newChars = buildCharPortraits(effectiveBlock, gameData.assets || []);
      const { portraits: merged, newCharIds: newIds } = computeCharDiff(newChars, prevCharsRef.current, charPortraits);
      prevCharsRef.current = newIds;
      setCharPortraits(merged);
    }

    // Dispatch by element type.
    if (el.type === 'dialogue') {
      stateIdxRef.current = 0;
      turnCountRef.current = 0;
      setChatResetToken(t => t + 1);
      pendingEndRef.current = false;
      nonDialogueRef.current = false;
      rtRef.current?.reset();
      rtRef.current?.genFirstLine(
        el,
        () => { pendingEndRef.current = true; },
        () => { stateIdxRef.current++; },
      );
    } else if (el.type === 'narration' || el.type === 'monologue' || el.type === 'system') {
      pendingEndRef.current = false;
      nonDialogueRef.current = true;
      const parts = splitDialogueText(el.textEn || '', el.textZh || '');
      const items = parts.length
        ? parts.map((p: any) => ({ type: 'narration' as const, en: p.en, zh: p.zh }))
        : [{ type: 'narration' as const, en: el.textEn || '', zh: el.textZh || '' }];
      rtRef.current?.show(items);
    } else if (el.type === 'reward') {
      // Collect rewards.
      if (el.rewardAssetId) collectedRewardsRef.current.push(el.rewardAssetId);
      // Show a reward toast line.
      pendingEndRef.current = false;
      nonDialogueRef.current = true;
      rtRef.current?.show([{ type: 'narration' as const, en: `🎁 ${el.rewardName || 'Reward'}`, zh: `🎁 ${el.rewardName || '奖励'}` }]);
    } else if (el.type === 'end_event') {
      // Trigger event completion.
      endEvent();
      return;
    } else if (el.type === 'choice') {
      // Render choices through the scene surface rather than the dialogue queue.
      pendingEndRef.current = false;
      nonDialogueRef.current = true;
      rtRef.current?.show([{ type: 'narration' as const, en: '', zh: '' }]);
    } else {
      // Fallback for unsupported element types.
      pendingEndRef.current = false;
      nonDialogueRef.current = true;
      rtRef.current?.show([{ type: 'narration' as const, en: '[' + (el.type || '?') + ']', zh: '' }]);
    }
  }

  // ─── End event: collect exit payload and return it ───
  function endEvent() {
    // 用 buildEventEndPayload 收集出口数据
    const { route, targetEventId, rewards } = buildEventEndPayload(
      elementsRef.current,
      collectedRewardsRef.current,
    );

    nonDialogueRef.current = false;
    // Build dialogue history for the event result.
    const rtHist = rtRef.current?.history?.() || [];
    const el = elementsRef.current[elemIdxRef.current] || elementsRef.current[0];
    const npcChar = el?.speakerId ? gameData.characters.find((c: Character) => c.id === el.speakerId) : null;
    const point = gameData.points?.find(p => p.id === event.pointId);
    const dialogueHistory = rtHist.length > 0 ? {
      npcName: npcChar?.name || 'NPC',
      npcEmoji: npcChar?.emoji || '',
      location: point?.name || event.name || '',
      lines: rtHist.filter((m: any) => m.type === 'npc' || m.type === 'player').map((m: any) => ({
        speaker: m.type === 'player' ? 'player' : 'npc',
        en: m.en || '',
        zh: m.zh || '',
      })),
    } : undefined;
    rtRef.current?.reset();
    onEventEnd({ route, targetEventId, rewards, dialogueHistory });
  }

  // ─── Handle player send ───
  async function handleSend() {
    const rt = rtRef.current;
    if (!rt || !input.trim()) return;
    const text = input.trim();
    setInput('');

    const el = flowSnapshotRef.current?.currentRoomId
      ? currentElement
      : elementsRef.current[elemIdxRef.current];
    if (!el || el.type !== 'dialogue') return;
    await rt.send(
      text, el, stateIdxRef.current, turnCountRef.current,
      () => { turnCountRef.current++; },
      () => { pendingEndRef.current = true; },
      () => { stateIdxRef.current++; },
    );
  }

  // ─── Choice select handler ───
  function handleChoiceSelect(option: {
    id: string;
    text: string;
    target?: { kind: 'block'; blockId: string } | { kind: 'room'; roomId: string };
  }) {
    if (!option.target) return;

    if (flowSnapshot?.currentRoomId) {
      if (option.target.kind !== 'block') return;
      const jumped = flowRef.current?.jumpToBlock(option.target.blockId);
      if (jumped) {
        roomElemIdxRef.current = 0;
        refreshFlow(true);
      }
      return;
    }

    if (option.target.kind === 'room') {
      const entered = flowRef.current?.enterRoom(option.target.roomId);
      if (entered) refreshFlow(true);
      return;
    }

    const targetIndex = computeGlobalIndex(mainBlocksRef.current, option.target.blockId);
    if (targetIndex != null) advanceToElement(targetIndex);
  }

  // ─── Advance sub-step ───
  function handleAdvance() {
    if (showDictPanel || showHistory || showSettings) return;
    if (dq.loading) return;
    const rt = rtRef.current;
    if (!rt) return;

    // Room mode: advance within the current block, or complete the block when it ends.
    if (flowSnapshot?.currentRoomId) {
      if (currentElement?.type === 'dialogue' && dq.idx >= dq.queue.length) {
        return;
      }
      if (dq.idx + 1 < dq.queue.length) {
        rt.advance();
        return;
      }
      if (nonDialogueRef.current) {
        rt.advance();
        return;
      }
      if (pendingEndRef.current) {
        pendingEndRef.current = false;
        flowRef.current?.completeBlock();
        refreshFlow();
        return;
      }
      const block = blocksRef.current.find(b => b.id === flowSnapshot.currentBlockId);
      const roomActiveVars = { ...eventRuntimeRef.current.variables, ...(flowSnapshot.roomVariables || {}) };
      const els = filterVisibleElements(block?.elements || [], { variables: roomActiveVars });
      if (roomElemIdxRef.current + 1 < els.length) {
        // Another visible room element exists; advance the room-local index.
        roomElemIdxRef.current++;
        setFlowSnapshot((s: any) => s ? { ...s } : s);
      } else {
        // The room block finished; complete it in the flow runtime.
        flowRef.current?.completeBlock();
        refreshFlow();
      }
      return;
    }

    if (dq.idx + 1 < dq.queue.length) {
      rt.advance();
      if (tryAdvancePastBlockEnd()) return;
      return;
    }

    if (tryAdvancePastBlockEnd()) return;
    if (nonDialogueRef.current) {
      rt.advance();
      return;
    }
    rt.advance();
    if (tryAdvancePastBlockEnd()) return;
  }

  // Pre-compute textbox state (lifted from IIFE)
  // Active variables: in rooms merge roomVariables over eventVariables; outside rooms use eventVariables only.
  const activeVariables = flowSnapshot?.currentRoomId
    ? { ...eventRuntimeRef.current.variables, ...flowSnapshot.roomVariables }
    : eventRuntimeRef.current.variables;
  const roomVariableSignature = JSON.stringify(flowSnapshot?.roomVariables || {});
  const eventVariableSignature = JSON.stringify(eventRuntimeRef.current.variables || {});

  // Current room element comes from flowSnapshot; non-room mode uses the flat global index.
  useEffect(() => {
    if (!flowSnapshot?.currentRoomId || !flowSnapshot.currentBlockId) return;
    const roomBlock = blocksRef.current.find((b: any) => b.id === flowSnapshot.currentBlockId);
    if (!roomBlock) return;

    const roomElement = filterVisibleElements(roomBlock.elements || [], { variables: activeVariables })[roomElemIdxRef.current] || null;
    const bgAssetId = roomElement?.backgroundAssetId || roomBlock.backgroundAssetId;
    const bg = resolveAssetUrl(gameData, bgAssetId);
    if (bg && bg !== bgUrl) setBgUrl(bg);

    const charIds = roomElement?.characterAssetIds || roomBlock.characterAssetIds;
    const effectiveBlock = charIds !== roomBlock.characterAssetIds
      ? { ...roomBlock, characterAssetIds: charIds }
      : roomBlock;
    const chars = buildCharPortraits(effectiveBlock, gameData.assets || []);
    const nextSig = JSON.stringify(chars.map(c => ({ cid: c.cid, url: c.url, x: c.x, y: c.y, s: c.s })));
    const prevSig = JSON.stringify(charPortraits.map(c => ({ cid: c.cid, url: c.url, x: c.x, y: c.y, s: c.s })));
    if (nextSig !== prevSig) {
      prevCharsRef.current = new Set(chars.map(c => c.cid));
      setCharPortraits(chars);
    }
  }, [
    flowSnapshot?.currentRoomId,
    flowSnapshot?.currentBlockId,
    roomVariableSignature,
    eventVariableSignature,
    gameData,
    bgUrl,
    charPortraits,
  ]);

  const currentElement = (() => {
    if (flowSnapshot?.currentBlockId) {
      const roomBlock = blocksRef.current.find(b => b.id === flowSnapshot.currentBlockId);
      if (roomBlock) {
        const filtered = filterVisibleElements(roomBlock.elements || [], { variables: activeVariables });
        return filtered[roomElemIdxRef.current] || null;
      }
    }
    return elementsRef.current[elemIdxRef.current] || null;
  })();
  const isPlayerTurn = currentElement?.type === 'dialogue' && !dq.loading && dq.idx >= dq.queue.length;
  const npcChar = currentElement?.speakerId ? gameData.characters.find((c: Character) => c.id === currentElement.speakerId) ?? null : null;

  // ─── TTS — hook 自动检测 NPC 台词、合成语音、播放 ───
  useTTS(dq, currentElement?.speakerId || null, gameData.characters || [], volumes.speechVol);
  const chatLog = useChatHistory(dq, currentElement?.speakerId || null, gameData.characters || [], chatResetToken);

  useEffect(() => {
    if (!flowSnapshot?.currentRoomId || !flowSnapshot.currentBlockId || !currentElement) return;
    const initKey = `${flowSnapshot.currentBlockId}:${roomElemIdxRef.current}:${currentElement.id || ''}`;
    if (roomElementInitKeyRef.current === initKey) return;
    roomElementInitKeyRef.current = initKey;
    dispatchElementContent(currentElement);
  }, [flowSnapshot?.currentRoomId, flowSnapshot?.currentBlockId, currentElement]);

  return (
    <div className="app">
      <SceneHud dark={dark} onToggleTheme={() => setDark(!dark)} />

      <div className="main">
        <SceneSidebar eventName={eventName} eventDesc={eventDesc} day={day} timeSlot={timeSlot} sceneIdx={sceneIdx} sceneTotal={sceneTotal} />

        <div className="stage">
          <div className="scene" ref={sceneRef} onClick={handleAdvance}>
            {bgUrl ? (
              <img className="scene-img" src={bgUrl} alt="" />
            ) : (
              <div style={{ width: '100%', height: '100%', background: 'linear-gradient(180deg,#FBF1E9,#F5E6DC)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <p style={{ color: 'var(--text-faint)', fontSize: 16 }}>Loading...</p>
              </div>
            )}

            {stageW > 0 && stageH > 0 && (
              <div style={{ position: 'absolute', width: stageW, height: stageH, left: '50%', top: '50%', transform: 'translate(-50%, -50%)', overflow: 'hidden', pointerEvents: 'none' }}>
                {charPortraits.filter(c => c.url).map(c => (
                  <img
                    key={c.cid}
                    src={c.url}
                    alt=""
                    className={`scene-char${c.entering ? ' char-entering' : ''}${c.exiting ? ' char-exiting' : ''}`}
                    style={{
                      position: 'absolute', left: `${c.x}%`, top: `${c.y}%`,
                      transform: 'translate(-50%, -50%)', height: `${spriteHeightPx(stageW, c.s)}px`, width: 'auto',
                      filter: 'drop-shadow(0 4px 12px rgba(0,0,0,0.5))', zIndex: 5,
                    }}
                    onTransitionEnd={() => {
                      if (c.exiting) setCharPortraits(prev => prev.filter(p => p.cid !== c.cid));
                    }}
                  />
                ))}
                {/* Choice dots: choice options */}
                {currentElement?.type === 'choice' && (currentElement.choiceOptions || []).map((opt: any, ci: number) => {
                  const dp = (currentElement.choiceDotPositions || {})[opt.id] || { x: 30 + ci * 18, y: 80 };
                  return (
                    <div
                      key={opt.id}
                      title={opt.text}
                      onClick={(e: React.MouseEvent) => { e.stopPropagation(); handleChoiceSelect(opt); }}
                      style={{
                        position: 'absolute', left: `${dp.x}%`, top: `${dp.y}%`,
                        width: 16, height: 16, borderRadius: '50%',
                        background: 'var(--pink)',
                        boxShadow: '0 0 12px rgba(236,72,153,0.5)',
                        transform: 'translate(-50%, -50%)',
                        cursor: 'pointer', zIndex: 20,
                        pointerEvents: 'auto',
                      }}
                    />
                  );
                })}
              </div>
            )}
            {/* Room navigation arrows */}
            {flowSnapshot && flowSnapshot.phase === 'idle' && flowSnapshot.currentRoomId && (() => {
              const conns = (scenePrompt.connections || []).filter(c => c.roomId === flowSnapshot.currentRoomId);
              const pos = (scenePrompt.positions || []);
              const dirs = ['left','right','up','down'] as const;
              return dirs.map(d => {
                const canGo = canNavigateRoom(flowSnapshot.phase, flowSnapshot.currentPositionId, d, conns, { variables: flowSnapshot.roomVariables });
                if (!canGo) return null;
                const styleBase: React.CSSProperties = {
                  position: 'absolute', top: '50%', transform: 'translateY(-50%)', zIndex: 25,
                  width: 36, height: 56, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: 'rgba(0,0,0,.3)', cursor: 'pointer', fontSize: 18, color: '#fff', pointerEvents: 'auto',
                };
                if (d === 'left') styleBase.left = 4, styleBase.borderRadius = '0 6px 6px 0';
                if (d === 'right') styleBase.right = 4, styleBase.borderRadius = '6px 0 0 6px';
                if (d === 'up') styleBase.left = '50%', styleBase.top = 4, styleBase.transform = 'translateX(-50%)', styleBase.width = 56, styleBase.height = 36, styleBase.borderRadius = '0 0 6px 6px';
                if (d === 'down') styleBase.left = '50%', styleBase.bottom = 4, styleBase.top = 'auto', styleBase.transform = 'translateX(-50%)', styleBase.width = 56, styleBase.height = 36, styleBase.borderRadius = '6px 6px 0 0';
                const labels = { left: '◀', right: '▶', up: '▲', down: '▼' };
                return <div key={d} style={styleBase}
                  onClick={(e: React.MouseEvent) => { e.stopPropagation(); flowRef.current?.navigateRoom(d); if(flowRef.current) setFlowSnapshot(flowRef.current.getState()); }}
                  title={d}>{labels[d]}</div>;
              });
            })()}
          </div>

          <DialogueTextbox
            element={currentElement}
            dq={dq}
            isPlayerTurn={isPlayerTurn}
            input={input}
            listening={listening}
            dict={dict}
            learnedWordIds={learnedWordIds}
            npcChar={npcChar}
            onInputChange={setInput}
            onSend={handleSend}
            onToggleSTT={toggleSTT}
            onAdvance={handleAdvance}
            onWordsCollected={onWordsCollected}
          />
        </div>

        <SceneRightRail
          dark={dark}
          onToggleTheme={() => setDark(!dark)}
          onOpenDict={() => setShowDictPanel(true)}
          onOpenHistory={() => setShowHistory(true)}
          onOpenSettings={() => setShowSettings(true)}
        />
      </div>

      <div className="hud-bottom">
        <div className="hud-bottom-item">{day} {timeSlot}</div>
        <div className="hud-bottom-item">Scene <b>{sceneIdx}</b> / {sceneTotal}</div>
      </div>

      {showDictPanel && createPortal(
        <DictionaryOverlay
          dict={dict}
          learnedWordIds={learnedWordIds}
          settings={settings}
          onClose={() => setShowDictPanel(false)}
        />,
        document.body
      )}

      {showHistory && createPortal(
        <div className="ov" onClick={(e: React.MouseEvent) => { if (e.target === e.currentTarget) setShowHistory(false); }}>
          <div className="ov-box">
            <div className="ov-head">
              <div className="ov-head-d">{'\u{1F4AC}'}</div>
              <h2>Backlog · 对话历史</h2>
              <p>随时翻阅对话记录</p>
              <button className="ov-x" onClick={() => setShowHistory(false)}>{'\u{2715}'}</button>
            </div>
            <div className="ov-body">
              <div style={{ display: 'flex', flexDirection: 'column' }}
                ref={(el) => { if (el) el.scrollTop = el.scrollHeight; }}>
                {chatLog.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-light)' }}>
                    <span style={{ fontSize: 13, color: 'var(--text-faint)', fontFamily: 'var(--f-quote)', fontStyle: 'italic' }}>
                      还没有对话记录
                    </span>
                  </div>
                ) : (
                  chatLog.map((line, i) => {
                    const isMe = line.label.startsWith('\u{1F4AC}');
                    return (
                      <div key={i} style={{
                        display: 'flex', gap: 12, alignItems: 'flex-start',
                        padding: '10px 0',
                        borderBottom: '1px solid var(--line)',
                        opacity: isMe ? 0.55 : 1,
                      }}>
                        <span style={{
                          flexShrink: 0, minWidth: 72,
                          fontSize: 11, fontWeight: 700,
                          color: isMe ? 'var(--text-faint)' :
                            line.label === 'Narration' ? '#C8960C' :
                            line.label === 'System' ? '#6B8EC4' :
                            'var(--pink)',
                          fontFamily: 'var(--f-mono)', letterSpacing: '0.05em',
                          textAlign: 'right', paddingTop: 3,
                        }}>
                          {line.label}
                        </span>
                        <span style={{
                          fontSize: 14, lineHeight: 1.75,
                          color: 'var(--text)',
                          fontFamily: line.label === 'Narration' ? 'var(--f-quote)' : 'inherit',
                          fontStyle: isMe ? 'normal' : 'italic',
                        }}>
                          {line.en}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
      {showSettings && createPortal(
        <SettingsOverlay
          volumes={volumes}
          dark={dark}
          onUpdateVolume={updateVolume}
          onToggleTheme={() => setDark(!dark)}
          onClose={() => setShowSettings(false)}
        />,
        document.body
      )}
    </div>
  );

}
