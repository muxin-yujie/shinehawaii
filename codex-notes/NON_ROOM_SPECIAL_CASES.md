# Non-Room Special Cases

这份清单只记录当前非 room 改造里已经确认、但容易被忽略的特殊情况。

目的只有两个：

- 防止后续重构把兼容现实误写成正式语义
- 给副程或后续整理任务一个统一对照表

## 1. 当前已经确认的特殊情况

1. `endEvent()` 不是只看当前元素。
   - Player 会先扫描整段 `allElems`
   - 取第一个 `type === 'end_event'` 的元素作为 event-level exit anchor
   - `routeAction` / `targetEventId` 都从这个元素读取

2. 非 room 里元素级 `next_scene_id` 仍然存在。
   - 现在它只应被视为兼容旧数据
   - 不能继续当正式主流转 authority

3. `choiceOptions[].next_scene_id` 仍然存在。
   - 当前 player 还在兼容消费
   - room 内和 non-room 会走不同兼容分支

4. 非 room block 的随机 `branches` 目前仍然是有效兼容出口。
   - 在运行时里它优先于元素级 `next_scene_id`
   - 但它应逐步收口到 block exit resolver，而不是散落在组件里

5. `completionAction` / `hold` 仍可能出现在旧数据里。
   - 对 non-room 来说，它们不是正式语义
   - 只能作为兼容层暂留

6. `finishBlock()` 和 `handleAdvance()` 历史上都承担过 non-room 出口判定。
   - 这正是当前要收口的地方
   - 正式目标是把 non-room 判定集中进 resolver

7. room 和 non-room 现在还不能混成一个统一出口模型。
   - room 仍然有独立运行时
   - 这一轮只收 non-room

## 2. 正式语义与兼容语义的边界

当前非 room 正式出口只认 5 种：

1. 线性到下一个 block
2. `choice` 分支
3. `branch` 随机分支
4. 进入 room
5. 结束事件

以下都不是正式语义，只是兼容现实：

- `next_scene_id`
- `choiceOptions[].next_scene_id`
- `completionAction`
- `hold`

## 3. 给副程的低风险任务

这些任务可以平行推进，风险低，适合副程处理：

1. 给 `codex-notes/` 做目录索引
   - 把各文档用途列清楚
   - 不改运行时代码

2. 补只读型测试
   - 给 `nonRoomFlow.ts`
   - 给 `choiceFlow.ts`
   - 给 `nonRoomNavigation.ts`
   - 只补行为覆盖，不改语义

3. 继续记录兼容点
   - 哪些字段是正式语义
   - 哪些字段只是兼容旧数据
   - 只写文档

4. 做编码修复清单
   - 列出哪些文件有中文乱码
   - 不直接大面积改源码

5. 做 editor / player 类型差异盘点
   - 只整理差异
   - 不做跨端大改

## 4. 不适合副程随手碰的东西

这些属于高风险区，不适合顺手改：

- `ScenePlayer.tsx` 的 scene exit 机制
- room runtime
- `shared/sceneFlowRuntime.js`
- `end_event.routeAction` 重定义
- editor / player / shared 三端同时改的类型统一

