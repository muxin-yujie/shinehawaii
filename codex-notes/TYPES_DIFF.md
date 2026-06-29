# Types Diff

This document compares:

- `editor/src/data/types.ts`
- `player/src/data/types.ts`

Goal: identify meaningful protocol drift without changing any runtime code yet.

Reference draft:

- `shared/gameData.types.ts`

That shared file is currently a convergence draft only. It is not yet the live source of truth for editor/player imports.

## Overall Judgment

The two files are still largely the same schema family. This is good news.

Most exports are mirrored across editor and player:

- location / event / reward / asset types
- scene prompt / block / element hierarchy
- room / position / variant / connection
- AI NPC config
- action rules and event variables
- dictionary and top-level `GameData`

The current risk is not total divergence. The current risk is **small semantic drift hiding inside “mostly the same” files**.

## High-Signal Differences

### 1. `LocationPoint` drift

`player/src/data/types.ts` includes:

- `mapX?: number`
- `mapY?: number`

`editor/src/data/types.ts` does not.

Why this matters:

- if map markers are authored or persisted through `LocationPoint`, player already expects optional point coordinates
- editor-side tooling may not expose or preserve these fields intentionally

Suggested judgment:

- treat this as a real schema difference, not cosmetic

### 2. `SceneElement.routeAction` drift

Editor:

- `routeAction: 'next_event' | 'return_map'`

Player:

- `routeAction: 'next_event' | 'return_map' | 'ending'`

Why this matters:

- player runtime has already widened the contract
- editor cannot explicitly author the full player-side union
- future scene authoring may silently exclude an ending route even if runtime supports it

Suggested judgment:

- this is currently the most important protocol drift

### 3. Runtime-only types exist only in player

Only in `player/src/data/types.ts`:

- `GamePhase`
- `EventEndResult`
- `RuntimeGameState`

Why this matters:

- this is not a bug by itself
- these are runtime-facing types, so it is reasonable they only exist in player
- but they are good candidates for a future `shared` runtime types file if editor preview starts depending on them more directly

Suggested judgment:

- acceptable for now
- worth tracking if editor preview grows deeper runtime coupling

### 4. Editor-only application shell types

Only in `editor/src/data/types.ts`:

- `PageKey`
- `ValidationError`
- `EventRuntimeState`

Why this matters:

- `PageKey` and `ValidationError` are clearly editor-only and should stay local
- `EventRuntimeState` is more ambiguous because it is close to runtime protocol

Suggested judgment:

- `PageKey` and `ValidationError`: safely editor-local
- `EventRuntimeState`: candidate for future shared extraction if reused outside editor

## Low-Signal Differences

These do not currently look structurally dangerous:

- export order differences
- declaration order differences
- comments
- icon literals in `DICT_CATEGORIES` / `SCENE_TRANSITIONS`

Some of those areas also suffer from encoding damage, which makes them look more different than they really are.

## Encoding Warning

Both files contain garbled Chinese text in string unions, comments, or labels.

This is a separate problem from schema drift, but it makes type review harder and raises risk when editing:

- unions may become visually misleading
- labels and icons may look inconsistent even when semantics match
- future manual merges will be harder than they should be

Suggested judgment:

- do not mass-edit these files casually
- fix encoding intentionally, not opportunistically during unrelated work

## Current Shared-Core Candidates

If a future consolidation happens, these are the best candidates for a truly shared data contract:

- `LocationArea`
- `LocationZone`
- `LocationPoint`
- `Character*`
- `GameEvent`
- `Reward`
- `Asset`
- `Condition*`
- `ScenePrompt`
- `SceneBlock`
- `SceneElement`
- `Room*`
- `MainFlowNode`
- `AiNpcConfig`
- `EventVariable`
- `ActionRule*`
- `DictionaryEntry`
- `GameData`

These should move only after the drift points above are resolved.

## Recommended Next Step

Before any shared-type extraction, do this in order:

1. decide the canonical shape of `LocationPoint`
2. decide whether `SceneElement.routeAction` officially supports `'ending'`
3. leave editor-only shell types local
4. leave player-only runtime types local unless preview runtime starts needing them

Current draft decisions reflected in `shared/gameData.types.ts`:

- `LocationPoint.mapX/mapY` are retained as optional fields
- `SceneElement.routeAction` includes `'ending'`

## Bottom Line

Right now the two type files are still close enough that a careful unification is realistic.

The only differences that look immediately dangerous are:

- `LocationPoint.mapX/mapY`
- `SceneElement.routeAction` union mismatch

Everything else is mostly organization debt, runtime-local typing, or encoding noise.
