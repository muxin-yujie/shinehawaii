# Player Data Usage

This document summarizes what the `player/` runtime actually consumes from `GameData`.

Goal: separate:

- runtime-critical fields
- display/support fields
- lightly used or weakly enforced fields

This is a conservative reading based on `player/src/`, especially:

- `player/src/components/GameLoop.tsx`
- `player/src/components/MapView.tsx`
- `player/src/components/ScenePlayer.tsx`
- `player/src/state/game-state.ts`

## 1. Top-Level `GameData` Usage

The player actively reads all top-level arrays:

- `areas`
- `zones`
- `points`
- `characters`
- `events`
- `scenePrompts`
- `rewards`
- `assets`
- `dictionary`
- `endingRules`

But they are not all equally important.

## 2. Runtime-Critical Data

These are core to the game loop. Breaking them breaks progression.

### `events`

Strongly used by:

- map availability
- forced event routing
- event start
- event completion/unlock flow

Important fields actually used:

- `id`
- `name`
- `type`
- `day`
- `timeSlot`
- `pointId`
- `prerequisiteEventIds`
- `nextEventIds`
- `description`

Weak or unclear in player:

- `zoneId`
- `rewardIds`
- `dialogueId`

Observation:

- player progression currently keys much more strongly off `pointId`, `day`, `timeSlot`, and prerequisite chains than off some of the extra event metadata.

### `scenePrompts`

This is the biggest runtime payload after `events`.

Important fields actually used:

- `eventId`
- `sceneBlocks`
- `aiContext`
- `aiPrompt`
- `eventVariables`
- `actionRules`
- `rooms`
- `positions`
- `variants`
- `connections`
- `mainFlowNodes`

Observation:

- if `scenePrompts` are malformed, the whole scene runtime collapses even if map flow still works.

### `sceneBlocks`

Within `ScenePlayer`, these fields matter materially:

- `id`
- `backgroundAssetId`
- `musicAssetId`
- `characterAssetIds`
- `charPositions`
- `elements`
- `positionVariantId`
- `completionAction`
- `scene_id`
- `scene_name`

Fields that look more presentational or weakly relied on:

- `location`
- `timeOfDay`
- `weather`
- `mood`
- `transition`
- `sfxAssetIds`
- `branches` (depends on exact flow branch usage, but less central than `elements` and `completionAction`)

### `sceneElements`

This is runtime-critical.

Fields clearly used:

- `type`
- `speakerId`
- `textEn`
- `textZh`
- `firstLineEn`
- `firstLineZh`
- `aiConfig`
- `goal`
- `mood`
- `allowed_topics`
- `forbidden_topics`
- `max_turns`
- `completion_condition`
- `stop_keywords`
- `example_dialogue`
- `states`
- `choiceOptions`
- `rewardAssetId`
- `backgroundAssetId`
- `characterAssetIds`
- `showWhen`
- `routeAction`
- `targetEventId`

Observation:

- `SceneElement` is doing a lot. It is both content payload and control surface.

### `actionRules` / `eventVariables`

Strongly used in `ScenePlayer` + `dialogueRuntime`:

- initialize event state
- validate AI actions
- update event variables
- update room variables
- optionally unlock scene targets

These are real runtime contract fields now, not editor-side extras.

### `rooms` / `positions` / `variants` / `connections` / `mainFlowNodes`

Strongly used by `createSceneFlowRuntime(...)`.

If these are present but malformed:

- room navigation breaks
- variant selection breaks
- block entry/exit breaks

These are part of the engine contract, not optional decoration.

## 3. Map-Critical Data

These fields drive the map and travel loop.

### `areas`

Used in `MapView` for grouping and display.

Fields clearly used:

- `id`
- `name`
- `emoji`
- `description`
- `mapX`
- `mapY`

Observation:

- `mapX/mapY` are used at `area` level in player map rendering.

### `zones`

Used in:

- area -> zone -> point grouping
- zone day availability checks in `game-state.ts`

Fields clearly used:

- `id`
- `areaId`
- `name`
- `description`
- `availableDays`

Possibly less critical:

- `emoji`
- `availableTimeSlots`

### `points`

Used in:

- unlock state
- travel availability
- event lookup
- scene exit dialogue history location labeling
- map display

Fields clearly used:

- `id`
- `name`
- `emoji`
- `zoneId`
- `description`
- `availableDays`
- `availableTimeSlots`
- `mainFunction`
- `backgroundAssetId`

Also present in player type:

- `mapX`
- `mapY`

Observation:

- `mapX/mapY` are currently defined on `LocationPoint` in player types, but player `MapView` appears to position by `area.mapX/mapY`, not point coordinates.
- this makes point-level coordinates a schema drift risk but not obviously a runtime-critical field today.

## 4. Dialogue / Presentation Data

### `characters`

Clearly used by scene runtime.

Important fields actually used:

- `id`
- `name`
- `emoji`
- `role`
- `personality`
- `speaking`
- `exampleDialogue`
- `gender`
- `voice`
- `background`

Used less critically or mostly as profile metadata:

- `age`
- `nationality`
- `firstMeetPointId`
- `farewellPointId`
- `portraitAssetId`
- `infoLayers`

Observation:

- player dialogue runtime mainly cares about speaker lookup and AI prompt context.

### `assets`

Strongly used for:

- backgrounds
- character portrait URLs
- music asset resolution

Important fields:

- `id`
- `type`
- `url`

Weaker fields:

- `name`
- `description`

### `dictionary`

Strongly used for:

- inline highlighting
- auto-collection of `{word}` markers
- dictionary overlay
- audio references

Fields clearly used:

- `id`
- `word`
- `translation`
- `explanation`
- `phonetic`
- `audio`
- `type`
- `source`
- `tags`

Likely less central to core loop:

- `category`
- `npcIds`
- `bonusHint`

## 5. Ending / Reward Data

### `endingRules`

Used directly by `isEndingReached(...)`.

Important fields:

- `conditions`

Also likely used for final presentation later:

- `resultTitle`
- `resultDescription`

Observation:

- in current gameplay flow, ending trigger logic matters more than ending presentation richness.

### `rewards`

Top-level `rewards` array is present, but player runtime seems to rely more on collected reward ids and `rewardAssetId` references inside scene elements than on rich top-level reward object consumption.

This suggests:

- top-level reward definitions may be structurally important to the broader content model
- but current player runtime may not be deeply coupled to all reward fields yet

## 6. Likely Over-Specified Or Underused Today

These fields may exist more for authoring richness than current runtime dependence:

- `GameEvent.zoneId`
- `GameEvent.rewardIds`
- `GameEvent.dialogueId`
- many `Reward` metadata fields
- some `Character` biography/profile fields
- some `SceneBlock` atmosphere fields
- some `DictionaryEntry` enrichment fields

This does not mean they are bad.
It means they are not the first fields to protect when doing conservative runtime-preserving refactors.

## 7. Practical Takeaway

If preserving player behavior is the goal, protect these first:

1. event scheduling and prerequisite fields
2. scene prompt flow structure
3. scene block + element execution fields
4. room/position/variant/mainFlow runtime fields
5. character lookup + AI context fields
6. assets URLs/types
7. dictionary word/audio fields
8. ending conditions

## 8. Bottom Line

The current player runtime is mainly driven by:

- `events`
- `scenePrompts`
- nested scene flow structures
- `characters`
- `assets`
- `dictionary`
- `endingRules`

The content model is richer than what the player strictly needs today. That is useful: it means future features have room to grow. It also means conservative cleanup should preserve the runtime-critical slice first, rather than treating every field as equally dangerous.
