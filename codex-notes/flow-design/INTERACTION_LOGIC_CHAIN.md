# 交互逻辑链总览

这份文档只做一件事：

- 把当前项目里“场景交互是怎么流动的”按实际代码串起来

它不是未来愿景文档，也不是重构提案合集。
它优先回答：

1. 现在 editor 在产出什么
2. player 真正在消费什么
3. 哪些字段是正式 authority
4. 哪些字段只是兼容层
5. 现在最乱的地方到底乱在哪里

---

## 1. 当前范围

本文先只看 `非 room`

暂时不展开：

- room 内部交互生命周期
- `leave_room`
- `hold`
- event-level ending 重构

原因很简单：

- 你当前最需要理顺的是“非 room 的主流程和分支”
- 这一层已经同时涉及 editor、migration、player、shared runtime

---

## 2. 当前正式语义

按现有共识，`非 room block` 只有 5 种正式出口语义：

1. 默认线性到下一个 block
2. `choice` 玩家选择分支
3. `branch` 随机分支
4. 进入一个 room
5. 结束事件

这 5 个是目标语义。

### 2.1 不再视为正式 authority 的旧字段

下面这些字段在非 room 里，应该视为兼容层，不是最终 authority：

- `SceneElement.next_scene_id`
- `choiceOptions[].next_scene_id`
- `SceneBlock.completionAction`
- `hold`

注意：

- “不是正式 authority” 不等于 “代码里已经完全不读了”
- 现在仓库里仍然有不少地方在消费它们

---

## 3. 三层 authority

当前最适合把非 room 流转拆成 3 层看。

### 3.1 元素层

职责：

- 当前元素如何播放
- 播放完后如何默认推进
- `choice` 如何作为交互点出现

不该承担：

- block 正式出口决策
- main flow 结构决策

### 3.2 block 出口层

职责：

- 一个 block 结束时，到底往哪里走

这层应该是非 room 运行时的核心判定层。

### 3.3 main flow 层

职责：

- 主流程默认线性顺序
- `choice` / `branch` 产生的局部分支
- 分支结束后回到主流程哪里

这层不是自由连线图。
这层更接近“线性主干 + 局部分叉”。

---

## 4. Editor -> Data -> Player 的真实链路

这里按代码真实调用链写，不按理想状态写。

### 4.1 Editor 产出层

#### A. 场景编辑

主要入口：

- `editor/src/pages/SceneDirector.tsx`
- `editor/src/pages/scene-director/panels/ElementEditor.tsx`

当前 editor 里，非 room 相关数据仍然分散在几套字段里：

- `mainFlowNodes`
- `choiceOptions[].next_scene_id`
- `SceneBlock.branches`
- `SceneBlock.completionAction`

也就是说：

- editor 还没有完全收口到一套正式 authoring model
- 目前仍是“新旧并存，mainFlowNodes 与旧字段混合存在”

#### B. 主流程可视化

主要入口：

- `editor/src/pages/scene-director/model/flowAdapters.ts`
- `editor/src/pages/scene-director/workspaces/MainFlowWorkspace.tsx`
- `editor/src/components/LinearFlowEditor.tsx`

当前 `flowAdapters.ts` 的现实含义不是“正式 runtime 规则”，而是：

- 把现有 scene 数据翻译成 editor 可视化节点
- 同时做一些结构检查

它会同时读取：

- `mainFlowNodes`
- `choiceOptions[].next_scene_id`
- `branches`
- `completionAction`

这说明：

- editor 侧的 flow 图，目前还是“消费混合语义”
- 它还不是只看正式 authority

#### C. 迁移 / 重建

主要入口：

- `editor/src/data/sceneMigration.ts`

这个文件已经包含一条很重要的链：

- 从旧 `next_scene_id`
- 检测真正的 branching `choice`
- 生成 `choice_branch`
- 回填 `mainFlowNodes`

这意味着：

- editor 这边其实已经有“把旧数据整理成主流程”的基础能力
- 只是 UI 和 authoring 规则还没有完全跟上

### 4.2 Shared runtime 层

主要入口：

- `shared/sceneFlowRuntime.js`

当前 shared runtime 主要负责的是：

- room 生命周期
- `mainFlowNodes` 中 room 节点之后如何衔接
- room block 的 `completionAction`

它并不负责完整的非 room 主流程分支图解释。

现实上它更像：

- room runtime
- 一部分 main flow / room 桥接器

### 4.3 Player 消费层

主要入口：

- `player/src/components/ScenePlayer.tsx`
- `player/src/state/nonRoomFlow.ts`
- `player/src/state/choiceFlow.ts`

#### A. `handleAdvance()`

当前它已经开始接入：

- `resolveNonRoomExit(...)`

也就是说：

- 非 room 推进已经有 resolver 化趋势

但 `resolveNonRoomExit(...)` 目前仍然会读：

