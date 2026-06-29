/**
 * Azure TTS — 支持标准神经语音 + DragonHD 语音
 * HD 语音自动从文本判断情绪，无需 express-as 标签
 */

const VOICES = [
  'en-US-AndrewMultilingualNeural',
  'en-US-AvaMultilingualNeural',
  'en-US-JennyNeural',
];

function getConfig() {
  const key = process.env.AZURE_SPEECH_KEY;
  const region = process.env.AZURE_SPEECH_REGION || 'eastus';
  if (!key) throw new Error('missing AZURE_SPEECH_KEY');
  return { key, region };
}

function isNaturalVoice(voiceName) {
  return voiceName.includes('DragonHD') || voiceName.includes('DragonHDFlash');
}

// 情绪 → (语速, 音高) — 仅标准语音用，HD 忽略
const MOOD_PROFILE = {
  cheerful:   { rate: '+8%',  pitch: '+4Hz',  degree: 1.5 },
  excited:    { rate: '+12%', pitch: '+6Hz',  degree: 1.7 },
  friendly:   { rate: '+3%',  pitch: '+1Hz',  degree: 1.2 },
  hopeful:    { rate: '+2%',  pitch: '+3Hz',  degree: 1.3 },
  surprised:  { rate: '+10%', pitch: '+5Hz',  degree: 1.6 },
  angry:      { rate: '+6%',  pitch: '+4Hz',  degree: 1.6 },
  sad:        { rate: '-8%',  pitch: '-4Hz',  degree: 1.4 },
  whispering: { rate: '-10%', pitch: '-2Hz',  degree: 0.8 },
  gentle:     { rate: '-3%',  pitch: '-1Hz',  degree: 0.9 },
  calm:       { rate: '-5%',  pitch: '-2Hz',  degree: 0.8 },
  sincere:    { rate: '+0%',  pitch: '+0Hz',  degree: 1.1 },
  nervous:    { rate: '+4%',  pitch: '+2Hz',  degree: 1.2 },
  fearful:    { rate: '-2%',  pitch: '-1Hz',  degree: 1.4 },
};

function moodProsody(mood) {
  const base = MOOD_PROFILE[mood] || MOOD_PROFILE.friendly;
  const j = () => (Math.random() - 0.5) * 2;
  const rateVal = parseInt(base.rate) + j();
  const pitchVal = parseFloat(base.pitch) + j() * 0.5;
  const degreeVal = base.degree + j() * 0.1;
  return {
    rate: `${rateVal > 0 ? '+' : ''}${rateVal}%`,
    pitch: `${pitchVal > 0 ? '+' : ''}${pitchVal.toFixed(1)}Hz`,
    degree: Math.round(degreeVal * 10) / 10,
  };
}

/**
 * @param {string} text  要发音的文本（可含 [mood:xxx] 行内标签）
 * @param {string} voice 语音名
 * @param {string} mood  情绪（标准语音用，HD 忽略）
 * @returns {Promise<Buffer>} MP3 音频
 */
export async function synthesize(text, voice, mood) {
  const { key, region } = getConfig();
  const voiceName = voice || VOICES[0];
  const natural = isNaturalVoice(voiceName);

  // 清洗 [mood:xxx] 标签，HD 不需要
  const cleanText = text.replace(/\[mood:\w+\]\s*/gi, '').replace(/\s{2,}/g, ' ').trim();

  const url = `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`;

  let ssml;
  if (natural) {
    // ── HD 语音：极简 SSML，靠语音自身判断情绪 ──
    ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="en-US">
  <voice name="${voiceName}">${escapeXml(cleanText)}</voice>
</speak>`;
  } else {
    // ── 标准语音：逐 mood 拆分 + express-as 块 ──
    const moodRegex = /\[mood:(\w+)\]\s*/gi;
    const segments = [];
    let lastIdx = 0, match;
    while ((match = moodRegex.exec(text)) !== null) {
      if (match.index > lastIdx) {
        segments.push({ text: text.slice(lastIdx, match.index), mood: segments.length === 0 ? (mood || 'friendly') : segments[segments.length - 1].mood });
      }
      const nextIdx = moodRegex.lastIndex;
      const remaining = text.slice(nextIdx);
      // Use exec() on a fresh regex to get proper .index, not match() which returns array with /g
      const singleRegex = /\[mood:(\w+)\]\s*/i;
      const nextMatch = singleRegex.exec(remaining);
      const endIdx = nextMatch ? nextIdx + nextMatch.index : text.length;
      segments.push({ text: text.slice(nextIdx, endIdx), mood: match[1].toLowerCase() });
      lastIdx = endIdx;
      moodRegex.lastIndex = endIdx;
    }
    if (lastIdx < text.length && segments.length === 0) {
      segments.push({ text, mood: mood || 'friendly' });
    } else if (lastIdx < text.length) {
      segments.push({ text: text.slice(lastIdx), mood: segments[segments.length - 1].mood });
    }
    const validSegs = segments.filter(s => s.text.trim());

    if (validSegs.length <= 1) {
      const m = validSegs[0]?.mood || mood || 'friendly';
      const p = moodProsody(m);
      ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="en-US">
  <voice name="${voiceName}">
    <mstts:express-as style="${m}" styledegree="${p.degree}">
      <prosody rate="${p.rate}" pitch="${p.pitch}">${escapeXml(validSegs[0]?.text || text)}</prosody>
    </mstts:express-as>
  </voice>
</speak>`;
    } else {
      const blocks = validSegs.map(s => {
        const p = moodProsody(s.mood);
        return `<mstts:express-as style="${s.mood}" styledegree="${p.degree}"><prosody rate="${p.rate}" pitch="${p.pitch}">${escapeXml(s.text)}</prosody></mstts:express-as>`;
      }).join('\n    ');
      ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="en-US">
  <voice name="${voiceName}">
    ${blocks}
  </voice>
</speak>`;
    }
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': key,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
      'User-Agent': 'LanguageTour/1.0',
    },
    body: ssml,
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Azure TTS ${res.status}: ${errText.slice(0, 200)}`);
  }

  return Buffer.from(await res.arrayBuffer());
}

function escapeXml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
