# Non-Room Refactor Spec

这份文档是当前非 room 流转改造的明确执行方案。

它的作用只有两个：

- 固定这次改造已经确认的语义
- 约束后续代码重构不要再次发散

## 1. 适用范围

本方案只覆盖非 room 流转。

暂时不覆盖：

- room 内 block 流转
- `leave_room`
- `hold`
- event-level exit / ending 重构

## 2. 三层 authority

非 room 流转按三层理解：

1. 元素层
2. block 出口层
3. main flow 层

### 元素层

元素层负责：

- 当前元素如何播放完成
- 播放完成后如何默认推进到下一个元素
- `choice` 作为交互点如何出现

元素层不负责：

- block 结束后的正式出口语义
- 主流程分支图

结论：

- 元素层不是非 room 正式出口 authority
- `next_scene_id` 只允许作为兼容旧数据的过渡机制存在

### block 出口层

block 出口层负责：

- 一个非 room block 结束后往哪里去

这层是非 room 正式出口 authority。

### main flow 层

main flow 负责：

- 默认线性主干
- choice / branch 生成的局部分支
- 分支结束后的回主线位置

main flow 不是自由连线图。

## 3. 非 room block 的正式出口语义

非 room block 只需要 5 种出口语义：

1. 默认线性到下一个 block
2. choice 分支
3. branch 随机分支
4. 跳进一个 room
5. 结束事件

这 5 种语义是这次改造的正式目标。

以下内容不再视为非 room 正式出口语义：

- `next_scene_id`
- `completionAction`
- `hold`

## 4. choice 和 branch 的正式定义

### choice

`choice` 是玩家选择。

它分两种情况：

1. 线性 choice
2. 分支 choice

线性 choice：

- 只有一个有效后续
- 或多个选项最终没有形成结构性分叉

行为：

- 不创建 branch path
- 选完后继续主线

分支 choice：

- 至少两个不同的有效后续

行为：

- 创建 `choice_branch`
- 每个选项对应一条 branch path

### branch

`branch` 的正式含义是随机分支。

结论：

- `choice` = 玩家选择分支
- `branch` = 系统随机选择分支

如果不是随机，本质上就不应该建模成 `branch`。

## 5. main flow 结构约束

非 room 的目标结构不是自由 graph，而是：

- 默认线性主干
- 只有 `choice` 和 `branch` 才长出局部分支

第一版固定约束如下：

- 一个 block 最多只有一个关键结构点
- 分支结束后只允许回主线下一个位置
- branch path 第一版不进入 room

## 6. 运行时落地规则

目标运行时应该按 block 出口语义推进，而不是按散落字段到处跳。

正式目标顺序是：

1. 主线默认线性推进
2. 遇到线性 choice，选完继续主线
3. 遇到分支 choice，进入 `choice_branch`
4. 遇到随机 branch，进入 `random_branch`
5. 分支结束后回主线下一个位置
6. 特殊情况下进入 room 或结束事件

## 7. 兼容期原则

当前仓库里已经存在旧机制，所以改造分两层处理：

### 正式目标

- 非 room 只认 block 出口语义

### 兼容现实

在旧数据完全迁移前，运行时可以暂时兼容：

- 元素级 `next_scene_id`
- 旧的 `choiceOptions[].next_scene_id`
- 旧的 `completionAction`

但这些兼容逻辑只允许作为过渡层，不允许继续被强化成正式 authority。

## 8. 代码改造方向

非 room 这条线上，后续代码要逐步收口到一套统一判定结果。

目标方向：

1. `handleAdvance()` 只做推进入口和结果分发
2. 非 room 出口判定集中到独立 resolver
3. `finishBlock()` 不再作为非 room 旧语义集散地
4. `handleChoiceSelect()` 不再直接承载结构性流转 authority

## 9. 允许删除的旧冗余

只要新语义接稳，以下旧逻辑应逐步删除或停用：

- 非 room 中把 `next_scene_id` 当正式主流转机制
- 非 room 中消费 `completionAction`
- 非 room 中消费 `hold`
- 散落在 `handleAdvance()` / `finishBlock()` / `handleChoiceSelect()` 的重复跳转逻辑

## 10. 本文档的约束级别

从现在开始，这份文档是当前非 room 改造的执行基准。

如果代码现状和本文档冲突：

- 以本文档为目标
- 允许短期兼容
- 不允许把兼容层误当成最终方案继续扩建

## 11. Phase 5 Status: In Progress — compat consolidated, cleanup not finished

本轮是 **compat 归拢**，不是最终 cleanup。以下描述当前实际状态，不是完成态。

### Player 侧 — 已完成

- **non-room completionAction**: finishBlock() 死守卫 `if (!block.positionVariantId) return;` 已删。L1 块永不到达 CA 路径。CA 是 Room-only 正式机制
- **empty end_event 分支**: 已删

### Player 侧 — 仍保留的 compat 消费

- `resolveNonRoomExit()` 仍消费 element.next_scene_id 作为 compat fallback
- `resolveChoiceCompatibility()` 仍保留 `compat_jump_to_scene`（non-room）和 `compat_room_interaction`（Room）
- `endEvent()` 仍保留 element-level next_scene_id legacy jump
- `handleChoiceSelect()` 仍保留 Room compat injection（`completionAction` 注入）

这些路径已收口为单入口，但没有删除。最终 cleanup 是 Phase 6 的事。

### Editor 侧

- non-room completionAction: 保留可见但标注 `Compat · Legacy`，opacity 降低
- room block completionAction: 不变，正式

### 不在 Phase 5 范围

- preview — deferred
- room 内 completionAction — 正式，不受影响
- endEvent() / end_event / routeAction — deferred to Phase 6
- mainFlowNodes 类型扩展 — deferred
