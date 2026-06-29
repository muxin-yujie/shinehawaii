// stageLayout —— 立绘舞台坐标系的单一事实源。
// 编辑器左屏、编辑器全屏预览、运行时 ScenePlayer 三家都引用本模块，
// 确保「位置 %、背景 cover、立绘尺寸」落在同一个 16:10 坐标系里，永不漂移。
//
// 放置位置：core/stageLayout.ts（与 dialogueRuntime.js 同目录）
// 引用方式：import { fitStageBox, spriteHeightPx } from '@core/stageLayout.js';

export const STAGE_W = 16;   // 舞台宽高比 —— 宽
export const STAGE_H = 10;   // 舞台宽高比 —— 高
export const SPRITE_K = 0.15; // 立绘高度系数：height = 舞台宽 × s × K

export interface StageBox {
  /** 16:10 舞台框的像素宽 */
  w: number;
  /** 16:10 舞台框的像素高 */
  h: number;
}

/**
 * 在「可用区域」内塞一个最大的 16:10 信箱框，返回其像素宽高。
 * 三家都先量各自的可用区域，再用本函数得到统一的舞台框。
 */
export function fitStageBox(availW: number, availH: number): StageBox {
  if (availW <= 0 || availH <= 0) return { w: 0, h: 0 };
  const w = Math.min(availW, Math.floor(availH * STAGE_W / STAGE_H));
  return { w, h: Math.round(w * STAGE_H / STAGE_W) };
}

/**
 * 立绘的像素高度 —— 以「舞台框宽」为唯一基准。
 * 因为舞台被锁成 16:10，以宽为基准在三家得到完全一致的视觉大小。
 * @param stageW fitStageBox 返回的舞台框宽
 * @param s      立绘缩放值（charPositions 里存的 s）
 */
export function spriteHeightPx(stageW: number, s: number): number {
  return Math.round(stageW * s * SPRITE_K);
}
