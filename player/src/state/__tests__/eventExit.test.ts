import { describe, it, expect } from 'vitest';
import { buildEventEndPayload } from '../eventExit';

describe('buildEventEndPayload', () => {
  it('空元素列表 → 默认 return_map', () => {
    const result = buildEventEndPayload([], []);
    expect(result.route).toBe('return_map');
    expect(result.targetEventId).toBeUndefined();
    expect(result.rewards).toEqual([]);
  });

  it('无 end_event 元素 → 默认 return_map', () => {
    const elements = [
      { type: 'narration', textEn: 'hello' },
      { type: 'dialogue', speakerId: 'koa' },
    ];
    const result = buildEventEndPayload(elements, []);
    expect(result.route).toBe('return_map');
  });

  it('end_event 有 routeAction=next_event + targetEventId', () => {
    const elements = [
      { type: 'narration' },
      { type: 'end_event', routeAction: 'next_event', targetEventId: 'evt_2' },
    ];
    const result = buildEventEndPayload(elements, ['r1', 'r2']);
    expect(result.route).toBe('next_event');
    expect(result.targetEventId).toBe('evt_2');
    expect(result.rewards).toEqual(['r1', 'r2']);
  });

  it('end_event 有 routeAction=ending', () => {
    const elements = [
      { type: 'end_event', routeAction: 'ending' },
    ];
    const result = buildEventEndPayload(elements, []);
    expect(result.route).toBe('ending');
  });

  it('end_event 只有 type 无 routeAction → 默认 return_map', () => {
    const elements = [{ type: 'end_event' }];
    const result = buildEventEndPayload(elements, []);
    expect(result.route).toBe('return_map');
  });

  it('多个 end_event → 取第一个', () => {
    const elements = [
      { type: 'end_event', routeAction: 'ending' },
      { type: 'end_event', routeAction: 'next_event', targetEventId: 'evt_3' },
    ];
    const result = buildEventEndPayload(elements, []);
    expect(result.route).toBe('ending');
    expect(result.targetEventId).toBeUndefined();
  });

  it('rewards 是副本（不改变原始数组）', () => {
    const original = ['r1'];
    const result = buildEventEndPayload([], original);
    result.rewards.push('r2'); // 不应影响 original
    expect(original).toEqual(['r1']);
  });
});
