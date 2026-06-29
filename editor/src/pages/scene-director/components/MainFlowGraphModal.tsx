// scene-director/modals/MainFlowGraphModal.tsx (210–301) — 旧弹窗,保留兼容
import React, { useState, useRef } from 'react';
import { idGen } from '../../utils';

export const MainFlowGraphModal: React.FC<{
  mainFlowNodes: any[];
  sceneBlocks: any[];
  rooms: any[];
  onUpdateNodes: (ns: any[]) => void;
  onSelectBlock: (id: string) => void;
  onSelectRoom: (id: string) => void;
  onClose: () => void;
}> = ({ mainFlowNodes, sceneBlocks, rooms, onUpdateNodes, onSelectBlock, onSelectRoom, onClose }) => {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [linkingFrom, setLinkingFrom] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  const getNodePos = (n: any) => ({ x: n.editorPosition?.x ?? 30, y: n.editorPosition?.y ?? (50 + mainFlowNodes.indexOf(n)*15) });
  const getTargetNode = (id: string) => mainFlowNodes.find((n: any) => n.id === id);
  const nodeLabel = (n: any) => {
    if (n.kind === 'block') { const b = sceneBlocks.find((x: any) => x.id === n.blockId); return b ? (b.scene_name || b.scene_id || n.blockId) : '?'; }
    return rooms.find((r: any) => r.id === n.roomId)?.name || n.roomId || '?';
  };

  const errors: string[] = [];
  const nodeIds = new Set(mainFlowNodes.map((n: any) => n.id));
  for (const n of mainFlowNodes) {
    if (n.nextNodeId && !nodeIds.has(n.nextNodeId)) errors.push(`${n.id}: nextNodeId 指向不存在节点`);
    if (n.id === n.nextNodeId) errors.push(`${n.id}: 自连接`);
    if (n.kind === 'block') {
      const b = sceneBlocks.find((x: any) => x.id === n.blockId);
      if (!b) errors.push(`${n.id}: blockId 不存在`);
      else if (b.positionVariantId) errors.push(`${n.id}: 引用了 Room 内部 Block`);
    }
    if (n.kind === 'room' && !rooms.find((r: any) => r.id === n.roomId)) errors.push(`${n.id}: roomId 不存在`);
  }
  if (mainFlowNodes.length === 0) errors.push('没有入口节点');
  else { const r = new Set<string>(); const q = [mainFlowNodes[0].id]; while (q.length) { const id = q.shift()!; if (r.has(id)) continue; r.add(id); const nd = mainFlowNodes.find((x: any) => x.id === id); if (nd?.nextNodeId) q.push(nd.nextNodeId); } for (const n of mainFlowNodes) { if (!r.has(n.id)) errors.push(`${n.id}: 从入口无法到达`); } }

  return (
    <div className="branch-graph-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="branch-graph-card" style={{ width: '90vw', height: '85vh', maxWidth: 1000 }}>
        <div className="branch-graph-header">
          <div><span style={{ fontSize: 18, fontWeight: 800, color: '#BE185D' }}>🎬 主流程编排</span>
            <span style={{ fontSize: 10, color: '#999', marginLeft: 12 }}>{mainFlowNodes.length} 节点</span></div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button onClick={() => { const id = idGen('mf'); onUpdateNodes([...mainFlowNodes, { id, kind: 'block', blockId: '', editorPosition: { x: 20 + (mainFlowNodes.length * 5) % 60, y: 30 + (mainFlowNodes.length * 8) % 60 } }]); }} style={{ border: '1px solid #FF69B4', borderRadius: 8, background: '#fff', cursor: 'pointer', fontSize: 10, color: '#FF69B4', padding: '4px 10px' }}>+Block 节点</button>
            <button onClick={() => { const id = idGen('mf'); onUpdateNodes([...mainFlowNodes, { id, kind: 'room', roomId: '', editorPosition: { x: 20 + (mainFlowNodes.length * 5) % 60, y: 30 + (mainFlowNodes.length * 8) % 60 } }]); }} style={{ border: '1px solid #86EFAC', borderRadius: 8, background: '#fff', cursor: 'pointer', fontSize: 10, color: '#16A34A', padding: '4px 10px' }}>+Room 节点</button>
            <button onClick={onClose} style={{ border: '1px solid #e0e0e0', borderRadius: 8, background: '#fff', cursor: 'pointer', fontSize: 16, padding: '4px 10px', color: '#999' }}>✕</button>
          </div>
        </div>
        <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
          <div ref={canvasRef}
            onMouseMove={e => { if (!draggingId || !canvasRef.current) return; const rect = canvasRef.current.getBoundingClientRect(); onUpdateNodes(mainFlowNodes.map((n: any) => n.id === draggingId ? { ...n, editorPosition: { x: Math.round(((e.clientX - rect.left) / rect.width) * 100), y: Math.round(((e.clientY - rect.top) / rect.height) * 100) } } : n)); }}
            onMouseUp={() => { setDraggingId(null); setLinkingFrom(null); }}
            onMouseLeave={() => { setDraggingId(null); setLinkingFrom(null); }}
            style={{ flex: 1, position: 'relative', background: '#FFFBFC', overflow: 'hidden' }}>
            <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
              {mainFlowNodes.map((n: any) => { const tgt = getTargetNode(n.nextNodeId); if (!tgt) return null; const fp = getNodePos(n); const tp = getNodePos(tgt); return <line key={n.id} x1={`${fp.x + 70}%`} y1={`${fp.y + 28}%`} x2={`${tp.x + 70}%`} y2={`${tp.y}%`} stroke="#FF69B4" strokeWidth={2} opacity={0.8} />; })}
            </svg>
            {mainFlowNodes.map((n: any) => {
              const { x, y } = getNodePos(n); const isRoom = n.kind === 'room'; const hasOut = !!n.nextNodeId;
              return <div key={n.id} onMouseDown={e => { e.stopPropagation(); setDraggingId(n.id); }}
                onDoubleClick={() => { onClose(); if (isRoom) onSelectRoom(n.roomId); else onSelectBlock(n.blockId); }}
                style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: isRoom ? 160 : 140, height: isRoom ? 74 : 56, background: '#fff', border: isRoom ? '2px solid #86EFAC' : '2px solid #FF69B4', borderRadius: 10, cursor: 'grab', userSelect: 'none', fontSize: 10, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: draggingId === n.id ? 10 : 1, textAlign: 'center', boxShadow: '0 1px 4px rgba(0,0,0,.1)' }}>
                <div style={{ fontWeight: 700, color: isRoom ? '#16A34A' : '#BE185D' }}>{isRoom ? '🏠' : '🎬'} {nodeLabel(n)}</div>
                {isRoom && rooms.find((r:any)=>r.id===n.roomId) && (
                  <div style={{ fontSize: 7, color: '#999', lineHeight: 1.3 }}>
                    {(sceneBlocks||[]).filter((b:any)=>b.positionVariantId).length} 状态 · {rooms.find((r:any)=>r.id===n.roomId)?.entryPositionId ? '✓入口' : '⚠无入口'}
                  </div>
                )}
                {n.kind === 'block' && <select value={n.blockId} onClick={e => e.stopPropagation()} onChange={e => onUpdateNodes(mainFlowNodes.map((x: any) => x.id === n.id ? { ...x, blockId: e.target.value } : x))} style={{ fontSize: 7, border: 'none', background: 'transparent', color: '#999', width: '90%', textAlign: 'center' }}>
                  <option value="">选 Block</option>
                  {sceneBlocks.filter((b: any) => !b.positionVariantId).map((b: any) => <option key={b.id} value={b.id}>{b.scene_name || b.scene_id || b.id}</option>)}
                </select>}
                {n.kind === 'room' && <select value={n.roomId} onClick={e => e.stopPropagation()} onChange={e => onUpdateNodes(mainFlowNodes.map((x: any) => x.id === n.id ? { ...x, roomId: e.target.value } : x))} style={{ fontSize: 7, border: 'none', background: 'transparent', color: '#999', width: '90%', textAlign: 'center' }}>
                  <option value="">选 Room</option>
                  {rooms.map((r: any) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>}
                <div title={hasOut ? '已连线（点击断开）' : '点此连线'} onClick={e => { e.stopPropagation(); if (hasOut) { onUpdateNodes(mainFlowNodes.map((x: any) => x.id === n.id ? { ...x, nextNodeId: undefined } : x)); } else setLinkingFrom(n.id); }}
                  onMouseUp={e => { if (linkingFrom !== n.id || !canvasRef.current) return; const rect = canvasRef.current.getBoundingClientRect(); const mx = (e.clientX - rect.left) / rect.width * 100; const my = (e.clientY - rect.top) / rect.height * 100; const target = mainFlowNodes.find((q: any) => q.id !== n.id && Math.abs(mx - (getNodePos(q).x + 70)) < 14 && Math.abs(my - (getNodePos(q).y + 28)) < 14); if (target) onUpdateNodes(mainFlowNodes.map((x: any) => x.id === n.id ? { ...x, nextNodeId: target.id } : x)); setLinkingFrom(null); }}
                  style={{ position: 'absolute', bottom: -8, left: '50%', transform: 'translateX(-50%)', width: 12, height: 12, borderRadius: '50%', background: linkingFrom === n.id ? '#7C3AED' : hasOut ? '#FF69B4' : '#e0e0e0', zIndex: 20, cursor: 'pointer' }} />
                <button onClick={e => { e.stopPropagation(); onUpdateNodes(mainFlowNodes.filter((x: any) => x.id !== n.id).map((x: any) => x.nextNodeId === n.id ? { ...x, nextNodeId: undefined } : x)); }}
                  style={{ position: 'absolute', top: -6, right: -6, width: 16, height: 16, borderRadius: '50%', border: 'none', background: '#E53935', color: '#fff', fontSize: 10, cursor: 'pointer' }}>×</button>
              </div>;
            })}
          </div>
          {errors.length > 0 && <div style={{ width: 200, padding: 10, borderLeft: '1px solid #e0e0e0', overflowY: 'auto', fontSize: 9, background: '#FFF5F5' }}>
            <div style={{ fontWeight: 700, color: '#C53030', marginBottom: 4 }}>⚠ {errors.length} 个问题</div>
            {errors.map((e: string, i: number) => <div key={i} style={{ color: '#E53E3E', marginBottom: 2 }}>• {e}</div>)}
          </div>}
        </div>
      </div>
    </div>
  );
};
