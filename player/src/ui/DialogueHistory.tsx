import React from 'react';

interface HistoryEntry {
  day: string;
  timeSlot: string;
  npcName: string;
  npcEmoji: string;
  location: string;
  lines: { speaker: string; en: string; zh: string }[];
}

interface DialogueHistoryProps {
  entries: HistoryEntry[];
  onClose: () => void;
}

export function DialogueHistory({ entries, onClose }: DialogueHistoryProps) {
  return React.createElement('div', {
    className: 'ov',
    onClick: (e: React.MouseEvent) => { if (e.target === e.currentTarget) onClose(); },
  },
    React.createElement('div', { className: 'ov-box' },
      React.createElement('div', { className: 'ov-head' },
        React.createElement('div', { className: 'ov-head-d' }, '\u{1F4AC}'),
        React.createElement('h2', null, '对话历史'),
        React.createElement('p', null, '每一次交谈，都是旅行的印记'),
        React.createElement('button', { className: 'ov-x', onClick: onClose }, '\u{2715}'),
      ),
      React.createElement('div', { className: 'ov-body' },
        entries.length === 0
          ? React.createElement('div', { style: { textAlign: 'center', padding: '60px 0', color: 'var(--text-light)' } },
              React.createElement('div', { style: { fontSize: 36, opacity: 0.15, marginBottom: 8 } }, '\u{1F4AC}'),
              React.createElement('div', { style: { fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--f-quote)', fontStyle: 'italic' } },
                '还没有和任何人交谈过'),
            )
          : React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
              [...entries].reverse().map((entry, i) =>
                React.createElement('div', {
                  key: i,
                  style: {
                    background: 'var(--surface-2)', borderRadius: 'var(--r-md)',
                    border: '1px solid var(--line)', padding: '14px 16px',
                  },
                },
                  // Header
                  React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 } },
                    React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                      React.createElement('span', { style: { fontSize: 20 } }, entry.npcEmoji || '\u{1F33A}'),
                      React.createElement('div', null,
                        React.createElement('div', { style: { fontSize: 13, fontWeight: 700, color: 'var(--text)' } }, entry.npcName),
                        React.createElement('div', { style: { fontSize: 10, color: 'var(--text-faint)', fontFamily: 'var(--f-mono)', letterSpacing: '0.04em' } },
                          `Day ${entry.day} · ${entry.timeSlot} · ${entry.location}`,
                        ),
                      ),
                    ),
                  ),
                  // Lines
                  React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
                    entry.lines.map((line, j) =>
                      React.createElement('div', {
                        key: j,
                        style: {
                          fontSize: 12, lineHeight: 1.6,
                          color: line.speaker === 'player' ? 'var(--text-muted)' : 'var(--text)',
                          fontStyle: line.speaker !== 'player' ? 'italic' : 'normal',
                          fontFamily: line.speaker !== 'player' ? 'var(--f-quote)' : 'inherit',
                          paddingLeft: line.speaker === 'player' ? 16 : 0,
                        },
                      },
                        line.speaker !== 'player'
                          ? React.createElement(React.Fragment, null,
                              React.createElement('span', { style: { fontSize: 11, color: 'var(--pink)', fontWeight: 700, fontStyle: 'normal', fontFamily: 'var(--f-mono)' } }, line.speaker === 'npc' ? entry.npcName.split('·')[0] || entry.npcName : line.speaker),
                              ': ', line.en,
                            )
                          : React.createElement(React.Fragment, null,
                              '\u{1F4AC} ', line.en,
                            ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
      ),
    ),
  );
}
