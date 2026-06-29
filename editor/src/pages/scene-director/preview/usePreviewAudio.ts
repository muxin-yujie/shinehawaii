// scene-director/preview/usePreviewAudio.ts
//
// 从 SceneDirector.tsx 抽出的音频播放控制。原来的三个 effect (1572/1589/1597) + 卸载清理 (1139) 整合到这里。
//
// BGM 逻辑（1553–1570）:
//   1. resolveBgm：遍历从 block[0] 到 block[previewBlockIdx]，根据 musicAssetId 推导实际应播的 ID
//      (之后的 block 可能覆盖或清除前面的设置）
//   2. effectiveMusicUrl：find 对应的 asset URL
//   3. 三个 effect 分别管理【播放/切换】【退屏清理】【SFX】，dependencies 各不相同但各自完整
//
import { useEffect, useRef, useCallback } from 'react';
import type { SceneBlock } from '../../../data/types';

type MusicAsset = { id: string; name?: string; type?: string; url: string };
type SfxAsset = { id: string; name?: string; type?: string; url: string };

export function usePreviewAudio(
  showFullPreview: boolean,
  previewBlockIdx: number,
  sceneBlocks: SceneBlock[],
  musicAssets: MusicAsset[],
  sfxAssets: SfxAsset[],
) {
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const bgmSrcRef = useRef<string>('');

  // 原 1555–1568: resolveBgm 逻辑(只改出了 console.log 用于调试的部分；保留原样)
  const resolveBgm = useCallback(() => {
    let current = ''; // 初始无音乐
    const endIdx = previewBlockIdx;
    console.log('[Editor] resolveBgm: previewBlockIdx=', endIdx, 'sceneBlocks=', sceneBlocks.length);
    for (let i = 0; i <= endIdx && i < sceneBlocks.length; i++) {
      const bm = sceneBlocks[i]?.musicAssetId;
      console.log('[Editor]   block', i, 'musicAssetId:', bm);
      if (bm === '__none__') {
        current = '';
      } else if (bm === '__default__' || bm === '') {
        /* keep */
      } else {
        current = bm;
      }
    }
    console.log('[Editor]   → effectiveMusicId:', current || '(silence)');
    return current;
  }, [sceneBlocks, previewBlockIdx]);

  const effectiveMusicId = resolveBgm();
  const fullMusicUrl = effectiveMusicId
    ? musicAssets.find(a => a.id === effectiveMusicId)?.url || ''
    : '';

  // 原 1572–1587: BGM 播放/切换
  useEffect(() => {
    if (!showFullPreview) return;
    if (!bgmRef.current) bgmRef.current = new Audio();
    if (fullMusicUrl && fullMusicUrl !== bgmSrcRef.current) {
      bgmRef.current.src = fullMusicUrl;
      bgmRef.current.loop = true;
      bgmRef.current.volume = 0.6;
      bgmRef.current.play().catch(() => {});
      bgmSrcRef.current = fullMusicUrl;
    } else if (!fullMusicUrl && bgmSrcRef.current) {
      // 切到静音 block → 停掉当前 BGM
      bgmRef.current.pause();
      bgmRef.current = null;
      bgmSrcRef.current = '';
    }
  }, [fullMusicUrl, showFullPreview]);

  // 原 1589–1595: 退全屏清理
  useEffect(() => {
    if (!showFullPreview && bgmRef.current) {
      bgmRef.current.pause();
      bgmRef.current = null;
      bgmSrcRef.current = '';
    }
  }, [showFullPreview]);

  // 原 1597–1601: SFX 播放
  useEffect(() => {
    const fullBlock = showFullPreview ? sceneBlocks[previewBlockIdx] : null;
    if (!showFullPreview || !fullBlock) return;
    const urls = (fullBlock.sfxAssetIds || [])
      .map((id: string) => sfxAssets.find(a => a.id === id)?.url)
      .filter(Boolean) as string[];
    urls.forEach(url => {
      const sfx = new Audio(url);
      sfx.volume = 0.8;
      sfx.play().catch(() => {});
    });
  }, [previewBlockIdx, showFullPreview, sceneBlocks, sfxAssets]);

  // 原 1139: 卸载时清理 BGM
  useEffect(() => {
    return () => {
      if (bgmRef.current) {
        bgmRef.current.pause();
        bgmRef.current = null;
        bgmSrcRef.current = '';
      }
    };
  }, []);
}
