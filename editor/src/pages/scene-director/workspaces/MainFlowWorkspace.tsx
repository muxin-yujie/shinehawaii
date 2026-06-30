import React from 'react';
import { useSceneDirector } from '../context/SceneDirectorContext';
import { idGen } from '../../utils';
import { emptySceneBlock } from '../model/factories';
import { toMainFlowNodes, resyncBlockOrder } from '../model/flowAdapters';
import { deleteRoomAndCascade } from '../model/blockActions';
import { FlowEditor } from '../../../components/LinearFlowEditor';

export const MainFlowWorkspace: React.FC<{ onShowBranchGraph: () => void }> = ({ onShowBranchGraph }) => {
  const { selectedScene, selectedRoomId, activeSceneId, updateScene, select, goto } = useSceneDirector();
  const setSelectedRoomId = (v: string | null) => select({ room: v });
  const setSelectedPositionId = (v: string | null) => select({ position: v });
  const setSelectedVariantId = (v: string | null) => select({ variant: v });
  const setActiveSceneId = (v: string | null) => select({ block: v });
  const setEditingElemId = (v: string | null) => select({ elem: v });
  const setWorkspaceView = goto;

  const mainNodes = toMainFlowNodes(selectedScene, selectedRoomId, activeSceneId);
  const activeFlowId = mainNodes.find((n: any) => n.isActive)?.id || null;
  const blockCount = (selectedScene?.sceneBlocks || []).filter((b: any) => !b.positionVariantId).length;
  const rawNodes = selectedScene?.mainFlowNodes || [];

  const findRawNode = (flowId: string) => rawNodes.find((n: any) => n.id === flowId);

  return (
    <div style={{ padding: '8px 10px', background: '#fff', borderBottom: '2px solid #FF69B4' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
        <span style={{ fontSize: 10, fontWeight: 600, color: '#BE185D' }}>事件主流程</span>
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          <button
            onClick={() => {
              if (!selectedScene) return;
              const bid = idGen('scn');
              const fid = idGen('mf');
              const nb = emptySceneBlock(0);
              nb.id = bid;
              const newNode = { id: fid, kind: 'block' as const, blockId: bid };
              const ns = [...rawNodes, newNode] as any[];
              updateScene(resyncBlockOrder({ ...selectedScene, mainFlowNodes: ns.map((n: any, i: number) => ({ ...n, nextNodeId: ns[i + 1]?.id })), sceneBlocks: [...(selectedScene.sceneBlocks || []), nb] }));
              setActiveSceneId(bid);
            }}
            style={{ border: '1px solid #FF69B4', background: '#FFF0F5', color: '#BE185D', fontSize: 10, fontWeight: 600, cursor: 'pointer', borderRadius: 4, padding: '1px 6px' }}
          >
            +剧情
          </button>
          <button
            onClick={() => {
              if (!selectedScene) return;
              const rid = idGen('room');
              const fid = idGen('mf');
              const posId = idGen('pos');
              const varId = idGen('var');
              const newNode = { id: fid, kind: 'room' as const, roomId: rid };
              const ns = [...rawNodes, newNode] as any[];
              updateScene({
                ...selectedScene,
                rooms: [...(selectedScene.rooms || []), { id: rid, name: '新 Room' }],
                positions: [...(selectedScene.positions || []), { id: posId, roomId: rid, name: '默认位置', mapX: 50, mapY: 50 }],
                variants: [...(selectedScene.variants || []), { id: varId, positionId: posId, name: '默认', isDefault: true }],
                mainFlowNodes: ns.map((n: any, i: number) => ({ ...n, nextNodeId: ns[i + 1]?.id })),
              } as any);
            }}
            style={{ border: '1px solid #86EFAC', background: '#F0FDF4', color: '#166534', fontSize: 10, fontWeight: 600, cursor: 'pointer', borderRadius: 4, padding: '1px 6px' }}
          >
            +Room
          </button>
          <button onClick={() => onShowBranchGraph()} style={{ border: 0, background: 'none', cursor: 'pointer', fontSize: 10, color: '#FFB347', fontWeight: 600 }}>
            分支图
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8, fontSize: 9, color: '#666', flexWrap: 'wrap' }}>
        <span>非 Room Block：{blockCount}</span>
        <span>主流程节点：{rawNodes.length}</span>
        <span style={{ color: '#999' }}>choice=分支看选项目标，branch=随机分支，其他默认线性</span>
      </div>

      <FlowEditor
        nodes={mainNodes}
        activeId={activeFlowId}
        onSelectNode={(flowId) => {
          const raw: any = findRawNode(flowId);
          if (raw?.kind === 'room') {
            setSelectedRoomId(raw.roomId);
            setActiveSceneId(null);
          } else if (raw?.kind === 'block') {
            setActiveSceneId(raw.blockId);
            setSelectedRoomId(null);
          } else {
            setActiveSceneId(flowId);
          }
          setEditingElemId(null);
        }}
        insertKinds={['block', 'room', 'choice_branch', 'random_branch']}
        renderInsertLabel={(k) => (k === 'block' ? '+剧情' : k === 'room' ? '+Room' : k === 'choice_branch' ? '+分叉' : '+随机')}
        onInsertOnEdge={(_edgeId, kind, sourceId, targetId) => {
          if (!selectedScene) return;
          const srcIdx = rawNodes.findIndex((n: any) => n.id === sourceId);
          const insertIdx = srcIdx >= 0 ? srcIdx + 1 : rawNodes.length;
          if (kind === 'room') {
            const rid = idGen('room');
            const fid = idGen('mf');
            const posId = idGen('pos');
            const varId = idGen('var');
            const newNode = { id: fid, kind: 'room' as const, roomId: rid };
            const ns = [...rawNodes.slice(0, insertIdx), newNode, ...rawNodes.slice(insertIdx)] as any[];
            updateScene({
              ...selectedScene,
              rooms: [...(selectedScene.rooms || []), { id: rid, name: '新 Room' }],
              positions: [...(selectedScene.positions || []), { id: posId, roomId: rid, name: '默认位置', mapX: 50, mapY: 50 }],
              variants: [...(selectedScene.variants || []), { id: varId, positionId: posId, name: '默认', isDefault: true }],
              mainFlowNodes: ns.map((n: any, i: number) => ({ ...n, nextNodeId: ns[i + 1]?.id })),
            } as any);
          } else if (kind === 'choice_branch') {
            const fid = idGen('mf');
            const newNode = { id: fid, kind: 'choice_branch' as const, sourceBlockId: '', sourceElementId: '', branches: [] };
            const ns = [...rawNodes.slice(0, insertIdx), newNode, ...rawNodes.slice(insertIdx)] as any[];
            updateScene({ ...selectedScene, mainFlowNodes: ns.map((n: any, i: number) => ({ ...n, nextNodeId: ns[i + 1]?.id })) } as any);
          } else if (kind === 'random_branch') {
            const fid = idGen('mf');
            const newNode = { id: fid, kind: 'random_branch' as const, branches: [] };
            const ns = [...rawNodes.slice(0, insertIdx), newNode, ...rawNodes.slice(insertIdx)] as any[];
            updateScene({ ...selectedScene, mainFlowNodes: ns.map((n: any, i: number) => ({ ...n, nextNodeId: ns[i + 1]?.id })) } as any);
          } else {
            const bid = idGen('scn');
            const fid = idGen('mf');
            const nb = emptySceneBlock(0);
            nb.id = bid;
            const newNode = { id: fid, kind: 'block' as const, blockId: bid };
            const ns = [...rawNodes.slice(0, insertIdx), newNode, ...rawNodes.slice(insertIdx)] as any[];
            updateScene(resyncBlockOrder({ ...selectedScene, mainFlowNodes: ns.map((n: any, i: number) => ({ ...n, nextNodeId: ns[i + 1]?.id })), sceneBlocks: [...(selectedScene.sceneBlocks || []), nb] }));
            setActiveSceneId(bid);
          }
        }}
        onDeleteNode={(flowId) => {
          if (!selectedScene) return;
          const target = rawNodes.find((n: any) => n.id === flowId);
          // Room 删除走级联
          if (target?.kind === 'room') {
            const room = (selectedScene.rooms || []).find((r: any) => r.id === target.roomId);
            if (!confirm(`删除 Room "${room?.name || target.roomId}"？\n\n将同时删除所有 Position、Variant 和 Block。\n此操作不可撤销。`)) return;
            updateScene(deleteRoomAndCascade(selectedScene, target.roomId));
            setSelectedRoomId(null); setSelectedPositionId(null); setSelectedVariantId(null); setActiveSceneId(null); setEditingElemId(null);
            return;
          }
          // choice_branch / random_branch：只去掉 mainFlowNodes 条目
          if (target?.kind === 'choice_branch' || target?.kind === 'random_branch') {
            const ns = rawNodes.filter((n: any) => n.id !== flowId);
            updateScene({ ...selectedScene, mainFlowNodes: ns.map((n: any, i: number) => ({ ...n, nextNodeId: ns[i + 1]?.id })) } as any);
            return;
          }
          // Block 删除
          if (!target) return;
          const ns = rawNodes.filter((n: any) => n.id !== flowId);
          const sbs = (selectedScene.sceneBlocks || []).filter((b: any) => b.id !== target.blockId);
          updateScene(resyncBlockOrder({ ...selectedScene, mainFlowNodes: ns.map((n: any, i: number) => ({ ...n, nextNodeId: ns[i + 1]?.id })), sceneBlocks: sbs }));
        }}
        renderCard={(node) => {
          const isRoom = node.kind === 'room';
          const isChoice = node.kind === 'choice_branch';
          const isRandom = node.kind === 'random_branch';
          const raw: any = findRawNode(node.id);
          const roomId = raw?.roomId || node.id;
          return (
            <div
              onDoubleClick={() => {
                if (isRoom) {
                  setSelectedRoomId(roomId);
                  setSelectedPositionId(null);
                  setSelectedVariantId(null);
                  setActiveSceneId(null);
                  setEditingElemId(null);
                  setWorkspaceView({ kind: 'roomMap', roomId });
                }
              }}
              style={{
                width: isRoom ? 150 : isChoice ? 130 : isRandom ? 130 : 120,
                flexShrink: 0,
                padding: '8px 6px',
                borderRadius: 8,
                cursor: 'pointer',
                border: node.isActive
                  ? (isRoom ? '2px solid #86EFAC' : isChoice ? '2px solid #1FA99A' : isRandom ? '2px solid #FFB347' : '2px solid #FF69B4')
                  : (isRoom ? '1px solid #BBF7D0' : isChoice ? '1px solid #99F6E4' : isRandom ? '1px solid #FED7AA' : '1px solid #FED7AA'),
                background: node.isActive
                  ? (isRoom ? '#F0FDF4' : isChoice ? '#F0FDFA' : isRandom ? '#FFF8F0' : '#FFF0F5')
                  : '#fff',
              }}
            >
              <div style={{ textAlign: 'center', fontSize: 18 }}>{node.icon}</div>
              <div style={{ fontSize: 10, fontWeight: 700, color: isRoom ? '#166534' : isChoice ? '#0F766E' : isRandom ? '#C2410C' : '#BE185D', textAlign: 'center' }}>{node.label}</div>
              {node.subLabel && <div style={{ fontSize: 7, color: '#999', textAlign: 'center', marginTop: 1 }}>{node.subLabel}</div>}
            </div>
          );
        }}
      />
    </div>
  );
};
