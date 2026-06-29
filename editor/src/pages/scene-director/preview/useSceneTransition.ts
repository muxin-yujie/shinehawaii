// scene-director/preview/useSceneTransition.ts
//
// 从 SceneDirector.tsx 抽出的切场动画 (原 1617–1630 effect + sceneTransition state + prevBlockRef)。
// 完全自包含:全屏预览中 block 切换时,按 block.transition 加 scene-t-* class,600ms 后清除。
// 注意:这跟 previewTransition (2903 那个手动选择器)无关,那个留在组件里。
import { useEffect, useRef, useState } from 'react';
import type { SceneBlock } from '../../../data/types';

export function useSceneTransition(
  showFullPreview: boolean,
  previewBlockIdx: number,
  sceneBlocks: SceneBlock[],
): string {
  const [sceneTransition, setSceneTransition] = useState('');
  const prevBlockRef = useRef(0); // 原 useRef(previewBlockIdx),挂载时 previewBlockIdx 恒为 0

  useEffect(() => {
    if (!showFullPreview) {
      prevBlockRef.current = 0;
      return;
    }
    if (prevBlockRef.current !== previewBlockIdx) {
      const block = sceneBlocks[previewBlockIdx];
      const tName =
        block?.transition && block.transition !== 'none' ? `scene-t-${block.transition}` : '';
      setSceneTransition(tName);
      if (tName) {
        const t = setTimeout(() => setSceneTransition(''), 600);
        prevBlockRef.current = previewBlockIdx;
        return () => clearTimeout(t);
      }
      prevBlockRef.current = previewBlockIdx;
    }
  }, [previewBlockIdx, showFullPreview, sceneBlocks]);

  return sceneTransition;
}
