/**
 * sceneMigration.ts — v1 → v2 场景数据迁移器
 *
 * 前提：Player 只消费由 Editor 保存为 schemaVersion >= 2 的数据。
 *       如果 Player 可能直接读取旧 JSON，需要把此文件移到 shared/。
 *
 * 原则：
 *   - 从最新结构往最旧结构检测（C → B → A）
 *   - 不确定的结构绝不自动猜测，进入 manualActions
 *   - 确定性 ID，同一数据重复迁移不会重复创建
 *   - 迁移全部成功后才写 schemaVersion = 2
 */

import type { ScenePrompt, SceneBlock, MainFlowNode, RoomDefinition, RoomPosition, PositionVariant, RoomConnection, BlockCompletionAction, ActionRuleCondition } from './types';

// ═══════════════════════ Types ═══════════════════════

export interface MigrationReport {
  createdMainFlowNodes: number;
  createdRooms: number;
  createdPositions: number;
  createdVariants: number;
  createdConnections: number;
  warnings: string[];
  manualActions: string[];
  fatalErrors: string[];
}

function emptyReport(): MigrationReport {
  return { createdMainFlowNodes: 0, createdRooms: 0, createdPositions: 0, createdVariants: 0, createdConnections: 0, warnings: [], manualActions: [], fatalErrors: [] };
}

// ═══════════════════════ Helpers ═══════════════════════

const ID_PREFIX = 'mig_'; // 迁移生成的 ID 前缀，避免与编辑器手建 ID 冲突

function stableId(prefix: string, seed: string): string {
  return `${ID_PREFIX}${prefix}_${seed}`;
}

/** 旧 block.room 结构（v1 中间状态） */
interface LegacyRoomMembership {
  roomId?: string;
  roomName?: string;
  mapX?: number;
  mapY?: number;
  navigableLeft?: string;
  navigableRight?: string;
  navigableUp?: string;
  navigableDown?: string;
  unlockConditions?: ActionRuleCondition[];
  entryBlockId?: string;
}

function getLegacyRoom(b: any): LegacyRoomMembership | null {
  return b.room || null;
}

/** 统一目标解析：next_scene_id 可能指向 SceneBlock.id 或 SceneBlock.scene_id */
function resolveBlockTarget(blocks: SceneBlock[], targetId: string): SceneBlock | undefined {
  return blocks.find(x => x.id === targetId || x.scene_id === targetId);
}

// ═══════════════════════ Detection ═══════════════════════

function hasPositions(scene: ScenePrompt): boolean {
  return !!(scene as any).positions && (scene as any).positions.length > 0;
}

function hasRoomGrouping(scene: ScenePrompt): boolean {
  const blocks = scene.sceneBlocks || [];
  return blocks.some(b => {
    const r = getLegacyRoom(b);
    return r && r.roomId;
  });
}

function hasLegacyRoom(scene: ScenePrompt): boolean {
  const blocks = scene.sceneBlocks || [];
  return blocks.some(b => !!getLegacyRoom(b));
}

// ═══════════════════════ Migration: Main Flow ═══════════════════════

function migrateMainFlow(scene: ScenePrompt, report: MigrationReport): MainFlowNode[] {
  const blocks = scene.sceneBlocks || [];
  if (blocks.length === 0) return [];

  const nodes: MainFlowNode[] = [];
  const blockIdToNodeId = new Map<string, string>();

  // 创建普通 Block 节点
  for (const b of blocks) {
    // Room 内 Block（有 positionVariantId）不出现在主流程
    if ((b as any).positionVariantId) continue;
    const nodeId = stableId('flow', b.id);
    nodes.push({ id: nodeId, kind: 'block', blockId: b.id });
    blockIdToNodeId.set(b.id, nodeId);
  }

  // 如果有 Room 定义，创建 Room 节点插在对应位置
  const rooms: RoomDefinition[] = (scene as any).rooms || [];
  for (const room of rooms) {
    const nodeId = stableId('flow_room', room.id);
    nodes.push({ id: nodeId, kind: 'room', roomId: room.id });
  }

  // 连接：旧 next_scene_id → nextNodeId（只处理主流程 Block）
  for (const b of blocks) {
    if ((b as any).positionVariantId) continue;
    const srcNodeId = blockIdToNodeId.get(b.id);
    if (!srcNodeId) continue;

    // 找到该 Block 最后一个元素的 next_scene_id
    const lastEl = (b.elements || []).slice(-1)[0];
    const targetScenId = lastEl?.next_scene_id || (b as any).next_scene_id;
    if (targetScenId) {
      const targetBlock = resolveBlockTarget(blocks, targetScenId);
      if (targetBlock) {
        const tgtNodeId = blockIdToNodeId.get(targetBlock.id);
        if (tgtNodeId && nodes.find(n => n.id === srcNodeId)) {
          (nodes.find(n => n.id === srcNodeId) as any).nextNodeId = tgtNodeId;
        }
      }
    }
  }

  report.createdMainFlowNodes = nodes.length;
  return nodes;
}

