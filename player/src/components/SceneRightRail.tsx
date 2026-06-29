import React from 'react';

interface SceneRightRailProps {
  dark: boolean;
  onToggleTheme: () => void;
  onOpenDict: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
}

export function SceneRightRail({ dark, onToggleTheme, onOpenDict, onOpenHistory, onOpenSettings }: SceneRightRailProps) {
  return React.createElement('aside', { className: 'side-hud' },
    React.createElement('div', { className: 'side-hud-top' },
      React.createElement('div', { className: 'side-hud-mark' }, 'LT'),
      React.createElement('div', { className: 'side-hud-mini' }, 'ALOHA'),
    ),
    React.createElement('div', { className: 'side-hud-stack' },
      React.createElement('button', { className: 'side-hud-btn primary', title: 'Journal' },
        React.createElement('span', { className: 'side-hud-ic' }, '\u{1F4D3}'), React.createElement('span', { className: 'side-hud-tip' }, 'Journal')),
      React.createElement('button', { className: 'side-hud-btn', title: '对话历史', onClick: onOpenHistory },
        React.createElement('span', { className: 'side-hud-ic' }, '\u{1F4AC}'), React.createElement('span', { className: 'side-hud-tip' }, 'History')),
      React.createElement('button', { className: 'side-hud-btn', title: 'Dictionary', onClick: onOpenDict },
        React.createElement('span', { className: 'side-hud-ic' }, '\u{1F4D6}'), React.createElement('span', { className: 'side-hud-tip' }, 'Dict')),
      React.createElement('button', { className: 'side-hud-btn', title: 'Settings', onClick: onOpenSettings },
        React.createElement('span', { className: 'side-hud-ic' }, '⚙️'), React.createElement('span', { className: 'side-hud-tip' }, '设置')),
    ),
    React.createElement('div', { className: 'side-hud-bottom' },
      React.createElement('button', { className: 'side-hud-btn muted', title: 'Theme', onClick: onToggleTheme },
        React.createElement('span', { className: 'side-hud-ic' }, dark ? '\u{1F319}' : '\u{2600}\u{FE0F}'), React.createElement('span', { className: 'side-hud-tip' }, 'Theme')),
    ),
  );
}
