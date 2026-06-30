import React, { useMemo, useState } from 'react';
import type { SceneBlock, SceneBlockBranch } from '../data/types';

// ═══════════ Layout constants ═══════════
const NODE_W = 150;
const NODE_H = 52;
const H_GAP = 70;
const V_GAP = 110;
const START_X = 60;
const START_Y = 50;

// ═══════════ Types ═══════════
interface GraphNode {
  block: SceneBlock;
  x: number;
  y: number;
  isBranchTarget: boolean;
}

interface Edge {
  from: { x: number; y: number };
  to: { x: number; y: number };
  label: string;
  branchIndex: number;
}

interface ElementJumpEdge {
  sourceId: string;
  elementIndex: number;
  isLastElement: boolean;
  edge: Edge;
  elementName: string;
  elementId: string;
  targetSceneId: string;
}

interface LayoutResult {
  nodes: GraphNode[];
  seqEdges: Edge[];
  branchEdges: { sourceId: string; edge: Edge; branch: SceneBlockBranch }[];
  elementJumpEdges: ElementJumpEdge[];
  overriddenSeqEdgeIndices: Set<number>;
  canvasW: number;
  canvasH: number;
}

// ═══════════ Exit resolution ═══════════
interface Exit {
  target: SceneBlock;
  type: 'seq' | 'branch' | 'jump';
  label: string;
  branch?: SceneBlockBranch;
  elementName?: string;
  isLastElement?: boolean;
  targetSceneId?: string;
}

function getExits(
  block: SceneBlock,
  sorted: SceneBlock[],
  idx: number,
  bySceneId: Map<string, SceneBlock>,
  byId: Map<string, SceneBlock>,
): Exit[] {
  const exits: Exit[] = [];
  const nextBlock = sorted[idx + 1];

  // Helper: lookup target by scene_id OR id
  const findTarget = (targetId: string) => bySceneId.get(targetId) || byId.get(targetId);

  // Helper: check if target equals sequential next
  const isSeqNext = (t: SceneBlock) =>
    nextBlock ? (t.id === nextBlock.id || t.scene_id === nextBlock.scene_id) : false;

  // 1. Random branches (weighted)
  if (block.branches?.length) {
    for (const br of block.branches) {
      const target = findTarget((br as any).next_scene_id);
      if (target && target.id !== block.id) {
        exits.push({ target, type: 'branch', label: '', branch: br, targetSceneId: (br as any).next_scene_id });
      }
    }
    // 只有当确实有有效的分支目标时才提前返回，否则继续检查 choice/jump
    if (exits.length > 0) return exits;
  }

  const elements = block.elements || [];
  let hasJump = false;

  // 2. Choice options → each option is an explicit exit (don't filter by isSeqNext)
  for (const el of elements) {
    if (el.type === 'choice' && (el.choiceOptions || []).length > 0) {
      for (const opt of el.choiceOptions) {
        const targetId = (opt as any).next_scene_id || (el as any).next_scene_id;
        if (!targetId) continue;
        const target = findTarget(targetId);
        if (target && target.id !== block.id) {
          exits.push({
            target, type: 'jump',
            label: opt.text || '选项',
            elementName: opt.text || el.element_name,
            targetSceneId: targetId,
          });
          hasJump = true;
        }
      }
    }
  }

  // 3. Non-choice element next_scene_id → exit
  for (const el of elements) {
    if (el.type === 'choice') continue;
    if (!(el as any).next_scene_id) continue;
    const target = findTarget((el as any).next_scene_id);
    if (target && target.id !== block.id && !isSeqNext(target)) {
      const isLast = el === elements[elements.length - 1];
      exits.push({
        target, type: 'jump',
        label: el.element_name || (isLast ? '最后要素' : '要素跳转'),
        elementName: el.element_name,
        isLastElement: isLast,
        targetSceneId: (el as any).next_scene_id,
      });
      hasJump = true;
    }
  }

  // 4. If we have jumps, sequential next is an alternative path
  //    (unless nextBlock is already a target of one of the jumps)
  if (hasJump && nextBlock) {
    const alreadyTargeted = exits.some(e => e.target.id === nextBlock.id || e.target.scene_id === nextBlock.scene_id);
    if (!alreadyTargeted) {
      exits.push({ target: nextBlock, type: 'seq', label: '' });
    }
    return exits;
  }

  // 5. No jumps → sequential next (only if block has content)
  if (!hasJump && nextBlock && (block.elements || []).length > 0) {
    const alreadyTargeted = exits.some(e => e.target.id === nextBlock.id || e.target.scene_id === nextBlock.scene_id);
    if (!alreadyTargeted) {
      exits.push({ target: nextBlock, type: 'seq', label: '' });
    }
  }

  return exits;
}

// ═══════════ Tree layout ═══════════
interface RowSlot {
  block: SceneBlock;
  col: number;
}

