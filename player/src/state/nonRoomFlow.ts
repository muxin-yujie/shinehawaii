/**
 * Non-room block exit resolver.
 *
 * All non-room exit paths return through here.
 * Block-level authority — no scanning element fields.
 */
export type NonRoomExitResolution =
  | { kind: 'advance_linear' }
  | { kind: 'finish_block' };

type ResolveNonRoomExitParams = {
  isBlockEnd: boolean;
};

export function resolveNonRoomExit({
  isBlockEnd,
}: ResolveNonRoomExitParams): NonRoomExitResolution {
  return isBlockEnd ? { kind: 'finish_block' } : { kind: 'advance_linear' };
}
