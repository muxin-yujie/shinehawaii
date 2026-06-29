# Editor / Player 类型差异盘点

## 当前状态

两个文件结构基本一致，差异集中在少数几个字段。未出现大规模 drift。

## 实质性差异（影响运行时行为）

| 差异 | Editor | Player | 以哪个为准 |
|------|--------|--------|----------|
| `LocationPoint.mapX/mapY` | ❌ 没有 | ✅ 有 `mapX?: number; mapY?: number` | Player（地图渲染需要） |
| `SceneElement.routeAction` | `'next_event' \| 'return_map'` | 多了 `\| 'ending'` | Player（ending 路由已生效） |

## 纯展示差异（不影响数据流向）

| 差异 | Editor | Player |
|------|--------|--------|
| `DICT_CATEGORIES` 图标 | emoji（🌺🍹🏄…） | 字母（A F S…） |
| `SCENE_TRANSITIONS` 图标 | emoji（➖🌫️…）+ `模糊化清` | 符号（○◐…）+ `模糊转清` |

## 仅 Player 独有的运行时类型

- `GamePhase`：`'map' | 'scene' | 'ending'`
- `EventEndResult`：事件退出的返回值结构
- `RuntimeGameState`：运行时全量状态快照

这些都是正常的运行时类型，不需要搬进 Editor。

## 仅 Editor 独有

无。所有 Editor 类型在 Player 中都有对应。

## 共享草案

`shared/gameData.types.ts` 已经是合理的收敛目标——包含了两种实质性差异的"宽"版本（`mapX/mapY` + `routeAction: 'ending'`），排除了运行时类型和展示常量。

---

> 最后更新：2026-06-30（基于 TYPES_DIFF.md + 重新全量对比）
