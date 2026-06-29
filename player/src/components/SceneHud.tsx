import React from 'react';

interface SceneHudProps {
  dark: boolean;
  onToggleTheme: () => void;
}

export function SceneHud({ dark, onToggleTheme }: SceneHudProps) {
  return React.createElement('div', { className: 'hud' },
    React.createElement('div', { className: 'hud-left' },
      React.createElement('span', { className: 'hud-flower' }, '\u{1F33A}'),
      React.createElement('span', { className: 'hud-title' }, 'Language Tour'),
      React.createElement('span', { className: 'hud-sub' }, 'ALOHA HAWAII'),
    ),
    React.createElement('div', { className: 'hud-right' },
      React.createElement('button', { className: 'hud-btn', onClick: onToggleTheme },
        React.createElement('span', { className: 'hud-btn-icon' }, dark ? '\u{1F319}' : '\u{2600}\u{FE0F}'), ' Theme'),
    ),
  );
}
