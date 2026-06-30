# Tech Debt Priorities

This file lists the current highest-risk technical debt areas in conservative priority order.

Goal:

- reduce accidental breakage
- help future rewrites stay scoped
- avoid spending energy on low-value cleanup first

## Current Editor Flow TODO (2026-06-30)

### Agreed contract

- Non-room blocks cannot directly connect to room-internal blocks; the editor UI must block this.
- Deleting a room means deleting the room entity plus all descendant data.
- A room is a subflow container, not a pure placeholder node.
- The editor-side choice/branch write paths can be removed for now; keep only placeholder UI.
- New rooms should create a minimal skeleton: at least one default position and one default variant.
- Room cascade deletion must clear dangling external references.
- Player-side compat reads will be removed later, after editor write paths are gone.

### Completed so far

- Room cascade delete entry points have been unified.
- Room delete tests have been added.
- `vitest` and `build` both passed.

### Execution order

1. Delete `rebuildSceneMainFlow` / `auditLegacyFlowSurface`.
   - Remove the `MainFlowWorkspace` rebuild button, report UI, and related state.

2. Complete room delete cleanup.
   - Delete room / positions / variants / connections / room blocks / mainFlowNodes.
   - Clear external references:
     - `completionAction`
     - `choiceOptions[].next_scene_id`
     - `branches[].next_scene_id`

3. Block illegal editor links into room-internal blocks.
   - Filter target lists so those blocks cannot be selected.

4. Create minimal room skeletons on new room creation.
   - Default position
   - Default variant

5. Remove choice / branch edit functions.
   - Keep placeholder UI only.
   - Clear related mutation functions.

6. Make `FlowEditor` edge insert real.

7. Move choice target editing into `MainFlowWorkspace`.

8. Remove `MainFlowGraphModal`.

9. Delete dead code.
   - Example: `addSceneBlock`
   - Any other no-longer-used compat branches

10. Remove player-side compat reads after editor write paths are closed.
    - `element.next_scene_id`
    - `branches[].next_scene_id`

### Hygiene

- Clean up editor-side encoding damage on touched files so future patches do not keep failing on garbled context.

### Verification

- After each large chunk:
  - `vitest`
  - `build`

## ~~P1. Duplicated Type Definitions~~ ✅ RESOLVED (2026-06-30)

Files:

- `editor/src/data/types.ts` → now re-exports from shared
- `player/src/data/types.ts` → now re-exports from shared + runtime types

Resolution:

- `shared/gameData.types.ts` is now the single source of truth
- Both editor and player import from shared
- `DICT_CATEGORIES` and `SCENE_TRANSITIONS` unified to emoji version
- All type drift resolved (mapX/mapY, routeAction 'ending')
- 97 tests pass, tsc --noEmit clean

## P2. Giant Orchestrator File: `SceneDirector.tsx`

File:

- `editor/src/pages/SceneDirector.tsx`

Why this is dangerous:

- mixes selection state, mutation logic, preview glue, UI composition, and workflow control
- hard to reason about blast radius
- easy to add one more feature and accidentally break three flows

What is good news:

- some useful structure already exists under `scene-director/`
- context, model, preview, workspaces, and components have started to split out

Conservative handling:

- avoid adding new logic directly to the top-level file unless necessary
- prefer moving logic into `model/`, `preview/`, or `workspaces/`
- treat this file as an integration shell, not as the long-term home of new rules

## ~~P3. Encoding Damage~~ ✅ RESOLVED (2026-06-30)

All encoding corruption repaired: ScenePlayer comments, default.json dictionary entries, backup file.

## P4. Mixed Persistence Model

File:

- `editor/src/data/storage.ts`

What is happening:

- IndexedDB persistence
- local file persistence via `/api/data/save` and `/api/data/load`
- migration logic
- default project bootstrapping

Why this is dangerous:

- behavior may differ depending on environment
- hard to know what the source of truth is during debugging
- storage bugs can look like schema bugs or editor bugs

Conservative handling:

- avoid changing persistence while also changing schema
- document intended source of truth before refactoring
- test save/load/export/import separately from scene editing work

## P5. Rich Content Model With Uneven Runtime Usage

Where:

- many fields exist across events, rewards, blocks, and dictionary entries

Why this is dangerous:

- some fields are runtime-critical
- some are currently underused
- treating all fields as equally important slows cleanup and makes refactors too scary

Conservative handling:

- protect the runtime-critical slice first
- use `PLAYER_DATA_USAGE.md` as the reality check
- do not over-preserve weakly used fields at the cost of core runtime clarity

## What Not To Prioritize Yet

These are lower-value cleanup targets right now:

- visual polish refactors
- packaging/Electron cleanup
- renaming everything for elegance
- deleting every old backup immediately
- broad file moves without protocol decisions

## Best Safe Sequence

If making future structural improvements, the safest order is:

1. ~~preserve runtime contract~~ ✅
2. ~~resolve type drift~~ ✅ (2026-06-30)
3. isolate giant-file logic
4. clean persistence boundaries
5. ~~fix encoding carefully~~ ✅ (2026-06-30)

## Bottom Line

The project is not drowning in random debt. Three of five priority items are now resolved.

Remaining concentrated pressure points:

- one oversized editor orchestrator
- mixed persistence boundaries

That is manageable. The main thing is to keep changes narrow and not "tidy everything" at once.
