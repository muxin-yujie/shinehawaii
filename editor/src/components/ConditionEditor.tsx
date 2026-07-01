import React, { useState } from 'react';
import { ConditionGroup, ConditionNode, ConditionOperator } from '../data/types';

interface Props {
  value: ConditionGroup | null;
  onChange: (v: ConditionGroup | null) => void;
  eventList: { id: string; name: string }[];
  charList?: { id: string; name: string }[];
  rewardList?: { id: string; name: string }[];
  compact?: boolean;
}

let _cid = 0;
function cid(): string { _cid++; return `cn_${Date.now().toString(36)}_${_cid}`; }

function emptyNode(): ConditionNode {
  return { id: cid(), type: 'event' };
}

function emptyGroup(): ConditionGroup {
  return { id: cid(), operator: 'AND', groups: [], nodes: [] };
}

const NODE_TYPE_OPTIONS: { type: ConditionNode['type']; label: string; icon: string }[] = [
  { type: 'event', label: '完成事件', icon: '✅' },
  { type: 'item', label: '持有物品', icon: '🎁' },
  { type: 'affection', label: '角色好感', icon: '❤️' },
  { type: 'day', label: '天数', icon: '📅' },
  { type: 'time', label: '时段', icon: '🕐' },
  { type: 'flag', label: '标记', icon: '🏷️' },
];

const DAYS = ['Day1', 'Day2', 'Day3', 'Day4', 'Day5', 'Day6'];
const TIMES = ['上午', '下午', '晚上'];

