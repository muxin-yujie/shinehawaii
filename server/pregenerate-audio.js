/**
 * 批量预生成缺失的词典音频（Azure TTS）
 * 用法: node pregenerate-audio.js
 * 把 server/.env 里配好 AZURE_SPEECH_KEY 再跑
 */
import 'dotenv/config';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { synthesize } from './azure-tts.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const GAME_DATA = join(__dirname, '..', 'editor', 'public', 'data', 'default.json');
const AUDIO_DIR = join(__dirname, '..', 'editor', 'public', 'dict_audio');

if (!existsSync(AUDIO_DIR)) mkdirSync(AUDIO_DIR, { recursive: true });

const data = JSON.parse(readFileSync(GAME_DATA, 'utf8'));
const dict = data.dictionary || [];

// 收集缺音频的词
const existingFiles = new Set(readdirSync(AUDIO_DIR));
const missing = dict.filter(e => {
  if (!e.word) return false;
  const key = e.word.toLowerCase().replace(/[^a-z0-9-]/g, '_');
  const suffixes = ['-us', '-uk', '-au', '-azure', '-sapi'];
  return !suffixes.some(s => existingFiles.has(key + s + '.mp3'));
});

if (missing.length === 0) {
  console.log('✅ 所有词条已有音频');
  process.exit(0);
}

console.log(`🎤 需要生成 ${missing.length} 个词条音频\n`);

let ok = 0;
let fail = 0;

for (let i = 0; i < missing.length; i++) {
  const entry = missing[i];
  const word = entry.word;
  const key = word.toLowerCase().replace(/[^a-z0-9-]/g, '_');
  const path = join(AUDIO_DIR, `${key}-azure.mp3`);

  if (existsSync(path)) { ok++; continue; }

  try {
    const audio = await synthesize(word);
    writeFileSync(path, audio);
    ok++;
    console.log(`  ✅ [${i + 1}/${missing.length}] ${word} (${audio.length}B)`);
  } catch (err) {
    fail++;
    console.error(`  ❌ [${i + 1}/${missing.length}] ${word}: ${err.message}`);
  }

  // 温和节流，避免触发 Azure 频率限制
  if (i < missing.length - 1) await sleep(200);
}

console.log(`\n🎉 完成！成功 ${ok}，失败 ${fail}`);
if (fail > 0) console.log('   失败项可重新运行本脚本重试');

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
