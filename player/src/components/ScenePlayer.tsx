import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { createDialogueRuntime, splitDialogueText, stripStars } from '@core/dialogueRuntime.js';
import { fitStageBox, spriteHeightPx } from '@core/stageLayout.js';
import { buildVisibleElementMap, refilterElements, canNavigateRoom, filterVisibleElements } from '../../../shared/roomRuntime.js';
import { createSceneFlowRuntime, applyDialogueVariablePatch } from '../../../shared/sceneFlowRuntime.js';
import { resolveAssetUrl } from '../data/game-loader';
import { collectWordsFromText } from '../state/game-state';
import { DictionaryOverlay } from '../ui/DictionaryOverlay';
import { SettingsOverlay } from '../ui/SettingsOverlay';
import { SceneHud } from './SceneHud';
import { SceneSidebar } from './SceneSidebar';
import { SceneRightRail } from './SceneRightRail';
import { DialogueTextbox } from './DialogueTextbox';
import type { GameData, SceneBlock, SceneElement, Character, EventEndResult, DictionaryEntry } from '../data/types';
import type { GameEvent, ScenePrompt } from '../data/types';

// 鈹€鈹€鈹€ Build character portrait list from a SceneBlock 鈹€鈹€鈹€
function buildCharPortraits(block: SceneBlock, assets: any[]): Array<{cid:string; url:string; x:number; y:number; s:number; entering:boolean; exiting:boolean}> {
  const ids = block.characterAssetIds || [];
  const pos = block.charPositions || {};
  return ids.map(cid => {
    const asset = assets.find(a => a.id === cid);
    const p = pos[cid] || { x: 50, y: 65, s: 1 };
    return { cid, url: asset?.url || '', x: p.x, y: p.y, s: p.s, entering: false, exiting: false };
  }).filter(c => c.url);
}

// 鈹€鈹€鈹€ Transport: call AI server 鈹€鈹€鈹€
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
    // 杩斿洖鍗犱綅鍥炲锛屼笉鍗℃娓告垙
    return { en: '(Connection lost, please try again)', zh: 'Connection lost, please try again.', action_zh: '', dialogue_end: false, phrase_done: false };
  }
}

// 鈹€鈹€鈹€ Props 鈹€鈹€鈹€
interface ScenePlayerProps {
  gameData: GameData;
  event: GameEvent;
  scenePrompt: ScenePrompt;
  learnedWordIds: string[];
  settings?: { musicVol: number; sfxVol: number; speechVol: number };
  onEventEnd: (result: EventEndResult) => void;
  onWordsCollected: (wordIds: string[]) => void;
}