const NodeChip: React.FC<{
  node: ConditionNode;
  eventList: { id: string; name: string }[];
  charList: { id: string; name: string }[];
  rewardList: { id: string; name: string }[];
  onChange: (n: ConditionNode) => void;
  onDelete: () => void;
}> = ({ node, eventList, charList, rewardList, onChange, onDelete }) => {
  const [editing, setEditing] = useState(false);

  const displayText = (): string => {
    switch (node.type) {
      case 'event': return `完成 ${eventList.find(e => e.id === node.eventId)?.name || node.eventId || '?'}`;
      case 'item': return `拥有 ${rewardList.find(r => r.id === node.itemId)?.name || node.itemId || '?'}`;
      case 'affection': return `${charList.find(c => c.id === node.characterId)?.name || node.characterId || '?'} 好感 ${node.affectionOp || '>='} ${node.affectionValue ?? 1}`;
      case 'day': return `天数 ${node.dayOp || '>='} ${node.dayValue || 'Day1'}`;
      case 'time': return `时段 ${node.dayOp || '=='} ${node.timeValue || '上午'}`;
      case 'flag': return `[${node.flagName || 'flag'}] ${node.flagValue || 'true'}`;
      default: return '?';
    }
  };

  const label = NODE_TYPE_OPTIONS.find(t => t.type === node.type);

  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      padding: '3px 8px', borderRadius: 6, fontSize: 11,
      background: editing ? '#fff' : '#f5f5f5',
      border: editing ? '1px solid var(--clr-scene)' : '1px solid #e0e0e0',
      cursor: 'pointer',
    }}
    onClick={() => setEditing(!editing)}>
      {!editing ? (
        <>
          <span>{label?.icon || '📌'}</span>
          <span style={{ fontWeight: 500 }}>{displayText()}</span>
          <button onClick={e => { e.stopPropagation(); onDelete(); }}
            style={{ border: 0, background: 'none', color: '#999', cursor: 'pointer', fontSize: 10, padding: 0, marginLeft: 2 }}>
            ×
          </button>
        </>
      ) : (
        <div onClick={e => e.stopPropagation()} style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <select value={node.type} onChange={e => onChange({ ...node, type: e.target.value as ConditionNode['type'] })}
            style={{ fontSize: 10, padding: '2px 4px', border: '1px solid #ddd', borderRadius: 4 }}>
            {NODE_TYPE_OPTIONS.map(t => <option key={t.type} value={t.type}>{t.icon} {t.label}</option>)}
          </select>
          {node.type === 'event' && (
            <select value={node.eventId || ''} onChange={e => onChange({ ...node, eventId: e.target.value })}
              style={{ fontSize: 10, padding: '2px 4px', border: '1px solid #ddd', borderRadius: 4, maxWidth: 120 }}>
              <option value="">选择事件</option>
              {eventList.map(ev => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
            </select>
          )}
          {node.type === 'item' && (
            <select value={node.itemId || ''} onChange={e => onChange({ ...node, itemId: e.target.value })}
              style={{ fontSize: 10, padding: '2px 4px', border: '1px solid #ddd', borderRadius: 4, maxWidth: 120 }}>
              <option value="">选择物品</option>
              {rewardList.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          )}
          {node.type === 'affection' && (
            <>
              <select value={node.characterId || ''} onChange={e => onChange({ ...node, characterId: e.target.value })}
                style={{ fontSize: 10, padding: '2px 4px', border: '1px solid #ddd', borderRadius: 4, maxWidth: 100 }}>
                <option value="">角色</option>
                {charList.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select value={node.affectionOp || '>='} onChange={e => onChange({ ...node, affectionOp: e.target.value as any })}
                style={{ fontSize: 10, padding: '2px 4px', border: '1px solid #ddd', borderRadius: 4 }}>
                {['>=', '<=', '==', '>', '<'].map(op => <option key={op} value={op}>{op}</option>)}
              </select>
              <input type="number" value={node.affectionValue ?? 1} onChange={e => onChange({ ...node, affectionValue: Number(e.target.value) })}
                style={{ width: 36, fontSize: 10, padding: '2px 4px', border: '1px solid #ddd', borderRadius: 4 }} />
            </>
          )}
          {node.type === 'day' && (
            <>
              <select value={node.dayOp || '>='} onChange={e => onChange({ ...node, dayOp: e.target.value as any })}
                style={{ fontSize: 10, padding: '2px 4px', border: '1px solid #ddd', borderRadius: 4 }}>
                {['>=', '<=', '==', '>', '<'].map(op => <option key={op} value={op}>{op}</option>)}
              </select>
              <select value={node.dayValue || 'Day1'} onChange={e => onChange({ ...node, dayValue: e.target.value })}
                style={{ fontSize: 10, padding: '2px 4px', border: '1px solid #ddd', borderRadius: 4 }}>
                {DAYS.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </>
          )}
          {node.type === 'time' && (
            <>
              <select value={node.dayOp || '=='} onChange={e => onChange({ ...node, dayOp: e.target.value as any })}
                style={{ fontSize: 10, padding: '2px 4px', border: '1px solid #ddd', borderRadius: 4 }}>
                {['==', '!='].map(op => <option key={op} value={op}>{op}</option>)}
              </select>
              <select value={node.timeValue || '上午'} onChange={e => onChange({ ...node, timeValue: e.target.value })}
                style={{ fontSize: 10, padding: '2px 4px', border: '1px solid #ddd', borderRadius: 4 }}>
                {TIMES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </>
          )}
          {node.type === 'flag' && (
            <>
              <input value={node.flagName || ''} onChange={e => onChange({ ...node, flagName: e.target.value })}
                placeholder="标记名" style={{ width: 60, fontSize: 10, padding: '2px 4px', border: '1px solid #ddd', borderRadius: 4 }} />
              <input value={node.flagValue || ''} onChange={e => onChange({ ...node, flagValue: e.target.value })}
                placeholder="值" style={{ width: 40, fontSize: 10, padding: '2px 4px', border: '1px solid #ddd', borderRadius: 4 }} />
            </>
          )}
          <button onClick={() => { setEditing(false); onDelete(); }}
            style={{ border: 0, background: 'none', color: '#E53935', cursor: 'pointer', fontSize: 10, padding: '0 2px' }}>×</button>
          <button onClick={() => setEditing(false)}
            style={{ border: 0, background: 'none', color: '#999', cursor: 'pointer', fontSize: 10, padding: '0 2px' }}>✓</button>
        </div>
      )}
    </div>
  );
};

const GroupView: React.FC<{
  group: ConditionGroup;
  level: number;
  eventList: { id: string; name: string }[];
  charList: { id: string; name: string }[];
  rewardList: { id: string; name: string }[];
  onChange: (g: ConditionGroup) => void;
  onDelete: () => void;
}> = ({ group, level, eventList, charList, rewardList, onChange, onDelete }) => {
  const hasContent = group.nodes.length > 0 || group.groups.length > 0;

  return (
    <div style={{
      marginLeft: level * 16,
      border: '1px solid var(--border)',
      borderRadius: 8,
      padding: 6,
      background: '#fff',
      marginBottom: 4,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: hasContent ? 6 : 0 }}>
        <button
          onClick={() => onChange({ ...group, operator: group.operator === 'AND' ? 'OR' : 'AND' })}
          style={{
            padding: '1px 8px', borderRadius: 99, border: 0, fontSize: 9, fontWeight: 700, cursor: 'pointer',
            background: group.operator === 'AND' ? '#E0E7FF' : '#FEF3C7',
            color: group.operator === 'AND' ? '#4338CA' : '#92400E',
          }}>
          {group.operator}
        </button>
        <span style={{ fontSize: 9, color: '#999' }}>
          {group.nodes.length + group.groups.length} 项
        </span>
        <div style={{ flex: 1 }} />
        <button onClick={() => onChange({ ...group, groups: [...group.groups, emptyGroup()] })}
          style={{ border: 0, background: 'none', fontSize: 14, color: '#FF69B4', cursor: 'pointer', padding: '0 2px' }} title="添加条件组">+组</button>
        <button onClick={() => onChange({ ...group, nodes: [...group.nodes, emptyNode()] })}
          style={{ border: 0, background: 'none', fontSize: 14, color: '#FF69B4', cursor: 'pointer', padding: '0 2px' }} title="添加条件">+</button>
        <button onClick={onDelete}
          style={{ border: 0, background: 'none', fontSize: 12, color: '#E53935', cursor: 'pointer', padding: '0 2px' }}>×</button>
      </div>
      {hasContent && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'flex-start' }}>
          {group.nodes.map(n => (
            <NodeChip key={n.id} node={n} eventList={eventList} charList={charList} rewardList={rewardList}
              onChange={updated => onChange({ ...group, nodes: group.nodes.map(x => x.id === updated.id ? updated : x) })}
              onDelete={() => onChange({ ...group, nodes: group.nodes.filter(x => x.id !== n.id) })} />
          ))}
          {group.groups.map(g => (
            <GroupView key={g.id} group={g} level={level + 1}
              eventList={eventList} charList={charList} rewardList={rewardList}
              onChange={updated => onChange({ ...group, groups: group.groups.map(x => x.id === updated.id ? updated : x) })}
              onDelete={() => onChange({ ...group, groups: group.groups.filter(x => x.id !== g.id) })} />
          ))}
        </div>
      )}
    </div>
  );
};

export const ConditionEditor: React.FC<Props> = ({
  value, onChange, eventList, charList = [], rewardList = [], compact = false,
}) => {
  if (!value) {
    return (
      <div style={{ padding: 8 }}>
        <button className="btn btn-ghost btn-xs" onClick={() => onChange(emptyGroup())}>
          + 添加条件
        </button>
      </div>
    );
  }

  return (
    <div style={{ padding: compact ? 4 : 0 }}>
      <GroupView
        group={value}
        level={0}
        eventList={eventList}
        charList={charList}
        rewardList={rewardList}
        onChange={onChange}
        onDelete={() => onChange(null)}
      />
    </div>
  );
};
