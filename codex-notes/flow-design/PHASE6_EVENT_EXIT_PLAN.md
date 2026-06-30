# Phase 6: Event Exit Separation

## Five Definitive Conclusions

### 1. `end_event` is the only formal event exit element

`endEvent()` scans all elements for the first `type === 'end_event'`, reads its `routeAction` and `targetEventId`. If no `end_event` element exists, falls back to `routeAction = 'return_map'`.

Conclusion: `end_event` is the only formal exit element. No other element type carries event exit semantics.

### 2. `routeAction` complete enum: `'next_event' | 'return_map' | 'ending'`

- `'return_map'` — back to map, consumes AP. Default behavior.
- `'next_event'` — transitions to the event specified by `targetEventId`, no AP cost.
- `'ending'` — triggers the ending sequence.

Editor authoring surface was missing `'ending'` exposure even though runtime/types already supported it. Phase 6 Cut 1 fixes that drift.

### 3. `targetEventId` only takes effect when `routeAction === 'next_event'`

When `routeAction` is `'return_map'` or `'ending'`, `targetEventId` is ignored. It is not an independent field — it is a parameter of `next_event`.

### 4. `endEvent()` must stop reading element `next_scene_id`

The current compat jump in `endEvent()` (`if (curEl?.next_scene_id && jumpCountRef.current < 20)`) is scene-internal flow mixed into event exit. It is the last compat residue from Phase 5.

Conclusion: `endEvent()` reads only event-level fields (`end_event.routeAction` / `end_event.targetEventId`). It does NOT read element-level `next_scene_id`. Scene-internal jumps are handled by `resolveNonRoomExit` or `finishBlock` before reaching `endEvent()`.

### 5. Event exit and main flow boundary

```
mainFlowNodes chain end → endEvent()                    ← event exit
resolveNonRoomExit      → jump_to_scene / finish_block ← block-to-block
SceneFlowRuntime        → completeBlock                ← Room internal
```

- `endEvent()`: only handles how the event exits
- `resolveNonRoomExit` + `finishBlock`: handle block-to-block flow
- Room lifecycle: handles Room internals
- Three layers do not borrow authority from each other

## Implementation Plan

### Cut 1: Expose `ending` in editor authoring (completed)
- Editor `ElementEditor`: `end_event.routeAction` select now exposes `'ending'`
- Helper copy now distinguishes `next_event` / `ending` / `return_map`
- Runtime/type union was already present; this cut closes the UI drift

### Cut 2: Remove legacy `next_scene_id` compat jump from `endEvent()` (completed)
- `player/src/components/ScenePlayer.tsx:endEvent()` no longer reads element-level `next_scene_id`
- `endEvent()` now only reads event-level exit fields: `end_event.routeAction` and `targetEventId`
- This cut was delayed until scene data was visible enough; after backup and user-side content cleanup, the compat path was safe to delete

Historical note:
- Earlier in Phase 6, this cut was intentionally deferred because editor visibility was not strong enough to prove data cleanliness.
- A lightweight legacy-flow audit was added to `MainFlowWorkspace` for that reason.
- The actual removal happened only after backup plus scene cleanup lowered the migration risk.

### Cut 3: Authoring/UI (deferred)
- `end_event` element editor panel
- `routeAction` config UI with `ending` option
- `targetEventId` selector only visible when `routeAction === 'next_event'`
