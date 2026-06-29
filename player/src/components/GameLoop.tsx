import React, { useReducer, useCallback, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ScenePlayer } from './ScenePlayer';
import { MapView } from './MapView';
import { SceneRightRail } from './SceneRightRail';
import { DictionaryOverlay } from '../ui/DictionaryOverlay';
import { SettingsOverlay } from '../ui/SettingsOverlay';
import { DialogueHistory } from '../ui/DialogueHistory';
import {
  createInitialState, route, completeEvent, checkUnlocks, applyExit,
  getAllAvailableEvents, findScenePromptByEventId,
  advanceTimeSlot, addLearnedWords, POINTS_PER_SLOT, MAX_DAY,
} from '../state/game-state';
import type { GameData, RuntimeGameState, EventEndResult } from '../data/types';

// ─── Action types ───
type Action =
  | { type: 'START_EVENT'; eventId: string }
  | { type: 'SCENE_COMPLETE'; eventId: string; exit: EventEndResult }
  | { type: 'COLLECT_WORDS'; wordIds: string[] }
  | { type: 'ADVANCE_TIME' };

function makeReducer(data: GameData) {
  return (state: RuntimeGameState, action: Action): RuntimeGameState => {
    switch (action.type) {
      case 'START_EVENT':
        return { ...state, phase: 'scene', currentEventId: action.eventId };
      case 'SCENE_COMPLETE': {
        const afterReward = checkUnlocks(completeEvent(state, action.eventId, data), data);
        const afterExit = applyExit(afterReward, action.exit);
        return route(afterExit, data);
      }
      case 'COLLECT_WORDS':
        return addLearnedWords(state, action.wordIds);
      case 'ADVANCE_TIME':
        return route(advanceTimeSlot(state), data);
      default:
        return state;
    }
  };
}

interface GameLoopProps {
  gameData: GameData;
  onNewGame: () => void;
  onImport: () => void;
}

