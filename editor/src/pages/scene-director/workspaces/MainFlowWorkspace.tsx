import React, { useState } from 'react';
import { useSceneDirector } from '../context/SceneDirectorContext';
import { idGen } from '../../utils';
import { emptySceneBlock } from '../model/factories';
import { toMainFlowNodes, resyncBlockOrder } from '../model/flowAdapters';
import { FlowEditor } from '../../../components/LinearFlowEditor';
import { auditLegacyFlowSurface, rebuildSceneMainFlow } from '../../../data/sceneMigration';
import type { LegacyFlowAuditReport, RebuildReport } from '../../../data/sceneMigration';

function relinkMainFlowNodes(nodes: any[]) {
  return nodes.map((node: any, index: number) => ({
    ...node,
    nextNodeId: nodes[index + 1]?.id,
  }));
}

export const MainFlowWorkspace: React.FC<{ onShowBranchGraph: () => void }> = ({ onShowBranchGraph }) => {
  const { selectedScene, selectedRoomId, activeSceneId, updateScene, select, goto } = useSceneDirector();
  const setSelectedRoomId = (v: string | null) => select({ room: v });
  const setSelectedPositionId = (v: string | null) => select({ position: v });
  const setSelectedVariantId = (v: string | null) => select({ variant: v });
  const setActiveSceneId = (v: string | null) => select({ block: v });
  const setEditingElemId = (v: string | null) => select({ elem: v });
  const setWorkspaceView = goto;
  const [lastRebuildReport, setLastRebuildReport] = useState<RebuildReport | null>(null);
  const [legacyAudit, setLegacyAudit] = useState<LegacyFlowAuditReport | null>(null);

  const mainNodes = toMainFlowNodes(selectedScene, selectedRoomId, activeSceneId);
  const activeFlowId = mainNodes.find((n: any) => n.isActive)?.id || null;
  const issueCount = mainNodes.reduce((sum, node) => sum + (node.issues?.length || 0), 0);
  const blockCount = (selectedScene?.sceneBlocks || []).filter((b: any) => !b.positionVariantId).length;
  const rawNodes = selectedScene?.mainFlowNodes || [];

  const rebuildMainFlow = () => {
    if (!selectedScene) return;
    const { scene, report } = rebuildSceneMainFlow(selectedScene);
    setLastRebuildReport(report);
    setLegacyAudit(auditLegacyFlowSurface(scene));
    updateScene(resyncBlockOrder(scene));
  };

  const findRawNode = (flowId: string) => rawNodes.find((n: any) => n.id === flowId);

  const totalRebuildIssues = (lastRebuildReport?.warnings?.length || 0) + (lastRebuildReport?.errors?.length || 0);
  const totalAuditIssues =
    (legacyAudit?.detachedNonRoomBlocks.length || 0) +
    (legacyAudit?.elementNextSceneRefs.length || 0) +
    (legacyAudit?.choiceElementNextSceneRefs.length || 0);

  return (
    <div style={{ padding: '8px 10px', background: '#fff', borderBottom: '2px solid #FF69B4' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
        <span style={{ fontSize: 10, fontWeight: 600, color: '#BE185D' }}>事件主流程</span>
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          <button
            onClick={rebuildMainFlow}
            title="根据当前非 Room block、choice、branch 和兼容 next_scene_id 重建主流程"
            style={{ border: '1px solid #F9A8D4', background: '#FFF0F5', color: '#BE185D', fontSize: 10, fontWeight: 600, cursor: 'pointer', borderRadius: 4, padding: '1px 6px' }}
          >
            重建主流程
          </button>
          <button
            onClick={() => {
              const bid = idGen('scn');
              const fid = idGen('mf');
              const nb = emptySceneBlock(0);
              nb.id = bid;
              const ns = [...rawNodes, { id: fid, kind: 'block', blockId: bid }] as any;
              updateScene(resyncBlockOrder({ ...selectedScene!, mainFlowNodes: ns, sceneBlocks: [...(selectedScene?.sceneBlocks || []), nb] }));
              setActiveSceneId(bid);
            }}
            style={{ border: '1px solid #FF69B4', background: '#FFF0F5', color: '#BE185D', fontSize: 10, fontWeight: 600, cursor: 'pointer', borderRadius: 4, padding: '1px 6px' }}
          >
            +剧情
          </button>
          <button
            onClick={() => {
              const rid = idGen('room');
              const fid = idGen('mf');
              const ns = [...rawNodes, { id: fid, kind: 'room', roomId: rid }] as any[];
              updateScene({
                ...selectedScene!,
                rooms: [...(selectedScene?.rooms || []), { id: rid, name: '新 Room' }],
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

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4, fontSize: 9, color: '#666', flexWrap: 'wrap' }}>
        <span>非 Room Block：{blockCount}</span>
        <span>主流程节点：{rawNodes.length}</span>
        <span style={{ color: issueCount > 0 ? '#DC2626' : '#16A34A' }}>
          {issueCount > 0 ? `待处理问题 ${issueCount}` : '主流程检查通过'}
        </span>
        <span style={{ color: '#999' }}>choice=分支看选项目标，branch=随机分支，其他默认线性</span>
      </div>

      {lastRebuildReport && totalRebuildIssues > 0 && (
        <div style={{ marginBottom: 8, padding: '4px 8px', background: '#FFF5F5', borderRadius: 4, fontSize: 9, maxHeight: 120, overflowY: 'auto' }}>
          <div style={{ fontWeight: 700, color: '#DC2626', marginBottom: 2 }}>最近重建报告</div>
          {lastRebuildReport.errors.map((e: string, i: number) => (
            <div key={`err-${i}`} style={{ color: '#DC2626' }}>❌ {e}</div>
          ))}
          {lastRebuildReport.warnings.map((w: string, i: number) => (
            <div key={`warn-${i}`} style={{ color: '#B45309' }}>⚠ {w}</div>
          ))}
        </div>
      )}

      {legacyAudit && totalAuditIssues > 0 && (
        <div style={{ marginBottom: 8, padding: '4px 8px', background: '#FFFBE6', borderRadius: 4, fontSize: 9, maxHeight: 150, overflowY: 'auto' }}>
          <div style={{ fontWeight: 700, color: '#92400E', marginBottom: 2 }}>Legacy Flow Audit</div>
          {legacyAudit.detachedNonRoomBlocks.map((item, i) => (
            <div key={`detached-${i}`} style={{ color: '#92400E' }}>
              Block not in main flow: {item.sceneName} ({item.blockId})
            </div>
          ))}
          {legacyAudit.elementNextSceneRefs.map((item, i) => (
            <div key={`element-jump-${i}`} style={{ color: '#92400E' }}>
              Element next_scene_id: {item.sceneName} / {item.elementType} / {item.targetSceneId}
            </div>
          ))}
          {legacyAudit.choiceElementNextSceneRefs.map((item, i) => (
            <div key={`choice-element-jump-${i}`} style={{ color: '#92400E' }}>
              Choice element next_scene_id: {item.sceneName} / {item.targetSceneId}
            </div>
          ))}
        </div>
      )}

      <div style={{ marginBottom: 8, padding: '2px 6px', background: '#FFFBE6', borderRadius: 4, fontSize: 8, color: '#92400E' }}>
        重建入口 · 非 Room 语义尚未完全收口 · 旧字段仍为兼容输入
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
        insertKinds={['block', 'room']}
        renderInsertLabel={(k) => (k === 'block' ? '+剧情' : '+Room')}
        onInsertOnEdge={(_edgeId, kind) => {
          if (kind === 'room') {
            const rid = idGen('room');
            const fid = idGen('mf');
            const ns = [...rawNodes, { id: fid, kind: 'room', roomId: rid }] as any[];
            updateScene({
              ...selectedScene!,
              rooms: [...(selectedScene?.rooms || []), { id: rid, name: '新 Room' }],
              mainFlowNodes: ns.map((n: any, i: number) => ({ ...n, nextNodeId: ns[i + 1]?.id })),
            } as any);
          } else {
            const bid = idGen('scn');
            const fid = idGen('mf');
            const nb = emptySceneBlock(0);
            nb.id = bid;
            const ns = [...rawNodes, { id: fid, kind: 'block', blockId: bid }] as any;
            updateScene(resyncBlockOrder({ ...selectedScene!, mainFlowNodes: ns, sceneBlocks: [...(selectedScene?.sceneBlocks || []), nb] }));
            setActiveSceneId(bid);
          }
        }}
        onDeleteNode={(flowId) => {
          const target = rawNodes.find((n: any) => n.id === flowId);
          const ns = relinkMainFlowNodes(rawNodes.filter((n: any) => n.id !== flowId));
          const sbs = target?.kind === 'block' ? (selectedScene?.sceneBlocks || []).filter((b: any) => b.id !== target.blockId) : (selectedScene?.sceneBlocks || []);
          updateScene(resyncBlockOrder({ ...selectedScene!, mainFlowNodes: ns, sceneBlocks: sbs }));
        }}
        renderCard={(node) => {
          const isRoom = node.kind === 'room';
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
                width: isRoom ? 150 : 120,
                flexShrink: 0,
                padding: '8px 6px',
                borderRadius: 8,
                cursor: 'pointer',
                border: node.isActive ? (isRoom ? '2px solid #86EFAC' : '2px solid #FF69B4') : (isRoom ? '1px solid #BBF7D0' : '1px solid #FED7AA'),
                background: node.isActive ? (isRoom ? '#F0FDF4' : '#FFF0F5') : '#fff',
              }}
            >
              <div style={{ textAlign: 'center', fontSize: 18 }}>{node.icon}</div>
              <div style={{ fontSize: 10, fontWeight: 700, color: isRoom ? '#166534' : '#BE185D', textAlign: 'center' }}>{node.label}</div>
              {node.subLabel && <div style={{ fontSize: 7, color: '#999', textAlign: 'center', marginTop: 1 }}>{node.subLabel}</div>}
            </div>
          );
        }}
      />
    </div>
  );
};
