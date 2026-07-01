import { describe, it, expect } from 'vitest';
import { acquireBlocksAndElements, findEntryNode } from '../sceneInit';

// 轻量工厂：造最小 ScenePrompt
const p = (overrides: any = {}) => ({
  sceneBlocks: [],
  eventVariables: [],
  mainFlowNodes: [],
  ...overrides,
});

describe('acquireBlocksAndElements', () => {
  it('空 scenePrompt → 所有返回值都是空的', () => {
    const result = acquireBlocksAndElements(p());
    expect(result.mainBlocks).toEqual([]);
    expect(result.allBlocks).toEqual([]);
    expect(result.elements).toEqual([]);
    expect(result.blockForElem).toEqual([]);
    expect(result.initVars).toEqual({});
  });

  it('单个 L1 block → 返回该 block', () => {
    const block = { id: 'b1', order: 0, elements: [] };
    const sp = p({ sceneBlocks: [block] });
    const result = acquireBlocksAndElements(sp);
    expect(result.mainBlocks).toHaveLength(1);
    expect(result.mainBlocks[0].id).toBe('b1');
    expect(result.allBlocks).toHaveLength(1);
  });

  it('混合 L1 block + room block → mainBlocks 只含 L1 block', () => {
    const l1 = { id: 'l1', order: 0, elements: [] };
    const room = { id: 'r1', order: 1, elements: [], positionVariantId: 'v1' };
    const sp = p({ sceneBlocks: [l1, room] });
    const result = acquireBlocksAndElements(sp);
    expect(result.mainBlocks).toHaveLength(1);
    expect(result.mainBlocks[0].id).toBe('l1');
    expect(result.allBlocks).toHaveLength(2);
  });

  it('多个 L1 block → 按 order 排序', () => {
    const b2 = { id: 'b2', order: 2, elements: [] };
    const b0 = { id: 'b0', order: 0, elements: [] };
    const b1 = { id: 'b1', order: 1, elements: [] };
    const sp = p({ sceneBlocks: [b2, b0, b1] });
    const result = acquireBlocksAndElements(sp);
    expect(result.mainBlocks.map((b: any) => b.id)).toEqual(['b0', 'b1', 'b2']);
  });

  it('有事件变量 → initVars 正确填充', () => {
    const sp = p({
      sceneBlocks: [],
      eventVariables: [
        { key: 'talked_to_koa', type: 'boolean', initialValue: false },
        { key: 'trust_level', type: 'number', initialValue: 0 },
        { key: 'favorite_color', type: 'string', initialValue: 'blue' },
      ],
    });
    const result = acquireBlocksAndElements(sp);
    expect(result.initVars).toEqual({
      talked_to_koa: false,
      trust_level: 0,
      favorite_color: 'blue',
    });
  });

  it('L1 block 有 elements → 构建可见元素列表', () => {
    const elem = { id: 'e1', type: 'narration', textEn: 'Hello' };
    const block = { id: 'b1', order: 0, elements: [elem] };
    const sp = p({ sceneBlocks: [block] });
    const result = acquireBlocksAndElements(sp);
    expect(result.elements).toHaveLength(1);
    expect(result.blockForElem).toHaveLength(1);
    expect(result.blockForElem[0]).toBe(0);
  });
});

describe('findEntryNode', () => {
  it('空数组 → null', () => {
    expect(findEntryNode([])).toBeNull();
    expect(findEntryNode(null)).toBeNull();
    expect(findEntryNode(undefined)).toBeNull();
  });

  it('单个节点 → 返回该节点', () => {
    const nodes = [{ id: 'n1', kind: 'block', blockId: 'b1' }];
    expect(findEntryNode(nodes as any)!.id).toBe('n1');
  });

  it('链式节点 → 返回头节点', () => {
    const nodes = [
      { id: 'n1', kind: 'block', blockId: 'b1', nextNodeId: 'n2' },
      { id: 'n2', kind: 'block', blockId: 'b2', nextNodeId: 'n3' },
      { id: 'n3', kind: 'room', roomId: 'r1' },
    ];
    expect(findEntryNode(nodes as any)!.id).toBe('n1');
  });

  it('分叉汇合 → 返回不被引用的头节点', () => {
    // n1 指向 n2 和 n3，n2 和 n3 都指向 n1 → 循环引用，没有真正的入口
    // 这种错误数据下，findEntryNode 返回第一个节点
    const nodes = [
      { id: 'n1', kind: 'block', blockId: 'b1', nextNodeId: 'n2' },
      { id: 'n2', kind: 'block', blockId: 'b2', nextNodeId: 'n1' },
    ];
    expect(findEntryNode(nodes as any)).not.toBeNull();
    // 所有的都被引用，返回第一个
    expect(findEntryNode(nodes as any)!.id).toBe('n1');
  });

  it('room 节点也正确识别', () => {
    const nodes = [
      { id: 'n1', kind: 'block', blockId: 'b1', nextNodeId: 'n2' },
      { id: 'n2', kind: 'room', roomId: 'r1' },
    ];
    const entry = findEntryNode(nodes as any)!;
    expect(entry.id).toBe('n1');
  });
});
