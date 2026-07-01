// scene-director/components/EmbeddedRoomMap.tsx
// 从 SceneDirector.tsx 原样切出。房间位置的可视化编辑画布(拖拽、连线、条件)。
import React, { useState, useRef } from 'react';
import { RoomConditionEditor } from './RoomConditionEditor';
import { idGen } from '../../utils';

export const EmbeddedRoomMap: React.FC<{
  roomId: string;
  positions: any[]; connections: any[]; sceneBlocks: any[]; variants: any[];
  selectedPositionId: string | null; variableDefinitions?: any[];
  onSelectPosition: (id: string) => void;
  onUpdatePositions: (ps: any[]) => void;
  onUpdateConnections: (cs: any[]) => void;
  onEnterStates?: (positionId: string) => void;
}> = ({ roomId, positions, connections, sceneBlocks, variants, selectedPositionId, variableDefinitions, onSelectPosition, onUpdatePositions, onUpdateConnections, onEnterStates }) => {
  const roomPositions = positions.filter((p: any) => p.roomId === roomId);
  const roomConnections = connections.filter((c: any) => c.roomId === roomId);
  const [draggingNode, setDraggingNode] = useState<string | null>(null);
  const [connectingFrom, setConnectingFrom] = useState<{posId:string;dir:string} | null>(null);
  const [selectedConnId, setSelectedConnId] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const updatePos = (id:string, patch:any) => { onUpdatePositions(positions.map((p:any) => p.id===id?{...p,...patch}:p)); };
  const getNodePos = (p:any) => { const ep = (p as any).editorPosition; return { x: ep?.x ?? p.mapX ?? 50, y: ep?.y ?? p.mapY ?? 50 }; };
  const dirPorts = [{ dir:'left',cx:0,cy:30,label:'⬅'},{ dir:'right',cx:100,cy:30,label:'➡'},{ dir:'up',cx:50,cy:0,label:'⬆'},{ dir:'down',cx:50,cy:60,label:'⬇'}];
  const portPos = (nodePos:{x:number,y:number}, dir:string) => {
    const port = dirPorts.find(d=>d.dir===dir); if(!port) return nodePos;
    return { x: nodePos.x + ((port.cx-50)/100)*10, y: nodePos.y + ((port.cy-30)/60)*10 };
  };

  return (
    <div style={{flex:1,display:'flex',flexDirection:'column',minHeight:0}}>
      {connectingFrom && (()=>{const fromPos=roomPositions.find((p:any)=>p.id===connectingFrom.posId);return(
        <div style={{padding:'4px 10px',background:'var(--clr-room-bg)',borderBottom:'2px solid var(--clr-room)',fontSize:10,color:'var(--clr-room-deep)',display:'flex',alignItems:'center',gap:6}}>
          <span style={{fontWeight:700}}>🔗 连线中：从</span>
          <span style={{fontWeight:700}}>{fromPos?.name||'?'}</span>
          <span style={{fontSize:14,color:'#22C55E'}}>{dirPorts.find(d=>d.dir===connectingFrom.dir)?.label}</span>
          <span>— 点击目标位置的端口完成连线</span>
          <button onClick={()=>setConnectingFrom(null)} style={{marginLeft:'auto',border:'none',background:'none',cursor:'pointer',fontSize:12,color:'#999'}}>✕ 取消</button>
        </div>
      );})()}
      <div ref={canvasRef}
        onMouseMove={e => { if(!draggingNode||!canvasRef.current)return;const rect=canvasRef.current.getBoundingClientRect();updatePos(draggingNode,{editorPosition:{x:Math.round(((e.clientX-rect.left)/rect.width)*100),y:Math.round(((e.clientY-rect.top)/rect.height)*100)}});}}
        onMouseUp={() => { setDraggingNode(null); }}
        onMouseLeave={() => { setDraggingNode(null); }}
        style={{ flex:1,position:'relative',overflow:'hidden' }}>
        <svg style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'}}>
          {roomConnections.map((c:any) => { const from=roomPositions.find((p:any)=>p.id===c.fromPositionId);const to=roomPositions.find((p:any)=>p.id===c.toPositionId);if(!from||!to)return null;const fp=portPos(getNodePos(from),c.fromDirection||c.fromDirection);const tp=portPos(getNodePos(to),c.toDirection||(c.fromDirection==='left'?'right':c.fromDirection==='right'?'left':c.fromDirection==='up'?'down':'up'));return <line key={c.id} x1={`${fp.x}%`} y1={`${fp.y}%`} x2={`${tp.x}%`} y2={`${tp.y}%`} stroke={selectedConnId===c.id?'#7C3AED':'#86EFAC'} strokeWidth={selectedConnId===c.id?3:2} opacity={0.8} onClick={()=>setSelectedConnId(c.id)} style={{cursor:'pointer',pointerEvents:'auto'}} />;})}
        </svg>
        {roomPositions.map((p:any)=>{
          const {x,y}=getNodePos(p);const isSelected=selectedPositionId===p.id;
          const varCount=(variants||[]).filter((v:any)=>v.positionId===p.id).length;
          const connectingLine = connectingFrom;
          return <div key={p.id} onMouseDown={e=>{e.stopPropagation();setDraggingNode(p.id);}}
            onClick={()=>onSelectPosition(p.id)}
            style={{position:'absolute',left:`${x}%`,top:`${y}%`,transform:'translate(-50%,-50%)',width:100,height:60,background:isSelected?'#ECFDF5':'#fff',border:isSelected?'2px solid var(--clr-room-border)':'1px solid #d0d0d0',borderRadius:10,cursor:'grab',userSelect:'none',fontSize:10,fontWeight:600,color:'var(--clr-room-deep)',display:'flex',alignItems:'center',justifyContent:'center',flexDirection:'column',zIndex:draggingNode===p.id?10:1,boxShadow:isSelected?'0 0 0 3px rgba(134,239,172,.3)':'0 1px 3px rgba(0,0,0,.08)'}}>
            <div>{p.name}</div>
            {varCount>0&&<div style={{fontSize:7,color:'#999'}}>{varCount} 个状态</div>}
            {onEnterStates && (
              <div onClick={(e)=>{e.stopPropagation();onEnterStates(p.id);}}
                style={{fontSize:7,color:'var(--clr-pos)',cursor:'pointer',marginTop:2,background:'var(--clr-pos-bg)',padding:'1px 6px',borderRadius:99}}>查看状态</div>
            )}
            {dirPorts.map(({dir,cx,cy,label})=>{
              const hasOut=roomConnections.some((c:any)=>c.fromPositionId===p.id&&(c.fromDirection||c.fromDirection)===dir);
              const hasIn=roomConnections.some((c:any)=>c.toPositionId===p.id&&c.toDirection===dir);
              const hasConn=hasOut||hasIn;
              const isLinking = connectingFrom?.posId===p.id&&connectingFrom?.dir===dir;
              return <div key={dir} title={hasConn?`${label} 已有连接（点击断开）`:`${label} 点此方向连线`}
                onMouseDown={e=>{e.stopPropagation();e.preventDefault();
                  if(hasConn){onUpdateConnections(connections.filter((c:any)=>!(c.fromPositionId===p.id&&c.fromDirection===dir)));return;}
                  if(connectingFrom){
                    if(connectingFrom.posId===p.id){setConnectingFrom(null);return;}
                    const newConn:any={id:idGen('conn'),roomId,fromPositionId:connectingFrom.posId,fromDirection:connectingFrom.dir,toPositionId:p.id,toDirection:dir};
                    onUpdateConnections([...connections,newConn]);setConnectingFrom(null);
                  } else { setConnectingFrom({posId:p.id,dir}); }
                }}
                style={{position:'absolute',left:cx-12,top:cy-12,width:24,height:24,background:isLinking?'#22C55E':hasOut?'#86EFAC':hasIn?'#60A5FA':'#e0e0e0',borderRadius:'50%',fontSize:10,display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer',zIndex:30,boxShadow:isLinking?'0 0 14px rgba(34,197,94,.8)':(hasConn?'0 0 4px rgba(134,239,172,.4)':undefined),border:isLinking?'3px solid #166534':'2px solid #fff'}}>{label}</div>;})}
          </div>;})}
      </div>
      {selectedConnId&&(()=>{const conn=roomConnections.find((c:any)=>c.id===selectedConnId);if(!conn)return null;
        return <div style={{width:180,padding:6,borderLeft:'1px solid #e0e0e0',overflowY:'auto',fontSize:9,background:'#fff'}}>
          <div style={{fontWeight:700,marginBottom:4}}>连接设置</div>
          <div>起点: {roomPositions.find((p:any)=>p.id===conn.fromPositionId)?.name} ({conn.fromDirection||conn.fromDirection})</div>
          <div>终点: {roomPositions.find((p:any)=>p.id===conn.toPositionId)?.name} ({conn.toDirection||'?'})</div>
          <RoomConditionEditor conditions={conn.conditions||[]} variableDefinitions={variableDefinitions||[]} label="可通行条件"
            onChange={(conds)=>{const cs=connections.map((c:any)=>c.id===conn.id?{...c,conditions:conds}:c);onUpdateConnections(cs);}} />
          <button onClick={()=>{onUpdateConnections(connections.filter((c:any)=>c.id!==conn.id));setSelectedConnId(null);}}
            style={{marginTop:6,width:'100%',padding:'4px',borderRadius:4,border:'1px solid #E53935',background:'#fff',color:'#E53935',fontSize:9,cursor:'pointer'}}>删除连接</button>
        </div>;})()}
    </div>
  );
};