/*
 * Shared GameData type — editor 与 player 的唯一类型来源（single source of truth）。
 *
 * 2026-06-30：已统一，editor/types.ts 与 player/types.ts 均从此文件 re-export。
 * 运行时类型（GamePhase / EventEndResult / RuntimeGameState）保留在 player。
 */

// ---- 地点：三级层级结构 ----

export interface LocationArea {
  id: string;
  name: string;
  emoji: string;
  description: string;
  availableDays: string[];
  availableTimeSlots: string[];
  mapX?: number;  // 地图标记 X 坐标 (百分比 0-100)
  mapY?: number;  // 地图标记 Y 坐标 (百分比 0-100)
}

export interface LocationZone {
  id: string;
  name: string;
  emoji: string;
  areaId: string;
  description: string;
  availableDays: string[];
  availableTimeSlots: string[];
}

export interface LocationPoint {
  id: string;
  name: string;
  emoji: string;
  zoneId: string;
  description: string;
  availableDays: string[];
  availableTimeSlots: string[];
  mapX?: number;
  mapY?: number;
  mainFunction: string;
  backgroundAssetId: string;
}

// ---- 角色信息层（渐进解锁） ----

export interface CharacterInfoLayer {
  id: string;
  title: string;           // 此层信息的名称，如"初识"、"隐藏身份"、"真实身份"
  unlockEventId: string;   // 通过哪个事件解锁此层信息
  role: string;            // 此层揭示的身份
  description: string;     // 此层揭示的描述
  portraitAssetId: string; // 此层揭示的立绘（可换）
}

// ---- 角色状态机 ----
export interface CharacterState {
  name: string;            // 状态标识，如 "greeting"
  label: string;           // 显示名，如 "打招呼"
  goal: string;            // 此状态下NPC想要达成什么
  prompt: string;          // 此状态下的 AI 行为指令
  transitions: string[];   // 可转换到的状态名列表
  key_lines: string[];     // 必须说的关键句 — AI 需要在此状态内自然地融入这些句子
  director_note?: string;  // 导演指令 — 只喂给规划层，不直接给NPC
}

// ---- 角色 ----
export interface Character {
  id: string;
  name: string;
  emoji?: string;          // 对话时的emoji图标，如"🏄"，不设就不显示
  role: string;            // 初始已知身份（第一层）
  personality?: string;    // 性格特征，如"开朗但有点害羞"
  speaking?: string;       // 说话风格，如"casual, uses Hawaiian slang, warm tone"
  exampleDialogue?: string; // 对话示例，如"玩家: Hi!\nKoa: Aloha! You made it."
  gender?: string;         // 性别: "男"/"女"/"other"。决定了动作旁白里的第三人称(他/她)和对话中对玩家的称呼方式
  voice?: string;          // Azure TTS 语音，如 "en-US-JennyNeural"。不设则按 gender 自动选
  age: string;
  nationality: string;
  firstMeetPointId: string;
  farewellPointId: string;
  portraitAssetId: string; // 初始立绘
  infoLayers: CharacterInfoLayer[];  // 后续解锁的信息层
  background: string;      // 人物背景故事
}

export type EventType =
  | "强制事件"
  | "普通事件"
  | "邂逅事件"
  | "旅行线索"
  | "购物事件"
  | "美食事件"
  | "告别事件";

export interface GameEvent {
  id: string;
  name: string;
  type: EventType;
  day: string;
  timeSlot: string;
  pointId: string;
  zoneId: string;
  characterIds: string[];
  prerequisiteEventIds: string[];
  rewardIds: string[];
  nextEventIds: string[];
  dialogueId: string;
  description: string;
}

export type RewardType = "旅行印记" | "纪念品" | "回忆碎片" | "服装" | "旅行勋章";

export interface Reward {
  id: string;
  name: string;
  type: RewardType;
  description: string;
  sourceEventId: string;
  clueGroupId: string;
  assetId: string;
}

export type AssetType = "background" | "character" | "sticker" | "souvenir" | "ui" | "cg" | "music" | "sfx";

export interface Asset {
  id: string;
  name: string;
  type: AssetType;
  url: string;
  description: string;
}

export type ConditionOperator = "AND" | "OR";

export interface ConditionNode {
  id: string;
  type: "event" | "item" | "affection" | "day" | "time" | "flag";
  eventId?: string;
  itemId?: string;
  characterId?: string;
  affectionOp?: ">=" | "<=" | "==" | ">" | "<";
  affectionValue?: number;
  dayOp?: ">=" | "<=" | "==" | ">" | "<";
  dayValue?: string;
  timeValue?: string;
  flagName?: string;
  flagValue?: string;
}

