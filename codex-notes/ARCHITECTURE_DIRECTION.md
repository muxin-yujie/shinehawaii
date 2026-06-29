# Architecture Direction

最后更新：2026-06-30

## 目标

为了让后续 vibecoding 更快、更稳，这个项目的长期方向不是继续让 editor / player / preview 各自长一套逻辑，而是逐步收成：

- 一个共享数据真相层
- 一组共享 flow / runtime 引擎
- editor / player / preview 作为薄壳

一句话：

- `shared/` 负责规则和结构
- `editor/` 负责编辑和展示
- `player/` 负责运行和渲染

---

## 一、长期结构方向

### 1. Shared Contract

统一放在 `shared/`：

- 游戏数据类型
- schema / normalize / compat
- flow 结构定义
- 条件判断定义

目标：

- editor 不再维护一套独立真相
- player 不再重复解释一套相近结构
- preview 不再自带一套近似 runtime

### 2. Shared Engine

统一放在 `shared/flow`、`shared/conditions`、`shared/event`：

- non-room flow 规则
- room flow 规则
- runtime 状态推进
- event-level exit
- flow 校验
- rebuild / migration

目标：

- 所有关键规则尽量变成纯函数或纯状态机

### 3. Thin Editor Shell

editor 负责：

- 编辑输入
- 调共享 rebuild / validate / derive
- 显示错误、图和面板

editor 不负责：

- 自己发明 runtime 规则
- 自己维护另一套 flow authority

### 4. Thin Player Shell

player 负责：

- 启动共享 runtime
- 把 runtime state 渲染成 UI

player 不负责：

- 在组件里散写非 room 出口优先级
- 同时把多套 legacy 字段当正式 authority

---

## 二、推荐目录草案

```txt
shared/
  data/
    gameData.types.ts
    gameData.schema.ts
    gameData.normalize.ts
    gameData.compat.ts

  flow/
    nonRoom/
      nonRoomTypes.ts
      nonRoomResolver.ts
      nonRoomValidation.ts
      nonRoomMigration.ts
      nonRoomGraph.ts
    room/
      roomTypes.ts
      roomResolver.ts
      roomValidation.ts
    runtime/
      sceneFlowRuntime.ts
      sceneFlowState.ts
      sceneFlowActions.ts

  conditions/
    conditionTypes.ts
    conditionEvaluator.ts

  event/
    eventExitTypes.ts
    eventExitResolver.ts

  utils/
    ids.ts
    collections.ts

editor/
  src/
    adapters/
      sceneToEditorView.ts
      editorToSharedDraft.ts

    features/
      scene-flow/
        workspaces/
        panels/
        components/
        hooks/
      room-flow/
        workspaces/
        panels/
        components/

    services/
      rebuildMainFlow.ts
      validateSceneFlow.ts

player/
  src/
    adapters/
      sceneToRuntime.ts
      runtimeToPlayerView.ts

    features/
      scene-player/
        components/
        hooks/
      map/
        components/
        hooks/

    services/
      startSceneRuntime.ts
```

---

## 三、模块职责

### `shared/data`

职责：

- 定义 `GameData` / `ScenePrompt` / `SceneBlock` / `SceneElement`
- 处理 normalize / compat

不应该放：

- React
- UI badge
- editor panel 状态

### `shared/flow/nonRoom`

职责：

- non-room 正式出口语义
- choice 线性 / 分支判定
- random branch 判定
- main flow rebuild
- flow 校验

### `shared/flow/room`

职责：

- room 位置 / 变体 / 连接
- room block completion
- return_position / leave_room

### `shared/flow/runtime`

职责：

- 当前 node / room / block / element 状态
- 统一推进 API

理想形态：

```ts
runtime.advance()
runtime.selectChoice(optionId)
runtime.completeBlock()
runtime.enterRoom(roomId)
runtime.leaveRoom()
```

### `shared/event`

职责：

- `end_event`
- `routeAction`
- `targetEventId`
- event-level exit 优先级

这块应当独立于 non-room 主流程收口。

---

## 四、图和预览的定位

以后这些都应该是派生视图，而不是独立语义：

- Main Flow Graph
- Branch Graph
- Room Graph
- Preview Flow

正确方向：

- 先有共享语义
- 图只是把语义画出来

不正确方向：

- 图自己成为一套新的 authority

---

## 五、兼容层策略

compat 可以存在，但必须单独记账。

建议长期保持：

- `codex-notes/COMPAT_LEDGER.md`
- 代码中显式标注 `compat`

原则：

- compat 可以保留
- compat 不能继续扩建
- compat 不能伪装成正式架构

---

## 六、未来加功能的标准顺序

以后新增 flow / scene 规则，建议固定顺序：

1. 先写目标语义文档
2. 先改 shared type
3. 再写 shared 纯逻辑
4. 再接 editor
5. 再接 player
6. 最后补 preview / graph

这样可以减少多端返工。

---

## 七、最值得优先统一的东西

按长期收益排序，优先统一：

1. `shared` 数据类型
2. non-room flow resolver / rebuild / validation
3. shared runtime
4. event exit 独立 resolver

---

## 八、一句话原则

如果一个规则需要：

- editor 写一次
- player 写一次
- preview 再写一次

那它就还没进对地方。

---

## 九、和当前重构线的关系

这份文档是长期方向，不是当前阶段的直接施工清单。

当前非 room 重构仍然按阶段推进：

- Phase 1：规则文档
- Phase 2：editor rebuild / visibility
- Phase 3：editor authoring surface
- Phase 4：player non-room resolver
- Phase 5：compat cleanup
- Phase 6：event exit separation

阶段状态看：

- `codex-notes/NON_ROOM_REFACTOR_STATUS.md`
