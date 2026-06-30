import { GameData, ValidationError } from './types';

export function validateAll(data: GameData): ValidationError[] {
  const errors: ValidationError[] = [];
  const pointIds = new Set(data.points.map(p => p.id));
  const zoneIds = new Set(data.zones.map(z => z.id));
  const areaIds = new Set(data.areas.map(a => a.id));
  const eventIds = new Set(data.events.map(e => e.id));
  const charIds = new Set(data.characters.map(c => c.id));
  const rewardIds = new Set(data.rewards.map(r => r.id));
  const assetIds = new Set(data.assets.map(a => a.id));
  // ID 重复检查
  checkDuplicates(data.points.map(p => p.id), '地点ID', errors);
  checkDuplicates(data.zones.map(z => z.id), '区域ID', errors);
  checkDuplicates(data.areas.map(a => a.id), '大区域ID', errors);
  checkDuplicates(data.events.map(e => e.id), '事件ID', errors);
  checkDuplicates(data.characters.map(c => c.id), '角色ID', errors);
  checkDuplicates(data.rewards.map(r => r.id), '奖励ID', errors);
  checkDuplicates(data.assets.map(a => a.id), '素材ID', errors);

  // Zone 引用检查
  for (const z of data.zones) {
    if (!areaIds.has(z.areaId)) {
      errors.push({ type: 'error', category: '区域', message: `区域「${z.name}」的所属大区域「${z.areaId}」不存在`, ids: [z.id, z.areaId] });
    }
  }
  // Point 引用检查
  for (const p of data.points) {
    if (!zoneIds.has(p.zoneId)) {
      errors.push({ type: 'error', category: '地点', message: `地点「${p.name}」的所属区域「${p.zoneId}」不存在`, ids: [p.id, p.zoneId] });
    }
  }

  // 事件检查
  for (const ev of data.events) {
    if (!ev.pointId) {
      errors.push({ type: 'error', category: '事件', message: `事件「${ev.name}」未绑定地点`, ids: [ev.id] });
    } else if (!pointIds.has(ev.pointId)) {
      errors.push({ type: 'error', category: '事件', message: `事件「${ev.name}」绑定的地点「${ev.pointId}」不存在`, ids: [ev.id, ev.pointId] });
    }
    for (const rid of ev.rewardIds) {
      if (!rewardIds.has(rid)) {
        errors.push({ type: 'error', category: '奖励', message: `事件「${ev.name}」引用的奖励${rid}不存在`, ids: [ev.id, rid] });
      }
    }
    for (const cid of ev.characterIds) {
      if (!charIds.has(cid)) {
        errors.push({ type: 'error', category: '角色', message: `事件「${ev.name}」引用的角色「${cid}」不存在`, ids: [ev.id, cid] });
      }
    }
    if (ev.type === '邂逅事件' && ev.prerequisiteEventIds.length === 0) {
      errors.push({ type: 'warning', category: '事件', message: `邂逅事件「${ev.name}」没有设置前置事件`, ids: [ev.id] });
    }
    if (ev.type === '告别事件' && ev.day === 'Day5' && ev.prerequisiteEventIds.length === 0) {
      errors.push({ type: 'warning', category: '事件', message: `Day5告别事件「${ev.name}」缺少前置条件`, ids: [ev.id] });
    }
  }

  // 素材引用检查
  for (const p of data.points) {
    if (p.backgroundAssetId && !assetIds.has(p.backgroundAssetId)) {
      errors.push({ type: 'warning', category: '素材', message: `地点「${p.name}」的背景素材「${p.backgroundAssetId}」不存在`, ids: [p.id, p.backgroundAssetId] });
    }
  }
  for (const ch of data.characters) {
    if (ch.portraitAssetId && !assetIds.has(ch.portraitAssetId)) {
      errors.push({ type: 'warning', category: '素材', message: `角色「${ch.name}」的立绘素材「${ch.portraitAssetId}」不存在`, ids: [ch.id, ch.portraitAssetId] });
    }
  }

  for (const scene of data.scenePrompts || []) {
    const sceneName = scene.name || scene.id;
    let endEventCount = 0;

    for (const block of scene.sceneBlocks || []) {
      for (const el of block.elements || []) {
        if (el.type !== 'end_event') continue;
        endEventCount += 1;

        if (el.routeAction === 'next_event') {
          if (!el.targetEventId) {
            errors.push({
              type: 'error',
              category: 'scene',
              message: `Scene "${sceneName}" has an end_event set to next_event without a target event.`,
              ids: [scene.id, block.id, el.id],
            });
          } else {
            if (!eventIds.has(el.targetEventId)) {
              errors.push({
                type: 'error',
                category: 'scene',
                message: `Scene "${sceneName}" end_event target "${el.targetEventId}" does not exist.`,
                ids: [scene.id, block.id, el.id, el.targetEventId],
              });
            }
            if (el.targetEventId === scene.eventId) {
              errors.push({
                type: 'warning',
                category: 'scene',
                message: `Scene "${sceneName}" end_event points back to the same event.`,
                ids: [scene.id, block.id, el.id, el.targetEventId],
              });
            }
          }
        } else if (el.targetEventId) {
          errors.push({
            type: 'warning',
            category: 'scene',
            message: `Scene "${sceneName}" end_event has an unused targetEventId for route "${el.routeAction}".`,
            ids: [scene.id, block.id, el.id, el.targetEventId],
          });
        }
      }
    }

    if (endEventCount > 1) {
      errors.push({
        type: 'warning',
        category: 'scene',
        message: `Scene "${sceneName}" contains ${endEventCount} end_event elements; Player only reads the first one.`,
        ids: [scene.id],
      });
    }
  }

  return errors;
}

function checkDuplicates(ids: string[], category: string, errors: ValidationError[]) {
  const seen = new Map<string, number>();
  for (const id of ids) { seen.set(id, (seen.get(id) || 0) + 1); }
  for (const [id, count] of seen) {
    if (count > 1) errors.push({ type: 'error', category, message: `${category}「${id}」重复 ${count} 次`, ids: [id] });
  }
}
