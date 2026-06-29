// scene-director/modals/BranchModal.tsx (577–623)
import React from 'react';
import type { SceneBlock } from '../../../data/types';
import { useDragResize } from '../../../components/useDragResize';
import { idGen } from '../../utils';

export const BranchModal: React.FC<{
  block: SceneBlock;
  sceneBlocks: SceneBlock[];
  onClose: () => void;
  onUpdate: (b: SceneBlock) => void;
}> = ({ block: b, sceneBlocks, onClose, onUpdate }) => {
  const branches = b.branches || [];
  const { pos, size, onDragStart: dragStart, onResizeStart: resizeStart } = useDragResize(
    { x: 200, y: 80 }, { w: 480, h: 400 }, 340, 280
  );
  const updateBranches = (brs: typeof branches) => onUpdate({ ...b, branches: brs });
  const totalW = branches.reduce((s, x) => s + x.weight, 0);
  return (
    <div style={{ position:'fixed',zIndex:1001,left:pos.x,top:pos.y,width:size.w,height:size.h,minWidth:340,minHeight:280,borderRadius:14,background:'#fff',boxShadow:'0 20px 60px rgba(0,0,0,.3)',display:'flex',flexDirection:'column',overflow:'hidden' }}>
      <div onMouseDown={dragStart} style={{ padding:'10px 14px',background:'#FFF8F0',borderBottom:'1px solid #FED7AA',display:'flex',justifyContent:'space-between',alignItems:'center',cursor:'move',userSelect:'none' }}>
        <span style={{ fontSize:12,fontWeight:700,color:'#E8913A' }}>🎲 随机分支</span>
        <button onClick={onClose} style={{ border:0,background:'none',fontSize:16,cursor:'pointer',color:'#999' }}>×</button>
      </div>
      <div style={{ flex:1,overflowY:'auto',padding:12 }}>
        {branches.length === 0 ? (
          <p style={{fontSize:10,color:'#ccc',textAlign:'center',padding:20}}>为空则顺序执行</p>
        ) : (
          branches.map((br, i) => {
            const pct = totalW > 0 ? Math.round(br.weight/totalW*100) : 0;
            return (
              <div key={br.id} style={{marginBottom:8,padding:'8px 10px',borderRadius:8,background:'#FFF8F0',border:'1px solid #FED7AA',display:'flex',alignItems:'center',gap:8}}>
                <span style={{fontSize:9,color:'#E8913A',fontWeight:600,width:20}}>#{i+1}</span>
                <select value={br.next_scene_id} onChange={e => {const ns=[...branches];ns[i]={...br,next_scene_id:e.target.value};updateBranches(ns);}} style={{flex:1,fontSize:10,padding:'4px',border:'1px solid #e0e0e0',borderRadius:4}}>
                  <option value="">选目标…</option>
                  {sceneBlocks.filter(x => x.id !== b.id).map(x => <option key={x.id} value={x.scene_id||x.id}>{x.scene_name||x.scene_id||x.id}</option>)}
                </select>
                <div style={{display:'flex',alignItems:'center',gap:4,flexShrink:0}}>
                  <span style={{fontSize:10,fontWeight:700,color:'#E8913A',minWidth:28,textAlign:'center'}}>{pct}%</span>
                  <input type="range" min={1} max={10} step={1} value={br.weight} onChange={e => {const ns=[...branches];ns[i]={...br,weight:parseInt(e.target.value)||1};updateBranches(ns);}} style={{width:50,accentColor:'#FFB347'}} />
                  <span style={{fontSize:9,color:'#999',width:16}}>{br.weight}</span>
                </div>
                <button onClick={() => updateBranches(branches.filter((_,j)=>j!==i))} style={{border:0,background:'none',cursor:'pointer',fontSize:12,color:'#E53935',flexShrink:0}}>×</button>
              </div>
            );
          })
        )}
        <button onClick={() => updateBranches([...branches,{id:idGen('br'),next_scene_id:'',weight:1}])} style={{width:'100%',padding:'6px',borderRadius:6,border:'1px dashed #FED7AA',background:'#fff',color:'#E8913A',fontSize:10,cursor:'pointer',fontWeight:600}}>+ 添加分支</button>
      </div>
      <div onMouseDown={resizeStart} style={{ position:'absolute',right:0,bottom:0,width:14,height:14,cursor:'nwse-resize',background:'linear-gradient(135deg,transparent 50%,#FED7AA 50%)',borderRadius:'0 0 14px 0' }} />
    </div>
  );
};
