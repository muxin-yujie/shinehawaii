/**
 * useTTS — NPC 语音自动播放 hook。
 * 检测对话队列中的 NPC 台词，调用 TTS API 合成语音并播放。
 */
import { useEffect, useRef } from 'react';
import { stripStars } from '@shared/dialogueRuntime.js';
import type { GameData, Character } from '../data/types';

declare const __SERVER_URL__: string;
const SERVER = typeof __SERVER_URL__ !== 'undefined' ? __SERVER_URL__ : 'http://localhost:3000';

export function useTTS(
  dq: { queue: any[]; idx: number; line: any; loading: boolean },
  speakerId: string | null,
  characters: Character[],
  speechVolume: number,
) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastSpokenRef = useRef('');

  // 响应语音音量变化（不需要重新合成）
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = speechVolume / 100;
  }, [speechVolume]);

  // 检测新 NPC 台词 → 合成并播放
  useEffect(() => {
    const line = dq.line;
    if (!line || line.type !== 'npc' || !line.en || dq.loading) return;

    const ttsText = line.tts_text || line.en;
    const text = stripStars(ttsText).trim();
    if (!text || text === lastSpokenRef.current) return;
    lastSpokenRef.current = text;

    // 停止前一句
    if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }

    // 查找 NPC 语音
    const npc = speakerId ? (characters || []).find((c: any) => c.id === speakerId) : null;
    const voice = npc?.voice
      || (npc?.gender === 'male'
        ? 'en-US-Jimmie:DragonHDFlashLatestNeural'
        : 'en-US-Tiana:DragonHDFlashLatestNeural');
    const mood = line.mood || 'friendly';

    fetch(`${SERVER}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voice, mood }),
    })
      .then((r) => {
        if (!r.ok) throw new Error(`TTS ${r.status}`);
        return r.blob();
      })
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const a = new Audio(url);
        a.volume = speechVolume / 100;
        a.onended = () => URL.revokeObjectURL(url);
        audioRef.current = a;
        a.play().catch(() => {});
      })
      .catch((err) => {
        console.warn('[useTTS] TTS failed:', err.message);
      });
  }, [dq, speakerId, characters, speechVolume]);
}
