// scene-director/workspaces/MainFlowWorkspace.tsx
// 从 SceneDirector.tsx 中栏路由的 mainFlow 兜底分支抽出。
import React from 'react';
import { useSceneDirector } from '../context/SceneDirectorContext';
import { idGen } from '../../utils';
import { emptySceneBlock } from '../model/factories';
import { toMainFlowNodes, resyncBlockOrder } from '../model/flowAdapters';
import { FlowEditor } from '../../../components/LinearFlowEditor';

export const MainFlowWorkspace: React.FC<{ onShowBranchGraph: () => void }> = ({ onShowBranchGraph }) => {
  const { selectedScene, selectedRoomId, activeSceneId, updateScene, select, goto } = useSceneDirector();
  const setSelectedRoomId    = (v: string | null) => select({ room: v });
  const setSelectedPositionId = (v: string | null) => select({ position: v });
  const setSelectedVariantId = (v: string | null) => select({ variant: v });
  const setActiveSceneId     = (v: string | null) => select({ block: v });
  const setEditingElemId     = (v: string | null) => select({ elem: v });
  const setWorkspaceView     = goto;
  return (
    <>
      <div style={{ padding: '8px 10px', background: '#fff', borderBottom: '2px solid #FF69B4' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <span style={{ fontSize: 10, fontWeight: 600, color: '#BE185D' }}>🎬 事件主流程</span>
        <div style={{display:'flex',gap:4}}>
          <button onClick={() => { const bid = idGen('scn'); const fid = idGen('mf'); const nb = emptySceneBlock(0); nb.id = bid; const ns = [...(selectedScene?.mainFlowNodes||[]), {id:fid,kind:'block',blockId:bid}] as any; updateScene(resyncBlockOrder({...selectedScene!, mainFlowNodes: ns, sceneBlocks: [...(selectedScene?.sceneBlocks||[]), nb]})); setActiveSceneId(bid); }} style={{ border:'1px solid #FF69B4',background:'#FFF0F5',color:'#BE185D',fontSize:10,fontWeight:600,cursor:'pointer',borderRadius:4,padding:'1px 6px' }}>＋ 剧情</button>
          <button onClick={() => { const rid = idGen('room'); const fid = idGen('mf'); const ns = [...(selectedScene?.mainFlowNodes||[]) as any[], {id:fid,kind:'room',roomId:rid}]; updateScene({...selectedScene!,rooms:[...(selectedScene?.rooms||[]),{id:rid,name:'新 Room'}],mainFlowNodes:ns.map((n:any,i:number)=>({...n,nextNodeId:ns[i+1]?.id}))} as any); }} style={{ border:'1px solid #86EFAC',background:'#F0FDF4',color:'#166534',fontSize:10,fontWeight:600,cursor:'pointer',borderRadius:4,padding:'1px 6px' }}>＋ Room</button>
          <button onClick={() => onShowBranchGraph()} style={{ border:0,background:'none',cursor:'pointer',fontSize:10,color:'#FFB347',fontWeight:600 }}>🎲</button>
        </div>
        </div>
        {(()=>{ const mainNodes = toMainFlowNodes(selectedScene, selectedRoomId, activeSceneId); const activeFlowId = mainNodes.find((n:any)=>n.isActive)?.id || null;
          const findRawNode = (flowId: string) => (selectedScene?.mainFlowNodes||[]).find((n:any)=>n.id===flowId);
          return <FlowEditor
          nodes={mainNodes}
          activeId={activeFlowId}
          onSelectNode={(flowId) => {
            const raw: any = findRawNode(flowId);
            if (raw?.kind==='room') { setSelectedRoomId(raw.roomId); setActiveSceneId(null); }
            else if (raw?.kind==='block') { setActiveSceneId(raw.blockId); setSelectedRoomId(null); }
            else { setActiveSceneId(flowId); }
            setEditingElemId(null);
          }}
          insertKinds={['block','room']}
          renderInsertLabel={(k) => k==='block'?'+剧情':'+Room'}
          onInsertOnEdge={(_edgeId, kind) => {
            if (kind==='room') {
              const rid = idGen('room');
              const fid = idGen('mf');
              const ns = [...(selectedScene?.mainFlowNodes||[]) as any[], {id:fid,kind:'room',roomId:rid}];
              updateScene({...selectedScene!,rooms:[...(selectedScene?.rooms||[]),{id:rid,name:'新 Room'}],mainFlowNodes:ns.map((n:any,i:number)=>({...n,nextNodeId:ns[i+1]?.id}))} as any);
            } else {
              const bid = idGen('scn'); const fid = idGen('mf');
              const nb = emptySceneBlock(0); nb.id = bid;
              const ns = [...(selectedScene?.mainFlowNodes||[]), {id:fid,kind:'block',blockId:bid}] as any;
              updateScene(resyncBlockOrder({...selectedScene!, mainFlowNodes: ns, sceneBlocks: [...(selectedScene?.sceneBlocks||[]), nb]}));
              setActiveSceneId(bid);
            }
          }}
          onDeleteNode={(flowId) => {
            const target = (selectedScene?.mainFlowNodes||[]).find((n:any)=>n.id===flowId);
            const ns = (selectedScene?.mainFlowNodes||[]).filter((n:any)=>n.id!==flowId);
            // 同步删 sceneBlocks + mainFlowNodes
            const sbs = target?.kind==='block' ? (selectedScene?.sceneBlocks||[]).filter((b:any)=>b.id!==target.blockId) : (selectedScene?.sceneBlocks||[]);
            updateScene(resyncBlockOrder({...selectedScene!, mainFlowNodes: ns, sceneBlocks: sbs}));
          }}
          renderCard={(node) => {
            const isRoom=node.kind==='room';
            const raw: any = findRawNode(node.id);
            const roomId = raw?.roomId || node.id;
            return <div onDoubleClick={()=>{if(isRoom){setSelectedRoomId(roomId);setSelectedPositionId(null);setSelectedVariantId(null);setActiveSceneId(null);setEditingElemId(null);setWorkspaceView({kind:'roomMap',roomId})}}}
              style={{width:isRoom?150:120,flexShrink:0,padding:'8px 6px',borderRadius:8,cursor:'pointer',
                border:node.isActive?(isRoom?'2px solid #86EFAC':'2px solid #FF69B4'):(isRoom?'1px solid #BBF7D0':'1px solid #FED7AA'),
                background:node.isActive?(isRoom?'#F0FDF4':'#FFF0F5'):'#fff'}}>
              <div style={{textAlign:'center',fontSize:18}}>{node.icon}</div>
              <div style={{fontSize:10,fontWeight:700,color:isRoom?'#166534':'#BE185D',textAlign:'center'}}>{node.label}</div>
              {node.subLabel&&<div style={{fontSize:7,color:'#999',textAlign:'center',marginTop:1}}>{node.subLabel}</div>}
            </div>;
          }}
        />; })()}
      </div>
    </>
  );
};