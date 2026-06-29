/**
 * Language Tour AI Server
 * 本地跑：node index.js
 * DeepSeek API Key 从环境变量读取，不暴露给前端
 */
import 'dotenv/config';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { serve } from '@hono/node-server';
import { generateNpcReply, translateText } from './ai.js';
import councilRoutes from './routes/council.routes.js';
import { createReadStream, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const AUDIO_CACHE_DIR = join(__dirname, '..', 'editor', 'public', 'dict_audio');

// 确保缓存目录存在
if (!existsSync(AUDIO_CACHE_DIR)) mkdirSync(AUDIO_CACHE_DIR, { recursive: true });

const app = new Hono();

app.use('/api/*', cors());

// GET /api/dict/audio — 音频代理+本地缓存（三级降级）
// ?url=  指定外部音频URL
// ?word= 单词名（自动选最优源）
app.get('/api/dict/audio', async (c) => {
  const extUrl = c.req.query('url');
  const word = c.req.query('word');

  const safeName = (w) => w.toLowerCase().replace(/[^a-z0-9-]/g, '_');

  // 有指定 URL → 直接下载
  if (extUrl) {
    const fetchUrl = decodeURIComponent(extUrl);
    const parts = fetchUrl.split('/');
    const cacheKey = parts[parts.length - 1] || 'unknown.mp3';
    const cachePath = join(AUDIO_CACHE_DIR, cacheKey);
    if (existsSync(cachePath)) {
      c.header('Content-Type', 'audio/mpeg');
      c.header('Cache-Control', 'public, max-age=31536000, immutable');
      c.header('X-Cache', 'HIT');
      return c.body(createReadStream(cachePath));
    }
    return downloadAndCache(c, fetchUrl, cachePath);
  }

  // 只有单词名 → 先查外部源，最后用 Edge TTS 生成
  if (!word) return c.json({ error: 'missing url or word' }, 400);

  const key = safeName(word);
  const sources = [
    // ① dictionaryapi.dev（真人发音，最标准）
    { url: `https://api.dictionaryapi.dev/media/pronunciations/en/${encodeURIComponent(word.toLowerCase())}-us.mp3`, suffix: 'us' },
    { url: `https://api.dictionaryapi.dev/media/pronunciations/en/${encodeURIComponent(word.toLowerCase())}-uk.mp3`, suffix: 'uk' },
    { url: `https://api.dictionaryapi.dev/media/pronunciations/en/${encodeURIComponent(word.toLowerCase())}-au.mp3`, suffix: 'au' },
  ];

  for (const src of sources) {
    const cachePath = join(AUDIO_CACHE_DIR, `${key}-${src.suffix}.mp3`);
    if (existsSync(cachePath)) {
      c.header('Content-Type', 'audio/mpeg');
      c.header('Cache-Control', 'public, max-age=31536000, immutable');
      c.header('X-Cache', 'HIT');
      return c.body(createReadStream(cachePath));
    }
  }

  // 全部未缓存 → 串行尝试下载（先到先得）
  for (const src of sources) {
    const cachePath = join(AUDIO_CACHE_DIR, `${key}-${src.suffix}.mp3`);
    const result = await tryDownload(c, src.url, cachePath);
    if (result) return result;
  }

  // ③ 所有外部源都失败 → Azure TTS 生成（F0 免费层 5M 字符/月）
  const azurePath = join(AUDIO_CACHE_DIR, `${key}-azure.mp3`);
  if (existsSync(azurePath)) {
    console.log(`  🎵 已缓存 Azure TTS: ${word}`);
    c.header('Content-Type', 'audio/mpeg');
    c.header('Cache-Control', 'public, max-age=31536000, immutable');
    c.header('X-Cache', 'HIT');
    c.header('X-Source', 'azure-tts');
    return c.body(createReadStream(azurePath));
  }

  if (process.env.AZURE_SPEECH_KEY) {
    try {
      const { synthesize } = await import('./azure-tts.js');
      console.log(`  🎤 Azure TTS 生成: "${word}"`);
      const audio = await synthesize(word);
      writeFileSync(azurePath, audio);
      console.log(`  ✅ Azure TTS 已缓存: ${key}-azure.mp3 (${audio.length}B)`);

      c.header('Content-Type', 'audio/mpeg');
      c.header('Cache-Control', 'public, max-age=31536000, immutable');
      c.header('X-Cache', 'MISS');
      c.header('X-Source', 'azure-tts');
      return c.body(audio);
    } catch (ttsErr) {
      console.error(`  ❌ Azure TTS 失败: ${word}`, ttsErr.message);
    }
  }

  console.warn(`⚠️ [audio] 所有源均失败: ${word}`);
  return c.json({ error: 'all sources failed' }, 502);
});

// 下载+缓存+返回
async function downloadAndCache(c, fetchUrl, cachePath) {
  return tryDownload(c, fetchUrl, cachePath) ||
    c.json({ error: 'download failed' }, 502);
}

async function tryDownload(c, fetchUrl, cachePath) {
  try {
    console.log(`📥 [audio] ${fetchUrl.slice(0, 70)}...`);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(fetchUrl, { signal: controller.signal });
    clearTimeout(timeout);

    if (!res.ok || !res.headers.get('content-type')?.includes('audio')) {
      console.warn(`  ⚠️ 不可用 (${res.status})`);
      return null;
    }

    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length < 500) { console.warn(`  ⚠️ 文件太小 (${buffer.length}B)`); return null; }

    writeFileSync(cachePath, buffer);
    const fname = cachePath.split('/').pop() || cachePath.split('\\').pop();
    console.log(`  ✅ 已缓存: ${fname} (${buffer.length}B)`);

    c.header('Content-Type', 'audio/mpeg');
    c.header('Cache-Control', 'public, max-age=31536000, immutable');
    c.header('X-Cache', 'MISS');
    return c.body(buffer);
  } catch (err) {
    console.warn(`  ❌ ${err.message}`);
    return null;
  }
}

