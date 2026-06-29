# Encoding Damage

## Affected Files

Only one: `player/src/components/ScenePlayer.tsx`

## By Priority

### Fixed — Jun 30
- ~~Line 787: Reward popup emoji + "奖励" text~~ ✅
- ~~Line 1282: Dialogue history `<h2>` title~~ ✅
- ~~Line 1283: Dialogue history `<p>` subtitle~~ ✅
- ~~Line 1292: Empty state "还没有对话记录"~~ ✅

### P1 — Comments, readability only (~70 lines)

Corrupted `//` comments cover: section dividers (`───` → garbled), function descriptions, inline comments.

### P2 — No other files affected

All other directories are clean: editor/src, shared/, core/, server/.

## Repair Discipline

- P0 is done — 4 runtime strings fixed
- P1 comments: batch-fix separately, never mix with feature changes
- No full-file rewrites — corrupts unbroken sections

---

> Last updated: 2026-06-30 (P0 fixed)
