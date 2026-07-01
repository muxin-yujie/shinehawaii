import React, { useState } from 'react';

// ═══════════ FlowNodeView Model ═══════════

/** 一条边的判别联合类型 */
export type FlowEdgeView =
  | { id: string; type: 'next'; targetId: string; }
  | { id: string; type: 'choice'; targetId: string; label: string; optionId: string; }
  | { id: string; type: 'random'; targetId: string; weight: number; percentage?: number; branchId: string; };

/** 一个流程节点的 ViewModel */
export type FlowNodeView = {
  id: string;
  kind: 'block' | 'room';
  label: string;
  subLabel?: string;
  icon?: string;
  isEntry?: boolean;
  isActive?: boolean;
  edges: FlowEdgeView[];
  issues?: string[];       // 诊断：冲突边、坏引用等
};

// ═══════════ Layout Engine ═══════════

type LayoutNode = { nodeId: string; col: number; row: number };
type LayoutEdge = { edgeId: string; sourceId: string; targetId: string; fromCol: number; fromRow: number; toCol: number; toRow: number; type: string; label?: string };

export function computeLayout(nodes: FlowNodeView[]): { positions: LayoutNode[]; edges: LayoutEdge[]; cols: number; rows: number } {
  const positions: LayoutNode[] = [];
  const edges: LayoutEdge[] = [];
  if (nodes.length === 0) return { positions, edges, cols: 0, rows: 0 };

  const nodeMap = new Map<string, FlowNodeView>();
  for (const n of nodes) nodeMap.set(n.id, n);

  // BFS 分配列/行，处理汇合
  const visited = new Set<string>();
  const colMap = new Map<string, number>();
  const rowMap = new Map<string, number>();
  const pendingCol = new Map<string, number>(); // 汇合节点 = 最大前驱 col + 1
  let maxRow = 0;
  let maxCol = 0;

  const queue: Array<{ nodeId: string; col: number; row: number }> = [{ nodeId: nodes[0].id, col: 0, row: 0 }];

  while (queue.length > 0) {
    const { nodeId, col, row } = queue.shift()!;
    // 汇合：取 max(col, 已记录的 pending)
    const effectiveCol = Math.max(col, pendingCol.get(nodeId) ?? -1);
    if (visited.has(nodeId)) continue;
    visited.add(nodeId);
    colMap.set(nodeId, effectiveCol);
    rowMap.set(nodeId, row);
    maxCol = Math.max(maxCol, effectiveCol);
    maxRow = Math.max(maxRow, row);

    const node = nodeMap.get(nodeId);
    if (!node || node.edges.length === 0) continue;

    if (node.edges.length === 1 && node.edges[0].type === 'next') {
      const tgt = node.edges[0].targetId;
      pendingCol.set(tgt, Math.max(pendingCol.get(tgt)??0, effectiveCol+1));
      queue.push({ nodeId: tgt, col: effectiveCol + 1, row });
    } else {
      let r = row;
      for (const e of node.edges) {
        pendingCol.set(e.targetId, Math.max(pendingCol.get(e.targetId)??0, effectiveCol+1));
        queue.push({ nodeId: e.targetId, col: effectiveCol + 1, row: r });
        r++;
      }
    }
  }

  // 构建边（以最终 col/row 为准）
  for (const node of nodes) {
    const fromPos = colMap.get(node.id);
    if (fromPos === undefined) continue;
    for (const e of node.edges) {
      const toPos = colMap.get(e.targetId);
      if (toPos === undefined) continue;
      edges.push({ edgeId: e.id, sourceId: node.id, targetId: e.targetId, fromCol: fromPos, fromRow: rowMap.get(node.id)??0, toCol: toPos, toRow: rowMap.get(e.targetId)??0, type: e.type, label: 'label' in e ? (e as any).label : undefined });
    }
  }

  for (const [id, c] of colMap) positions.push({ nodeId: id, col: c, row: rowMap.get(id) ?? 0 });

  return { positions, edges, cols: maxCol + 1, rows: maxRow + 1 };
}

// ═══════════ FlowEditor ═══════════