function computeLayout(blocks: SceneBlock[]): LayoutResult {
  const sorted = [...blocks].sort((a, b) => a.order - b.order);
  const nodes: GraphNode[] = [];
  const seqEdges: Edge[] = [];
  const branchEdges: LayoutResult['branchEdges'] = [];
  const elementJumpEdges: ElementJumpEdge[] = [];
  const overriddenSeqEdgeIndices = new Set<number>();

  if (sorted.length === 0) {
    return { nodes, seqEdges, branchEdges, elementJumpEdges, overriddenSeqEdgeIndices, canvasW: 400, canvasH: 300 };
  }

  // Build lookup
  const bySceneId = new Map<string, SceneBlock>();
  const byId = new Map<string, SceneBlock>();
  for (const b of sorted) {
    if (b.scene_id) bySceneId.set(b.scene_id, b);
    byId.set(b.id, b);
  }

  // Build rows (tree)
  interface TreeRow {
    slots: RowSlot[];
    parentRow: number;    // -1 for root
    parentCol: number;    // which col in parent row branched
    edgeType: 'seq' | 'branch' | 'jump';
    edgeLabel: string;
    branch?: SceneBlockBranch;
    elementName?: string;
    targetSceneId?: string;
    isLastElement?: boolean;
  }

  const rows: TreeRow[] = [];
  const blockRowMap = new Map<string, number>(); // block.id → row index (first occurrence)

  // Recursively build a row starting from a block
  function buildRow(
    startBlock: SceneBlock,
    parentRow: number,
    parentCol: number,
    edgeType: 'seq' | 'branch' | 'jump',
    edgeLabel: string,
    branch?: SceneBlockBranch,
    elementName?: string,
    targetSceneId?: string,
    isLastElement?: boolean,
  ): number {
    // If this block already has a row, don't create a duplicate row;
    // instead just reference it (convergence)
    const existingRow = blockRowMap.get(startBlock.id);
    if (existingRow !== undefined) {
      return existingRow;
    }

    const rowIdx = rows.length;
    const row: TreeRow = {
      slots: [],
      parentRow,
      parentCol,
      edgeType,
      edgeLabel,
      branch,
      elementName,
      targetSceneId,
      isLastElement,
    };
    rows.push(row);

    let current: SceneBlock | undefined = startBlock;
    let col = 0;

    while (current) {
      row.slots.push({ block: current, col });
      blockRowMap.set(current.id, rowIdx);

      const idx = sorted.findIndex(b => b.id === current!.id);
      const exits = getExits(current, sorted, idx, bySceneId, byId);

      if (exits.length === 0) {
        current = undefined;
        break;
      }

      // First exit continues on this row
      const primary = exits[0];
      // If the target is already placed (e.g. branch target from earlier col), stop to avoid duplicate
      if (primary.target && blockRowMap.has(primary.target.id)) {
        current = undefined;
        break;
      }
      current = primary.target;

      // Additional exits → new rows branching from this column
      for (let ei = 1; ei < exits.length; ei++) {
        const e = exits[ei];
        buildRow(
          e.target,
          rowIdx,
          col,
          e.type,
          e.label,
          e.branch,
          e.elementName,
          e.targetSceneId,
          e.isLastElement,
        );
      }

      col++;
    }

    return rowIdx;
  }

  // Start from the first block
  buildRow(sorted[0], -1, -1, 'seq', '');

  // ── Convert rows to positions ──
  // Each row has a base X offset: child rows inherit parent's split-point X
  const rowBaseX: number[] = new Array(rows.length).fill(START_X);
  const placedNodes = new Map<string, GraphNode>(); // block.id → node

  // Compute baseX for each row (child rows indent to parent's split point)
  for (let ri = 1; ri < rows.length; ri++) {
    const parentRow = rows[ri].parentRow;
    const parentCol = rows[ri].parentCol;
    if (parentRow >= 0 && parentRow < ri) {
      // Parent's baseX + parentCol * cell width + half a node
      rowBaseX[ri] = rowBaseX[parentRow] + parentCol * (NODE_W + H_GAP) + NODE_W / 2;
    }
  }

  // Place blocks
  for (let ri = 0; ri < rows.length; ri++) {
    const row = rows[ri];
    const y = START_Y + ri * V_GAP;
    const baseX = rowBaseX[ri];

    for (const slot of row.slots) {
      const existing = placedNodes.get(slot.block.id);
      if (existing) continue; // already placed (convergence)

      const x = baseX + slot.col * (NODE_W + H_GAP);
      const node: GraphNode = { block: slot.block, x, y, isBranchTarget: ri > 0 };
      nodes.push(node);
      placedNodes.set(slot.block.id, node);
    }
  }

  // ── Build edges ──
  for (let ri = 0; ri < rows.length; ri++) {
    const row = rows[ri];

    // Edges within the row
    for (let si = 0; si < row.slots.length - 1; si++) {
      const a = placedNodes.get(row.slots[si].block.id);
      const b = placedNodes.get(row.slots[si + 1].block.id);
      if (!a || !b) continue;

      // Determine edge type based on what exit was used
      const block = row.slots[si].block;
      const idx = sorted.findIndex(x => x.id === block.id);
      const exits = getExits(block, sorted, idx, bySceneId, byId);
      const exit = exits[0]; // first exit is what this row follows

      if (exit?.type === 'branch' && exit.branch) {
        branchEdges.push({
          sourceId: block.id,
          edge: {
            from: { x: a.x + NODE_W, y: a.y + NODE_H / 2 },
            to: { x: b.x, y: b.y + NODE_H / 2 },
            label: exit.label,
            branchIndex: 0,
          },
          branch: exit.branch,
        });
      } else if (exit?.type === 'jump') {
        elementJumpEdges.push({
          sourceId: block.id,
          elementIndex: -1,
          isLastElement: exit.isLastElement || false,
          elementName: exit.elementName || '',
          elementId: '',
          targetSceneId: exit.targetSceneId || '',
          edge: {
            from: { x: a.x + NODE_W, y: a.y + NODE_H / 2 },
            to: { x: b.x, y: b.y + NODE_H / 2 },
            label: exit.label,
            branchIndex: 0,
          },
        });
      } else {
        seqEdges.push({
          from: { x: a.x + NODE_W, y: a.y + NODE_H / 2 },
          to: { x: b.x, y: b.y + NODE_H / 2 },
          label: '',
          branchIndex: 0,
        });
      }
    }

    // Edge from parent row to this row's first block
    if (row.parentRow >= 0 && row.slots.length > 0) {
      const parentRowData = rows[row.parentRow];
      const parentSlot = parentRowData.slots[row.parentCol];
      const parentNode = placedNodes.get(parentSlot.block.id);
      const childNode = placedNodes.get(row.slots[0].block.id);
      if (parentNode && childNode) {
        const edge: Edge = {
          from: { x: parentNode.x + NODE_W / 2, y: parentNode.y + NODE_H },
          to: { x: childNode.x + NODE_W / 2, y: childNode.y },
          label: row.edgeLabel,
          branchIndex: 0,
        };

        if (row.edgeType === 'branch' && row.branch) {
          branchEdges.push({
            sourceId: parentSlot.block.id,
            edge,
            branch: row.branch,
          });
        } else if (row.edgeType === 'jump') {
          elementJumpEdges.push({
            sourceId: parentSlot.block.id,
            elementIndex: -1,
            isLastElement: row.isLastElement || false,
            elementName: row.elementName || '',
            elementId: '',
            targetSceneId: row.targetSceneId || '',
            edge,
          });
        } else {
          seqEdges.push(edge);
        }
      }
    }
  }

  // Canvas size
  const allXs = nodes.map(n => n.x + NODE_W);
  const allYs = nodes.map(n => n.y + NODE_H);
  const canvasW = Math.max(...allXs, 400) + 60;
  const canvasH = Math.max(...allYs, 300) + 60;

  return { nodes, seqEdges, branchEdges, elementJumpEdges, overriddenSeqEdgeIndices: new Set(), canvasW, canvasH };
}

