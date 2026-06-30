# Compatibility Ledger

Tracks which mechanisms are official semantics, which are compatibility layers, and what to delete.

## Non-Room Flow

| Official | Compat | To Delete |
|----------|--------|-----------|
| `resolveNonRoomExit` — unified exit decision | `SceneElement.next_scene_id` as jump field | Delete `next_scene_id` field after data migration |
| `resolveChoiceCompatibility` — choice dispatch | `resolveChoiceCompatibility` uses `compat_` prefix on result kinds | Rename to `choice`, `room_interaction` (drop `compat_` prefix) |
| `MainFlowNode` chain — linear progression | `completionAction` (non-Room) — **now only reached for L4 Room blocks; L1 blocks use new path** | Delete `completionAction` from L1 path (already bypassed) |
| `createSceneFlowRuntime` — Room state machine | `handleChoiceSelect` line 903: runtime injection of `(curBlock as any).completionAction` to bypass flow layer | Delete injection after native flow handles choice branches |
| `SceneBlock.branches` + `resolveNonRoomExit` random branch | `SceneBlockBranch.next_scene_id` as branch target | Replace with `targetBlockId`; delete `branches[].next_scene_id` |
| `getBlockStartGlobalIndexBySceneId` — scene_id lookup | Direct blockId index (no longer needed once `next_scene_id` retired) | This function dies naturally with `next_scene_id` |
| — | `endEvent()` element-level `next_scene_id` jump (line 801, now marked `// Compat`) | Delete after all scene data migrated to `mainFlowNodes` |
| — | `if(false)` dead code blocks — **DELETED** (ex-L1 ordering in `finishBlock`, ex-unified exit in `handleAdvance`) | — |

## Room Flow

| Official | Compat | To Delete |
|----------|--------|-----------|
| `SceneFlowRuntime.completeBlock` | `completionAction` (Room) — legitimate Room mechanism | Do not delete |
| `positionVariantId` variant selection | — | — |

## Editor Side Legacy

| Official | Compat | To Delete |
|----------|--------|-----------|
| `MainFlowNode` editor UI | `next_scene_id` in ElementEditor / BranchModal / factories still used as default field | Sync-delete when Player side retires `next_scene_id` |
| `blockActions.ts` reconnection logic based on `completionAction` | — | Rewrite as flow-based reconnection after `completionAction` retires |
| `sceneMigration.ts` — now handles choice branches | — | — |

---

> **Principle**: Compatibility layers solve transition, not expand. New features do not build on compatibility layers.
