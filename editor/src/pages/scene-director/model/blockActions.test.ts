// scene-director/model/blockActions.test.ts
//
// Golden / 特征测试:把「当前」的 Block 删除-重连行为钉死,作为后续 (Phase 3 插入/重接)
// 改动的安全网。重点全在 deleteBlockAndReconnect 的四条分支 —— 那是最容易被悄悄改掉的地方。
//
// 框架:vitest。改 jest 只需删掉下面这行 import(jest 提供全局 describe/it/expect)。
import { describe, it, expect } from 'vitest';
import {
  deleteBlockAndReconnect,
  addBlock,
  deleteRoomAndCascade,
  getRoomDeletionImpact,
} from './blockActions';

// ── 最小 fixture(只放函数会读的字段,故意不补全 ScenePrompt/SceneBlock 其余字段)──
const nextBlock = (targetBlockId: string) => ({ type: 'next_block', targetBlockId });
const endEvent = () => ({ type: 'end_event', routeAction: 'next_event', targetEventId: 'evt9' });

const blk = (id: string, completionAction?: any): any => ({
  id,
  order: 0,
  elements: [],
  completionAction,
});

const scene = (blocks: any[], variants: any[] = []): any => ({
  id: 'scene1',
  eventId: 'e1',
  sceneBlocks: blocks,
  variants,
});

const byId = (s: any, id: string) => s.sceneBlocks.find((b: any) => b.id === id);

describe('deleteBlockAndReconnect', () => {
  it('前驱继承被删 Block 的 next_block 目标:A→B→C,删 B ⇒ A→C', () => {
    const s = scene([blk('A', nextBlock('B')), blk('B', nextBlock('C')), blk('C', endEvent())]);
    const out = deleteBlockAndReconnect(s, 'B');
    expect(out.sceneBlocks.map((b: any) => b.id)).toEqual(['A', 'C']);
    expect(byId(out, 'A').completionAction).toEqual({ type: 'next_block', targetBlockId: 'C' });
    expect(byId(out, 'C').completionAction).toEqual(endEvent()); // 非前驱,原样保留
  });

  it('前驱继承被删 Block 的非 next_block 结束动作:删 B(B 以 end_event 结束)⇒ A 继承 end_event', () => {
    const s = scene([blk('A', nextBlock('B')), blk('B', endEvent())]);
    const out = deleteBlockAndReconnect(s, 'B');
    expect(out.sceneBlocks.map((b: any) => b.id)).toEqual(['A']);
    expect(byId(out, 'A').completionAction).toEqual(endEvent());
  });

  it('被删 Block 无 completionAction ⇒ 前驱 completionAction 置 undefined', () => {
    const s = scene([blk('A', nextBlock('B')), blk('B', undefined)]);
    const out = deleteBlockAndReconnect(s, 'B');
    expect(byId(out, 'A').completionAction).toBeUndefined();
  });

  it('被删 Block 指向空 target 的 next_block ⇒ 前驱也置 undefined(边界)', () => {
    const s = scene([blk('A', nextBlock('B')), blk('B', nextBlock(''))]);
    const out = deleteBlockAndReconnect(s, 'B');
    expect(byId(out, 'A').completionAction).toBeUndefined();
  });

  it('非前驱 Block 完全不受影响', () => {
    const s = scene([
      blk('A', nextBlock('B')),
      blk('B', nextBlock('C')),
      blk('C', undefined),
      blk('D', endEvent()), // 不指向 B
    ]);
    const out = deleteBlockAndReconnect(s, 'B');
    expect(byId(out, 'A').completionAction).toEqual({ type: 'next_block', targetBlockId: 'C' });
    expect(byId(out, 'C').completionAction).toBeUndefined();
    expect(byId(out, 'D').completionAction).toEqual(endEvent());
  });

  it('多个前驱同时重连', () => {
    const s = scene([
      blk('A', nextBlock('B')),
      blk('A2', nextBlock('B')),
      blk('B', nextBlock('C')),
      blk('C', undefined),
    ]);
    const out = deleteBlockAndReconnect(s, 'B');
    expect(byId(out, 'A').completionAction).toEqual({ type: 'next_block', targetBlockId: 'C' });
    expect(byId(out, 'A2').completionAction).toEqual({ type: 'next_block', targetBlockId: 'C' });
  });

  it('删除后剩余 Block 的 order 重排为 0..n-1', () => {
    const s = scene([blk('A'), blk('B'), blk('C'), blk('D')]);
    const out = deleteBlockAndReconnect(s, 'B');
    expect(out.sceneBlocks.map((b: any) => [b.id, b.order])).toEqual([
      ['A', 0],
      ['C', 1],
      ['D', 2],
    ]);
  });

  it('不修改入参(纯函数)', () => {
    const s = scene([blk('A', nextBlock('B')), blk('B', nextBlock('C')), blk('C')]);
    const snapshot = JSON.stringify(s);
    deleteBlockAndReconnect(s, 'B');
    expect(JSON.stringify(s)).toBe(snapshot);
  });
  it('delete block also relinks mainFlowNodes nextNodeId', () => {
    const s = {
      ...scene([blk('A'), blk('B'), blk('C')]),
      mainFlowNodes: [
        { id: 'mf-a', kind: 'block', blockId: 'A', nextNodeId: 'mf-b' },
        { id: 'mf-b', kind: 'block', blockId: 'B', nextNodeId: 'mf-c' },
        { id: 'mf-c', kind: 'block', blockId: 'C' },
      ],
    };

    const out = deleteBlockAndReconnect(s, 'B');

    expect(out.mainFlowNodes).toEqual([
      { id: 'mf-a', kind: 'block', blockId: 'A', nextNodeId: 'mf-c' },
      { id: 'mf-c', kind: 'block', blockId: 'C', nextNodeId: undefined },
    ]);
  });
});

