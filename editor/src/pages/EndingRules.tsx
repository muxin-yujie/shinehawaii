import React, { useState } from 'react';
import { EndingCondition, ConditionGroup } from '../data/types';
import { PropertyPanel } from '../components/PropertyPanel';
import { ConditionEditor } from '../components/ConditionEditor';
import { idGen } from './utils';

interface Props {
  endingRules: EndingCondition[];
  onChange: (ers: EndingCondition[]) => void;
  events: { id: string; name: string }[];
}

export const EndingRules = React.memo<Props>(({ endingRules, onChange, events }) => {
  const [selected, setSelected] = useState<EndingCondition | null>(null);

  const update = (er: EndingCondition) => {
    onChange(endingRules.map(x => x.id === er.id ? er : x));
    setSelected(er);
  };

  const add = () => {
    const ne: EndingCondition = {
      id: idGen('ending'),
      name: '新结局',
      conditions: [],
      resultTitle: '',
      resultDescription: '',
    };
    onChange([...endingRules, ne]);
    setSelected(ne);
  };

  const del = (id: string) => {
    if (confirm('删除此结局规则？')) {
      onChange(endingRules.filter(r => r.id !== id));
      if (selected?.id === id) setSelected(null);
    }
  };

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <div className="main-content">
        <div className="main-scroll">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
            <h3 style={{ fontSize: 15, color: 'var(--title)' }}>结算规则 ({endingRules.length})</h3>
            <button className="btn btn-pri btn-sm" onClick={add}>+ 新增结局</button>
          </div>

          {endingRules.map(er => (
            <div key={er.id} className={`card${selected?.id === er.id ? ' selected' : ''}`}
              style={{ cursor: 'pointer' }}
              onClick={() => setSelected(er)}>
              <div className="card-head">
                <strong>{er.name}</strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  <span className="tag green">{er.conditions.length} 个条件</span>
                  <button className="btn btn-sm btn-danger" style={{ padding: '1px 6px' }}
                    onClick={e => { e.stopPropagation(); del(er.id); }}>×</button>
                </div>
              </div>
              <div style={{ fontSize: 12 }}>
                <p style={{ color: 'var(--title)', fontWeight: 600 }}>🏆 {er.resultTitle}</p>
                <p style={{ color: 'var(--muted)', marginTop: 2 }}>{er.resultDescription.slice(0, 80)}{er.resultDescription.length > 80 ? '...' : ''}</p>
              </div>
              <div style={{ marginTop: 6, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {er.conditions.flatMap(cg => cg.nodes).map(n =>
                  <span key={n.id} className="tag blue">
                    {n.type === 'event' ? (events.find(e => e.id === n.eventId)?.name || n.eventId) :
                     n.type === 'flag' ? n.flagName : `${n.type}:${n.eventId||n.itemId||''}`}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
      <PropertyPanel title={selected ? `编辑：${selected.name}` : '结局属性'}>
        {selected && (
          <div>
            <div className="fg"><label>结局 ID</label><input value={selected.id} onChange={e => update({ ...selected, id: e.target.value })} /></div>
            <div className="fg"><label>名称</label><input value={selected.name} onChange={e => update({ ...selected, name: e.target.value })} /></div>
            <div className="fg"><label>结果标题</label><input value={selected.resultTitle} onChange={e => update({ ...selected, resultTitle: e.target.value })} /></div>
            <div className="fg"><label>结果描述</label><textarea value={selected.resultDescription} onChange={e => update({ ...selected, resultDescription: e.target.value })} /></div>
            <div className="fg">
              <label>条件</label>
              <div style={{ maxHeight: 250, overflowY: 'auto' }}>
                {(selected.conditions || []).map((cg, i) => (
                  <ConditionEditor
                    key={cg.id || i}
                    value={cg}
                    onChange={v => {
                      const cs = [...(selected.conditions || [])];
                      if (v) cs[i] = v; else cs.splice(i, 1);
                      update({ ...selected, conditions: cs });
                    }}
                    eventList={events}
                  />
                ))}
                <button className="btn btn-ghost btn-xs" style={{ marginTop: 4 }}
                  onClick={() => update({ ...selected, conditions: [...(selected.conditions || []), { id: idGen('cg'), operator: 'AND' as const, groups: [], nodes: [] }] })}>
                  + 添加条件组
                </button>
              </div>
            </div>
          </div>
        )}
      </PropertyPanel>
    </div>
  );
});
