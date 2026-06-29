# Codex Notes

This folder contains documentation created during conservative repository review and restructuring.

Purpose:

- keep model-generated notes in one place
- make future maintenance easier to read and update
- avoid scattering assistant-written docs across the repository root

## Current Files

- `PROJECT_MAP.md`
- `TYPES_DIFF.md`
- `PLAYER_DATA_USAGE.md`
- `FLOW_LAYER_PLAN.md`
- `TECH_DEBT_PRIORITIES.md`
- `../shared/gameData.types.ts`

## Maintenance Rule

If future work changes:

- data contracts
- runtime behavior
- flow-layer semantics
- editor/player coupling
- shared type draft shape

then update the matching note here as part of the same task.

These notes are meant to be maintained continuously, not written once and forgotten.

## Recommended Reading Order

1. `PROJECT_MAP.md`
2. `TYPES_DIFF.md`
3. `PLAYER_DATA_USAGE.md`
4. `FLOW_LAYER_PLAN.md`
5. `TECH_DEBT_PRIORITIES.md`