type FlowEditorProps = {
  nodes: FlowNodeView[];
  activeId: string | null;
  onSelectNode: (nodeId: string) => void;
  insertKinds?: string[];
  renderInsertLabel?: (kind: string) => string;
  onInsertOnEdge: (edgeId: string, kind: string, sourceId: string, targetId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  renderCard?: (node: FlowNodeView) => React.ReactNode;
  renderEmpty?: () => React.ReactNode;
};

/** 基于 FlowNodeView 的流程编辑器，Phase 2 分支布局的基座 */
export function FlowEditor({ nodes, activeId, onSelectNode, onInsertOnEdge, onDeleteNode, renderCard, renderEmpty, insertKinds, renderInsertLabel }: FlowEditorProps) {
  if (nodes.length === 0 && renderEmpty) return <>{renderEmpty()}</>;
  const [openInsertEdgeId, setOpenInsertEdgeId] = useState<string | null>(null);

  const defaultCard = (node: FlowNodeView) => (
    <div style={{ width: node.kind==='room'?150:120, flexShrink:0, padding:'8px 6px', borderRadius:8, cursor:'pointer',
      border: node.isActive?'2px solid var(--clr-scene)':node.kind==='room'?'1px solid var(--clr-room-border)':'1px solid #e8e8e8',
      background: node.isActive?'#FFF0F5':node.kind==='room'?'#F0FDF4':'#fff' }}>
      {node.icon && <div style={{textAlign:'center',fontSize:18}}>{node.icon}</div>}
      <div style={{fontSize:10,fontWeight:700,color:node.kind==='room'?'#166534':'#333',textAlign:'center'}}>{node.label}</div>
      {node.subLabel && <div style={{fontSize:7,color:'#999',textAlign:'center',marginTop:1}}>{node.subLabel}</div>}
    </div>
  );

  const COL_W = 180; const ROW_H = 100; const CARD_W = 140;
  const layout = computeLayout(nodes);
  const nodeMap = new Map(nodes.map(n => [n.id, n]));

  return (
    <div style={{ overflowX: 'auto', overflowY: 'auto', maxHeight: '60vh' }}>
      <div style={{ position: 'relative', width: layout.cols * COL_W + 60, height: Math.max(1, layout.rows) * ROW_H + 40, minWidth: '100%' }}>
        {/* SVG 连线 */}
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 1 }}>
          {layout.edges.map(e => {
            const fx = e.fromCol * COL_W + CARD_W/2 + 30;
            const fy = e.fromRow * ROW_H + ROW_H/2 + 20;
            const tx = e.toCol * COL_W + CARD_W/2 + 30;
            const ty = e.toRow * ROW_H + ROW_H/2 + 20;
            const color = e.type === 'choice' ? '#1FA99A' : e.type === 'random' ? '#FFB347' : '#FF69B4';
            const dash = e.type === 'random' ? '5,3' : undefined;
            const midX = (fx + tx) / 2;
            const midY = (fy + ty) / 2;
            return <g key={e.edgeId}>
              <line x1={fx} y1={fy} x2={tx} y2={ty} stroke={color} strokeWidth={2} strokeDasharray={dash} opacity={0.7} />
              {e.label && <text x={midX} y={midY - 6} textAnchor="middle" fontSize={9} fill={color} fontWeight={600}>{e.label}</text>}
            </g>;
          })}
        </svg>
        {/* Edge 插入按钮层 */}
        {insertKinds && insertKinds.length > 0 && layout.edges.map(e => {
          const fx = e.fromCol * COL_W + CARD_W/2 + 30;
          const fy = e.fromRow * ROW_H + ROW_H/2 + 20;
          const tx = e.toCol * COL_W + CARD_W/2 + 30;
          const ty = e.toRow * ROW_H + ROW_H/2 + 20;
          const midX = (fx + tx) / 2;
          const midY = (fy + ty) / 2;
          const isOpen = openInsertEdgeId === e.edgeId;
          const primaryKind = insertKinds[0];
          return (
            <div key={`ins-${e.edgeId}`} style={{
              position: 'absolute', left: midX, top: midY,
              transform: 'translate(-50%, -50%)', zIndex: 4,
            }}>
              <button
                onClick={(ev) => {
                  ev.stopPropagation();
                  if (insertKinds.length === 1) {
                    onInsertOnEdge(e.edgeId, primaryKind, e.sourceId, e.targetId);
                    return;
                  }
                  setOpenInsertEdgeId(isOpen ? null : e.edgeId);
                }}
                title={renderInsertLabel ? renderInsertLabel(primaryKind) : `+${primaryKind}`}
                style={{
                  width: 20, height: 20, borderRadius: '50%',
                  border: primaryKind === 'room' ? '1.5px solid #86EFAC' : '1.5px solid #FF69B4',
                  background: primaryKind === 'room' ? '#F0FDF4' : '#FFF0F5',
                  color: primaryKind === 'room' ? '#166534' : '#BE185D',
                  fontSize: 10, fontWeight: 700, cursor: 'pointer',
                  lineHeight: '18px', padding: 0,
                  opacity: 0.85,
                }}
              >+</button>
              {isOpen && insertKinds.length > 1 && (
                <div style={{
                  position: 'absolute',
                  left: 24,
                  top: -2,
                  display: 'flex',
                  gap: 4,
                  padding: '4px 6px',
                  borderRadius: 999,
                  background: '#fff',
                  border: '1px solid #F3D4E8',
                  boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
                  whiteSpace: 'nowrap',
                }}>
                  {insertKinds.map(kind => (
                    <button key={kind}
                      onClick={(ev) => { ev.stopPropagation(); onInsertOnEdge(e.edgeId, kind, e.sourceId, e.targetId); setOpenInsertEdgeId(null); }}
                      title={renderInsertLabel ? renderInsertLabel(kind) : `+${kind}`}
                      style={{
                        width: 20, height: 20, borderRadius: '50%',
                        border: kind === 'room' ? '1.5px solid #86EFAC' : '1.5px solid #FF69B4',
                        background: kind === 'room' ? '#F0FDF4' : '#FFF0F5',
                        color: kind === 'room' ? '#166534' : '#BE185D',
                        fontSize: 10, fontWeight: 700, cursor: 'pointer',
                        lineHeight: '18px', padding: 0,
                      }}
                    >+</button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {/* 卡片层 */}
        {layout.positions.map(p => {
          const node = nodeMap.get(p.nodeId);
          if (!node) return null;
          const x = p.col * COL_W + 30;
          const y = p.row * ROW_H + 20;
          const hasBranch = node.edges.length > 1;
          return (
            <div key={node.id} style={{ position: 'absolute', left: x, top: y, zIndex: 2 }}>
              <div style={{ position: 'relative' }}>
                <div onClick={() => onSelectNode(node.id)}>
                  {renderCard ? renderCard(node) : defaultCard(node)}
                </div>
                {onDeleteNode && (
                  <button onClick={(e) => { e.stopPropagation(); onDeleteNode(node.id); }}
                    title="删除" style={{ position:'absolute', top:-8, right:-8, width:18, height:18,
                      borderRadius:'50%', border:'1px solid var(--clr-danger-border)', background:'var(--clr-danger-bg)', color:'var(--clr-danger)',
                      fontSize:10, fontWeight:700, cursor:'pointer', lineHeight:'16px', padding:0,
                      display:'flex', alignItems:'center', justifyContent:'center' }}>×</button>
                )}
              </div>
              {/* 分支标签 */}
              {hasBranch && (
                <div style={{ position: 'absolute', left: CARD_W/2, top: ROW_H/2 + 10, transform: 'translateX(-50%)', fontSize: 8, zIndex: 3, pointerEvents: 'none' }}>
                  {node.edges.map((e, i) => (
                    <div key={e.id} style={{ color: e.type === 'choice' ? '#1FA99A' : '#FFB347', whiteSpace: 'nowrap', fontWeight: 600 }}>
                      {e.type === 'choice' ? (e as any).label : e.type === 'random' ? `${(e as any).weight}x (${(e as any).percentage ?? '?'}%)` : ''}
                    </div>
                  ))}
                </div>
              )}
              {/* issues */}
              {node.issues && node.issues.length > 0 && (
                <div style={{ position: 'absolute', top: -14, left: 4, fontSize: 7, color: 'var(--clr-danger)', background: 'var(--clr-danger-bg)', padding: '0 4px', borderRadius: 3, whiteSpace: 'nowrap' }}>
                  {node.issues[0]}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
