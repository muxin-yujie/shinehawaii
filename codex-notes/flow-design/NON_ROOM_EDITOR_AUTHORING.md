# Non-Room Editor Authoring Rules

This document answers: **"What exactly does the editor produce for non-room flow, and how should the UI be organized?"**

It is written in two registers: **Current Transitional Reality** (what exists now) and **Target State** (what we converge toward). Code changes must not treat target state as if it already exists.

---

## Part A: Current Transitional Reality

### A1. What `mainFlowNodes` actually is right now

The current type is `MainFlowNode` with `kind: "block" | "room"` only. There is no `choice_branch`, `random_branch`, or `end_event` kind in the live type system.

```
// editor/src/data/types.ts — current reality
export type MainFlowNode = {
  id: string;
  kind: "block" | "room";   // ← only these two
  blockId?: string;
  roomId?: string;
  nextNodeId?: string;
};
```

Any document describing a richer mainFlowNodes type is describing a **target model**, not current code.

### A2. What other fields currently participate in non-room flow

These fields are actively consumed by editor rendering, player runtime, or both:

| Field | Editor consumption | Player consumption |
|-------|-------------------|-------------------|
| `choiceOptions[].next_scene_id` | ElementEditor edits it; flowAdapters reads it for graph edges | `resolveChoiceCompatibility` reads `option.next_scene_id` (choice-option level) |
| `SceneElement.next_scene_id` | ElementEditor edits it (non-choice elements) | `endEvent()` compat jump reads `curEl.next_scene_id` (element level); `resolveNonRoomExit` reads it as fallback |
| `SceneBlock.branches` | SceneDirector + BranchModal edit it; flowAdapters reads it for graph edges | `resolveNonRoomExit` reads it for random branch |
| `SceneBlock.completionAction` | SceneDirector edits it for ALL blocks including non-room | `finishBlock` reads it (L4 room: formal; L1 non-room: compat path) |

### A3. Existing direct-editing UI

The editor currently provides a direct `mainFlowNodes` graph editor:

- `editor/src/pages/scene-director/components/MainFlowGraphModal.tsx` — interactive graph where users drag nodes and edit connections
- `editor/src/pages/SceneDirector.tsx` line ~1224 — opens this modal

This is a **current capability**, not a bug. The target is to replace direct editing with derived generation, but that replacement has not happened yet.

### A4. `completionAction` in editor

`SceneDirector.tsx` line ~760 exposes `completionAction` editing for all blocks, including non-room. The target is to hide it for non-room blocks; currently it is visible and functional.

### A5. Random branch current behavior

`SceneBlock.branches` is edited directly by the user. In player, `resolveNonRoomExit` handles it at block end. There is no dedicated `random_branch` node type in `mainFlowNodes`. The flowAdapters render branches as graph edges, not as first-class flow nodes.

---

## Part B: Target State

### B1. Field authority after convergence

| Field | Target role |
|-------|------------|
| `mainFlowNodes` | Single source of truth for non-room flow structure (may expand to include branch node types in future) |
| `choiceOptions[].next_scene_id` | Choice target input only; not standalone flow authority |
| `SceneBlock.branches` | Formal random-exit input; remains block-level |
| `SceneBlock.completionAction` | Room-only formal exit; non-room: removed from editor UI, kept only as compat read in player until data migration complete |

### B2. What gets removed or hidden

- `MainFlowGraphModal` direct graph editing — replaced by rebuild-generated `mainFlowNodes` + simplified view
- `completionAction` editor for non-room blocks — hidden or marked legacy
- `SceneElement.next_scene_id` as a standalone jump field (on non-choice elements) — removed from types after migration

### B3. Choice rules (apply now, guide future UI)

A choice is **linear** when all valid options point to the same block. It does not create a flow branch.
A choice is **structural** when two or more options point to genuinely different blocks. This MUST be reflected in the flow structure.

Currently this is derived by `sceneMigration.ts`. The target is for the editor UI to display this classification live.

### B4. Random branch target model

Branches remain block-level input (`SceneBlock.branches`). Whether they eventually map to a first-class `mainFlowNodes` entry or remain consumed directly by `resolveNonRoomExit` is a decision for a later stage. For now: do not expand the type system for this.

### B5. Editor authoring surface (target)

| What user edits | How |
|----------------|-----|
| Block order | Drag-to-reorder in main flow workspace |
| Choice option targets | Block target selector in ElementEditor |
| Random branch targets + weights | BranchModal (existing, unchanged) |
| Event exit | `end_event` element (existing) |

| What is derived | How |
|----------------|-----|
| `mainFlowNodes` | Rebuilt from block order + choice targets + branches + room entry points |
| Choice linear/branching badge | Computed from option targets |
| Main flow diagram | Rendered from `mainFlowNodes` |

Note: room node positions also participate in `mainFlowNodes` — a `kind: "room"` entry marks where the main flow enters a room. The rebuild must preserve these room insertion points.

---

## Part C: Transition Rules

### C1. During transition, both old and new paths coexist

The editor may simultaneously:
- Expose legacy UI (MainFlowGraphModal, completionAction for non-room)
- Provide new rebuild entry points

This is acceptable as long as legacy UI is **marked as compat/legacy** and new features do not build on it.

### C2. Rebuild is additive, not destructive

Running "Rebuild Main Flow" MUST NOT delete user-authored data. It generates `mainFlowNodes` from existing block order, choice targets, and branches. Fields it reads are not removed from the data model.

### C3. Target state is reached when

1. Editor no longer exposes `MainFlowGraphModal` as the primary flow editor
2. `completionAction` is hidden for non-room blocks
3. Rebuild-generated `mainFlowNodes` is the authoritative structure
4. Player compat paths for non-room `next_scene_id` and `completionAction` are deleted

---

> **Binding rule**: Any code change MUST treat Part A as current reality and Part B as destination. Do not implement against Part B as if Part A has already been completed.
