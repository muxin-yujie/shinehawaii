# Tech Debt Priorities

This file lists the current highest-risk technical debt areas in conservative priority order.

Goal:

- reduce accidental breakage
- help future rewrites stay scoped
- avoid spending energy on low-value cleanup first

## P1. Duplicated Type Definitions

Files:

- `editor/src/data/types.ts`
- `player/src/data/types.ts`

Why this is dangerous:

- protocol drift can happen silently
- editor and player may appear compatible while supporting different unions or optional fields
- changes feel local but leak into runtime behavior later

Known drift already observed:

- `LocationPoint.mapX/mapY`
- `SceneElement.routeAction`

Conservative handling:

- do not merge to shared in a rush
- first resolve known drift points explicitly
- keep a written diff record up to date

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

## P3. Encoding Damage

Where:

- comments
- Chinese labels
- some union strings
- some package metadata strings

Why this is dangerous:

- visual review becomes unreliable
- future edits may accidentally preserve corrupted strings as if they were valid content
- type comparisons and schema reviews become harder than they should be

Conservative handling:

- do not mix encoding cleanup with gameplay refactors
- fix file-by-file, intentionally
- prioritize files where corrupted text affects actual runtime strings before comments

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

1. preserve runtime contract
2. resolve type drift
3. isolate giant-file logic
4. clean persistence boundaries
5. fix encoding carefully

## Bottom Line

The project is not drowning in random debt.

It has a few concentrated pressure points:

- duplicated protocol types
- one oversized editor orchestrator
- encoding corruption
- mixed persistence boundaries

That is manageable. The main thing is to keep changes narrow and not “tidy everything” at once.
