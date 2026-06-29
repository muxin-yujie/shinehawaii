import type { Plugin, ViteDevServer } from 'vite';
import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';
import { ProxyAgent, fetch as undiciFetch } from 'undici';

function getProxyAgent(): ProxyAgent | null {
  const proxyUrl = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy;
  if (!proxyUrl) return null;
  try {
    return new ProxyAgent({ uri: proxyUrl });
  } catch { return null; }
}

function genId(): string {
  return Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

const EXT_MAP: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/flac': 'flac',
};

function parseDataUrl(dataUrl: string): { mime: string; ext: string; buffer: Buffer } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  const mime = match[1];
  const ext = EXT_MAP[mime] || mime.split('/')[1] || 'bin';
  return { mime, ext, buffer: Buffer.from(match[2], 'base64') };
}

export function assetMiddleware(): Plugin {
  let assetsDir: string;
  let pictureDir: string;
  let dataDir: string;

  return {
    name: 'vite-asset-middleware',
    configResolved(config) {
      assetsDir = path.resolve(config.root, 'public/assets');
      pictureDir = path.resolve(config.root, '../picture');
      dataDir = path.resolve(config.root, 'public/data');
    },
    configureServer(server: ViteDevServer) {
      if (!fs.existsSync(assetsDir)) {
        fs.mkdirSync(assetsDir, { recursive: true });
      }
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      const proxyAgent = getProxyAgent();
      if (proxyAgent) {
        console.log('[vite-asset] 代理已启用:', process.env.HTTPS_PROXY || process.env.HTTP_PROXY);
      }

      // serve parent picture/ dir at /picture/
      server.middlewares.use('/picture/', (req, res, next) => {
        const url = new URL(req.url || '/', 'http://localhost');
        const filePath = path.join(pictureDir, url.pathname.replace(/^\/picture\//, ''));
        if (!filePath.startsWith(pictureDir)) {
          res.statusCode = 403;
          res.end('Forbidden');
          return;
        }
        if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
          const ext = path.extname(filePath).toLowerCase();
          const mimeTypes: Record<string, string> = {
            '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
            '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml',
            '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.flac': 'audio/flac',
          };
          res.setHeader('Content-Type', mimeTypes[ext] || 'application/octet-stream');
          res.setHeader('Cache-Control', 'no-cache');
          fs.createReadStream(filePath).pipe(res);
        } else {
          next();
        }
      });

      // POST /api/asset/save
      server.middlewares.use('/api/asset/save', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end('Method not allowed');
          return;
        }
        let body = '';
        req.on('data', (chunk: Buffer) => (body += chunk.toString()));
        req.on('end', () => {
          try {
            const { name, dataUrl } = JSON.parse(body);
            if (!dataUrl) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'Missing dataUrl' }));
              return;
            }
            const parsed = parseDataUrl(dataUrl);
            if (!parsed) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'Invalid data URL' }));
              return;
            }
            const safeName = (name || 'asset').replace(/[\s\\/:*?"<>|]+/g, '_').slice(0, 40);
            const fileName = `${safeName}_${genId()}.${parsed.ext}`;
            const filePath = path.join(assetsDir, fileName);
            fs.writeFileSync(filePath, parsed.buffer);
            const url = `/assets/${fileName}`;
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ url, fileName }));
          } catch (e: any) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: e.message }));
          }
        });
      });

      // POST /api/asset/remove-bg — 调用 Python rembg 抠图
      server.middlewares.use('/api/asset/remove-bg', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end('Method not allowed');
          return;
        }
        let body = '';
        req.on('data', (chunk: Buffer) => (body += chunk.toString()));
        req.on('end', () => {
          try {
            const { url } = JSON.parse(body);
            if (!url) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'Missing url' }));
              return;
            }
            const inPath = path.join(assetsDir, url.replace(/^\/assets\//, ''));
            if (!fs.existsSync(inPath)) {
              res.statusCode = 404;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'File not found: ' + inPath }));
              return;
            }
            const outName = 'nobg_' + genId() + '.png';
            const outPath = path.join(assetsDir, outName);
            const script = path.resolve(assetsDir, '../../remove_bg.py');
            execSync(`python "${script}" "${inPath}"`, { cwd: path.dirname(script), timeout: 60000 });
            // rembg output: public/assets/out/<stem>.png
            const rembgOut = path.join(assetsDir, 'out', path.basename(inPath, path.extname(inPath)) + '.png');
            if (fs.existsSync(rembgOut)) {
              fs.copyFileSync(rembgOut, outPath);
              fs.unlinkSync(rembgOut);
            } else {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'rembg did not produce output at ' + rembgOut }));
              return;
            }
            const outUrl = `/assets/${outName}`;
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ url: outUrl }));
          } catch (e: any) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: e.message }));
          }
        });
      });

      // POST /api/ai-proxy — proxy AI requests to avoid CORS (supports streaming)
      server.middlewares.use('/api/ai-proxy', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end('Method not allowed');
          return;
        }
        const targetUrl = req.headers['x-ai-endpoint'] as string;
        const apiKey = req.headers['x-ai-key'] as string;
        if (!targetUrl) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Missing x-ai-endpoint header' }));
          return;
        }
        let body = '';
        req.on('data', (chunk: Buffer) => (body += chunk.toString()));
        req.on('end', async () => {
          try {
            const headers: Record<string, string> = { 'Content-Type': 'application/json' };
            if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;
            const fetcher = proxyAgent ? undiciFetch : fetch;
            const aiRes = await fetcher(targetUrl, {
              method: 'POST',
              headers,
              body,
              signal: AbortSignal.timeout(120000),
              ...(proxyAgent ? { dispatcher: proxyAgent } as any : {}),
            });
            res.statusCode = aiRes.status;
            const ct = aiRes.headers.get('content-type') || 'application/json';
            res.setHeader('Content-Type', ct);
            if (aiRes.body && ct.includes('text/event-stream')) {
              // streaming SSE response — pipe directly
              const reader = aiRes.body.getReader();
              res.setHeader('Transfer-Encoding', 'chunked');
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                res.write(value);
              }
              res.end();
            } else {
              const text = await aiRes.text();
              res.end(text);
            }
          } catch (e: any) {
            if (!res.headersSent) {
              res.statusCode = 502;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: `代理请求失败: ${e.message}` }));
            } else {
              res.end();
            }
          }
        });
      });

      // POST /api/asset/delete
      server.middlewares.use('/api/asset/delete', (req, res) => {
        if (req.method !== 'POST' && req.method !== 'DELETE') {
          res.statusCode = 405;
          res.end('Method not allowed');
          return;
        }
        let body = '';
        req.on('data', (chunk: Buffer) => (body += chunk.toString()));
        req.on('end', () => {
          try {
            const { url } = JSON.parse(body);
            const fileName = (url || '').replace(/^\/assets\//, '');
            if (!fileName || fileName.includes('..') || fileName.includes('\\')) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'Invalid path' }));
              return;
            }
            const filePath = path.join(assetsDir, fileName);
            if (fs.existsSync(filePath)) {
              fs.unlinkSync(filePath);
            }
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: true }));
          } catch (e: any) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: e.message }));
          }
        });
      });

      // POST /api/data/save — 保存游戏数据到本地文件
      server.middlewares.use('/api/data/save', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end('Method not allowed');
          return;
        }
        let body = '';
        req.on('data', (chunk: Buffer) => (body += chunk.toString()));
        req.on('end', () => {
          try {
            const { projectId, data } = JSON.parse(body);
            if (!projectId || !data) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'Missing projectId or data' }));
              return;
            }
            const safeId = projectId.replace(/[<>:"/\\|?*]/g, '_');
            const filePath = path.join(dataDir, `${safeId}.json`);
            fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
            // 同时写入 default.json，Player 启动时自动读取
            const defaultPath = path.join(dataDir, 'default.json');
            if (safeId !== 'default') {
              fs.writeFileSync(defaultPath, JSON.stringify(data, null, 2), 'utf-8');
            }
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: true, file: `${safeId}.json` }));
          } catch (e: any) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: e.message }));
          }
        });
      });

      // GET /api/data/load?projectId=xxx — 从本地文件加载游戏数据
      server.middlewares.use('/api/data/load', (req, res) => {
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.end('Method not allowed');
          return;
        }
        const url = new URL(req.url || '/', 'http://localhost');
        const projectId = url.searchParams.get('projectId');
        if (!projectId) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Missing projectId' }));
          return;
        }
        const safeId = projectId.replace(/[<>:"/\\|?*]/g, '_');
        const filePath = path.join(dataDir, `${safeId}.json`);
        if (!fs.existsSync(filePath)) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'File not found' }));
          return;
        }
        try {
          const raw = fs.readFileSync(filePath, 'utf-8');
          const data = JSON.parse(raw);
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ data }));
        } catch (e: any) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: e.message }));
        }
      });

      // GET /api/data/list — 列出所有本地存档
      server.middlewares.use('/api/data/list', (req, res) => {
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.end('Method not allowed');
          return;
        }
        try {
          const files = fs.readdirSync(dataDir).filter(f => f.endsWith('.json'));
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ files }));
        } catch (e: any) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: e.message }));
        }
      });

      // GET /api/dict/audio?url=xxx — 代理音频文件，本地缓存
      const dictAudioDir = path.resolve(dataDir, '../dict_audio');
      if (!fs.existsSync(dictAudioDir)) fs.mkdirSync(dictAudioDir, { recursive: true });

      server.middlewares.use('/api/dict/audio', async (req, res) => {
        const url = new URL(req.url || '/', 'http://localhost');
        const audioUrl = url.searchParams.get('url');
        if (!audioUrl) { res.statusCode = 400; res.end('Missing url'); return; }
        const cacheKey = audioUrl.split('/').pop()?.replace(/[^a-zA-Z0-9._-]/g, '_') || 'audio';
        const cacheFile = path.join(dictAudioDir, cacheKey);
        if (fs.existsSync(cacheFile)) {
          res.setHeader('Content-Type', 'audio/mpeg');
          res.setHeader('Cache-Control', 'max-age=86400');
          fs.createReadStream(cacheFile).pipe(res);
          return;
        }
        try {
          const proxyAgent = getProxyAgent();
          const fetcher = proxyAgent ? undiciFetch : fetch;
          const audioRes = await fetcher(audioUrl, {
            signal: AbortSignal.timeout(15000),
            ...(proxyAgent ? { dispatcher: proxyAgent } as any : {}),
          });
          if (!audioRes.ok) { res.statusCode = 502; res.end('Audio fetch failed'); return; }
          const buf = Buffer.from(await audioRes.arrayBuffer());
          fs.writeFileSync(cacheFile, buf);
          res.setHeader('Content-Type', 'audio/mpeg');
          res.setHeader('Cache-Control', 'max-age=86400');
          res.end(buf);
        } catch (e: any) {
          res.statusCode = 502; res.end(e.message);
        }
      });

      // GET /api/dict/lookup?word=xxx — 查词典，代理到 Free Dictionary API，本地缓存
      const dictCacheDir = path.resolve(dataDir, '../dict_cache');
      if (!fs.existsSync(dictCacheDir)) fs.mkdirSync(dictCacheDir, { recursive: true });

      server.middlewares.use('/api/dict/lookup', async (req, res) => {
        if (req.method !== 'GET') {
          res.statusCode = 405; res.end('Method not allowed'); return;
        }
        const url = new URL(req.url || '/', 'http://localhost');
        const word = url.searchParams.get('word');
        if (!word || word.length > 80) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Missing or invalid word' }));
          return;
        }
        const safe = word.replace(/[<>:"/\\|?*]/g, '_').slice(0, 60);
        const cacheFile = path.join(dictCacheDir, `${safe.toLowerCase()}.json`);

        // 缓存命中
        if (fs.existsSync(cacheFile)) {
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('X-Dict-Cache', 'hit');
          res.end(fs.readFileSync(cacheFile, 'utf-8'));
          return;
        }

        // 查 Free Dictionary API
        try {
          const proxyAgent = getProxyAgent();
          const fetcher = proxyAgent ? undiciFetch : fetch;
          const dictRes = await fetcher(
            `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
            { signal: AbortSignal.timeout(10000), ...(proxyAgent ? { dispatcher: proxyAgent } as any : {}) }
          );
          if (!dictRes.ok) {
            res.statusCode = dictRes.status === 404 ? 404 : 502;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: dictRes.status === 404 ? 'Word not found' : `Upstream error: ${dictRes.status}` }));
            return;
          }
          const raw: any = await dictRes.json();
          const entry = raw?.[0];
          const phonetics = entry?.phonetics || [];
          const audioUrl = phonetics.find((p: any) => p.audio)?.audio || '';
          const result = {
            word: entry?.word || word,
            phonetic: entry?.phonetic || phonetics.find((p: any) => p.text)?.text || '',
            audio: audioUrl,
            meanings: (entry?.meanings || []).map((m: any) => ({
              partOfSpeech: m.partOfSpeech,
              definitions: (m.definitions || []).slice(0, 3).map((d: any) => ({
                definition: d.definition,
                example: d.example || '',
              })),
            })),
          };
          fs.writeFileSync(cacheFile, JSON.stringify(result, null, 2), 'utf-8');
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('X-Dict-Cache', 'miss');
          res.end(JSON.stringify(result));
        } catch (e: any) {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: e.message || 'Dictionary lookup failed' }));
        }
      });
    },
  };
}
