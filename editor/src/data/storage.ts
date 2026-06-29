import { GameData } from './types';
import { createEmptyGameData } from './sampleData';
import { migrateScenePrompt, logMigrationReport } from './sceneMigration';

// ---- 本地文件持久化 (通过 Vite API) ----
async function saveDataToFile(projectId: string, data: GameData): Promise<void> {
  try {
    const res = await fetch('/api/data/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId, data }),
    });
    if (!res.ok) {
      console.warn('[storage] 文件保存失败:', await res.text());
    }
  } catch (e) {
    console.warn('[storage] 文件保存异常:', e);
  }
}

async function loadDataFromFile(projectId: string): Promise<GameData | null> {
  try {
    const res = await fetch(`/api/data/load?projectId=${encodeURIComponent(projectId)}`);
    if (!res.ok) return null;
    const json = await res.json();
    return json.data as GameData;
  } catch (e) {
    console.warn('[storage] 文件加载异常:', e);
    return null;
  }
}

const DB_NAME = 'languagetour_editor';
const DB_VERSION = 2;
const STORE_PROJECTS = 'projects';
const STORE_DATA = 'gameData';
const STORE_SNAPSHOTS = 'snapshots';

export interface ProjectMeta {
  id: string;
  name: string;
  createdAt: string;
}

// ---- IndexedDB 底层 ----
let dbCache: IDBDatabase | null = null;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_DATA)) {
        db.createObjectStore(STORE_DATA, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.addEventListener('close', () => { dbCache = null; });
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
}

async function getDB(): Promise<IDBDatabase> {
  if (dbCache) return dbCache;
  dbCache = await openDB();
  return dbCache;
}

function tx(db: IDBDatabase, store: string, mode: IDBTransactionMode) {
  return db.transaction(store, mode).objectStore(store);
}

// ---- 项目管理 ----
export async function listProjects(): Promise<ProjectMeta[]> {
  const db = await getDB();
  return new Promise((resolve) => {
    const req = tx(db, STORE_PROJECTS, 'readonly').getAll();
    req.onsuccess = () => {
      const projects: ProjectMeta[] = req.result || [];
      if (projects.length === 0) {
        // 检查是否已有gameData（可能project元数据丢了但数据还在）
        const dataReq = tx(db, STORE_DATA, 'readonly').get('default');
        dataReq.onsuccess = () => {
          const meta: ProjectMeta = { id: 'default', name: '阳光夏威夷', createdAt: new Date().toISOString() };
          tx(db, STORE_PROJECTS, 'readwrite').put(meta);
          if (!dataReq.result) {
            // 真的首次初始化，创建空数据
            saveDataDirect(db, 'default', createEmptyGameData());
          }
          resolve([meta]);
        };
        dataReq.onerror = () => {
          const meta: ProjectMeta = { id: 'default', name: '阳光夏威夷', createdAt: new Date().toISOString() };
          tx(db, STORE_PROJECTS, 'readwrite').put(meta);
          saveDataDirect(db, 'default', createEmptyGameData());
          resolve([meta]);
        };
      } else {
        resolve(projects);
      }
    };
    req.onerror = () => resolve([]);
  });
}

export async function createProject(name: string): Promise<ProjectMeta> {
  const db = await getDB();
  const id = 'proj_' + Date.now().toString(36);
  const meta: ProjectMeta = { id, name, createdAt: new Date().toISOString() };
  await new Promise<void>((resolve, reject) => {
    const req = tx(db, STORE_PROJECTS, 'readwrite').put(meta);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
  await saveDataDirect(db, id, createEmptyGameData());
  return meta;
}

export async function deleteProject(id: string): Promise<void> {
  const db = await getDB();
  tx(db, STORE_PROJECTS, 'readwrite').delete(id);
  tx(db, STORE_DATA, 'readwrite').delete(id);
}

export async function renameProject(id: string, name: string): Promise<void> {
  const db = await getDB();
  const projects = await listProjects();
  const p = projects.find(x => x.id === id);
  if (p) {
    p.name = name;
    tx(db, STORE_PROJECTS, 'readwrite').put(p);
  }
}

// ---- 数据读写 ----
async function saveDataDirect(db: IDBDatabase, projectId: string, data: GameData): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = tx(db, STORE_DATA, 'readwrite').put({ id: projectId, data });
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function saveData(projectId: string, data: GameData): Promise<void> {
  // 写入当前 schemaVersion
  for (const sp of (data.scenePrompts || [])) {
    sp.schemaVersion = 3;
  }
  const db = await getDB();
  await saveDataDirect(db, projectId, data);
  // 同时保存到本地文件，防止浏览器数据丢失
  saveDataToFile(projectId, data);
}

export async function loadData(projectId: string): Promise<GameData> {
  // 优先从本地文件加载
  const fileData = await loadDataFromFile(projectId);
  if (fileData) {
    // 同步到 IndexedDB
    const db = await getDB();
    await saveDataDirect(db, projectId, fileData);
    return migrateScenes(migrateConditions(fileData));
  }

  // 文件不存在则从 IndexedDB 加载
  const db = await getDB();
  return new Promise((resolve) => {
    const req = tx(db, STORE_DATA, 'readonly').get(projectId);
    req.onsuccess = () => {
      if (req.result) {
        const data = req.result.data;
        if ((data as any).locations && !(data as any).areas) {
          resolve(migrateScenes(migrateOldData(data)));
        } else {
          resolve(migrateScenes(migrateConditions(data)));
        }
      } else {
        const initial = createEmptyGameData();
        saveDataDirect(db, projectId, initial);
        resolve(initial);
      }
    };
    req.onerror = () => resolve(createEmptyGameData());
  });
}

// ---- 导入导出 ----
export function exportJSON(data: GameData): string {
  return JSON.stringify(data, null, 2);
}

export function importJSON(json: string): GameData {
  return JSON.parse(json);
}

export function downloadJSON(data: GameData, projectName: string): void {
  const json = exportJSON(data);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${projectName}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function uploadJSON(): Promise<GameData> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) { reject(new Error('无文件')); return; }
      const reader = new FileReader();
      reader.onload = () => {
        try {
          resolve(importJSON(reader.result as string));
        } catch (e) { reject(e); }
      };
      reader.onerror = () => reject(new Error('读取失败'));
      reader.readAsText(file);
    };
    input.click();
  });
}

