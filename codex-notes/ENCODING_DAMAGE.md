# Encoding Damage

## Status: ✅ RESOLVED (2026-07-01)

All encoding damage has been repaired across:

| File | Damaged | Fixed |
|------|---------|-------|
| `player/src/components/ScenePlayer.tsx` | 6 (P0+P1) | ✅ (earlier fix) |
| `editor/public/data/default.json` | 29 lines | ✅ (2026-06-30) |
| `editor/public/data/default.json` | 1 char (`出���` → `出行`) | ✅ (2026-07-01) |
| `editor/public/data/default.json` | 1 char (`出���` → `出行`，第二处) | ✅ (2026-07-01) |
| `editor/public/data/default.json` | 2 chars (`记��` → `记挂`) | ✅ (2026-07-01) |
| `codex-notes/data-backups/default.backup.20260630-043310.json` | 94 chars | ✅ (2026-06-30) |

Damage pattern: Unicode replacement character (U+FFFD) in Chinese text fields (explanations, translations, categories).

## What was fixed in data files

Most damage affected dictionary entry explanations for Hawaiian cultural terms. Common patterns:
- `夏威夷语` corrupted in various lengths
- `旅行用语`/`旅行词汇` corrupted
- Individual words in longer explanation texts
- `交通&出行` tag had trailing `出���` → fixed to `出行`

All were restored based on context and common Hawaiian terminology knowledge.

---
> Last updated: 2026-07-01 (all encoding damage resolved)
