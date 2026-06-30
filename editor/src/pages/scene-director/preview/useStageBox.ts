// scene-director/preview/useStageBox.ts
//
// 从 SceneDirector.tsx 抽出的舞台等比缩放。原来有两份几乎一样的逻辑:
//   - previewBox  (1078–1091):object ref + 挂载时 useEffect 装 ResizeObserver
//   - fullScene   (1092–1106):callback ref(条件挂载,所以用 callback 保证抓得到元素)
// 这里统一成 callback ref —— 对「静态挂载」和「条件挂载」都成立,所以两处都能用。
//
// import 走 @core 别名,不依赖目录层级。
import { useCallback, useRef, useState } from 'react';
import { fitStageBox } from '@shared/stageLayout.js';

/**
 * 返回 { ref, w, h }:把 ref 挂到舞台容器上,w/h 会随容器尺寸按 fitStageBox 等比更新。
 * 用法:const { ref: previewBoxRef, w: previewW, h: previewH } = useStageBox();
 */
export function useStageBox(initialW = 800, initialH = 500) {
  const [w, setW] = useState(initialW);
  const [h, setH] = useState(initialH);
  const roRef = useRef<ResizeObserver | null>(null);

  const ref = useCallback((el: HTMLElement | null) => {
    roRef.current?.disconnect();
    if (!el) {
      roRef.current = null;
      return;
    }
    const ro = new ResizeObserver(() => {
      const box = fitStageBox(el.clientWidth, el.clientHeight);
      setW(box.w);
      setH(box.h);
    });
    ro.observe(el);
    roRef.current = ro;
  }, []);

  return { ref, w, h };
}