// ═══════════ Arrow head markers ═══════════
const ARROW_DEFS = (
  <defs>
    <marker id="arrowSeq" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#FF69B4" />
    </marker>
    <marker id="arrowBranch" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#FFB347" />
    </marker>
    <marker id="arrowElement" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#1FA99A" />
    </marker>
    <filter id="shadow" x="-10%" y="-10%" width="130%" height="130%">
      <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#000" floodOpacity="0.08" />
    </filter>
    <filter id="shadowActive" x="-10%" y="-10%" width="130%" height="130%">
      <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor="#FF69B4" floodOpacity="0.35" />
    </filter>
  </defs>
);

// ═══════════ Sub-components ═══════════

const GraphNode: React.FC<{
  node: GraphNode;
  isActive: boolean;
  hasBranches: boolean;
  hasElementJumps: boolean;
  onClick: () => void;
}> = ({ node, isActive, hasBranches, hasElementJumps, onClick }) => {
  const { block, x, y } = node;
  const elemCount = block.elements?.length || 0;
  const name = block.scene_name || block.scene_id || '未命名';

  return (
    <g onClick={onClick} style={{ cursor: 'pointer' }}>
      <rect
        x={x}
        y={y}
        width={NODE_W}
        height={NODE_H}
        rx={10}
        fill={isActive ? '#FFF0F5' : '#fff'}
        stroke={isActive ? '#FF69B4' : '#e0e0e0'}
        strokeWidth={isActive ? 2.5 : 1.5}
        filter={isActive ? 'url(#shadowActive)' : 'url(#shadow)'}
      />
      {/* Branch indicator */}
      {hasBranches && (
        <circle cx={x + NODE_W - 10} cy={y + 10} r={5} fill="#FFB347" stroke="#fff" strokeWidth={2} />
      )}
      {/* Element jump indicator */}
      {hasElementJumps && !hasBranches && (
        <circle cx={x + NODE_W - 10} cy={y + 10} r={5} fill="#1FA99A" stroke="#fff" strokeWidth={2} />
      )}
      {hasElementJumps && hasBranches && (
        <>
          <circle cx={x + NODE_W - 18} cy={y + 10} r={5} fill="#FFB347" stroke="#fff" strokeWidth={2} />
          <circle cx={x + NODE_W - 4} cy={y + 10} r={5} fill="#1FA99A" stroke="#fff" strokeWidth={2} />
        </>
      )}
      {/* Scene name */}
      <text
        x={x + NODE_W / 2}
        y={y + 18}
        textAnchor="middle"
        fontSize={11}
        fontWeight={700}
        fill={isActive ? '#BE185D' : '#444'}
        fontFamily="system-ui, sans-serif"
      >
        {name.length > 12 ? name.slice(0, 12) + '…' : name}
      </text>
      {/* Element count */}
      <text
        x={x + NODE_W / 2}
        y={y + 34}
        textAnchor="middle"
        fontSize={9}
        fill="#999"
        fontFamily="monospace"
      >
        {elemCount} 个要素
      </text>
      {/* Location if any */}
      {block.location && (
        <text
          x={x + NODE_W / 2}
          y={y + 47}
          textAnchor="middle"
          fontSize={8}
          fill="#bbb"
          fontFamily="system-ui, sans-serif"
        >
          📍 {block.location.length > 10 ? block.location.slice(0, 10) + '…' : block.location}
        </text>
      )}
    </g>
  );
};

