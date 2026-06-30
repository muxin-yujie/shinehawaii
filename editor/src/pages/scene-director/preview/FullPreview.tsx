// scene-director/preview/FullPreview.tsx
// 从 SceneDirector.tsx 的 if(showFullPreview) 早 return 块 (原 351–948) 抽出。
// body(派生 const 352–367 + JSX 370–946)字节照搬,含那坨 <style> CSS。
// 三个全屏预览独占的 UI state(darkTheme/collectedWords/showOverlay)搬进组件内部;
// stage box 用内部 useStageBox();bgAssets/charAssets 从 assets 内部派生。
// 其余从 props 喂入(14 个来自 preview controller + 7 个来自主组件 props)。
// ⚠️ import 路径按你的层级调整(shared 那条尤其长,建议配 alias)。
import React, { useState } from 'react';
import type { Character, ScenePrompt, SceneBlock } from '../../../data/types';
import { useStageBox } from './useStageBox';
import { useSceneTransition } from './useSceneTransition';
import type { DialoguePreview } from './useDialoguePreview';
import { JournalTabs } from '../components/JournalTabs';
import { DictOverlayContent } from '../components/DictOverlayContent';
import { filterVisibleElements, canNavigateRoom } from '../../../../../shared/roomRuntime.js';
import { spriteHeightPx } from '@shared/stageLayout.js';
import { stripStars } from '@shared/dialogueRuntime.js';
import { DictionaryHighlight } from '../../../components/DictionaryHighlight';
import { generateMonologue, generateNarrationAi } from '../../../data/ai-generate';
import { REWARD_TYPES } from '../model/constants';

