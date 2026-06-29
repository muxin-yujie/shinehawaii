/** Room 运行时状态 — editor preview 和 player 共用 */
export interface RoomRuntimeState {
  roomId: string;
  variables: Record<string, any>;
  currentPositionId: string;
  currentVariantId: string;
  currentBlockId: string;
  currentElementIndex: number;
  phase: 'idle' | 'interaction' | 'leaving';
}

export function getNavigableTarget(
  currentBlockId: string | null,
  direction: 'left' | 'right' | 'up' | 'down',
  blocks: Array<{ id: string; positionId?: string }>,
  positions: Array<{ id: string; navigableLeft?: string; navigableRight?: string; navigableUp?: string; navigableDown?: string; unlockConditions?: Array<{ source: string; key: string; operator: string; value: any }>; entryBlockId?: string }>,
  state: { slots?: Record<string, string>; variables?: Record<string, any> },
  visibleBlockIds?: Set<string>
): { blockId: string } | null;

export function isBlockUnlocked(
  block: { room?: { unlockConditions?: Array<{ source: string; key: string; operator: string; value: any }> } } | undefined,
  state: { slots?: Record<string, string>; variables?: Record<string, any> }
): boolean;

export function filterVisibleElements(
  elements: Array<{ showWhen?: Array<{ source: string; key: string; operator: string; value: any }> }>,
  state: { slots?: Record<string, string>; variables?: Record<string, any> }
): Array<any>;

export function buildVisibleElementMap(
  blocks: Array<{ id: string; elements?: Array<{ showWhen?: Array<{ source: string; key: string; operator: string; value: any }>; id: string }> }>,
  state: { slots?: Record<string, string>; variables?: Record<string, any> }
): { elems: Array<any>; blockForElem: Array<number>; blockToFirstIndex: Map<string, number> };

export function refilterElements(
  blocks: Array<{ id: string; elements?: Array<{ showWhen?: Array<{ source: string; key: string; operator: string; value: any }>; id: string }> }>,
  state: { slots?: Record<string, string>; variables?: Record<string, any> },
  currentElemId: string | null,
  currentBlockIdx?: number
): { elems: Array<any>; blockForElem: Array<number>; newIdx: number; blockToFirstIndex: Map<string, number> };

// ── v2 Room Runtime ──

export function resolveRoomConnection(
  currentPositionId: string,
  direction: 'left' | 'right' | 'up' | 'down',
  connections: Array<{ fromPositionId: string; toPositionId: string; fromDirection: string; toDirection: string; conditions?: Array<{ source: string; key: string; operator: string; value: any }> }>,
  state: { variables?: Record<string, any> }
): string | null;

export function resolvePositionVariant(
  positionId: string,
  variants: Array<{ id: string; positionId: string; isDefault: boolean; conditions?: Array<{ source: string; key: string; operator: string; value: any }>; entryBlockId?: string }>,
  state: { variables?: Record<string, any> }
): { variantId: string; entryBlockId: string } | null;

export function resolvePositionEntry(
  position: { id: string },
  variants: Array<{ id: string; positionId: string; isDefault: boolean; conditions?: Array<{ source: string; key: string; operator: string; value: any }>; entryBlockId?: string }>,
  state: { variables?: Record<string, any> }
): string | null;

export function canNavigateRoom(
  phase: 'idle' | 'interaction' | 'leaving',
  currentPositionId: string,
  direction: 'left' | 'right' | 'up' | 'down',
  connections: Array<{ fromPositionId: string; toPositionId: string; fromDirection: string; toDirection: string; conditions?: Array<{ source: string; key: string; operator: string; value: any }> }>,
  state: { variables?: Record<string, any> }
): boolean;

export function resolveNavigablePosition(
  phase: 'idle' | 'interaction' | 'leaving',
  currentPositionId: string,
  direction: 'left' | 'right' | 'up' | 'down',
  connections: Array<{ fromPositionId: string; toPositionId: string; fromDirection: string; toDirection: string; conditions?: Array<{ source: string; key: string; operator: string; value: any }> }>,
  positions: Array<{ id: string; unlockConditions?: Array<{ source: string; key: string; operator: string; value: any }> }>,
  state: { variables?: Record<string, any> }
): string | null;
