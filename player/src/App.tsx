import React, { useState, useCallback, useEffect } from 'react';
import { GameLoop } from './components/GameLoop';
import { loadGameDataFromFile } from './data/game-loader';
import type { GameData } from './data/types';

export function App() {
  const [gameData, setGameData] = useState<GameData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gameKey, setGameKey] = useState(0);
  const [loading, setLoading] = useState(true);

  // Auto-load default.json on startup
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/data/default.json');
        if (res.ok) {
          const json = await res.text();
          const fakeFile = new File([json], 'default.json', { type: 'application/json' });
          const data = await loadGameDataFromFile(fakeFile);
          setGameData(data);
          setGameKey(k => k + 1);
        }
      } catch { /* fall through to manual load */ }
      setLoading(false);
    })();
  }, []);

  const handleFileLoad = useCallback(async (file: File) => {
    try {
      setError(null);
      const data = await loadGameDataFromFile(file);
      setGameData(data);
      setGameKey(k => k + 1);
    } catch (e: any) {
      setError(e.message || 'Failed to load game data');
    }
  }, []);

  const handleNewGame = useCallback(() => {
    setGameKey(k => k + 1);
  }, []);

  const handleImportClick = useCallback(() => {
    fileRef.current?.click();
  }, []);

  const fileRef = React.useRef<HTMLInputElement>(null);

  // ── No data: loading or manual load screen ──
  if (!gameData) {
    return (
      <div className="app">
        <div className="hud">
          <div className="hud-left">
            <span className="hud-flower">{'\u{1F33A}'}</span>
            <span className="hud-title">Language Tour</span>
            <span className="hud-sub">ALOHA HAWAII</span>
          </div>
        </div>

        <div style={{
          flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          gap: 12,
        }}>
          {loading ? (
            <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Loading...</div>
          ) : (
            <>
              <div style={{ fontSize: 56, marginBottom: 4 }}>{'\u{1F33A}'}</div>
              <h1 style={{ fontFamily: 'var(--f-display)', color: 'var(--text)', fontSize: 24, fontWeight: 700 }}>
                Welcome to Hawaii
              </h1>
              <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
                Load a game data file to begin your journey
              </p>
              <input
                type="file" accept=".json" style={{ display: 'none' }} ref={fileRef}
                onChange={(e: any) => { const f = e.target.files?.[0]; if (f) handleFileLoad(f); }}
              />
              <button
                onClick={() => fileRef.current?.click()}
                className="hud-btn"
                style={{ color: 'var(--pink)', borderColor: 'var(--pink-line)', fontSize: 13, padding: '10px 24px', marginTop: 8 }}
              >
                {'\u{1F4C2}'} Load Game Data (.json)
              </button>
              {error ? <p style={{ color: 'var(--coral)', fontSize: 13 }}>{error}</p> : null}
            </>
          )}
        </div>
      </div>
    );
  }

  // ── Data loaded: game loop ──
  return (
    <>
      <input
        type="file" accept=".json" style={{ display: 'none' }} ref={fileRef}
        onChange={(e: any) => { const f = e.target.files?.[0]; if (f) handleFileLoad(f); }}
      />
      <GameLoop key={gameKey} gameData={gameData} onNewGame={handleNewGame} onImport={handleImportClick} />
    </>
  );
}