export interface ConditionGroup {
  id: string;
  operator: ConditionOperator;
  groups: ConditionGroup[];
  nodes: ConditionNode[];
}

export interface EndingCondition {
  id: string;
  name: string;
  conditions: ConditionGroup[];
  resultTitle: string;
  resultDescription: string;
}

export interface SceneBranch {
  id: string;
  condition: string;
  nextSceneId: string;
}

// ═══════════ 事件逻辑 ═══════════
export interface EventVariable {
  key: string;
  type: "boolean" | "string" | "number";
  initialValue: boolean | string | number;
}

export interface ActionRuleCondition {
  source: "slot" | "room_variable" | "event_variable";   // slot=玩家话语, room_variable=本房间状态, event_variable=事件进度
  key: string;
  operator: string;
  value: boolean | string | number;
}

export interface ActionRuleEffect {
  type: "set_variable" | "unlock_scene";
  scope?: "room" | "event";       // set_variable 时指定写哪份变量
  key?: string;
  value?: boolean | string | number;
  targetSceneId?: string;         // unlock_scene 时用
}

export interface ActionRule {
  id: string;
  allowedSpeakerIds?: string[];   // 允许执行此 action 的角色
  conditions: ActionRuleCondition[];
  effects: ActionRuleEffect[];
  once: boolean;
  // 规则通过后追加的线索反馈；保留 successLine* 兼容旧数据
  clueLineEn?: string;
  clueLineZh?: string;
  successLineEn?: string;
  successLineZh?: string;
}

// ═══════════ 运行时事件状态 ═══════════
export interface EventRuntimeState {
  variables: Record<string, boolean | string | number>;
  triggeredActionIds: string[];
}

export type ElementType = "narration" | "dialogue" | "monologue" | "choice" | "reward" | "end_event" | "system";
export type RewardSubType = "旅行印记" | "讯息" | "奖章" | "纪念品" | "解锁地点" | "解锁事件";

// ═══════════ AI NPC 配置 ═══════════
export interface AiNpcConfig {
  /** 必须为 'v1'，否则 AI 管线不会输出 [SLOTS] 和 [GAME_ACTION] */
  responseSchemaVersion: "v1";
  knowledge?: string[];           // NPC 知道的事实
  unknownFacts?: string[];        // NPC 明确不知道的事实
  forbiddenBehaviors?: string[];  // 禁止行为
  extractableSlots?: string[];    // 可提取的 slot key 列表
  allowedActionIds?: string[];    // 允许提议的 action ID（应从 ActionRule 中选择）
  actionHints?: {                 // 何时提议 action（不泄露结果）
    id: string;                   // 对应 ActionRule.id
    proposeWhen: string;
  }[];
}

/** 创建启用了结构化输出的 AiNpcConfig 默认值 */
export function createAiNpcConfig(): AiNpcConfig {
  return {
    responseSchemaVersion: "v1",
    knowledge: [],
    unknownFacts: [],
    forbiddenBehaviors: [],
    extractableSlots: [],
    allowedActionIds: [],
    actionHints: [],
  };
}

// ── L5 Element：场景内的要素节点 ──
export interface SceneElement {
  id: string;
  element_id: string;      // 标识 "drink_intro"
  element_name: string;    // 显示名
  type: ElementType;
  order: number;

  next_element_id?: string;

  ai_prompt: string;       // AI 指令
  speakerId: string;       // 说话人
  generateMode: "preset" | "ai"; // 预设文本 or AI生成

  // 舞台覆盖 — 此元素可覆盖 block 的默认背景/角色，避免为了换立绘被迫切 block
  backgroundAssetId?: string;
  characterAssetIds?: string[];

  // narration / monologue
  textEn: string;           // 预设文本 / AI 生成结果缓存
  textZh: string;

  // dialogue
  firstLineEn?: string;    // 定死开场白英文（填了就不走AI）
  firstLineZh?: string;    // 定死开场白中文
  aiConfig?: AiNpcConfig;  // AI NPC 配置（填了启用结构化输出）
  goal: string;
  mood: string;
  allowed_topics: string[];
  forbidden_topics: string[];
  min_turns: number;
  max_turns: number;
  completion_condition: string;
  stop_keywords: string[];       // 触发对话停止的关键词
  example_dialogue?: string;     // 此场景的对话示例
  states: CharacterState[]; // 此节点的对话状态机

