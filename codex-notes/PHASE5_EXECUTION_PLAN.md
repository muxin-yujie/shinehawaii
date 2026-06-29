# Phase 5: Compatibility Cleanup — Execution Plan

**For: 副程 (Codex). This is your binding spec. Read the whole thing before writing any code.**

## Scope

Phase 5 downgrades non-room compat mechanisms from "active execution path" to "compat input only."

### In scope
- Player: non-room completionAction formal path removal
- Player: next_scene_id narrowed to single compat entry point  
- Editor: non-room completionAction further de-emphasized
- Docs: STATUS.md and REFACTOR_SPEC.md updated
- Tests: cover linear flow, branch, finishBlock behavior

### Out of scope
- Do NOT touch preview (editor preview panels)
- Do NOT touch Room semantics (room completionAction stays formal)
- Do NOT touch endEvent() / end_event / routeAction
- Do NOT expand MainFlowNode type kinds

## Step 1: Documentation

### 1A. Update `NON_ROOM_REFACTOR_STATUS.md`

- Mark Phases 2, 3 as `completed` (already done, just not updated)
- Add Phase 5 section with the 6-point review gate (see bottom of this doc)
- Note: preview deferred, room deferred, endEvent deferred

### 1B. Update `NON_ROOM_REFACTOR_SPEC.md`

Add a "Phase 5 Completed State" section:
- non-room completionAction: compat only, not formal execution
- element next_scene_id: single compat entry point, not scattered
- editor non-room completionAction: legacy-labeled, not primary authoring surface
- room block completionAction: unchanged, formal
- preview: deferred

## Step 2: Player — Remove non-room completionAction from formal status

### Target files
- `player/src/components/ScenePlayer.tsx` — `finishBlock()`
- `player/src/state/nonRoomFlow.ts` — resolver

### What to do

**2A. `finishBlock()` lines 669-683**

The CA consumption path. Currently reached for L4 (Room) blocks only, since L1 blocks return early at line ~666.

Required changes:
- Add a guard at line 669: `if (!block.positionVariantId) return;` BEFORE the CA consumption
- This makes it explicit: CA on non-room blocks is never consumed
- The existing `if (!block.positionVariantId) { ... return; }` block above (lines 642-667) already handles L1 blocks — L1 blocks should NEVER reach line 669
- Add a comment: `// Room-only: completionAction is formal Room exit mechanism`
- If the guard is redundant (L1 blocks already return), add the comment anyway

**2B. `nonRoomFlow.ts`**

No resolver changes needed. The resolver already handles linear/branch/finish. CA is not part of its input. Confirmed clean.

### Verification
- All non-room blocks exit via the new L1 path (lines 642-667), not the CA path (669+)
- `tsc --noEmit` passes
- Existing tests pass

## Step 3: Player — Narrow next_scene_id to single compat entry

### Target files
- `player/src/components/ScenePlayer.tsx` — `handleAdvance()`, `handleChoiceSelect()`, `endEvent()`

### What to check (read first, then decide)

**3A. `handleAdvance()` — already clean**

The old scattered `next_scene_id` checks were deleted in Phase 2/4. Current code uses `getNextNonRoomIndexFromElement()` which funnels through `nonRoomNavigation.ts`. No changes needed.

**3B. `handleChoiceSelect()` — evaluate deletion**

Lines 878-885: `if (choiceResolution.kind === 'compat_jump_to_scene')`

Current state: non-room choice compat jump uses `getBlockStartGlobalIndexBySceneId`.

Decision tree:
- If choice structure is ALREADY expressed in `mainFlowNodes` → DELETE this compat path
- If old scene data still relies on `choiceOptions[].next_scene_id` without `mainFlowNodes` → KEEP but add explicit `// Compat: choice jump via next_scene_id (legacy data, single entry point)` comment and ensure it is the ONLY place this happens

Default: KEEP with comment. Do not expand it. This is the single compat entry point.

**3C. `endEvent()` — evaluate deletion**

Lines ~801-813: `if (curEl?.next_scene_id && jumpCountRef.current < 20)`

Decision: KEEP with clearer compat label. endEvent() is out of scope for Phase 5 (it's Phase 6). Do not delete. Do not modify behavior.

### Key for all next_scene_id references
- There must be EXACTLY ONE compat entry point per context (choice, endEvent)
- No new scattered if-next_scene_id-then-jump logic anywhere
- If the same logic appears twice, consolidate to one

## Step 4: Editor — Further weaken non-room completionAction

### Target files  
- `editor/src/pages/SceneDirector.tsx` — completionAction UI section

### What to do

Phase 3 already added: opacity reduction + `Compat · Legacy` badge for non-room blocks.

This phase: no structural changes required. The badge is sufficient.

If the completionAction `<select>` for non-room blocks currently defaults to `"" (默认/停留)`, leave it. If it defaults to any active CA type, change the default placeholder text to `— Legacy Compat —` for non-room blocks.

Room blocks: NO changes.

## Step 5: Tests

### New tests in `player/src/state/__tests__/non-room-flow.test.ts`

Add:
```
it('non-room block with completionAction is ignored (CA is Room-only)', () => {
  // resolveNonRoomExit does not accept completionAction as input.
  // It only looks at branches + element.next_scene_id (compat).
  // This test confirms CA is NOT part of the non-room exit contract.
  const result = resolveNonRoomExit({
    isBlockEnd: true,
    currentElement: null,
    block: { branches: [] } as any,
  });
  expect(result).toEqual({ kind: 'finish_block' });
});
```

### New tests in `player/src/state/__tests__/choice-flow.test.ts`

Add a test confirming that choice compat resolution still works (since we're KEEPING the compat path):
```
it('compat jump still resolves when nextSceneId provided and inRoom=false', () => {
  expect(
    resolveChoiceCompatibility({ nextSceneId: 'scene-old', inRoom: false })
  ).toEqual({ kind: 'compat_jump_to_scene', sceneId: 'scene-old' });
});
```

### Build verification
```
cd player
npx tsc --noEmit
npx vitest run src/state/__tests__/non-room-flow.test.ts src/state/__tests__/choice-flow.test.ts src/state/__tests__/non-room-navigation.test.ts
```

## Review Gate (6 points)

When you deliver, I check only these 6 things:

1. **No new second authority** — Did you add a NEW field or mechanism that duplicates existing flow?
2. **non-room completionAction is NOT a formal execution path** — Is `finishBlock()` CA path gated behind Room-only?
3. **next_scene_id is NOT scattered** — Is there exactly ONE compat entry per context?
4. **handleAdvance() did NOT grow** — Is it still a thin dispatcher?
5. **Room is NOT affected** — Are room block flows unchanged?
6. **tsc --noEmit + tests + build all pass** — With real output, not handwaving.

## Suggested Commit Order

1. Docs: STATUS.md + SPEC.md
2. Player: finishBlock() CA guard + comment  
3. Player: handleChoiceSelect() compat label
4. Tests: boundary cases
5. Editor: completionAction placeholder text (if applicable)
6. Final verification: full tsc + test run + build
