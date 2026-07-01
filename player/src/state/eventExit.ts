/**
 * 事件出口纯函数 — 从元素列表中提取事件结束时的路径和奖励。
 * 零 React 依赖，可直接单元测试。
 *
 * 对应 SP 中 endEvent 函数的数据收集部分。
 */

// ═══════════ Types ═══════════

export interface EventEndPayload {
  route: 'return_map' | 'next_event' | 'ending';
  targetEventId?: string;
  rewards: string[];
}

// ═══════════ buildEventEndPayload ═══════════

/**
 * 扫描所有元素，找到第一个 end_event 元素，读取它的 routeAction 和 targetEventId。
 * 无 end_event 时默认返回 return_map。
 */
export function buildEventEndPayload(
  elements: Array<{ type?: string; routeAction?: string; targetEventId?: string }>,
  collectedRewardIds: string[],
): EventEndPayload {
  // 找到第一个 end_event 元素
  const endEl = elements.find((el) => el.type === 'end_event');

  // 如果 routeAction 缺失或不合法，默认 return_map
  const raw = endEl?.routeAction;
  const route: 'return_map' | 'next_event' | 'ending' =
    raw === 'next_event' || raw === 'ending' || raw === 'return_map'
      ? raw
      : 'return_map';
  const targetEventId: string | undefined = endEl?.targetEventId || undefined;
  const rewards = [...collectedRewardIds];

  return { route, targetEventId, rewards };
}
