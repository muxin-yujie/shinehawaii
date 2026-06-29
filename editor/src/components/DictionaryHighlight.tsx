import React, { useMemo, useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

function getDictIcon(entry: { word: string; translation?: string; explanation: string }): string {
  const txt = (entry.word + ' ' + (entry.translation || '') + ' ' + entry.explanation).toLowerCase();
  if (/drink|cocktail|mai tai|blue hawaii|lava flow|pog|beer|wine|juice|coffee|kona/.test(txt)) return '🍹';
  if (/food|poke|spam|malasada|loco moco|saimin|manapua|pig|kalua|poi|haupia|shave ice|dessert|nut|macadamia|li hing/.test(txt)) return '🍽️';
  if (/ocean|sea|wave|surf|beach|bay|coast|water|snorkel|whale|turtle|honu|coral|reef/.test(txt)) return '🌊';
  if (/volcano|lava|pele|kilauea|mauna|haleakala|crater|fire/.test(txt)) return '🌋';
  if (/mountain|trail|hike|canyon|valley|road to|cliff|waterfall/.test(txt)) return '⛰️';
  if (/flower|lei|plumeria|hibiscus|tuberose|maile|plant|garden|monstera|bird of paradise/.test(txt)) return '🌸';
  if (/hula|dance|music|ukulele|guitar|slack key|song|drum|merrie monarch|iz |israel|fire knife|haka/.test(txt)) return '🎵';
  if (/king|queen|royal|palace|kamehameha|liliuokalani|chief|kahuna|heiau|temple/.test(txt)) return '👑';
  if (/shirt|muumuu|holoku|palaka|dress|fashion|aloha shirt|jewelry|shell|bracelet|heirloom/.test(txt)) return '👗';
  if (/pearl|momi|necklace|gold|puka|niihau|cowrie|pohaku/.test(txt)) return '💎';
  if (/language|word|pidgin|hawaiian|aloha|mahalo|ohana|hui|pau|kapu|wahine|kane|keiki|kokua|howzit|da kine|slippah|lanai|talk story/.test(txt)) return '🗣️';
  if (/airport|plane|travel|flight|trip|tour|visit|hotel|resort/.test(txt)) return '✈️';
  if (/war|military|pearl harbor|uss |442nd|regiment|battalion|soldier|attack/.test(txt)) return '⚓';
  if (/fish|fishing|ocean|boat|canoe|outrigger|sail|voyage|navigate/.test(txt)) return '⛵';
  if (/sunset|sunrise|rainbow|sky|star|cloud|weather|rain|wind/.test(txt)) return '🌈';
  if (/surf|wave|barrel|pipeline|wipeout|gnarly|stoked|hang ten|goofy|localism|duke|kahanamoku/.test(txt)) return '🏄';
  if (/island|oahu|maui|kauai|big island|lanai|molokai|hawaii|honolulu/.test(txt)) return '🏝️';
  if (/history|ancient|tradition|legend|myth|spirit|mana|kapu|heiau|temple|god|goddess/.test(txt)) return '📜';
  return '📖';
}

interface Props {
  text: string;
  dictionary: { id?: string; word: string; translation?: string; explanation: string; source?: string; tags?: string[]; phonetic?: string; audio?: string; type?: 'culture' | 'travel' }[];
  tag?: 'p' | 'span';
  className?: string;
  style?: React.CSSProperties;
}

export const DictionaryHighlight: React.FC<Props> = ({ text, dictionary, tag = 'span', className, style }) => {
  const [openWord, setOpenWord] = useState<string | null>(null);
  const [popupRect, setPopupRect] = useState<{ top: number; left: number; bottom: number } | null>(null);
  const wordRefs = useRef<Map<string, HTMLSpanElement>>(new Map());

  useEffect(() => {
    if (openWord) {
      const el = wordRefs.current.get(openWord);
      if (el) {
        const rect = el.getBoundingClientRect();
        setPopupRect({ top: rect.top, left: rect.left + rect.width / 2, bottom: rect.bottom });
      }
    } else {
      setPopupRect(null);
    }
  }, [openWord]);

  const parts = useMemo(() => {
    if (!text || dictionary.length === 0) return [{ text, isWord: false }];

    const words = dictionary
      .map(e => e.word)
      .filter(w => w.length > 0)
      .sort((a, b) => b.length - a.length);

    if (words.length === 0) return [{ text, isWord: false }];

    const patterns = words.map(w => {
      const base = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      // Capture the base word; allow optional plural (-s, -es) or possessive (-'s) suffix
      // e.g. "suitcase" matches "suitcase", "suitcases", "suitcase's"
      return `\\b(${base})(?:es|s|'s)?\\b`;
    });
    // Build a single regex from all patterns
    const regex = new RegExp(patterns.join('|'), 'gi');

    const result: { text: string; isWord: boolean; word?: string }[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        result.push({ text: text.slice(lastIndex, match.index), isWord: false });
      }
      // Find the base word from the capturing group (the one that matched)
      let baseWord = match[0]; // fallback: full match
      for (let g = 1; g < match.length; g++) {
        if (match[g] !== undefined) { baseWord = match[g]; break; }
      }
      result.push({ text: match[0], isWord: true, word: baseWord });
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < text.length) {
      result.push({ text: text.slice(lastIndex), isWord: false });
    }

    return result.length > 0 ? result : [{ text, isWord: false }];
  }, [text, dictionary]);

  useEffect(() => {
    if (!openWord) return;
    const onOutside = () => setOpenWord(null);
    document.addEventListener('click', onOutside);
    return () => document.removeEventListener('click', onOutside);
  }, [openWord]);

  const Tag = tag;
  const popupEntry = openWord ? dictionary.find(e => e.word.toLowerCase() === openWord.toLowerCase()) : null;
  const [collected, setCollected] = useState<Set<string>>(new Set());
  const isCollected = openWord ? collected.has(openWord) : false;

  const handlePronounce = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!popupEntry) return;
    // 优先用词典音频（走本地代理缓存）
    if (popupEntry.audio) {
      const a = new Audio(`/api/dict/audio?url=${encodeURIComponent(popupEntry.audio)}`);
      a.play().catch(() => {});
      return;
    }
    // fallback: 浏览器 TTS
    if ('speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(popupEntry.word);
      u.lang = 'en-US'; u.rate = 0.85;
      speechSynthesis.speak(u);
    }
  };

  const handleCollect = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (openWord) setCollected(prev => new Set(prev).add(openWord));
  };

  return <>
    {React.createElement(Tag, { className, style },
      parts.map((p, i) => {
        if (!p.isWord) return p.text;

        const isOpen = openWord === p.word;

        return React.createElement('span', {
          key: i,
          ref: (el: HTMLSpanElement | null): void => {
            if (el && p.word) wordRefs.current.set(p.word, el);
          },
          className: 'dict-hl',
          style: {
            background: isOpen ? 'rgba(255,105,180,.08)' : 'transparent',
            borderRadius: isOpen ? 3 : 0,
            padding: isOpen ? '0 2px' : 0,
            margin: isOpen ? '0 -2px' : 0,
          },
          onClick: (e: React.MouseEvent) => {
            e.stopPropagation();
            setOpenWord(isOpen ? null : (p.word || null));
          },
        }, p.text);
      })
    )}
    {openWord && popupEntry && popupRect && createPortal(
      <>
        <div className="dict-card-overlay" onClick={() => setOpenWord(null)} />
        <div className="dict-card" style={{
          left: Math.max(10, Math.min(popupRect.left - 160, window.innerWidth - 340)),
          top: popupRect.top - 370 > 10 ? popupRect.top - 370 : popupRect.bottom + 10,
        }}
          onClick={e => e.stopPropagation()}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:6 }}>
            <span className="dict-card-kicker">📖 Travel Dictionary</span>
            <button className="dict-card-close-btn" onClick={() => setOpenWord(null)}>✕</button>
          </div>
          <div className="dict-card-word">{popupEntry.word}</div>
          {popupEntry.phonetic && <div className="dict-card-pron">{popupEntry.phonetic}</div>}
          <span className={`dict-card-badge ${popupEntry.type === 'culture' ? 'dict-card-badge-culture' : 'dict-card-badge-travel'}`} style={{ marginTop:4 }}>
            {popupEntry.type === 'culture' ? '🌺 文化词' : '📖 旅途词汇'}
          </span>
          {popupEntry.translation && (
            <div className="dict-card-def">{popupEntry.translation}</div>
          )}
          {popupEntry.type === 'culture' && popupEntry.explanation && (
            <div className="dict-card-culture">
              <div className="dict-card-culture-label">💡 Culture Note</div>
              <div className="dict-card-culture-text">{popupEntry.explanation}</div>
            </div>
          )}
          {isCollected ? (
            <div className="dict-card-collected">✅ 已收录到旅行词典</div>
          ) : (
            <div style={{ display:'flex', gap:6, marginTop:10 }}>
              <button className="dict-card-btn dict-card-btn-primary" onClick={handleCollect}>✅ 收录到词典</button>
              <button className="dict-card-btn dict-card-btn-secondary" onClick={handlePronounce}>🔊 发音</button>
            </div>
          )}
        </div>
      </>,
      document.body
    )}
  </>;
};