// ═══════════ Branch edge label popover ═══════════
const BranchEdgeLabel: React.FC<{
  edge: Edge;
  branch: SceneBlockBranch;
  sourceId: string;
  allBlocks: SceneBlock[];
  onUpdate: (newBranch: SceneBlockBranch) => void;
  onDelete: () => void;
}> = ({ edge, branch, sourceId, allBlocks, onUpdate, onDelete }) => {
  const [open, setOpen] = useState(false);
  const midX = (edge.from.x + edge.to.x) / 2;
  const midY = (edge.from.y + edge.to.y) / 2;

  return (
    <>
      <g onClick={() => setOpen(!open)} style={{ cursor: 'pointer' }}>
        <rect
          x={midX - 28}
          y={midY - 20}
          width={56}
          height={18}
          rx={9}
          fill="#FFF8F0"
          stroke="#FED7AA"
          strokeWidth={1}
        />
        <text
          x={midX}
          y={midY - 7}
          textAnchor="middle"
          fontSize={10}
          fontWeight={700}
          fill="#E8913A"
          fontFamily="monospace"
        >
          {edge.label}
        </text>
      </g>

      {open && (
        <foreignObject x={midX - 100} y={midY - 10} width={200} height={140}>
          <div
            style={{
              background: '#fff',
              borderRadius: 12,
              padding: 12,
              border: '2px solid #FED7AA',
              boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
              fontSize: 10,
              fontFamily: 'system-ui, sans-serif',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
              <span style={{ fontWeight: 700, color: '#E8913A' }}>🎲 分支权重</span>
              <button
                onClick={() => setOpen(false)}
                style={{ border: 0, background: 'none', cursor: 'pointer', fontSize: 12, color: '#999' }}
              >
                ✕
              </button>
            </div>
            <div style={{ marginBottom: 6 }}>
              <label style={{ fontSize: 9, color: '#999' }}>目标场景</label>
              <select
                value={(branch as any).next_scene_id}
                onChange={e => onUpdate({ ...branch, next_scene_id: e.target.value } as any)}
                style={{
                  width: '100%', fontSize: 9, padding: '2px 4px', borderRadius: 4,
                  border: '1px solid #e0e0e0', marginTop: 2,
                }}
              >
                <option value="">选目标…</option>
                {allBlocks
                  .filter(b => b.id !== sourceId)
                  .map(b => (
                    <option key={b.id} value={b.scene_id || b.id}>
                      {b.scene_name || b.scene_id}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 9, color: '#999' }}>权重: {branch.weight}</label>
              <input
                type="range"
                min={1}
                max={10}
                step={1}
                value={branch.weight}
                onChange={e => onUpdate({ ...branch, weight: parseInt(e.target.value) || 1 })}
                style={{ width: '100%', accentColor: '#FFB347' }}
              />
            </div>
            <button
              onClick={onDelete}
              style={{
                marginTop: 6, width: '100%', padding: '3px', borderRadius: 4,
                border: '1px solid #E53935', background: '#fff', color: '#E53935',
                cursor: 'pointer', fontSize: 9, fontWeight: 600,
              }}
            >
              🗑 删除分支
            </button>
          </div>
        </foreignObject>
      )}
    </>
  );
};

// ═══════════ Element jump edge label ═══════════
const ElementJumpLabel: React.FC<{
  edge: Edge;
  elementName: string;
  isLastElement: boolean;
  targetBlockName: string;
  allBlocks: SceneBlock[];
}> = ({ edge, elementName, isLastElement, targetBlockName, allBlocks }) => {
  const [open, setOpen] = useState(false);
  const midX = (edge.from.x + edge.to.x) / 2;
  const midY = (edge.from.y + edge.to.y) / 2;

  return (
    <>
      <g onClick={() => setOpen(!open)} style={{ cursor: 'pointer' }}>
        <rect
          x={midX - 40}
          y={midY - 22}
          width={80}
          height={18}
          rx={9}
          fill="#F0FAF8"
          stroke="#1FA99A"
          strokeWidth={1}
          strokeDasharray="3,2"
        />
        <text
          x={midX}
          y={midY - 9}
          textAnchor="middle"
          fontSize={9}
          fontWeight={700}
          fill="#1FA99A"
          fontFamily="monospace"
        >
          {isLastElement ? '⏭ ' : '↪ '}{elementName.length > 8 ? elementName.slice(0, 8) + '…' : elementName}
        </text>
      </g>

      {open && (
        <foreignObject x={midX - 90} y={midY - 10} width={180} height={80}>
          <div
            style={{
              background: '#fff',
              borderRadius: 12,
              padding: 10,
              border: '2px solid #1FA99A',
              boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
              fontSize: 10,
              fontFamily: 'system-ui, sans-serif',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontWeight: 700, color: '#1FA99A' }}>
                {isLastElement ? '🔚 最后要素跳转' : '🔀 要素跳转'}
              </span>
              <button
                onClick={() => setOpen(false)}
                style={{ border: 0, background: 'none', cursor: 'pointer', fontSize: 12, color: '#999' }}
              >
                ✕
              </button>
            </div>
            <div style={{ fontSize: 9, color: '#666', marginBottom: 2 }}>
              要素: <span style={{ fontWeight: 600 }}>{elementName}</span>
            </div>
            <div style={{ fontSize: 9, color: '#666' }}>
              跳转到: <span style={{ fontWeight: 600, color: '#1FA99A' }}>{targetBlockName}</span>
            </div>
          </div>
        </foreignObject>
      )}
    </>
  );
};

// ═══════════ Main component ═══════════

interface Props {
  sceneBlocks: SceneBlock[];
  activeSceneId: string | null;
  darkTheme: boolean;
  onSelectBlock: (blockId: string) => void;
  onUpdateBranches: (blockId: string, branches: SceneBlockBranch[]) => void;
  onClose: () => void;
}

export const BranchGraph: React.FC<Props> = ({
  sceneBlocks,
  activeSceneId,
  darkTheme,
  onSelectBlock,
  onUpdateBranches,
  onClose,
}) => {
  const layout = useMemo(() => computeLayout(sceneBlocks), [sceneBlocks]);

  const handleUpdateBranch = (sourceId: string, branchId: string, newBranch: SceneBlockBranch) => {
    const block = sceneBlocks.find(b => b.id === sourceId);
    if (!block) return;
    const updated = (block.branches || []).map(br => (br.id === branchId ? newBranch : br));
    onUpdateBranches(sourceId, updated);
  };

  const handleDeleteBranch = (sourceId: string, branchId: string) => {
    const block = sceneBlocks.find(b => b.id === sourceId);
    if (!block) return;
    const updated = (block.branches || []).filter(br => br.id !== branchId);
    onUpdateBranches(sourceId, updated);
  };

  return (
    <div className="branch-graph-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="branch-graph-card">
        {/* Header */}
        <div className="branch-graph-header">
          <div>
            <span style={{ fontSize: 18, fontWeight: 800, color: '#BE185D' }}>🎲 全景分叉图</span>
            <span style={{ fontSize: 10, color: '#999', marginLeft: 12, fontFamily: 'monospace' }}>
              {sceneBlocks.length} 个场景块
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 9, color: '#999' }}>
              <span style={{ color: '#FF69B4' }}>━ 顺序</span>
              {' '}
              <span style={{ color: '#FFB347' }}>┅ 随机</span>
              {' '}
              <span style={{ color: '#1FA99A' }}>┄ 要素跳转</span>
            </span>
            <button
              onClick={onClose}
              style={{
                border: '1px solid #e0e0e0', borderRadius: 8, background: '#fff',
                cursor: 'pointer', fontSize: 16, padding: '4px 10px', color: '#999',
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* SVG canvas */}
        <div className="branch-graph-svg-container">
          {sceneBlocks.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 60, color: '#ccc', fontSize: 14 }}>
              暂无场景块
            </div>
          ) : (
            <svg
              viewBox={`0 0 ${layout.canvasW} ${layout.canvasH}`}
              style={{ minWidth: '100%', minHeight: '100%' }}
            >
              {ARROW_DEFS}

              {/* Branch edges */}
              {layout.branchEdges.map((be, i) => {
                const from = be.edge.from;
                const to = be.edge.to;
                const cp1x = from.x + (to.x - from.x) * 0.3;
                const cp1y = from.y + (to.y - from.y) * 0.5;
                const cp2x = to.x - (to.x - from.x) * 0.3;
                const cp2y = to.y - (to.y - from.y) * 0.5;
                return (
                  <g key={`be-${i}`}>
                    <path
                      d={`M ${from.x} ${from.y} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${to.x} ${to.y}`}
                      fill="none"
                      stroke="#FFB347"
                      strokeWidth={2}
                      strokeDasharray="6,3"
                      markerEnd="url(#arrowBranch)"
                    />
                    <BranchEdgeLabel
                      edge={be.edge}
                      branch={be.branch}
                      sourceId={be.sourceId}
                      allBlocks={sceneBlocks}
                      onUpdate={newBr => handleUpdateBranch(be.sourceId, be.branch.id, newBr)}
                      onDelete={() => handleDeleteBranch(be.sourceId, be.branch.id)}
                    />
                  </g>
                );
              })}

              {/* Element jump edges */}
              {layout.elementJumpEdges.map((je, i) => {
                const from = je.edge.from;
                const to = je.edge.to;
                const bySceneId2 = new Map<string, SceneBlock>();
                sceneBlocks.forEach(b => { if (b.scene_id) bySceneId2.set(b.scene_id, b); });
                const targetBlock = bySceneId2.get(je.targetSceneId);
                const targetName = targetBlock ? (targetBlock.scene_name || targetBlock.scene_id || '未知') : '未知';
                const cp1x = from.x + (to.x - from.x) * 0.3;
                const cp1y = from.y + (to.y - from.y) * 0.5;
                const cp2x = to.x - (to.x - from.x) * 0.3;
                const cp2y = to.y - (to.y - from.y) * 0.5;
                return (
                  <g key={`je-${i}`}>
                    <path
                      d={`M ${from.x} ${from.y} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${to.x} ${to.y}`}
                      fill="none"
                      stroke="#1FA99A"
                      strokeWidth={2}
                      strokeDasharray="4,4"
                      markerEnd="url(#arrowElement)"
                    />
                    <ElementJumpLabel
                      edge={je.edge}
                      elementName={je.elementName}
                      isLastElement={je.isLastElement}
                      targetBlockName={targetName}
                      allBlocks={sceneBlocks}
                    />
                  </g>
                );
              })}

              {/* Sequential edges */}
              {layout.seqEdges.map((e, i) => {
                const isOverridden = layout.overriddenSeqEdgeIndices.has(i);
                return (
                  <line
                    key={`seq-${i}`}
                    x1={e.from.x}
                    y1={e.from.y}
                    x2={e.to.x}
                    y2={e.to.y}
                    stroke={isOverridden ? '#ddd' : '#FF69B4'}
                    strokeWidth={isOverridden ? 1.5 : 2}
                    strokeDasharray={isOverridden ? '5,5' : undefined}
                    markerEnd={isOverridden ? undefined : 'url(#arrowSeq)'}
                  />
                );
              })}

              {/* Nodes */}
              {layout.nodes.map((node, i) => {
                const hasElemJumps = (node.block.elements || []).some(el => !!(el as any).next_scene_id || (el.type === 'choice' && (el.choiceOptions || []).some(opt => (opt as any).next_scene_id)));
                return (
                  <GraphNode
                    key={node.block.id || i}
                    node={node}
                    isActive={node.block.id === activeSceneId}
                    hasBranches={(node.block.branches || []).length > 0}
                    hasElementJumps={hasElemJumps}
                    onClick={() => onSelectBlock(node.block.id)}
                  />
                );
              })}
            </svg>
          )}
        </div>
      </div>
    </div>
  );
};

