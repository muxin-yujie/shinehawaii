import { GameData, PageKey } from './types';

export function buildAIContext(data: GameData, page: PageKey): string {
  const limit = 30;
  const parts: string[] = [];

  const pointPath = (id: string) => {
    const p = data.points.find(x => x.id === id);
    if (!p) return id;
    const z = data.zones.find(x => x.id === p.zoneId);
    const a = z ? data.areas.find(x => x.id === z.areaId) : null;
    return [a?.name, z?.name, p.name].filter(Boolean).join(' › ');
  };

  const summary = [
    `${data.areas.length}个区域`, `${data.zones.length}个专区`, `${data.points.length}个地点`,
    `${data.characters.length}个角色`, `${data.events.length}个事件`,
    `${(data.scenePrompts || []).length}个场景`,
    `${data.rewards.length}个奖励`, `${data.assets.length}个素材`,
    `${(data.endingRules || []).length}个结局条件`,
  ].join('，');
  parts.push(`【当前项目总览】${summary}`);

  switch (page) {
    case 'locations': {
      const lines: string[] = [];
      lines.push('【地点数据 - 三级层级】');
      const areaItems = data.areas.slice(0, limit);
      lines.push(`--- 区域 (${data.areas.length}个) ---`);
      areaItems.forEach(a => {
        lines.push(`${a.emoji || '📍'} ${a.name} - ${a.description || '(无描述)'}`);
        const childZones = data.zones.filter(z => z.areaId === a.id).slice(0, 10);
        childZones.forEach(z => {
          lines.push(`  ${z.emoji || '📍'} ${z.name} - ${z.description || '(无描述)'}`);
          const childPoints = data.points.filter(p => p.zoneId === z.id).slice(0, 10);
          childPoints.forEach(p => {
            lines.push(`    ${p.emoji || '📍'} ${p.name} [${p.mainFunction || '无标签'}]${p.description ? ' - ' + p.description : ''}`);
          });
          if (data.points.filter(p => p.zoneId === z.id).length > 10) lines.push('    ...等');
        });
        if (data.zones.filter(z => z.areaId === a.id).length > 10) lines.push('  ...等');
      });
      if (data.areas.length > limit) lines.push(`...共${data.areas.length}个区域，仅展示前${limit}个`);
      parts.push(lines.join('\n'));
      break;
    }

    case 'characters': {
      const lines: string[] = [];
      lines.push('【角色数据】');
      const items = data.characters.slice(0, limit);
      items.forEach(c => {
        lines.push(`${c.emoji || '👤'} ${c.name} [${c.role}]`);
        if (c.age) lines.push(`  年龄: ${c.age}`);
        if (c.nationality) lines.push(`  国籍: ${c.nationality}`);
        if (c.background) lines.push(`  人物设定: ${c.background.slice(0, 300)}`);
        if (c.firstMeetPointId) lines.push(`  初见地点: ${pointPath(c.firstMeetPointId)}`);
        if (c.infoLayers?.length) {
          lines.push(`  信息层(${c.infoLayers.length}层):`);
          c.infoLayers.forEach(l => lines.push(`    - ${l.title}: ${l.role} / ${l.description?.slice(0, 80) || ''}`));
        }
        lines.push('');
      });
      if (data.characters.length > limit) lines.push(`...共${data.characters.length}个角色，仅展示前${limit}个`);
      parts.push(lines.join('\n'));
      break;
    }

    case 'events': {
      const lines: string[] = [];
      lines.push('【事件数据】');
      const items = data.events.slice(0, limit);
      items.forEach(e => {
        const charNames = (e.characterIds || []).map(id => data.characters.find(c => c.id === id)?.name || id);
        const locName = e.pointId ? pointPath(e.pointId) : (e.zoneId ? (data.zones.find(z => z.id === e.zoneId)?.name || e.zoneId) : '');
        lines.push(`${e.name} [${e.type}]`);
        if (e.day) lines.push(`  时间: ${e.day} ${e.timeSlot || ''}`);
        if (locName) lines.push(`  地点: ${locName}`);
        if (charNames.length) lines.push(`  角色: ${charNames.join('、')}`);
        if (e.description) lines.push(`  描述: ${e.description}`);
        if (e.prerequisiteEventIds?.length) {
          const preNames = e.prerequisiteEventIds.map(id => data.events.find(ev => ev.id === id)?.name || id);
          lines.push(`  前置事件: ${preNames.join('、')}`);
        }
        if (e.rewardIds?.length) {
          const rwNames = e.rewardIds.map(id => data.rewards.find(r => r.id === id)?.name || id);
          lines.push(`  奖励: ${rwNames.join('、')}`);
        }
        lines.push('');
      });
      if (data.events.length > limit) lines.push(`...共${data.events.length}个事件，仅展示前${limit}个`);
      parts.push(lines.join('\n'));
      break;
    }

    case 'scenes': {
      const lines: string[] = [];
      lines.push('【场景数据】');
      const scenes = (data.scenePrompts || []);
      const items = scenes.slice(0, limit);
      items.forEach(s => {
        const evName = data.events.find(e => e.id === s.eventId)?.name || s.eventId;
        const charNames = (s.characterAssetIds || []).map(id => data.assets.find(a => a.id === id)?.name || id);
        lines.push(`${s.name} [事件: ${evName}] [氛围: ${s.mood || '-'}]`);
        if (s.narrationZh) lines.push(`  旁白: ${s.narrationZh.slice(0, 120)}`);
        if (s.narrationEn) lines.push(`  Narration: ${s.narrationEn.slice(0, 120)}`);
        if (s.aiPrompt) lines.push(`  AI指令: ${s.aiPrompt.slice(0, 200)}`);
        if (charNames.length) lines.push(`  出场角色: ${charNames.join('、')}`);
        if (s.branches?.length) {
          s.branches.forEach(b => {
            const target = scenes.find(ss => ss.id === b.nextSceneId)?.name || b.nextSceneId;
            lines.push(`  分支: ${b.condition} → ${target}`);
          });
        }
        if (s.sceneBlocks?.length) {
          lines.push(`  场景块(${s.sceneBlocks.length}个):`);
          s.sceneBlocks.slice(0, 5).forEach(b => {
            const elCount = (b.elements || []).length;
            lines.push(`    - ${b.scene_name} [${b.mood || '-'}] [${b.timeOfDay || '-'}] [元素:${elCount}个]`);
          });
          if (s.sceneBlocks.length > 5) lines.push('    ...等');
        }
        lines.push('');
      });
      if (scenes.length > limit) lines.push(`...共${scenes.length}个场景，仅展示前${limit}个`);
      parts.push(lines.join('\n'));
      break;
    }

    case 'rewards': {
      const lines: string[] = [];
      lines.push('【奖励数据】');
      const items = data.rewards.slice(0, limit);
      items.forEach(r => {
        const srcEv = r.sourceEventId ? (data.events.find(e => e.id === r.sourceEventId)?.name || r.sourceEventId) : '';
        lines.push(`${r.name} [${r.type}] ${srcEv ? '来源: ' + srcEv : ''} - ${r.description || ''}`);
      });
      if (data.rewards.length > limit) lines.push(`...共${data.rewards.length}个奖励，仅展示前${limit}个`);
      parts.push(lines.join('\n'));
      break;
    }

    case 'assets': {
      const lines: string[] = [];
      lines.push('【素材数据】');
      const byType: Record<string, string[]> = {};
      data.assets.forEach(a => {
        if (!byType[a.type]) byType[a.type] = [];
        if (byType[a.type].length < limit) byType[a.type].push(`${a.name} ${a.description ? '- ' + a.description.slice(0, 60) : ''}`);
      });
      Object.entries(byType).forEach(([type, items]) => {
        lines.push(`${type} (${data.assets.filter(a => a.type === type).length}个):`);
        items.forEach(s => lines.push(`  - ${s}`));
      });
      parts.push(lines.join('\n'));
      break;
    }

    case 'endings': {
      const lines: string[] = [];
      lines.push('【结局条件数据】');
      const endings = data.endingRules || [];
      const items = endings.slice(0, limit);
      items.forEach(e => {
        lines.push(`${e.name}`);
        if (e.conditions?.length) lines.push(`  条件: ${e.conditions.join(' AND ')}`);
        if (e.resultTitle) lines.push(`  结局: ${e.resultTitle}`);
        if (e.resultDescription) lines.push(`  描述: ${e.resultDescription}`);
        lines.push('');
      });
      if (endings.length > limit) lines.push(`...共${endings.length}个结局条件`);
      parts.push(lines.join('\n'));
      break;
    }

    case 'schedule': {
      const lines: string[] = [];
      lines.push('【日程数据 - 事件按时间排列】');
      const byDay: Record<string, typeof data.events> = {};
      data.events.forEach(e => {
        const d = e.day || '未排期';
        if (!byDay[d]) byDay[d] = [];
        byDay[d].push(e);
      });
      Object.entries(byDay).forEach(([day, evs]) => {
        lines.push(`${day}:`);
        const sorted = [...evs].sort((a, b) => (a.timeSlot || '').localeCompare(b.timeSlot || ''));
        sorted.forEach(e => {
          const locName = e.pointId ? pointPath(e.pointId) : (e.zoneId || '');
          lines.push(`  ${e.timeSlot || '?'} ${e.name} [${e.type}] @ ${locName}`);
        });
      });
      parts.push(lines.join('\n'));
      break;
    }

    default:
      break;
  }

  return parts.join('\n\n');
}
