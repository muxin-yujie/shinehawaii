import type { GameData } from './types';

export function loadGameDataFromFile(file: File): Promise<GameData> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        resolve(JSON.parse(reader.result as string));
      } catch (e) {
        reject(new Error(`JSON 解析失败: ${(e as Error).message}`));
      }
    };
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsText(file);
  });
}

/** 从 GameData 找第一个可播放的事件+场景 */
export function findFirstPlayable(data: GameData) {
  if (!data.events || !data.scenePrompts) return null;
  for (const ev of data.events) {
    const sp = data.scenePrompts.find(s => s.eventId === ev.id);
    if (sp && sp.sceneBlocks && sp.sceneBlocks.length > 0) {
      return { event: ev, scene: sp };
    }
  }
  return null;
}

/** 根据 assetId 查找 URL */
export function resolveAssetUrl(data: GameData, assetId: string): string {
  if (!assetId || !data.assets) return '';
  const a = data.assets.find(x => x.id === assetId);
  return a?.url || '';
}