  // choice
  choiceOptions: { id: string; text: string }[];
  choiceDotPositions: Record<string, { x: number; y: number }>; // 粉点在预览图上的位置
  choiceMode?: "branch" | "menu"; // branch=剧情路线分支, menu=局部互动菜单（默认 branch）

  // reward
  rewardType: RewardSubType;   // 奖励子类型
  rewardName: string;           // 奖励名称
  rewardDesc: string;           // 奖励描述
  rewardIcon: string;           // 奖励图标/emoji
  rewardAssetId: string;        // 关联素材库中的资产ID

  // 显示条件 — 所有条件满足才显示此元素
  showWhen?: ActionRuleCondition[];

  // end_event
  routeAction: "next_event" | "return_map" | "ending"; // 事件结束后：流转到指定事件 / 回到地图 / 结局
  targetEventId: string;      // routeAction=next_event 时，指定流转到哪个事件
}

export type SceneTransition = "none" | "fade" | "fade-up" | "slide-left" | "zoom" | "blur";

// 切场动效选项
export const SCENE_TRANSITIONS: { value: SceneTransition; label: string; icon: string }[] = [
  { value: "none", label: "无", icon: "➖" },
  { value: "fade", label: "淡入", icon: "🌫️" },
  { value: "fade-up", label: "上浮淡入", icon: "⬆️" },
  { value: "slide-left", label: "左滑入", icon: "⬅️" },
  { value: "zoom", label: "缩放弹入", icon: "🔍" },
  { value: "blur", label: "模糊化清", icon: "💨" },
];

export interface SceneBlockBranch {
  id: string;
  weight: number;
}

// ═══════════ Room 系统类型（schemaVersion >= 2）══════════

/** Block 完成动作 — 可扩展的 tagged union */
export type BlockCompletionAction =
  | { type: "hold" }
  | { type: "next_block"; targetBlockId: string }
  | { type: "choice_branch"; targetBlockId: string }
  | { type: "random_branch"; targetBlockId: string }
  | { type: "return_position" }
  | { type: "leave_room" };

// ── L1 Flow block（positionVariantId 为空）& L4 Block（positionVariantId 有值）──
// 同一个类型，靠 positionVariantId 区分层级
export interface SceneBlock {
  id: string;
  scene_id: string;        // 标识
  scene_name: string;      // 显示名
  order: number;
  backgroundAssetId: string;
  musicAssetId: string;         // BGM
  sfxAssetIds: string[];        // 音效列表
  location: string;
  timeOfDay: string;
  weather: string;
  mood: string;
  characterAssetIds: string[];  // 出场角色
  charPositions: Record<string, { x: number; y: number; s: number }>; // 角色位置/缩放
  transition: SceneTransition;
  elements: SceneElement[];     // 此场景内的要素节点
  branches: SceneBlockBranch[]; // 随机分支（为空则顺序执行）

  // ── Room 系统（schemaVersion >= 2）──
  /** 所属的 PositionVariant — 填了=Room 内 Block，空=主流程 Block */
  positionVariantId?: string;
  /** Block 结束后的动作 */
  completionAction?: BlockCompletionAction;
}

/** choice 分支项 — choice_branch 节点的一个选项分支 */
export interface ChoiceBranchItem {
  id: string;
  optionId: string;     // 引用 choice 元素的 choiceOptions[].id，文本从元素取
  targetNodeId: string; // 跳到哪个 mainFlowNode
}

/** random 分支项 — random_branch 节点的一个随机分支 */
export interface RandomBranchItem {
  id: string;
  weight: number;
  targetNodeId: string;
}

/** 主流程节点 — 分叉图中的一颗棋子 */
export type MainFlowNode =
  | { id: string; kind: "block"; blockId: string; nextNodeId?: string }
  | { id: string; kind: "room"; roomId: string; nextNodeId?: string }
  | { id: string; kind: "choice_branch"; sourceBlockId: string; sourceElementId: string; branches: ChoiceBranchItem[]; nextNodeId?: string }
  | { id: string; kind: "random_branch"; branches: RandomBranchItem[]; nextNodeId?: string };

/** Room 定义 */
export interface RoomDefinition {
  id: string;
  name: string;
  objectiveText?: string;
  entryPositionId?: string;
  variableDefinitions?: EventVariable[];
}

