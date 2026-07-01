import { describe, it, expect } from 'vitest';
import { resolveBgmUrl } from '../bgmResolver';

const assets = [
  { id: 'm1', url: '/music/beach.mp3' },
  { id: 'm2', url: '/music/night.mp3' },
  { id: 'm3', url: '/music/rain.mp3' },
];

describe('resolveBgmUrl', () => {
  it('空 blocks → 返回空字符串', () => {
    expect(resolveBgmUrl([], [], 0, assets)).toBe('');
  });

  it('空 musicAssets → 返回空字符串', () => {
    expect(resolveBgmUrl([{ musicAssetId: 'm1' }], [0], 0, [])).toBe('');
  });

  it('单个 block 指定 assetId → 返回对应 URL', () => {
    expect(resolveBgmUrl([{ musicAssetId: 'm1' }], [0], 0, assets)).toBe('/music/beach.mp3');
  });

  // blockForElem 在真实场景中：每个 element 有对应的 block 索引
  // 例如 2 个 block 各 1 个 element → blockForElem = [0, 1]
  it('__none__ → 清除 BGM', () => {
    const blocks = [{ musicAssetId: 'm1' }, { musicAssetId: '__none__' }];
    expect(resolveBgmUrl(blocks, [0, 1], 1, assets)).toBe('');
  });

  it('__default__ → 沿用上一个 block 的 BGM', () => {
    const blocks = [{ musicAssetId: 'm1' }, { musicAssetId: '__default__' }];
    expect(resolveBgmUrl(blocks, [0, 1], 1, assets)).toBe('/music/beach.mp3');
  });

  it('空字符串 → 沿用上一个', () => {
    const blocks = [{ musicAssetId: 'm2' }, { musicAssetId: '' }];
    expect(resolveBgmUrl(blocks, [0, 1], 1, assets)).toBe('/music/night.mp3');
  });

  it('undefined musicAssetId → 沿用上一个', () => {
    const blocks = [{ musicAssetId: 'm1' }, {}];
    expect(resolveBgmUrl(blocks, [0, 1], 1, assets)).toBe('/music/beach.mp3');
  });

  it('多 block 链：继承 + 覆盖 + 清除', () => {
    const blocks = [
      { musicAssetId: 'm1' },
      { musicAssetId: '__default__' },
      { musicAssetId: 'm3' },
      { musicAssetId: '__none__' },
    ];
    // 4 个 block，每个 1 个 element
    expect(resolveBgmUrl(blocks, [0, 1, 2, 3], 2, assets)).toBe('/music/rain.mp3');
    expect(resolveBgmUrl(blocks, [0, 1, 2, 3], 3, assets)).toBe('');
  });

  it('blockForElem 越界 → 返回空', () => {
    expect(resolveBgmUrl([{ musicAssetId: 'm1' }], [], 0, assets)).toBe('');
  });
});
