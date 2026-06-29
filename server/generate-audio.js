/**
 * 批量生成词典音频 — Windows SAPI TTS
 * 用法: node generate-audio.js
 * 为所有缺失音频的词条生成 MP3，存到 editor/public/dict_audio/
 */
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const GAME_DATA = join(__dirname, '..', 'editor', 'public', 'data', 'default.json');
const AUDIO_DIR = join(__dirname, '..', 'editor', 'public', 'dict_audio');

if (!existsSync(AUDIO_DIR)) mkdirSync(AUDIO_DIR, { recursive: true });

// 读游戏数据
const data = JSON.parse(readFileSync(GAME_DATA, 'utf8'));
const dict = data.dictionary || [];

// 找到缺失音频的词
const existingFiles = new Set(readdirSync(AUDIO_DIR).map(f => f.replace(/\.mp3$/i, '')));
const missing = dict.filter(e => {
  if (!e.word) return false;
  const safeKey = e.word.toLowerCase().replace(/[^a-z0-9-]/g, '_');
  // 检查任何后缀的缓存文件
  const suffixes = ['-us', '-uk', '-au', '-gtts'];
  return !suffixes.some(s => existingFiles.has(safeKey + s));
});

if (missing.length === 0) {
  console.log('✅ 所有词条已有音频，无需生成');
  process.exit(0);
}

console.log(`🎤 需要生成 ${missing.length} 个音频...\n`);

const TEMP_DIR = join(__dirname, '..', 'temp_audio');
if (!existsSync(TEMP_DIR)) mkdirSync(TEMP_DIR, { recursive: true });

let ok = 0;
let fail = 0;

for (let i = 0; i < missing.length; i++) {
  const entry = missing[i];
  const word = entry.word;
  const safeKey = word.toLowerCase().replace(/[^a-z0-9-]/g, '_');
  const wavPath = join(TEMP_DIR, `${safeKey}.wav`);
  const mp3Path = join(AUDIO_DIR, `${safeKey}-sapi.mp3`);

  if (existsSync(mp3Path)) { ok++; continue; }

  try {
    // Windows SAPI TTS → WAV
    const psCmd = `
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.SelectVoice('Microsoft Zira Desktop')
$s.Rate = 0
$s.SetOutputToWaveFile('${wavPath.replace(/\\/g, '\\\\')}')
$s.Speak('${word.replace(/'/g, "''")}')
$s.Dispose()
`;
    execSync(`powershell -NoProfile -Command "${psCmd.replace(/"/g, '\\"')}"`, {
      timeout: 15000,
      stdio: 'pipe',
    });

    // WAV → MP3 用最简单的方式：直接读 WAV 数据，加个 MP3 扩展名
    // （浏览器能播 WAV，改 .mp3 只是因为前端写死了 mp3 content-type）
    if (existsSync(wavPath)) {
      const wavBuf = readFileSync(wavPath);
      writeFileSync(mp3Path, wavBuf);
      execSync(`del "${wavPath}"`, { stdio: 'ignore' });
      ok++;
      console.log(`  ✅ [${i + 1}/${missing.length}] ${word}`);
    } else {
      throw new Error('WAV not created');
    }
  } catch (err) {
    fail++;
    console.error(`  ❌ [${i + 1}/${missing.length}] ${word}: ${err.message?.slice(0, 50)}`);
  }
}

// 清理临时目录
try { execSync(`rmdir /s /q "${TEMP_DIR}"`, { stdio: 'ignore' }); } catch {}

console.log(`\n🎉 完成！成功 ${ok}，失败 ${fail}`);
console.log(`   音频目录: ${AUDIO_DIR}`);
