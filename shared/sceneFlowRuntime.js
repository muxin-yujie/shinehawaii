/**
 * shared/sceneFlowRuntime.js
 * ──────────────────────────────────────────────────────────────────────────
 * Room 生命周期状态机 — 在 roomRuntime 纯函数之上，维护运行状态。
 *
 * 公开动作：enterRoom, enterPosition, startInteraction, navigateRoom, completeBlock, getState
 * 内部函数：_enterBlock
 *
 * 不碰 AI、不渲染 UI、不依赖浏览器 API。
 * Editor Preview 和 Player 共用。
 */

import { resolveNavigablePosition, resolvePositionVariant } from './roomRuntime.js';
import { evaluateConditions } from './conditionEvaluator.js';

/**
 * @param {object} cfg
 * @returns {{
 *   getState, enterRoom, enterPosition, startInteraction, navigateRoom, jumpToBlock, completeBlock, setVariable
 * }}
 */
export function createSceneFlowRuntime({
  blocks,           // SceneBlock[]
  rooms,            // RoomDefinition[]
  positions,        // RoomPosition[]
  variants,         // PositionVariant[]
  connections,      // RoomConnection[]
  mainFlowNodes,    // MainFlowNode[]
  onRoomCompleted,  // (result: { type, roomId }) => void
  onStateChanged,   // () => void
}) {
  // ═══════════ Internal State ═══════════
  let currentMainNodeId = null;
  let currentRoomId = null;
  let currentPositionId = null;
  let currentVariantId = null;
  let currentBlockId = null;
  let currentElementIndex = 0;
  let phase = /** @type {'idle'|'interaction'|'leaving'} */ ('idle');
  let roomVariables = /** @type {Record<string,any>} */ ({});

  const notify = () => { if (onStateChanged) onStateChanged(); };

  // ═══════════ Helpers ═══════════

  function _findBlock(id) { return blocks.find(b => b.id === id); }
  function _findPosition(id) { return positions.find(p => p.id === id); }
  function _findRoom(id) { return rooms.find(r => r.id === id); }
  function _findNode(id) { return mainFlowNodes.find(n => n.id === id); }
  function _evalState() { return { variables: roomVariables }; }

  /** 验证 blockId 是否属于当前 Position */
  function _blockInCurrentPosition(blockId) {
    const block = _findBlock(blockId);
    if (!block || !block.positionVariantId) return false;
    const variant = variants.find(v => v.id === block.positionVariantId);
    return variant && variant.positionId === currentPositionId;
  }

  function _jumpToBlock(blockId) {
    const block = _findBlock(blockId);
    if (!block || !block.positionVariantId || currentRoomId === null) return false;
    const variant = variants.find(v => v.id === block.positionVariantId);
    if (!variant) return false;
    const position = _findPosition(variant.positionId);
    if (!position || position.roomId !== currentRoomId) return false;
    currentPositionId = position.id;
    currentVariantId = variant.id;
    return _enterBlock(blockId, 'interaction');
  }

  // ═══════════ Internal: enterBlock ═══════════

  /** @param {string} blockId @param {'idle'|'interaction'} targetPhase */
  function _enterBlock(blockId, targetPhase) {
    const block = _findBlock(blockId);
    if (!block) return false;
    currentBlockId = blockId;
    currentElementIndex = 0; // 不变量 1
    phase = targetPhase;
    notify();
    return true;
  }

  // ═══════════ Public Actions ═══════════

  /**
   * 进入 Room — 完全重置变量，进入口 Position。
   * 不变量 7：即使同一实例再次进入也完全重置。
   */
  function enterRoom(roomId) {
    const room = _findRoom(roomId);
    if (!room) return false;
    // 先验证入口 Position 存在
    const entryPosId = room.entryPositionId;
    if (!entryPosId) return false;
    if (!_findPosition(entryPosId)) return false;

    // 验证通过，一次性提交（不变量 8）
    currentRoomId = roomId;
    currentMainNodeId = null;
    roomVariables = {};
    if (room.variableDefinitions) {
      for (const v of room.variableDefinitions) {
        roomVariables[v.key] = v.initialValue;
      }
    }
    return enterPosition(entryPosId);
  }

  /**
   * 进入 Position — 不变量 8：先解析再提交，失败保持原状态。
   */
  function enterPosition(positionId) {
    const pos = _findPosition(positionId);
    if (!pos) return false;

    // 检查解锁
    if (pos.unlockConditions && pos.unlockConditions.length > 0) {
      if (!_checkConditions(pos.unlockConditions, _evalState())) return false;
    }

    // 解析 Variant
    const resolved = resolvePositionVariant(positionId, variants, _evalState());
    if (!resolved || !resolved.entryBlockId) return false;

    // 验证入口 Block 存在
    const entryBlock = _findBlock(resolved.entryBlockId);
    if (!entryBlock) return false;

    // 全部验证通过，一次性提交
    currentPositionId = positionId;
    currentVariantId = resolved.variantId;
    return _enterBlock(resolved.entryBlockId, 'interaction');
  }

  /**
   * 开始互动 — 不变量 3：只允许从 idle 开始。
   * 验证目标 Block 属于当前 Position。
   */
  function startInteraction(blockId) {
    if (phase !== 'idle') { // 不变量 3
      console.warn('[SceneFlowRuntime] startInteraction rejected: phase is', phase);
      return false;
    }
    if (!_blockInCurrentPosition(blockId)) {
      console.warn('[SceneFlowRuntime] startInteraction rejected: block not in current position');
      return false;
    }
    return _enterBlock(blockId, 'interaction');
  }

  /**
   * 方向导航 — 不变量 4：只允许 idle 阶段。
   */
  function navigateRoom(direction) {
    if (phase !== 'idle') return false; // 不变量 4
    const targetPosId = resolveNavigablePosition(
      phase, currentPositionId, direction, connections, positions, _evalState()
    );
    if (!targetPosId) return false;
    return enterPosition(targetPosId);
  }

  /**
   * Block 完成 — 根据 completionAction 决定下一步。
   */
  function completeBlock() {
    const block = _findBlock(currentBlockId);
    if (!block) return false;
    const action = block.completionAction;
    if (!action) {
      phase = 'idle';
      notify();
      return true;
    }

    switch (action.type) {
      case 'hold': {
        phase = 'idle';
        notify();
        return true;
      }
      case 'next_block': {
        // 不变量 2：不允许跨 Position
        if (!_blockInCurrentPosition(action.targetBlockId)) {
          console.warn('[SceneFlowRuntime] next_block rejected: target not in current position');
          return false;
        }
        return _enterBlock(action.targetBlockId, 'interaction');
      }
      case 'random_branch': {
        // 随机分支允许跨 Position 跳转，但仍必须留在当前 Room 内
        return _jumpToBlock(action.targetBlockId);
      }
      case 'return_position': {
        // 不变量 5：重新选择 Variant
        return enterPosition(currentPositionId);
      }
      case 'leave_room': {
        // 不变量 6：先保存 roomId，生成结果，再清理
        const savedRoomId = currentRoomId;
        phase = 'leaving';
        notify();
        const result = { type: 'room_completed', roomId: savedRoomId };

        // 查找主流程后继
        const roomNode = mainFlowNodes.find(n => n.kind === 'room' && n.roomId === savedRoomId);
        const nextNodeId = roomNode ? roomNode.nextNodeId : null;

        // 清理
        currentRoomId = null;
        currentPositionId = null;
        currentVariantId = null;
        currentBlockId = null;
        currentElementIndex = 0;
        roomVariables = {};
        phase = 'idle';

        // 跳转到主流程后继
        if (nextNodeId) {
          const nextNode = _findNode(nextNodeId);
          if (nextNode && nextNode.kind === 'block') {
            currentMainNodeId = nextNodeId;
            currentBlockId = nextNode.blockId;
          }
        }

        if (onRoomCompleted) onRoomCompleted(result);
        notify();
        return true;
      }
      default:
        return false;
    }
  }

  // ═══════════ Read API ═══════════

  function getState() {
    return {
      currentMainNodeId,
      currentRoomId,
      currentPositionId,
      currentVariantId,
      currentBlockId,
      currentElementIndex,
      phase,
      roomVariables: { ...roomVariables },
    };
  }

  /**
   * 外部修改变量 — DialogueRuntime action rule 执行后调用。
   * 浅合并：只更新 patch 中提供的字段，不清除未传入的字段。
   * 只在 Room 活跃时可用（currentRoomId !== null）。
   * 内部创建新对象，确保 React 和订阅层识别变化。
   * @param {Record<string, any>} patch — key-value 映射
   * @returns {boolean} 是否成功
   */
  function applyRoomVariablePatch(patch) {
    if (currentRoomId === null) {
      console.warn('[SceneFlowRuntime] applyRoomVariablePatch ignored: not in a Room');
      return false;
    }
    roomVariables = { ...roomVariables, ...patch };
    // 不在此处重新选择 Variant — 由 completeBlock return_position 负责
    notify();
    return true;
  }

  return {
    getState,
    enterRoom,
    enterPosition,
    startInteraction,
    navigateRoom,
    jumpToBlock: _jumpToBlock,
    completeBlock,
    applyRoomVariablePatch,
  };
}

// ═══════════════════════ Internal ═══════════════════════

function _checkConditions(conditions, state) {
  return evaluateConditions(conditions, state);
}

// ═══════════════════════ Connection Layer ═══════════════════════

/**
 * Player 和 Editor 共用的连接函数：将 DialogueRuntime 的 variablePatch 写入正确的作用域。
 *
 * @param {object} opts
 * @param {Record<string, any>|undefined} opts.variablePatch — action 产生的变量变更
 * @param {object} opts.flowRuntime — SceneFlowRuntime 实例（可为 null，Room 外就为空）
 * @param {(patch: Record<string, any>) => void} opts.onUpdateEventVariables — Room 外写入 eventVariables
 */
export function applyDialogueVariablePatch({ roomVariablePatch, eventVariablePatch, flowRuntime, onUpdateEventVariables }) {
  if (roomVariablePatch && flowRuntime) {
    flowRuntime.applyRoomVariablePatch(roomVariablePatch);
  }
  if (eventVariablePatch && onUpdateEventVariables) {
    onUpdateEventVariables(eventVariablePatch);
  }
}
