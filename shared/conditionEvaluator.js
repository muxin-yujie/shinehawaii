/**
 * shared/conditionEvaluator.js
 * ──────────────────────────────────────────────────────────────────────────
 * 统一条件评估器 — dialogueRuntime、roomRuntime、showWhen 共用。
 *
 * 纯函数，无副作用，不依赖任何平台 API。
 *
 * 扩展方式：只改 OPERATORS 表，所有调用方自动获得新操作符。
 */

/** operator registry — 新增操作符只需加一行 */
const OPERATORS = {
  // 字符串/通用相等（大小写不敏感）— 向后兼容
  equals: (actual, expected) => String(actual).toLowerCase() === String(expected).toLowerCase(),
  '==':   (actual, expected) => String(actual).toLowerCase() === String(expected).toLowerCase(),
  '!=':   (actual, expected) => String(actual).toLowerCase() !== String(expected).toLowerCase(),
  // 数值比较 — 自动转换为 Number
  '>=':   (actual, expected) => Number(actual) >= Number(expected),
  '<=':   (actual, expected) => Number(actual) <= Number(expected),
  '>':    (actual, expected) => Number(actual) >  Number(expected),
  '<':    (actual, expected) => Number(actual) <  Number(expected),
};

/**
 * 评估单个条件。
 * @param {{ source: 'slot'|'variable', key: string, operator: string, value: any }} cond
 * @param {{ slots?: Record<string,any>, variables?: Record<string,any> }} state
 * @returns {boolean}
 */
export function evaluateCondition(cond, state) {
  let source;
  if (cond.source === 'slot') {
    source = state.slots || {};
  } else if (cond.source === 'room_variable') {
    source = state.roomVariables || state.variables || {};
  } else if (cond.source === 'event_variable') {
    source = state.eventVariables || state.variables || {};
  } else {
    // backward compat: old "variable" source
    source = state.variables || {};
  }
  const actual = source[cond.key];
  const op = OPERATORS[cond.operator];
  if (!op) {
    console.warn('[conditionEvaluator] unknown operator:', cond.operator, '→ returning false');
    return false;
  }
  return op(actual, cond.value);
}

/**
 * 评估一组条件（全部满足才返回 true）。
 * conditions 为 undefined 或空数组视为无条件通过。
 * @param {Array<{ source: string, key: string, operator: string, value: any }>|undefined} conditions
 * @param {{ slots?: Record<string,any>, variables?: Record<string,any> }} state
 * @returns {boolean}
 */
export function evaluateConditions(conditions, state) {
  if (!conditions || conditions.length === 0) return true;
  return conditions.every(c => evaluateCondition(c, state));
}
