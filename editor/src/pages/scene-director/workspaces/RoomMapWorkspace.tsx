// scene-director/workspaces/RoomMapWorkspace.tsx
import React from 'react';
import { useSceneDirector, type WorkspaceView } from '../context/SceneDirectorContext';
import { EmbeddedRoomMap } from '../components/EmbeddedRoomMap';

export const RoomMapWorkspace: React.FC<{
  workspaceView: Extract<WorkspaceView, { kind: 'roomMap' }>;
}> = ({ workspaceView }) => {
  const { selectedScene, selectedPositionId, selectedRoomId, updateScene, select, goto } = useSceneDirector();
  const setSelectedPositionId = (v: string | null) => select({ position: v });
  const setWorkspaceView = goto;
  const scene = selectedScene!;
  const selectedRoom = (selectedScene?.rooms || []).find((r: any) => r.id === selectedRoomId) || null;
  return (
    <>
      <div style={{ padding:'6px 10px',background:'#F0FDF4',borderBottom:'1px solid #BBF7D0',display:'flex',alignItems:'center',gap:8,fontSize:10 }}>
        <button onClick={() => setWorkspaceView({ kind:'mainFlow' })} style={{ border:'none',background:'none',cursor:'pointer',color:'#16A34A',fontSize:12 }}>←</button>
        <span style={{ color:'#999' }}>{scene.name} ›</span>
        <span style={{ color:'#999' }}>{(()=>{const r=(selectedScene?.rooms||[]).find((x:any)=>x.id===workspaceView.roomId);return r?.name||workspaceView.roomId;})()} ›</span>
        <span style={{ fontWeight:600,color:'#16A34A' }}>空间导航</span>
      </div>
      <div style={{ flex:1,display:'flex',minHeight:0,position:'relative',background:'linear-gradient(135deg,#f0fdf4 0%,#dcfce7 100%)' }}>
        <EmbeddedRoomMap
          roomId={workspaceView.roomId}
          positions={selectedScene?.positions||[]}
          connections={selectedScene?.connections||[]}
          sceneBlocks={selectedScene?.sceneBlocks||[]}
          variants={selectedScene?.variants||[]}
          selectedPositionId={selectedPositionId}
          variableDefinitions={selectedRoom?.variableDefinitions||[]}
          onSelectPosition={(id) => setSelectedPositionId(id)}
          onUpdatePositions={(ps) => updateScene({...selectedScene!, positions:ps})}
          onUpdateConnections={(cs) => updateScene({...selectedScene!, connections:cs})}
          onEnterStates={(posId) => { setSelectedPositionId(posId); setWorkspaceView({kind:'positionStates',roomId:workspaceView.roomId,positionId:posId}); }}
        />
      </div>
    </>
  );
};