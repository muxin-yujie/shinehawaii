/**
 * server/ai.js
 * ──────────────────────────────────────────────────────────────────────────
 * 服务器端 AI 对话生成 — process.env 读配置 + node:https 发请求。
 * 核心管线在 shared/aiPipeline.js，这里只提供 I/O 原语。
 */

import { createAiPipeline, AiError } from '../shared/aiPipeline.js';

// ═══════════════════════════ Config (env) ═══════════════════════════

function getApiConfig() {
  const endpoint = process.env.DEEPSEEK_ENDPOINT || 'https://api.deepseek.com/v1/chat/completions';
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new AiError('no_config', '请设置环境变量 DEEPSEEK_API_KEY');
  const model = process.env.DEEPSEEK_MODEL || 'deepseek-v4-flash';
  const planningModel = process.env.DEEPSEEK_PLANNING_MODEL || model;
  const translationModel = process.env.DEEPSEEK_TRANSLATION_MODEL || model;
  return { endpoint, apiKey, model, planningModel, translationModel };
}

// ═══════════════════════════ HTTP (node:https) ═══════════════════════════

import https from 'node:https';
import http from 'node:http';

const DEFAULT_TIMEOUT = 60000;

function nodeFetch(url, options) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const mod = u.protocol === 'https:' ? https : http;
    const body = options.body || '';
    const headers = options.headers || {};

    const req = mod.request({
      hostname: u.hostname, port: u.port, path: u.pathname + u.search,
      method: options.method || 'POST',
      headers: { ...headers, 'Content-Length': Buffer.byteLength(body) },
      timeout: DEFAULT_TIMEOUT,
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({
          ok: res.statusCode >= 200 && res.statusCode < 300,
          status: res.statusCode,
          json: () => JSON.parse(data),
          text: () => Promise.resolve(data),
          headers: res.headers,
        });
      });
    });
    req.on('error', (err) => reject(err));
    req.on('timeout', () => { req.destroy(); reject(new AiError('timeout', `请求超时`)); });
    req.write(body);
    req.end();
  });
}

// ═══════════════════════════ Wire up ═══════════════════════════

const { generateNpcReply, translateText } = createAiPipeline({
  getConfig: getApiConfig,
  fetchImpl: nodeFetch,
});

export { generateNpcReply, translateText, AiError };