export function GameLoop({ gameData, onNewGame, onImport }: GameLoopProps) {
  const [state, dispatch] = useReducer(
    makeReducer(gameData),
    createInitialState(gameData),
    (initial) => route(initial, gameData)
  );

  const handleStartEvent = useCallback((eventId: string) => {
    dispatch({ type: 'START_EVENT', eventId });
  }, []);

  const handleEventEnd = useCallback((eventId: string, exit: EventEndResult) => {
    if (exit.dialogueHistory?.lines?.length) {
      setDialogueHistory(prev => [...prev, {
        day: String(state.day),
        timeSlot: state.slot,
        ...exit.dialogueHistory,
      }]);
    }
    dispatch({ type: 'SCENE_COMPLETE', eventId, exit });
  }, [state.day, state.slot]);

  const handleAdvanceTime = useCallback(() => {
    dispatch({ type: 'ADVANCE_TIME' });
  }, []);

  const [showDictPanel, setShowDictPanel] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [dialogueHistory, setDialogueHistory] = useState<any[]>([]);
  const dict = gameData.dictionary || [];

  // Dark mode
  const [dark, setDark] = useState(() => new Date().getHours() < 6 || new Date().getHours() >= 18);
  useEffect(() => { document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light'); }, [dark]);

  // ── Settings ──
  const [showSettings, setShowSettings] = useState(false);
  const [settings, setSettings] = useState(() => {
    try {
      const s = localStorage.getItem('langtour-settings');
      return s ? JSON.parse(s) : { musicVol: 60, sfxVol: 80, speechVol: 80 };
    } catch { return { musicVol: 60, sfxVol: 80, speechVol: 80 }; }
  });
  const updateSetting = (key: string, value: number) => {
    const next = { ...settings, [key]: value };
    setSettings(next);
    try { localStorage.setItem('langtour-settings', JSON.stringify(next)); } catch {}
  };
  // 同步 speech volume 到 CSS 变量（DictionaryHighlight 读取）
  useEffect(() => {
    document.documentElement.style.setProperty('--speech-vol', String(settings.speechVol / 100));
  }, [settings.speechVol]);

  // ── scene phase ──
  if (state.phase === 'scene' && state.currentEventId) {
    const event = gameData.events?.find(e => e.id === state.currentEventId);
    const scenePrompt = event ? findScenePromptByEventId(gameData, event.id) : undefined;

    if (!event || !scenePrompt) {
      return React.createElement('div', { className: 'app' },
        React.createElement('div', { style: { padding: 40, textAlign: 'center' } },
          React.createElement('p', null, `Event not found: ${state.currentEventId}`),
          React.createElement('button', {
            onClick: () => dispatch({ type: 'SCENE_COMPLETE', eventId: state.currentEventId || '',
              exit: { route: 'return_map', rewards: [] } }),
            className: 'hud-btn',
            style: { marginTop: 16, color: 'var(--pink)', borderColor: 'var(--pink-line)' }
          }, 'Back to Map'),
        )
      );
    }

    return React.createElement(ScenePlayer, {
      gameData, event, scenePrompt,
      learnedWordIds: state.learnedWordIds,
      settings,
      onEventEnd: (exit: EventEndResult) => handleEventEnd(event.id, exit),
      onWordsCollected: (wordIds: string[]) => dispatch({ type: 'COLLECT_WORDS', wordIds }),
    });
  }

  // ── ending phase ──
  if (state.phase === 'ending') {
    return React.createElement('div', { className: 'app' },
      React.createElement('div', {
        style: {
          flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center',
          justifyContent: 'center',
        }
      },
        React.createElement('div', { style: { fontSize: 64, marginBottom: 16 } }, '\u{1F33A}'),
        React.createElement('h1', { style: { fontFamily: 'var(--f-display)', color: 'var(--text)', marginBottom: 8 } },
          'Aloha, Traveler!'),
        React.createElement('p', { style: { color: 'var(--text-muted)', marginBottom: 8, textAlign: 'center', maxWidth: 400 } },
          `Your journey on Day ${Math.min(state.day, MAX_DAY)} is complete.`),
        React.createElement('p', { style: { color: 'var(--text-faint)', fontSize: 14, marginBottom: 24 } },
          `${state.completedEventIds.length} event(s) · ${state.collectedRewardIds.length} reward(s) collected`),
        React.createElement('button', {
          onClick: onNewGame,
          className: 'hud-btn',
          style: { color: '#fff', background: 'var(--header)', border: 'none', padding: '12px 36px', fontSize: 14 }
        }, 'Start New Journey'),
      )
    );
  }

  // ── map phase ──
  const available = getAllAvailableEvents(state, gameData);

  return (
    <div className="app">
      {/* HUD */}
      <div className="hud">
        <div className="hud-left">
          <span className="hud-flower">{'\u{1F33A}'}</span>
          <span className="hud-title">Language Tour</span>
          <span className="hud-sub">ALOHA HAWAII</span>
        </div>
        <div className="hud-right">
          <button className="hud-btn" onClick={handleAdvanceTime} title="Skip to next time slot">
            <span className="hud-btn-icon">{'\u{23F3}'}</span> Next
          </button>
          <button className="hud-btn" onClick={onImport} title="Import game data JSON">
            <span className="hud-btn-icon">{'\u{1F4C2}'}</span> Import
          </button>
          <button className="hud-btn" onClick={onNewGame} title="Start new game">
            <span className="hud-btn-icon">{'\u{1F504}'}</span> New
          </button>
        </div>
      </div>

      {/* Main grid */}
      <div className="main">
        {/* Left sidebar */}
        <div className="sidebar">
          <div className="sb-event">
            <div className="sb-kicker">
              <span className="sb-kicker-icon">{'\u{1F5FA}\u{FE0F}'}</span> O'ahu Island
            </div>
            <div className="sb-event-name">Explore Hawaii</div>
            <div className="sb-event-desc">
              Day {state.day} · {state.slot} · {available.length} event(s) available
            </div>
          </div>
          <div className="sb-status">
            <div className="sb-kicker">
              <span className="sb-kicker-icon">{'\u{1F4CD}'}</span> Status
            </div>
            <div className="sb-row">
              <span className="sb-label">Day</span>
              <span className="sb-val">{state.day} / {MAX_DAY}</span>
            </div>
            <div className="sb-row">
              <span className="sb-label">Time</span>
              <span className="sb-val">{state.slot}</span>
            </div>
            <div className="sb-row">
              <span className="sb-label">AP</span>
              <span className="sb-val">{state.pointsLeft} / {POINTS_PER_SLOT}</span>
            </div>
            <div className="sb-row">
              <span className="sb-label">Events</span>
              <span className="sb-val">{state.completedEventIds.length}</span>
            </div>
          </div>
        </div>

        {/* Center stage — O'ahu map */}
        <div className="stage" style={{ background: 'var(--canvas)' }}>
          <MapView gameData={gameData} state={state} onStartEvent={handleStartEvent} />
        </div>

        {/* Right side-hud */}
        <SceneRightRail
          dark={dark}
          onToggleTheme={() => setDark(!dark)}
          onOpenDict={() => setShowDictPanel(true)}
          onOpenHistory={() => setShowHistory(true)}
          onOpenSettings={() => setShowSettings(true)}
        />
      </div>

      {/* Bottom HUD */}
      <div className="hud-bottom">
        <div className="hud-bottom-item">Day {state.day} · {state.slot}</div>
        <div className="hud-bottom-item">
          AP <b>{state.pointsLeft}</b> / {POINTS_PER_SLOT}
        </div>
        <div className="hud-bottom-dots">
          <span className="hud-bottom-dot done" />
          <span className="hud-bottom-dot done" />
          <span className="hud-bottom-dot now" />
        </div>
      </div>

      {/* Dictionary Overlay */}
      {showDictPanel && createPortal(
        <DictionaryOverlay
          dict={dict}
          learnedWordIds={state.learnedWordIds}
          settings={settings}
          onClose={() => setShowDictPanel(false)}
        />,
        document.body
      )}

      {/* Dialogue History Overlay */}
      {showHistory && createPortal(
        <DialogueHistory entries={dialogueHistory} onClose={() => setShowHistory(false)} />,
        document.body
      )}

      {/* Settings Overlay */}
      {showSettings && createPortal(
        <SettingsOverlay
          volumes={settings}
          dark={dark}
          onUpdateVolume={updateSetting}
          onToggleTheme={() => setDark(!dark)}
          onClose={() => setShowSettings(false)}
        />,
        document.body
      )}
    </div>
  );
}
