export function evaluateCondition(
  cond: { source: 'slot' | 'variable'; key: string; operator: string; value: any },
  state: { slots?: Record<string, any>; variables?: Record<string, any> }
): boolean;

export function evaluateConditions(
  conditions: Array<{ source: string; key: string; operator: string; value: any }> | undefined,
  state: { slots?: Record<string, any>; variables?: Record<string, any> }
): boolean;
