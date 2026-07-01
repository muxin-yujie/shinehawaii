import { describe, it, expect } from 'vitest';
import { buildCharPortraits, computeCharDiff } from '../portraits';

const assets = [
  { id: 'c1', url: '/img/koa.png' },
  { id: 'c2', url: '/img/leilani.png' },
];

describe('buildCharPortraits', () => {
  it('空角色列表 → 空结果', () => {
    const block = { id: 'b1', characterAssetIds: [], charPositions: {} } as any;
    expect(buildCharPortraits(block, assets)).toEqual([]);
  });

  it('单个角色 → 返回单个立绘', () => {
    const block = { id: 'b1', characterAssetIds: ['c1'], charPositions: {} } as any;
    const result = buildCharPortraits(block, assets);
    expect(result).toHaveLength(1);
    expect(result[0].cid).toBe('c1');
    expect(result[0].url).toBe('/img/koa.png');
    expect(result[0].entering).toBe(false);
    expect(result[0].exiting).toBe(false);
  });

  it('使用 charPositions 中的坐标', () => {
    const block = {
      id: 'b1',
      characterAssetIds: ['c1'],
      charPositions: { c1: { x: 30, y: 70, s: 1.5 } },
    } as any;
    const result = buildCharPortraits(block, assets);
    expect(result[0].x).toBe(30);
    expect(result[0].y).toBe(70);
    expect(result[0].s).toBe(1.5);
  });

  it('无 charPositions → 使用默认坐标', () => {
    const block = { id: 'b1', characterAssetIds: ['c1'], charPositions: {} } as any;
    const result = buildCharPortraits(block, assets);
    expect(result[0].x).toBe(50);
    expect(result[0].y).toBe(65);
    expect(result[0].s).toBe(1);
  });

  it('资产不存在 → 过滤掉', () => {
    const block = { id: 'b1', characterAssetIds: ['c_missing'], charPositions: {} } as any;
    expect(buildCharPortraits(block, assets)).toEqual([]);
  });
});

describe('computeCharDiff', () => {
  const makeP = (cid: string): any => ({ cid, url: `/img/${cid}.png`, x: 50, y: 65, s: 1, entering: false, exiting: false });

  it('新角色 → 标记 entering', () => {
    const newChars = [makeP('c1')];
    const result = computeCharDiff(newChars, new Set([]), []);
    expect(result.portraits[0].entering).toBe(true);
    expect(result.newCharIds.has('c1')).toBe(true);
  });

  it('角色没变 → 不标记 entering/exiting', () => {
    const newChars = [makeP('c1')];
    const result = computeCharDiff(newChars, new Set(['c1']), [makeP('c1')]);
    expect(result.portraits[0].entering).toBe(false);
  });

  it('旧角色不在新列表中 → 标记 exiting', () => {
    const newChars: any[] = []; // 所有旧角色都走了
    const result = computeCharDiff(newChars, new Set(['c1']), [makeP('c1')]);
    expect(result.portraits).toHaveLength(1);
    expect(result.portraits[0].exiting).toBe(true);
  });

  it('部分新 + 部分旧 → 正确混合', () => {
    const oldPortraits = [makeP('c1')];
    const newChars = [makeP('c2')]; // c1 走了，c2 来了
    const result = computeCharDiff(newChars, new Set(['c1']), oldPortraits);
    expect(result.portraits).toHaveLength(2); // c2 entering + c1 exiting
    expect(result.portraits.find((p: any) => p.cid === 'c2')?.entering).toBe(true);
    expect(result.portraits.find((p: any) => p.cid === 'c1')?.exiting).toBe(true);
  });
});
