# Project Map

This repository is a content-driven interactive travel game prototype with four main layers:

- `editor`: authoring tool for locations, events, characters, rewards, dictionary, and scene flow
- `player`: playable runtime for map exploration, event triggers, scenes, and ending flow
- `server`: AI, translation, TTS, and speech-token endpoints
- `shared` / `core`: reusable runtime logic shared across editor preview and player

## 1. What This Project Is

The core shape is:

`GameData -> map/event selection -> scene flow -> dialogue/runtime logic -> event exit -> map or next event`

This is not just a static visual novel or vocabulary app. It already contains:

- map-based travel progression
- event scheduling by day and time slot
- scene blocks and scene elements
- room / position / variant flow
- AI NPC dialogue with rule-gated actions
- dictionary collection and audio playback

## 2. Main Directories

### `editor/`

Purpose: create and edit `GameData`.

Important files:

- `editor/src/EditorApp.tsx`
  Main editor shell. Handles project loading, persistence, navigation, undo/redo, export/import.
- `editor/src/data/types.ts`
  Editor-side data model definitions.
- `editor/src/data/storage.ts`
  IndexedDB + local file persistence and migration entry.
- `editor/src/pages/SceneDirector.tsx`
  Large orchestration component for scene authoring.

Important subfolders:

- `editor/src/pages/scene-director/context/`
  Shared scene-director selection/context state.
- `editor/src/pages/scene-director/model/`
  Lower-risk logic worth preserving and growing:
  - `blockActions.ts`
  - `factories.ts`
  - `flowAdapters.ts`
  - `constants.ts`
- `editor/src/pages/scene-director/preview/`
  Preview runtime glue between editor and shared/core logic.
- `editor/src/pages/scene-director/workspaces/`
  Split UI for main flow, room map, position states, variant content.
- `editor/src/pages/scene-director/components/`
  Graph modals, editors, and helper UI pieces.

### `player/`

Purpose: load exported game data and run the game loop.

Important files:

- `player/src/App.tsx`
  Loads `default.json` or imported JSON and boots the game.
- `player/src/components/GameLoop.tsx`
  Top-level runtime reducer and phase switching.
- `player/src/components/ScenePlayer.tsx`
  Scene execution and user-facing interaction layer.
- `player/src/state/game-state.ts`
  Pure game-state rules for day/time/event progression.
- `player/src/data/types.ts`
  Player-side data model definitions.

### `server/`

Purpose: isolate AI and audio features from the front end.

Important files:

- `server/index.js`
  Main HTTP server and route registration.
- `server/ai.js`
  AI request handling.
- `server/azure-tts.js`
  Azure TTS adapter.
- `server/tts.js`
  Edge/WebSocket TTS fallback path.

### `shared/`

Purpose: shared runtime utilities and pure logic.

Important files:

- `shared/gameData.types.ts`
  Draft convergence target for future shared data-contract unification. Not wired into editor/player imports yet.
- `shared/sceneFlowRuntime.js`
  Room lifecycle and scene-flow state machine.
- `shared/roomRuntime.js`
  Room navigation / condition-based resolution.
- `shared/conditionEvaluator.js`
  Shared rule evaluation.
- `shared/aiPipeline.js`
  AI response parsing and prompt pipeline helpers.

### `core/`

Purpose: additional runtime logic shared by preview and player.

Important files:

- `core/dialogueRuntime.js`
  Framework-agnostic dialogue engine.
- `core/stageLayout.ts`
  Stage layout helpers.

## 3. Current Stable Core

If doing conservative cleanup, these are the files to treat as the current gameplay core:

- `shared/gameData.types.ts` (draft protocol convergence target, not runtime source yet)
- `player/src/state/game-state.ts`
- `shared/sceneFlowRuntime.js`
- `shared/roomRuntime.js`
- `shared/conditionEvaluator.js`
- `core/dialogueRuntime.js`

These files define the actual rules of play, or the intended shared contract, more than the large UI files do.

## 4. Current High-Risk Areas

These are not necessarily bad, but they are the most likely to create maintenance pain:

- `editor/src/pages/SceneDirector.tsx`
  Very large orchestration component with mixed UI, selection, mutations, preview glue, and workflow logic.
- duplicated data model definitions
  `editor/src/data/types.ts` and `player/src/data/types.ts` should be compared carefully before structural edits.
- text encoding damage
  Several source files contain garbled Chinese comments or strings. This should be fixed carefully and intentionally.
- mixed persistence strategy
  `editor/src/data/storage.ts` writes to IndexedDB and also tries to persist through `/api/data/save`.

## 5. Things That Are Probably Safe To Ignore For Now

- `node_modules/`
- `dist/`
- generated cache assets
- Electron packaging details unless packaging is the current goal

Also note:

- `.backup/` exists and likely contains recovery snapshots from earlier rewrites
- there are design notes at the repo root:
  - `设计大全.md`
  - `设计纲要-玩法机制中心.md`
  - `设计纲要-Block流转架构深度分析.md`

These are useful as intent documents, not runtime truth.

## 6. Conservative Rebuild Order

If rebuilding later, the safest order is:

1. freeze and document the data contract
2. use `shared/gameData.types.ts` as the draft convergence target, then compare editor/player drift against it
3. protect shared runtime behavior with focused tests
4. reduce `SceneDirector` surface by extracting UI-facing pieces around existing model/runtime code
5. adapt player and server only after the contract is stable

## 7. Suggested Near-Term Work

Low-risk, high-yield tasks:

- create a single written source of truth for shared data types
- document which fields in `GameData` are actually used by player runtime
- add more tests around scene-flow and dialogue behavior
- isolate encoding issues before doing larger text edits
- keep feature work out of `SceneDirector.tsx` unless necessary

## 8. One-Line Summary

This project already has a real game/runtime core. The safest path is to preserve the protocol and engine behavior first, then gradually reduce editor complexity around it.
