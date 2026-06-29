/**
 * Edge TTS — 微软免费 TTS，无需 API Key
 * 用 Node.js 内置 WebSocket 直连 Bing Speech API
 */
const EDGE_WS = 'wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=6A5AA1D4EAFF4E9FB37E23D68491D6F4';

const VOICE = 'en-US-JennyNeural'; // 美式英语女声
const OUTPUT_FORMAT = 'audio-24khz-48kbitrate-mono-mp3';

/**
 * @param {string} text
 * @returns {Promise<Buffer>} MP3 audio buffer
 */
export function synthesize(text) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(EDGE_WS);
    const chunks = [];
    let done = false;

    const timer = setTimeout(() => {
      if (!done) { done = true; ws.close(); reject(new Error('timeout')); }
    }, 8000);

    ws.onopen = () => {
      // 握手：发送配置
      const config = JSON.stringify({
        context: {
          synthesis: {
            audio: {
              metadataoptions: { sentenceBoundaryEnabled: false, wordBoundaryEnabled: false },
              outputFormat: OUTPUT_FORMAT,
            },
          },
        },
      });
      ws.send(`X-RequestId:${Date.now()}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n${config}`);

      // 发送 SSML
      const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="en-US"><voice name="${VOICE}"><prosody rate="0%" pitch="+0Hz">${escapeXml(text)}</prosody></voice></speak>`;
      ws.send(`X-RequestId:${Date.now()}\r\nContent-Type:application/ssml+xml; charset=utf-8\r\nPath:ssml\r\n\r\n${ssml}`);
    };

    ws.onmessage = (event) => {
      // Edge 返回的数据是二进制 + 文本头混在一起的
      const data = event.data;
      if (typeof data === 'string') {
        if (data.includes('Path:turn.end')) {
          if (!done) { done = true; clearTimeout(timer); ws.close(); }
        }
        return;
      }

      // 二进制数据
      if (Buffer.isBuffer(data)) {
        chunks.push(data);
      } else if (data instanceof ArrayBuffer) {
        chunks.push(Buffer.from(data));
      }
    };

    ws.onclose = () => {
      if (!done) { done = true; clearTimeout(timer); }
      if (chunks.length > 0) {
        const total = Buffer.concat(chunks);
        // Edge 返回格式：文本头(Headers) + 二进制音频
        // 找到 "Path:audio\r\n" 之后的数据
        const headerEnd = findAudioStart(total);
        const audio = headerEnd > 0 ? total.subarray(headerEnd) : total;
        if (audio.length > 400) {
          resolve(audio);
        } else {
          reject(new Error(`audio too small: ${audio.length}B`));
        }
      } else {
        reject(new Error('no audio data'));
      }
    };

    ws.onerror = (err) => {
      if (!done) { done = true; clearTimeout(timer); reject(err); }
    };
  });
}

function escapeXml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function findAudioStart(buf) {
  // 搜索 "Path:audio\r\n" 标记
  const marker = Buffer.from('Path:audio\r\n');
  const idx = buf.indexOf(marker);
  return idx >= 0 ? idx + marker.length : -1;
}