// ═══════════════════════ Migration: Rooms, Positions, Variants ═══════════════════════

/** 模型 C：已有 positions + block.positionId */
function tryModelC(scene: ScenePrompt, report: MigrationReport): boolean {
  const positions = (scene as any).positions as RoomPosition[] | undefined;
  if (!positions || positions.length === 0) return false;

  report.warnings.push('[Model C] 检测到已有 positions + block.positionId');

  // 每个 Position 创建默认 Variant（如果还没有）
  const variants: PositionVariant[] = (scene as any).variants || [];
  const existingVariantPosIds = new Set(variants.map(v => v.positionId));

  for (const pos of positions) {
    if (existingVariantPosIds.has(pos.id)) continue;
    const variantId = stableId('variant', pos.id + '_default');
    const oldEntry = (pos as any).entryBlockId as string | undefined;
    variants.push({
      id: variantId,
      positionId: pos.id,
      name: '默认',
      isDefault: true,
      entryBlockId: oldEntry || undefined,
    });
    report.createdVariants++;
  }

  // 把相同 positionId 的 block 绑定到默认 Variant
  for (const b of scene.sceneBlocks || []) {
    const posId = (b as any).positionId as string | undefined;
    if (!posId) continue;
    const defVariant = variants.find(v => v.positionId === posId && v.isDefault);
    if (defVariant && !(b as any).positionVariantId) {
      (b as any).positionVariantId = defVariant.id;
    }
  }

  // 迁移方向字段 → Connection
  const connections = migrateConnections(scene, positions, report);
  (scene as any).variants = variants;
  (scene as any).connections = connections;
  return true;
}

/** 模型 B：有 Room 分组但没有 Position */
function tryModelB(scene: ScenePrompt, report: MigrationReport): boolean {
  if (!hasRoomGrouping(scene)) return false;

  report.warnings.push('[Model B] 检测到 Room 分组但无 Position — 保守创建');
  const rooms: RoomDefinition[] = (scene as any).rooms || [];
  const roomIds = new Set(rooms.map(r => r.id));
  const positions: RoomPosition[] = (scene as any).positions || [];
  const variants: PositionVariant[] = (scene as any).variants || [];
  const blocks = scene.sceneBlocks || [];

  for (const b of blocks) {
    const r = getLegacyRoom(b);
    if (!r || !r.roomId) continue;
    if (!roomIds.has(r.roomId)) {
      // 隐式 Room — 创建
      rooms.push({ id: r.roomId, name: r.roomName || r.roomId });
      roomIds.add(r.roomId);
      report.createdRooms++;
    }
    // 每个 Block 创建独立 Position
    const posId = stableId('position', b.id);
    if (!positions.find(p => p.id === posId)) {
      positions.push({
        id: posId,
        roomId: r.roomId,
        name: b.scene_name || b.scene_id || b.id,
        mapX: r.mapX || 50,
        mapY: r.mapY || 50,
      });
      report.createdPositions++;
    }
    // 创建默认 Variant
    const variantId = stableId('variant', posId + '_default');
    if (!variants.find(v => v.positionId === posId)) {
      variants.push({ id: variantId, positionId: posId, name: '默认', isDefault: true });
      report.createdVariants++;
    }
    (b as any).positionVariantId = variantId;
  }

  report.manualActions.push(
    `[Model B] Room "${[...roomIds].join(', ')}" 中有多个 Block 已保守创建独立 Position，请手动合并属于同一空间的位置`
  );

  const connections = migrateConnections(scene, positions, report);
  (scene as any).rooms = rooms;
  (scene as any).positions = positions;
  (scene as any).variants = variants;
  (scene as any).connections = connections;
  return true;
}

