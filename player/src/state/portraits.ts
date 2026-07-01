/**
 * 角色立绘纯函数 — 构建立绘列表和差分计算。
 * 零 React 依赖，可直接单元测试。
 */
import type { SceneBlock } from '../data/types';

// ═══════════ Types ═══════════

export interface Portrait {
  cid: string;
  url: string;
  x: number;
  y: number;
  s: number;
  entering: boolean;
  exiting: boolean;
}

// ═══════════ buildCharPortraits ═══════════

/** 从 SceneBlock 构建角色立绘列表（entering/exiting 均为 false）。 */
export function buildCharPortraits(
  block: SceneBlock,
  assets: Array<{ id: string; url: string }>,
): Portrait[] {
  const ids = block.characterAssetIds || [];
  const pos = block.charPositions || {};
  return ids
    .map((cid) => {
      const asset = assets.find((a) => a.id === cid);
      const p = pos[cid] || { x: 50, y: 65, s: 1 };
      return { cid, url: asset?.url || '', x: p.x, y: p.y, s: p.s, entering: false, exiting: false };
    })
    .filter((c) => c.url);
}

// ═══════════ computeCharDiff ═══════════

/**
 * 计算角色差分 — 比较新旧角色列表，标记 entering/exiting 并合并。
 * 返回新的立绘列表和更新的角色 ID 集合。
 */
export function computeCharDiff(
  newChars: Portrait[],
  prevCharIds: Set<string>,
  oldPortraits: Portrait[],
): { portraits: Portrait[]; newCharIds: Set<string> } {
  const newIds = new Set(newChars.map((c) => c.cid));
  // 标记 entering
  const merged = newChars.map((c) => ({ ...c, entering: !prevCharIds.has(c.cid), exiting: false }));
  // 标记 exiting — 在旧列表里但不在新列表里
  const exitingIds = [...prevCharIds].filter((id) => !newIds.has(id));
  if (exitingIds.length > 0) {
    const oldChars = oldPortraits
      .filter((c) => exitingIds.includes(c.cid))
      .map((c) => ({ ...c, exiting: true }));
    for (const ec of oldChars) {
      if (!merged.find((m) => m.cid === ec.cid)) merged.push(ec);
    }
  }
  return { portraits: merged, newCharIds: newIds };
}