export const FullPreview: React.FC<{
  dl: DialoguePreview;
  previewBlockIdx: number;
  setPreviewBlockIdx: React.Dispatch<React.SetStateAction<number>>;
  previewElemIdx: number;
  setPreviewElemIdx: React.Dispatch<React.SetStateAction<number>>;
  currentStateIdx: number;
  turnCount: number;
  aiNarration: any;
  setAiNarration: React.Dispatch<React.SetStateAction<any>>;
  visibleByBlock: Map<string, any[]>;
  setShowFullPreview: React.Dispatch<React.SetStateAction<boolean>>;
  fullPreviewAdvance: () => void;
  handleTurnComplete: (elem: any) => void;
  handlePhraseDone: () => void;
  characters: Character[];
  assets: { id: string; name: string; type: string; url: string }[];
  events: { id: string; name: string; description?: string; day?: string; timeSlot?: string; type?: string; pointId?: string; zoneId?: string }[];
  dictionary: { id: string; word: string; translation: string; explanation: string; source: string; phonetic?: string; audio?: string; tags?: string[]; type?: 'culture' | 'travel'; category?: string; npcIds?: string[]; bonusHint?: string }[];
  locations: { id: string; name: string; zoneId?: string }[];
  selectedScene: ScenePrompt | null;
  sceneBlocks: SceneBlock[];
}> = (props) => {
  const {
    dl, previewBlockIdx, setPreviewBlockIdx, previewElemIdx, setPreviewElemIdx,
    currentStateIdx, turnCount, aiNarration, setAiNarration, visibleByBlock,
    setShowFullPreview, fullPreviewAdvance, handleTurnComplete, handlePhraseDone,
    characters, assets, events, dictionary, locations, selectedScene, sceneBlocks,
  } = props;
  const [darkTheme, setDarkTheme] = useState(() => { const h = new Date().getHours(); return h < 6 || h >= 18; });
  const [previewLoading, setPreviewLoading] = useState(false);
  const sceneTransition = useSceneTransition(true, previewBlockIdx, sceneBlocks);
  const [collectedWords, setCollectedWords] = useState<Set<string>>(new Set());
  const [showOverlay, setShowOverlay] = useState<'journal'|'dictionary'|null>(null);
  const { ref: fullSceneCbRef, w: fullStageW, h: fullStageH } = useStageBox();
  const bgAssets = assets.filter(a => (a.type === 'background' || a.type === 'cg') && a.url);
  const charAssets = assets.filter(a => a.type === 'character' && a.url);
  // ── Room 模式：使用 flowSnapshot 决定当前 Block，否则用旧逻辑 ──
  const isInRoom = dl.flowSnap?.currentRoomId != null;
  const block = isInRoom
    ? (sceneBlocks.find(b => b.id === dl.flowSnap.currentBlockId) || sceneBlocks[previewBlockIdx])
    : sceneBlocks[previewBlockIdx];
  const previewRoomState = {
    variables: {
      ...(dl.eventState?.variables || {}),
      ...(dl.flowSnap?.roomVariables || {}),
    },
    roomVariables: dl.flowSnap?.roomVariables || {},
    eventVariables: dl.eventState?.variables || {},
  };
  const roomElems = isInRoom && block
    ? filterVisibleElements(block.elements || [], previewRoomState)
    : null;
  const elem = isInRoom
    ? (roomElems || [])[previewElemIdx] || null
    : (block ? (visibleByBlock.get(block.id) || [])[previewElemIdx] : null);
  const bgUrl = bgAssets.find(a => a.id === (elem?.backgroundAssetId || block?.backgroundAssetId))?.url;
  const chars = elem?.characterAssetIds || block?.characterAssetIds || [];
  const chPos = block?.charPositions || {};
  const evName2 = events.find(ev => ev.id === selectedScene?.eventId);
  const evDesc = evName2?.description || '';

    return (
      <>
      <style>{`
/* ═══ v18j Design Tokens ═══ */
.v18-root{--pink:#EC4899;--pink-soft:#F472B6;--pink-deep:#DB2777;--pink-tint:rgba(236,72,153,0.06);--pink-line:rgba(236,72,153,0.16);
  --gold:#C08A2D;--gold-soft:#D4A853;--gold-light:#E8C87A;--gold-tint:rgba(192,138,45,0.07);--gold-line:rgba(192,138,45,0.18);
  --coral:#E85C4A;--turquoise:#1FA99A;--turquoise-line:rgba(31,169,154,0.20);
  --canvas:#FBF1E9;--surface:rgba(255,253,250,0.78);--surface-2:#FFFCF8;--surface-raised:rgba(255,252,247,0.97);
  --text:#43222F;--text-mid:#6A3F4D;--text-muted:#8A5F6A;--text-faint:#A8838E;
  --line:rgba(150,110,95,0.14);--line-strong:rgba(150,110,95,0.22);
  --r-xs:6px;--r-sm:10px;--r-md:14px;--r-lg:20px;--r-xl:26px;--r-pill:999px;
  --s1:4px;--s2:8px;--s3:12px;--s4:16px;--s5:20px;--s6:24px;--s7:32px;
  --e1:0 1px 2px rgba(74,40,50,0.05),0 1px 3px rgba(74,40,50,0.05);
  --e2:0 2px 6px rgba(74,40,50,0.06),0 8px 18px rgba(74,40,50,0.05);
  --ease:cubic-bezier(0.4,0,0.2,1);--spring:cubic-bezier(0.34,1.56,0.64,1);
  --glow-pink:0 4px 14px rgba(236,72,153,0.28);
  --f-display:'Playfair Display',serif;--f-quote:'Cormorant Garamond',serif;
  --f-mono:'Barlow Condensed',sans-serif;--f-serif-sc:'Noto Serif SC',serif;
  font-family:'Noto Sans SC','Helvetica Neue',sans-serif;font-weight:300;
}

/* ═══ Layout ═══ */
.v18-app{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;overflow:hidden;
  background:radial-gradient(120% 80% at 82% -8%,rgba(255,209,150,0.20) 0%,transparent 42%),
    radial-gradient(110% 90% at 0% 110%,rgba(255,182,210,0.16) 0%,transparent 46%),var(--canvas);}
.v18-hud{height:54px;padding:0 var(--s6);display:flex;align-items:center;flex-shrink:0;z-index:20;
  background:linear-gradient(120deg,#F25BA0 0%,#EC4899 55%,#DB2777 100%);color:#fff;
  box-shadow:0 4px 18px rgba(219,39,119,0.22);position:relative;overflow:hidden;}
.v18-hud::after{content:'';position:absolute;inset:0;pointer-events:none;
  background:linear-gradient(90deg,transparent 0%,rgba(255,255,255,0.07) 40%,rgba(255,255,255,0.14) 50%,rgba(255,255,255,0.07) 60%,transparent 100%);
  background-size:200% 100%;animation:shimmer 6s ease-in-out infinite;}
@keyframes shimmer{0%{background-position:-200% center}100%{background-position:200% center}}
.v18-hud-left{display:flex;align-items:center;gap:var(--s3);z-index:1}
.v18-hud-flower{font-size:19px;filter:drop-shadow(0 1px 2px rgba(150,20,70,0.3))}
.v18-hud-title{font-family:var(--f-display);font-size:15px;font-weight:700;letter-spacing:0.04em;font-style:italic}
.v18-hud-sub{font-size:9px;opacity:0.72;letter-spacing:0.22em;font-family:var(--f-mono);font-weight:600;text-transform:uppercase}
.v18-hud-right{margin-left:auto;display:flex;align-items:center;gap:var(--s2);z-index:1}
.v18-hud-btn{display:flex;align-items:center;gap:6px;padding:6px 13px;border-radius:var(--r-pill);
  border:1px solid rgba(255,255,255,0.22);cursor:pointer;background:rgba(255,255,255,0.14);color:#fff;
  font-family:var(--f-mono);font-size:11px;font-weight:600;letter-spacing:0.04em;
  transition:background 0.2s var(--ease),transform 0.2s var(--ease);}
.v18-hud-btn:hover{background:rgba(255,255,255,0.26);transform:translateY(-1px)}

/* ═══ Main Grid — integrated stage shell ═══ */
.v18-main{flex:1;display:grid;grid-template-columns:236px minmax(0,1fr) 70px;gap:6px;padding:6px 8px;min-height:0;overflow:hidden;
  background:
    radial-gradient(900px 520px at 55% 48%,rgba(255,255,255,0.26),transparent 62%),
    linear-gradient(180deg,rgba(255,249,243,0.78),rgba(255,240,232,0.70));}

/* ═══ Sidebar — rounded floating panel ═══ */
.v18-sidebar{display:flex;flex-direction:column;overflow-y:auto;overflow-x:hidden;position:relative;
  border:1px solid rgba(150,110,95,0.13);border-radius:10px;
  background:
    linear-gradient(180deg,rgba(255,253,250,0.92),rgba(255,247,240,0.82)),
    radial-gradient(280px 420px at 100% 28%,rgba(236,72,153,0.045),transparent 68%);

  box-shadow:0 8px 22px rgba(74,40,50,0.045),inset 0 1px 0 rgba(255,255,255,0.18);}
.v18-sidebar::after{content:'';position:absolute;right:-6px;top:18px;bottom:18px;width:6px;pointer-events:none;z-index:4;
  background:linear-gradient(90deg,rgba(74,40,50,0.075),transparent);opacity:.34;}
.v18-sb-kicker{font-size:9px;letter-spacing:0.14em;color:var(--text-faint);text-transform:uppercase;
  font-family:var(--f-mono);font-weight:700;margin-bottom:var(--s2);display:flex;align-items:center;gap:6px;}
.v18-sb-kicker-ic{font-size:11px}
.v18-sb-event{padding:var(--s6) var(--s5) var(--s5);flex-shrink:0;position:relative;
  border-bottom:1px solid var(--line);background:linear-gradient(180deg,var(--pink-tint),transparent);}
.v18-sb-event::before{content:'';position:absolute;left:0;top:var(--s6);bottom:var(--s5);width:3px;
  background:linear-gradient(180deg,var(--pink-soft),var(--pink-deep));border-radius:var(--r-pill);}
.v18-sb-event .v18-sb-kicker{color:var(--pink)}
.v18-sb-event-name{font-size:15px;font-weight:700;color:var(--text);margin-bottom:var(--s1);line-height:1.5;
  font-family:var(--f-serif-sc);}
.v18-sb-event-desc{font-size:11px;color:var(--text-muted);line-height:1.6}
.v18-sb-status{padding:var(--s5);border-bottom:1px solid var(--line)}
.v18-sb-row{display:flex;justify-content:space-between;padding:7px 0;font-size:11.5px;border-bottom:1px dashed var(--line)}
.v18-sb-row:last-child{border-bottom:none}
.v18-sb-label{color:var(--text-muted)}
.v18-sb-val{color:var(--text-mid);font-weight:500}

/* ═══ Stage — flat, no dark frame ═══ */
.v18-stage{flex:1;display:flex;flex-direction:column;min-height:0;overflow:hidden;position:relative;
  padding:0;gap:0;border:none;border-radius:0;background:transparent;box-shadow:none;}
.v18-scene{flex:1;position:relative;overflow:hidden;min-height:0;
  border:none;border-radius:0;background:#FBF1E9;box-shadow:none;}
.v18-scene-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center center;
  filter:contrast(1.04) saturate(1.07) brightness(1.0);}
.v18-scene::before{content:'';position:absolute;inset:0;z-index:1;pointer-events:none;
  background:linear-gradient(180deg,rgba(255,245,232,0.05) 0%,transparent 36%,transparent 72%,rgba(191,113,78,0.07) 100%);
  mix-blend-mode:multiply;}
.v18-scene::after{content:'';position:absolute;inset:0;z-index:2;pointer-events:none;
  background:
    linear-gradient(90deg,rgba(255,248,241,0.14) 0%,transparent 4%,transparent 96%,rgba(255,248,241,0.12) 100%),
    radial-gradient(ellipse 82% 90% at 54% 44%,transparent 58%,rgba(74,40,50,0.035) 88%,rgba(74,40,50,0.055) 100%);}

/* ═══ Textbox — roomier v18j card ═══ */
.v18-textbox{position:absolute;left:clamp(24px,3.6vw,56px);right:clamp(24px,3.6vw,56px);bottom:22px;z-index:10;
  min-height:156px;max-height:232px;background:linear-gradient(180deg,rgba(255,253,250,0.96),rgba(255,249,244,0.94));
  border:1px solid rgba(236,72,153,0.18);border-radius:20px;display:flex;flex-direction:column;overflow:visible;
  box-shadow:0 14px 38px rgba(74,40,50,0.14),0 2px 8px rgba(74,40,50,0.05);
  }
.v18-textbox::before{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  background:linear-gradient(110deg,rgba(255,255,255,0.16),transparent 38%,rgba(255,236,246,0.12) 100%);}
.v18-textbox::after{content:'';position:absolute;left:18px;right:18px;bottom:8px;height:1px;border-radius:var(--r-pill);pointer-events:none;
  background:linear-gradient(90deg,transparent,var(--pink-line),rgba(192,138,45,0.14),transparent);}

/* ═══ Speaker ═══ */
.v18-tb-speaker{position:absolute;left:28px;top:-25px;z-index:3;min-width:154px;max-width:54%;height:50px;
  padding:0 18px;display:flex;align-items:center;gap:9px;border:1px solid rgba(236,72,153,0.18);border-radius:16px;
  background:linear-gradient(180deg,rgba(255,253,250,0.96),rgba(255,247,243,0.92));
  box-shadow:0 10px 28px rgba(74,40,50,0.12);}
.v18-tb-speaker::before{content:'';width:8px;height:8px;border-radius:var(--r-pill);flex-shrink:0;
  background:linear-gradient(135deg,var(--pink-soft),var(--pink-deep));box-shadow:0 0 0 4px var(--pink-tint);}
.v18-tb-speaker-name{font-size:16px;font-weight:900;color:var(--pink);font-family:var(--f-display);font-style:italic;white-space:nowrap;}
.v18-tb-speaker-kind{font-size:9px;color:var(--text-faint);font-family:var(--f-mono);letter-spacing:0.12em;
  text-transform:uppercase;font-weight:700;white-space:nowrap;}
.v18-tb-speaker-tag{margin-left:6px;font-size:9px;padding:3px 10px;border-radius:var(--r-pill);
  background:var(--gold-tint);color:var(--gold);font-weight:700;border:1px solid var(--gold-line);
  font-family:var(--f-mono);letter-spacing:0.06em;text-transform:uppercase;white-space:nowrap;}

/* ═══ Dialogue Content ═══ */
.v18-tb-content{padding:42px clamp(34px,4.2vw,66px) 30px;cursor:pointer;display:flex;flex-direction:column;
  position:relative;z-index:2;min-height:156px;}
.v18-tb-content:hover .v18-tb-advance{opacity:1;transform:translateX(0)}
.v18-tb-en{font-family:var(--f-quote);font-size:clamp(15px,1.15vw,18px);font-weight:500;color:#593546;
  line-height:1.66;letter-spacing:0.01em;margin:0;max-width:1040px;white-space:pre-wrap;}
.v18-tb-action{font-size:12px;font-style:italic;color:var(--text-faint);margin:0 0 6px;opacity:0.7;line-height:1.5;}
.v18-tb-action-step{background:linear-gradient(180deg,rgba(139,126,139,0.04),rgba(139,126,139,0.01));min-height:120px;display:flex;flex-direction:column;align-items:center;justify-content:center;}
.v18-tb-action-narration{font-family:'Noto Serif SC','SimSun',serif;font-size:clamp(15px,1.1vw,18px);color:#8B7E8B;line-height:2.2;text-align:center;margin:0;padding:16px 8px;font-style:normal;letter-spacing:0.04em;}
[data-theme="dark"] .v18-tb-action-step{background:linear-gradient(180deg,rgba(200,180,200,0.06),rgba(200,180,200,0.02));}
[data-theme="dark"] .v18-tb-action-narration{color:rgba(210,195,210,0.75);}
.v18-tb-en.narration{font-style:italic;color:var(--text-mid);text-indent:1.2em;font-size:clamp(14.5px,1.1vw,17px);}
.v18-tb-zh{font-size:13px;color:var(--text-muted);line-height:1.65;margin:10px 0 0;max-width:1040px;white-space:pre-wrap;}
.v18-tb-zh.narration{font-style:italic;text-indent:1.2em}
.v18-tb-en.player-text{color:#D9467A;font-weight:600}
.v18-tb-advance{position:absolute;bottom:18px;right:24px;font-size:10px;color:var(--pink);opacity:.55;
  transform:translateX(-3px);transition:all .2s var(--ease);font-family:var(--f-mono);
  letter-spacing:.12em;font-weight:700;display:flex;align-items:center;gap:5px;}
.v18-tb-advance::after{content:'🌺';font-size:12px;line-height:1;opacity:.76}

/* ═══ Input — "你的回合" dock ═══ */
.v18-tb-input{padding:50px clamp(30px,3.8vw,56px) 28px;display:flex;gap:10px;align-items:center;
  position:relative;z-index:2;min-height:150px;background:transparent;}
.v18-tb-input-field{flex:1;height:46px;border-radius:var(--r-pill);border:1px solid var(--line-strong);
  background:rgba(255,253,250,0.82);padding:0 var(--s5);font-size:13px;color:var(--text);
  display:flex;align-items:center;transition:border-color .2s var(--ease),box-shadow .2s var(--ease);outline:none;}
.v18-tb-input-field:focus{border-color:var(--pink-line);box-shadow:inset 0 0 0 3px var(--pink-tint)}
.v18-tb-input-field::placeholder{color:var(--text-faint)}
.v18-btn-v{width:46px;height:46px;border-radius:var(--r-pill);border:1px solid var(--pink-line);
  background:rgba(255,253,250,0.85);color:var(--pink);font-size:12px;font-weight:700;flex-shrink:0;
  cursor:pointer;transition:all .2s var(--ease);font-family:var(--f-mono);letter-spacing:.04em;}
.v18-btn-v:hover{background:var(--pink-tint);transform:translateY(-1px)}
.v18-btn-s{height:46px;padding:0 var(--s6);border-radius:var(--r-pill);border:none;
  background:linear-gradient(135deg,var(--pink-soft),var(--pink-deep));color:#fff;
  font-size:14px;font-weight:600;cursor:pointer;font-family:var(--f-mono);letter-spacing:.03em;
  flex-shrink:0;box-shadow:var(--glow-pink);transition:all .2s var(--ease);}
.v18-btn-s:hover{transform:translateY(-1px);box-shadow:0 6px 20px rgba(236,72,153,0.4)}
.v18-btn-s:disabled{opacity:0.5;cursor:default;transform:none}
.v18-btn-skip{height:46px;padding:0 18px;border-radius:var(--r-pill);border:1px solid var(--line);
  background:rgba(255,253,250,0.85);color:var(--text-muted);font-size:12px;font-weight:600;cursor:pointer;
  flex-shrink:0;transition:all .2s var(--ease);}
.v18-btn-skip:hover{background:var(--pink-tint);color:var(--pink)}

/* ═══ Right Rail — rounded floating panel ═══ */
.v18-side-hud{position:relative;z-index:12;display:flex;flex-direction:column;align-items:center;
  border:1px solid rgba(150,110,95,0.13);border-radius:10px;
  background:
    linear-gradient(180deg,rgba(255,253,250,0.74),rgba(255,247,240,0.58)),
    radial-gradient(110px 240px at 50% 15%,rgba(236,72,153,0.055),transparent 72%),
    radial-gradient(110px 220px at 50% 88%,rgba(192,138,45,0.045),transparent 72%);

  box-shadow:0 8px 22px rgba(74,40,50,0.045),inset 0 1px 0 rgba(255,255,255,0.18);}
.v18-side-hud::before{content:'';position:absolute;left:-6px;top:18px;bottom:18px;width:6px;pointer-events:none;
  background:linear-gradient(270deg,rgba(74,40,50,0.055),transparent);opacity:.38;}
.v18-side-hud-mark{width:32px;height:32px;border-radius:12px;display:flex;align-items:center;justify-content:center;
  background:rgba(255,253,250,0.62);border:1px solid rgba(236,72,153,0.12);color:var(--pink);
  font-family:var(--f-display);font-size:13px;font-weight:900;font-style:italic;box-shadow:inset 0 1px 0 rgba(255,255,255,0.22);}
.v18-side-hud-top{padding:15px 0 10px;display:flex;flex-direction:column;align-items:center;gap:4px;}
.v18-side-hud-mini{font-family:var(--f-mono);font-size:8px;letter-spacing:.14em;color:var(--text-faint);font-weight:700;}
.v18-side-hud-stack{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;}
.v18-side-hud-bottom{display:flex;flex-direction:column;align-items:center;gap:10px;padding:10px 0 15px;}
.v18-side-hud-btn{width:42px;height:42px;border-radius:15px;border:1px solid rgba(150,110,95,0.12);
  background:rgba(255,253,250,0.60);color:var(--text-muted);display:flex;align-items:center;justify-content:center;
  cursor:pointer;box-shadow:0 2px 8px rgba(74,40,50,0.05),inset 0 1px 0 rgba(255,255,255,0.2);transition:transform .18s var(--ease),box-shadow .18s var(--ease),color .18s var(--ease);}
.v18-side-hud-btn:hover{transform:translateY(-2px);box-shadow:var(--e2);color:var(--pink);border-color:var(--pink-line);}
.v18-side-hud-btn:disabled{opacity:0.5;cursor:default;transform:none;}
.v18-side-hud-ic{font-size:17px;line-height:1}
.v18-side-hud-tip{position:absolute;right:54px;top:50%;transform:translateY(-50%) translateX(5px);
  opacity:0;pointer-events:none;white-space:nowrap;padding:6px 9px;border-radius:var(--r-pill);
  background:var(--surface-raised);border:1px solid var(--line);box-shadow:var(--e2);
  color:var(--text-mid);font-size:10px;font-weight:600;font-family:var(--f-mono);letter-spacing:.05em;
  transition:opacity .18s var(--ease),transform .18s var(--ease);}
.v18-side-hud-btn:hover .v18-side-hud-tip{opacity:1;transform:translateY(-50%) translateX(0)}
.v18-side-hud-divider{width:24px;height:1px;background:var(--line);margin:2px 0 1px}
.v18-side-hud-btn.muted{width:38px;height:38px;border-radius:14px;color:var(--text-faint);background:rgba(255,253,250,0.52)}

/* ═══ Bottom HUD — progress rail ═══ */
.v18-hud-bottom{height:28px;flex-shrink:0;border-top:1px solid rgba(150,110,95,0.10);
  background:rgba(255,248,241,0.80);
  display:flex;align-items:center;justify-content:center;gap:18px;
  font-family:var(--f-mono);font-size:10px;font-weight:600;color:var(--text-muted);letter-spacing:0.06em;}
.v18-hud-bottom-item{display:flex;align-items:center;gap:5px}
.v18-hud-bottom-item b{color:var(--pink);font-weight:700}
.v18-hud-bottom-dots{display:flex;gap:4px;align-items:center}
.v18-hud-bottom-dot{width:5px;height:5px;border-radius:var(--r-pill);background:var(--pink-line);transition:all 0.25s var(--ease)}
.v18-hud-bottom-dot.done{background:var(--pink);opacity:0.55}
.v18-hud-bottom-dot.now{width:14px;background:var(--pink);box-shadow:0 0 6px rgba(236,72,153,0.5)}

/* ═══ Choice dots ═══ */
.v18-choice-dot{position:absolute;width:16px;height:16px;border-radius:50%;background:var(--pink);
  box-shadow:0 0 12px rgba(236,72,153,0.5);cursor:pointer;z-index:20;transition:transform .15s;}
.v18-choice-dot:hover{transform:scale(1.3)!important}

/* ═══ Animations ═══ */
@keyframes v18TextFade{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
@keyframes v18ToastIn{from{opacity:0;transform:translateY(-16px)}to{opacity:1;transform:translateY(0)}}
@keyframes v18ToastOut{to{opacity:0;transform:translateY(-16px)}}
.v18-tb-en,.v18-tb-zh{animation:v18TextFade .5s var(--ease)}
.v18-tb-zh{animation-delay:.1s;animation-fill-mode:both}

/* ═══ Dark Theme — v18j style ═══ */
[data-theme="dark"] .v18-root,[data-theme="dark"] .v18-app{
  background:linear-gradient(180deg,#241B2B 0%,#1D1623 100%);
}
[data-theme="dark"] .v18-main{
  background:radial-gradient(900px 520px at 55% 48%,rgba(255,255,255,0.04),transparent 62%),
    linear-gradient(180deg,rgba(34,22,42,0.96),rgba(26,18,34,0.94));
}
/* Side panels — dark, solid, not glassy */
[data-theme="dark"] .v18-sidebar,[data-theme="dark"] .v18-side-hud{
  background:rgba(48,40,56,0.88);border-color:rgba(244,114,182,0.12);
  box-shadow:0 6px 18px rgba(0,0,0,0.18);
}
[data-theme="dark"] .v18-sidebar::after,[data-theme="dark"] .v18-side-hud::before{
  opacity:0.3;
}
/* Left sidebar text */
[data-theme="dark"] .v18-sb-event-name,[data-theme="dark"] .v18-sb-val{color:#EBDAE8;}
[data-theme="dark"] .v18-sb-event-desc,[data-theme="dark"] .v18-sb-label,[data-theme="dark"] .v18-sb-kicker{color:#B0A0B0;}
/* Stage */
[data-theme="dark"] .v18-stage{background:linear-gradient(180deg,rgba(58,42,68,0.36),rgba(46,32,56,0.28));border-color:rgba(244,114,182,0.10);}
[data-theme="dark"] .v18-scene::before{background:linear-gradient(180deg,rgba(30,20,60,0.10) 0%,transparent 28%,transparent 60%,rgba(180,80,30,0.10) 100%);}
[data-theme="dark"] .v18-scene::after{background:radial-gradient(ellipse 82% 90% at 54% 44%,transparent 58%,rgba(0,0,0,0.08) 90%,rgba(0,0,0,0.11) 100%);}
/* Textbox */
[data-theme="dark"] .v18-textbox{background:linear-gradient(180deg,rgba(50,36,60,0.94),rgba(42,30,52,0.90));border-color:rgba(244,114,182,0.20);box-shadow:0 18px 52px rgba(0,0,0,0.35),inset 0 1px 0 rgba(255,255,255,0.06);backdrop-filter:blur(18px) saturate(0.9);}
[data-theme="dark"] .v18-textbox::before{background:linear-gradient(110deg,rgba(255,255,255,0.06),transparent 34%,rgba(244,114,182,0.06) 100%),radial-gradient(240px 120px at 92% 82%,rgba(244,114,182,0.04),transparent 70%);}
[data-theme="dark"] .v18-tb-speaker{background:linear-gradient(180deg,rgba(58,42,68,0.97),rgba(50,36,60,0.94));border-color:rgba(244,114,182,0.24);box-shadow:0 10px 28px rgba(0,0,0,0.25);backdrop-filter:blur(14px);}
[data-theme="dark"] .v18-tb-en{color:rgba(251,234,242,0.88);}
[data-theme="dark"] .v18-tb-en.narration{color:rgba(200,180,190,0.75) !important;font-style:italic;}
[data-theme="dark"] .v18-tb-en.player-text{color:#F484A8 !important;}
[data-theme="dark"] .v18-tb-zh{color:rgba(235,200,218,0.72) !important;}
[data-theme="dark"] .v18-tb-action-narration{color:rgba(220,200,210,0.78);}
[data-theme="dark"] .v18-tb-input-field{background:rgba(50,36,60,0.78);border-color:rgba(244,114,182,0.20);color:rgba(251,234,242,0.88);}
[data-theme="dark"] .v18-tb-input-field::placeholder{color:rgba(235,200,218,0.42);}
/* Side-hud buttons */
[data-theme="dark"] .v18-side-hud-btn{background:rgba(50,36,60,0.62);color:rgba(251,234,242,0.72);border-color:rgba(244,114,182,0.14);}
[data-theme="dark"] .v18-side-hud-btn:hover{color:var(--pink-soft);border-color:rgba(244,114,182,0.28);}
/* Bottom */
[data-theme="dark"] .v18-hud-bottom{background:rgba(38,30,46,0.95);border-color:rgba(244,114,182,0.10);color:rgba(235,200,218,0.72);}
[data-theme="dark"] .v18-hud-bottom-dot{background:rgba(244,114,182,0.12);}
[data-theme="dark"] .v18-btn-skip{background:rgba(50,36,60,0.70);color:rgba(235,200,218,0.60);border-color:rgba(244,114,182,0.16);}
[data-theme="dark"] .v18-btn-v{background:rgba(50,36,60,0.76);color:rgba(251,234,242,0.72);border-color:rgba(244,114,182,0.20);}
/* Overlay cards */
[data-theme="dark"] .v18-ov-box{background:#241B2B;}
[data-theme="dark"] .v18-char-card,[data-theme="dark"] .v18-dp-card,[data-theme="dark"] .v18-dp-stat,[data-theme="dark"] .v18-souv-card{background:rgba(58,42,68,0.32);border-color:rgba(244,114,182,0.12);color:rgba(251,234,242,0.82);}
[data-theme="dark"] .v18-dp-search{background:rgba(50,36,60,0.56);border-color:rgba(244,114,182,0.16);color:rgba(251,234,242,0.88);}
[data-theme="dark"] .v18-dp-filter{color:rgba(235,200,218,0.60);border-color:rgba(244,114,182,0.14);}
      `}</style>

      <div className="v18-root v18-app" data-theme={darkTheme?'dark':'light'} onClick={e => { if (e.target === e.currentTarget) setShowFullPreview(false); }}>
        {/* ═══ HUD ═══ */}
        <div className="v18-hud">
          <div className="v18-hud-left">
            <span className="v18-hud-flower">🌺</span>
            <span className="v18-hud-title">Language Tour</span>
            <span className="v18-hud-sub">ALOHA HAWAII</span>
          </div>
          <div className="v18-hud-right">
            <button className="v18-hud-btn" onClick={() => setDarkTheme(t => !t)} title="切换主题">
              <span>{darkTheme ? '☀️' : '🌙'}</span><span>主题</span>
            </button>
            <button className="v18-hud-btn" onClick={() => { setShowFullPreview(false); }}>
              <span>✕</span><span>退出</span>
            </button>
          </div>
        </div>

        {/* ═══ MAIN ═══ */}
        <div className="v18-main" onClick={e => e.stopPropagation()}>
          {/* ═══ LEFT SIDEBAR ═══ */}
          <div className="v18-sidebar">
            <div className="v18-sb-event">
              <div className="v18-sb-kicker"><span className="v18-sb-kicker-ic">🎯</span> 当前事件</div>
              <div className="v18-sb-event-name">{evName2?.name || selectedScene?.name || '(未命名)'}</div>
              <div className="v18-sb-event-desc">{evDesc || selectedScene?.aiContext?.slice(0, 80) || '(无描述)'}</div>
            </div>
            <div className="v18-sb-status">
              <div className="v18-sb-kicker"><span className="v18-sb-kicker-ic">📍</span> 当前状态</div>
              <div className="v18-sb-row"><span className="v18-sb-label">日程</span><span className="v18-sb-val">{evName2?.day || '-'} · {evName2?.timeSlot || block?.timeOfDay || '-'}</span></div>
              <div className="v18-sb-row"><span className="v18-sb-label">地点</span><span className="v18-sb-val">{(evName2?.pointId && locations.find(l=>l.id===evName2.pointId)?.name) || (evName2?.zoneId && locations.find(l=>l.id===evName2.zoneId)?.name) || block?.location || '-'}</span></div>
              <div className="v18-sb-row"><span className="v18-sb-label">天气</span><span className="v18-sb-val">{block?.weather || '🌤 晴朗'}</span></div>
            </div>
          </div>

          {/* ═══ CENTER STAGE ═══ */}
          <div className={`v18-stage${sceneTransition?' scene-t-'+sceneTransition:''}`}>
            <div style={{ position:'relative', flex:1, display:'flex', minHeight:0 }}>
            <div className="v18-scene" ref={fullSceneCbRef} style={{ display:'flex', alignItems:'center', justifyContent:'center' }}>
              {bgUrl && <img className="v18-scene-img" src={bgUrl} alt="" />}
              {!bgUrl && <div style={{position:'absolute',inset:0,background:'linear-gradient(135deg,#1a0a12,#2d1828)'}} />}
              {/* 16:10 角色层 — 居中覆盖在背景上，仅作定位参照 */}
              {fullStageW > 0 && fullStageH > 0 && (
                <div style={{ position:'absolute', width: fullStageW, height: fullStageH, left:'50%', top:'50%', transform:'translate(-50%,-50%)', overflow:'hidden', pointerEvents:'none' }}>
                  {/* Character sprites */}
                  {chars.map((cid: any) => {
                    const ca = charAssets.find(a => a.id === cid);
                    const pos = chPos[cid] || {x:50, y:65, s:1};
                    return ca ? <img key={cid} src={ca.url} alt="" style={{position:'absolute',zIndex:5,
                      left:`${pos.x}%`,top:`${pos.y}%`,transform:`translate(-50%,-50%)`,
                      height:`${spriteHeightPx(fullStageW, pos.s)}px`,width:'auto',filter:'drop-shadow(0 4px 12px rgba(0,0,0,0.5))'}} /> : null;
                  })}
                  {/* Choice dots */}
                  {((isInRoom ? (roomElems || []) : (block?.elements || [])) as any[]).filter(e=>e.type==='choice').map(el =>
                    (el.choiceOptions||[]).map((ch: any, ci: number) => {
                      const dp = (el.choiceDotPositions||{})[ch.id] || {x:30+ci*18, y:80};
                      return <div key={ch.id} title={ch.text} className="v18-choice-dot"
                        onClick={e => {e.stopPropagation();
                          if (!ch.next_scene_id) return;
                          // Room 模式：粉点走 startInteraction
                          if (isInRoom) {
                            const targetBlock = sceneBlocks.find(b => b.scene_id === ch.next_scene_id || b.id === ch.next_scene_id);
                            if (targetBlock) {
                              const started = dl.flowRef.current?.startInteraction(targetBlock.id);
                              if (started) {
                                setPreviewElemIdx(0); setAiNarration(null); dl.reset();
                              } else {
                                const currentBlock = sceneBlocks.find(b => b.id === dl.flowSnap?.currentBlockId);
                                if (currentBlock) {
                                  (currentBlock as any).completionAction = { type: 'choice_branch', targetBlockId: targetBlock.id };
                                  dl.flowRef.current?.completeBlock();
                                  setPreviewElemIdx(0); setAiNarration(null); dl.reset();
                                } else {
                                  console.warn('[EditorPreview] startInteraction failed');
                                }
                              }
                            }
                            return;
                          }
                          // 旧逻辑
                          const idx = sceneBlocks.findIndex(b => b.scene_id === ch.next_scene_id);
                          if (idx >= 0) { setPreviewBlockIdx(idx); setPreviewElemIdx(0); setAiNarration(null); dl.reset(); }
                        }}
                        style={{left:`${dp.x}%`,top:`${dp.y}%`,transform:'translate(-50%,-50%)',pointerEvents:'auto'}} />;
                    })
                  )}
                  {/* Toast for reward */}
                  {elem?.type==='reward' && (
                    <div style={{position:'absolute',top:16,left:'50%',transform:'translateX(-50%)',zIndex:30,
                      background:'rgba(255,240,245,.95)',backdropFilter:'blur(8px)',padding:'14px 24px',
                      borderRadius:16,border:'1px solid rgba(255,105,180,.25)',boxShadow:'0 8px 32px rgba(255,105,180,.15)',
                      display:'flex',alignItems:'center',gap:10,whiteSpace:'nowrap'}}>
                      <span style={{fontSize:20}}>{REWARD_TYPES.find(r=>r.type===elem.rewardType)?.icon||'🎀'}</span>
                      <div><div style={{fontSize:9,color:'#E891A0',fontWeight:600}}>获得{elem.rewardType}</div>
                      <div style={{fontSize:13,fontWeight:600,color:'#BE185D'}}>{elem.rewardName||'???'}</div></div>
                    </div>
                  )}
                </div>
              )}
            </div>
            {/* Room 导航箭头覆盖层 */}
            {isInRoom && dl.flowSnap?.phase === 'idle' && (
              <div style={{ position:'absolute', inset:0, pointerEvents:'none', zIndex:10 }}>
                {(['left','right','up','down'] as const).map(d => {
                  const canGo = canNavigateRoom(dl.flowSnap.phase, dl.flowSnap.currentPositionId, d,
                    (selectedScene?.connections || []).filter((c: any) => c.roomId === dl.flowSnap.currentRoomId),
                    { variables: dl.flowSnap.roomVariables });
                  if (!canGo) return null;
                  const style: React.CSSProperties = {
                    position:'absolute', pointerEvents:'auto',
                    width:36,height:56,display:'flex',alignItems:'center',justifyContent:'center',
                    background:'rgba(0,0,0,.35)',cursor:'pointer',fontSize:18,color:'#fff',
                  };
                  if (d==='left'){style.left=4;style.top='50%';style.transform='translateY(-50%)';style.borderRadius='0 6px 6px 0';}
                  if (d==='right'){style.right=4;style.top='50%';style.transform='translateY(-50%)';style.borderRadius='6px 0 0 6px';}
                  if (d==='up'){style.left='50%';style.top=4;style.transform='translateX(-50%)';style.width=56;style.height=36;style.borderRadius='0 0 6px 6px';}
                  if (d==='down'){style.left='50%';style.bottom=4;style.transform='translateX(-50%)';style.width=56;style.height=36;style.borderRadius='6px 6px 0 0';}
                  const labels={left:'◀',right:'▶',up:'▲',down:'▼'};
                  return <div key={d} style={style}
                    onClick={(e: React.MouseEvent) => { e.stopPropagation(); dl.flowRef.current?.navigateRoom(d); }}
                    title={d}>{labels[d]}</div>;
                })}
              </div>
            )}
            </div>
            {/* ═══ TEXTBOX ═══ */}
            {(() => {
              const isPlayerTurn = elem?.type==='dialogue' && !dl.loading && dl.idx >= dl.queue.length;
              const npcChar = elem?.speakerId ? characters.find(c=>c.id===elem.speakerId) : null;
              return (
            <div className="v18-textbox">
              {/* ── MODE 1: Content (NPC speaking / narration / monologue / system) ── */}
              {!isPlayerTurn && (<>
                {/* Speaker nameplate */}
                {elem?.type==='dialogue' && dl.line ? (
                  <div className="v18-tb-speaker">
                    <span className="v18-tb-speaker-name">
                      {dl.line.type==='player' ? '💬 我'
                        : npcChar ? `${npcChar.emoji||'🌺'} ${npcChar.name}`.trim() : 'NPC'}
                    </span>
                  </div>
                ) : elem?.type==='narration' ? (
                  <div className="v18-tb-speaker"><span className="v18-tb-speaker-name">✦ 旁白</span></div>
                ) : elem?.type==='monologue' ? (
                  <div className="v18-tb-speaker"><span className="v18-tb-speaker-name">💭 我</span></div>
                ) : elem?.type==='system' ? (
                  <div className="v18-tb-speaker"><span className="v18-tb-speaker-name">🤖 系统</span></div>
                ) : null}

                {/* Dialogue / Narration / Monologue / System */}
                {elem?.type==='narration' ? (
                  <div className="v18-tb-content" onClick={fullPreviewAdvance}>
                    {aiNarration ? (<>
                      <DictionaryHighlight tag="p" text={aiNarration.en} dictionary={dictionary||[]} className="v18-tb-en narration" />
                      {aiNarration.zh && <p className="v18-tb-zh narration">{aiNarration.zh}</p>}
                    </>) : elem.textEn ? (<>
                      <DictionaryHighlight tag="p" text={elem.textEn} dictionary={dictionary||[]} className="v18-tb-en narration" />
                      {elem.textZh && <p className="v18-tb-zh narration">{elem.textZh}</p>}
                    </>) : <p style={{color:'#ccc',textAlign:'center'}}>无旁白内容</p>}
                    <span className="v18-tb-advance">CONTINUE ▸</span>
                  </div>
                ) : elem?.type==='dialogue' ? (
                  dl.line?.type === 'npc_action' ? (
                    <div className="v18-tb-content v18-tb-action-step" onClick={() => dl.advance()}>
                      <p className="v18-tb-action-narration">{dl.line.zh}</p>
                      <span className="v18-tb-advance">▸</span>
                    </div>
                  ) : dl.line ? (
                    <div className="v18-tb-content" onClick={() => { if(dl.queue.length>=dl.idx+1&&dl.line?.type==='npc') dl.advance(); }}>
                      <DictionaryHighlight tag="p" text={stripStars(dl.line.en || '…')} dictionary={dictionary||[]} className={`v18-tb-en${dl.line.type==='player'?' player-text':''}`} />
                      {dl.line.zh && <p className="v18-tb-zh">{dl.line.zh}</p>}
                      {dl.line.type==='npc' && <span className="v18-tb-advance">CONTINUE ▸</span>}
                    </div>
                  ) : (
                    <div className="v18-tb-content">
                      <p style={{color:'#ccc',textAlign:'center',fontStyle:'italic'}}>{dl.loading ? '' : '点击发送开始对话'}</p>
                    </div>
                  )
                ) : elem?.type==='monologue' ? (
                  <div className="v18-tb-content" onClick={fullPreviewAdvance}>
                    {aiNarration ? (<>
                      <DictionaryHighlight tag="p" text={aiNarration.en} dictionary={dictionary||[]} className="v18-tb-en narration" />
                      {aiNarration.zh && <DictionaryHighlight tag="p" text={aiNarration.zh} dictionary={dictionary||[]} className="v18-tb-zh narration" />}
                    </>) : (elem.textEn || elem.textZh) ? (<>
                      {elem.textEn && <DictionaryHighlight tag="p" text={elem.textEn} dictionary={dictionary||[]} className="v18-tb-en narration" />}
                      {elem.textZh && <DictionaryHighlight tag="p" text={elem.textZh} dictionary={dictionary||[]} className="v18-tb-zh narration" />}
                    </>) : <p style={{color:'#ccc',textAlign:'center'}}>无独白内容</p>}
                    <span className="v18-tb-advance">CONTINUE ▸</span>
                  </div>
                ) : elem?.type==='system' ? (
                  <div className="v18-tb-content" onClick={fullPreviewAdvance}>
                    {elem.textZh ? <p className="v18-tb-zh" style={{color:'#555',fontStyle:'normal'}}>🤖 {elem.textZh}</p>
                      : <p style={{color:'#ccc',textAlign:'center'}}>无系统提示</p>}
                    <span className="v18-tb-advance">CONTINUE ▸</span>
                  </div>
                ) : null}

                {/* AI generate button */}
                {(elem?.type==='narration'||elem?.type==='monologue'||elem?.type==='system') && (elem?.generateMode||'preset')==='ai' && !aiNarration && (
                  <div style={{padding:'12px clamp(28px,3.2vw,48px) 20px',display:'flex',gap:10,zIndex:2}}>
                    <button className="v18-btn-s" style={{width:'100%'}} onClick={async()=>{
                      const cfg=(await import('../../../data/ai-generate')).getApiConfig();if(!cfg){alert('请先配置 API Key');return;}
                      setPreviewLoading(true);try{
                        let en='',zh='';
                        if(elem.type==='narration'){const r=await generateNarrationAi({prompt:elem.ai_prompt||'',location:block?.location||'',timeOfDay:block?.timeOfDay||'',mood:block?.mood||'',eventContext:selectedScene?.aiContext||''});en=r.en;zh=r.zh;}
                        else{const r=await generateMonologue({monologuePrompt:elem.ai_prompt||'',dialogueContext:elem.goal||'',eventContext:selectedScene?.aiContext||'',recentHistory:[]});en=r.en;zh=r.zh;}
                        setAiNarration({en,zh});}catch(e){alert('AI 生成失败');}
                      setPreviewLoading(false);
                    }} disabled={previewLoading}>{previewLoading?'⏳ 生成中...':'🤖 AI 生成'}</button>
                  </div>
                )}
              </>)}

              {/* ── MODE 2: Player input (NPC finished, player's turn) ── */}
              {isPlayerTurn && (
                <div className="v18-tb-input">
                  <div className="v18-tb-speaker">
                    <span className="v18-tb-speaker-name">💬 你的回合</span>
                    <span className="v18-tb-speaker-kind">RESPOND IN ENGLISH</span>
                  </div>
                  <input className="v18-tb-input-field" value={dl.input} onChange={e=>dl.setInput(e.target.value)}
                    onKeyDown={e=>{if(e.key==='Enter'&&!dl.loading&&elem) dl.send(dl.input,elem,currentStateIdx,turnCount,()=>handleTurnComplete(elem),fullPreviewAdvance,handlePhraseDone);}}
                    placeholder="在这里用英语回应他的话……" disabled={dl.loading} />
                  <button className="v18-btn-v" disabled={dl.loading}>AI</button>
                  <button className="v18-btn-s" onClick={()=>{if(elem)dl.send(dl.input,elem,currentStateIdx,turnCount,()=>handleTurnComplete(elem),fullPreviewAdvance,handlePhraseDone);}}
                    disabled={dl.loading||!dl.input.trim()}>发送</button>
                </div>
              )}
            </div>
              );
            })()}
          </div>

          {/* ═══ RIGHT RAIL ═══ */}
          <div className="v18-side-hud">
            <div className="v18-side-hud-top">
              <div className="v18-side-hud-mark">LT</div>
              <div className="v18-side-hud-mini">ALOHA</div>
            </div>
            <div className="v18-side-hud-stack">
              <button className="v18-side-hud-btn primary" title="场景列表" disabled style={{opacity:0.5,cursor:'default'}}>
                <span className="v18-side-hud-ic">🎬</span>
                <span className="v18-side-hud-tip">场景 {previewBlockIdx+1}/{sceneBlocks.length}</span>
              </button>
              {(() => {
                const eicon = elem?.type==='dialogue'?'💬':elem?.type==='narration'?'📖':elem?.type==='monologue'?'💭':elem?.type==='choice'?'🔀':elem?.type==='reward'?'🎁':elem?.type==='end_event'?'🚪':elem?.type==='system'?'🤖':'📌';
                const ename = elem?.element_name || `元素 ${previewElemIdx+1}/${(visibleByBlock.get(sceneBlocks[previewBlockIdx]?.id||'') || []).length}`;
                return <button className="v18-side-hud-btn" title="当前元素"><span className="v18-side-hud-ic">{eicon}</span><span className="v18-side-hud-tip">{ename}</span></button>;
              })()}
              <div className="v18-side-hud-divider" />
              {/* Block 按钮已移除 */}
            </div>
            <div className="v18-side-hud-bottom">
              <button className="v18-side-hud-btn" onClick={() => setShowOverlay('journal')} title="手账">
                <span className="v18-side-hud-ic">📓</span>
                <span className="v18-side-hud-tip">手账</span>
              </button>
              <button className="v18-side-hud-btn" onClick={() => setShowOverlay('dictionary')} title="词典">
                <span className="v18-side-hud-ic">📖</span>
                <span className="v18-side-hud-tip">词典</span>
              </button>
              <div className="v18-side-hud-divider" />
              <button className="v18-side-hud-btn muted" onClick={()=>setShowFullPreview(false)} title="退出预览">
                <span className="v18-side-hud-ic">✕</span>
                <span className="v18-side-hud-tip">退出</span>
              </button>
            </div>
          </div>
        </div>

        {/* ═══ BOTTOM HUD — 进度条 ═══ */}
        <div className="v18-hud-bottom">
          <div className="v18-hud-bottom-item">{evName2?.day || 'Day'} · {evName2?.timeSlot || block?.timeOfDay || '—'}</div>
          <div className="v18-hud-bottom-item">场景 <b>{previewBlockIdx + 1}</b> / {sceneBlocks.length}</div>
          <div className="v18-hud-bottom-dots">
            {sceneBlocks.map((b, i) => (
              <div key={b.id} className={`v18-hud-bottom-dot${i < previewBlockIdx ? ' done' : i === previewBlockIdx ? ' now' : ''}`} />
            ))}
          </div>
        </div>
      </div>

      {/* ═══ JOURNAL OVERLAY ═══ */}
      {showOverlay === 'journal' && (
        <div className="v18-ov" onClick={e => { if (e.target === e.currentTarget) setShowOverlay(null); }}>
          <div className="v18-ov-box">
            <div className="v18-ov-head">
              <div className="v18-ov-head-d">✦  🌺  ✦</div>
              <h2>Hawaii Travel Journal</h2>
              <p>我的夏威夷旅行手帐</p>
              <button className="v18-ov-x" onClick={() => setShowOverlay(null)}>✕</button>
            </div>
            <JournalTabs characters={characters} events={events} structuredDebugLog={dl.structuredDebugLog} />
          </div>
        </div>
      )}

      {/* ═══ DICTIONARY OVERLAY ═══ */}
      {showOverlay === 'dictionary' && (
        <div className="v18-ov" onClick={e => { if (e.target === e.currentTarget) setShowOverlay(null); }}>
          <div className="v18-ov-box">
            <div className="v18-ov-head">
              <div className="v18-ov-head-d">✦  📖  ✦</div>
              <h2>Travel Dictionary</h2>
              <p>旅途中遇到的每一个新词，都是文化的窗口</p>
              <button className="v18-ov-x" onClick={() => setShowOverlay(null)}>✕</button>
            </div>
            <DictOverlayContent dict={dictionary || []} collected={collectedWords} />
          </div>
        </div>
      )}
      </>
    );
};
