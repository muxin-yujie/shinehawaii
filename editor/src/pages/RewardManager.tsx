import React, { useState } from 'react';
import { Reward, RewardType } from '../data/types';
import { PropertyPanel } from '../components/PropertyPanel';
import { idGen } from './utils';

const REWARD_TYPES: RewardType[] = ['旅行印记', '纪念品', '回忆碎片', '服装', '旅行勋章'];

interface Props {
  rewards: Reward[];
  onChange: (rs: Reward[]) => void;
  events: { id: string; name: string }[];
}

export const RewardManager = React.memo<Props>(({ rewards, onChange, events }) => {
  const [selected, setSelected] = useState<Reward | null>(null);

  const update = (r: Reward) => {
    onChange(rewards.map(x => x.id === r.id ? r : x));
    setSelected(r);
  };

  const add = () => {
    const nr: Reward = {
      id: idGen('reward'),
      name: '新奖励',
      type: '纪念品',
      description: '',
      sourceEventId: '',
      clueGroupId: '',
      assetId: '',
    };
    onChange([...rewards, nr]);
    setSelected(nr);
  };

  const del = (id: string) => {
    if (confirm('删除此奖励？')) {
      onChange(rewards.filter(r => r.id !== id));
      if (selected?.id === id) setSelected(null);
    }
  };

  const typeIcon = (t: string) => {
    const map: Record<string, string> = { '旅行印记': '📍', '纪念品': '🎀', '回忆碎片': '💎', '服装': '👗', '旅行勋章': '🏅' };
    return map[t] || '🎁';
  };

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <div className="main-content">
        <div className="main-scroll">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
            <h3 style={{ fontSize: 15, color: 'var(--title)' }}>奖励列表 ({rewards.length})</h3>
            <button className="btn btn-pri btn-sm" onClick={add}>+ 新增奖励</button>
          </div>
          <table>
            <thead><tr><th>ID</th><th>名称</th><th>类型</th><th>来源事件</th><th></th></tr></thead>
            <tbody>
              {rewards.map(r => (
                <tr key={r.id} className={selected?.id === r.id ? 'selected' : ''}
                  onClick={() => setSelected(r)}>
                  <td style={{ fontFamily: 'mono', fontSize: 10 }}>{r.id}</td>
                  <td><strong>{typeIcon(r.type)} {r.name}</strong></td>
                  <td><span className="tag pink">{r.type}</span></td>
                  <td>{events.find(e => e.id === r.sourceEventId)?.name || '-'}</td>
                  <td><button className="btn btn-sm btn-danger" style={{ padding: '1px 6px' }}
                    onClick={e => { e.stopPropagation(); del(r.id); }}>×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <PropertyPanel title={selected ? `编辑：${selected.name}` : '奖励属性'}>
        {selected && (
          <div>
            <div className="fg"><label>奖励 ID</label><input value={selected.id} onChange={e => update({ ...selected, id: e.target.value })} /></div>
            <div className="fg"><label>名称</label><input value={selected.name} onChange={e => update({ ...selected, name: e.target.value })} /></div>
            <div className="fg"><label>类型</label>
              <select value={selected.type} onChange={e => update({ ...selected, type: e.target.value as RewardType })}>
                {REWARD_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="fg"><label>描述</label><textarea value={selected.description} onChange={e => update({ ...selected, description: e.target.value })} /></div>
            <div className="fg"><label>来源事件</label>
              <select value={selected.sourceEventId} onChange={e => update({ ...selected, sourceEventId: e.target.value })}>
                <option value="">(无)</option>
                {events.map(ev => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
              </select>
            </div>
            <div className="fg"><label>线索组 ID</label><input value={selected.clueGroupId} onChange={e => update({ ...selected, clueGroupId: e.target.value })} /></div>
            <div className="fg"><label>素材 ID</label><input value={selected.assetId} onChange={e => update({ ...selected, assetId: e.target.value })} /></div>
          </div>
        )}
      </PropertyPanel>
    </div>
  );
});
