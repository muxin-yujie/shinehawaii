# Refactor Boundaries

This file defines practical boundaries for future work.

Purpose:

- reduce “while I am here” breakage
- separate safe cleanup from high-risk system work
- make it obvious which topics deserve their own focused rewrite pass

## 1. Do Not Touch Casually

These areas are active pressure points. They should not be changed as incidental side effects of unrelated tasks.

### Scene Exit Mechanisms

Files and concepts:

- `player/src/components/ScenePlayer.tsx`
- `editor/src/pages/scene-director/panels/ElementEditor.tsx`
- `shared/sceneFlowRuntime.js`
- `codex-notes/SCENE_EXIT_MECHANISMS.md`

Reason:

- this is a layered system spanning event-level exit, block-level flow, element jumps, room exits, and main flow nodes
- current behavior works, but semantics are not fully unified
- this area should be handled as a dedicated redesign topic, not as a side cleanup

Current note:

- player currently reads the first `end_event` element it finds as the event-level exit anchor

### Dialogue Runtime Core

Files:

- `core/dialogueRuntime.js`
- `shared/aiPipeline.js`

Reason:

- these files define real runtime behavior
- changes here affect both player behavior and editor preview semantics

### Room / Scene Flow Runtime

Files:

- `shared/sceneFlowRuntime.js`
- `shared/roomRuntime.js`
- `shared/conditionEvaluator.js`

Reason:

- this is engine logic, not UI plumbing
- even small edits can change player behavior in subtle ways

### Persistence Layer

File:

- `editor/src/data/storage.ts`

Reason:

- storage, migration, and environment-dependent behavior are mixed here
- changes should be isolated and tested separately

## 2. Safe Small Fixes

These are acceptable targets for incremental work if the task is scoped and verified.

### Documentation

- `codex-notes/*`
- comments clarifying behavior
- repo maps and usage notes

### Narrow Type Alignment

- optional field alignment when behavior is already known
- comments explaining drift
- adding non-breaking shared draft types

Examples:

- documenting `LocationPoint.mapX/mapY`
- clarifying `routeAction` semantics
- extending draft types in `shared/gameData.types.ts`

### Editor UI Cleanup Around Existing Logic

- moving UI-only code out of giant files
- extracting repeated presentational code
- improving labels or local editor ergonomics

Constraint:

- do not change runtime semantics while doing these extractions

## 3. Dedicated Rewrite Topics

These deserve their own focused pass, separate from ordinary feature work.

### Topic A: Scene Exit System

Includes:

- `end_event.routeAction`
- `next_scene_id`
- `choiceOptions[].next_scene_id`
- `completionAction`
- `branches`
- `mainFlowNodes`

Deliverable for that future pass:

- one coherent model of scene-internal transitions vs event-level exit
- explicit priority rules
- editor and player semantics aligned

### Topic B: Shared Type Unification

Includes:

- `editor/src/data/types.ts`
- `player/src/data/types.ts`
- `shared/gameData.types.ts`

Deliverable:

- one canonical shared contract
- local-only types separated cleanly

### Topic C: `SceneDirector.tsx` Decomposition

Includes:

- `editor/src/pages/SceneDirector.tsx`

Deliverable:

- orchestration shell kept thin
- model / preview / workspace boundaries clearer

### Topic D: Encoding Repair

Includes:

- corrupted Chinese labels, comments, and text artifacts

Deliverable:

- readable source text
- less review ambiguity

Constraint:

- do not mix this with gameplay rewrites unless absolutely necessary

## 4. Good Work Shapes

Future tasks are likely to be safe when they look like:

- “document X”
- “extract UI-only helper”
- “align one non-breaking type field”
- “add test around existing behavior”

Future tasks are likely to be risky when they look like:

- “clean up scene flow while also improving editor”
- “unify exit behavior quickly”
- “simplify runtime + storage together”
- “rename lots of fields while touching player”

## 5. Default Decision Rule

When unsure whether to make a change:

1. ask whether it changes runtime semantics
2. ask whether it crosses editor + player + shared boundaries at once
3. ask whether it belongs to a known dedicated rewrite topic

If the answer is yes to any of those, treat it as separate work, not a side edit.

## 6. Bottom Line

This repo is already beyond the stage where every improvement should be done opportunistically.

The safest path is:

- preserve engine behavior
- isolate changes by layer
- treat scene exit logic as a dedicated future redesign
