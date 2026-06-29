let _idCounter = Date.now();
export function idGen(prefix: string): string {
  return `${prefix}_${(++_idCounter).toString(36)}`;
}
