export function createSceneFlowRuntime(config: {
  blocks: Array<{ id: string; positionVariantId?: string; completionAction?: any; elements?: any[] }>;
  rooms: Array<{ id: string; name: string; entryPositionId?: string; variableDefinitions?: Array<{ key: string; type: string; initialValue: any }> }>;
  positions: Array<{ id: string; roomId: string; name: string; mapX: number; mapY: number; unlockConditions?: any[] }>;
  variants: Array<{ id: string; positionId: string; isDefault: boolean; conditions?: any[]; entryBlockId?: string }>;
  connections: Array<{ id: string; roomId: string; fromPositionId: string; toPositionId: string; direction: string; conditions?: any[] }>;
  mainFlowNodes: Array<{ id: string; kind: string; blockId?: string; roomId?: string; nextNodeId?: string; branches?: any[]; sourceBlockId?: string; sourceElementId?: string }>;
  onRoomCompleted: (result: { type: string; roomId: string }) => void;
  onStateChanged: () => void;
}): {
  getState(): any;
  enterRoom(roomId: string): boolean;
  enterPosition(positionId: string): boolean;
  startInteraction(blockId: string): boolean;
  navigateRoom(direction: string): boolean;
  jumpToBlock(blockId: string): boolean;
  completeBlock(): boolean;
  applyRoomVariablePatch(patch: Record<string, any>): boolean;
};

export function applyDialogueVariablePatch(opts: {
  roomVariablePatch?: Record<string, any>; eventVariablePatch?: Record<string, any>;
  flowRuntime: ReturnType<typeof createSceneFlowRuntime> | null;
  onUpdateEventVariables: (patch: Record<string, any>) => void;
}): void;