- `block.branches`
- `currentElement.next_scene_id`

所以它还是兼容型 resolver，不是最终版 resolver。

#### B. `handleChoiceSelect()`

当前它接入：

- `resolveChoiceCompatibility(...)`

但这个 resolver 的实际行为还是：

- 有 `next_scene_id` 就跳
- room 内外分开处理

所以它本质上还是：

- 对旧 `choiceOptions[].next_scene_id` 的兼容消费

#### C. `finishBlock()`

当前现实状态：

- 非 room block 先尝试 L1 线性 / `mainFlowNodes`
- room block 继续消费 `completionAction`

但兼容层还没彻底退出：

- room 仍正式依赖 `completionAction`
- 非 room 的一些旧心智还残留在 surrounding code

#### D. `endEvent()`

这个点必须单独写清楚：

- 当前 `endEvent()` 不是“只看当前元素”
- 它会先在整段 `allElems` 里找第一个 `type === 'end_event'` 的元素

同时它还保留一条兼容逻辑：

- 读取当前元素 `next_scene_id`
- 直接跳 block

所以 event-level exit 这里仍然是混合态。

---

## 5. 现在真正存在的四套机制

如果说得再直接一点，当前非 room 流转不是“一套机制”，而是 4 套叠在一起。

### 5.1 `mainFlowNodes`

它表达：

- 主流程顺序
- room 节点位置

它是当前最接近正式 authority 的东西。

### 5.2 `choiceOptions[].next_scene_id`

它表达：

- choice 选项跳到哪个 block

问题：

- 这是元素级字段
- 它能表达目标，但不能单独表达“整个主流程结构”

### 5.3 `SceneBlock.branches`

它表达：

- 随机分支目标

这一套比 `choiceOptions[].next_scene_id` 更接近 block 出口语义。

### 5.4 `completionAction`

它表达：

- block 结束动作

问题：

- 对 room 来说它仍然是正式语义
- 对非 room 来说它现在又不应该继续做正式 authority

所以最危险的点不是“某个函数写得乱”，而是：

- 同一个项目里，字段 authority 还没有完全收口

---

## 6. 当前最关键的冲突点

### 冲突 1：Editor 还在同时编辑新旧语义

证据：

- `ElementEditor.tsx` 仍直接编辑 `choiceOptions[].next_scene_id`
- `SceneDirector.tsx` 仍直接编辑 `completionAction`
- `flowAdapters.ts` 同时读 `mainFlowNodes`、`next_scene_id`、`branches`、`completionAction`

影响：

- editor 还不是“只生产正式结构”
- player 就不得不继续保留兼容消费

### 冲突 2：Player 虽然开始 resolver 化，但 resolver 仍在兼容旧字段

证据：

- `player/src/state/nonRoomFlow.ts`
- `player/src/state/choiceFlow.ts`

影响：

- runtime 比以前更集中，但还没完全正式化
- 现在属于“结构开始收口，语义还没完全换代”

### 冲突 3：`mainFlowNodes` 负责主流程，但没有完全接管 choice / branch authoring

证据：

- migration 能生成 `mainFlowNodes`
- editor authoring 却还主要靠旧字段

影响：

- `mainFlowNodes` 更像“派生产物”而不是“唯一真相”

### 冲突 4：event-level exit 仍和 scene-internal flow 混着

证据：

- `endEvent()` 仍有独立兼容跳转
- `end_event` 元素自身和全局扫描并存

影响：

- 很容易在 review 时误判“出口 authority 到底在哪”

---

## 7. 当前最顺的交互逻辑链应该怎么理解

如果只从“你现在应该怎么理解系统”出发，最顺的一条链是下面这样。

### 7.1 非 room 主链

1. editor 维护非 room block 的顺序 / 主流程位置
2. `mainFlowNodes` 表达主链顺序
3. player 进入 scene 时，从 `mainFlowNodes` 入口或首 block 开始
4. 元素按默认顺序播放
5. block 结束时，再看是否触发正式出口语义

### 7.2 choice

1. `choice` 先是一个元素级交互点
2. 只有当多个选项指向不同有效目标时，它才成为结构性分支
3. 这种结构性分支应由 main flow 层理解
4. 现在代码里这件事仍主要靠旧 `next_scene_id` 字段推导出来

### 7.3 branch

1. `branch` 是 block 级随机出口
2. 它天然更接近 block 层 authority
3. 现在 player 已经通过 `resolveNonRoomExit(...)` 在统一入口处理它

### 7.4 room

1. 非 room 主链在某个节点进入 room
2. room 生命周期交给 `shared/sceneFlowRuntime.js`
3. room 完成后再回到 `mainFlowNodes` 的后继节点

这条链在工程上是目前最清晰的一条。

---

## 8. 我对当前实现的 review

