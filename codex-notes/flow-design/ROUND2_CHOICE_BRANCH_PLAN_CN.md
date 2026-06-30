# 第二轮：Choice / Branch 新模型

状态：第一轮完成后的规划文档。第一轮执行中不要碰。

---

## 1. 目标

把 choice（玩家选择分支）和 branch（随机分支）从旧元素级字段升级为 mainFlowNodes 的一等节点类型，统一在 MainFlowWorkspace 的 FlowEditor 里编辑。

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
  targetNodeId: string;     // 跳到哪个 mainFlowNode
}

export interface RandomBranchItem {
  id: string;
  weight: number;           // 权重（相对比例）
  targetNodeId: string;     // 跳到哪个 mainFlowNode
}
```

### 旧字段怎么处理

- `choiceOptions`：保留，但不再承载 flow 目标。`next_scene_id` 字段删除。choice 只作为交互点存在——"在这里弹选项让玩家选"。
- `branches`：从 SceneBlock 移除，迁移到 mainFlowNodes 节点里。

---

## 3. Editor 侧

### 主流程工作区 / FlowEditor

- FlowEditor 的 edge insert 功能支持在边上插入 choice_branch 或 random_branch 节点
- 点击 choice_branch 节点：弹出分支编辑器（选项文本 + 每个选项的目标节点）
- 点击 random_branch 节点：弹出分支编辑器（权重 + 每个分支的目标节点）
- 目标节点候选列表 = 所有 mainFlowNodes（排除自己，排除跨边界的非法目标）

### ElementEditor

- choice 元素的 `next_scene_id` 已删（第一轮的事）
- choice 元素保留 `choiceOptions[].text`，只用来显示文本，不存跳转目标
- 元素和 flow 节点的关联：choice_branch 节点需要记录自己对应哪个 block 的哪个 choice 元素，editor 负责两边同步

### BranchModal

- 废弃。随机分支编辑全部迁进 MainFlowWorkspace。
- `SceneBlock.branches` 字段保留但不产新值，Player 可能还要读旧数据。

---

## 4. Player 侧

### resolveNonRoomExit 扩展

当前只处理线性推进。第二轮加入分支：

```ts
if (mainFlowNode.kind === 'choice_branch') {
  // 不自动跳——停住等玩家选
  return { kind: 'await_choice', nodeId };
}
if (mainFlowNode.kind === 'random_branch') {
  // 按权重随机选一个分支
  const picked = randomSelect(node.branches);
  return { kind: 'jump_to_node', nodeId: picked.targetNodeId };
}
```

### handleChoiceSelect 改造

收到玩家选择 → 找到当前 choice_branch 节点 → 跳到对应选项的 targetNodeId。

不再读 `option.next_scene_id`，不再往 block 上注入 `completionAction`。

---

## 5. 不能遗漏的情况

### 5.1 choice_branch 节点和 choice 元素不是同一个东西

一个 choice_branch 节点在 mainFlowNodes 里代表一个分叉点。但对应的 choice 元素还在某个 block 的 elements 数组里——那个元素负责实际弹出选项让玩家点。

它们是两个独立实体，必须关联。方案：choice_branch 节点存 `sourceBlockId` + `sourceElementId`。Player 播到那个元素时暂停线性推进，等玩家选择，然后按 choice_branch 节点的分支数组跳转。

**不加这个关联，Player 不知道什么时候该停住等玩家选。**

### 5.2 分支结束后的汇合点

choice_branch / random_branch 的每个分支指向不同目标。但分支结束后要不要回到同一个汇合点？

- 方案 A（推荐）：不做汇合。每个 branch 的 targetNodeId 就是各自的下一站，不同分支走不同路线。
- 方案 B（复杂）：节点上加 `mergeNodeId`，所有分支结束后回到同一个节点。

第一版用 A。B 的复杂度暂时不值得。

### 5.3 room 内部的 choice / branch 不碰

这次第二轮只管非 room。room 内部的 choice/branch 走的是 `sceneFlowRuntime` 那套，不依赖 mainFlowNodes。**别顺手改。**

### 5.4 线性选择和结构性分支要区分

一个 choice 如果所有选项都指向同一个目标，它就不是分支——它是线性选择（选啥结果一样）。

FlowEditor 里只给结构性分支（选项指向不同目标）创建 choice_branch 节点。线性选择留在 ElementEditor 里当普通交互元素。

### 5.5 旧数据兼容

如果两轮之间有旧数据被手动导入：需要检测机制。

第一轮删了 rebuild / audit 之后，检测能力需要重新实现——但可以简化为"校验器"（只报错）而不是"迁移器"（自动修）。

### 5.6 Player compat 读口的删除时机

如果第一轮真的清空了全部场景数据，那就没有旧 `next_scene_id` 残留，compat 读口可以在第一轮直接删。如果没清干净——**别删。**

---

## 6. 明确不做的

- 不把 choice_branch / random_branch 做成自由连线图。仍然是"线性主干 + 局部分支"
- room 内部 choice/branch 不迁移。继续用 completionAction
- 不做嵌套分支（分支里再分支）。第一版约束：分支只出现在主线上，不嵌套

---

> 创建：2026-06-30（第一轮 plan review 后）
