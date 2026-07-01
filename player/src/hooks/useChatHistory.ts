/**
 * useChatHistory — 对话历史记录 hook。
 * 监听对话队列变化，自动记录新台词并合并同说话人的连续发言。
 * 返回累积的对话日志供面板渲染。
 */
import { useState, useRef, useEffect } from 'react';
import type { Character } from '../data/types';

export interface ChatLine {
  label: string;
  en: string;
  zh: string;
  timestamp: number;
}

function getLabel(
  lineType: string,
  speakerId: string | null,
  characters: Character[],
): string {
  if (lineType === 'player') return '\u{1F4AC} Player';
  if (lineType === 'npc') {
    if (speakerId) {
      const ch = characters.find((c) => c.id === speakerId);
      if (ch) return `${ch.emoji || ''} ${ch.name}`.trim();
    }
    return 'NPC';
  }
  if (lineType === 'narration') return 'Narration';
  if (lineType === 'monologue') return 'Monologue';
  if (lineType === 'system') return 'System';
  return lineType;
}

export function useChatHistory(
  dq: { queue: any[]; idx: number; line: any; loading: boolean },
  speakerId: string | null,
  characters: Character[],
  resetToken: number, // 变化时清空历史（对应新的对话元素）
): ChatLine[] {
  const [chatLog, setChatLog] = useState<ChatLine[]>([]);
  const recordedRef = useRef(0);

  // resetToken 变化 → 清空
  useEffect(() => {
    recordedRef.current = 0;
    setChatLog([]);
  }, [resetToken]);

  useEffect(() => {
    const q = dq.queue || [];
    if (q.length <= recordedRef.current) return;

    const newLines: ChatLine[] = [];
    for (let i = recordedRef.current; i < q.length; i++) {
      const item = q[i];
      if (!item || !item.en || !item.en.trim() || item.type === 'npc_action') continue;
      if (item.en === '...') continue;

      const label = getLabel(item.type, speakerId, characters);
      const en = item.en || '';
      const zh = item.zh || '';

      // 同说话人连续发言 → 合并
      const last = newLines[newLines.length - 1];
      if (last && last.label === label) {
        last.en += ' ' + en;
        last.zh += zh ? ' ' + zh : '';
      } else {
        newLines.push({ label, en, zh, timestamp: Date.now() });
      }
    }
    recordedRef.current = q.length;
    if (newLines.length > 0) setChatLog((prev) => [...prev, ...newLines]);
  }, [dq.queue.length, dq.idx, speakerId, characters]);

  return chatLog;
}