// ---- 旧数据迁移 ----
function migrateOldData(old: any): GameData {
  const oldLocs: any[] = old.locations || [];
  const areaMap = new Map<string, string>();
  const zoneMap = new Map<string, string>();
  const areaNames = [...new Set(oldLocs.map((l: any) => l.level1))];
  const areas = areaNames.map(name => {
    const id = 'area_' + name.replace(/[^a-zA-Z0-9一-鿿]/g, '_').toLowerCase();
    areaMap.set(name, id);
    return { id, name, emoji: '', description: '', availableDays: ['Day1','Day2','Day3','Day4','Day5','Day6'], availableTimeSlots: ['上午','下午','晚上'] };
  });
  const zonePairs = [...new Set(oldLocs.map((l: any) => `${l.level1}|||${l.level2}`))];
  const zones = zonePairs.map(pair => {
    const [l1, l2] = pair.split('|||');
    const id = 'zone_' + l2.replace(/[^a-zA-Z0-9一-鿿]/g, '_').toLowerCase();
    zoneMap.set(pair, id);
    return { id, name: l2, emoji: '', areaId: areaMap.get(l1) || '', description: '', availableDays: ['Day1','Day2','Day3','Day4','Day5','Day6'], availableTimeSlots: ['上午','下午','晚上'] };
  });
  const points = oldLocs.map((l: any) => {
    const key = `${l.level1}|||${l.level2}`;
    return {
      id: String(l.id), name: l.level3 || l.name || '',
      emoji: '', zoneId: zoneMap.get(key) || '',
      description: l.description || '', availableDays: l.availableDays || ['Day1','Day2','Day3','Day4','Day5'],
      availableTimeSlots: l.availableTimeSlots || ['上午','下午'], mainFunction: l.mainFunction || '普通事件', backgroundAssetId: l.backgroundAssetId || '',
    };
  });
  return {
    areas, zones, points,
    characters: (old.characters || []).map((c: any) => ({ ...c, firstMeetPointId: c.firstMeetPointId || c.firstMeetLocationId || '', farewellPointId: c.farewellPointId || c.farewellLocationId || '', infoLayers: c.infoLayers || [], age: c.age || '', nationality: c.nationality || '', background: c.background || c.description || '', states: c.states || [] })),
    events: (old.events || []).map((e: any) => ({ ...e, zoneId: e.zoneId || '', pointId: e.pointId || e.locationId || '' })),
    scenePrompts: (old.scenePrompts || []).map((s: any) => ({ ...s })), rewards: old.rewards || [], dictionary: old.dictionary || [],
    assets: old.assets || [], endingRules: old.endingRules || [],
  };
}