// ═══════════ Inline compact tree for sidebar ═══════════

const INLINE_NODE_W = 110;
const INLINE_NODE_H = 38;
const INLINE_H_GAP = 36;
const INLINE_V_GAP = 60;
const INLINE_START_X = 8;
const INLINE_START_Y = 8;

interface InlineBranchFlowProps {
  sceneBlocks: SceneBlock[];
  activeSceneId: string | null;
  onSelectBlock: (id: string) => void;
  onAddBlock: (afterBlockId?: string) => void;
}

export const InlineBranchFlow: React.FC<InlineBranchFlowProps> = ({
  sceneBlocks,
  activeSceneId,
  onSelectBlock,
  onAddBlock,
}) => {
  const layout = useMemo(() => {
    // Reuse computeLayout but with inline constants
    const sorted = [...sceneBlocks].sort((a, b) => a.order - b.order);
    const bySceneId = new Map<string, SceneBlock>();
    const byId = new Map<string, SceneBlock>();
    for (const b of sorted) {
      if (b.scene_id) bySceneId.set(b.scene_id, b);
      byId.set(b.id, b);
    }

    // Simplified tree layout using inline sizes
    const rows: { slots: { block: SceneBlock; col: number }[]; parentCol: number; edgeType: 'seq' | 'branch' | 'jump'; edgeLabel: string }[] = [];
    const blockRowMap = new Map<string, number>();

    function buildRow(startBlock: SceneBlock, parentCol: number, edgeType: 'seq' | 'branch' | 'jump' = 'seq', edgeLabel: string = ''): number {
      const existingRow = blockRowMap.get(startBlock.id);
      if (existingRow !== undefined) return existingRow;

      const rowIdx = rows.length;
      const row = { slots: [] as { block: SceneBlock; col: number }[], parentCol, edgeType, edgeLabel };
      rows.push(row);

      let current: SceneBlock | undefined = startBlock;
      let col = 0;
      while (current) {
        row.slots.push({ block: current, col });
        blockRowMap.set(current.id, rowIdx);
        const idx = sorted.findIndex(b => b.id === current!.id);
        const exits = getExits(current, sorted, idx, bySceneId, byId);
        if (exits.length === 0) { current = undefined; break; }
        const primary = exits[0];
        // If the target is already placed (convergence from earlier branch), stop row
        if (primary.target && blockRowMap.has(primary.target.id)) {
          current = undefined; break;
        }
        current = primary.target;
        for (let ei = 1; ei < exits.length; ei++) {
          buildRow(exits[ei].target, col, exits[ei].type, exits[ei].label);
        }
        col++;
      }
      return rowIdx;
    }

    if (sorted.length > 0) buildRow(sorted[0], -1);

    // Position nodes
    const nodes: { block: SceneBlock; x: number; y: number }[] = [];
    const placed = new Map<string, { x: number; y: number }>();
    const rowBaseX: number[] = new Array(rows.length).fill(INLINE_START_X);

    for (let ri = 1; ri < rows.length; ri++) {
      const pr = rows[ri].parentCol;
      if (pr >= 0 && rows[0]?.slots[pr]) {
        const px = INLINE_START_X + pr * (INLINE_NODE_W + INLINE_H_GAP);
        rowBaseX[ri] = px + INLINE_NODE_W / 2;
      }
    }

    for (let ri = 0; ri < rows.length; ri++) {
      const row = rows[ri];
      const y = INLINE_START_Y + ri * INLINE_V_GAP;
      const baseX = rowBaseX[ri];
      for (const slot of row.slots) {
        if (!placed.has(slot.block.id)) {
          const x = baseX + slot.col * (INLINE_NODE_W + INLINE_H_GAP);
          placed.set(slot.block.id, { x, y });
          nodes.push({ block: slot.block, x, y });
        }
      }
    }

    // Edges
    const edges: { from: { x: number; y: number }; to: { x: number; y: number }; type: 'seq' | 'branch' | 'jump'; label: string; sourceBlockId?: string; targetBlockId?: string; isDiagonal: boolean }[] = [];

    for (let ri = 0; ri < rows.length; ri++) {
      const row = rows[ri];
      for (let si = 0; si < row.slots.length - 1; si++) {
        const a = placed.get(row.slots[si].block.id);
        const b = placed.get(row.slots[si + 1].block.id);
        if (!a || !b) continue;
        const block = row.slots[si].block;
        const idx = sorted.findIndex(x => x.id === block.id);
        const exits = getExits(block, sorted, idx, bySceneId, byId);
        const edgeType = exits[0]?.type || 'seq';
        edges.push({
          from: { x: a.x + INLINE_NODE_W, y: a.y + INLINE_NODE_H / 2 },
          to: { x: b.x, y: b.y + INLINE_NODE_H / 2 },
          type: edgeType,
          label: exits[0]?.label || '',
          sourceBlockId: row.slots[si].block.id,
          targetBlockId: row.slots[si + 1].block.id,
          isDiagonal: false,
        });
      }
      if (row.parentCol >= 0 && row.slots.length > 0) {
        const parentRowData = rows[0];
        const parentSlot = parentRowData.slots[row.parentCol];
        if (parentSlot) {
          const pn = placed.get(parentSlot.block.id);
          const cn = placed.get(row.slots[0].block.id);
          if (pn && cn) {
            edges.push({
              from: { x: pn.x + INLINE_NODE_W / 2, y: pn.y + INLINE_NODE_H },
              to: { x: cn.x + INLINE_NODE_W / 2, y: cn.y },
              type: row.edgeType,
              label: row.edgeLabel,
              sourceBlockId: parentSlot.block.id,
              targetBlockId: row.slots[0].block.id,
              isDiagonal: true,
            });
          }
        }
      }
    }

    const allXs = nodes.map(n => n.x + INLINE_NODE_W);
    const allYs = nodes.map(n => n.y + INLINE_NODE_H);
    return {
      nodes,
      edges,
      canvasW: Math.max(...allXs, 200) + 20,
      canvasH: Math.max(...allYs, 100) + 20,
      terminalBlocks: new Set(
        sorted
          .filter(b => {
            const idx = sorted.findIndex(x => x.id === b.id);
            return getExits(b, sorted, idx, bySceneId, byId).length === 0;
          })
          .map(b => b.id)
      ),
    };
  }, [sceneBlocks]);

  if (sceneBlocks.length === 0) {
    return (
      <div style={{ padding: '12px', textAlign: 'center' }}>
        <span style={{ fontSize: 10, color: '#999' }}>暂无场景块</span>
        <button onClick={() => onAddBlock()} style={{ marginLeft: 8, border: '1px dashed #FF69B4', background: 'none', cursor: 'pointer', fontSize: 20, color: '#FF69B4', borderRadius: 6, padding: '0 6px', lineHeight: '22px' }}>+</button>
      </div>
    );
  }

  return (
    <div style={{ overflowX: 'auto', overflowY: 'hidden' }}>
      <svg
        viewBox={`0 0 ${layout.canvasW} ${layout.canvasH}`}
        style={{ width: layout.canvasW, height: layout.canvasH, minWidth: '100%' }}
      >
        <defs>
          <marker id="arrowSeqInline" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#FF69B4" />
          </marker>
          <marker id="arrowBranchInline" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#FFB347" />
          </marker>
          <marker id="arrowJumpInline" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#1FA99A" />
          </marker>
        </defs>

        {/* Edges */}
        {layout.edges.map((e, i) => {
          const color = e.type === 'branch' ? '#FFB347' : e.type === 'jump' ? '#1FA99A' : '#FF69B4';
          const dash = e.type === 'branch' ? '5,3' : e.type === 'jump' ? '3,3' : undefined;
          const marker = e.type === 'branch' ? 'url(#arrowBranchInline)' : e.type === 'jump' ? 'url(#arrowJumpInline)' : 'url(#arrowSeqInline)';

          if (e.from.y !== e.to.y) {
            // Diagonal: use curved path
            const mx = (e.from.x + e.to.x) / 2;
            return (
              <g key={`ie-${i}`}>
                <path
                  d={`M ${e.from.x} ${e.from.y} C ${mx} ${e.from.y}, ${mx} ${e.to.y}, ${e.to.x} ${e.to.y}`}
                  fill="none" stroke={color} strokeWidth={1.5}
                  strokeDasharray={dash} markerEnd={marker}
                />
                {e.label && (
                  <text x={mx} y={(e.from.y + e.to.y) / 2 - 6} textAnchor="middle" fontSize={8} fill={color} fontFamily="monospace">{e.label.slice(0, 6)}</text>
                )}
              </g>
            );
          }
          return (
            <g key={`ie-${i}`}>
              <line x1={e.from.x} y1={e.from.y} x2={e.to.x} y2={e.to.y}
                stroke={color} strokeWidth={1.5} strokeDasharray={dash} markerEnd={marker} />
              {e.label && (
                <text x={(e.from.x + e.to.x) / 2} y={e.from.y - 6} textAnchor="middle" fontSize={8} fill={color} fontFamily="monospace">{e.label.slice(0, 6)}</text>
              )}
            </g>
          );
        })}

        {/* + buttons on sequential edges between nodes (insert between) */}
        {layout.edges.filter(e => e.type === 'seq' && !e.isDiagonal && e.sourceBlockId).map((e, i) => {
          const bx = (e.from.x + e.to.x) / 2 - 8;
          const by = (e.from.y + e.to.y) / 2 - 8;
          return (
            <g key={`add-edge-${i}`} onClick={(ev) => { ev.stopPropagation(); onAddBlock(e.sourceBlockId); }} style={{ cursor: 'pointer' }}>
              <rect x={bx} y={by} width={16} height={16} rx={8}
                fill="#FFF0F5" stroke="#FF69B4" strokeWidth={1.2} strokeDasharray="2,2" />
              <text x={bx + 8} y={by + 12} textAnchor="middle" fontSize={11} fill="#FF69B4" fontFamily="sans-serif">+</text>
            </g>
          );
        })}

        {/* Nodes */}
        {layout.nodes.map((node) => {
          const isActive = node.block.id === activeSceneId;
          const name = node.block.scene_name || node.block.scene_id || '未命名';
          const elemCount = node.block.elements?.length || 0;
          return (
            <g key={node.block.id} onClick={() => onSelectBlock(node.block.id)} style={{ cursor: 'pointer' }}>
              <rect x={node.x} y={node.y} width={INLINE_NODE_W} height={INLINE_NODE_H} rx={7}
                fill={isActive ? '#FFF0F5' : '#fff'}
                stroke={isActive ? '#FF69B4' : '#d0d0d0'} strokeWidth={isActive ? 2 : 1} />
              <text x={node.x + INLINE_NODE_W / 2} y={node.y + 14} textAnchor="middle"
                fontSize={10} fontWeight={700} fill={isActive ? '#BE185D' : '#444'} fontFamily="system-ui, sans-serif">
                {name.length > 10 ? name.slice(0, 10) + '…' : name}
              </text>
              <text x={node.x + INLINE_NODE_W / 2} y={node.y + 28} textAnchor="middle"
                fontSize={8} fill="#999" fontFamily="monospace">
                {elemCount > 0 ? `${elemCount}要素` : '空'}
              </text>
            </g>
          );
        })}

        {/* + buttons at terminal nodes */}
        {Array.from(layout.terminalBlocks).map((blockId) => {
          const pos = layout.nodes.find(n => n.block.id === blockId);
          if (!pos) return null;
          const bx = pos.x + INLINE_NODE_W + 8;
          const by = pos.y + INLINE_NODE_H / 2 - 8;
          return (
            <g key={`add-${blockId}`} onClick={() => onAddBlock()} style={{ cursor: 'pointer' }}>
              <rect x={bx} y={by} width={16} height={16} rx={8}
                fill="none" stroke="#FF69B4" strokeWidth={1.5} strokeDasharray="3,2" />
              <text x={bx + 8} y={by + 12} textAnchor="middle" fontSize={12} fill="#FF69B4" fontFamily="sans-serif">+</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