// 鈹€鈹€鈹€ Main 鈹€鈹€鈹€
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

  // 鈹€鈹€ Dictionary & History panels 鈹€鈹€
  const [showDictPanel, setShowDictPanel] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [chatLog, setChatLog] = useState<{label: string; en: string; zh: string; timestamp: number}[]>([]);
  const dict = gameData.dictionary || [];

  // 鈹€鈹€ Settings 鈹€鈹€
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
  const blocksRef = useRef<SceneBlock[]>([]);
  const blockForElementRef = useRef<number[]>([]);
  const turnCountRef = useRef(0);
  const stateIdxRef = useRef(0);
  const pendingEndRef = useRef(false);
  const nonDialogueRef = useRef(false);
  const prevCharsRef = useRef<Set<string>>(new Set());
  const roomElementInitKeyRef = useRef('');
  const eventRuntimeRef = useRef<{ variables: Record<string, any>; triggeredActionIds: string[] }>({ variables: {}, triggeredActionIds: [] });
  // 鏀堕泦鍦烘櫙鍐呭鍔?
  const collectedRewardsRef = useRef<string[]>([]);
  const jumpCountRef = useRef(0);  // 闃叉瑕佺礌璺宠浆鏃犻檺寰幆
  // BGM
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const bgmSrcRef = useRef('');
  // TTS speech audio
  const speechRef = useRef<HTMLAudioElement | null>(null);
  const lastSpokenRef = useRef('');
  // STT voice input
  const [listening, setListening] = useState(false);
  const sttRef = useRef<any>(null);

  async function toggleSTT() {
    if (listening) {
      sttRef.current?.stopContinuousRecognitionAsync?.();
      setListening(false);
      return;
    }
    try {
      const tokenRes = await fetch(`${SERVER}/api/stt/token`);
      if (!tokenRes.ok) throw new Error(`token ${tokenRes.status}`);
      const { token, region } = await tokenRes.json();
      const SpeechSDK = (window as any).SpeechSDK;
      if (!SpeechSDK) { alert('Speech SDK not loaded'); return; }
      const cfg = SpeechSDK.SpeechConfig.fromAuthorizationToken(token, region);
      cfg.speechRecognitionLanguage = 'en-US';
      const recognizer = new SpeechSDK.SpeechRecognizer(cfg, SpeechSDK.AudioConfig.fromDefaultMicrophoneInput());
      sttRef.current = recognizer;

      recognizer.recognizing = (_s: any, e: any) => {
        if (e.result.text) setInput(e.result.text);
      };
      recognizer.recognized = (_s: any, e: any) => {
        if (e.result.text) { setInput(e.result.text); handleSendWithText(e.result.text); }
        setListening(false);
        recognizer.close();
        sttRef.current = null;
      };
      recognizer.canceled = () => { setListening(false); sttRef.current = null; };
      recognizer.sessionStopped = () => { setListening(false); sttRef.current = null; };

      await recognizer.startContinuousRecognitionAsync();
      setListening(true);
    } catch (err: any) {
      console.warn('STT failed:', err.message);
      alert('Microphone permission denied or speech recognition failed to start.');
      setListening(false);
    }
  }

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

  // 瀹炴椂璁板綍瀵硅瘽琛屽埌 backlog 鈥?鎸夎璇濅汉鍚堝苟杩炵画琛?
  const recordedRef = useRef(0);
  const getLabel = (lineType: string) => {
    const el = elementsRef.current[elemIdxRef.current];
    if (lineType === 'player') return '\u{1F4AC} Player';
    if (lineType === 'npc') {
      if (el?.speakerId) {
        const ch = gameData.characters.find((c: Character) => c.id === el.speakerId);
        if (ch) return `${ch.emoji || ''} ${ch.name}`.trim();
      }
      return 'NPC';
    }
    if (lineType === 'narration') return 'Narration';
    if (lineType === 'monologue') return 'Monologue';
    if (lineType === 'system') return 'System';
    return lineType;
  };
  useEffect(() => {
    const q = dq.queue || [];
    if (q.length <= recordedRef.current) return;
    const newLines: {label: string; en: string; zh: string; timestamp: number}[] = [];
    for (let i = recordedRef.current; i < q.length; i++) {
      const item = q[i];
      if (!item || !item.en || !item.en.trim() || item.type === 'npc_action') continue;
      if (item.en === '...') continue;
      const label = getLabel(item.type);
      const en = item.en || '';
      const zh = item.zh || '';
      // 鍜屼笂涓€涓悓璇磋瘽浜?鈫?鍚堝苟
      const last = newLines[newLines.length - 1];
      if (last && last.label === label) {
        last.en += ' ' + en;
        last.zh += zh ? ' ' + zh : '';
      } else {
        newLines.push({ label, en, zh, timestamp: Date.now() });
      }
    }
    recordedRef.current = q.length;
    if (newLines.length > 0) setChatLog(prev => [...prev, ...newLines]);
  }, [dq.queue.length, dq.idx]);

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
    const newIds = new Set(newChars.map(c => c.cid));
    const prevIds = prevCharsRef.current;
    const merged = newChars.map(c => ({ ...c, entering: !prevIds.has(c.cid), exiting: false }));
    const exiting = [...prevIds].filter(id => !newIds.has(id));
    if (exiting.length > 0) {
      const oldChars = charPortraits.filter(c => exiting.includes(c.cid)).map(c => ({ ...c, exiting: true }));
      for (const ec of oldChars) {
        if (!merged.find(m => m.cid === ec.cid)) merged.push(ec);
      }
    }
    prevCharsRef.current = newIds;
    setCharPortraits(merged);
  };

  const enterElement = (el: any) => {
    if (!el) return;
    if (el.type === 'dialogue') {
      stateIdxRef.current = 0;
      turnCountRef.current = 0;
      recordedRef.current = 0;
      pendingEndRef.current = false;
      nonDialogueRef.current = false;
      rtRef.current?.reset();
      rtRef.current?.genFirstLine(
        el,
        () => { pendingEndRef.current = true; },
        () => { stateIdxRef.current++; },
      );
      return;
    }

    if (el.type === 'narration' || el.type === 'monologue' || el.type === 'system') {
      pendingEndRef.current = false;
      nonDialogueRef.current = true;
      const parts = splitDialogueText(el.textEn || '', el.textZh || '');
      const items = parts.length
        ? parts.map((p: any) => ({ type: 'narration' as const, en: p.en, zh: p.zh }))
        : [{ type: 'narration' as const, en: el.textEn || '', zh: el.textZh || '' }];
      rtRef.current?.show(items);
      return;
    }

    if (el.type === 'reward') {
      if (el.rewardAssetId) collectedRewardsRef.current.push(el.rewardAssetId);
      pendingEndRef.current = false;
      nonDialogueRef.current = true;
      rtRef.current?.show([{ type: 'narration' as const, en: `获得 ${el.rewardName || 'Reward'}`, zh: `获得 ${el.rewardName || '奖励'}` }]);
      return;
    }

    if (el.type === 'end_event') {
      endEvent();
      return;
    }

    if (el.type === 'choice') {
      pendingEndRef.current = false;
      nonDialogueRef.current = true;
      rtRef.current?.show([{ type: 'narration' as const, en: '', zh: '' }]);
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

  // 鈹€鈹€鈹€ BGM 娴佽浆锛氫粠 block 0 璧板埌褰撳墠锛岃В鏋愬疄闄呭簲鎾瓕鏇?鈹€鈹€鈹€
  const musicAssets = (gameData.assets || []).filter((a: any) => a.type === 'music' && a.url);
  const resolveBgmUrl = (): string => {
    const blocks = blocksRef.current;
    let current = '';
    const bi = blockForElementRef.current[elemIdxRef.current] ?? -1;
    console.log('[ScenePlayer] resolveBgm: elemIdx=', elemIdxRef.current, 'blockIdx=', bi, 'totalBlocks=', blocks.length, 'musicAssets=', musicAssets.length);
    for (let i = 0; i <= bi && i < blocks.length; i++) {
      const bm = blocks[i]?.musicAssetId;
      console.log('[ScenePlayer]   block', i, 'musicAssetId:', bm);
      if (bm === '__none__') { current = ''; }
      else if (bm === '__default__' || bm === '' || !bm) { /* keep */ }
      else { current = musicAssets.find((a: any) => a.id === bm)?.url || ''; }
    }
    console.log('[ScenePlayer]   resolved:', current ? current.slice(-40) : '(silence)');
    return current;
  };
  const bgmUrl = resolveBgmUrl();

  useEffect(() => {
    if (!bgmUrl) {
      if (bgmRef.current) { bgmRef.current.pause(); bgmRef.current = null; bgmSrcRef.current = ''; }
      return;
    }
    if (bgmUrl !== bgmSrcRef.current) {
      if (!bgmRef.current) bgmRef.current = new Audio();
      bgmRef.current.src = bgmUrl;
      bgmRef.current.loop = true;
      bgmRef.current.play().catch(() => {});
      bgmSrcRef.current = bgmUrl;
    }
    if (bgmRef.current) bgmRef.current.volume = volumes.musicVol / 100;
  }, [bgmUrl, volumes.musicVol]);

  // 鍗歌浇鏃跺仠 BGM
  useEffect(() => () => { if (bgmRef.current) { bgmRef.current.pause(); bgmRef.current = null; } }, []);

  // 瀹炴椂鍝嶅簲闊抽噺婊戝潡
  useEffect(() => {
    if (speechRef.current) speechRef.current.volume = volumes.speechVol / 100;
  }, [volumes.speechVol]);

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

  // 鈹€鈹€鈹€ TTS: NPC 璇磋瘽鏃惰嚜鍔ㄦ湕璇?鈹€鈹€鈹€
  useEffect(() => {
    const line = dq.line;
    if (!line || line.type !== 'npc' || !line.en || dq.loading) return;
    const ttsText = line.tts_text || line.en;
    const text = stripStars(ttsText).trim();
    if (!text || text === lastSpokenRef.current) return;
    lastSpokenRef.current = text;

    // stop previous
    if (speechRef.current) { speechRef.current.pause(); speechRef.current = null; }

    const el = elementsRef.current[elemIdxRef.current];
    const npc = el?.speakerId ? (gameData.characters || []).find((c: any) => c.id === el.speakerId) : null;
    const voice = npc?.voice || (npc?.gender === 'male' ? 'en-US-Jimmie:DragonHDFlashLatestNeural' : 'en-US-Tiana:DragonHDFlashLatestNeural');
    const mood = line.mood || 'friendly';
    console.log(`[TTS:${mood}]`, stripStars(line.en || '').slice(0, 60));

    fetch(`${SERVER}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voice, mood }),
    }).then(r => {
      if (!r.ok) throw new Error(`TTS ${r.status}`);
      return r.blob();
    }).then(blob => {
      const url = URL.createObjectURL(blob);
      const a = new Audio(url);
      a.volume = volumes.speechVol / 100;
      a.onended = () => URL.revokeObjectURL(url);
      speechRef.current = a;
      a.play().catch(() => {});
    }).catch(err => {
      console.warn('[ScenePlayer] TTS failed:', err.message);
    });
  }, [dq, gameData]);

  // 鈹€鈹€鈹€ Init: build flat element list 鈹€鈹€鈹€
  useEffect(() => {
    // 涓绘祦绋?Block锛堟帓闄?Room 鍐呴儴 Block锛?
    const allBlocks = scenePrompt.sceneBlocks || [];
    const mainBlocks = allBlocks.filter((b: any) => !b.positionVariantId).sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0));
    blocksRef.current = allBlocks;

    // 鈹€鈹€ 鏋勫缓鍙鍏冪礌鏄犲皠 + 鍏ㄥ眬绱㈠紩锛堝彧鍚富娴佺▼ Block锛?鈹€鈹€
    const initVars: Record<string, boolean | string | number> = {};
    (scenePrompt.eventVariables || []).forEach((v: any) => { initVars[v.key] = v.initialValue; });
    const initState = { variables: initVars };
    const built = buildVisibleElementMap(mainBlocks, initState);

    elementsRef.current = built.elems;
    blockForElementRef.current = built.blockForElem;
    elemIdxRef.current = 0;
    stateIdxRef.current = 0;
    turnCountRef.current = 0;
    pendingEndRef.current = false;
    nonDialogueRef.current = false;
    collectedRewardsRef.current = [];

    // 鍒濆鑳屾櫙
    const firstBlock = mainBlocks[0];
    if (firstBlock) {
      const bg = resolveAssetUrl(gameData, firstBlock.backgroundAssetId);
      console.log('[ScenePlayer] bg assetId:', firstBlock.backgroundAssetId, 'url:', (bg||'').slice(0,80));
      if (bg) setBgUrl(bg);
      const chars = buildCharPortraits(firstBlock, gameData.assets || []);
      prevCharsRef.current = new Set(chars.map(c => c.cid));
      setCharPortraits(chars);
    }
    setSceneIdx(1);
    setSceneTotal(built.elems.length);

    // 鍒涘缓 runtime
    const chars = gameData.characters || [];
    rtRef.current = createDialogueRuntime({
      transport: postToServer,
      sceneContext: scenePrompt.aiContext || scenePrompt.aiPrompt || '',
      characters: chars,
      onChange: () => {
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
          // 鏃佺櫧/鐙櫧/濂栧姳缁撴潫 鈫?妫€鏌ユ槸涓嶆槸 block 鏈€鍚庝竴鏉″厓绱?
          const curBlockIdx = blockForElementRef.current[elemIdxRef.current];
          const isLast = elemIdxRef.current >= elementsRef.current.length - 1
            || blockForElementRef.current[elemIdxRef.current + 1] !== curBlockIdx;
          if (isLast) {
            finishBlock(curBlockIdx);
          } else {
            advanceToElement(elemIdxRef.current + 1);
          }
        }
      },
    });

    // 鈹€鈹€ 鍒濆鍖栦簨浠惰繍琛屾椂鐘舵€?鈹€鈹€
    const initEventState = { variables: initVars, triggeredActionIds: [] };
    eventRuntimeRef.current = initEventState;
    (rtRef.current as any).setEventState(scenePrompt.actionRules || [], initEventState);
    (rtRef.current as any).setOnEventStateChange((newState: any) => {
      eventRuntimeRef.current = newState;
      // 鈹€鈹€ 鍔ㄦ€侀噸杩囨护 showWhen锛堟寜鍏冪礌 id 閲嶅畾浣嶏級鈹€鈹€
      const currentElemId = elementsRef.current[elemIdxRef.current]?.id || null;
      const currentBlockIdx = blockForElementRef.current[elemIdxRef.current] ?? -1;
      // Room 鍐呭悎骞?roomVariables锛屽惁鍒欏彧鐢?eventVariables
      const roomVars = flowSnapshotRef.current?.roomVariables || {};
      const mergedState = flowSnapshotRef.current?.currentRoomId
        ? { variables: { ...newState.variables, ...roomVars } }
        : newState;
      const rebuilt = refilterElements(blocksRef.current, mergedState, currentElemId, currentBlockIdx);
      elementsRef.current = rebuilt.elems;
      blockForElementRef.current = rebuilt.blockForElem;
      elemIdxRef.current = rebuilt.newIdx;
    });
    // 鈹€鈹€ 鍒涘缓 SceneFlowRuntime 鈹€鈹€
    flowRef.current = createSceneFlowRuntime({
      blocks: scenePrompt.sceneBlocks || [],
      rooms: scenePrompt.rooms || [],
      positions: scenePrompt.positions || [],
      variants: scenePrompt.variants || [],
      connections: (scenePrompt.connections || []) as any[],
      mainFlowNodes: scenePrompt.mainFlowNodes || [],
      onRoomCompleted: (result: any) => {
        console.log('[ScenePlayer] room_completed:', result);
        roomElemIdxRef.current = 0;
        pendingEndRef.current = false;
        const roomNode = (scenePrompt.mainFlowNodes || []).find(
          (n: any) => n.kind === 'room' && n.roomId === result.roomId
        );
        if (roomNode?.id) advanceMainFlow(roomNode.id);
        else endEvent();
      },
      onStateChanged: () => { refreshFlow(); },
    });
    setFlowSnapshot(flowRef.current.getState()); // 鍒濆鍖栧揩鐓?

    (rtRef.current as any).setOnActionApplied((result: any) => {
      // 鍐欏叆鍙橀噺 patch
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
    });

    setChatLog([]);
    recordedRef.current = 0;
    jumpCountRef.current = 0;
    // 鎵惧埌涓绘祦绋嬪叆鍙ｈ妭鐐?
    const mfn = scenePrompt.mainFlowNodes || [];
    const refTargets = new Set(mfn.map((n:any)=>n.nextNodeId).filter(Boolean));
    const entryNode = mfn.find((n:any)=>!refTargets.has(n.id)) || mfn[0];
    if (entryNode) {
      if (entryNode.kind === 'room') {
        flowRef.current?.enterRoom(entryNode.roomId);
        refreshFlow(true);
      } else {
        // BlockNode 鈫?鎵惧埌 Block 鍦ㄨ繃婊ゅ悗鍒楄〃鐨勫叏灞€绱㈠紩
        const bi = blocksRef.current.findIndex((b:any)=>b.id===entryNode.blockId);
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

  // 鈹€鈹€鈹€ 涓绘祦绋嬫帹杩涳細Block 鎾畬鍚庤繘鍏ュ悗缁ц妭鐐?鈹€鈹€鈹€
  function advanceMainFlow(fromNodeId: string) {
    const mfn = scenePrompt.mainFlowNodes || [];
    const node = mfn.find((n: any) => n.id === fromNodeId);
    if (!node?.nextNodeId) { endEvent(); return; }
    const next = mfn.find((n: any) => n.id === node.nextNodeId);
    if (!next) { endEvent(); return; }
    if (next.kind === 'room') {
      flowRef.current?.enterRoom(next.roomId);
      refreshFlow(true);
    } else {
      const bi = blocksRef.current.findIndex((b: any) => b.id === next.blockId);
      if (bi >= 0) {
        let gi = 0;
        for (let j = 0; j < bi; j++) gi += (blocksRef.current[j]?.elements?.length || 0);
        advanceToElement(gi);
      } else {
        endEvent();
      }
    }
  }

  // 鈹€鈹€鈹€ Block 缁撴潫缁熶竴鍑哄彛锛欳A 鈫?涓嬩竴涓?L1 block 鈫?endEvent 鈹€鈹€鈹€
  function finishBlock(blockIdx: number) {
    if (blockIdx < 0) { advanceToElement(elemIdxRef.current + 1); return; }
    const block = blocksRef.current[blockIdx];
    if (!block) { advanceToElement(elemIdxRef.current + 1); return; }

    // 1. 鏈?CA 鈫?鎸?CA 璧?
    const ca = block.completionAction as any;
    if (ca) {
      if (ca.type === 'hold') return; // 鍋滀綇
      if (ca.targetBlockId && (ca.type === 'next_block' || ca.type === 'choice_branch' || ca.type === 'random_branch')) {
        const targetIdx = blocksRef.current.findIndex((b: any) => b.id === ca.targetBlockId);
        if (targetIdx >= 0) {
          let gi = 0;
          for (let bi = 0; bi < targetIdx; bi++) gi += (blocksRef.current[bi]?.elements?.length || 0);
          advanceToElement(gi);
          return;
        }
      }
      // return_position / leave_room 鈫?L4 鐨勪簨锛岃繖閲屼笉绠?
      return;
    }

    // 2. 娌?CA 鈫?L1 block 鎵?order 涓嬩竴涓?
    if (!block.positionVariantId) {
      const l1Blocks = blocksRef.current
        .filter((b: any) => !b.positionVariantId)
        .sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0));
      const myIdx = l1Blocks.findIndex((b: any) => b.id === block.id);
      const nextBlock = l1Blocks[myIdx + 1];
      if (nextBlock) {
        const targetIdx = blocksRef.current.findIndex((b: any) => b.id === nextBlock.id);
        if (targetIdx >= 0) {
          let gi = 0;
          for (let bi = 0; bi < targetIdx; bi++) gi += (blocksRef.current[bi]?.elements?.length || 0);
          advanceToElement(gi);
          return;
        }
      }
      // 娌℃湁涓嬩竴涓?L1 block 鈫?鍦烘櫙缁撴潫
      const currentNode = (scenePrompt.mainFlowNodes || []).find(
        (n: any) => n.kind === 'block' && n.blockId === block.id
      );
      if (currentNode?.id) {
        advanceMainFlow(currentNode.id);
        return;
      }
      endEvent();
      return;
    }

    // 3. L4 block 娌?CA 鈫?鍋滀綇
  }

  // 鈹€鈹€鈹€ Advance to element 鈹€鈹€鈹€
  function advanceToElement(i: number) {
    const elems = elementsRef.current;

    // 閫€鍑猴細鎵€鏈夊厓绱犳挱瀹?
    if (i >= elems.length) {
      endEvent();
      return;
    }

    const el = elems[i];
    if (!el) { endEvent(); return; }

    elemIdxRef.current = i;
    setSceneIdx(i + 1);
    setSceneTotal(elems.length);

    // 鈹€鈹€ Auto-collect dictionary words from this element 鈹€鈹€
    const dictEntries = gameData.dictionary || [];
    let newWords: string[] = [];
    if (el.textEn) newWords = newWords.concat(collectWordsFromText(el.textEn, dictEntries));
    if (el.textZh) newWords = newWords.concat(collectWordsFromText(el.textZh, dictEntries));
    // dedup against already-learned
    newWords = newWords.filter(id => !learnedWordIds.includes(id));
    if (newWords.length > 0) onWordsCollected(newWords);

    // 鑳屾櫙 + 瑙掕壊 鈥?鍏冪礌绾т紭鍏堣鐩?block 绾?
    const bi = blockForElementRef.current[i];
    const block = bi >= 0 ? blocksRef.current[bi] : null;
    if (block) {
      const bgAssetId = el.backgroundAssetId || block.backgroundAssetId;
      const bg = resolveAssetUrl(gameData, bgAssetId);
      if (bg) setBgUrl(bg);
      const charIds = el.characterAssetIds || block.characterAssetIds;
      const effectiveBlock = charIds !== block.characterAssetIds ? { ...block, characterAssetIds: charIds } : block;
      const newChars = buildCharPortraits(effectiveBlock, gameData.assets || []);
      const newIds = new Set(newChars.map(c => c.cid));
      const prevIds = prevCharsRef.current;
      const merged = newChars.map(c => ({ ...c, entering: !prevIds.has(c.cid), exiting: false }));
      const exiting = [...prevIds].filter(id => !newIds.has(id));
      if (exiting.length > 0) {
        const oldChars = charPortraits.filter(c => exiting.includes(c.cid)).map(c => ({ ...c, exiting: true }));
        for (const ec of oldChars) {
          if (!merged.find(m => m.cid === ec.cid)) merged.push(ec);
        }
      }
      prevCharsRef.current = newIds;
      setCharPortraits(merged);
    }

    // 鍒嗗彂鍏冪礌绫诲瀷
    if (el.type === 'dialogue') {
      stateIdxRef.current = 0;
      turnCountRef.current = 0;
      recordedRef.current = 0;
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
      // 鏀堕泦濂栧姳
      if (el.rewardAssetId) collectedRewardsRef.current.push(el.rewardAssetId);
      // 鏄剧ず濂栧姳鎻愮ず
      pendingEndRef.current = false;
      nonDialogueRef.current = true;
      rtRef.current?.show([{ type: 'narration' as const, en: `馃巵 ${el.rewardName || 'Reward'}`, zh: `馃巵 ${el.rewardName || '濂栧姳'}` }]);
    } else if (el.type === 'end_event') {
      // 瑙﹀彂閫€鍑?
      endEvent();
      return;
    } else if (el.type === 'choice') {
      // 閫夐」浠ョ矇鐐瑰舰寮忔覆鏌撳湪鍦烘櫙鐢婚潰涓?
      pendingEndRef.current = false;
      nonDialogueRef.current = true;
      rtRef.current?.show([{ type: 'narration' as const, en: '', zh: '' }]);
    } else {
      // 鍏朵粬绫诲瀷锛氭殏鏃跺崰浣嶏紝鐐逛竴涓嬭烦杩?
      pendingEndRef.current = false;
      nonDialogueRef.current = true;
      rtRef.current?.show([{ type: 'narration' as const, en: '[' + (el.type || '?') + ']', zh: '' }]);
    }
  }

  // 鈹€鈹€鈹€ End event: 鏀堕泦閫€鍑轰俊鎭洖璋?鈹€鈹€鈹€
  function endEvent() {
    // 鎵惧綋鍓嶆垨鏈€鍚庝竴涓?end_event 鍏冪礌
    const allElems = elementsRef.current;
    let endEl: any = null;
    for (const el of allElems) {
      if (el.type === 'end_event') { endEl = el; break; }
    }

    // Event-level exit is read from the first end_event found in allElems.
    // If routeAction is missing there, event completion defaults to return_map.
    const route = endEl?.routeAction || 'return_map';
    const targetEventId: string | undefined = endEl?.targetEventId || undefined;
    const rewards = [...collectedRewardsRef.current];

    // 濡傛灉褰撳墠鍏冪礌璁剧疆浜?next_scene_id锛岃烦杞埌鐩爣 scene block 鐨勭涓€涓厓绱?
    const curEl = allElems[elemIdxRef.current];
    if (curEl?.next_scene_id && jumpCountRef.current < 20) {
      const targetIdx = blocksRef.current.findIndex(b => b.scene_id === curEl.next_scene_id);
      if (targetIdx >= 0) {
        // 鎵惧埌鐩爣 block 鐨勭涓€涓厓绱?
        let globalIdx = 0;
        for (let bi = 0; bi < targetIdx; bi++) {
          globalIdx += (blocksRef.current[bi]?.elements?.length || 0);
        }
        jumpCountRef.current++;
        advanceToElement(globalIdx);
        return;
      }
    }

    nonDialogueRef.current = false;
    // 鏀堕泦瀵硅瘽鍘嗗彶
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

  // 鈹€鈹€鈹€ Handle player send 鈹€鈹€鈹€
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

  // 鈹€鈹€鈹€ Choice select handler 鈹€鈹€鈹€
  function handleChoiceSelect(option: { id: string; text: string; next_scene_id: string }) {
    // Room 妯″紡锛氱矇鐐归€氳繃 startInteraction 杩涘叆浜掑姩
    if (flowSnapshot?.currentRoomId && option.next_scene_id) {
      const targetBlock = blocksRef.current.find(b => b.scene_id === option.next_scene_id || b.id === option.next_scene_id);
      if (targetBlock) {
        const ok = flowRef.current?.startInteraction(targetBlock.id);
        if (ok) { roomElemIdxRef.current = 0; refreshFlow(true); return; }
        // 璺?Position 璺宠浆 鈥?鍐?choice_branch 鍒?completionAction锛岃蛋 completeBlock
        const curBlock = blocksRef.current.find(b => b.id === flowSnapshot.currentBlockId);
        if (curBlock) {
          (curBlock as any).completionAction = { type: 'choice_branch', targetBlockId: targetBlock.id };
          flowRef.current?.completeBlock();
          refreshFlow(true);
        }
      }
      return;
    }
    // 鏃ч€昏緫锛歊oom 澶?
    if (option.next_scene_id) {
      const targetIdx = blocksRef.current.findIndex(b => b.scene_id === option.next_scene_id);
      if (targetIdx >= 0) {
        let globalIdx = 0;
        for (let bi = 0; bi < targetIdx; bi++) {
          globalIdx += (blocksRef.current[bi]?.elements?.length || 0);
        }
        jumpCountRef.current++;
        advanceToElement(globalIdx);
        return;
      }
    }
    advanceToElement(elemIdxRef.current + 1);
  }

  // 鈹€鈹€鈹€ Advance sub-step 鈹€鈹€鈹€
  function handleAdvance() {
    if (showDictPanel || showHistory || showSettings) return;
    if (dq.loading) return;
    const rt = rtRef.current;
    if (!rt) return;

    // Room 妯″紡锛欱lock 鍐呮帹杩涘厓绱?鎴?Block 鎾畬 completeBlock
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
        // 杩樻湁涓嬩竴涓厓绱?鈫?鎺ㄨ繘绱㈠紩
        roomElemIdxRef.current++;
        setFlowSnapshot((s: any) => s ? { ...s } : s);
      } else {
        // Block 鎾畬 鈫?completeBlock
        flowRef.current?.completeBlock();
        refreshFlow();
      }
      return;
    }

    if (dq.idx + 1 < dq.queue.length) {
      rt.advance();
      // rt.advance() 鍙兘瑙﹀彂 onDialogueEndCb 璁剧疆 pendingEndRef
      if (pendingEndRef.current && !flowSnapshot?.currentRoomId) {
        pendingEndRef.current = false;
        const curEl2 = elementsRef.current[elemIdxRef.current];
        let nextIdx2 = elemIdxRef.current + 1;
        if (curEl2?.next_scene_id) {
          const targetIdx2 = blocksRef.current.findIndex(b => b.scene_id === curEl2.next_scene_id);
          if (targetIdx2 >= 0) {
            let gi = 0;
            for (let bi = 0; bi < targetIdx2; bi++) gi += (blocksRef.current[bi]?.elements?.length || 0);
            nextIdx2 = gi;
          }
        }
        advanceToElement(nextIdx2);
      }
      return;
    }

    if (pendingEndRef.current && !flowSnapshot?.currentRoomId) {
      pendingEndRef.current = false;
      const curEl = elementsRef.current[elemIdxRef.current];
      let nextIdx = elemIdxRef.current + 1;

      const curBlockIdx = blockForElementRef.current[elemIdxRef.current];
      const curBlock = curBlockIdx >= 0 ? blocksRef.current[curBlockIdx] : null;
      const isLastElemOfBlock = elemIdxRef.current >= elementsRef.current.length - 1
        || blockForElementRef.current[elemIdxRef.current + 1] !== curBlockIdx;

      // 鈹€鈹€ 缁熶竴鍑哄彛锛氫紭鍏堣 completionAction 鈹€鈹€
      if (curBlock?.completionAction) {
        const ca = curBlock.completionAction as any;
        if (ca.type === 'hold') { /* 鍋滀綇锛屼笉鎺ㄨ繘 */ return; }
        if (ca.targetBlockId && (ca.type === 'next_block' || ca.type === 'choice_branch' || ca.type === 'random_branch')) {
          const targetIdx = blocksRef.current.findIndex(b => b.id === ca.targetBlockId);
          if (targetIdx >= 0) {
            let gi = 0;
            for (let bi = 0; bi < targetIdx; bi++) gi += (blocksRef.current[bi]?.elements?.length || 0);
            advanceToElement(gi);
            return;
          }
        }
      }

      if (isLastElemOfBlock && curBlock?.branches?.length) {
        // 闅忔満鍒嗘敮锛堜紭鍏堢骇楂樹簬 next_scene_id锛?
        const totalWeight = curBlock.branches.reduce((s: number, br: any) => s + (br.weight || 0), 0);
        if (totalWeight > 0) {
          let roll = Math.random() * totalWeight;
          let pickedSceneId = '';
          for (const br of curBlock.branches) {
            roll -= br.weight || 0;
            if (roll <= 0) { pickedSceneId = br.next_scene_id; break; }
          }
          const targetIdx = blocksRef.current.findIndex(b => b.scene_id === pickedSceneId || b.id === pickedSceneId);
          if (targetIdx >= 0) {
            let globalIdx = 0;
            for (let bi = 0; bi < targetIdx; bi++) globalIdx += (blocksRef.current[bi]?.elements?.length || 0);
            nextIdx = globalIdx;
          }
        }
      } else if (curEl?.next_scene_id) {
        const targetIdx = blocksRef.current.findIndex(b => b.scene_id === curEl.next_scene_id);
        if (targetIdx >= 0) {
          let globalIdx = 0;
          for (let bi = 0; bi < targetIdx; bi++) globalIdx += (blocksRef.current[bi]?.elements?.length || 0);
          nextIdx = globalIdx;
        }
      }
      // 璧板埌浜嗘渶鍚?鈫?block 缁撴潫锛岃蛋缁熶竴鍑哄彛
      if (elemIdxRef.current + 1 >= elementsRef.current.length
          || blockForElementRef.current[elemIdxRef.current + 1] !== curBlockIdx) {
        finishBlock(curBlockIdx);
      } else {
        advanceToElement(nextIdx);
      }
      return;
    }
    if (nonDialogueRef.current) {
      rt.advance();
      return;
    }
    rt.advance();
    // rt.advance() 鍙兘瑙﹀彂 onDialogueEndCb 璁剧疆 pendingEndRef
    if (pendingEndRef.current && !flowSnapshot?.currentRoomId) {
      pendingEndRef.current = false;
      const curEl3 = elementsRef.current[elemIdxRef.current];
      let nextIdx3 = elemIdxRef.current + 1;
      if (curEl3?.next_scene_id) {
        const targetIdx3 = blocksRef.current.findIndex(b => b.scene_id === curEl3.next_scene_id);
        if (targetIdx3 >= 0) {
          let gi = 0;
          for (let bi = 0; bi < targetIdx3; bi++) gi += (blocksRef.current[bi]?.elements?.length || 0);
          nextIdx3 = gi;
        }
      }
      advanceToElement(nextIdx3);
    }
  }

  // Pre-compute textbox state (lifted from IIFE)
  // 娲诲姩鍙橀噺锛歊oom 鍐呭悎骞?roomVariables + eventVariables锛坮oom 浼樺厛锛夛紝Room 澶栧彧鐢?eventVariables
  const activeVariables = flowSnapshot?.currentRoomId
    ? { ...eventRuntimeRef.current.variables, ...flowSnapshot.roomVariables }
    : eventRuntimeRef.current.variables;
  const roomVariableSignature = JSON.stringify(flowSnapshot?.roomVariables || {});
  const eventVariableSignature = JSON.stringify(eventRuntimeRef.current.variables || {});

  // 褰撳墠鍏冪礌锛歊oom 鍐呯敱 flowSnapshot 鍐冲畾锛孯oom 澶栫敤鏃у叏灞€绱㈠紩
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

  useEffect(() => {
    if (!flowSnapshot?.currentRoomId || !flowSnapshot.currentBlockId || !currentElement) return;
    const initKey = `${flowSnapshot.currentBlockId}:${roomElemIdxRef.current}:${currentElement.id || ''}`;
    if (roomElementInitKeyRef.current === initKey) return;
    roomElementInitKeyRef.current = initKey;

    if (currentElement.type === 'dialogue') {
      stateIdxRef.current = 0;
      turnCountRef.current = 0;
      recordedRef.current = 0;
      pendingEndRef.current = false;
      nonDialogueRef.current = false;
      rtRef.current?.reset();
      rtRef.current?.genFirstLine(
        currentElement,
        () => { pendingEndRef.current = true; },
        () => { stateIdxRef.current++; },
      );
      return;
    }

    if (currentElement.type === 'narration' || currentElement.type === 'monologue' || currentElement.type === 'system') {
      pendingEndRef.current = false;
      nonDialogueRef.current = true;
      const parts = splitDialogueText(currentElement.textEn || '', currentElement.textZh || '');
      const items = parts.length
        ? parts.map((p: any) => ({ type: 'narration' as const, en: p.en, zh: p.zh }))
        : [{ type: 'narration' as const, en: currentElement.textEn || '', zh: currentElement.textZh || '' }];
      rtRef.current?.show(items);
      return;
    }

    if (currentElement.type === 'choice') {
      pendingEndRef.current = false;
      nonDialogueRef.current = true;
      rtRef.current?.show([{ type: 'narration' as const, en: '', zh: '' }]);
    }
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
                {/* Choice dots 鈥?绮夌偣閫夐」 */}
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
            {/* Room 瀵艰埅绠ご */}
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
              <h2>Backlog 路 瀵硅瘽鍘嗗彶</h2>
              <p>闅忔椂缈婚槄瀵硅瘽璁板綍</p>
              <button className="ov-x" onClick={() => setShowHistory(false)}>{'\u{2715}'}</button>
            </div>
            <div className="ov-body">
              <div style={{ display: 'flex', flexDirection: 'column' }}
                ref={(el) => { if (el) el.scrollTop = el.scrollHeight; }}>
                {chatLog.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-light)' }}>
                    <span style={{ fontSize: 13, color: 'var(--text-faint)', fontFamily: 'var(--f-quote)', fontStyle: 'italic' }}>
                      杩樻病鏈夊璇濊褰?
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
