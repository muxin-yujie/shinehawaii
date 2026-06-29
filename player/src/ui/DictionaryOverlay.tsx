import React, { useState, useMemo } from 'react';
import { DICT_CATEGORIES } from '../data/types';

interface DictionaryOverlayProps {
  dict: any[];
  learnedWordIds: string[];
  settings?: { musicVol: number; sfxVol: number; speechVol: number };
  onClose: () => void;
}

export function DictionaryOverlay({ dict, learnedWordIds, settings, onClose }: DictionaryOverlayProps) {
  const [detailWord, setDetailWord] = useState<any | null>(null);
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const collected = useMemo(() => dict.filter((d: any) => learnedWordIds.includes(d.id)), [dict, learnedWordIds]);

  // 按分类筛
  const filtered = useMemo(() => {
    if (activeFilter === 'all') return collected;
    return collected.filter((w: any) => w.category === activeFilter);
  }, [collected, activeFilter]);

  // 各分类已收集数量
  const catCounts = useMemo(() => {
    const m: Record<string, number> = {};
    DICT_CATEGORIES.forEach(c => { m[c.value] = collected.filter((w: any) => w.category === c.value).length; });
    return m;
  }, [collected]);

  // 分类标签列表：所有分类都显示，数量为0也显示
  const filterTabs = useMemo(() => {
    const tabs = [{ value: 'all', label: '全部', icon: '📖', count: collected.length }];
    DICT_CATEGORIES.forEach(c => {
      tabs.push({ value: c.value, label: c.label, icon: c.icon, count: catCounts[c.value] || 0 });
    });
    return tabs;
  }, [collected, catCounts]);

  const catInfo = detailWord?.category ? DICT_CATEGORIES.find(c => c.value === detailWord.category) : null;

  // ═══════════ Detail overlay ═══════════
  if (detailWord) {
    return React.createElement('div', {
      className: 'ov',
      onClick: (e: React.MouseEvent) => { if (e.target === e.currentTarget) { e.stopPropagation(); setDetailWord(null); } },
    },
      React.createElement('div', { className: 'ov-box', style: { maxWidth: 440 } },
        React.createElement('div', { className: 'ov-head', style: { background: 'linear-gradient(180deg, var(--pink-tint), rgba(236,72,153,0.02))' } },
          React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 } },
            React.createElement('button', {
              onClick: () => setDetailWord(null),
              style: { background: 'none', border: 'none', cursor: 'pointer', fontSize: 20, color: 'var(--pink)', padding: 0, lineHeight: 1 },
            }, '\u{2190}'),
            catInfo ? React.createElement('span', { style: { fontSize: 11, fontWeight: 700, color: 'var(--pink)', fontFamily: 'var(--f-mono)', letterSpacing: '0.06em', textTransform: 'uppercase', background: 'rgba(236,72,153,0.08)', padding: '3px 10px', borderRadius: 'var(--r-pill)' } }, catInfo.icon + ' ' + catInfo.label) : null,
          ),
          React.createElement('h2', { style: { fontFamily: 'var(--f-display)', fontSize: 26, fontWeight: 900, fontStyle: 'italic', color: 'var(--pink)', margin: 0, lineHeight: 1.15 } }, detailWord.word),
          detailWord.phonetic ? React.createElement('div', { style: { fontSize: 12, color: 'var(--text-faint)', fontFamily: 'var(--f-quote)', fontStyle: 'italic', marginTop: 6 } }, detailWord.phonetic) : null,
        ),
        React.createElement('div', { className: 'ov-body', style: { padding: '20px 24px' } },
          React.createElement('div', { style: { marginBottom: 18 } },
            React.createElement('div', { style: { fontSize: 10, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6, fontFamily: 'var(--f-mono)', fontWeight: 700 } }, '\u{1F4D6} 释义'),
            React.createElement('div', { style: { fontSize: 17, color: 'var(--text)', fontWeight: 700, fontFamily: 'var(--f-serif-sc)', lineHeight: 1.4 } }, detailWord.translation || '(暂无释义)'),
          ),
          detailWord.explanation ? React.createElement('div', { style: { marginBottom: 18, padding: '14px 16px', borderRadius: 'var(--r-md)', background: 'var(--gold-tint)', border: '1px solid var(--gold-line)' } },
            React.createElement('div', { style: { fontSize: 10, color: 'var(--gold)', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 8, fontFamily: 'var(--f-mono)', fontWeight: 700 } }, '\u{1F4A1} Culture Note'),
            React.createElement('div', { style: { fontSize: 12.5, color: 'var(--text-mid)', lineHeight: 1.7 } }, detailWord.explanation),
          ) : null,
          React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' } },
            React.createElement('span', { className: 'dp-card-tag ' + (detailWord.type === 'culture' ? 'hawaiian' : 'english'), style: { fontSize: 10 } }, detailWord.type === 'culture' ? '\u{1F33A} 文化词' : '\u{1F4D6} 旅途词汇'),
            React.createElement('button', {
              onClick: () => {
                const src = detailWord.audio
                  ? `/api/dict/audio?url=${encodeURIComponent(detailWord.audio)}`
                  : `/api/dict/audio?word=${encodeURIComponent(detailWord.word)}`;
                const a = new Audio(src);
                a.volume = (settings?.speechVol ?? 80) / 100;
                a.play().catch(() => {});
              },
              style: { marginLeft: 'auto', padding: '7px 16px', borderRadius: 'var(--r-pill)', border: '1px solid var(--pink-line)', background: 'transparent', color: 'var(--pink)', cursor: 'pointer', fontSize: 11, fontWeight: 600, fontFamily: 'var(--f-mono)' },
            }, '\u{1F50A} 听发音'),
          ),
        ),
      ),
    );
  }

  // ═══════════ Card grid ═══════════
  return React.createElement('div', {
    className: 'ov',
    onClick: (e: React.MouseEvent) => { if (e.target === e.currentTarget) { e.stopPropagation(); onClose(); } },
  },
    React.createElement('div', { className: 'ov-box' },
      React.createElement('div', { className: 'ov-head' },
        React.createElement('div', { className: 'ov-head-d' }, '\u{2726}  \u{1F4D6}  \u{2726}'),
        React.createElement('h2', null, 'Travel Dictionary'),
        React.createElement('p', null, '旅途中遇到的每一个新词，都是文化的窗口'),
        React.createElement('button', { className: 'ov-x', onClick: onClose }, '\u{2715}'),
      ),
      React.createElement('div', { className: 'ov-body' },
        // Stats
        React.createElement('div', { className: 'dp-stats', style: { marginBottom: 14 } },
          [
            { n: dict.length, l: '总收录' },
            { n: dict.filter((d: any) => d.type === 'culture').length, l: '文化词' },
            { n: collected.length, l: '已收集' },
            { n: dict.length > 0 ? Math.round(collected.length / dict.length * 100) + '%' : '0%', l: '收集进度' },
          ].map((s: any, i: number) =>
            React.createElement('div', { key: i, className: 'dp-stat' },
              React.createElement('div', { className: 'dp-stat-num' }, String(s.n)),
              React.createElement('div', { className: 'dp-stat-label' }, s.l),
            ),
          ),
        ),
        // Category filter tabs
        React.createElement('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 16 } },
          filterTabs.map(tab =>
            React.createElement('button', {
              key: tab.value,
              onClick: () => setActiveFilter(tab.value),
              style: {
                display: 'inline-flex', alignItems: 'center', gap: 5,
                padding: '5px 12px', borderRadius: 'var(--r-pill)',
                border: activeFilter === tab.value ? '2px solid var(--pink-line)' : '1px solid var(--line)',
                background: activeFilter === tab.value ? 'var(--pink-tint)' : 'transparent',
                color: activeFilter === tab.value ? 'var(--pink)' : 'var(--text-muted)',
                fontWeight: activeFilter === tab.value ? 700 : 500,
                fontSize: 11, cursor: 'pointer',
                fontFamily: 'var(--f-mono)', letterSpacing: '0.03em',
                transition: 'all 0.15s var(--ease)',
              },
            },
              React.createElement('span', null, tab.icon),
              React.createElement('span', null, tab.label),
              React.createElement('span', { style: { opacity: 0.6, fontSize: 10 } }, String(tab.count)),
            ),
          ),
        ),
        // Cards
        collected.length === 0
          ? React.createElement('div', { style: { textAlign: 'center', padding: '40px 0', color: 'var(--text-light)' } },
              React.createElement('div', { style: { fontSize: 36, opacity: 0.12, marginBottom: 6 } }, '\u{1F4D6}'),
              React.createElement('div', { style: { fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--f-quote)', fontStyle: 'italic' } },
                '旅途中遇到带高亮的词，点击即可收录'),
            )
          : React.createElement('div', { className: 'dp-grid' },
              filtered.map((w: any, i: number) => {
                const ci = w.category ? DICT_CATEGORIES.find(c => c.value === w.category) : null;
                return React.createElement('div', {
                  key: w.id || i, className: 'dp-card',
                  style: { cursor: 'pointer' },
                  onClick: () => setDetailWord(w),
                },
                  React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 2 } },
                    React.createElement('div', { className: 'dp-card-word' }, w.word),
                    React.createElement('div', { style: { display: 'flex', gap: 3, flexWrap: 'wrap' } },
                      ci ? React.createElement('span', { className: 'dp-card-tag', style: { background: 'rgba(255,105,180,0.08)', color: '#BE185D', fontSize: 9 } }, ci.icon + ' ' + ci.label) : null,
                      w.type ? React.createElement('span', { className: 'dp-card-tag ' + (w.type === 'culture' ? 'hawaiian' : 'english') }, w.type === 'culture' ? '\u{1F33A} 文化词' : '\u{1F4D6} 旅途词汇') : null,
                    ),
                  ),
                  w.phonetic ? React.createElement('div', { className: 'dp-card-pron' }, w.phonetic) : null,
                  w.translation ? React.createElement('div', { className: 'dp-card-def' }, w.translation) : null,
                  w.type === 'culture' && w.explanation ? React.createElement('div', { className: 'dp-card-culture' },
                    React.createElement('div', { className: 'dp-card-culture-k' }, '\u{1F4A1} Culture Note'),
                    React.createElement('div', { className: 'dp-card-culture-t' }, w.explanation.slice(0, 80) + (w.explanation.length > 80 ? '…' : '')),
                  ) : null,
                  React.createElement('div', { className: 'dp-card-btns' },
                    React.createElement('button', {
                      className: 'dp-card-btn',
                      onClick: (e: React.MouseEvent) => {
                        e.stopPropagation();
                        const src = w.audio
                          ? `/api/dict/audio?url=${encodeURIComponent(w.audio)}`
                          : `/api/dict/audio?word=${encodeURIComponent(w.word)}`;
                        const a = new Audio(src);
                        a.volume = (settings?.speechVol ?? 80) / 100;
                        a.play().catch(() => {});
                      },
                    }, '\u{1F50A} 发音'),
                    React.createElement('span', { style: { fontSize: 9, color: 'var(--pink)', opacity: 0.6, fontFamily: 'var(--f-mono)', marginLeft: 10 } }, '点击查看详情 \u{2192}'),
                  ),
                );
              }),
            ),
      ),
    ),
  );
}
