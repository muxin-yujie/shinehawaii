// ========== 游戏数据类型 — 统一来源为 shared/gameData.types.ts ==========
// 本文件不再自行定义数据结构，所有类型从 shared re-export。
// 编辑器独有的展示常量如需分叉，加在本文件下方。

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
