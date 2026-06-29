import React, { useState } from 'react';
import type { DictionaryEntry } from '../data/types';

interface DictFlipCardProps {
  entry: DictionaryEntry;
  collected: boolean;
  settings?: { speechVol: number };
}

/**
 * 文化词可翻转卡片。
 * - 正面：分类 + 词条 + 音标 + 翻转提示
 * - 反面：释义 + 文化说明 + 发音按钮
 * - 未收集：迷雾遮罩 + 线索提示
 */
export function DictFlipCard({ entry, collected, settings }: DictFlipCardProps) {
  const [flipped, setFlipped] = useState(false);
  // 旅途词汇不翻转，简单展示
  if (entry.type === 'travel') {
    return React.createElement('div', { className: 'dp-card' },
      React.createElement('div', { className: 'dp-card-word' }, entry.word),
      entry.phonetic ? React.createElement('div', { className: 'dp-card-pron' }, entry.phonetic) : null,
      entry.translation ? React.createElement('div', { className: 'dp-card-def' }, entry.translation) : null,
      entry.explanation ? React.createElement('div', { className: 'dp-card-culture' },
        React.createElement('div', { className: 'dp-card-culture-k' }, '\u{1F4A1} Culture Note'),
        React.createElement('div', { className: 'dp-card-culture-t' }, entry.explanation),
      ) : null,
      React.createElement('div', { className: 'dp-card-btns' },
        React.createElement('button', {
          className: 'dp-card-btn',
          onClick: () => {
            const src = entry.audio
              ? `/api/dict/audio?url=${encodeURIComponent(entry.audio)}`
              : `/api/dict/audio?word=${encodeURIComponent(entry.word)}`;
            const a = new Audio(src);
            a.volume = (settings?.speechVol ?? 80) / 100;
            a.play().catch(() => {});
          },
        }, '\u{1F50A} 发音'),
      ),
    );
  }

  // 未收集的文化词 → 迷雾卡
  if (!collected) {
    const hint = entry.bonusHint || '继续探索夏威夷，和当地人聊聊…';
    return React.createElement('div', { className: 'dp-card dp-card--locked' },
      React.createElement('div', { className: 'dp-card-locked-icon' }, '\u{1F512}'),
      React.createElement('div', { className: 'dp-card-locked-word' }, '？？？'),
      React.createElement('div', { className: 'dp-card-locked-hint' }, '\u{1F4A1} ', hint),
    );
  }

  // 已收集的文化词 → 可翻转卡片
  const flipClass = 'dp-card dp-card--flip' + (flipped ? ' flipped' : '');
  return React.createElement('div', {
    className: flipClass,
    onClick: () => setFlipped(!flipped),
  },
    // 正面
    React.createElement('div', { className: 'flip-front' },
      React.createElement('div', { className: 'flip-category' },
        '\u{1F3F7}\u{FE0F} ', entry.category || '文化词',
      ),
      React.createElement('div', { className: 'flip-word' }, entry.word),
      entry.phonetic ? React.createElement('div', { className: 'flip-phonetic' }, entry.phonetic) : null,
      React.createElement('div', { className: 'flip-hint' }, '\u{1F449} 点击翻转查看释义'),
    ),
    // 反面
    React.createElement('div', { className: 'flip-back' },
      React.createElement('div', { className: 'flip-back-hint' }, '\u{21BA} 翻回正面'),
      React.createElement('div', { className: 'flip-translation' }, entry.translation || '(暂无释义)'),
      entry.explanation ? React.createElement('div', { className: 'flip-explanation' },
        React.createElement('div', { className: 'flip-explanation-label' }, '\u{1F4A1} Culture Note'),
        React.createElement('div', { className: 'flip-explanation-text' }, entry.explanation),
      ) : null,
      React.createElement('div', { className: 'flip-btns' },
        React.createElement('button', {
          className: 'dp-card-btn',
          onClick: (e: React.MouseEvent) => {
            e.stopPropagation();
            const src = entry.audio
              ? `/api/dict/audio?url=${encodeURIComponent(entry.audio)}`
              : `/api/dict/audio?word=${encodeURIComponent(entry.word)}`;
            const a = new Audio(src);
            a.volume = (settings?.speechVol ?? 80) / 100;
            a.play().catch(() => {});
          },
        }, '\u{1F50A} 发音'),
        React.createElement('span', { className: 'flip-collected' }, '\u{2705} 已收录'),
      ),
    ),
  );
}