describe('addBlock', () => {
  it('无 afterBlockId ⇒ 追加到末尾,order=length,返回新 id', () => {
    const s = scene([blk('A'), blk('B')]);
    const { scene: out, blockId } = addBlock(s, blk('NEW'));
    expect(blockId).toBe('NEW');
    expect(out.sceneBlocks.map((b: any) => b.id)).toEqual(['A', 'B', 'NEW']);
    expect(byId(out, 'NEW').order).toBe(2);
  });

  it('afterBlockId 命中 ⇒ 插在其后并整体重排 order', () => {
    const s = scene([blk('A'), blk('B'), blk('C')]);
    const { scene: out } = addBlock(s, blk('NEW'), 'A');
    expect(out.sceneBlocks.map((b: any) => [b.id, b.order])).toEqual([
      ['A', 0],
      ['NEW', 1],
      ['B', 2],
      ['C', 3],
    ]);
  });

  it('afterBlockId 未命中 ⇒ 退化为追加', () => {
    const s = scene([blk('A')]);
    const { scene: out } = addBlock(s, blk('NEW'), 'NOPE');
    expect(out.sceneBlocks.map((b: any) => b.id)).toEqual(['A', 'NEW']);
  });
});

describe('deleteRoomAndCascade', () => {
  it('removes the room and all descendant room data while preserving unrelated content', () => {
    const s: any = {
      id: 'scene-room',
      eventId: 'e1',
      rooms: [
        { id: 'room-1', name: 'Room 1' },
        { id: 'room-2', name: 'Room 2' },
      ],
      positions: [
        { id: 'pos-1', roomId: 'room-1', name: 'P1' },
        { id: 'pos-2', roomId: 'room-1', name: 'P2' },
        { id: 'pos-3', roomId: 'room-2', name: 'P3' },
      ],
      variants: [
        { id: 'var-1', positionId: 'pos-1', name: 'V1' },
        { id: 'var-2', positionId: 'pos-2', name: 'V2' },
        { id: 'var-3', positionId: 'pos-3', name: 'V3' },
      ],
      connections: [
        { id: 'conn-1', roomId: 'room-1' },
        { id: 'conn-2', roomId: 'room-2' },
      ],
      sceneBlocks: [
        { ...blk('B-room-1a'), positionVariantId: 'var-1' },
        { ...blk('B-room-1b'), positionVariantId: 'var-2' },
        { ...blk('B-room-2'), positionVariantId: 'var-3' },
        blk('B-main', nextBlock('B-room-1a')),
        blk('B-entry', nextBlock('B-main')),
      ],
      mainFlowNodes: [
        { id: 'mf-room-1', kind: 'room', roomId: 'room-1', nextNodeId: 'mf-main' },
        { id: 'mf-main', kind: 'block', blockId: 'B-main', nextNodeId: 'mf-entry' },
        { id: 'mf-entry', kind: 'block', blockId: 'B-entry', nextNodeId: 'mf-room-2' },
        { id: 'mf-room-2', kind: 'room', roomId: 'room-2' },
      ],
    };

    expect(getRoomDeletionImpact(s, 'room-1')).toEqual({
      positionIds: ['pos-1', 'pos-2'],
      variantIds: ['var-1', 'var-2'],
      affectedBlockIds: ['B-room-1a', 'B-room-1b'],
      affectedMainFlowNodeIds: ['mf-room-1'],
    });

    const out = deleteRoomAndCascade(s, 'room-1');

    expect(out.rooms).toEqual([{ id: 'room-2', name: 'Room 2' }]);
    expect(out.positions).toEqual([{ id: 'pos-3', roomId: 'room-2', name: 'P3' }]);
    expect(out.variants).toEqual([{ id: 'var-3', positionId: 'pos-3', name: 'V3' }]);
    expect(out.connections).toEqual([{ id: 'conn-2', roomId: 'room-2' }]);
    expect(out.sceneBlocks.map((b: any) => b.id)).toEqual(['B-room-2', 'B-main', 'B-entry']);
    expect(out.sceneBlocks.find((b: any) => b.id === 'B-main')!.completionAction).toEqual(nextBlock('B-room-1a'));
    expect(out.sceneBlocks.find((b: any) => b.id === 'B-entry')!.completionAction).toEqual(nextBlock('B-main'));
    expect(out.mainFlowNodes).toEqual([
      { id: 'mf-main', kind: 'block', blockId: 'B-main', nextNodeId: 'mf-entry' },
      { id: 'mf-entry', kind: 'block', blockId: 'B-entry', nextNodeId: 'mf-room-2' },
      { id: 'mf-room-2', kind: 'room', roomId: 'room-2' },
    ]);
    expect(s.rooms).toHaveLength(2);
    expect(s.sceneBlocks.map((b: any) => b.id)).toEqual(['B-room-1a', 'B-room-1b', 'B-room-2', 'B-main', 'B-entry']);
  });
});
