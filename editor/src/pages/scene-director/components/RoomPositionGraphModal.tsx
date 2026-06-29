// scene-director/modals/RoomPositionGraphModal.tsx (401–574)
import React, { useState, useRef } from 'react';
import { idGen } from '../../utils';
import { RoomConditionEditor } from './RoomConditionEditor';

export const RoomPositionGraphModal: React.FC<{
  roomId: string;
  positions: import('../../../data/types').RoomPosition[];
  connections: import('../../../data/types').RoomConnection[];
  sceneBlocks: import('../../../data/types').SceneBlock[];
  selectedPositionId: string | null;
  onSelectPosition: (id: string) => void;
  onUpdatePositions: (ps: import('../../../data/types').RoomPosition[]) => void;
  onUpdateConnections: (cs: import('../../../data/types').RoomConnection[]) => void;
  onClose: () => void;
  variableDefinitions?: any[];
}> = ({ roomId, positions, connections, sceneBlocks, selectedPositionId, variableDefinitions, onSelectPosition, onUpdatePositions, onUpdateConnections, onClose }) => {
  const roomPositions = positions.filter(p => p.roomId === roomId);
  const roomConnections = connections.filter(c => c.roomId === roomId);
  const [draggingNode, setDraggingNode] = useState<string | null>(null);
  const [connectingFrom, setConnectingFrom] = useState<{posId:string;dir:string} | null>(null);
  const [selectedConnId, setSelectedConnId] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  const updatePos = (id:string, patch:any) => {
    onUpdatePositions(positions.map(p => p.id===id?{...p,...patch}:p));
  };

  const getNodePos = (p:typeof roomPositions[0]) => {
    const ep = (p as any).editorPosition;
    return { x: ep?.x ?? p.mapX ?? 50, y: ep?.y ?? p.mapY ?? 50 };
  };

  const dirPorts = [
    { dir:'left', cx:0, cy:30, label:'⬅' },
    { dir:'right', cx:100, cy:30, label:'➡' },
    { dir:'up', cx:50, cy:0, label:'⬆' },
    { dir:'down', cx:50, cy:60, label:'⬇' },
  ];

  return (
    <div className="branch-graph-backdrop" onClick={e => { if(e.target===e.currentTarget) onClose(); }}>
      <div className="branch-graph-card" style={{ width:'90vw',height:'85vh',maxWidth:1000 }}>
        <div className="branch-graph-header">
          <div>
            <span style={{ fontSize:18,fontWeight:800,color:'#16A34A' }}>🗺️ Room Position 连接画布</span>
            <span style={{ fontSize:10,color:'#999',marginLeft:12 }}>{roomPositions.length} 位置 · {roomConnections.length} 连接</span>
          </div>
          <div style={{ display:'flex',gap:8,alignItems:'center' }}>
            <span style={{ fontSize:9,color:'#999' }}>拖拽移动 · 从端口连线</span>
            <button onClick={onClose} style={{ border:'1px solid #e0e0e0',borderRadius:8,background:'#fff',cursor:'pointer',fontSize:16,padding:'4px 10px',color:'#999' }}>✕</button>
          </div>
        </div>
        <div style={{ display:'flex',flex:1,minHeight:0 }}>
          {/* 画布 */}
          <div ref={canvasRef}
            onMouseMove={e => {
              if(!draggingNode||!canvasRef.current) return;
              const rect = canvasRef.current.getBoundingClientRect();
              const x = Math.round(((e.clientX-rect.left)/rect.width)*100);
              const y = Math.round(((e.clientY-rect.top)/rect.height)*100);
              updatePos(draggingNode, { editorPosition: { x, y } });
            }}
            onMouseUp={() => { setDraggingNode(null); setConnectingFrom(null); }}
            onMouseLeave={() => { setDraggingNode(null); setConnectingFrom(null); }}
            style={{ flex:1,position:'relative',background:'linear-gradient(135deg,#f0fdf4 0%,#dcfce7 100%)',overflow:'hidden' }}>
            {/* Connection lines */}
            <svg style={{ position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none' }}>
              {roomConnections.map(c => {
                const from = roomPositions.find(p=>p.id===c.fromPositionId);
                const to = roomPositions.find(p=>p.id===c.toPositionId);
                if(!from||!to) return null;
                const fp = getNodePos(from); const tp = getNodePos(to);
                const color = selectedConnId===c.id?'#7C3AED':'#86EFAC';
                return <line key={c.id} x1={`${fp.x}%`} y1={`${fp.y+5}%`} x2={`${tp.x}%`} y2={`${tp.y+5}%`}
                  stroke={color} strokeWidth={selectedConnId===c.id?3:2} opacity={0.8}
                  onClick={()=>setSelectedConnId(c.id)} style={{cursor:'pointer',pointerEvents:'auto'}} />;
              })}
            </svg>
            {/* Position nodes */}
            {roomPositions.map(p => {
              const {x,y} = getNodePos(p);
              const isSelected = selectedPositionId===p.id;
              const variantCount = (sceneBlocks||[]).filter(b=>{
                const v = (p as any).variants||[];
                return false; // simplified
              }).length;
              return (
                <div key={p.id}
                  onMouseDown={e => { e.stopPropagation(); setDraggingNode(p.id); }}
                  onClick={() => onSelectPosition(p.id)}
                  style={{
                    position:'absolute',left:`${x}%`,top:`${y}%`,transform:'translate(-50%,-50%)',
                    width:100,height:60,background:isSelected?'#ECFDF5':'#fff',
                    border:isSelected?'2px solid #86EFAC':'1px solid #d0d0d0',
                    borderRadius:10,cursor:'grab',userSelect:'none',fontSize:10,fontWeight:600,
                    color:'#166534',display:'flex',alignItems:'center',justifyContent:'center',
                    flexDirection:'column',zIndex:draggingNode===p.id?10:1,
                    boxShadow:isSelected?'0 0 0 3px rgba(134,239,172,.3)':'0 1px 3px rgba(0,0,0,.08)',
                  }}>
                  <div>{p.name}</div>
                  {variantCount>0 && <div style={{fontSize:7,color:'#999'}}>{variantCount} 状态</div>}
                  {/* 方向端口 */}
                  {dirPorts.map(({dir,cx,cy,label}) => {
                    const hasConn = roomConnections.some(c=>c.fromPositionId===p.id&&c.fromDirection===dir);
                    return (
                      <div key={dir} title={`${label} ${hasConn?'已有连接':''}`}
                        onMouseDown={e => { e.stopPropagation();
                          if(hasConn) { alert('该方向已有连接，请先删除或修改原连接。'); return; }
                          setConnectingFrom({posId:p.id,dir});
                        }}
                        onMouseUp={e => {
                          if(!connectingFrom||!canvasRef.current) return;
                          const rect = canvasRef.current.getBoundingClientRect();
                          const mx = (e.clientX-rect.left)/rect.width*100;
                          const my = (e.clientY-rect.top)/rect.height*100;
                          const target = roomPositions.find(q=>{
                            const qp = getNodePos(q);
                            return q.id!==p.id && Math.abs(mx-qp.x)<12 && Math.abs(my-(qp.y+5))<12;
                          });
                          if(target){
                            const newConn: any = { id: idGen('conn'), roomId, fromPositionId:p.id, toPositionId:target.id, direction:dir };
                            const ok = confirm('同时创建反向连接？');
                            if(ok){
                              const revDir: any = {left:'right',right:'left',up:'down',down:'up'}[dir];
                              if(roomConnections.some((c:any)=>c.fromPositionId===target.id&&c.fromDirection===revDir)) { alert('反向已有连接，仅创建单向。'); }
                              else { const revConn: any = { id: idGen('conn'), roomId, fromPositionId:target.id, toPositionId:p.id, direction:revDir }; onUpdateConnections([...connections, newConn, revConn]); setConnectingFrom(null); return; }
                            }
                            onUpdateConnections([...connections, newConn]);
                          }
                          setConnectingFrom(null);
                        }}
                        style={{
                          position:'absolute',left:cx-8,top:cy-8,width:16,height:16,
                          background:hasConn?'#86EFAC':'#e0e0e0',borderRadius:'50%',
                          fontSize:8,display:'flex',alignItems:'center',justifyContent:'center',
                          cursor:hasConn?'default':'crosshair',zIndex:20,
                        }}>
                        {label}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
          {/* 连接编辑面板 */}
          {selectedConnId && (()=>{
            const conn = roomConnections.find(c=>c.id===selectedConnId);
            if(!conn) return null;
            const fromPos = roomPositions.find(p=>p.id===conn.fromPositionId);
            const toPos = roomPositions.find(p=>p.id===conn.toPositionId);
            return (
              <div style={{ width:200,padding:10,borderLeft:'1px solid #e0e0e0',overflowY:'auto',fontSize:9 }}>
                <div style={{fontWeight:700,marginBottom:6}}>连接设置</div>
                <div>起点: {fromPos?.name||conn.fromPositionId}</div>
                <div>方向: {conn.fromDirection}</div>
                <div>终点: {toPos?.name||conn.toPositionId}</div>
                <div style={{marginTop:4}}>
                  <RoomConditionEditor
                    conditions={conn.conditions||[]}
                    variableDefinitions={variableDefinitions||[]}
                    label="可通行条件"
                    onChange={(conds) => {
                      const cs = connections.map((c:any)=>c.id===conn.id?{...c,conditions:conds}:c);
                      onUpdateConnections(cs);
                    }}
                  />
                </div>
                <button onClick={()=>{onUpdateConnections(connections.filter((c:any)=>c.id!==conn.id));setSelectedConnId(null);}}
                  style={{marginTop:6,width:'100%',padding:'4px',borderRadius:4,border:'1px solid #E53935',background:'#fff',color:'#E53935',fontSize:9,cursor:'pointer'}}>删除连接</button>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
};
