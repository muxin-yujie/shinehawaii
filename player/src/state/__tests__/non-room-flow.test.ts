import { describe, expect, it } from 'vitest';
import { resolveNonRoomExit } from '../nonRoomFlow';

describe('resolveNonRoomExit', () => {
  it('非 block 末尾 → advance_linear', () => {
    expect(resolveNonRoomExit({ isBlockEnd: false })).toEqual({ kind: 'advance_linear' });
  });

  it('block 末尾 → finish_block', () => {
    expect(resolveNonRoomExit({ isBlockEnd: true })).toEqual({ kind: 'finish_block' });
  });
});
