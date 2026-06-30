import React from 'react';
import { stripStars } from '@shared/dialogueRuntime.js';
import { DictionaryHighlight } from '../ui/DictionaryHighlight';
import type { SceneElement, Character } from '../data/types';

interface DqState {
  queue: any[];
  idx: number;
  line: any;
  loading: boolean;
}

interface DialogueTextboxProps {
  element: SceneElement | undefined;
  dq: DqState;
  isPlayerTurn: boolean;
  input: string;
  listening: boolean;
  dict: any[];
  learnedWordIds: string[];
  npcChar: Character | null;
  onInputChange: (value: string) => void;
  onSend: () => void;
  onToggleSTT: () => void;
  onAdvance: () => void;
  onWordsCollected: (wordIds: string[]) => void;
}

export function DialogueTextbox({
  element: el,
  dq,
  isPlayerTurn,
  input,
  listening,
  dict,
  learnedWordIds,
  npcChar,
  onInputChange,
  onSend,
  onToggleSTT,
  onAdvance,
  onWordsCollected,
}: DialogueTextboxProps) {
  const collectOne = (id: string) => onWordsCollected([id]);

  return React.createElement('div', { className: 'textbox' },
    // MODE 1: Content
    !isPlayerTurn && React.createElement(React.Fragment, null,
      el?.type === 'dialogue' && dq.line ? React.createElement('div', { className: 'tb-speaker' },
        React.createElement('span', { className: 'tb-speaker-name' },
          dq.line.type === 'player' ? '\u{1F4AC} 我' : (npcChar ? `${npcChar.emoji || '\u{1F33A}'} ${npcChar.name}`.trim() : 'NPC')),
      ) : el?.type === 'narration' ? React.createElement('div', { className: 'tb-speaker' },
        React.createElement('span', { className: 'tb-speaker-name' }, '\u{2726} 旁白'),
      ) : el?.type === 'monologue' ? React.createElement('div', { className: 'tb-speaker' },
        React.createElement('span', { className: 'tb-speaker-name' }, '\u{1F4AD} 我'),
      ) : el?.type === 'system' ? React.createElement('div', { className: 'tb-speaker' },
        React.createElement('span', { className: 'tb-speaker-name' }, '\u{1F916} 系统'),
      ) : el?.type === 'choice' ? React.createElement('div', { className: 'tb-speaker' },
        React.createElement('span', { className: 'tb-speaker-name' }, '\u{1F500} 做出选择'),
      ) : null,

      el?.type === 'narration' ? React.createElement('div', { className: 'tb-content', onClick: onAdvance },
        el.textEn ? React.createElement(React.Fragment, null,
          React.createElement('div', { className: 'tb-en narration' }, React.createElement(DictionaryHighlight, { text: el.textEn, dictionary: dict, tag: 'span', className: 'tb-en narration', learnedWordIds, onCollect: collectOne })),
          el.textZh && React.createElement('p', { className: 'tb-zh narration' }, el.textZh),
        ) : React.createElement('p', { style: { color: '#ccc', textAlign: 'center' } }, '无旁白内容'),
        React.createElement('span', { className: 'tb-advance' }, 'CONTINUE \u{25B8}'),
      ) : el?.type === 'dialogue' ? (
        dq.line?.type === 'npc_action' ? React.createElement('div', { className: 'tb-content tb-content-action', onClick: onAdvance },
          React.createElement('p', { className: 'tb-action-narration' }, dq.line.zh),
          React.createElement('span', { className: 'tb-advance' }, '\u{25B8}'),
        ) : dq.line ? React.createElement('div', { className: 'tb-content', onClick: onAdvance },
          React.createElement('div', { className: `tb-en${dq.line.type === 'player' ? ' player-text' : ''}` },
            React.createElement(DictionaryHighlight, { text: stripStars(dq.line.en || '\u{2026}'), dictionary: dict, tag: 'span', className: `tb-en${dq.line.type === 'player' ? ' player-text' : ''}`, learnedWordIds, onCollect: collectOne })),
          dq.line.zh && React.createElement('p', { className: 'tb-zh' }, dq.line.zh),
          dq.line.type === 'npc' && React.createElement('span', { className: 'tb-advance' }, 'CONTINUE \u{25B8}'),
        ) : React.createElement('div', { className: 'tb-content' },
          React.createElement('p', { style: { color: '#ccc', textAlign: 'center', fontStyle: 'italic' } }, '点击发送开始对话'),
        )
      ) : el?.type === 'monologue' ? React.createElement('div', { className: 'tb-content', onClick: onAdvance },
        el.textEn ? React.createElement('div', { className: 'tb-en narration' }, React.createElement(DictionaryHighlight, { text: el.textEn, dictionary: dict, tag: 'span', className: 'tb-en narration', learnedWordIds, onCollect: collectOne })) : null,
        el.textZh ? React.createElement('p', { className: 'tb-zh narration' }, el.textZh) : null,
        !el.textEn && !el.textZh ? React.createElement('p', { style: { color: '#ccc', textAlign: 'center' } }, '无独白内容') : null,
        React.createElement('span', { className: 'tb-advance' }, 'CONTINUE \u{25B8}'),
      ) : el?.type === 'system' ? React.createElement('div', { className: 'tb-content', onClick: onAdvance },
        el.textZh ? React.createElement('p', { className: 'tb-zh', style: { color: '#555', fontStyle: 'normal' } }, '\u{1F916} ' + el.textZh) :
        React.createElement('p', { style: { color: '#ccc', textAlign: 'center' } }, '无系统提示'),
        React.createElement('span', { className: 'tb-advance' }, 'CONTINUE \u{25B8}'),
      ) : el?.type === 'choice' ? React.createElement('div', { className: 'tb-content', style: { display: 'flex', alignItems: 'center', justifyContent: 'center' } },
        React.createElement('p', { style: { color: 'var(--pink)', textAlign: 'center', fontSize: 15, fontWeight: 600 } }, '🔀 点选画面中的粉色圆点做出选择'),
      ) : null
    ),
    // MODE 2: Player input
    isPlayerTurn && React.createElement('div', { className: 'tb-input' },
      React.createElement('div', { className: 'tb-speaker' },
        React.createElement('span', { className: 'tb-speaker-name' }, '\u{1F4AC} 你的回合'),
        React.createElement('span', { className: 'tb-speaker-kind' }, 'RESPOND IN ENGLISH'),
      ),
      React.createElement('input', {
        className: 'tb-input-field',
        placeholder: listening ? '\u{1F3A4} 正在聆听……' : '在这里用英语回应他的话……',
        value: input,
        onChange: (e: any) => onInputChange(e.target.value),
        onKeyDown: (e: any) => { if (e.key === 'Enter') onSend(); },
        disabled: dq.loading || listening,
        autoFocus: !listening,
      }),
      React.createElement('button', {
        className: 'btn-s',
        onClick: onToggleSTT,
        disabled: dq.loading,
        style: {
          background: listening ? 'var(--pink)' : 'transparent',
          color: listening ? '#fff' : 'var(--pink)',
          border: '1px solid var(--pink-line)',
          fontSize: 16, padding: '6px 10px', borderRadius: 'var(--r-sm)',
          transition: 'all .2s',
        },
        title: '语音输入',
      }, listening ? '\u{1F534}' : '\u{1F3A4}'),
      React.createElement('button', { className: 'btn-s', onClick: onSend, disabled: dq.loading || listening || !input.trim() }, '发送'),
    ),
  );
}
