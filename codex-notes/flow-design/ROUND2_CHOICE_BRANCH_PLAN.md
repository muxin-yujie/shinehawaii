# Round 2: Choice / Branch 新模型

状态：第一轮完成后的规划文档。不要在第一轮执行。

---

## 1. 目标

把 choice（玩家选择分支）和 branch（随机分支）从旧元素级字段提升为 mainFlowNodes 的一等节点类型，统一在 MainFlowWorkspace 的 FlowEditor 里编辑。

---

## 2. 类型扩展

### MainFlowNode 从 2 种扩到 4 种

```ts
export type MainFlowNode =
  | { id: string; kind: "block"; blockId: string; nextNodeId?: string }
  | { id: string; kind: "room"; roomId: string; nextNodeId?: string }
  | { id: string; kind: "choice_branch"; label?: string; nextNodeId?: string; branches: ChoiceBranchItem[] }
  | { id: string; kind: "random_branch"; nextNodeId?: string; branches: RandomBranchItem[] };

export interface ChoiceBranchItem {
  id: string;
  label: string;           // 选项文本
  targetNodeId: string;     // 跳哪个 mainFlowNode
}

export interface RandomBranchItem {
  id: string;
  weight: number;           // 权重（相对比例）
  targetNodeId: string;     // 跳哪个 mainFlowNode
}
```

### SceneElement 旧字段处理

- `choiceOptions`：保留，但不再用于 flow 目标。`next_scene_id` 字段删除。choice 只作为交互点存在——"在这里给玩家选项"。
- `branches`：从 SceneBlock 移除，迁移到 mainFlowNodes 节点。

---

## 3. Editor 侧

### MainFlowWorkspace / FlowEditor

- FlowEditor 的 insert-on-edge 支持选 choice_branch 或 random_branch 类型
- 点击 choice_branch 节点：弹出分支编辑器（选项文本 + 目标节点选择器）
- 点击 random_branch 节点：弹出分支编辑器（权重 + 目标节点选择器）
- 目标节点选择器的候选列表 = 所有 mainFlowNodes（除了自己）

### ElementEditor

- choice 元素的 `next_scene_id` 字段已删除（第一轮已做）
- choice 元素保留 `choiceOptions[].text` 用于显示文本
- choice 元素与 flow 节点的关联：`choice_branch` 节点的 `branches[].label` 和 ElementEditor 里的 `choiceOptions[].text` 需要对应——编辑器负责保持同步

### BranchModal

- 废弃。随机分支编辑进 MainFlowWorkspace。
- `SceneBlock.branches` 字段保留为兼容读（Player 还要用它），但 editor 不再写。

---

## 4. Player 侧

### resolveNonRoomExit 扩展

当前只处理线性推进。第二轮加入分支判定：

```ts
// 伪代码
if (mainFlowNode.kind === 'choice_branch') {
  // 不自动跳——等玩家选
  return { kind: 'await_choice', nodeId };
}
if (mainFlowNode.kind === 'random_branch') {
  const picked = randomSelect(node.branches);
  return { kind: 'jump_to_node', nodeId: picked.targetNodeId };
}
```

### handleChoiceSelect 改造

收到玩家选择 → 找到当前 choice_branch 节点 → 跳到对应选项的 targetNodeId。

不再消费 `option.next_scene_id`。不再注入 `completionAction`。

---

## 5. 不能遗漏的情况

### 5.1 choice_branch 节点和 choice 元素的关系

一个 choice_branch 节点在 mainFlowNodes 里占一个位置。但对应的 choice 元素还在某个 block 的 elements 数组里。**它们是两个独立实体，需要关联。**

方案：choice_branch 节点存 `sourceBlockId` + `sourceElementId`，指向包含 choice 元素的 block 和 element。Player 播到那个元素时，暂停线性推进，等玩家选择，然后按 choice_branch 节点的分支跳转。

如果不加这个关联，Player 不知道"什么时候应该停住等玩家选"。

### 5.2 分支结束后回主线

choice_branch / random_branch 节点的 branches 各自指向不同目标。但**分支结束后的汇合点**怎么表达？

方案 A（简单）：每个 branch item 的 targetNodeId 就是下一站，没汇合点。不同分支走向完全不同。

方案 B（结构）：节点有 `mergeNodeId`，所有分支结束后回到同一节点。

第一版建议 A。B 的复杂度不值得过早引入。

### 5.3 room 内部 choice / branch

这次第一轮处理的是非 room。room 内部的 choice/branch 是另一套系统——`sceneFlowRuntime` 不依赖 mainFlowNodes。第二轮**不碰 room 内的 choice/branch**。它们继续用现有机制（choiceOptions + completionAction）。

### 5.4 choice 的"线性选择"和"结构性分支"

一个 choice 如果所有选项指向同一个目标，它是线性选择（选啥都一样，不产生分支）。如果指向不同目标，它是结构性分支。

FlowEditor 里应该只有"结构性分支"才创建 choice_branch 节点。"线性选择"继续留在 ElementEditor 里作为普通交互元素，不与 flow 关联。

### 5.5 旧数据里的 choice 和 branch

如果在第一轮和第二轮之间有旧数据手动加进来：Editor 的 flowAdapters 需要能检测到 choiceOptions 里的 `next_scene_id` 不一致，提示"这个 choice 需要升级到新模型"。

第一轮删了 rebuild / audit 工具后，这个检测能力需要重新实现——但可以简化为"数据校验器"而非"迁移器"。

### 5.6 Player 读口删除时机

第一轮不能删 Player 的 compat 读口。因为：

- 如果第一轮只关了 editor 写口但没清掉生产环境的旧 JSON，Player 还会碰到带 `next_scene_id` 的数据
- 必须确认所有线上数据都不包含旧字段，才能删读口

如果第一轮确实清空了全部场景数据，那可以在第一轮一并删。否则等到第二轮。

---

## 6. 不做的

- 不把 choice_branch / random_branch 做成自由连线图——仍然是"线性主干 + 局部分支"
- room 内部 choice/branch 不迁移到新模型——继续用 completionAction
- 不做分支嵌套（分支里再分支）——第一版约束：分支只出现在主线上

---

> 创建：2026-06-30（第一轮 plan review 后）
