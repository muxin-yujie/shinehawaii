# Non-Room Semantic Questions

这份文件只记录一件事：

- **按当前代码 reality，non-room 还剩哪些真正涉及语义的问题**

它不是目标愿景文档，也不是历史设计回顾。

---

## 1. 当前代码快照

按当前工作树代码，non-room 已经进入一个“半收口”状态：

### 1.1 `ScenePlayer` 的现状

当前 `player/src/components/ScenePlayer.tsx` 里：

- non-room `choice` 已经**不再**走 `resolveChoiceCompatibility`
- non-room `choice` 已经**不再**按 `choiceOptions[].next_scene_id` 跳 block
- non-room `handleAdvance()` 已经**不再**按元素 `next_scene_id` 找下一个 block
- non-room `handleAdvance()` 在 block 末尾只看：
  - `advance_linear`
  - `finish_block`

同时：

- room choice 仍然会读取 `option.next_scene_id`
- room choice 仍然把这个 target 当成 room interaction / `choice_branch` 的输入

### 1.2 `nonRoomFlow.ts` 的现状

当前 `player/src/state/nonRoomFlow.ts` 还保留旧 contract：

- 输入里仍有：
  - `currentElement.next_scene_id`
  - `block.branches`
- 输出里仍有：
  - `jump_to_scene`

但现在 `ScenePlayer` 对 non-room 调用它时，已经只传：

- `isBlockEnd`

也就是说：

- helper 还保留旧语义
- caller 已经不再消费那部分旧语义

这说明现在代码已经出现一个很明确的现状：

> **non-room compat 运行时语义，已经在调用点被切掉了一半；helper 还没同步瘦身。**

### 1.3 `nonRoomNavigation.ts` 的现状

当前 `player/src/state/nonRoomNavigation.ts` 里：

- `getNextNonRoomIndexFromElement(...)` 仍然存在
- 它仍然依赖 `element.next_scene_id`

但当前 non-room 主推进已经不再使用它。

所以这部分现在更接近：

- 旧 compat 辅助函数残留

而不是：

- 当前 non-room 正式 authority

### 1.4 `choiceFlow.ts` 的现状

当前 `player/src/state/choiceFlow.ts` 仍然存在，但 non-room 已不再使用。

它的现实意义只剩：

- 旧 compat helper
- room choice 曾经的统一分流包装

---

## 2. 现在已经可以确认的事实

### 2.1 `end_event` 和 non-room 主推进是两层事

这一点已经很清楚：

- `end_event` 管事件退出
- non-room 主推进管 block 内和 block 之间怎么走

所以：

- `end_event` 已经可以继续按正式 authority 收
- non-room 剩余问题不该再混进 event-exit 讨论里

### 2.2 non-room 当前已经不再把 `next_scene_id` 当正式主推进 authority

至少在 `ScenePlayer` 这一层，当前代码 reality 已经是：

- non-room choice 不再按 `choiceOptions[].next_scene_id` 跳
- non-room 元素结束不再按 `SceneElement.next_scene_id` 跳

这不是目标愿景，而是当前代码事实。

### 2.3 当前最大问题不是“散”，而是“上下游 contract 漂移”

也就是：

- 调用方已经收口
- helper 和测试还没完全跟上

这和 earlier state 不一样。

Earlier state 是：

- 新旧语义并存，且都在活跃运行

Current state 更像：

- **运行时入口已经偏向新语义**
- **辅助层和文档层还停在过渡语义**

---

## 3. 当前真正剩下的语义问题

下面这些，才是当前还不能机械决定的部分。

### 3.1 non-room choice 的正式结构语义到底是什么

当前 non-room choice 在 runtime 里已经退化成：

- 选完就线性前进

这意味着当前代码没有正式表达：

- 分支 choice
- 线性 choice

待确认问题：

- non-room choice 未来是否仍然承担结构分支语义
- 如果承担，正式 authority 应落在哪：
  - `mainFlowNodes`
  - block 级结构节点
  - 还是新的 choice target model

### 3.2 non-room random branch 是否仍是当前阶段需求

从当前代码 reality 看：

- `nonRoomFlow.ts` 里还保留 `branches`
- 但 `ScenePlayer` non-room 路径已经不再把 `branches` 作为有效出口输入传入

这等价于：

- helper 还支持
- 当前主调用链已基本停用

待确认问题：

- 这是临时中间态，还是方向性放弃
- 如果保留随机 branch，正式语义应落在哪一层

### 3.3 `mainFlowNodes` 现在到底是“唯一真相”还是“主干真相”

按当前代码现实，更接近：

- `mainFlowNodes` 是主干 authority
- 但还不是所有 non-room 结构语义的完整承载层

待确认问题：

- 是否要把 non-room branching 也正式提升进 `mainFlowNodes`
- 还是只让 `mainFlowNodes` 管主干顺序，分支由别的正式结构承载

### 3.4 room choice target 还要不要继续借 `next_scene_id`

当前 room choice 仍然读取：

- `choiceOptions[].next_scene_id`

它现在还在工作，但字段语义并不干净。

待确认问题：

- room choice 是否应该有正式字段，比如 `targetBlockId`
- 还是允许 `next_scene_id` 继续只作为 room target 输入

---

## 4. 当前已经可以机械处理的部分

下面这些不再属于“语义问题”，而属于机械清理：

1. 删除 non-room 对 `choiceFlow.ts` 的依赖
2. 删除 non-room 对 `getNextNonRoomIndexFromElement(...)` 的依赖
3. 让 `nonRoomFlow.ts` 的 contract 和当前 caller 对齐
4. 清理还声称 non-room 依赖 `next_scene_id / branches` 的测试与注释
5. 保留 room 路径，不混删 room runtime 语义

---

## 5. 当前一句话判断

当前代码已经不是“文档里那个完全过渡态”了。

更准确的现状是：

> **non-room 主调用链已经开始按新语义收口，但 helper、测试、文档还没全部同步。**

所以现在最合适的动作不是继续空谈目标态，而是：

- 先把这层 reality 对齐
- 再决定 non-room choice / branch 的正式结构模型