// POST /api/chat — NPC 对话生成
app.post('/api/chat', async (c) => {
  try {
    const params = await c.req.json();

    // 校验必填字段
    if (!params.playerMessage) {
      return c.json({ error: 'missing playerMessage' }, 400);
    }
    if (!params.charName) {
      return c.json({ error: 'missing charName' }, 400);
    }

    console.log(`🔮 ${params.charName} | State: ${params.currentState || '(none)'} | "${params.playerMessage.slice(0, 60)}"`);

    const reply = await generateNpcReply({
      charName: params.charName,
      charRole: params.charRole || '',
      charBackground: params.charBackground || '',
      charGender: params.charGender || '',
      charPersonality: params.charPersonality || '',
      charSpeaking: params.charSpeaking || '',
      charExample: params.charExample || '',
      sceneContext: params.sceneContext || '',
      dialogueContext: params.dialogueContext || '',
      completionCondition: params.completionCondition || '',
      stateGoals: params.stateGoals || [],
      mood: params.mood || '',
      allowedTopics: params.allowedTopics || [],
      forbiddenTopics: params.forbiddenTopics || [],
      sceneExample: params.sceneExample || '',
      currentState: params.currentState || '',
      statePrompt: params.statePrompt || '',
      remainingTurns: params.remainingTurns || 99,
      history: params.history || [],
      playerMessage: params.playerMessage,
      skipTranslation: params.skipTranslation || false,
      aiConfig: params.aiConfig || null,
    });

    console.log(`✅ ${params.charName}: "${reply.en.slice(0, 60)}${reply.en.length > 60 ? '…' : ''}"`);
    if (reply.slots && Object.keys(reply.slots).length > 0) console.log(`🎰 SLOTS:`, JSON.stringify(reply.slots));
    if (reply.proposed_action) console.log(`🎯 GAME_ACTION:`, reply.proposed_action);

    return c.json({
      en: reply.en,
      zh: reply.zh,
      action_zh: reply.action_zh,
      mood: reply.mood || 'friendly',
      tts_text: reply.tts_text || reply.en,
      stage_done: reply.stage_done,
      dialogue_end: reply.dialogue_end,
      phrase_done: reply.phrase_done,
      slots: reply.slots || {},
      proposed_action: reply.proposed_action || null,
    });
  } catch (err) {
    console.error('❌ /api/chat error:', err.message);
    if (err.name === 'AiError') {
      return c.json({ error: err.message, code: err.code }, 500);
    }
    return c.json({ error: err.message || 'unknown error' }, 500);
  }
});

// POST /api/translate — 翻译（可选，一般已经在 chat 里一起做了）
app.post('/api/translate', async (c) => {
  try {
    const { text, context } = await c.req.json();
    if (!text) return c.json({ error: 'missing text' }, 400);
    const zh = await translateText(text, context || '');
    return c.json({ zh });
  } catch (err) {
    console.error('❌ /api/translate error:', err.message);
    return c.json({ error: err.message }, 500);
  }
});

// POST /api/tts — NPC 对话语音合成
app.post('/api/tts', async (c) => {
  try {
    const { text, voice, mood } = await c.req.json();
    if (!text) return c.json({ error: 'missing text' }, 400);

    const voiceName = voice || 'en-US-JennyNeural';
    console.log(`🎤 TTS: "${text.slice(0, 40)}..." → ${voiceName} [${mood || 'neutral'}]`);

    const { synthesize } = await import('./azure-tts.js');
    const audio = await synthesize(text, voiceName, mood);

    c.header('Content-Type', 'audio/mpeg');
    c.header('Cache-Control', 'public, max-age=3600');
    return c.body(audio);
  } catch (err) {
    console.error('❌ /api/tts error:', err.message);
    return c.json({ error: err.message }, 500);
  }
});

// GET /api/stt/token — 浏览器语音识别临时令牌
app.get('/api/stt/token', async (c) => {
  const key = process.env.AZURE_SPEECH_KEY;
  const region = process.env.AZURE_SPEECH_REGION || 'eastasia';
  if (!key) return c.json({ error: 'missing AZURE_SPEECH_KEY' }, 500);
  try {
    const r = await fetch(`https://${region}.api.cognitive.microsoft.com/sts/v1.0/issueToken`, {
      method: 'POST',
      headers: { 'Ocp-Apim-Subscription-Key': key },
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error(`token ${r.status}`);
    const token = await r.text();
    c.header('Cache-Control', 'max-age=500');
    return c.json({ token, region });
  } catch (err) {
    return c.json({ error: err.message }, 502);
  }
});

// GET /api/health — 健康检查
app.route('/api/council', councilRoutes);
app.get('/api/health', (c) => c.json({ status: 'ok' }));

// 启动
const PORT = process.env.PORT || 3000;
serve({ fetch: app.fetch, port: Number(PORT) }, (info) => {
  console.log(`🌺 Language Tour AI Server running on http://localhost:${info.port}`);
  console.log(`   DeepSeek endpoint: ${process.env.DEEPSEEK_ENDPOINT || 'https://api.deepseek.com/v1/chat/completions'}`);
});
