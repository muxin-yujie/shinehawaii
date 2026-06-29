import React, { useState } from 'react';
import { GameEvent, EventType } from '../data/types';
import { PropertyPanel } from '../components/PropertyPanel';
import { idGen } from './utils';

const EVENT_TYPES: EventType[] = ['强制事件', '普通事件', '邂逅事件', '旅行线索', '购物事件', '美食事件', '告别事件'];
const DAYS = ['Day1', 'Day2', 'Day3', 'Day4', 'Day5', 'Day6'];
const SLOTS = ['上午', '下午', '晚上'];

interface Props {
  events: GameEvent[];
  onChange: (evs: GameEvent[]) => void;
  locations: { id: string; name: string; zoneId?: string }[];
  zones: { id: string; name: string }[];
  characters: { id: string; name: string }[];
  rewards: { id: string; name: string }[];
}

export const EventManager = React.memo<Props>(({
  events, onChange, locations, zones, characters, rewards,
}) => {
  const [selected, setSelected] = useState<GameEvent | null>(null);
  const [filterDay, setFilterDay] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterLoc, setFilterLoc] = useState('');

  const locName = (ev: GameEvent) => {
    if (ev.pointId) return locations.find(l => l.id === ev.pointId)?.name || ev.pointId;
    if (ev.zoneId) return zones.find(z => z.id === ev.zoneId)?.name || ev.zoneId;
    return '未绑定';
  };

  const filtered = events.filter(e => {
    if (filterDay && e.day !== filterDay) return false;
    if (filterType && e.type !== filterType) return false;
    if (filterLoc && e.pointId !== filterLoc && e.zoneId !== filterLoc) return false;
    return true;
  });

  const updateEvent = (ev: GameEvent) => {
    onChange(events.map(e => e.id === ev.id ? ev : e));
    setSelected(ev);
  };

  const addEvent = () => {
    const ne: GameEvent = {
      id: idGen('event'),
      name: '新事件',
      type: '普通事件',
      day: 'Day1',
      timeSlot: '上午',
      pointId: '', zoneId: '',
      characterIds: [],
      prerequisiteEventIds: [],
      rewardIds: [],
      nextEventIds: [],
      dialogueId: '',
      description: '',
    };
    onChange([...events, ne]);
    setSelected(ne);
  };

  const delEvent = (id: string) => {
    if (confirm('删除此事件？')) {
      onChange(events.filter(e => e.id !== id));
      if (selected?.id === id) setSelected(null);
    }
  };

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <div className="main-content">
        <div className="main-scroll">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <h3 style={{ fontSize: 15, color: 'var(--title)' }}>事件列表 ({filtered.length})</h3>
            <button className="btn btn-pri btn-sm" onClick={addEvent}>+ 新增事件</button>
          </div>

          <div className="filter-bar">
            <select value={filterDay} onChange={e => setFilterDay(e.target.value)}>
              <option value="">全部日期</option>
              {DAYS.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
            <select value={filterType} onChange={e => setFilterType(e.target.value)}>
              <option value="">全部类型</option>
              {EVENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            <select value={filterLoc} onChange={e => setFilterLoc(e.target.value)}>
              <option value="">全部地点</option>
              <optgroup label="二级地点">
                {zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
              </optgroup>
              <optgroup label="三级地点">
                {locations.map(l => <option key={l.id} value={l.id}>{l?.name}</option>)}
              </optgroup>
            </select>
          </div>

          <table>
            <thead>
              <tr>
                <th>ID</th><th>事件名</th><th>日期</th><th>时段</th><th>地点</th><th>类型</th><th>前置</th><th>奖励</th><th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(ev => (
                <tr key={ev.id} className={selected?.id === ev.id ? 'selected' : ''}
                  onClick={() => setSelected(ev)}>
                  <td style={{ fontFamily: 'mono', fontSize: 10 }}>{ev.id}</td>
                  <td><strong>{ev.name}</strong></td>
                  <td>{ev.day}</td>
                  <td>{ev.timeSlot}</td>
                  <td>{locName(ev)}</td>
                  <td><span className="tag pink">{ev.type}</span></td>
                  <td>{ev.prerequisiteEventIds.length}</td>
                  <td>{ev.rewardIds.length}</td>
                  <td>
                    <button className="btn btn-sm btn-danger" style={{ padding: '1px 6px', fontSize: 10 }}
                      onClick={e => { e.stopPropagation(); delEvent(ev.id); }}>×</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <PropertyPanel title={selected ? `编辑：${selected.name}` : '事件属性'}>
        {selected && (
          <div>
            <div className="fg"><label>事件 ID</label><input value={selected.id} onChange={e => updateEvent({ ...selected, id: e.target.value })} /></div>
            <div className="fg"><label>事件名</label><input value={selected.name} onChange={e => updateEvent({ ...selected, name: e.target.value })} /></div>
            <div className="fg">
              <label>事件类型</label>
              <select value={selected.type} onChange={e => updateEvent({ ...selected, type: e.target.value as EventType })}>
                {EVENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="fg"><label>绑定日期</label>
              <select value={selected.day} onChange={e => updateEvent({ ...selected, day: e.target.value })}>
                {DAYS.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div className="fg"><label>绑定时间段</label>
              <select value={selected.timeSlot} onChange={e => updateEvent({ ...selected, timeSlot: e.target.value })}>
                {SLOTS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="fg"><label>绑定二级地点</label>
              <select value={selected.zoneId} onChange={e => updateEvent({ ...selected, zoneId: e.target.value, pointId: '' })}>
                <option value="">(无 — 绑定三级地点)</option>
                {zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
              </select>
            </div>
            <div className="fg"><label>绑定三级地点</label>
              <select value={selected.pointId} onChange={e => updateEvent({ ...selected, pointId: e.target.value, zoneId: '' })}>
                <option value="">(无 — 绑定二级地点)</option>
                {locations.filter(l => !selected.zoneId || l.zoneId === selected.zoneId).map(l => {
                  const z = zones.find(z => z.id === l.zoneId);
                  return <option key={l.id} value={l.id}>{z ? z.name + ' › ' : ''}{l.name}</option>;
                })}
              </select>
            </div>
            <div className="fg"><label>绑定角色</label>
              <select multiple value={selected.characterIds}
                onChange={e => updateEvent({ ...selected, characterIds: Array.from(e.target.selectedOptions, o => o.value) })}
                style={{ minHeight: 60 }}>
                {characters.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="fg"><label>前置事件</label>
              <select multiple value={selected.prerequisiteEventIds}
                onChange={e => updateEvent({ ...selected, prerequisiteEventIds: Array.from(e.target.selectedOptions, o => o.value) })}
                style={{ minHeight: 60 }}>
                {events.filter(e => e.id !== selected.id).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </div>
            <div className="fg"><label>奖励</label>
              <select multiple value={selected.rewardIds}
                onChange={e => updateEvent({ ...selected, rewardIds: Array.from(e.target.selectedOptions, o => o.value) })}
                style={{ minHeight: 60 }}>
                {rewards.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </div>
            <div className="fg"><label>完成后解锁的事件（可多选，可能跨天）</label>
              <select multiple value={selected.nextEventIds}
                onChange={e => updateEvent({ ...selected, nextEventIds: Array.from(e.target.selectedOptions, o => o.value) })}
                style={{ minHeight: 60 }}>
                {events.filter(e => e.id !== selected.id).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </div>
            <div className="fg"><label>事件描述</label><textarea value={selected.description} onChange={e => updateEvent({ ...selected, description: e.target.value })} /></div>
          </div>
        )}
      </PropertyPanel>
    </div>
  );
});
