import { describe, expect, it } from 'vitest';
import {
  getBlockStartGlobalIndexBySceneId,
  isLastElementOfBlock,
} from '../nonRoomNavigation';

describe('nonRoomNavigation', () => {
  const blocks = [
    { id: 'b1', scene_id: 'scene-1', elements: [{}, {}] },
    { id: 'b2', scene_id: 'scene-2', elements: [{}, {}, {}] },
    { id: 'b3', scene_id: 'scene-3', elements: [{}] },
  ];

  it('按 scene_id 找到 block 起始全局下标', () => {
    expect(getBlockStartGlobalIndexBySceneId(blocks, 'scene-2')).toBe(2);
  });

  it('能判断当前元素是否是 block 最后一个元素', () => {
    const blockForElement = [0, 0, 1, 1, 1, 2];
    expect(isLastElementOfBlock(blockForElement, 6, 1, 0)).toBe(true);
    expect(isLastElementOfBlock(blockForElement, 6, 3, 1)).toBe(false);
  });

  // ── 边界测试 ──

  it('sceneId 为 undefined 返回 null', () => {
    expect(getBlockStartGlobalIndexBySceneId(blocks, undefined)).toBeNull();
  });

  it('sceneId 不存在返回 null', () => {
    expect(getBlockStartGlobalIndexBySceneId(blocks, 'nonexistent')).toBeNull();
  });

  it('空 blocks 数组返回 null', () => {
    expect(getBlockStartGlobalIndexBySceneId([], 'scene-1')).toBeNull();
  });

  it('单元素 block 末尾判断', () => {
    const blockForElement = [0];
    expect(isLastElementOfBlock(blockForElement, 1, 0, 0)).toBe(true);
  });

  it('block 中间元素不是最后一个', () => {
    const blockForElement = [0, 0, 0, 1];
    expect(isLastElementOfBlock(blockForElement, 4, 1, 0)).toBe(false);
  });

  it('倒数第一个元素在它所属 block 的最后', () => {
    const blockForElement = [0, 0, 1, 1];
    expect(isLastElementOfBlock(blockForElement, 4, 3, 1)).toBe(true);
  });
});
