// scene-director/modals/StateMachineModal.tsx (625–736)
import React from 'react';
import type { SceneElement } from '../../../data/types';
import { useDragResize } from '../../../components/useDragResize';

export const StateMachineModal: React.FC<{
  element: SceneElement;
  onClose: () => void;
  onUpdate: (el: SceneElement) => void;
}> = ({ element: el, onClose, onUpdate }) => {
  const states = el.states || [];
  const updateState = (idx: number, st: typeof states[0]) => {
    const ss = [...states];
    ss[idx] = st;
    onUpdate({ ...el, states: ss });
  };
  const addState = () => {
    onUpdate({ ...el, states: [...states, { name: '', label: '', goal: '', prompt: '', transitions: [], key_lines: [] }] });
  };
  const delState = (idx: number) => {
    onUpdate({ ...el, states: states.filter((_, i) => i !== idx) });
  };

  const { pos, size, dragging, onDragStart: dragStart, onResizeStart: resizeStart } = useDragResize(
    { x: 120, y: 80 }, { w: 620, h: 500 }, 380, 300
  );

  return (
    <div style={{
      position: 'fixed', zIndex: 999, left: pos.x, top: pos.y,
      width: size.w, height: size.h, minWidth: 380, minHeight: 300,
      borderRadius: 14, background: '#fff',
      boxShadow: '0 20px 60px rgba(0,0,0,.3)',
      display: 'flex', flexDirection: 'column', overflow: 'hidden',
    }}>
      {/* 头部（可拖拽） */}
      <div
        onMouseDown={dragStart}
        style={{
          padding: '12px 18px', borderBottom: '1px solid #eee',
          background: 'linear-gradient(135deg,#FF69B4,#FF1493)', color: '#fff',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          cursor: dragging ? 'grabbing' : 'grab', userSelect: 'none',
        }}>
        <span style={{ fontWeight: 700, fontSize: 14 }}>🔄 对话状态机 — {el.element_name || el.type}</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={addState} style={{ padding: '5px 12px', borderRadius: 6, border: 0, background: 'rgba(255,255,255,.3)', color: '#fff', fontSize: 12, cursor: 'pointer', fontWeight: 600 }}>+ 添加状态</button>
          <button onClick={onClose} style={{ padding: '5px 10px', borderRadius: 6, border: 0, background: 'rgba(255,255,255,.2)', color: '#fff', fontSize: 12, cursor: 'pointer' }}>✕</button>
        </div>
      </div>

      {/* 状态列表 */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
        {states.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 40, color: '#999', fontSize: 13 }}>
            还没有状态。点「+ 添加状态」创建第一个状态。
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {states.map((st, si) => (
              <div key={si} style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, paddingTop: 10, flexShrink: 0 }}>
                  <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'linear-gradient(135deg,#FF69B4,#FF1493)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700 }}>{si + 1}</div>
                  <div style={{ width: 2, flex: 1, minHeight: 20, background: si < states.length - 1 ? '#FF69B4' : 'transparent', opacity: 0.3 }} />
                  {si < states.length - 1 && <span style={{ fontSize: 8, color: '#FF69B4' }}>↓</span>}
                </div>
                <div style={{ flex: 1, padding: 12, border: '1px solid #eee', borderRadius: 10, background: '#fafafa' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <span style={{ fontWeight: 600, fontSize: 11, color: '#666' }}>状态 {si + 1}</span>
                    <button onClick={() => delState(si)} style={{ border: 0, background: 'none', color: '#E53935', cursor: 'pointer', fontSize: 11 }}>× 删除</button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '4px 10px' }}>
                    <label style={{ fontSize: 10, color: '#999' }}>标识</label>
                    <input value={st.name} onChange={e => updateState(si, { ...st, name: e.target.value })}
                      placeholder="greeting" style={{ padding: '4px 8px', fontSize: 11, border: '1px solid #e0e0e0', borderRadius: 4 }} />
                    <label style={{ fontSize: 10, color: '#999' }}>显示名</label>
                    <input value={st.label} onChange={e => updateState(si, { ...st, label: e.target.value })}
                      placeholder="打招呼" style={{ padding: '4px 8px', fontSize: 11, border: '1px solid #e0e0e0', borderRadius: 4 }} />
                    <label style={{ fontSize: 10, color: '#999' }}>阶段目标</label>
                    <input value={st.goal || ''} onChange={e => updateState(si, { ...st, goal: e.target.value })}
                      placeholder="让客人感受到热情欢迎" style={{ padding: '4px 8px', fontSize: 11, border: '1px solid #e0e0e0', borderRadius: 4 }} />
                    <label style={{ fontSize: 10, color: '#999', alignSelf: 'start' }}>行为指令</label>
                    <textarea value={st.prompt} onChange={e => updateState(si, { ...st, prompt: e.target.value })}
                      placeholder="告诉AI怎么演：用夏威夷俚语热情打招呼，提到今天的特调..."
                      style={{ padding: '6px 8px', fontSize: 11, border: '1px solid #e0e0e0', borderRadius: 4, minHeight: 50, resize: 'vertical', fontFamily: 'inherit' }} />
                    <label style={{ fontSize: 10, color: '#999', alignSelf: 'start' }}>🔑 关键句（一行一句）</label>
                    <textarea value={(st.key_lines || []).join('\n')} onChange={e => updateState(si, { ...st, key_lines: e.target.value.split('\n').map(s => s.trim()).filter(Boolean) })}
                      placeholder="此阶段必须自然说出的句子，说出后自动推进到下一状态。每行一句。&#10;This bar has seen 4,000 sunsets."
                      style={{ padding: '6px 8px', fontSize: 11, border: '1px solid #e0e0e0', borderRadius: 4, minHeight: 44, resize: 'vertical', fontFamily: 'inherit' }} />
                    <label style={{ fontSize: 10, color: '#C08A2D', alignSelf: 'start' }}>🎬 导演指令（只喂给规划层，NPC 看不到）</label>
                    <textarea value={st.director_note || ''} onChange={e => updateState(si, { ...st, director_note: e.target.value })}
                      placeholder="私下指导导演：今晚Koa有点紧张，别让他太主动...&#10;这个阶段放慢节奏，让暧昧感拉满..."
                      style={{ padding: '6px 8px', fontSize: 11, border: '1px solid #C08A2D', borderRadius: 4, minHeight: 36, resize: 'vertical', fontFamily: 'inherit', background: '#FFFDF5' }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 底部提示 */}
      <div style={{ padding: '8px 18px', borderTop: '1px solid #eee', background: '#fafafa' }}>
        <p style={{ fontSize: 10, color: '#999', margin: 0 }}>
          AI 会引导对话，在自然时机说出关键句。说出后自动推进到下一状态。如超轮未说出，系统会强制推进。
        </p>
      </div>

      {/* 缩放把手 */}
      <div
        onMouseDown={resizeStart}
        style={{ position: 'absolute', right: 0, bottom: 0, width: 18, height: 18, cursor: 'nwse-resize',
          background: 'linear-gradient(135deg, transparent 50%, #ddd 50%)', borderRadius: '0 0 14px 0',
        }} />
    </div>
  );
};
