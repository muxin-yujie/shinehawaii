/**
 * BGM 解析纯函数 — 扫描 block 链确定当前应该播放的背景音乐 URL。
 * 零 React 依赖，可直接单元测试。
 */

// ═══════════ resolveBgmUrl ═══════════

/**
 * 从 block 0 扫描到当前 block，按以下规则解析 BGM URL：
 * - `__none__` → 清除（静音）
 * - `__default__` / 空 / undefined → 沿用上一个 block 的设置
 * - 指定 assetId → 在 musicAssets 中查找对应 URL
 *
 * 对应 SP 中 resolveBgmUrl 的纯计算部分（不含 console.log）。
 */
export function resolveBgmUrl(
  blocks: Array<{ musicAssetId?: string }>,
  blockForElem: number[],
  currentElemIdx: number,
  musicAssets: Array<{ id: string; url: string }>,
): string {
  if (!blocks || blocks.length === 0) return '';
  if (!musicAssets || musicAssets.length === 0) return '';

  // 找到当前元素所在的 block 索引
  const bi = blockForElem?.[currentElemIdx] ?? -1;
  if (bi < 0) return '';

  let current = '';
  const endIdx = Math.min(bi, blocks.length - 1);

  for (let i = 0; i <= endIdx; i++) {
    const bm = blocks[i]?.musicAssetId;
    if (bm === '__none__') {
      current = '';
    } else if (bm === '__default__' || bm === '' || !bm) {
      // 沿用上一个
    } else {
      const url = musicAssets.find((a) => a.id === bm)?.url;
      if (url) current = url;
    }
  }

  return current;
}
