export interface LocationArea {
  id: string;
  name: string;
  emoji: string;
  description: string;
  availableDays: string[];
  availableTimeSlots: string[];
  mapX?: number;
  mapY?: number;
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

export interface CharacterInfoLayer {
  id: string;
  title: string;
  unlockEventId: string;
  role: string;
  description: string;
  portraitAssetId: string;
}

export interface CharacterState {
  name: string;
  label: string;
  goal: string;
  prompt: string;
  transitions: string[];
  key_lines: string[];
  director_note?: string;
}

export interface Character {
  id: string;
  name: string;
  emoji?: string;
  role: string;
  personality?: string;
  speaking?: string;
  exampleDialogue?: string;
  gender?: string;
  voice?: string;
  age: string;
  nationality: string;
  firstMeetPointId: string;
  farewellPointId: string;
  portraitAssetId: string;
  infoLayers: CharacterInfoLayer[];
  background: string;
}

export type EventType =
  | '强制事件'
  | '普通事件'
  | '邂逅事件'
  | '旅行线索'
  | '购物事件'
  | '美食事件'
  | '告别事件';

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

export type RewardType = '旅行印记' | '纪念品' | '回忆碎片' | '服装' | '旅行勋章';

export interface Reward {
  id: string;
  name: string;
  type: RewardType;
  description: string;
  sourceEventId: string;
  clueGroupId: string;
  assetId: string;
}

export type AssetType = 'background' | 'character' | 'sticker' | 'souvenir' | 'ui' | 'cg' | 'music' | 'sfx';

export interface Asset {
  id: string;
  name: string;
  type: AssetType;
  url: string;
  description: string;
}

export type ConditionOperator = 'AND' | 'OR';

export interface ConditionNode {
  id: string;
  type: 'event' | 'item' | 'affection' | 'day' | 'time' | 'flag';
  eventId?: string;
  itemId?: string;
  characterId?: string;
  affectionOp?: '>=' | '<=' | '==' | '>' | '<';
  affectionValue?: number;
  dayOp?: '>=' | '<=' | '==' | '>' | '<';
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

export interface EventVariable {
  key: string;
  type: 'boolean' | 'string' | 'number';
  initialValue: boolean | string | number;
}

export interface ActionRuleCondition {
  source: 'slot' | 'room_variable' | 'event_variable';
  key: string;
  operator: string;
  value: boolean | string | number;
}

export interface ActionRuleEffect {
  type: 'set_variable' | 'unlock_scene';
  scope?: 'room' | 'event';
  key?: string;
  value?: boolean | string | number;
  targetSceneId?: string;
}

export interface ActionRule {
  id: string;
  allowedSpeakerIds?: string[];
  conditions: ActionRuleCondition[];
  effects: ActionRuleEffect[];
  once: boolean;
  clueLineEn?: string;
  clueLineZh?: string;
  successLineEn?: string;
  successLineZh?: string;
}

export type ElementType = 'narration' | 'dialogue' | 'monologue' | 'choice' | 'reward' | 'end_event' | 'system';
export type RewardSubType = '旅行印记' | '讯息' | '奖章' | '纪念品' | '解锁地点' | '解锁事件';

export interface AiNpcConfig {
  responseSchemaVersion: 'v1';
  knowledge?: string[];
  unknownFacts?: string[];
  forbiddenBehaviors?: string[];
  extractableSlots?: string[];
  allowedActionIds?: string[];
  actionHints?: { id: string; proposeWhen: string }[];
}

export function createAiNpcConfig(): AiNpcConfig {
  return {
    responseSchemaVersion: 'v1',
    knowledge: [],
    unknownFacts: [],
    forbiddenBehaviors: [],
    extractableSlots: [],
    allowedActionIds: [],
    actionHints: [],
  };
}

export interface SceneElement {
  id: string;
  element_id: string;
  element_name: string;
  type: ElementType;
  order: number;
  next_element_id?: string;
  next_scene_id: string;
  ai_prompt: string;
  speakerId: string;
  generateMode: 'preset' | 'ai';
  backgroundAssetId?: string;
  characterAssetIds?: string[];
  textEn: string;
  textZh: string;
  firstLineEn?: string;
  firstLineZh?: string;
  aiConfig?: AiNpcConfig;
  goal: string;
  mood: string;
  allowed_topics: string[];
  forbidden_topics: string[];
  min_turns: number;
  max_turns: number;
  completion_condition: string;
  stop_keywords: string[];
  example_dialogue?: string;
  states: CharacterState[];
  choiceOptions: { id: string; text: string; next_scene_id: string }[];
  choiceDotPositions: Record<string, { x: number; y: number }>;
  choiceMode?: 'branch' | 'menu';
  rewardType: RewardSubType;
  rewardName: string;
  rewardDesc: string;
  rewardIcon: string;
  rewardAssetId: string;
  showWhen?: ActionRuleCondition[];
  routeAction: 'next_event' | 'return_map' | 'ending';
  targetEventId: string;
}

export type SceneTransition = 'none' | 'fade' | 'fade-up' | 'slide-left' | 'zoom' | 'blur';

export const SCENE_TRANSITIONS: { value: SceneTransition; label: string; icon: string }[] = [
  { value: 'none', label: '无', icon: '○' },
  { value: 'fade', label: '淡入', icon: '◐' },
  { value: 'fade-up', label: '上浮淡入', icon: '↑' },
  { value: 'slide-left', label: '左滑入', icon: '←' },
  { value: 'zoom', label: '缩放弹入', icon: '◎' },
  { value: 'blur', label: '模糊转清', icon: '◌' },
];

export interface SceneBlockBranch {
  id: string;
  next_scene_id: string;
  weight: number;
}

export type BlockCompletionAction =
  | { type: 'hold' }
  | { type: 'next_block'; targetBlockId: string }
  | { type: 'choice_branch'; targetBlockId: string }
  | { type: 'random_branch'; targetBlockId: string }
  | { type: 'return_position' }
  | { type: 'leave_room' };

export interface SceneBlock {
  id: string;
  scene_id: string;
  scene_name: string;
  order: number;
  backgroundAssetId: string;
  musicAssetId: string;
  sfxAssetIds: string[];
  location: string;
  timeOfDay: string;
  weather: string;
  mood: string;
  characterAssetIds: string[];
  charPositions: Record<string, { x: number; y: number; s: number }>;
  transition: SceneTransition;
  elements: SceneElement[];
  branches: SceneBlockBranch[];
  positionVariantId?: string;
  completionAction?: BlockCompletionAction;
}

export type MainFlowNode =
  | { id: string; kind: 'block'; blockId: string; nextNodeId?: string }
  | { id: string; kind: 'room'; roomId: string; nextNodeId?: string };

export interface RoomDefinition {
  id: string;
  name: string;
  objectiveText?: string;
  entryPositionId?: string;
  variableDefinitions?: EventVariable[];
}

export interface RoomPosition {
  id: string;
  roomId: string;
  name: string;
  mapX: number;
  mapY: number;
  unlockConditions?: ActionRuleCondition[];
}

export interface PositionVariant {
  id: string;
  positionId: string;
  name: string;
  isDefault: boolean;
  conditions?: ActionRuleCondition[];
  entryBlockId?: string;
}

export interface RoomConnection {
  id: string;
  roomId: string;
  fromPositionId: string;
  fromDirection: 'left' | 'right' | 'up' | 'down';
  toPositionId: string;
  toDirection: 'left' | 'right' | 'up' | 'down';
  conditions?: ActionRuleCondition[];
}

export interface ScenePrompt {
  id: string;
  name: string;
  eventId: string;
  order: number;
  backgroundAssetId: string;
  characterAssetIds: string[];
  mood: string;
  aiPrompt: string;
  aiContext: string;
  narrationEn: string;
  narrationZh: string;
  defaultNextSceneId: string;
  branches: SceneBranch[];
  rewardIds: string[];
  sceneBlocks: SceneBlock[];
  schemaVersion?: number;
  rooms?: RoomDefinition[];
  positions?: RoomPosition[];
  variants?: PositionVariant[];
  connections?: RoomConnection[];
  mainFlowNodes?: MainFlowNode[];
  eventVariables?: EventVariable[];
  actionRules?: ActionRule[];
}

export type DictCategory =
  | '夏威夷语'
  | '美食饮品'
  | '地点地标'
  | '文化传统'
  | '冲浪海洋'
  | '历史人物'
  | '服饰工艺'
  | '自然生态'
  | '旅行用语';

export const DICT_CATEGORIES: { value: DictCategory; label: string; icon: string }[] = [
  { value: '夏威夷语', label: '夏威夷语', icon: 'A' },
  { value: '美食饮品', label: '美食饮品', icon: 'F' },
  { value: '地点地标', label: '地点地标', icon: 'P' },
  { value: '文化传统', label: '文化传统', icon: 'C' },
  { value: '冲浪海洋', label: '冲浪海洋', icon: 'S' },
  { value: '历史人物', label: '历史人物', icon: 'H' },
  { value: '服饰工艺', label: '服饰工艺', icon: 'D' },
  { value: '自然生态', label: '自然生态', icon: 'N' },
  { value: '旅行用语', label: '旅行用语', icon: 'T' },
];

export interface DictionaryEntry {
  id: string;
  word: string;
  translation: string;
  phonetic: string;
  audio: string;
  explanation: string;
  source: string;
  tags: string[];
  type: 'culture' | 'travel';
  category: DictCategory;
  npcIds: string[];
  bonusHint: string;
}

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

export interface EventRuntimeState {
  variables: Record<string, boolean | string | number>;
  triggeredActionIds: string[];
}

export type PageKey =
  | 'locations'
  | 'schedule'
  | 'events'
  | 'scenes'
  | 'characters'
  | 'rewards'
  | 'assets'
  | 'endings'
  | 'dictionary';

export interface ValidationError {
  type: 'error' | 'warning';
  category: string;
  message: string;
  ids: string[];
}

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
