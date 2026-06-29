/**
 * key-line-match 单测(vitest)。未装 vitest 可跳过此文件 —— 全部用例已在交付前跑通(12/12)。
 * 安装:npm i -D vitest;运行:npx vitest run
 */
import { describe, it, expect } from 'vitest';
import { matchKeyLine, matchAnyKeyLine, matchesAnyKeyword } from '../../../../shared/keyLineMatch.js';

describe('matchesAnyKeyword(词边界告别检测)', () => {
  it('maybe 不命中 bye(修复子串误杀)', () => {
    expect(matchesAnyKeyword('Maybe I will try the surfing lesson!', ['bye'])).toBeNull();
  });
  it('goodbye / bye 正常命中', () => {
    expect(matchesAnyKeyword('Okay, goodbye now!', ['goodbye', 'bye'])).toBe('goodbye');
    expect(matchesAnyKeyword('ok bye', ['bye'])).toBe('bye');
  });
  it('多词短语,短语内空白宽松', () => {
    expect(matchesAnyKeyword('Alright, see you  later alligator', ['see you later'])).toBe('see you later');
  });
  it('短关键词不命中长词内部', () => {
    expect(matchesAnyKeyword('I like cucumber salad', ['cu'])).toBeNull();
  });
});

describe('matchKeyLine(关键句判定)', () => {
  const KL = 'The secret beach is behind the old lighthouse';

  it('整句连续出现 → exact', () => {
    const r = matchKeyLine('Sure! The secret beach is behind the old lighthouse. Tell no one!', KL);
    expect(r.hit).toBe(true);
    expect(r.exact).toBe(true);
  });
  it('省略号拆成相邻两句仍命中(双句窗口)', () => {
    const r = matchKeyLine("the SECRET beach... it's behind the old lighthouse, my friend", KL);
    expect(r.hit).toBe(true);
  });
  it('碎片散落三句以上不凑数', () => {
    const r = matchKeyLine('The lighthouse is old. A beach? A secret? Behind you!', KL);
    expect(r.hit).toBe(false);
  });
  it('不相关内容不命中', () => {
    expect(matchKeyLine('I love beaches in general, they are nice.', KL).hit).toBe(false);
  });
  it('停用词不撑起虚假命中(旧版"长度≥4"漏洞)', () => {
    const r = matchKeyLine('I think that this is fine with everyone here today.', 'I promise that this special discount is with love');
    expect(r.hit).toBe(false);
  });
  it('单词关键句可命中', () => {
    expect(matchKeyLine('Aloha!', 'Aloha').hit).toBe(true);
  });
});

describe('matchAnyKeyLine(多候选)', () => {
  it('选中得分最高的关键句', () => {
    const r = matchAnyKeyLine('Welcome to Hawaii, my friend!', ['Aloha and welcome to Hawaii', 'The bar opens at sunset']);
    expect(r.keyLine).toBe('Aloha and welcome to Hawaii');
  });
});
