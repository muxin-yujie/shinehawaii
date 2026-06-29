/**
 * shared/roomRuntime.js
 * ──────────────────────────────────────────────────────────────────────────
 * Room 空间导航的共享运行时 — editor preview 和 player 共用。
 *
 * 纯函数，无副作用，不依赖任何平台 API。
 * 条件评估委托给 shared/conditionEvaluator.js。
 */

import { evaluateConditions } from './conditionEvaluator.js';

// ═══════════════════════ Room Navigation ═══════════════════════

/**
 * 获取 Room 导航的目标 block。按 Position 之间的导航关系查找。
 * @param {string|null} currentBlockId  当前 SceneBlock.id
 * @param {'left'|'right'|'up'|'down'} direction
 * @param {Array<{ id: string, positionId?: string }>} blocks  所有 SceneBlock
 * @param {Array<{ id: string, navigableLeft?: string, navigableRight?: string, navigableUp?: string, navigableDown?: string, unlockConditions?: Array }>} positions  所有 RoomPosition
 * @param {{ slots?: Record<string,string>, variables?: Record<string,any> }} state
 * @returns {{ blockId: string }|null}
 */
export function getNavigableTarget(currentBlockId, direction, blocks, positions, state, visibleBlockIds) {
  if (!currentBlockId || !blocks || blocks.length === 0) return null;

  const block = blocks.find(b => b.id === currentBlockId);
  if (!block || !block.positionId) return null;

  const pos = positions.find(p => p.id === block.positionId);
  if (!pos) return null;

  const dirMap = { left: 'navigableLeft', right: 'navigableRight', up: 'navigableUp', down: 'navigableDown' };
  const targetPosId = pos[dirMap[direction]];
  if (!targetPosId) return null;

  // 目标 Position 是否解锁
  const targetPos = positions.find(p => p.id === targetPosId);
  if (!targetPos) return null;
  if (targetPos.unlockConditions && !evaluateConditions(targetPos.unlockConditions, state)) return null;

  // 找到目标 Position 下的第一个 block（优先 entryBlockId）
  const targetBlock = targetPos.entryBlockId
    ? blocks.find(b => b.id === targetPos.entryBlockId)
    : blocks.find(b => b.positionId === targetPosId);
  if (!targetBlock) return null;

  if (visibleBlockIds && !visibleBlockIds.has(targetBlock.id)) return null;

  return { blockId: targetBlock.id };
}

/**
 * 检查某个 block 在当前状态下是否可导航到（其解锁条件是否满足）。
 * 用于 UI 决定箭头是否可点击。
 */
export function isBlockUnlocked(block, state) {
  if (!block || !block.room || !block.room.unlockConditions) return true;
  return evaluateConditions(block.room.unlockConditions, state);
}

// ═══════════════════════ v2 Room Runtime ═══════════════════════

/**
 * 解析 Room 内的方向连接。
 * @param {string} currentPositionId
 * @param {'left'|'right'|'up'|'down'} direction
 * @param {Array<{ fromPositionId: string, toPositionId: string, direction: string, conditions?: Array }>} connections
 * @param {{ variables?: Record<string,any> }} state
 * @returns {string|null} targetPositionId
 */
export function resolveRoomConnection(currentPositionId, direction, connections, state) {
  if (!currentPositionId || !connections || connections.length === 0) return null;
  const match = connections.find(c =>
    c.fromPositionId === currentPositionId &&
    (c.fromDirection || c.direction) === direction  // v2 compat: fallback to old 'direction'
  );
  if (!match) return null;
  if (match.conditions && match.conditions.length > 0) {
    if (!evaluateConditions(match.conditions, state)) return null;
  }
  return match.toPositionId;
}

/**
 * 解析 Position 的当前 Variant。
 * 规则：非默认 Variant 按数组顺序匹配，每个内部 conditions 是 AND，
 *       第一个命中生效，多个命中 warning，都不命中使用默认 Variant。
 * @param {string} positionId
 * @param {Array<{ id: string, positionId: string, isDefault: boolean, conditions?: Array, entryBlockId?: string }>} variants
 * @param {{ variables?: Record<string,any> }} state
 * @returns {{ variantId: string, entryBlockId: string }|null}
 */
export function resolvePositionVariant(positionId, variants, state) {
  if (!positionId || !variants || variants.length === 0) return null;

  const positionVariants = variants.filter(v => v.positionId === positionId);
  if (positionVariants.length === 0) return null;

  // 从上到下检查非默认 Variant
  const nonDefaults = positionVariants.filter(v => !v.isDefault);
  let matchedVariant = null;
  let matchCount = 0;

  for (const v of nonDefaults) {
    if (!v.conditions || v.conditions.length === 0) {
      console.warn('[RoomRuntime] Non-default variant "' + v.name + '" has no conditions — skipping as it would always match and block later variants.');
      continue;
    }
    if (evaluateConditions(v.conditions, state)) {
      if (!matchedVariant) matchedVariant = v;
      matchCount++;
    }
  }

  if (matchCount > 1) {
    console.warn('[RoomRuntime] Multiple variants matched for position "' + positionId + '". Using the first matching variant.');
  }

  if (matchedVariant) {
    return { variantId: matchedVariant.id, entryBlockId: matchedVariant.entryBlockId || '' };
  }

  // 都不命中 → 默认 Variant
  const defaultVariant = positionVariants.find(v => v.isDefault);
  if (!defaultVariant) {
    console.error('[RoomRuntime] No default variant found for position "' + positionId + '"');
    return null;
  }
  return { variantId: defaultVariant.id, entryBlockId: defaultVariant.entryBlockId || '' };
}