下面这部分不是未来设计，是对当前仓库状态的评估。

### 8.1 正向结论

#### A. 项目已经不再是“纯散装”

因为现在至少已经有了几块清晰边界：

- `sceneMigration.ts` 开始承担整理旧数据的职责
- `flowAdapters.ts` 在做 editor 视图适配
- `nonRoomFlow.ts` / `choiceFlow.ts` 在做 player resolver
- `sceneFlowRuntime.js` 基本收在 room 生命周期

这说明项目已经开始有“层”的意识，不是完全野生拼接。

#### B. 非 room 的目标语义已经被说清楚了

这一点非常重要。

如果语义没先说清楚，后面任何 UI 和重构都会继续乱长。

现在至少已经确定：

- `choice` = 玩家选择分支
- `branch` = 随机分支
- 主流程不是自由图，而是线性主干 + 局部分支

#### C. 当前最值得继续推进的是 editor 产物收口

不是继续在 `ScenePlayer.tsx` 里修小洞。

因为真正的源头问题是：

- editor 还没有成为“唯一正确结构的生产者”

### 8.2 风险结论

#### A. 最大风险不是 runtime 崩，而是 authoring 语义继续双轨

如果 editor 继续让人同时编辑：

- `mainFlowNodes`
- `choiceOptions[].next_scene_id`
- `completionAction`

那 player 侧兼容层永远删不掉。

#### B. 当前 `mainFlowNodes` 更像派生产物，还不是单一真相

这是现在最需要扭转的工程状态。

#### C. `endEvent()` 仍然是独立危险点

它和非 room main flow 不是一回事。
后面要单独收，不要混进这轮 editor 整理里。

---

## 8.3 这轮改动后的最新状态

这部分只记录“这轮我自己动过之后，当前多了什么，没多什么”。

### A. 已新增的东西

1. 新增了现状梳理文档

- `codex-notes/INTERACTION_LOGIC_CHAIN.md`

2. editor 侧新增了一个低风险辅助入口

- `editor/src/data/sceneMigration.ts` 导出了 `rebuildSceneMainFlow(...)`
- `editor/src/pages/scene-director/workspaces/MainFlowWorkspace.tsx` 新增了“重建主流程”按钮和状态提示

这两个改动的真实作用只有一个：

- 让 editor 更容易把现有非 room 数据整理成 `mainFlowNodes`

它们不代表：

- editor 已经只生产正式语义
- player 已经只消费正式语义
- 四套机制已经收口

### B. 这轮没有完成的事

这轮明确没有完成：

- 没把 `choiceOptions[].next_scene_id` 从 editor authoring 中退掉
- 没把 `completionAction` 从非 room authoring 中退掉
- 没让 `mainFlowNodes` 成为 editor 唯一真相
- 没让 `ScenePlayer` 的非 room 路径只消费正式结构

### C. 我自己这轮代码 review 的结论

我自己这轮代码至少有两条需要明确记账：

1. `MainFlowWorkspace.tsx` 的新增按钮是“辅助重建入口”，不是架构收口

如果不写清楚，后面很容易被误读成：

- editor 现在已经按正式语义 authoring

实际不是。

2. 验证口径需要修正

这轮我尝试用：

- `npm -C editor run tsc -- --noEmit`

但 `editor/package.json` 并没有单独的 `tsc` script。

当前更准确的验证口径应该改成项目现有方式，例如：

- `npm -C editor run build`
- 或 `tsc -p editor/tsconfig.json --noEmit`

也就是说：

- 这轮我完成了“文档 + 入口”
- 但验证动作本身没有按最准确命令执行

这件事必须记在当前状态里，不能假装已经完整验证过。

## 9. 现在最适合的后续动作

如果按保守、可控、不会越改越乱的顺序，建议是：

### 第一步：先把 editor 的 authoring authority 写死

目标：

- 非 room 里，editor 明确谁是正式输入，谁是兼容输入

具体要做的不是大改 UI，而是先定规则：

- `choice` 什么时候算结构性分支
- `branch` 在 editor 里怎么声明
- `mainFlowNodes` 是手工编辑结果，还是由迁移/重建派生

### 第二步：让 editor 能一键重建并暴露问题

目标：

- 把 `sceneMigration.ts` 里已有逻辑变成可用工具

这一步是最值当的，因为它风险低，而且能直接帮助人工 review 数据结构。

### 第三步：再决定 `mainFlowNodes` 是“唯一真相”还是“结构缓存”

这是必须明确的一刀。

如果不做这个判断，后面 UI 会一直摇摆。

---

## 10. 当前一句话判断

当前项目不是“没救的乱”，而是已经到了一个很典型的阶段：

- 语义开始成型
- 兼容层还很多
- 真正该收的是 editor authoring authority，而不是继续在 player 层缝缝补补

---

最后更新：2026-06-30