/** 模型 A：只有 block.room */
function tryModelA(scene: ScenePrompt, report: MigrationReport): boolean {
  if (!hasLegacyRoom(scene)) return false;

  report.warnings.push('[Model A] 检测到旧 block.room 字段');
  const rooms: RoomDefinition[] = (scene as any).rooms || [];
  const positions: RoomPosition[] = (scene as any).positions || [];
  const variants: PositionVariant[] = (scene as any).variants || [];
  const blocks = scene.sceneBlocks || [];

  for (const b of blocks) {
    const r = getLegacyRoom(b);
    if (!r) continue;
    const roomId = r.roomId || 'default_room';
    if (!rooms.find(x => x.id === roomId)) {
      rooms.push({ id: roomId, name: r.roomName || roomId });
      report.createdRooms++;
    }
    const posId = stableId('position', b.id);
    positions.push({
      id: posId,
      roomId,
      name: b.scene_name || b.scene_id || b.id,
      mapX: r.mapX || 50,
      mapY: r.mapY || 50,
    });
    report.createdPositions++;

    const variantId = stableId('variant', posId + '_default');
    variants.push({ id: variantId, positionId: posId, name: '默认', isDefault: true });
    report.createdVariants++;
    (b as any).positionVariantId = variantId;

    // unlockConditions
    if (r.unlockConditions && r.unlockConditions.length > 0) {
      report.warnings.push(`Block "${b.id}" 的 unlockConditions 已移至 Position "${posId}"`);
      const pos = positions.find(p => p.id === posId)!;
      pos.unlockConditions = r.unlockConditions;
    }
  }

  const connections = migrateConnections(scene, positions, report);
  (scene as any).rooms = rooms;
  (scene as any).positions = positions;
  (scene as any).variants = variants;
  (scene as any).connections = connections;
  return true;
}

// ═══════════════════════ Connections ═══════════════════════

function migrateConnections(scene: ScenePrompt, positions: RoomPosition[], report: MigrationReport): RoomConnection[] {
  const connections: RoomConnection[] = (scene as any).connections || [];
  const existingKeys = new Set(connections.map(c => `${c.roomId}|${c.fromPositionId}|${c.fromDirection}|${c.toPositionId}`));
  const blocks = scene.sceneBlocks || [];
  const blockPosMap = new Map<string, string>(); // block id → position id
  for (const b of blocks) {
    const posId = (b as any).positionId || positions.find(p => p.id === stableId('position', b.id))?.id;
    if (posId) blockPosMap.set(b.id, posId);
  }

  for (const b of blocks) {
    const r = getLegacyRoom(b);
    if (!r) continue;
    const fromPosId = blockPosMap.get(b.id);
    if (!fromPosId) continue;

    const dirs: { key: string; field: keyof LegacyRoomMembership }[] = [
      { key: 'left', field: 'navigableLeft' },
      { key: 'right', field: 'navigableRight' },
      { key: 'up', field: 'navigableUp' },
      { key: 'down', field: 'navigableDown' },
    ];
    for (const { key, field } of dirs) {
      const targetBlockId = r[field] as string | undefined;
      if (!targetBlockId) continue;
      const toPosId = blockPosMap.get(targetBlockId) || positions.find(p => p.id === stableId('position', targetBlockId))?.id;
      if (!toPosId) continue;
      const roomKey = r.roomId || 'default_room';
      const connKey = `${roomKey}|${fromPosId}|${key}|${toPosId}`;
      if (existingKeys.has(connKey)) continue;
      const connId = stableId('conn', `${fromPosId}_${key}_${toPosId}`);
      connections.push({
        id: connId,
        roomId: r.roomId || 'default_room',
        fromPositionId: fromPosId,
        toPositionId: toPosId,
        fromDirection: key as any, toDirection: key as any,
      });
      existingKeys.add(connKey);
      report.createdConnections++;
    }
  }
  return connections;
}

// ═══════════════════════ Room 内 Block 跳转 ═══════════════════════

