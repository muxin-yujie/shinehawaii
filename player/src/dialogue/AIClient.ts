// AI Server client — proxy for DeepSeek API
declare const __SERVER_URL__: string;
const SERVER = typeof __SERVER_URL__ !== 'undefined' ? __SERVER_URL__ : 'http://localhost:3000';

export interface ChatRequest {
  charName: string; charRole: string; charBackground: string;
  charGender?: string; charPersonality?: string; charSpeaking?: string;
  charExample?: string; sceneContext: string; dialogueContext: string;
  completionCondition: string;
  stateGoals: { label: string; goal: string; prompt: string; key_lines?: string[]; director_note?: string }[];
  mood: string; allowedTopics: string[]; forbiddenTopics: string[];
  sceneExample?: string; currentState: string; statePrompt: string;
  remainingTurns: number;
  history: { role: string; en: string; zh: string }[];
  playerMessage: string;
  skipTranslation?: boolean;
}

export interface ChatResponse {
  en: string; zh: string; action_zh: string;
  stage_done: boolean; dialogue_end: boolean; phrase_done: boolean;
}

export async function chatAI(params: ChatRequest): Promise<ChatResponse> {
  const resp = await fetch(`${SERVER}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ error: `HTTP ${resp.status}` }));
    throw new Error(err.error || `AI server error: ${resp.status}`);
  }
  return resp.json();
}

export async function translateAI(text: string, context?: string): Promise<string> {
  const resp = await fetch(`${SERVER}/api/translate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, context }),
  });
  if (!resp.ok) return '';
  const data = await resp.json();
  return data.zh || '';
}
