// ========== 游戏数据类型 — 统一来源为 shared/gameData.types.ts ==========
// 数据结构从 shared re-export，本文件仅保留 player 独有的运行时类型。

export type {
  // 地点
  LocationArea, LocationZone, LocationPoint,
  // 角色
  CharacterInfoLayer, CharacterState, Character,
  // 事件
  EventType, GameEvent,
  // 奖励
  RewardType, Reward,
  // 素材
  AssetType, Asset,
  // 条件
  ConditionOperator, ConditionNode, ConditionGroup,
  // 结局
  EndingCondition,
  // 场景
  SceneBranch, ScenePrompt,
  // 事件逻辑
  EventVariable, ActionRuleCondition, ActionRuleEffect, ActionRule,
  // 运行时事件状态
  EventRuntimeState,
  // 元素
  ElementType, RewardSubType,
  // AI
  AiNpcConfig,
  // SceneElement
  SceneElement,
  // 切场
  SceneTransition,
  // SceneBlock
  SceneBlockBranch, BlockCompletionAction, SceneBlock,
  // Room
  MainFlowNode, RoomDefinition, RoomPosition, PositionVariant, RoomConnection,
  // 词典
  DictCategory, DictionaryEntry,
  // 顶层
  GameData,
  // 编辑器导航与校验
  PageKey, ValidationError,
} from '../../../shared/gameData.types';

export {
  createAiNpcConfig,
  SCENE_TRANSITIONS,
  DICT_CATEGORIES,
} from '../../../shared/gameData.types';

// ═══════════════════════════ Player 运行时类型 ═══════════════════════════

export type GamePhase = 'map' | 'scene' | 'ending';

export interface EventEndResult {
  route: 'return_map' | 'next_event' | 'ending';
  targetEventId?: string;
  rewards: string[];
  dialogueHistory?: {
    npcName: string;
    npcEmoji: string;
    location: string;
    lines: { speaker: string; en: string; zh: string }[];
  };
}

export interface RuntimeGameState {
  phase: GamePhase;
  currentEventId: string | null;
  day: number;
  slot: string;
  pointsLeft: number;
  unlockedPointIds: string[];
  completedEventIds: string[];
  collectedRewardIds: string[];
  metCharacterIds: string[];
  learnedWordIds: string[];
}
