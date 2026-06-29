import React, { useState, useRef, useEffect } from 'react';
import { ScenePrompt, SceneBlock, SceneElement, ElementType, RewardSubType, Character, SCENE_TRANSITIONS, createAiNpcConfig } from '../data/types';
import { idGen } from './utils';
import { generateMonologue, generateNarrationAi } from '../data/ai-generate';
import { useDragResize } from '../components/useDragResize';
import { DictionaryHighlight } from '../components/DictionaryHighlight';
import { subscribeAutoplaySession } from './autoplay/AutoPlayPanel';
import { stripStars } from '@core/dialogueRuntime.js';
import { filterVisibleElements, canNavigateRoom } from '../../../shared/roomRuntime.js';
import { spriteHeightPx } from '@core/stageLayout.js';
import { BranchGraph, InlineBranchFlow } from '../components/BranchGraph';
import { SceneBlockChip } from './scene-director/components/SceneBlockChip';
import { RoomConditionEditor } from './scene-director/components/RoomConditionEditor';
import { CollapsibleSection } from './scene-director/components/CollapsibleSection';
import { EventPromptEditor } from './scene-director/components/EventPromptEditor';
import { JournalTabs } from './scene-director/components/JournalTabs';
import { DictOverlayContent } from './scene-director/components/DictOverlayContent';
import { MainFlowGraphModal } from './scene-director/components/MainFlowGraphModal';
import { RoomPositionGraphModal } from './scene-director/components/RoomPositionGraphModal';
import { BranchModal } from './scene-director/components/BranchModal';
import { StateMachineModal } from './scene-director/components/StateMachineModal';
import { SceneDirectorProvider, useSceneDirector, useSceneActions, type WorkspaceView } from './scene-director/context/SceneDirectorContext';
import { useStageBox } from './scene-director/preview/useStageBox';
import { usePreviewAudio } from './scene-director/preview/usePreviewAudio';
import { useSceneTransition } from './scene-director/preview/useSceneTransition';
import { usePreviewController } from './scene-director/preview/usePreviewController';
import type { DialoguePreview } from './scene-director/preview/useDialoguePreview';
import { PositionStatesWorkspace } from './scene-director/workspaces/PositionStatesWorkspace';
import { VariantContentWorkspace } from './scene-director/workspaces/VariantContentWorkspace';
import { RoomMapWorkspace } from './scene-director/workspaces/RoomMapWorkspace';
import { resyncBlockOrder } from './scene-director/model/flowAdapters';
import { MainFlowWorkspace } from './scene-director/workspaces/MainFlowWorkspace';
import { FullPreview } from './scene-director/preview/FullPreview';
import { ElementEditor } from './scene-director/panels/ElementEditor';
import { emptySceneBlock, emptyElement } from './scene-director/model/factories';
import { ELEMENT_TYPES, REWARD_TYPES } from './scene-director/model/constants';

interface Props {
  scenes: ScenePrompt[];
  onChange: (ss: ScenePrompt[]) => void;
  events: { id: string; name: string; description?: string; day?: string; timeSlot?: string; type?: string; pointId?: string; zoneId?: string }[];
  assets: { id: string; name: string; type: string; url: string }[];
  locations: { id: string; name: string; zoneId?: string }[];
  characters: Character[];
  dictionary: { id: string; word: string; translation: string; explanation: string; source: string; phonetic?: string; audio?: string; tags?: string[]; type?: 'culture' | 'travel'; category?: string; npcIds?: string[]; bonusHint?: string }[];
  onPreviewFlow: (eventId: string) => void;
}

// ─── 统一条件编辑器 — 已迁入 model/constants ───



// ─── 主流程画布弹窗（已弃用，保留兼容）───

// ─── Room Position 连接画布弹窗（保留兼容）───

// ─── 随机分支编辑弹窗 ───


