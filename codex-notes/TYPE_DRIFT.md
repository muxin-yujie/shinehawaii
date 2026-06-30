# Editor / Player 类型差异盘点

## 当前状态：已统一 ✅

2026-06-30 完成类型统一：
- `shared/gameData.types.ts` 成为唯一类型来源
- `editor/src/data/types.ts` → 从 shared re-export
- `player/src/data/types.ts` → 从 shared re-export + 保留运行时类型

## 统一前差异（已修复）

| 差异 | Editor | Player | 修复 |
|------|--------|--------|------|
| `LocationPoint.mapX/mapY` | ❌ 没有 | ✅ 有 | shared 用宽版本（有） |
| `SceneElement.routeAction` | 少 `'ending'` | 有 `'ending'` | shared 用宽版本（有） |

## 统一前纯展示差异（已统一为 emoji）

| 项 | 旧 Editor | 旧 Player | 现统一 |
|----|-----------|-----------|--------|
| `DICT_CATEGORIES` 图标 | emoji（🌺🍹🏄…） | 字母（A F S…） | emoji |
| `SCENE_TRANSITIONS` 图标 | emoji（➖🌫️…） | 符号（○◐…） | emoji |
| `SCENE_TRANSITIONS` label | `模糊化清` | `模糊转清` | `模糊化清` |

## 仅 Player 独有的运行时类型

- `GamePhase`：`'map' | 'scene' | 'ending'`
- `EventEndResult`：事件退出的返回值结构
- `RuntimeGameState`：运行时全量状态快照

均保留在 `player/src/data/types.ts`。

## 统一后架构

```
shared/gameData.types.ts  ←── 唯一类型来源
        ↑                    ↑
   editor/types.ts      player/types.ts
   (纯 re-export)       (re-export + 运行时类型)
```

---
> 最后更新：2026-06-30（类型统一完成）
