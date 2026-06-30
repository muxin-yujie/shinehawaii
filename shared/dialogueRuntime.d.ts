/**
 * core/dialogueRuntime.d.ts
 * 为同目录的 dialogueRuntime.js 提供类型声明。
 * editor(TypeScript) import 那个 .js 时,TS 会自动用这份声明,不必开 allowJs。
 */
import type { Character, SceneElement } from '../editor/src/data/types';

/** 对话队列里的单个气泡 */
export interface QueueItem {
  type: 'npc' | 'player' | 'narration' | 'npc_action';
  en: string;
  zh: string;
  speaker?: string;
  kind?: string;
}

/** transport 返回的 NPC 回复(editor 侧 generateNpcReply / 服务器 /api/chat 的返回结构) */
export interface NpcReply {
  en: string;
  zh: string;
  tts_text?: string;
  action_zh?: string;
  mood?: string;
  phrase_done?: boolean;
  dialogue_end?: boolean;
  stage_done?: boolean;
  slots?: Record<string, string>;
  proposed_action?: string | null;
  phrase_json_raw?: boolean;
  phrase_keyword_hit?: boolean;
  phrase_score?: number;
}

/** 引擎发给 transport 的入参(字段较多,这里给宽松签名;关键字段已列出) */
export interface TransportParams {
  charName: string;
  charRole: string;
  charBackground: string;
  charGender: string;
  charPersonality?: string;
  charSpeaking?: string;
  charExample?: string;
  sceneContext: string;
  dialogueContext: string;
  completionCondition: string;
  stateGoals: Array<{
    label: string;
    goal: string;
    prompt: string;
    key_lines: string[];
    director_note: string;
  }>;
  mood: string;
  allowedTopics: string[];
  forbiddenTopics: string[];
  sceneExample: string;
  currentState: string;
  statePrompt: string;
  remainingTurns: number;
  history: Array<{ role: string; en: string; zh: string }>;
  playerMessage: string;
  aiConfig?: import('../editor/src/data/types').AiNpcConfig | null;
  skipTranslation?: boolean;
}

/** 注入的传输层:editor 注入直连 generateNpcReply,player 注入 POST 服务器 */
export type Transport = (params: TransportParams) => Promise<NpcReply>;

export interface DialogueRuntimeConfig {
  transport: Transport;
  sceneContext: string;
  characters: Character[];
  /** 内部状态变更后被调用,宿主据此重渲染 */
  onChange?: () => void;
}

export interface DialogueRuntimeState {
  queue: QueueItem[];
  idx: number;
  line: QueueItem | null;
  loading: boolean;
}

export type StructuredDebugReason =
  | 'passed'
  | 'no_rules'
  | 'no_action'
  | 'not_allowed'
  | 'rule_missing'
  | 'already_triggered'
  | 'speaker_not_allowed'
  | 'condition_failed';

export interface StructuredDebugEvent {
  kind: 'structured_dialogue';
  phase: 'send' | 'genFirstLine';
  speakerId?: string;
  speakerName?: string;
  playerMessage?: string;
  rawSlots: Record<string, string>;
  filteredSlots: Record<string, string>;
  proposedAction: string | null;
  actionAccepted: boolean;
  actionReason: StructuredDebugReason;
  failedCondition?: {
    key?: string;
    operator?: string;
    value?: any;
  } | null;
  clueLineEn?: string | null;
  clueLineZh?: string | null;
  successLineEn?: string | null;
  successLineZh?: string | null;
  roomVariablePatch?: Record<string, any>;
  eventVariablePatch?: Record<string, any>;
}

export interface DialogueRuntime {
  send(
    text: string,
    elem: SceneElement,
    stateIdx: number,
    turnCount: number,
    onTurnComplete?: () => void,
    onDialogueEnd?: () => void,
    onPhraseDone?: () => void,
  ): Promise<void>;
  genFirstLine(
    elem: SceneElement,
    onDialogueEnd?: () => void,
    onPhraseDone?: () => void,
  ): Promise<void>;
  advance(): void;
  reset(): void;
  show(items: QueueItem[]): void;
  /** 宿主每次渲染调用,保持 sceneContext/characters 为最新值 */
  setContext(sceneContext: string, characters: Character[]): void;
  getState(): DialogueRuntimeState;
  getInput(): string;
  setInput(v: string): void;
  /** 注入事件规则和变量初始值（编辑器预览 / player 都要在进入场景时调用） */
  setEventState(rules: Array<any>, state: { variables: Record<string, any>; roomVariables?: Record<string, any>; triggeredActionIds: string[] }): void;
  /** 读取当前事件运行时状态 */
  getEventState(): { variables: Record<string, any>; roomVariables?: Record<string, any>; triggeredActionIds: string[] };
  /** 事件状态变更回调 */
  setOnEventStateChange(cb: (state: { variables: Record<string, any>; triggeredActionIds: string[] }) => void): void;
  /** action 通过后的回调（含 unlockSceneId + variablePatch） */
  setOnActionApplied(cb: (result: {
    actionId: string;
    updatedState: any;
    unlockSceneId?: string;
    clueLineEn?: string | null;
    clueLineZh?: string | null;
    roomVariablePatch?: Record<string, any>;
    eventVariablePatch?: Record<string, any>;
  }) => void): void;
  /** AI 结构化对话调试事件 */
  setOnStructuredDebug(cb: (event: StructuredDebugEvent) => void): void;
  /** 返回对话历史数组（每次返回同一引用） */
  history(): QueueItem[];
}

export function createDialogueRuntime(config: DialogueRuntimeConfig): DialogueRuntime;

/** 以下两个纯函数也从本模块导出,供 SceneDirector 渲染时直接使用 */
export function splitDialogueText(en: string, zh: string): Array<{ en: string; zh: string }>;
export function stripStars(text: string): string;