/**
 * 进入 Position：选择 Variant → 返回入口 Block ID。
 * 组合 resolvePositionVariant。
 * @param {{ id: string }} position
 * @param {Array<{ id: string, positionId: string, isDefault: boolean, conditions?: Array, entryBlockId?: string }>} variants
 * @param {{ variables?: Record<string,any> }} state
 * @returns {string|null} entryBlockId
 */
export function resolvePositionEntry(position, variants, state) {
  if (!position) return null;
  const resolved = resolvePositionVariant(position.id, variants, state);
  return resolved ? resolved.entryBlockId || null : null;
}

/**
 * 检查当前是否可以导航。
 * @param {'idle'|'interaction'|'leaving'} phase
 * @param {string} currentPositionId
 * @param {'left'|'right'|'up'|'down'} direction
 * @param {Array<{ fromPositionId: string, toPositionId: string, direction: string, conditions?: Array }>} connections
 * @param {{ variables?: Record<string,any> }} state
 * @returns {boolean}
 */
export function canNavigateRoom(phase, currentPositionId, direction, connections, state) {
  if (phase !== 'idle') return false;
  return resolveRoomConnection(currentPositionId, direction, connections, state) !== null;
}

/**
 * 完整导航检查：phase + 连接 + 目标 Position 解锁条件。
 * 这是 Player/Editor Preview 判断箭头是否可点的唯一入口。
 * @param {'idle'|'interaction'|'leaving'} phase
 * @param {string} currentPositionId
 * @param {'left'|'right'|'up'|'down'} direction
 * @param {Array} connections
 * @param {Array<{ id: string, unlockConditions?: Array }>} positions
 * @param {{ variables?: Record<string,any> }} state
 * @returns {string|null} targetPositionId，不可导航时为 null
 */
export function resolveNavigablePosition(phase, currentPositionId, direction, connections, positions, state) {
  if (phase !== 'idle') return null;
  const targetPosId = resolveRoomConnection(currentPositionId, direction, connections, state);
  if (!targetPosId) return null;
  // 检查目标 Position 是否存在且解锁
  const targetPos = positions.find(p => p.id === targetPosId);
  if (!targetPos) return null;
  if (targetPos.unlockConditions && targetPos.unlockConditions.length > 0) {
    if (!evaluateConditions(targetPos.unlockConditions, state)) return null;
  }
  return targetPosId;
}

// ═══════════════════════ Element Visibility ═══════════════════════

/**
 * 过滤出当前状态下可见的元素（showWhen 条件全部满足）。
 * @param {Array<{ showWhen?: Array }>} elements
 * @param {{ slots?: Record<string,string>, variables?: Record<string,any> }} state
 * @returns {Array} 可见元素列表
 */
export function filterVisibleElements(elements, state) {
  if (!elements || elements.length === 0) return elements || [];
  return elements.filter(el => {
    if (!el.showWhen || el.showWhen.length === 0) return true;
    return evaluateConditions(el.showWhen, state);
  });
}

/**
 * 构建全局可见元素列表，并返回每个 block 的第一个可见元素在全局列表中的索引。
 * 用于 Room 导航时精确跳转到目标 block 的起始位置。
 *
 * @param {Array<{ id: string, elements?: Array<{ showWhen?: Array, id: string }> }>} blocks
 * @param {{ slots?: Record<string,string>, variables?: Record<string,any> }} state
 * @returns {{ elems: Array, blockForElem: Array<number>, blockToFirstIndex: Map<string, number> }}
 */
export function buildVisibleElementMap(blocks, state) {
  const elems = [];
  const blockForElem = [];
  const blockToFirstIndex = new Map();
  for (let bi = 0; bi < blocks.length; bi++) {
    const visible = filterVisibleElements(blocks[bi].elements || [], state);
    if (visible.length > 0) blockToFirstIndex.set(blocks[bi].id, elems.length);
    for (const el of visible) {
      elems.push({ ...el });
      blockForElem.push(bi);
    }
  }
  return { elems, blockForElem, blockToFirstIndex };
}

/**
 * 动态重过滤：状态变化后重建可见元素列表，并按元素 id 重定位当前索引。
 * 当前元素不可见时，优先跳到同 block 的下一个可见元素，再往前找。
 * 整个 block 都空了才退到列表末尾。
 *
 * @param {Array<{ id: string, elements?: Array<{ showWhen?: Array, id: string }> }>} blocks
 * @param {{ slots?: Record<string,string>, variables?: Record<string,any> }} state
 * @param {string|null} currentElemId
 * @param {number} [currentBlockIdx]  旧状态中当前元素所在 block 的索引，用于同 block 内搜索
 * @returns {{ elems: Array, blockForElem: Array<number>, newIdx: number, blockToFirstIndex: Map<string,number> }}
 */
export function refilterElements(blocks, state, currentElemId, currentBlockIdx) {
  const { elems, blockForElem, blockToFirstIndex } = buildVisibleElementMap(blocks, state);
  let newIdx = -1;
  if (currentElemId) {
    newIdx = elems.findIndex(el => el.id === currentElemId);
  }
  if (newIdx < 0 && currentBlockIdx !== undefined && currentBlockIdx >= 0) {
    // 当前元素被隐藏 — 在同 block 内搜索
    const sameBlockStart = elems.findIndex((_, i) => blockForElem[i] === currentBlockIdx);
    if (sameBlockStart >= 0) {
      // 找同 block 内下一个可见元素（即 blockForElem[i] === currentBlockIdx 的第一个）
      newIdx = sameBlockStart;
    }
  }
  if (newIdx < 0) newIdx = Math.max(0, elems.length - 1);
  return { elems, blockForElem, newIdx, blockToFirstIndex };
}