const SceneDirectorInner = React.memo<Props>(({ scenes, onChange, events, assets, characters, dictionary, locations, onPreviewFlow }) => {
  // ── 共享核心:从 context 取 ──
  const {
    selectedEventId, activeSceneId, editingElemId,
    selectedRoomId, selectedPositionId, selectedVariantId,
    workspaceView, selectedScene,
    select, goto, updateScene,
  } = useSceneDirector();
  const actions = useSceneActions();

  // setter shim —— 旧名字保留,~92 个调用点一律不改(已确认无函数式更新)
  const setSelectedEventId    = (v: string | null) => select({ event: v });
  const setActiveSceneId      = (v: string | null) => select({ block: v });
  const setEditingElemId      = (v: string | null) => select({ elem: v });
  const setSelectedRoomId     = (v: string | null) => select({ room: v });
  const setSelectedPositionId = (v: string | null) => select({ position: v });
  const setSelectedVariantId  = (v: string | null) => select({ variant: v });
  const setWorkspaceView      = goto;

  // 动作 shim —— 脏活(造节点 / alert)留在这里,纯变换进了 useSceneActions()
  const addSceneBlock    = (afterBlockId?: string) => {
    const nb = emptySceneBlock(0);
    const fid = idGen('mf');
    // 一次 updateScene 同时加 sceneBlock + mainFlowNode
    const { scene, blockId } = (() => {
      const sbs = [...(selectedScene?.sceneBlocks||[])];
      if (afterBlockId) {
        const idx = sbs.findIndex(b => b.id === afterBlockId);
        if (idx >= 0) { nb.order = sbs[idx].order + 1; sbs.splice(idx + 1, 0, nb); }
        else { nb.order = sbs.length; sbs.push(nb); }
      } else { nb.order = sbs.length; sbs.push(nb); }
      const ns = [...(selectedScene?.mainFlowNodes||[]), {id:fid, kind:'block' as const, blockId:nb.id}] as any;
      return { scene: {...selectedScene!, sceneBlocks: sbs, mainFlowNodes: ns}, blockId: nb.id };
    })();
    updateScene(resyncBlockOrder(scene));
    select({ block: blockId });
  };
  const updateSceneBlock = (b: SceneBlock) => actions.updateBlock(b);
  const delSceneBlock    = (id: string) => {
    const r = actions.deleteBlock(id);
    if (!r.ok && r.blockedByEntryVariant)
      alert(`这是 "${r.blockedByEntryVariant}" 的入口 Block,不能直接删除。\n请在 Variant 面板中「替换入口画面」或「删除整个 Variant」。`);
    // 同步清理 mainFlowNodes
    if (selectedScene) {
      const ns = (selectedScene.mainFlowNodes||[]).filter((n:any) => n.kind!=='block' || n.blockId!==id);
      updateScene({...selectedScene, mainFlowNodes: ns});
    }
  };
  const addElement = (type: ElementType) => {
    if (!activeBlock) return;
    const els = activeBlock.elements || [];
    const ne: any = { ...emptyElement(els.length), type };
    if (type === 'choice') {
      ne.choiceOptions = [{ id: idGen('ch'), text: '选项1', next_scene_id: '' }];
      ne.choiceDotPositions = { [ne.choiceOptions[0].id]: { x: 40, y: 80 } };
    }
    actions.addElement(activeBlock.id, ne);
  };
  const updateElement = (e: SceneElement) => { if (activeBlock) actions.updateElement(activeBlock.id, e); };
  const delElement    = (id: string) => {
    if (editingElemId === id) select({ elem: null });
    if (activeBlock) actions.deleteElement(activeBlock.id, id);
  };
  const moveElement   = (id: string, dir: number) => { if (activeBlock) actions.moveElement(activeBlock.id, id, dir); };

  const [draggingChar, setDraggingChar] = useState<string | null>(null);
  const [resizingChar, setResizingChar] = useState<string | null>(null);
  const [selectedChar, setSelectedChar] = useState<string | null>(null);
  const [draftCharPos, setDraftCharPos] = useState<Record<string, {x:number;y:number;s:number}> | null>(null);
  const dragRef = useRef({ x: 0, y: 0, sx: 1 });

  // 面板拖拽调整宽度
  const [midWidth, setMidWidth] = useState(200);
  const [rightWidth, setRightWidth] = useState(340);
  const [draggingSplit, setDraggingSplit] = useState<'mid'|'right'|null>(null);
  const splitRef = useRef({ startX: 0, startWidth: 0 });

  // 用 ref 桥接 effect（只注册一次）和 render 中的最新值
  const liveRef = useRef<{
    cid: string | null;
    block: typeof activeBlock;
    cp: Record<string, { x: number; y: number; s: number }>;
    cids: string[];
    updateBlock: (b: any) => void;
    sceneEl: HTMLDivElement | null;
  }>({ cid: null, block: null, cp: {}, cids: [], updateBlock: () => {}, sceneEl: null });

  // Delete/Backspace 删除选中角色
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      if ((e.target as HTMLElement)?.closest('input,textarea,[contenteditable]')) return;
      const { cid, block, cp, cids, updateBlock } = liveRef.current;
      if (!cid || !block) return;
      const np = { ...cp }; delete np[cid];
      setDraftCharPos(null);
      updateBlock({ ...block, charPositions: np, characterAssetIds: cids.filter(id => id !== cid) });
      setSelectedChar(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // 缩放手势 — Ctrl+滚轮 或 触控板双指 → 缩放已选中角色
  // 双指缩放 & 滚轮缩放：自动找鼠标/手指下的角色
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      const el = liveRef.current.sceneEl;
      if (!el || !el.contains(e.target as Node)) return;
      const { cid, cp, block, updateBlock, cids } = liveRef.current;
      if (!block) return;
      // 找目标：优先鼠标下的角色，其次已选中的
      let target: string | null = null;
      const rect = el.getBoundingClientRect();
      const mx = ((e.clientX - rect.left) / rect.width) * 100;
      const my = ((e.clientY - rect.top) / rect.height) * 100;
      for (let i = cids.length - 1; i >= 0; i--) {
        const p = cp[cids[i]] || { x: 50, y: 65, s: 1 };
        if (Math.hypot(mx - p.x, my - p.y) < 15) { target = cids[i]; break; }
      }
      if (!target && cid) target = cid; // fallback: 已选中角色
      if (!target) return;
      if (target !== cid) setSelectedChar(target);
      e.preventDefault();
      const pos = cp[target] || { x: 50, y: 65, s: 1 };
      const newScale = Math.max(0.05, Math.min(5, pos.s - e.deltaY * 0.003));
      const np = { ...cp, [target]: { ...pos, s: newScale } };
      updateBlock({ ...block, charPositions: np });
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => window.removeEventListener('wheel', onWheel);
  }, []);
  // 面板分隔条拖拽
  useEffect(() => {
    if (!draggingSplit) return;
    const onMove = (e: MouseEvent) => {
      e.preventDefault();
      const delta = splitRef.current.startX - e.clientX;
      const newW = Math.max(draggingSplit === 'mid' ? 150 : 240, Math.min(500, splitRef.current.startWidth + delta));
      if (draggingSplit === 'mid') setMidWidth(newW);
      else setRightWidth(newW);
    };
    const onUp = () => setDraggingSplit(null);
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    return () => { document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp); };
  }, [draggingSplit]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [showBranchGraph, setShowBranchGraph] = useState(false);
  // 左面板 & 全屏预览 — 共用 stageLayout 等比缩放
  const { ref: previewBoxRef, w: previewW, h: previewH } = useStageBox();
  // previewTransition 为手动选择器,留在组件;切场动画引擎已迁到 useSceneTransition(调用点在 sceneBlocks 定义之后)
  const [previewTransition, setPreviewTransition] = useState('');
  const [darkTheme, setDarkTheme] = useState(() => { const h = new Date().getHours(); return h < 6 || h >= 18; });
  const [showStateMachineModal, setShowStateMachineModal] = useState(false);
  const [showBranchModal, setShowBranchModal] = useState(false);
  // 保留旧弹窗按钮兼容
  const [showMainFlowGraph, setShowMainFlowGraph] = useState(false);
  const [showPositionGraph, setShowPositionGraph] = useState(false);
  // 切换事件或 Room 时重置
  useEffect(() => { setWorkspaceView({ kind: 'mainFlow' }); }, [selectedEventId]);
  useEffect(() => { if (!selectedRoomId) setWorkspaceView({ kind: 'mainFlow' }); }, [selectedRoomId]);
  const [showAutoPlay, setShowAutoPlay] = useState(false);
  const [, setSessionTick] = useState(0);

  // 订阅后台 autoplay session 变化
  useEffect(() => {
    return subscribeAutoplaySession(() => setSessionTick(t => t + 1));
  }, []);


  const evName = (id: string) => events.find(e => e.id === id)?.name || id;
  const bgAssets = assets.filter(a => (a.type === 'background' || a.type === 'cg') && a.url);
  const charAssets = assets.filter(a => a.type === 'character' && a.url);
  const musicAssets = assets.filter(a => a.type === 'music' && a.url);
  const sfxAssets = assets.filter(a => a.type === 'sfx' && a.url);

  // 工作区失效保护：Room/Position/Variant 被删自动退回
  useEffect(() => {
    const ws = workspaceView; if (ws.kind === 'mainFlow') return;
    const roomExists = (selectedScene?.rooms||[]).some(r=>r.id===ws.roomId);
    if (!roomExists) { setWorkspaceView({kind:'mainFlow'}); return; }
    if (ws.kind === 'positionStates' || ws.kind === 'variantContent') {
      if (!(selectedScene?.positions||[]).some(p=>p.id===ws.positionId)) { setWorkspaceView({kind:'roomMap',roomId:ws.roomId}); return; }
    }
    if (ws.kind === 'variantContent') {
      if (!(selectedScene?.variants||[]).some(v=>v.id===ws.variantId)) { setWorkspaceView({kind:'positionStates',roomId:ws.roomId,positionId:ws.positionId}); }
    }
  }, [selectedScene?.rooms, selectedScene?.positions, selectedScene?.variants]);
  const sceneBlocks = selectedScene?.sceneBlocks || [];
  // ── 全屏预览 controller ── (必须在 sceneBlocks 定义之后、useSceneTransition 之前)
  const {
    dl, showFullPreview, setShowFullPreview, previewBlockIdx, setPreviewBlockIdx,
    previewElemIdx, setPreviewElemIdx, aiNarration, setAiNarration,
    currentStateIdx, turnCount, visibleByBlock,
    handleTurnComplete, handlePhraseDone, fullPreviewAdvance,
  } = usePreviewController({ selectedScene, sceneBlocks, characters });
  usePreviewAudio(showFullPreview, previewBlockIdx, sceneBlocks, musicAssets, sfxAssets);
  const sceneTransition = useSceneTransition(showFullPreview, previewBlockIdx, sceneBlocks);
  const activeBlock = sceneBlocks.find(b => b.id === activeSceneId) || null;
  const editingElem = activeBlock?.elements.find(e => e.id === editingElemId) || null;
  // ── 选择联动：上层变化时清除下层 ──
  useEffect(() => { setActiveSceneId(null); setEditingElemId(null); setSelectedRoomId(null); setSelectedPositionId(null); setSelectedVariantId(null); }, [selectedEventId]);
  useEffect(() => { setSelectedPositionId(null); setSelectedVariantId(null); setEditingElemId(null); setActiveSceneId(null); }, [selectedRoomId]);
  useEffect(() => { setSelectedVariantId(null); setEditingElemId(null); setActiveSceneId(null); }, [selectedPositionId]);

  // Room 选择
  const selectedRoom = (selectedScene?.rooms || []).find(r => r.id === selectedRoomId) || null;
  const selectedPos = (selectedScene?.positions || []).find(p => p.id === selectedPositionId) || null;
  const selectedVariant = (selectedScene?.variants || []).find(v => v.id === selectedVariantId) || null;

  // Auto-create scene when an event is selected and has no scene yet
  useEffect(() => {
    if (!selectedEventId) return;
    const existing = scenes.find(s => s.eventId === selectedEventId);
    if (!existing) {
      const ns: ScenePrompt = {
        id: idGen('scene'), name: evName(selectedEventId), eventId: selectedEventId, order: 0,
        backgroundAssetId: '', characterAssetIds: [], mood: 'neutral',
        aiPrompt: '', aiContext: '', narrationEn: '', narrationZh: '',
        defaultNextSceneId: '', branches: [], rewardIds: [],
        sceneBlocks: [],
      };
      onChange([...scenes, ns]);
    }
  }, [selectedEventId, scenes, onChange]);

  liveRef.current.updateBlock = updateSceneBlock; // 保持 effect 中的引用最新

  // Delete/Backspace 删除选中角色（从 activeBlock 派生 charPos，避免作用域问题）
  const _selRef = useRef(selectedChar); _selRef.current = selectedChar;
  const _blkRef = useRef(activeBlock); _blkRef.current = activeBlock;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const cid = _selRef.current; const block = _blkRef.current;
        if (!cid || !block) return;
        if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
        const np = { ...(block.charPositions || {}) }; delete np[cid];
        setDraftCharPos(null);
        updateSceneBlock({ ...block, charPositions: np, characterAssetIds: (block.characterAssetIds || []).filter(id => id !== cid) });
        setSelectedChar(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ====== 全景分叉图 Overlay ======
  if (showBranchGraph) {
    return (
      <BranchGraph
        sceneBlocks={sceneBlocks}
        activeSceneId={activeSceneId}
        darkTheme={darkTheme}
        onSelectBlock={(id) => { setActiveSceneId(id); setEditingElemId(null); }}
        onUpdateBranches={(blockId, branches) => {
          if (!selectedScene) return;
          const updated = sceneBlocks.map(b => b.id === blockId ? { ...b, branches } : b);
          updateScene({ ...selectedScene, sceneBlocks: updated });
        }}
        onClose={() => setShowBranchGraph(false)}
      />
    );
  }

  if (showFullPreview) {
    return ( <FullPreview dl={dl} previewBlockIdx={previewBlockIdx} setPreviewBlockIdx={setPreviewBlockIdx} previewElemIdx={previewElemIdx} setPreviewElemIdx={setPreviewElemIdx} currentStateIdx={currentStateIdx} turnCount={turnCount} aiNarration={aiNarration} setAiNarration={setAiNarration} visibleByBlock={visibleByBlock} setShowFullPreview={setShowFullPreview} fullPreviewAdvance={fullPreviewAdvance} handleTurnComplete={handleTurnComplete} handlePhraseDone={handlePhraseDone} characters={characters} assets={assets} events={events} dictionary={dictionary} locations={locations} selectedScene={selectedScene} sceneBlocks={sceneBlocks} /> );
  }

  // ====== 二层层级视图 ======
  if (selectedEventId) {
    const scene = selectedScene;
    if (!scene) return null;

    const bgUrl = bgAssets.find(a => a.id === activeBlock?.backgroundAssetId)?.url;
    const chars = activeBlock?.characterAssetIds || [];
    const charPos = activeBlock?.charPositions || {};
    // 更新 Delete 键 ref
    liveRef.current = { ...liveRef.current, cid: selectedChar, block: activeBlock, cp: charPos, cids: chars };
    const speakerChar = activeBlock?.elements?.find(e => e.speakerId)?.speakerId;

    const inner = (
      <div style={{ display: 'flex', flex: 1, minHeight: 0, minWidth: 0, overflow: 'hidden' }}>
        {/* 左：场景预览 — 去文本框，画布撑满且等比居中 */}
        <div ref={previewBoxRef} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minWidth: 0, minHeight:0, background: '#fff', margin: '12px 8px', borderRadius: 12, boxShadow: '0 4px 20px rgba(0,0,0,.15)', overflow: 'hidden', position: 'relative' }}>
          {/* 背景/角色选择栏 — canvas 外面，不受 overflow:hidden 影响 */}
          <div style={{ position:'absolute',top:8,left:10,display:'flex',gap:4,zIndex:20 }}>
            {activeBlock && (<>
              <select value={activeBlock.backgroundAssetId || ''}
                onChange={e => { if(e.target.value) updateSceneBlock({...activeBlock, backgroundAssetId: e.target.value}); }}
                style={{ padding:'3px 8px',borderRadius:99,background:'rgba(0,0,0,.5)',color:'#fff',fontSize:10,border:'1px solid rgba(255,255,255,.25)',cursor:'pointer',maxWidth:160 }}>
                <option value="" style={{color:'#333'}}>🖼️ 背景…</option>
                {bgAssets.map(a => <option key={a.id} value={a.id} style={{color:'#333'}}>{a.name}</option>)}
              </select>
              <select onChange={e => { if(e.target.value) updateSceneBlock({...activeBlock, characterAssetIds: [...chars, e.target.value]}); e.target.value=''; }}
                style={{ padding:'3px 8px',borderRadius:99,background:'rgba(0,0,0,.5)',color:'#fff',fontSize:10,border:'1px solid rgba(255,255,255,.25)',cursor:'pointer',maxWidth:140 }}>
                <option value="" style={{color:'#333'}}>🧑 +角色…</option>
                {charAssets.filter(a => !chars.includes(a.id)).map(a => <option key={a.id} value={a.id} style={{color:'#333'}}>{a.name}</option>)}
              </select>
            </>)}
          </div>
          <div ref={el => { liveRef.current.sceneEl = el; }} data-scene-preview className={previewTransition} style={{ width:previewW, height:previewH, flexShrink:0, position:'relative', background: bgUrl ? `url(${bgUrl}) center/cover` : 'linear-gradient(135deg,#FFD1E3,#FFE4EC)', overflow:'hidden' }}
            onMouseMove={e => {
              if (!activeBlock) return;
              const basePos = draftCharPos || charPos;
              if (draggingChar) {
                const rect = (e.target as HTMLElement).closest('[data-scene-preview]')?.getBoundingClientRect();
                if (!rect) return;
                const x = ((e.clientX - rect.left) / rect.width) * 100;
                const y = ((e.clientY - rect.top) / rect.height) * 100;
                const np = { ...basePos, [draggingChar]: { ...(basePos[draggingChar]||{x:50,y:65,s:1}), x, y } };
                setDraftCharPos(np);
              }
              if (resizingChar) {
                const delta = e.clientX - dragRef.current.x;
                const newScale = Math.max(0.1, dragRef.current.sx + delta * 0.01);
                const np = { ...basePos, [resizingChar]: { ...(basePos[resizingChar]||{x:50,y:65,s:1}), s: newScale } };
                setDraftCharPos(np);
              }
            }}
            onMouseUp={() => {
              if (draftCharPos && activeBlock) {
                updateSceneBlock({ ...activeBlock, charPositions: draftCharPos });
                setDraftCharPos(null);
              }
              setDraggingChar(null); setResizingChar(null);
            }}
            onMouseLeave={() => {
              if (draftCharPos && activeBlock) {
                updateSceneBlock({ ...activeBlock, charPositions: draftCharPos });
                setDraftCharPos(null);
              }
              setDraggingChar(null); setResizingChar(null);
            }}>
            {chars.map(cid => {
              const ca = charAssets.find(a => a.id === cid);
              if (!ca) return null;
              const effectivePos = draftCharPos || charPos;
              const pos = effectivePos[cid] || { x: 50, y: 65, s: 1 };
              const isSelected = selectedChar === cid;
              const isDragging = draggingChar === cid;
              const isResizing = resizingChar === cid;
              return (
                <div key={cid}
                  onClick={e => { e.stopPropagation(); setSelectedChar(cid); }}
                  onMouseDown={e => { e.preventDefault(); setDraggingChar(cid); setSelectedChar(cid); setDraftCharPos(charPos); dragRef.current = { x: e.clientX, y: e.clientY, sx: pos.s }; }}
                  style={{ position:'absolute', left:`${pos.x}%`, top:`${pos.y}%`, transform:`translate(-50%,-50%)`, cursor: isDragging?'grabbing':'grab', userSelect:'none', zIndex: isSelected||isDragging?10:1 }}>
                  <img src={ca.url} style={{ height: `${spriteHeightPx(previewW, pos.s)}px`, width: 'auto', filter: 'drop-shadow(0 4px 12px rgba(0,0,0,.5))', outline: isSelected ? '2px dashed #FF69B4' : 'none', outlineOffset: 2 }} draggable={false} />
                  {isSelected && (
                    <div style={{ position:'absolute', inset: -4, pointerEvents:'none' }}>
                      <div onMouseDown={e => { e.stopPropagation(); e.preventDefault(); setResizingChar(cid); setDraftCharPos(charPos); dragRef.current = { x: e.clientX, y: e.clientY, sx: pos.s }; }}
                        style={{ position:'absolute',left:-12,top:-12,width:24,height:24,background:'#fff',border:'2px solid #FF69B4',borderRadius:'50%',cursor:'nwse-resize',pointerEvents:'auto' }} />
                      <button onClick={e => { e.stopPropagation(); if(!activeBlock)return; const effectivePos = draftCharPos || charPos; const np={...effectivePos}; delete np[cid]; setDraftCharPos(null); updateSceneBlock({...activeBlock, charPositions:np, characterAssetIds:chars.filter(id=>id!==cid)}); setSelectedChar(null); }}
                        style={{ position:'absolute',right:-8,top:-8,width:20,height:20,borderRadius:'50%',border:0,background:'#E53935',color:'#fff',fontSize:12,cursor:'pointer',pointerEvents:'auto',display:'flex',alignItems:'center',justifyContent:'center' }}>×</button>
                    </div>
                  )}
                </div>
              );
            })}
{/* 粉点选项 — 所有 choice 元素的选项都显示 */}
            {(activeBlock?.elements || []).filter(e => e.type === 'choice').map(el => {
              const opts = el.choiceOptions || [];
              return opts.map((ch, ci) => {
                const dots = el.choiceDotPositions || {};
                const dp = dots[ch.id] || { x: 30 + ci * 18, y: 80 };
                return (
                  <div key={ch.id} title={`${ci+1}. ${ch.text}${ch.next_scene_id?' → '+ch.next_scene_id:''}`}
                    onMouseDown={e => {
                      e.stopPropagation(); e.preventDefault();
                      const onMove = (ev: MouseEvent) => {
                        const rect = (ev.target as HTMLElement)?.closest('[data-scene-preview]')?.getBoundingClientRect();
                        if (!rect) return;
                        const x = ((ev.clientX - rect.left) / rect.width) * 100;
                        const y = ((ev.clientY - rect.top) / rect.height) * 100;
                        updateElement({ ...el, choiceDotPositions: { ...el.choiceDotPositions, [ch.id]: { x, y } } });
                      };
                      const onUp = () => { document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp); };
                      document.addEventListener('mousemove', onMove);
                      document.addEventListener('mouseup', onUp);
                    }}
                    className="editor-choice-dot"
                    style={{
                      position:'absolute', left:`${dp.x}%`, top:`${dp.y}%`,
                      transform: 'translate(-50%, -50%)',
                      width: 12, height: 12, borderRadius: '50%',
                      background: '#E891A0',
                      cursor: 'pointer',
                      transition: 'transform 0.15s',
                      zIndex: 20,
                    }} />
                );
              });
            })}
            <style>{`.editor-choice-dot:hover{transform:translate(-50%,-50%) scale(1.2)!important}`}</style>
            {/* 获得toast */}
            {editingElem?.type==='reward' && (
              <div style={{position:'absolute',top:16,left:'50%',transform:'translateX(-50%)',zIndex:30,
                background:'rgba(255,240,245,.95)',backdropFilter:'blur(8px)',
                padding:'14px 24px',borderRadius:16,
                border:'1px solid rgba(255,105,180,.25)',
                boxShadow:'0 8px 32px rgba(255,105,180,.15)',
                display:'flex',alignItems:'center',gap:10,whiteSpace:'nowrap',
                animation:'editorToastIn .35s ease, editorToastOut .3s ease 2.2s forwards'}}>
                <span style={{fontSize:20}}>{REWARD_TYPES.find(r=>r.type===editingElem.rewardType)?.icon||'🎀'}</span>
                <div>
                  <div style={{fontSize:9,color:'#E891A0',fontWeight:600,letterSpacing:'.5px'}}>获得{editingElem.rewardType}</div>
                  <div style={{fontSize:13,fontWeight:600,color:'#BE185D'}}>{editingElem.rewardName||'？？？'}</div>
                </div>
              </div>
            )}
            <style>{`@keyframes editorToastIn{from{opacity:0;transform:translateX(-50%) translateY(-16px)}to{opacity:1;transform:translateX(-50%) translateY(0)}}@keyframes editorToastOut{to{opacity:0;transform:translateX(-50%) translateY(-16px)}}`}</style>
          </div>
        </div>


        {/* 分隔条：左 ↔ 中 */}
        {!showFullPreview && <div
          onMouseDown={e => { e.preventDefault(); setDraggingSplit('mid'); splitRef.current = { startX: e.clientX, startWidth: midWidth }; }}
          style={{ width: 6, flexShrink: 0, cursor: 'col-resize', background: 'transparent', transition: 'background .15s', zIndex: 10 }}
          onMouseEnter={e => (e.currentTarget.style.background = '#FF69B4')}
          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
        />}

        {/* 中：场景流程 + 要素节点 */}
        {!showFullPreview && <div style={{ width: midWidth, minWidth: 150, flexShrink: 0, display: 'flex', flexDirection: 'column', background: '#f5f5f8', borderLeft: '1px solid #e0e0e0' }}>
          <div style={{ padding: '10px 14px', background: '#fff', borderBottom: '1px solid #eee', display: 'flex', alignItems: 'center', gap: 8 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => { setSelectedEventId(null); setActiveSceneId(null); setEditingElemId(null); dl.reset(); }}>←</button>
            <span style={{ fontWeight: 700, fontSize: 13, flex: 1 }}>{scene.name}</span>
            <button className="btn btn-ghost btn-sm" onClick={() => setShowBranchGraph(true)}
              style={{ background: 'linear-gradient(135deg,#FFB347,#FF8C00)',border:'none',color:'#fff',marginRight:4 }}>
              🎲 分叉图
            </button>
            <button className="btn btn-pri btn-sm" onClick={() => {
              if (!sceneBlocks.length) return;
              const idx = sceneBlocks.findIndex(b => b.id === activeSceneId);
              setShowFullPreview(true);
              setPreviewBlockIdx(idx >= 0 ? idx : 0);
              setPreviewElemIdx(0);
            }} style={{ background: 'linear-gradient(135deg,#FF69B4,#FF1493)',border:'none',color:'#fff' }}>
              ▶ 预览运行
            </button>
          </div>

          {/* 事件总 Prompt（含场景 BGM） */}
          <EventPromptEditor scene={selectedScene} onChange={(s) => updateScene(s)} />

          {/* ── 中央工作区 ── */}
          {/* L2 Position 状态 */}
          {workspaceView.kind === 'positionStates' ? <PositionStatesWorkspace workspaceView={workspaceView} />
          : workspaceView.kind === 'variantContent' ? <VariantContentWorkspace workspaceView={workspaceView} />
          : workspaceView.kind === 'roomMap' ? <RoomMapWorkspace workspaceView={workspaceView} />
          : <MainFlowWorkspace onShowBranchGraph={() => setShowBranchGraph(true)} />
          }

          {/* Room 列表 */}
          <div style={{ padding:'6px 14px',borderTop:'1px dashed #86EFAC' }}>
            <div style={{ display:'flex',alignItems:'center',gap:4,marginBottom:4 }}>
              {(()=>{const unlinked=(selectedScene?.rooms||[]).filter(r=>!(selectedScene?.mainFlowNodes||[]).some((n:any)=>n.kind==='room'&&n.roomId===r.id));return(<>
              <span style={{ fontSize:9,fontWeight:600,color:'#16A34A',flex:1 }}>🏠 Room{unlinked.length>0?<span style={{color:'#E8913A',fontSize:7,marginLeft:4}}>（{unlinked.length}未加入）</span>:''}</span>
              </>);})()}
              <button onClick={() => {
                const rs = [...(selectedScene?.rooms||[]), { id: idGen('room'), name: '新 Room' }];
                updateScene({...selectedScene!, rooms: rs});
                setSelectedRoomId(rs[rs.length-1].id);
              }} style={{ border:'1px dashed #86EFAC',background:'#fff',color:'#16A34A',fontSize:8,borderRadius:4,cursor:'pointer',padding:'1px 6px' }}>+</button>
            </div>
            {(selectedScene?.rooms || []).map(room => {
              const inFlow = (selectedScene?.mainFlowNodes||[]).some((n:any)=>n.kind==='room'&&n.roomId===room.id);
              return (
              <div key={room.id} style={{ padding:'3px 8px',borderRadius:4,fontSize:9,cursor:'pointer',marginBottom:3,
                  background: selectedRoomId===room.id?'#F0FDF4':inFlow?'#FFFDF5':'#fafafa',
                  border: selectedRoomId===room.id?'1.5px solid #86EFAC':inFlow?'1px solid #FCD34D':'1px solid #e8e8e8',
                  display:'flex',alignItems:'center',gap:4 }}>
                <span onClick={() => { setSelectedRoomId(room.id); setActiveSceneId(null); setEditingElemId(null); }} style={{flex:1}}>
                  🏠 {room.name||room.id}
                  <span style={{fontSize:7,color:'#999'}}> {((selectedScene?.positions||[]).filter(p=>p.roomId===room.id)).length} 位置</span>
                </span>
                {!inFlow && (
                  <button onClick={e=>{e.stopPropagation();
                    const fid=idGen('mf');
                    const ns=[...(selectedScene?.mainFlowNodes||[]) as any[],{id:fid,kind:'room',roomId:room.id}];
                    updateScene({...selectedScene!,mainFlowNodes:ns.map((n:any,i:number)=>({...n,nextNodeId:ns[i+1]?.id}))});
                  }} style={{border:'1px solid #FCD34D',background:'#FEF3C7',color:'#92400E',fontSize:7,borderRadius:4,cursor:'pointer',padding:'1px 4px',whiteSpace:'nowrap'}}>加入流程</button>
                )}
              </div>
            );})}
          </div>

          {/* L5 Element 列表 */}
          <div style={{ flex: 1, overflowY: 'auto', padding: 10 }}>
            {!activeBlock ? (
              <div style={{ textAlign: 'center', padding: 30, color: '#999', fontSize: 11 }}>
                选择一个场景块<br/>查看其要素节点
              </div>
            ) : (
              <>
                <div style={{ fontSize: 10, fontWeight: 600, color: '#999', marginBottom: 6, textTransform: 'uppercase' }}>
                  📝 {activeBlock.scene_name || '场景'} 的要素
                </div>
                {(activeBlock.elements || []).length === 0 ? (
                  <div style={{ textAlign: 'center', padding: 20, color: '#ccc', fontSize: 10 }}>此场景暂无要素节点</div>
                ) : (
                  (activeBlock.elements || []).map((el, idx) => {
                    const et = ELEMENT_TYPES.find(t => t.type === el.type);
                    return (
                      <div key={el.id} onClick={() => setEditingElemId(el.id)} style={{
                        padding: 8, marginBottom: 4, borderRadius: 8, cursor: 'pointer',
                        border: editingElemId === el.id ? '2px solid #FF69B4' : '1px solid #e0e0e0',
                        background: editingElemId === el.id ? '#FFF0F5' : '#fff',
                        display: 'flex', alignItems: 'center', gap: 6,
                      }}>
                        <span style={{ fontSize: 12 }}>{et?.icon || '📌'}</span>
                        <span style={{ fontSize: 10, fontWeight: 600, flex: 1 }}>{el.element_name || et?.label}</span>
                        <button onClick={e => { e.stopPropagation(); moveElement(el.id, -1); }} style={{ border:0,background:'none',fontSize:8,color:'#999',cursor:'pointer',padding:0 }} title="上移">▲</button>
                        <button onClick={e => { e.stopPropagation(); moveElement(el.id, 1); }} style={{ border:0,background:'none',fontSize:8,color:'#999',cursor:'pointer',padding:0 }} title="下移">▼</button>
                        <button onClick={e => { e.stopPropagation(); delElement(el.id); }} style={{ border:0,background:'none',fontSize:10,color:'#E53935',cursor:'pointer' }}>×</button>
                      </div>
                    );
                  })
                )}
                {/* 添加要素按钮 */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 8, paddingTop: 8, borderTop: '1px solid #eee' }}>
                  {ELEMENT_TYPES.map(et => (
                    <button key={et.type} onClick={() => addElement(et.type)}
                      style={{ padding:'3px 8px',borderRadius:99,border:'1px solid #e0e0e0',background:'#fff',cursor:'pointer',fontSize:9,display:'flex',alignItems:'center',gap:2 }}>
                      {et.icon} {et.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>}

        {/* 分隔条：中 ↔ 右 */}
        {!showFullPreview && <div
          onMouseDown={e => { e.preventDefault(); setDraggingSplit('right'); splitRef.current = { startX: e.clientX, startWidth: rightWidth }; }}
          style={{ width: 6, flexShrink: 0, cursor: 'col-resize', background: 'transparent', transition: 'background .15s', zIndex: 10 }}
          onMouseEnter={e => (e.currentTarget.style.background = '#FF69B4')}
          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
        />}

        {/* 右：属性面板 */}
        {!showFullPreview && <div style={{ width: rightWidth, minWidth: 240, flexShrink: 0, borderLeft: '1px solid #e0e0e0', background: '#fff', overflowY: 'auto', overflowX: 'auto' }}>
          {/* 选中角色立绘 → 显示立绘控制 */}
          {selectedChar && activeBlock ? (() => {
            const pos = (draftCharPos || activeBlock.charPositions || {})[selectedChar] || { x: 50, y: 65, s: 1 };
            const ca = charAssets.find(a => a.id === selectedChar);
            const updatePos = (p: {x:number;y:number;s:number}) => {
              if (!activeBlock) return;
              setDraftCharPos(null);
              const np = { ...(activeBlock.charPositions || {}), [selectedChar]: p };
              updateSceneBlock({ ...activeBlock, charPositions: np });
            };
            return (
              <div style={{ padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span style={{ fontSize: 13, fontWeight: 700 }}>🎨 立绘控制</span>
                  <button onClick={() => setSelectedChar(null)}
                    style={{ border: 0, background: 'none', cursor: 'pointer', fontSize: 14, color: '#999' }}>✕</button>
                </div>
                {ca && <div style={{ textAlign: 'center', marginBottom: 10 }}>
                  <img src={ca.url} style={{ maxWidth: '100%', maxHeight: 120, borderRadius: 8, border: '2px solid #FF69B4' }} alt="" />
                  <div style={{ fontSize: 10, color: '#999', marginTop: 4 }}>{ca.name}</div>
                </div>}
                <div className="fg"><label>水平 X: {pos.x.toFixed(1)}%</label>
                  <input type="range" min={0} max={100} step={0.1}
                    value={Math.round(pos.x * 10) / 10}
                    onChange={e => updatePos({ ...pos, x: parseFloat(e.target.value) })} />
                </div>
                <div className="fg"><label>垂直 Y: {pos.y.toFixed(1)}%</label>
                  <input type="range" min={0} max={100} step={0.1}
                    value={Math.round(pos.y * 10) / 10}
                    onChange={e => updatePos({ ...pos, y: parseFloat(e.target.value) })} />
                </div>
                <div className="fg">
                  <label>缩放 S: {pos.s.toFixed(1)}x</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button onClick={() => updatePos({ ...pos, s: Math.max(0.1, pos.s - 0.1) })}
                      style={{ width: 28, height: 28, borderRadius: 6, border: '1px solid #e0e0e0', background: '#fff', cursor: 'pointer', fontSize: 16, fontWeight: 600, lineHeight: 1, flexShrink: 0 }}>−</button>
                    <input type="number" min={0.1} max={4} step={0.1}
                      value={Math.round(pos.s * 10) / 10}
                      onChange={e => updatePos({ ...pos, s: parseFloat(e.target.value) || 0.1 })}
                      style={{ flex: 1, padding: '6px 8px', borderRadius: 6, border: '1px solid #e0e0e0', fontSize: 13, textAlign: 'center', fontFamily: 'monospace' }} />
                    <button onClick={() => updatePos({ ...pos, s: Math.min(4, pos.s + 0.1) })}
                      style={{ width: 28, height: 28, borderRadius: 6, border: '1px solid #e0e0e0', background: '#fff', cursor: 'pointer', fontSize: 16, fontWeight: 600, lineHeight: 1, flexShrink: 0 }}>+</button>
                  </div>
                </div>
                <div style={{ marginTop: 8 }}>
                  <div style={{ fontSize: 10, fontWeight: 600, color: '#999', marginBottom: 4 }}>预设位置</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 4 }}>
                    {[
                      { label: '← 左', x: 20, y: 65 }, { label: '中', x: 50, y: 65 }, { label: '→ 右', x: 80, y: 65 },
                      { label: '左下', x: 25, y: 85 }, { label: '中下', x: 50, y: 85 }, { label: '右下', x: 75, y: 85 },
                    ].map(p => (
                      <button key={p.label} onClick={() => updatePos({ x: p.x, y: p.y, s: pos.s })}
                        style={{ padding: '4px 6px', borderRadius: 6, border: '1px solid #e0e0e0', background: '#fff', cursor: 'pointer', fontSize: 10, fontWeight: 500 }}>
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div style={{ marginTop: 12 }}>
                  <button onClick={() => {
                    if (!activeBlock) return;
                    const np = { ...(activeBlock.charPositions || {}) }; delete np[selectedChar];
                    updateSceneBlock({ ...activeBlock, charPositions: np, characterAssetIds: (activeBlock.characterAssetIds || []).filter(id => id !== selectedChar) });
                    setSelectedChar(null);
                  }} style={{ width: '100%', padding: '6px', border: '1px solid #E53935', borderRadius: 6, background: '#fff', color: '#E53935', cursor: 'pointer', fontSize: 11, fontWeight: 600 }}>
                    🗑 移除此角色
                  </button>
                </div>
              </div>
            );
          })() : activeBlock && !editingElem ? (
            <div style={{ padding: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>🎬 {activeBlock.scene_name || '场景编辑'}</div>
              {/* Room 内部 Block 面包屑 */}
              {activeBlock.positionVariantId && (()=>{
                const v = (selectedScene?.variants||[]).find(x=>x.id===activeBlock.positionVariantId);
                const p = v ? (selectedScene?.positions||[]).find(x=>x.id===v.positionId) : null;
                const r = p ? (selectedScene?.rooms||[]).find(x=>x.id===p.roomId) : null;
                return (
                  <div style={{fontSize:9,color:'#7C3AED',marginBottom:8,padding:'4px 8px',background:'#F8F6FF',borderRadius:4}}>
                    🏠 {r?.name||'?'} › 📍 {p?.name||'?'} › 🔄 {v?.name||'?'}
                  </div>
                );
              })()}
              <div className="fg"><label>场景标识</label><input value={activeBlock.scene_id} onChange={e => updateSceneBlock({...activeBlock, scene_id: e.target.value})} /></div>
              <div className="fg"><label>场景名</label><input value={activeBlock.scene_name} onChange={e => updateSceneBlock({...activeBlock, scene_name: e.target.value})} /></div>
              <div className="fg"><label>地点</label><input value={activeBlock.location} onChange={e => updateSceneBlock({...activeBlock, location: e.target.value})} /></div>
              <div className="fg"><label>时段</label><input value={activeBlock.timeOfDay} onChange={e => updateSceneBlock({...activeBlock, timeOfDay: e.target.value})} /></div>
              <div className="fg"><label>天气</label><input value={activeBlock.weather||''} onChange={e => updateSceneBlock({...activeBlock, weather: e.target.value})} placeholder="如：晴朗、微雨、多云…" /></div>
              <div className="fg"><label>氛围</label><input value={activeBlock.mood} onChange={e => updateSceneBlock({...activeBlock, mood: e.target.value})} /></div>
              <div className="fg"><label>🎬 切场动效</label>
                <select value={activeBlock.transition || 'none'} onChange={e => {
                  const v = e.target.value as any;
                  updateSceneBlock({...activeBlock, transition: v});
                  if (v !== 'none') {
                    setPreviewTransition(`scene-t-${v}`);
                    setTimeout(() => setPreviewTransition(''), 600);
                  }
                }}>
                  {SCENE_TRANSITIONS.map(t => <option key={t.value} value={t.value}>{t.icon} {t.label}</option>)}
                </select>
              </div>
              <div className="fg"><label>🎵 BGM</label>
                <select value={activeBlock.musicAssetId || '__default__'} onChange={e => updateSceneBlock({...activeBlock, musicAssetId: e.target.value})}>
                  <option value="__default__">🔄 默认（继承）</option>
                  <option value="__none__">🔇 无（静音）</option>
                  {musicAssets.map(a => <option key={a.id} value={a.id}>🎵 {a.name}</option>)}
                </select>
              </div>
              <div className="fg"><label>🔊 音效</label>
                {musicAssets.length === 0 && sfxAssets.length === 0 && <span style={{fontSize:10,color:'#ccc'}}>素材库里还没有音频，先上传</span>}
                <div style={{display:'flex',flexWrap:'wrap',gap:4}}>
                  {(activeBlock.sfxAssetIds || []).map((sid, i) => {
                    const a = sfxAssets.find(x => x.id === sid);
                    return (
                      <span key={i} style={{fontSize:10,background:'#FFF0F5',padding:'2px 6px',borderRadius:99,display:'inline-flex',alignItems:'center',gap:4}}>
                        {a?.name || sid}
                        <button onClick={() => updateSceneBlock({...activeBlock, sfxAssetIds: (activeBlock.sfxAssetIds||[]).filter(x => x !== sid)})}
                          style={{border:0,background:'none',color:'#999',cursor:'pointer',fontSize:10}}>×</button>
                      </span>
                    );
                  })}
                  <select value="" onChange={e => { if(e.target.value) updateSceneBlock({...activeBlock, sfxAssetIds: [...(activeBlock.sfxAssetIds||[]), e.target.value]}); }}
                    style={{fontSize:10,padding:'2px 4px',border:'1px solid #e0e0e0',borderRadius:4,maxWidth:100}}>
                    <option value="">+音效</option>
                    {sfxAssets.filter(a => !(activeBlock.sfxAssetIds||[]).includes(a.id)).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>
              </div>
              {/* ── 随机分支 ── */}
              <div style={{ marginTop: 14, paddingTop: 12, borderTop: '2px solid #FFB347' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 10, fontWeight: 600, color: '#E8913A' }}>🎲 随机分支</span>
                  <button onClick={() => setShowBranchModal(true)}
                    style={{ padding:'3px 10px',borderRadius:99,border:'1px solid #FED7AA',background:'#FFF8F0',color:'#E8913A',fontSize:9,cursor:'pointer',fontWeight:600 }}>
                    {(activeBlock.branches||[]).length > 0 ? `编辑 (${(activeBlock.branches||[]).length}个分支)` : '编辑'}
                  </button>
                </div>
                {(activeBlock.branches||[]).length > 0 && (
                  <div style={{ marginTop: 4, fontSize:9,color:'#999' }}>
                    {(activeBlock.branches||[]).map((br,i) => {
                      const totalW = (activeBlock.branches||[]).reduce((s,b)=>s+b.weight,0);
                      return (
                        <span key={br.id} style={{marginRight:8}}>
                          #{i+1} {sceneBlocks.find(b=>(b.scene_id||b.id)===br.next_scene_id)?.scene_name||br.next_scene_id||'?'} ({Math.round(br.weight/totalW*100)}%)
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* completionAction */}
              {(
                <div style={{ marginTop:12,paddingTop:10,borderTop:'1px solid #eee', opacity: activeBlock.positionVariantId ? 1 : 0.55 }}>
                  <div style={{display:'flex',alignItems:'center',gap:6}}>
                    <label style={{fontSize:10,fontWeight:600,color:'#7C3AED'}}>🔄 Block 完成后</label>
                    {!activeBlock.positionVariantId && <span style={{fontSize:8,color:'#92400E',background:'#FEF3C7',padding:'1px 6px',borderRadius:4,fontWeight:600}}>Compat · Legacy</span>}
                  </div>
                  <select value={activeBlock.completionAction?.type||''} onChange={e=>{
                    const t=e.target.value;
                    const action:any = t==='hold'?{type:'hold'}:t==='next_block'?{type:'next_block',targetBlockId:''}:t==='choice_branch'?{type:'choice_branch',targetBlockId:''}:t==='random_branch'?{type:'random_branch',targetBlockId:''}:t==='return_position'?{type:'return_position'}:t==='leave_room'?{type:'leave_room'}:undefined;
                    updateSceneBlock({...activeBlock, completionAction:action});
                  }} style={{width:'100%',marginTop:4,padding:'4px',fontSize:10,border:'1px solid #e0e0e0',borderRadius:4}}>
                    <option value="">— 默认（停留）—</option>
                    <option value="hold">停留</option>
                    <option value="next_block">进入同 Position 另一个 Block</option>
                    <option value="choice_branch">选项出口（跨 Position 可）</option>
                    <option value="random_branch">随机分支出口（跨 Position 可）</option>
                    <option value="return_position">返回 Position（重选 Variant）</option>
                    <option value="leave_room">离开 Room</option>
                  </select>
                  {(activeBlock.completionAction?.type==='next_block'||activeBlock.completionAction?.type==='choice_branch'||activeBlock.completionAction?.type==='random_branch') && (
                    <select value={(activeBlock.completionAction as any).targetBlockId||''} onChange={e=>{
                      const t = activeBlock.completionAction!.type;
                      updateSceneBlock({...activeBlock, completionAction:{type:t, targetBlockId:e.target.value} as any});
                    }} style={{width:'100%',marginTop:4,padding:'4px',fontSize:10,border:'1px solid #e0e0e0',borderRadius:4}}>
                      <option value="">选目标 Block</option>
                      {(selectedScene?.sceneBlocks||[]).filter(b=>b.id!==activeBlock.id).filter(b=>{
                        // L1 block（无 positionVariantId）：target 也必须是 L1 block
                        if (!activeBlock.positionVariantId) return !b.positionVariantId;
                        // L4 block：target 必须是同 Position 的 L4 block
                        if (!b.positionVariantId) return false;
                        const v=(selectedScene?.variants||[]).find(x=>x.id===b.positionVariantId);
                        const av=(selectedScene?.variants||[]).find(x=>x.id===activeBlock.positionVariantId);
                        return v&&av&&v.positionId===av.positionId;
                      }).map(b=><option key={b.id} value={b.id}>{b.scene_name||b.scene_id||b.id}</option>)}
                    </select>
                  )}
                </div>
              )}
              <div style={{ marginTop: 12 }}>
                <button onClick={() => delSceneBlock(activeBlock.id)}
                  style={{ width:'100%',padding:'6px',border:'1px solid #E53935',borderRadius:6,background:'#fff',color:'#E53935',cursor:'pointer',fontSize:11,fontWeight:600 }}>🗑 删除此场景</button>
              </div>
            </div>
          ) : editingElem ? (
            <ElementEditor editingElem={editingElem} activeBlock={activeBlock} updateElement={updateElement} setEditingElemId={setEditingElemId} setShowStateMachineModal={setShowStateMachineModal} delElement={delElement} selectedScene={selectedScene} sceneBlocks={sceneBlocks} characters={characters} assets={assets} events={events} />
          ) : (
            <div style={{ padding: 14, overflowY: 'auto', maxHeight: 'calc(100vh - 180px)' }}>
              {/* ── RoomDefinitions ── */}

              {/* ── EventVariables ── */}
              {/* ── Room 设置 ── */}
              {selectedRoom && (
                <div style={{ marginBottom:8,padding:8,background:'#F0FDF4',border:'1px solid #86EFAC',borderRadius:8 }}>
                  <div style={{ fontSize:10,fontWeight:700,color:'#16A34A',marginBottom:6 }}>🏠 Room 设置</div>
                  <div className="fg">
                    <label>名称</label>
                    <input value={selectedRoom.name} onChange={e => {
                      const rs = (selectedScene?.rooms||[]).map(r => r.id===selectedRoom.id ? {...r, name:e.target.value} : r);
                      updateScene({...selectedScene!, rooms:rs});
                    }} />
                  </div>
                  <div className="fg">
                    <label>入口 Position</label>
                    <select value={selectedRoom.entryPositionId||''} onChange={e => {
                      const rs = (selectedScene?.rooms||[]).map(r => r.id===selectedRoom.id ? {...r, entryPositionId:e.target.value||undefined} : r);
                      updateScene({...selectedScene!, rooms:rs});
                    }}>
                      <option value="">— 选入口 —</option>
                      {(selectedScene?.positions||[]).filter(p=>p.roomId===selectedRoom.id).map(p=>(
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="fg">
                    <label>目标说明</label>
                    <input value={selectedRoom.objectiveText||''} onChange={e => {
                      const rs = (selectedScene?.rooms||[]).map(r => r.id===selectedRoom.id ? {...r, objectiveText:e.target.value} : r);
                      updateScene({...selectedScene!, rooms:rs});
                    }} placeholder="如：找回行李并与导游会合" />
                  </div>
                  {/* 变量定义 */}
                  <div style={{ marginTop:6 }}>
                    <label style={{ fontSize:9,fontWeight:600,color:'#666' }}>room_variables</label>
                    {((selectedRoom.variableDefinitions||[]).length===0) && <p style={{fontSize:9,color:'#ccc'}}>暂无变量</p>}
                    {(selectedRoom.variableDefinitions||[]).map((v,vi) => (
                      <div key={vi} style={{ display:'flex',gap:3,marginBottom:3,alignItems:'center' }}>
                        <input value={v.key} onChange={e=>{const rs=(selectedScene?.rooms||[]).map(r=>r.id===selectedRoom.id?{...r,variableDefinitions:(r.variableDefinitions||[]).map((x:any,i:number)=>i===vi?{...x,key:e.target.value}:x)}:r);updateScene({...selectedScene!,rooms:rs});}} placeholder="room_var_key" style={{flex:1,fontSize:9}} />
                        <select value={v.type} onChange={e=>{const newType=e.target.value;const reset:any={boolean:false,number:0,string:''};const rs=(selectedScene?.rooms||[]).map(r=>r.id===selectedRoom.id?{...r,variableDefinitions:(r.variableDefinitions||[]).map((x:any,i:number)=>i===vi?{...x,type:newType,initialValue:newType!==v.type?(reset[newType]??''):x.initialValue}:x)}:r);updateScene({...selectedScene!,rooms:rs});}} style={{fontSize:9}}>
                          <option value="boolean">boolean</option><option value="string">string</option><option value="number">number</option>
                        </select>
                        {v.type==='boolean'?(
                          <select value={String(v.initialValue)} onChange={e=>{const rs=(selectedScene?.rooms||[]).map(r=>r.id===selectedRoom.id?{...r,variableDefinitions:(r.variableDefinitions||[]).map((x:any,i:number)=>i===vi?{...x,initialValue:e.target.value==='true'}:x)}:r);updateScene({...selectedScene!,rooms:rs});}} style={{fontSize:9}}>
                            <option value="false">false</option><option value="true">true</option>
                          </select>
                        ):v.type==='number'?(
                          <input type="number" value={Number(v.initialValue)} onChange={e=>{const rs=(selectedScene?.rooms||[]).map(r=>r.id===selectedRoom.id?{...r,variableDefinitions:(r.variableDefinitions||[]).map((x:any,i:number)=>i===vi?{...x,initialValue:parseFloat(e.target.value)||0}:x)}:r);updateScene({...selectedScene!,rooms:rs});}} style={{width:60,fontSize:9}} />
                        ):(
                          <input value={String(v.initialValue)} onChange={e=>{const rs=(selectedScene?.rooms||[]).map(r=>r.id===selectedRoom.id?{...r,variableDefinitions:(r.variableDefinitions||[]).map((x:any,i:number)=>i===vi?{...x,initialValue:e.target.value}:x)}:r);updateScene({...selectedScene!,rooms:rs});}} style={{width:70,fontSize:9}} />
                        )}
                        <button onClick={()=>{const rs=(selectedScene?.rooms||[]).map(r=>r.id===selectedRoom.id?{...r,variableDefinitions:(r.variableDefinitions||[]).filter((_:any,i:number)=>i!==vi)}:r);updateScene({...selectedScene!,rooms:rs});}} style={{border:'none',background:'none',color:'#E53E3E',cursor:'pointer',fontSize:9}}>✕</button>
                      </div>
                    ))}
                    <button onClick={()=>{const rs=(selectedScene?.rooms||[]).map(r=>r.id===selectedRoom.id?{...r,variableDefinitions:[...(r.variableDefinitions||[]),{key:'',type:'boolean' as const,initialValue:false as any}]}:r);updateScene({...selectedScene!,rooms:rs});}} style={{padding:'2px 8px',fontSize:9,borderRadius:4,border:'1px dashed #86EFAC',background:'#fff',color:'#16A34A',cursor:'pointer'}}>+ 变量</button>
                  </div>
                  {/* Position 列表 */}
                  <div style={{ marginTop:8,paddingTop:6,borderTop:'1px solid #BBF7D0' }}>
                    <div style={{ display:'flex',alignItems:'center',gap:4,marginBottom:4 }}>
                      <label style={{ fontSize:9,fontWeight:600,color:'#666',flex:1 }}>📍 位置</label>
                      <button onClick={()=>{
                        const posId = idGen('pos');
                        const varId = idGen('var');
                        const ps = [...(selectedScene?.positions||[]), { id:posId, roomId:selectedRoom.id, name:'新位置', mapX:50, mapY:50 }];
                        const vs = [...(selectedScene?.variants||[]), { id:varId, positionId:posId, name:'默认', isDefault:true, entryBlockId:'' }];
                        updateScene({...selectedScene!, positions:ps, variants:vs});
                        setSelectedPositionId(posId);
                      }} style={{ border:'1px dashed #86EFAC',background:'#fff',color:'#16A34A',fontSize:8,borderRadius:4,cursor:'pointer',padding:'1px 6px' }}>+位置</button>
                    </div>
                    {(selectedScene?.positions||[]).filter(p=>p.roomId===selectedRoom.id).map(p=>(
                      <div key={p.id} onClick={()=>{setSelectedPositionId(p.id);setSelectedVariantId(null);}}
                        style={{ padding:'3px 6px',borderRadius:4,fontSize:9,cursor:'pointer',marginBottom:2,
                          background:selectedPositionId===p.id?'#ECFDF5':'#fff',border:selectedPositionId===p.id?'1.5px solid #86EFAC':'1px solid #e8e8e8',
                          display:'flex',alignItems:'center',gap:4 }}>
                        📍 {p.name}
                        <span style={{fontSize:7,color:'#999'}}>{selectedRoom.entryPositionId===p.id?'入口':''}</span>
                      </div>
                    ))}
                  </div>
                  <button onClick={()=>{
                    const roomId = selectedRoom.id;
                    const posIds = (selectedScene?.positions||[]).filter(p=>p.roomId===roomId).map(p=>p.id);
                    const variantIds = (selectedScene?.variants||[]).filter(v=>posIds.includes(v.positionId)).map(v=>v.id);
                    const affectedBlocks = (selectedScene?.sceneBlocks||[]).filter(b=>variantIds.includes(b.positionVariantId||'')).length;
                    const affectedNodes = (selectedScene?.mainFlowNodes||[]).filter((n:any)=>n.kind==='room'&&n.roomId===roomId).length;
                    if(!confirm(`删除 Room "${selectedRoom.name}"？\n\n将同时删除：\n· ${posIds.length} 个 Position\n· ${variantIds.length} 个 Variant\n· ${affectedBlocks} 个 SceneBlock\n· ${affectedNodes} 个主流程节点\n\n此操作不可撤销。`)) return;
                    updateScene({
                      ...selectedScene!,
                      rooms: (selectedScene?.rooms||[]).filter(r=>r.id!==roomId),
                      positions: (selectedScene?.positions||[]).filter(p=>p.roomId!==roomId),
                      variants: (selectedScene?.variants||[]).filter(v=>!posIds.includes(v.positionId)),
                      connections: (selectedScene?.connections||[]).filter(c=>c.roomId!==roomId),
                      sceneBlocks: (selectedScene?.sceneBlocks||[]).filter(b=>!variantIds.includes(b.positionVariantId||'')),
                      mainFlowNodes: (selectedScene?.mainFlowNodes||[]).filter((n:any)=>!(n.kind==='room'&&n.roomId===roomId)),
                    });
                    setSelectedRoomId(null); setSelectedPositionId(null); setSelectedVariantId(null); setActiveSceneId(null); setEditingElemId(null);
                  }} style={{ width:'100%',marginTop:6,padding:'4px',borderRadius:4,border:'1px solid #E53935',background:'#fff',color:'#E53935',fontSize:9,cursor:'pointer' }}>🗑 删除 Room</button>
                </div>
              )}
              {/* ── Position 设置 ── */}
              {selectedPos && (
                <div style={{ marginBottom:8,padding:8,background:'#F8F6FF',border:'1px solid #DDD6FE',borderRadius:8 }}>
                  <div style={{ fontSize:10,fontWeight:700,color:'#7C3AED',marginBottom:6,display:'flex',alignItems:'center',gap:4 }}>
                    <span style={{flex:1}}>📍 Position 设置</span>
                  </div>
                  <div className="fg"><label>名称</label><input value={selectedPos.name} onChange={e=>{const ps=(selectedScene?.positions||[]).map(p=>p.id===selectedPos.id?{...p,name:e.target.value}:p);updateScene({...selectedScene!,positions:ps});}} /></div>
                  <div className="fg" style={{display:'flex',alignItems:'center',gap:6}}>
                    <label>Room 入口</label>
                    <input type="checkbox" checked={selectedRoom?.entryPositionId===selectedPos.id} onChange={e=>{const rs=(selectedScene?.rooms||[]).map(r=>r.id===selectedPos.roomId?{...r,entryPositionId:e.target.checked?selectedPos.id:undefined}:r);updateScene({...selectedScene!,rooms:rs});}} />
                  </div>
                  {/* Position 解锁条件 */}
                  <div style={{marginTop:6}}>
                    <RoomConditionEditor
                      conditions={selectedPos.unlockConditions||[]}
                      variableDefinitions={selectedRoom?.variableDefinitions||[]}
                      label="🔒 进入条件"
                      onChange={(conds) => {
                        const ps = (selectedScene?.positions||[]).map(p=>p.id===selectedPos.id?{...p,unlockConditions:conds}:p);
                        updateScene({...selectedScene!, positions:ps});
                      }}
                    />
                  </div>
                  {/* Variant 列表 */}
                  <div style={{marginTop:8,paddingTop:6,borderTop:'1px solid #DDD6FE'}}>
                    <div style={{display:'flex',alignItems:'center',gap:4,marginBottom:4}}>
                      <span style={{fontSize:9,fontWeight:600,color:'#7C3AED',flex:1}}>🔄 Variant（状态）</span>
                      <button onClick={()=>{
                        const varId = idGen('var');
                        const vs = [...(selectedScene?.variants||[]), { id:varId, positionId:selectedPos.id, name:'新状态', isDefault:false, entryBlockId:'' }];
                        updateScene({...selectedScene!, variants:vs});
                      }} style={{border:'1px dashed #DDD6FE',background:'#fff',color:'#7C3AED',fontSize:8,borderRadius:4,cursor:'pointer',padding:'1px 6px'}}>+状态</button>
                    </div>
                    {(selectedScene?.variants||[]).filter(v=>v.positionId===selectedPos.id).map((v,i,arr)=>{
                      const isDefault = v.isDefault;
                      const blocks = (selectedScene?.sceneBlocks||[]).filter(b=>b.positionVariantId===v.id);
                      return (
                        <div key={v.id} onClick={()=>{setSelectedVariantId(v.id);}}
                          style={{padding:4,marginBottom:3,borderRadius:4,fontSize:9,cursor:'pointer',
                            background:selectedVariantId===v.id?'#F8F6FF':isDefault?'#FFFDF5':'#fff',
                            border:selectedVariantId===v.id?'1.5px solid #7C3AED':isDefault?'1px solid #FCD34D':'1px solid #e8e8e8'}}>
                          <div style={{display:'flex',alignItems:'center',gap:4}}>
                            <span style={{color:'#999',fontSize:7}}>#{i+1}</span>
                            <input value={v.name} onClick={e=>e.stopPropagation()} onChange={e=>{const vs=(selectedScene?.variants||[]).map(x=>x.id===v.id?{...x,name:e.target.value}:x);updateScene({...selectedScene!,variants:vs});}} style={{flex:1,fontSize:9,border:'none',background:'transparent',fontWeight:isDefault?600:400}} />
                            {isDefault?<span style={{fontSize:7,color:'#F59E0B',fontWeight:600}}>默认</span>:(
                              <button onClick={e=>{e.stopPropagation();const vs=(selectedScene?.variants||[]).map(x=>x.id===v.id?{...x,isDefault:true,conditions:[]}:x.positionId===selectedPos.id&&x.id!==v.id?{...x,isDefault:false}:x);updateScene({...selectedScene!,variants:vs});}}
                                style={{border:'none',background:'none',fontSize:7,color:'#999',cursor:'pointer'}}>设默认</button>
                            )}
                            {i>0&&<button onClick={e=>{e.stopPropagation();const vs=[...arr];[vs[i],vs[i-1]]=[vs[i-1],vs[i]];const all=(selectedScene?.variants||[]).map(x=>{const idx=vs.findIndex(q=>q.id===x.id);return idx>=0?vs[idx]:x});updateScene({...selectedScene!,variants:all});}} style={{border:'none',background:'none',fontSize:7,color:'#999',cursor:'pointer'}}>▲</button>}
                            {i<arr.length-1&&<button onClick={e=>{e.stopPropagation();const vs=[...arr];[vs[i],vs[i+1]]=[vs[i+1],vs[i]];const all=(selectedScene?.variants||[]).map(x=>{const idx=vs.findIndex(q=>q.id===x.id);return idx>=0?vs[idx]:x});updateScene({...selectedScene!,variants:all});}} style={{border:'none',background:'none',fontSize:7,color:'#999',cursor:'pointer'}}>▼</button>}
                            <button onClick={e=>{e.stopPropagation();
                              if(isDefault){alert('不能删除默认 Variant。请先将另一个 Variant 设为默认。');return;}
                              const vs=(selectedScene?.variants||[]).filter(x=>x.id!==v.id);
                              const bs=(selectedScene?.sceneBlocks||[]).filter(b=>b.positionVariantId!==v.id);
                              updateScene({...selectedScene!,variants:vs,sceneBlocks:bs});
                              if(selectedVariantId===v.id) setSelectedVariantId(null);
                            }} style={{border:'none',background:'none',fontSize:9,color:'#E53E3E',cursor:'pointer'}}>✕</button>
                          </div>
                          {!isDefault && (
                            (v.conditions||[]).length>0
                              ? <div style={{fontSize:7,color:'#999',marginTop:2}}>{(v.conditions||[]).map((c:any)=>`${c.key} ${c.operator} ${c.value}`).join(' AND ')}</div>
                              : <div style={{fontSize:7,color:'#E53E3E',marginTop:2}}>⚠ 无条件 — 运行时会跳过此状态</div>
                          )}
                          {blocks.length>0 && <div style={{fontSize:7,color:'#999',marginTop:1}}>
                            {blocks.map((b:any)=><div key={b.id} onClick={()=>{setActiveSceneId(b.id);setEditingElemId(null);}}
                              style={{cursor:'pointer',padding:'1px 4px',borderRadius:2,background:activeSceneId===b.id?'#EDE9FE':'transparent'}}>
                              🎬 {b.scene_name||'画面'} {v.entryBlockId===b.id?'(入口)':''}
                            </div>)}
                          </div>}
                        </div>
                      );
                    })}
                  </div>
                  {/* Variant 条件编辑（选中 Variant 时显示）*/}
                  {selectedVariant && (()=>{
                    const v = selectedVariant;
                    return (
                      <div style={{marginTop:6,padding:6,background:'#fff',borderRadius:4,border:'1px solid #E8E0F0'}}>
                        <RoomConditionEditor
                          conditions={v.conditions||[]}
                          variableDefinitions={selectedRoom?.variableDefinitions||[]}
                          label={`${v.name} 显示条件`}
                          onChange={(conds) => {
                            const vs = (selectedScene?.variants||[]).map(x=>x.id===v.id?{...x,conditions:conds}:x);
                            updateScene({...selectedScene!, variants:vs});
                          }}
                        />
                        <button onClick={()=>{
                          let eid = v.entryBlockId;
                          if (!eid) {
                            eid = idGen('scn');
                            const p = (selectedScene?.positions||[]).find(x=>x.id===v.positionId);
                            const eb = emptySceneBlock(0); eb.id = eid; eb.positionVariantId = v.id;
                            eb.scene_name = `${p?.name||'位置'} · ${v.name} · 入口画面`;
                            const vs = (selectedScene?.variants||[]).map(x=>x.id===v.id?{...x,entryBlockId:eid}:x);
                            updateScene({...selectedScene!, variants:vs, sceneBlocks:[...(selectedScene?.sceneBlocks||[]), eb]});
                          }
                          setActiveSceneId(eid); setEditingElemId(null);
                        }} style={{marginTop:4,width:'100%',padding:'4px',borderRadius:4,border:'1px solid #7C3AED',background:'#F8F6FF',color:'#7C3AED',fontSize:9,cursor:'pointer',fontWeight:600}}>
                          📝 {v.entryBlockId?'编辑入口 Block':'创建入口 Block'}
                        </button>
                      </div>
                    );
                  })()}
                  <button onClick={()=>{
                    const posId = selectedPos.id;
                    const varIds = (selectedScene?.variants||[]).filter(v=>v.positionId===posId).map(v=>v.id);
                    const blockCount = (selectedScene?.sceneBlocks||[]).filter(b=>varIds.includes(b.positionVariantId||'')).length;
                    if(!confirm(`删除 Position "${selectedPos.name}"？\n将删除 ${varIds.length} 个 Variant 和 ${blockCount} 个 Block。`)) return;
                    updateScene({
                      ...selectedScene!,
                      positions: (selectedScene?.positions||[]).filter(p=>p.id!==posId),
                      variants: (selectedScene?.variants||[]).filter(v=>!varIds.includes(v.id)),
                      sceneBlocks: (selectedScene?.sceneBlocks||[]).filter(b=>!varIds.includes(b.positionVariantId||'')),
                      connections: (selectedScene?.connections||[]).filter(c=>c.fromPositionId!==posId&&c.toPositionId!==posId),
                      rooms: (selectedScene?.rooms||[]).map(r=>r.entryPositionId===posId?{...r,entryPositionId:undefined}:r),
                    });
                    setSelectedPositionId(null); setSelectedVariantId(null); setActiveSceneId(null);
                  }} style={{width:'100%',marginTop:6,padding:'4px',borderRadius:4,border:'1px solid #E53935',background:'#fff',color:'#E53935',fontSize:9,cursor:'pointer'}}>🗑 删除 Position</button>
                </div>
              )}
              <CollapsibleSection title="📊 事件变量" count={(selectedScene?.eventVariables || []).length}>
                {(selectedScene?.eventVariables || []).length === 0 ? (
                  <p style={{ fontSize: 9, color: '#ccc', margin: '4px 0' }}>暂无变量。变量用于跟踪事件状态，供条件判断和动作规则使用。</p>
                ) : (
                  (selectedScene?.eventVariables || []).map((v, vi) => (
                    <div key={vi} style={{ display: 'flex', gap: 4, alignItems: 'center', marginBottom: 4 }}>
                      <input value={v.key} onChange={e => { const vars = [...(selectedScene!.eventVariables || [])]; vars[vi] = { ...v, key: e.target.value }; updateScene({ ...selectedScene!, eventVariables: vars }); }} placeholder="event_var_key" style={{ flex: 2, padding: '4px 6px', fontSize: 10, border: '1px solid #e0e0e0', borderRadius: 4 }} />
                      <select value={v.type} onChange={e => { const newType = e.target.value as any; const resetMap: Record<string, any> = { boolean: false, number: 0, string: '' }; const vars = [...(selectedScene!.eventVariables || [])]; vars[vi] = { ...v, type: newType, initialValue: newType !== v.type ? (resetMap[newType] ?? false) : v.initialValue }; updateScene({ ...selectedScene!, eventVariables: vars }); }} style={{ flex: 1, padding: '4px 2px', fontSize: 10, border: '1px solid #e0e0e0', borderRadius: 4 }}>
                        <option value="boolean">boolean</option>
                        <option value="string">string</option>
                        <option value="number">number</option>
                      </select>
                      {v.type === 'boolean' ? (
                        <select value={String(v.initialValue)} onChange={e => { const vars = [...(selectedScene!.eventVariables || [])]; vars[vi] = { ...v, initialValue: e.target.value === 'true' }; updateScene({ ...selectedScene!, eventVariables: vars }); }} style={{ flex: 1, padding: '4px 2px', fontSize: 10, border: '1px solid #e0e0e0', borderRadius: 4 }}>
                          <option value="false">false</option>
                          <option value="true">true</option>
                        </select>
                      ) : v.type === 'number' ? (
                        <input type="number" value={Number(v.initialValue)} onChange={e => { const vars = [...(selectedScene!.eventVariables || [])]; vars[vi] = { ...v, initialValue: parseFloat(e.target.value) || 0 }; updateScene({ ...selectedScene!, eventVariables: vars }); }} style={{ flex: 2, padding: '4px 6px', fontSize: 10, border: '1px solid #e0e0e0', borderRadius: 4 }} />
                      ) : (
                        <input value={String(v.initialValue)} onChange={e => { const vars = [...(selectedScene!.eventVariables || [])]; vars[vi] = { ...v, initialValue: e.target.value }; updateScene({ ...selectedScene!, eventVariables: vars }); }} style={{ flex: 2, padding: '4px 6px', fontSize: 10, border: '1px solid #e0e0e0', borderRadius: 4 }} />
                      )}
                      <button onClick={() => { const vars = [...(selectedScene!.eventVariables || [])]; vars.splice(vi, 1); updateScene({ ...selectedScene!, eventVariables: vars }); }} style={{ padding: '0 4px', fontSize: 9, color: '#E53E3E', border: 'none', background: 'none', cursor: 'pointer' }}>✕</button>
                    </div>
                  ))
                )}
                <button onClick={() => { const vars = [...(selectedScene?.eventVariables || []), { key: '', type: 'boolean' as const, initialValue: false }]; updateScene({ ...selectedScene!, eventVariables: vars }); }} style={{ padding: '4px 12px', fontSize: 10, borderRadius: 4, border: '1px dashed #DDD6FE', background: '#F8F6FF', color: '#7C3AED', cursor: 'pointer', marginTop: 4 }}>+ 添加变量</button>
              </CollapsibleSection>

              {/* ── 引用校验 ── */}
              {(() => {
                const vars = selectedScene?.eventVariables || [];
                const rules = selectedScene?.actionRules || [];
                const warnings: string[] = [];
                // 重复变量 key
                const varKeys = vars.map(v => v.key).filter(Boolean);
                const dupKeys = varKeys.filter((k, i) => varKeys.indexOf(k) !== i);
                if (dupKeys.length) warnings.push(`重复变量 key: ${[...new Set(dupKeys)].join(', ')}`);
                // 重复规则 ID
                const ruleIds = rules.map(r => r.id).filter(Boolean);
                const dupIds = ruleIds.filter((id, i) => ruleIds.indexOf(id) !== i);
                if (dupIds.length) warnings.push(`重复规则 ID: ${[...new Set(dupIds)].join(', ')}`);
                // 规则条件引用不存在的变量
                for (const r of rules) {
                  for (const c of (r.conditions || [])) {
                    if ((c.source === 'room_variable' || c.source === 'event_variable') && c.key && !varKeys.includes(c.key)) {
                      warnings.push(`规则 "${r.id}" 引用了不存在的变量: ${c.key}`);
                    }
                  }
                }
                // AI 配置引用不存在的规则
                for (const block of (selectedScene?.sceneBlocks || [])) {
                  for (const el of (block.elements || [])) {
                    const cfg = el.aiConfig;
                    if (!cfg) continue;
                    for (const aid of (cfg.allowedActionIds || [])) {
                      if (!ruleIds.includes(aid)) {
                        warnings.push(`元素 "${el.element_name || el.element_id || el.id}" allowedActionIds 引用了不存在的规则: ${aid}`);
                      }
                    }
                    for (const hint of (cfg.actionHints || [])) {
                      if (hint.id && !(cfg.allowedActionIds || []).includes(hint.id)) {
                        warnings.push(`元素 "${el.element_name || el.element_id || el.id}" actionHint "${hint.id}" 不在 allowedActionIds 中`);
                      }
                    }
                  }
                }
                if (!warnings.length) return null;
                return (
                  <div style={{ marginTop: 8, padding: 6, background: '#FFF5F5', border: '1px solid #FED7D7', borderRadius: 6 }}>
                    <div style={{ fontSize: 10, fontWeight: 600, color: '#C53030', marginBottom: 4 }}>⚠️ 校验警告</div>
                    {warnings.map((w, i) => <div key={i} style={{ fontSize: 9, color: '#E53E3E', marginBottom: 2 }}>• {w}</div>)}
                  </div>
                );
              })()}

              {/* ── ActionRules ── */}
              <CollapsibleSection title="⚡ 动作规则" count={(selectedScene?.actionRules || []).length}>
                {(() => {
                  const eventVars = selectedScene?.eventVariables || [];
                  const roomVars = (selectedScene?.rooms || []).flatMap((room: any) => room.variableDefinitions || []);
                  const slotKeys = Array.from(new Set(
                    (selectedScene?.sceneBlocks || []).flatMap((block: any) =>
                      (block.elements || []).flatMap((el: any) => el.aiConfig?.extractableSlots || [])
                    )
                  )).filter(Boolean);
                  const getVarType = (source: string, key: string) => {
                    if (source === 'room_variable') return roomVars.find((v: any) => v.key === key)?.type;
                    if (source === 'event_variable' || source === 'variable') return eventVars.find((v: any) => v.key === key)?.type;
                    return undefined;
                  };
                  const getDefaultValue = (type?: string) => type === 'boolean' ? false : type === 'number' ? 0 : '';
                  return (
                    <>
                {(selectedScene?.actionRules || []).length === 0 ? (
                  <p style={{ fontSize: 9, color: '#ccc', margin: '4px 0' }}>暂无规则。动作规则定义条件→效果，由引擎自动评估触发。</p>
                ) : (
                  (selectedScene?.actionRules || []).map((rule, ri) => (
                    <div key={ri} style={{ padding: 8, marginBottom: 8, border: '1px solid #E8E0F0', borderRadius: 8, background: '#FDFBFF' }}>
                      <div style={{ display: 'flex', gap: 4, alignItems: 'center', marginBottom: 6 }}>
                        <input value={rule.id} onChange={e => { const rs = [...(selectedScene!.actionRules || [])]; rs[ri] = { ...rule, id: e.target.value }; updateScene({ ...selectedScene!, actionRules: rs }); }} placeholder="规则 ID" style={{ flex: 2, padding: '4px 6px', fontSize: 10, border: '1px solid #e0e0e0', borderRadius: 4, fontWeight: 600 }} />
                        <select multiple value={rule.allowedSpeakerIds || []} onChange={e => { const opts = Array.from(e.target.selectedOptions, o => o.value); const rs = [...(selectedScene!.actionRules || [])]; rs[ri] = { ...rule, allowedSpeakerIds: opts }; updateScene({ ...selectedScene!, actionRules: rs }); }} style={{ flex: 2, padding: '4px', fontSize: 9, border: '1px solid #e0e0e0', borderRadius: 4, maxHeight: 60 }} title="说话人限制（可多选）">
                          <option value="">(不限)</option>
                          {characters.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 2, fontSize: 9, whiteSpace: 'nowrap' }}>
                          <input type="checkbox" checked={rule.once} onChange={e => { const rs = [...(selectedScene!.actionRules || [])]; rs[ri] = { ...rule, once: e.target.checked }; updateScene({ ...selectedScene!, actionRules: rs }); }} /> 一次
                        </label>
                      </div>
                      {/* conditions */}
                      <div style={{ marginBottom: 4 }}>
                        <span style={{ fontSize: 9, fontWeight: 600, color: '#999' }}>条件 (全部满足才触发)</span>
                        {(rule.conditions || []).map((cond, ci) => (
                          <div key={ci} style={{ display: 'flex', gap: 3, alignItems: 'center', marginTop: 2 }}>
                            <select value={cond.source} onChange={e => { const nextSource = e.target.value as any; const fallbackKey = nextSource === 'room_variable' ? (roomVars[0]?.key || '') : nextSource === 'slot' ? '' : (eventVars[0]?.key || ''); const fallbackType = getVarType(nextSource, fallbackKey); const rs = [...(selectedScene!.actionRules || [])]; const cs = [...(rs[ri].conditions || [])]; cs[ci] = { ...cond, source: nextSource, key: fallbackKey, value: nextSource === 'slot' ? '' : getDefaultValue(fallbackType) }; rs[ri] = { ...rule, conditions: cs }; updateScene({ ...selectedScene!, actionRules: rs }); }} style={{ flex: 1, padding: '3px 2px', fontSize: 9, border: '1px solid #e0e0e0', borderRadius: 3 }}>
                              <option value="slot">slot</option>
                              <option value="event_variable">event_variable</option>
                              <option value="room_variable">room_variable</option>
                            </select>
                            {cond.source === 'slot' ? (
                              <select value={String(cond.key)} onChange={e => { const rs = [...(selectedScene!.actionRules || [])]; const cs = [...(rs[ri].conditions || [])]; cs[ci] = { ...cond, key: e.target.value }; rs[ri] = { ...rule, conditions: cs }; updateScene({ ...selectedScene!, actionRules: rs }); }} style={{ flex: 1, padding: '3px 2px', fontSize: 9, border: '1px solid #e0e0e0', borderRadius: 3 }}>
                                <option value="">slot_key</option>
                                {slotKeys.map((slotKey: string) => <option key={`slot:${slotKey}`} value={slotKey}>{slotKey}</option>)}
                              </select>
                            ) : (
                              <select value={String(cond.key)} onChange={e => { const nextKey = e.target.value; const nextType = getVarType(cond.source, nextKey); const rs = [...(selectedScene!.actionRules || [])]; const cs = [...(rs[ri].conditions || [])]; cs[ci] = { ...cond, key: nextKey, value: getDefaultValue(nextType) }; rs[ri] = { ...rule, conditions: cs }; updateScene({ ...selectedScene!, actionRules: rs }); }} style={{ flex: 1, padding: '3px 2px', fontSize: 9, border: '1px solid #e0e0e0', borderRadius: 3 }}>
                                <option value="">{cond.source === 'room_variable' ? 'room_var' : 'event_var'}</option>
                                {(cond.source === 'room_variable' ? roomVars : eventVars).map((v: any) => <option key={`${cond.source}:${v.key}`} value={v.key}>{v.key}</option>)}
                              </select>
                            )}
                            <select value={String(cond.operator)} onChange={e => { const rs = [...(selectedScene!.actionRules || [])]; const cs = [...(rs[ri].conditions || [])]; cs[ci] = { ...cond, operator: e.target.value }; rs[ri] = { ...rule, conditions: cs }; updateScene({ ...selectedScene!, actionRules: rs }); }} style={{ flex: 1, padding: '3px 2px', fontSize: 9, border: '1px solid #e0e0e0', borderRadius: 3 }}>
                              <option value="equals">equals</option>
                            </select>
                            <input value={typeof cond.value === 'boolean' ? String(cond.value) : String(cond.value || '')} onChange={e => { const rs = [...(selectedScene!.actionRules || [])]; const cs = [...(rs[ri].conditions || [])]; let val: any = e.target.value; if (val === 'true') val = true; else if (val === 'false') val = false; cs[ci] = { ...cond, value: val }; rs[ri] = { ...rule, conditions: cs }; updateScene({ ...selectedScene!, actionRules: rs }); }} placeholder="value" style={{ flex: 1, padding: '3px 4px', fontSize: 9, border: '1px solid #e0e0e0', borderRadius: 3 }} />
                            <button onClick={() => { const rs = [...(selectedScene!.actionRules || [])]; const cs = [...(rs[ri].conditions || [])]; cs.splice(ci, 1); rs[ri] = { ...rule, conditions: cs }; updateScene({ ...selectedScene!, actionRules: rs }); }} style={{ padding: '0 2px', fontSize: 9, color: '#E53E3E', border: 'none', background: 'none', cursor: 'pointer' }}>✕</button>
                          </div>
                        ))}
                        <button onClick={() => { const rs = [...(selectedScene!.actionRules || [])]; const cs = [...(rs[ri].conditions || []), { source: 'slot' as const, key: '', operator: 'equals', value: '' }]; rs[ri] = { ...rule, conditions: cs }; updateScene({ ...selectedScene!, actionRules: rs }); }} style={{ padding: '2px 6px', fontSize: 8, borderRadius: 3, border: '1px dashed #DDD6FE', background: '#fff', color: '#7C3AED', cursor: 'pointer', marginTop: 2 }}>+ 条件</button>
                      </div>
                      {/* effects */}
                      <div style={{ marginBottom: 4 }}>
                        <span style={{ fontSize: 9, fontWeight: 600, color: '#999' }}>效果</span>
                        {(rule.effects || []).map((eff, ei) => (
                          <div key={ei} style={{ display: 'flex', gap: 3, alignItems: 'center', marginTop: 2 }}>
                            <select value={eff.type} onChange={e => { const rs = [...(selectedScene!.actionRules || [])]; const es = [...(rs[ri].effects || [])]; es[ei] = { ...eff, type: e.target.value as any }; rs[ri] = { ...rule, effects: es }; updateScene({ ...selectedScene!, actionRules: rs }); }} style={{ flex: 1, padding: '3px 2px', fontSize: 9, border: '1px solid #e0e0e0', borderRadius: 3 }}>
                              <option value="set_variable">set_variable</option>
                              <option value="unlock_scene">unlock_scene</option>
                            </select>
                            {eff.type === 'set_variable' ? (
                              <>
                                <select value={eff.scope || 'event'} onChange={e => { const nextScope = e.target.value as any; const fallbackKey = nextScope === 'room' ? (roomVars[0]?.key || '') : (eventVars[0]?.key || ''); const rs = [...(selectedScene!.actionRules || [])]; const es = [...(rs[ri].effects || [])]; es[ei] = { ...eff, scope: nextScope, key: fallbackKey }; rs[ri] = { ...rule, effects: es }; updateScene({ ...selectedScene!, actionRules: rs }); }} style={{ flex: 1, padding: '3px 2px', fontSize: 9, border: '1px solid #e0e0e0', borderRadius: 3 }}>
                                  <option value="event">event</option>
                                  <option value="room">room</option>
                                </select>
                                <select value={eff.key || ''} onChange={e => { const rs = [...(selectedScene!.actionRules || [])]; const es = [...(rs[ri].effects || [])]; es[ei] = { ...eff, key: e.target.value }; rs[ri] = { ...rule, effects: es }; updateScene({ ...selectedScene!, actionRules: rs }); }} style={{ flex: 1, padding: '3px 2px', fontSize: 9, border: '1px solid #e0e0e0', borderRadius: 3 }}>
                                  <option value="">{(eff.scope || 'event') === 'room' ? 'room_var' : 'event_var'}</option>
                                  {((eff.scope || 'event') === 'room' ? roomVars : eventVars).map((v: any) => <option key={`${eff.scope || 'event'}:${v.key}`} value={v.key}>{v.key}</option>)}
                                </select>
                                <input value={typeof eff.value === 'boolean' ? String(eff.value) : String(eff.value || '')} onChange={e2 => { const rs = [...(selectedScene!.actionRules || [])]; const es = [...(rs[ri].effects || [])]; let val: any = e2.target.value; if (val === 'true') val = true; else if (val === 'false') val = false; es[ei] = { ...eff, value: val }; rs[ri] = { ...rule, effects: es }; updateScene({ ...selectedScene!, actionRules: rs }); }} placeholder="value" style={{ flex: 1, padding: '3px 4px', fontSize: 9, border: '1px solid #e0e0e0', borderRadius: 3 }} />
                              </>
                            ) : (
                              <select value={eff.targetSceneId || ''} onChange={e => { const rs = [...(selectedScene!.actionRules || [])]; const es = [...(rs[ri].effects || [])]; es[ei] = { ...eff, targetSceneId: e.target.value }; rs[ri] = { ...rule, effects: es }; updateScene({ ...selectedScene!, actionRules: rs }); }} style={{ flex: 2, padding: '3px 2px', fontSize: 9, border: '1px solid #e0e0e0', borderRadius: 3 }}>
                                <option value="">(选择 scene_id)</option>
                                {sceneBlocks.filter(b => b.scene_id).map(b => <option key={b.id} value={b.scene_id}>{b.scene_name || b.scene_id}</option>)}
                              </select>
                            )}
                            <button onClick={() => { const rs = [...(selectedScene!.actionRules || [])]; const es = [...(rs[ri].effects || [])]; es.splice(ei, 1); rs[ri] = { ...rule, effects: es }; updateScene({ ...selectedScene!, actionRules: rs }); }} style={{ padding: '0 2px', fontSize: 9, color: '#E53E3E', border: 'none', background: 'none', cursor: 'pointer' }}>✕</button>
                          </div>
                        ))}
                        <button onClick={() => { const rs = [...(selectedScene!.actionRules || [])]; const es = [...(rs[ri].effects || []), { type: 'set_variable' as const, scope: 'event' as const, key: eventVars[0]?.key || '', value: '' }]; rs[ri] = { ...rule, effects: es }; updateScene({ ...selectedScene!, actionRules: rs }); }} style={{ padding: '2px 6px', fontSize: 8, borderRadius: 3, border: '1px dashed #DDD6FE', background: '#fff', color: '#7C3AED', cursor: 'pointer', marginTop: 2 }}>+ 效果</button>
                      </div>
                      {/* clue lines */}
                      <div>
                        <span style={{ fontSize: 9, fontWeight: 600, color: '#999' }}>线索反馈台词</span>
                        <input value={rule.clueLineEn ?? rule.successLineEn ?? ''} onChange={e => { const rs = [...(selectedScene!.actionRules || [])]; rs[ri] = { ...rule, clueLineEn: e.target.value, successLineEn: e.target.value }; updateScene({ ...selectedScene!, actionRules: rs }); }} placeholder="EN clue line…" style={{ width: '100%', padding: '3px 6px', fontSize: 9, border: '1px solid #e0e0e0', borderRadius: 4, marginTop: 2 }} />
                        <input value={rule.clueLineZh ?? rule.successLineZh ?? ''} onChange={e => { const rs = [...(selectedScene!.actionRules || [])]; rs[ri] = { ...rule, clueLineZh: e.target.value, successLineZh: e.target.value }; updateScene({ ...selectedScene!, actionRules: rs }); }} placeholder="ZH clue line…" style={{ width: '100%', padding: '3px 6px', fontSize: 9, border: '1px solid #e0e0e0', borderRadius: 4, marginTop: 2 }} />
                      </div>
                      <button onClick={() => { const rs = [...(selectedScene!.actionRules || [])]; rs.splice(ri, 1); updateScene({ ...selectedScene!, actionRules: rs }); }} style={{ padding: '4px', fontSize: 9, borderRadius: 4, border: '1px solid #FECACA', background: '#FFF5F5', color: '#E53E3E', cursor: 'pointer', marginTop: 4, width: '100%' }}>🗑 删除规则</button>
                    </div>
                  ))
                )}
                <button onClick={() => { const rs = [...(selectedScene?.actionRules || []), { id: '', conditions: [], effects: [], once: false, clueLineEn: '', clueLineZh: '', successLineEn: '', successLineZh: '' }]; updateScene({ ...selectedScene!, actionRules: rs }); }} style={{ padding: '4px 12px', fontSize: 10, borderRadius: 4, border: '1px dashed #DDD6FE', background: '#F8F6FF', color: '#7C3AED', cursor: 'pointer', marginTop: 4 }}>+ 添加规则</button>
                    </>
                  );
                })()}
              </CollapsibleSection>
            </div>
          )}
        </div>}

        {/* 状态机编辑弹窗 */}
        {showStateMachineModal && editingElem && (
          <StateMachineModal
            element={editingElem}
            onClose={() => setShowStateMachineModal(false)}
            onUpdate={(updated) => { updateElement(updated); }}
          />
        )}
        {/* 随机分支编辑弹窗 */}
        {/* 主流程画布弹窗 */}
        {showMainFlowGraph && (
          <MainFlowGraphModal
            mainFlowNodes={selectedScene?.mainFlowNodes||[]}
            sceneBlocks={selectedScene?.sceneBlocks||[]}
            rooms={selectedScene?.rooms||[]}
            onUpdateNodes={(ns) => updateScene({...selectedScene!, mainFlowNodes:ns})}
            onSelectBlock={(id) => { setActiveSceneId(id); setEditingElemId(null); }}
            onSelectRoom={(id) => { setSelectedRoomId(id); setActiveSceneId(null); setEditingElemId(null); }}
            onClose={() => setShowMainFlowGraph(false)}
          />
        )}
        {/* Position 连接画布弹窗 */}
        {showPositionGraph && selectedRoom && (
          <RoomPositionGraphModal
            roomId={selectedRoom.id}
            positions={selectedScene?.positions||[]}
            connections={selectedScene?.connections||[]}
            sceneBlocks={selectedScene?.sceneBlocks||[]}
            selectedPositionId={selectedPositionId}
            variableDefinitions={selectedRoom?.variableDefinitions||[]}
            onSelectPosition={(id) => setSelectedPositionId(id)}
            onUpdatePositions={(ps) => updateScene({...selectedScene!, positions:ps})}
            onUpdateConnections={(cs) => updateScene({...selectedScene!, connections:cs})}
            onClose={() => setShowPositionGraph(false)}
          />
        )}
        {showBranchModal && activeBlock && (
          <BranchModal
            block={activeBlock}
            sceneBlocks={sceneBlocks}
            onClose={() => setShowBranchModal(false)}
            onUpdate={(updated) => { updateSceneBlock(updated); }}
          />
        )}
      </div>
    );

    if (showFullPreview) {
      return (
        <div style={{position:'fixed',inset:0,zIndex:1000,background:'rgba(0,0,0,.85)',display:'flex',alignItems:'center',justifyContent:'center'}}
          onClick={() => setShowFullPreview(false)}>
          <div onClick={e => e.stopPropagation()} style={{width:620,maxWidth:'95vw',height:'90vh',borderRadius:12,overflow:'hidden',display:'flex',flexDirection:'column',background:'#fff',boxShadow:'0 4px 20px rgba(0,0,0,.15)'}}>
            {inner}
          </div>
        </div>
      );
    }
    return inner;
  }

  // ====== 事件列表 ======
  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 24 }}>
      <h3 style={{ fontSize: 15, color: '#333', marginBottom: 6 }}>🎬 场景导演</h3>
      <p style={{ fontSize: 12, color: '#999', marginBottom: 16 }}>选择事件 → 建场景流程 → 配要素节点</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
        {events.map(ev => {
          const scene = scenes.find(s => s.eventId === ev.id);
          const blockCount = (scene?.sceneBlocks || []).length;
          const firstBlockBgId = scene?.sceneBlocks?.[0]?.backgroundAssetId;
          const coverBgId = scene?.backgroundAssetId || firstBlockBgId;
          const coverBg = bgAssets.find(a => a.id === coverBgId);
          return (
            <div key={ev.id} onClick={() => { setSelectedEventId(ev.id); setActiveSceneId(null); setEditingElemId(null); dl.reset(); }} style={{
              borderRadius: 14, overflow: 'hidden', cursor: 'pointer', border: '1px solid #e0e0e0', background: '#fff',
              boxShadow: '0 1px 4px rgba(0,0,0,.05)', transition: 'box-shadow .15s',
            }}
            onMouseEnter={e => (e.currentTarget.style.boxShadow = '0 6px 20px rgba(255,105,180,.15)')}
            onMouseLeave={e => (e.currentTarget.style.boxShadow = '0 1px 4px rgba(0,0,0,.05)')}>
              <div style={{ height: 90, background: coverBg?.url ? `url(${coverBg.url}) center/cover` : 'linear-gradient(135deg,#FFD1E3,#FFE4EC)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span style={{ fontSize: 28 }}>🎬</span>
                {blockCount > 0 && <span style={{ position: 'absolute', bottom: 6, right: 8, background: 'rgba(0,0,0,.5)', color: '#fff', fontSize: 10, padding: '2px 8px', borderRadius: 99 }}>{blockCount} 场景</span>}
              </div>
              <div style={{ padding: 12 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#333' }}>{ev.name}</div>
                <div style={{ fontSize: 11, color: '#999', marginTop: 2 }}>{blockCount > 0 ? `${blockCount} 个场景块` : '点击编排'}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});

export const SceneDirector = React.memo<Props>((props) => (
  <SceneDirectorProvider scenes={props.scenes} onChange={props.onChange}>
    <SceneDirectorInner {...props} />
  </SceneDirectorProvider>
));
