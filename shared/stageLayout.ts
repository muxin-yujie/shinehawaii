// stageLayout —— 立绘舞台坐标系的单一事实源。
// 编辑器左屏、编辑器全屏预览、运行时 ScenePlayer 三家都引用本模块，
// 确保「位置 %、背景 cover、立绘尺寸」落在同一个 16:10 坐标系里，永不漂移。
//
// 本文件为 stageLayout.js 提供类型声明 —— 签名、常量名、边角行为均与 .js 一致。

export const STAGE_ASPECT_W = 16;   // 舞台宽高比 —— 宽
export const STAGE_ASPECT_H = 10;   // 舞台宽高比 —— 高
export const SPRITE_K = 0.15;       // 立绘高度系数：height = 舞台宽 × s × K

export interface StageBox {
  w: number;
  h: number;
}

/** 在可用空间 (cw × ch) 内塞入一个 16:10 的舞台盒子，等比缩放、不超出可用范围 */
export function fitStageBox(cw: number, ch: number): StageBox {
  if (cw <= 0 || ch <= 0) return { w: cw || 800, h: ch || 500 };
  const maxW = Math.floor(ch * STAGE_ASPECT_W / STAGE_ASPECT_H);
  const w = Math.min(cw, maxW);
  const h = Math.round(w * STAGE_ASPECT_H / STAGE_ASPECT_W);
  return { w, h };
}

/** 立绘像素高度 = 舞台宽度 × scale × SPRITE_K */
export function spriteHeightPx(stageWidth: number, scale: number): number {
  return Math.round(stageWidth * scale * SPRITE_K);
}