// ---- 结构化条件迁移 ----
let _condIdCounter = 0;
function genCondId(): string { _condIdCounter++; return `cond_${Date.now().toString(36)}_${_condIdCounter}`; }

function migrateStringCondition(str: string | null | undefined): any {
  if (!str || typeof str !== 'string' || str.trim() === '') return null;
  const s = str.trim();
  // Pattern: "event_id" → event condition
  if (/^[a-zA-Z0-9_-]+$/.test(s) && s.length < 40) {
    return { id: genCondId(), operator: 'AND', groups: [], nodes: [{ id: genCondId(), type: 'event', eventId: s }] };
  }
  // Generic flag
  return { id: genCondId(), operator: 'AND', groups: [], nodes: [{ id: genCondId(), type: 'flag', flagName: s, flagValue: 'true' }] };
}

function migrateStringConditions(list: any[] | undefined): any[] {
  if (!Array.isArray(list)) return [];
  // Check if already migrated (first item is an object with operator)
  if (list.length > 0 && typeof list[0] === 'object' && 'operator' in list[0]) return list;
  return (list as string[]).map(c => migrateStringCondition(c)).filter(Boolean);
}

function migrateConditions(data: any): any {
  // Migrate EndingCondition.conditions
  if (Array.isArray(data.endingRules)) {
    data.endingRules = data.endingRules.map((r: any) => ({
      ...r,
      conditions: migrateStringConditions(r.conditions),
    }));
  }
  return data;
}

// ---- 版本快照 ----
export interface SnapshotMeta {
  id: string;
  name: string;
  projectId: string;
  createdAt: string;
}

export async function saveSnapshot(projectId: string, name: string, data: GameData): Promise<SnapshotMeta> {
  const db = await getDB();
  const id = 'snap_' + Date.now().toString(36);
  const meta: SnapshotMeta = { id, name, projectId, createdAt: new Date().toISOString() };
  return new Promise((resolve, reject) => {
    const req = tx(db, STORE_SNAPSHOTS, 'readwrite').put({ id, name, projectId, data, createdAt: meta.createdAt });
    req.onsuccess = () => resolve(meta);
    req.onerror = () => reject(req.error);
  });
}

export async function loadSnapshot(id: string): Promise<GameData | null> {
  const db = await getDB();
  return new Promise((resolve) => {
    const req = tx(db, STORE_SNAPSHOTS, 'readonly').get(id);
    req.onsuccess = () => resolve(req.result?.data || null);
    req.onerror = () => resolve(null);
  });
}

export async function listSnapshots(projectId: string): Promise<SnapshotMeta[]> {
  const db = await getDB();
  return new Promise((resolve) => {
    const req = tx(db, STORE_SNAPSHOTS, 'readonly').getAll();
    req.onsuccess = () => {
      const all: SnapshotMeta[] = req.result || [];
      resolve(all.filter(s => s.projectId === projectId));
    };
    req.onerror = () => resolve([]);
  });
}

export async function deleteSnapshot(id: string): Promise<void> {
  const db = await getDB();
  tx(db, STORE_SNAPSHOTS, 'readwrite').delete(id);
}

// ── Scene migration wrapper ──
function migrateScenes(data: GameData): GameData {
  if (!data.scenePrompts) return data;
  for (let i = 0; i < data.scenePrompts.length; i++) {
    const { scene, report } = migrateScenePrompt(data.scenePrompts[i]);
    data.scenePrompts[i] = scene;
    if (report.createdPositions > 0 || report.createdMainFlowNodes > 0 || report.manualActions.length > 0) {
      logMigrationReport(report);
    }
  }
  return data;
}