function migrateRoomBlockJumps(scene: ScenePrompt, report: MigrationReport): void {
  const blocks = scene.sceneBlocks || [];
  for (const b of blocks) {
    const posVariantId = (b as any).positionVariantId as string | undefined;
    if (!posVariantId) continue; // 主流程 Block

    // 迁移旧 next_scene_id → completionAction
    const lastEl = (b.elements || []).slice(-1)[0];
    const oldTarget = lastEl?.next_scene_id;
    if (!oldTarget) continue;

    const targetBlock = resolveBlockTarget(blocks, oldTarget);
    if (!targetBlock) continue;

    const targetPosVariantId = (targetBlock as any).positionVariantId as string | undefined;
    if (targetPosVariantId === posVariantId) {
      // 同 Position → next_block
      (b as any).completionAction = { type: 'next_block', targetBlockId: targetBlock.id };
    } else {
      report.manualActions.push(
        `Block "${b.id}" 的 next_scene_id 指向另一个 Position 的 Block "${targetBlock.id}"，无法判断是空间导航还是剧情跳转，请手动处理`
      );
    }
  }
}

// ═══════════════════════ v2 → v3: Connection 端口迁移 ═══════════════════════

const DIR_REVERSE: Record<string,string> = { left:'right', right:'left', up:'down', down:'up' };

function migrateConnectionsV3(scene: ScenePrompt, report: MigrationReport): void {
  const connections = (scene as any).connections as any[] | undefined;
  if (!connections || connections.length === 0) return;
  let migrated = 0;
  for (const c of connections) {
    if (c.fromDirection && c.toDirection) continue; // already v3
    if (c.direction) {
      c.fromDirection = c.fromDirection || c.direction;
      c.toDirection = c.toDirection || DIR_REVERSE[c.fromDirection] || 'left';
      delete c.direction;
      migrated++;
    } else {
      report.manualActions.push(`Connection ${c.id}: 没有 direction 字段，无法迁移端口`);
    }
  }
  if (migrated > 0) report.warnings.push(`[v2→v3] ${migrated} 条 Connection 已从 direction 迁移为 fromDirection/toDirection`);
}

// ═══════════════════════ Main Entry ═══════════════════════

export function migrateScenePrompt(data: ScenePrompt): { scene: ScenePrompt; report: MigrationReport } {
  // 幂等：已迁移到 v3 原样返回
  if (data.schemaVersion && data.schemaVersion >= 3) {
    return { scene: data, report: { ...emptyReport(), warnings: ['schemaVersion >= 3，无需迁移'] } };
  }
  // v2 → v3 Connection 迁移（在 deep copy 上进行）
  const needsV2toV3 = data.schemaVersion === 2;

  // 深拷贝，不修改原始对象
  const scene = JSON.parse(JSON.stringify(data)) as ScenePrompt;
  const report = emptyReport();

  try {
    // v1 → v2: Room 模型迁移（仅在 schemaVersion < 2 时）
    if (!data.schemaVersion || data.schemaVersion < 2) {
      const migrated = hasPositions(scene)
        ? tryModelC(scene, report)
        : hasRoomGrouping(scene)
          ? tryModelB(scene, report)
          : hasLegacyRoom(scene)
            ? tryModelA(scene, report)
            : false;
      if (!migrated) report.warnings.push('无 Room 数据，仅迁移主流程');
      migrateMainFlow(scene, report);
      migrateRoomBlockJumps(scene, report);
    }

    // v2 → v3: Connection 端口迁移
    if (needsV2toV3 || (!data.schemaVersion || data.schemaVersion < 3)) {
      migrateConnectionsV3(scene, report);
    }

    // 全部完成才写 schemaVersion
    scene.schemaVersion = 3;

    return { scene, report };
  } catch (e: any) {
    report.fatalErrors.push(`迁移失败：${e.message}。数据未修改，schemaVersion 未升级。`);
    return { scene: data, report };
  }
}

export function logMigrationReport(report: MigrationReport): void {
  console.group('[SceneMigration] v1 → v2');
  if (report.createdMainFlowNodes > 0) console.log(`  主流程节点: ${report.createdMainFlowNodes}`);
  if (report.createdRooms > 0) console.log(`  Room: ${report.createdRooms}`);
  if (report.createdPositions > 0) console.log(`  Position: ${report.createdPositions}`);
  if (report.createdVariants > 0) console.log(`  Variant: ${report.createdVariants}`);
  if (report.createdConnections > 0) console.log(`  Connection: ${report.createdConnections}`);
  for (const w of report.warnings) console.warn(`  ⚠ ${w}`);
  for (const m of report.manualActions) console.warn(`  ✋ 手动处理: ${m}`);
  for (const f of report.fatalErrors) console.error(`  ❌ 致命: ${f}`);
  console.groupEnd();
}
