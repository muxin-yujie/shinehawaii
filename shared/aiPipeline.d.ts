/**
 * Type declarations for shared/aiPipeline.js
 */

export class AiError extends Error {
  code: string;
  status?: number;
  constructor(code: string, message: string, status?: number);
}

export const NPC_LANGUAGE_RULES: string;

export function buildOutputContract(hasAiConfig: boolean): string;

export function parseNpcContent(content: string): {
  replyEn: string;
  actionZh: string;
  phrase_done: boolean;
  dialogue_end: boolean;
  mood: string;
  replyClean: string;
  slots: Record<string, string>;
  proposed_action: string | null;
};

export function buildPlanSystemPrompt(charName: string, charLines: string): string;

export function buildPlanUserPrompt(
  goal: string,
  approach: string,
  keyLine: string,
  directorNote: string,
  historySummary: string,
  playerMessage: string
): string;

export function resolvePhraseDone(
  replyEn: string,
  currentStateInfo: { key_lines?: string[] } | null,
  phraseJsonRaw: boolean
): {
  phrase_done: boolean;
  phraseKeywordHit: boolean;
  phraseScore: number;
  phrase_reason: string;
};

export function cleanReplyMarkers(
  replyEn: string,
  canEnd: boolean,
  dialogue_end: boolean
): {
  replyEn: string;
  dialogue_end: boolean;
};

interface AiPipelineParams {
  charName: string;
  charRole: string;
  charBackground: string;
  charGender?: string;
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
    key_lines?: string[];
    director_note?: string;
  }>;
  mood: string;
  allowedTopics: string[];
  forbiddenTopics: string[];
  sceneExample?: string;
  currentState: string;
  statePrompt: string;
  remainingTurns: number;
  history: Array<{ role: string; en: string; zh: string }>;
  playerMessage: string;
  skipTranslation?: boolean;
  aiConfig?: {
    responseSchemaVersion?: string;
    knowledge?: string[];
    unknownFacts?: string[];
    forbiddenBehaviors?: string[];
    extractableSlots?: string[];
    allowedActionIds?: string[];
    actionHints?: Array<{ id: string; proposeWhen: string }>;
  } | null;
}

interface AiPipelineReply {
  en: string;
  tts_text: string;
  zh: string;
  action_zh: string;
  mood: string;
  stage_done: boolean;
  dialogue_end: boolean;
  phrase_done: boolean;
  phrase_json_raw: boolean;
  phrase_keyword_hit: boolean;
  phrase_score: number;
  slots: Record<string, string>;
  proposed_action: string | null;
}

interface AiPipelineConfig {
  endpoint: string;
  apiKey: string;
  model: string;
  planningModel?: string;
  translationModel?: string;
}

interface FetchImplOptions {
  method: string;
  headers: Record<string, string>;
  body: string;
}

export function createAiPipeline(deps: {
  getConfig(): AiPipelineConfig;
  fetchImpl(url: string, options: FetchImplOptions): Promise<{ ok: boolean; status: number; json(): any; text(): Promise<string> }>;
  languageRules?: string;
  planSystemPrompt?: (charName: string, charLines: string) => string;
  outputContractInSystem?: boolean;
}): {
  generateNpcReply(params: AiPipelineParams): Promise<AiPipelineReply>;
  translateText(text: string, context?: string): Promise<string>;
};
