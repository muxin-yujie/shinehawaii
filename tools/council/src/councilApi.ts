// councilApi.ts — 圆桌 API 客户端 (自动重试)

export interface CouncilMessage {
  role: 'user' | 'secretary' | 'architect' | 'engineer';
  content: string;
}

export interface UploadedFile {
  name: string;
  content: string;
  size: number;
}

export interface CouncilResponse {
  messages: CouncilMessage[];
}

const BASE = '/api/council';

/** 带自动重试的 fetch */
async function fetchWithRetry(url: string, body: unknown, retries = 2): Promise<Response> {
  let lastErr: Error | null = null;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(90000),
      });
      // 5xx 和 429 才重试，4xx 直接抛
      if (res.ok) return res;
      if (res.status < 500 && res.status !== 429) {
        const text = await res.text().catch(() => '');
        throw new Error(`${res.status}: ${text.slice(0, 200)}`);
      }
      lastErr = new Error(`${res.status}`);
    } catch (e: any) {
      lastErr = e;
      // 网络错误才重试，业务错误直接抛
      if (e.message && !e.message.startsWith('5') && !e.message.includes('Failed to fetch') && !e.message.includes('NetworkError') && e.name !== 'AbortError') {
        throw e;
      }
    }
    if (i < retries) {
      await new Promise(r => setTimeout(r, 1000 * (i + 1))); // 1s, 2s 退避
    }
  }
  throw lastErr || new Error('请求失败，已重试');
}

/** 发送议题到圆桌，返回所有/指定角色的回复 */
export async function sendToCouncil(params: {
  topic: string;
  history: CouncilMessage[];
  files?: UploadedFile[];
  targetRole?: string;
}): Promise<CouncilResponse> {
  const res = await fetchWithRetry(BASE, {
    topic: params.topic,
    history: params.history,
    files: params.files?.map(f => ({ name: f.name, content: f.content })),
    targetRole: params.targetRole,
  });
  return res.json();
}

/** 从 File 对象读取文本 */
export function readFileAsText(file: File): Promise<UploadedFile> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name, content: reader.result as string, size: file.size });
    reader.onerror = () => reject(new Error(`无法读取: ${file.name}`));
    reader.readAsText(file);
  });
}
