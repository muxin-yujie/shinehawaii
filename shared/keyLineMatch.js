/**
 * 关键句判定 + 词边界关键词匹配 —— 纯函数,无依赖
 * 从 editor/src/pages/autoplay/key-line-match.ts 搬到 server
 */

const STOPWORDS = new Set([
  'the','a','an','and','or','but','so','to','of','in','on','at','for','with',
  'is','are','was','were','be','been','am','do','does','did','will','would',
  'can','could','shall','should','may','might','must','have','has','had',
  'i','you','he','she','it','we','they','me','him','her','us','them',
  'my','your','his','its','our','their','this','that','these','those',
  'there','here','what','when','where','who','how','why','if','then','than',
  'not','no','yes','just','very','really','about','as','from','by','up','out',
]);

export function tokenize(s) {
  return s
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^a-z0-9'\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function splitSentences(text) {
  const parts = text.split(/(?<=[.!?。！？])\s+/).map(s => s.trim()).filter(Boolean);
  return parts.length ? parts : [text];
}

function containsSeq(haystack, needle) {
  if (needle.length === 0 || haystack.length < needle.length) return false;
  outer: for (let i = 0; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return true;
  }
  return false;
}

/** 判定 reply 中是否说出了 keyLine。逐句打分,内容词覆盖率 >= threshold 判命中。 */
export function matchKeyLine(reply, keyLine, threshold = 0.8) {
  const keyTokens = tokenize(keyLine);
  if (keyTokens.length === 0) return { hit: false, score: 0, exact: false, sentence: '' };

  const content = keyTokens.filter(w => !STOPWORDS.has(w) && w.length >= 3);
  const informative = content.length >= 2 ? content : keyTokens;

  const replyAll = tokenize(reply);
  if (containsSeq(replyAll, keyTokens)) {
    return { hit: true, score: 1, exact: true, sentence: reply };
  }

  const sents = splitSentences(reply);
  let best = { score: 0, sentence: '' };
  for (let i = 0; i < sents.length; i++) {
    for (let w = 1; w <= 2 && i + w <= sents.length; w++) {
      const windowText = sents.slice(i, i + w).join(' ');
      const sTokens = new Set(tokenize(windowText));
      const matched = informative.filter(x => sTokens.has(x)).length;
      const score = matched / informative.length;
      if (score > best.score) best = { score, sentence: windowText };
    }
  }
  return { hit: best.score >= threshold, score: best.score, exact: false, sentence: best.sentence };
}

/** 多条候选关键句取最高分 */
export function matchAnyKeyLine(reply, keyLines, threshold = 0.8) {
  let best = { hit: false, score: 0, exact: false, sentence: '', keyLine: '' };
  for (const kl of keyLines) {
    if (!kl) continue;
    const r = matchKeyLine(reply, kl, threshold);
    if (r.exact && !best.exact) { best = { ...r, keyLine: kl }; continue; }
    if (r.score > best.score) best = { ...r, keyLine: kl };
  }
  return best;
}

/** 词边界关键词匹配(修复子串误杀) */
export function matchesKeywordBounded(text, keyword) {
  const esc = keyword.trim().toLowerCase()
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\s+/g, '\\s+');
  if (!esc) return false;
  const re = new RegExp(`(?<![a-z0-9'])${esc}(?![a-z0-9'])`, 'i');
  return re.test(text);
}

/** 命中返回命中的关键词,否则 null */
export function matchesAnyKeyword(text, keywords) {
  for (const kw of keywords) {
    if (kw && matchesKeywordBounded(text, kw)) return kw;
  }
  return null;
}