/** Room 内的空间位置 */
export interface RoomPosition {
  id: string;
  roomId: string;
  name: string;
  mapX: number;
  mapY: number;
  unlockConditions?: ActionRuleCondition[];
}

/** Position 的状态版本 — 同一位置的不同条件表现 */
export interface PositionVariant {
  id: string;
  positionId: string;
  name: string;
  isDefault: boolean;
  conditions?: ActionRuleCondition[];
  entryBlockId?: string;
  /** 匹配顺序=数组顺序，不需要单独存数字 */
}

/** Room 内单向连接 — 端口到端口 */
export interface RoomConnection {
  id: string;
  roomId: string;
  fromPositionId: string;
  fromDirection: "left" | "right" | "up" | "down";
  toPositionId: string;
  toDirection: "left" | "right" | "up" | "down";
  conditions?: ActionRuleCondition[];
}

export interface ScenePrompt {
  id: string;
  name: string;
  eventId: string;          // 所属事件
  order: number;            // 场景顺序

  // 舞台设置
  backgroundAssetId: string;
  characterAssetIds: string[];
  mood: string;             // 氛围标签，如 romantic / mysterious / cheerful / sad

  // AI 驱动
  aiPrompt: string;         // 发给 AI 的对话提示词
  aiContext: string;        // 补充上下文（角色背景等）

  // 旁白
  narrationEn: string;
  narrationZh: string;

  // 场景流转
  defaultNextSceneId: string;
  branches: SceneBranch[];  // 条件分支

  rewardIds: string[];

  // ── 五层场景结构：Flow → Position → Variant → Block → Element ──
  // L1 Flow:    mainFlowNodes（block 节点 + room 节点），主线编排
  // L2 Position: RoomPosition，玩家站位
  // L3 Variant:  PositionVariant，同位置不同状态
  // L4 Block:    SceneBlock（positionVariantId 有值），房间内内容块
  // L5 Element:  SceneElement，旁白/对话/选项…
  sceneBlocks: SceneBlock[];  // 包含 L1 主流程 block + L4 房间 block，靠 positionVariantId 区分

  // ── Room 系统（schemaVersion >= 2）──
  schemaVersion?: number;
  rooms?: RoomDefinition[];
  positions?: RoomPosition[];
  variants?: PositionVariant[];
  connections?: RoomConnection[];
  mainFlowNodes?: MainFlowNode[];

  // 事件逻辑
  eventVariables?: EventVariable[];
  actionRules?: ActionRule[];
}

export type DictCategory =
  | "夏威夷语"
  | "美食饮品"
  | "地点地标"
  | "文化传统"
  | "冲浪海洋"
  | "历史人物"
  | "服饰工艺"
  | "自然生态"
  | "旅行用语";

export interface DictionaryEntry {
  id: string;
  word: string;
  translation: string;
  phonetic: string;
  audio: string;
  explanation: string;
  source: string;
  tags: string[];
  type: "culture" | "travel";
  category: DictCategory;
  npcIds: string[];
  bonusHint: string;
}

// 词典分类选项
export const DICT_CATEGORIES: { value: DictCategory; label: string; icon: string }[] = [
  { value: "夏威夷语", label: "夏威夷语", icon: "🌺" },
  { value: "美食饮品", label: "美食饮品", icon: "🍹" },
  { value: "地点地标", label: "地点地标", icon: "🏝️" },
  { value: "文化传统", label: "文化传统", icon: "🎵" },
  { value: "冲浪海洋", label: "冲浪海洋", icon: "🏄" },
  { value: "历史人物", label: "历史人物", icon: "📜" },
  { value: "服饰工艺", label: "服饰工艺", icon: "💎" },
  { value: "自然生态", label: "自然生态", icon: "🌸" },
  { value: "旅行用语", label: "旅行用语", icon: "📖" },
];

export interface GameData {
  areas: LocationArea[];
  zones: LocationZone[];
  points: LocationPoint[];
  characters: Character[];
  events: GameEvent[];
  scenePrompts: ScenePrompt[];
  rewards: Reward[];
  assets: Asset[];
  dictionary: DictionaryEntry[];
  endingRules: EndingCondition[];
}

// 编辑器页面导航
export type PageKey =
  | "locations" | "schedule" | "events" | "scenes"
  | "characters" | "rewards" | "assets" | "endings"
  | "dictionary";

// 数据校验报错
export interface ValidationError {
  type: "error" | "warning";
  category: string;
  message: string;
  ids: string[];
}
