/**
 * useBGM — 背景音乐管理 hook。
 * 自动扫描 block 链选择 BGM URL，管理 Audio 元素生命周期和音量。
 */
import { useEffect, useRef } from 'react';
import { resolveBgmUrl } from '../state/bgmResolver';
import type { GameData, SceneBlock } from '../data/types';

export function useBGM(
  gameData: GameData,
  blocks: SceneBlock[],
  blockForElem: number[],
  elemIdx: number,
  musicVolume: number,
) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const srcRef = useRef('');

  // 过滤音乐素材
  const musicAssets = (gameData.assets || []).filter(
    (a: any) => a.type === 'music' && a.url,
  );
  const bgmUrl = resolveBgmUrl(blocks, blockForElem, elemIdx, musicAssets);

  // 播放 / 切换 BGM
  useEffect(() => {
    if (!bgmUrl) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
        srcRef.current = '';
      }
      return;
    }
    if (bgmUrl !== srcRef.current) {
      if (!audioRef.current) audioRef.current = new Audio();
      audioRef.current.src = bgmUrl;
      audioRef.current.loop = true;
      audioRef.current.play().catch(() => {});
      srcRef.current = bgmUrl;
    }
    if (audioRef.current) audioRef.current.volume = musicVolume / 100;
  }, [bgmUrl, musicVolume]);

  // 卸载时停止 BGM
  useEffect(
    () => () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    },
    [],
  );
}
