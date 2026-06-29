// scene-director/components/SceneBlockChip.tsx
// 从 SceneDirector.tsx (73–88) 原样切出。import 路径按你的实际层级调整,或换成项目里的别名。
import React from 'react';
import type { SceneBlock } from '../../../data/types';

export const SceneBlockChip: React.FC<{ block: SceneBlock; idx: number; active: boolean; onSelect: (id: string) => void; onMove: (id: string, dir: number) => void; onDelete: (id: string) => void }> = ({ block: b, idx, active, onSelect, onMove, onDelete }) => (
  <div key={b.id} style={{
    padding: '3px 8px', borderRadius: 6, fontSize: 9,
    border: active ? '1.5px solid #FF69B4' : '1px solid #e8e8e8',
    background: active ? '#FFF0F5' : '#fafafa',
    display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap',
  }}>
    <span style={{ cursor: 'pointer' }} onClick={() => onSelect(b.id)}>
      {b.scene_name || b.scene_id || `场景${idx+1}`}
    </span>
    <span style={{ fontSize: 7, color: '#bbb' }}>({b.elements?.length||0})</span>
    <button onClick={e => { e.stopPropagation(); onMove(b.id, -1); }} style={{ border:0,background:'none',cursor:'pointer',fontSize:7,color:'#aaa',padding:0 }}>◀</button>
    <button onClick={e => { e.stopPropagation(); onMove(b.id, 1); }} style={{ border:0,background:'none',cursor:'pointer',fontSize:7,color:'#aaa',padding:0 }}>▶</button>
    <button onClick={e => { e.stopPropagation(); onDelete(b.id); }} style={{ border:0,background:'none',cursor:'pointer',fontSize:9,color:'#E53935',padding:0 }}>×</button>
  </div>
);
