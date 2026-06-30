/**
 * Stage layout — 三个渲染目标共用同一套数学
 *   - Editor 左面板预览
 *   - Editor 全屏预览
 *   - Player 播放器
 *
 * 约定：舞台内坐标一律为百分比 (x: 0–100, y: 0–100)
 *       立绘高度始终基于舞台宽度计算，保证不同宽高比的容器内立绘视觉比例一致
 */

/** 舞台宽高比 */
export const STAGE_ASPECT_W = 16;
export const STAGE_ASPECT_H = 10;

/** 立绘高度 = 舞台宽度 × scale × SPRITE_K */
export const SPRITE_K = 0.15;

/**
 * 在可用空间 (cw × ch) 内塞入一个 16:10 的舞台盒子，
 * 返回 { w, h } —— 始终等比缩放、不超出可用范围。
 */
export function fitStageBox(cw, ch) {
  if (cw <= 0 || ch <= 0) return { w: cw || 800, h: ch || 500 };
  const maxW = Math.floor(ch * STAGE_ASPECT_W / STAGE_ASPECT_H);
  const w = Math.min(cw, maxW);
  const h = Math.round(w * STAGE_ASPECT_H / STAGE_ASPECT_W);
  return { w, h };
}

/**
 * 立绘像素高度 = 舞台宽度 × scale × SPRITE_K
 * @param {number} stageWidth  舞台实际渲染宽度 (px)
 * @param {number} scale       角色缩放系数 (s)
 * @returns {number}           立绘 img 的 height px 值
 */
export function spriteHeightPx(stageWidth, scale) {
  return Math.round(stageWidth * scale * SPRITE_K);
}
