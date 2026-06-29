import React from 'react';

interface SettingsOverlayProps {
  volumes: { musicVol: number; sfxVol: number; speechVol: number };
  dark: boolean;
  onUpdateVolume: (key: string, value: number) => void;
  onToggleTheme: () => void;
  onClose: () => void;
}

export function SettingsOverlay({ volumes, dark, onUpdateVolume, onToggleTheme, onClose }: SettingsOverlayProps) {
  return React.createElement('div', {
    className: 'ov',
    onClick: (e: React.MouseEvent) => { if (e.target === e.currentTarget) onClose(); },
  },
    React.createElement('div', { className: 'ov-box', style: { maxWidth: 400 } },
      React.createElement('div', { className: 'ov-head' },
        React.createElement('div', { className: 'ov-head-d' }, '⚙️'),
        React.createElement('h2', null, 'Settings / 设置'),
        React.createElement('p', null, '调整游戏体验'),
        React.createElement('button', { className: 'ov-x', onClick: onClose }, '\u{2715}'),
      ),
      React.createElement('div', { className: 'ov-body', style: { padding: '20px 24px' } },
        // Music
        React.createElement('div', { style: { marginBottom: 18 } },
          React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', marginBottom: 6 } },
            React.createElement('span', { style: { fontSize: 13, color: 'var(--text)' } }, '\u{1F3B5} Music / 音乐'),
            React.createElement('span', { style: { fontSize: 12, color: 'var(--pink)', fontWeight: 700 } }, String(volumes.musicVol)),
          ),
          React.createElement('input', {
            type: 'range', min: 0, max: 100, value: volumes.musicVol,
            onChange: (e: any) => onUpdateVolume('musicVol', Number(e.target.value)),
            style: { width: '100%', accentColor: 'var(--pink)' },
          }),
        ),
        // SFX
        React.createElement('div', { style: { marginBottom: 18 } },
          React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', marginBottom: 6 } },
            React.createElement('span', { style: { fontSize: 13, color: 'var(--text)' } }, '\u{1F514} Sound FX / 音效'),
            React.createElement('span', { style: { fontSize: 12, color: 'var(--pink)', fontWeight: 700 } }, String(volumes.sfxVol)),
          ),
          React.createElement('input', {
            type: 'range', min: 0, max: 100, value: volumes.sfxVol,
            onChange: (e: any) => onUpdateVolume('sfxVol', Number(e.target.value)),
            style: { width: '100%', accentColor: 'var(--pink)' },
          }),
        ),
        // NPC Speech
        React.createElement('div', { style: { marginBottom: 18 } },
          React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', marginBottom: 6 } },
            React.createElement('span', { style: { fontSize: 13, color: 'var(--text)' } }, '\u{1F5E3}\u{FE0F} NPC Speech / 人物语音'),
            React.createElement('span', { style: { fontSize: 12, color: 'var(--pink)', fontWeight: 700 } }, String(volumes.speechVol)),
          ),
          React.createElement('input', {
            type: 'range', min: 0, max: 100, value: volumes.speechVol,
            onChange: (e: any) => onUpdateVolume('speechVol', Number(e.target.value)),
            style: { width: '100%', accentColor: 'var(--pink)' },
          }),
        ),
        // Theme toggle
        React.createElement('div', {
          style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTop: '1px solid var(--line, rgba(150,110,95,0.14))' },
        },
          React.createElement('span', { style: { fontSize: 13, color: 'var(--text)' } }, dark ? '\u{1F319} Dark Mode' : '\u{2600}\u{FE0F} Light Mode'),
          React.createElement('button', {
            onClick: onToggleTheme,
            className: 'hud-btn',
            style: { fontSize: 11, padding: '4px 12px', color: 'var(--pink)', borderColor: 'var(--pink-line)' },
          }, dark ? '切换日间' : '切换夜间'),
        ),
      ),
    ),
  );
}
