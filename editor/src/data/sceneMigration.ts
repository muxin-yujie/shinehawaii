/**
 * sceneMigration.ts - 当前仅保留最薄入口：兼容日志 + 直接返回新数据。
 * 旧的 v1/v2/v3 迁移兼容层已不再需要。
 */

import type { ScenePrompt } from './types';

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
  return {
    createdMainFlowNodes: 0,
    createdRooms: 0,
    createdPositions: 0,
    createdVariants: 0,
    createdConnections: 0,
    warnings: [],
    manualActions: [],
    fatalErrors: [],
  };
}

export function migrateScenePrompt(data: ScenePrompt): { scene: ScenePrompt; report: MigrationReport } {
  return {
    scene: data,
    report: {
      ...emptyReport(),
      warnings: data.schemaVersion && data.schemaVersion >= 3 ? ['schemaVersion >= 3, no migration needed'] : [],
    },
  };
}

export function logMigrationReport(report: MigrationReport): void {
  if (report.createdMainFlowNodes > 0) console.log(`mainFlowNodes: ${report.createdMainFlowNodes}`);
  if (report.createdRooms > 0) console.log(`rooms: ${report.createdRooms}`);
  if (report.createdPositions > 0) console.log(`positions: ${report.createdPositions}`);
  if (report.createdVariants > 0) console.log(`variants: ${report.createdVariants}`);
  if (report.createdConnections > 0) console.log(`connections: ${report.createdConnections}`);
  for (const w of report.warnings) console.warn(w);
  for (const m of report.manualActions) console.warn(m);
  for (const f of report.fatalErrors) console.error(f);
}
