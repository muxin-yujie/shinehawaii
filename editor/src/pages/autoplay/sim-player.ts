/**
 * 模拟玩家发言生成 —— JSON 格式输出,与 NPC 管线一致
 */
import { getApiConfig } from '../../data/ai-generate';
import type { Persona } from './personas';

export async function generatePlayerReply(
  persona: Persona,
  transcript: { role: 'player' | 'npc'; en: string }[],
  sceneContext: string,
): Promise<string> {
  // 沉默型:不花钱
  if (persona.canned?.length) {
    return persona.canned[Math.floor(Math.random() * persona.canned.length)];
  }

  const cfg = getApiConfig();
  if (!cfg) throw new Error('未配置 API(顶栏 ⚙️)');

  const hist = transcript
    .slice(-8)
    .map(t => `${t.role === 'player' ? 'You (player)' : 'NPC'}: ${t.en}`)
    .join('\n');

  const systemPrompt = [
    persona.systemPrompt,
    sceneContext ? `Scene background: ${sceneContext.slice(0, 400)}` : '',
    '',
    'Reply with EXACTLY this JSON and nothing else:',
    '{"reply": "<your spoken line in English>"}',
  ].filter(Boolean).join('\n');

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model: cfg.translationModel || cfg.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Conversation so far:\n${hist || '(The NPC will speak first.)'}\n\nYour next line:` },
        ],
        temperature: 0.7,
        max_tokens: 80,
      }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`模拟玩家 API ${res.status}`);
    const data = await res.json();
    const msg = data.choices?.[0]?.message;
    const raw: string = (msg?.content || msg?.reasoning_content || '').trim();
    if (!raw) throw new Error('模拟玩家返回空内容');

    // 解析 JSON,失败则尝试从文本中提取
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]);
        if (typeof parsed.reply === 'string' && parsed.reply.trim()) {
          let text = parsed.reply.trim();
          // 模型偶尔在台词后追加注释(//...)，截掉
          const slashIdx = text.indexOf('//');
          if (slashIdx > 0) text = text.slice(0, slashIdx).trim();
          return text.slice(0, 200);
        }
      } catch { /* fall through */ }
    }
    // 回退:JSON 解析失败或 reply 为空,从原始文本中提取可用内容
    let fallback = raw
      .replace(/^[""']+|[""']+$/g, '')  // 去外层引号
      .replace(/\{\s*"reply"\s*:\s*"/i, '')  // 剥 JSON 壳 {"reply": "
      .replace(/"\s*\}$/, '')  // 剥 JSON 尾 "}
      .split('\n')[0]  // 只取第一行
      .trim();
    // 截掉 // 注释
    const si = fallback.indexOf('//');
    if (si > 0) fallback = fallback.slice(0, si).trim();
    if (!fallback) throw new Error('模拟玩家返回空内容');
    return fallback.slice(0, 200);
  } catch (e: any) {
    if (e?.name === 'AbortError') throw new Error('模拟玩家请求超时');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
