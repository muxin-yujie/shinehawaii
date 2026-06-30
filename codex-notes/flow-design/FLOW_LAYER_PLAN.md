# Flow Layer Plan

这份文档是当前流转重构的总方案。

它只做两件事：

- 固化已经确认的设计规则
- 约束第一版重构范围，避免越构越乱

## 1. 当前结论

当前流转先按 3 层理解：

1. 元素层
2. block 层
3. mainFlow 层

room 暂时单独看，不混进非 room 第一版重构。

event exit 也是另一条线，先不混进来。

## 2. 三层职责

### 元素层

负责：

- 当前元素怎么播完
- 播完后默认怎么前进
- choice 作为交互点如何出现

不负责：

- 结构性跳转
- 分支图编排

目标方向：

- 元素层长期不再承担 `next_scene_id`

### block 层

负责：

- 一个 block 结束后怎么离开
- 这个 block 是否触发 choice 分支
- 这个 block 是否触发随机 branch
- 这个 block 是继续主线、进 room，还是结束事件

### mainFlow 层

负责：

- 默认线性主干
- 局部分支树
- 分支结束后的汇总

不是自由连线图。

目标方向是：

- 默认线性
- 只有 `choice` 和 `branch` 真的产生多路后续时，才创建子分支

## 3. 非 room 第一版的硬范围

第一版只做非 room。

只讨论：

- 主线 block
- 非 room choice
- 非 room 随机 branch
- 进入 room
- 结束事件

第一版明确不讨论：

- room 内 block 出口
- `hold`
- `leave_room`
- room 回接主线
- event exit 重构

## 4. 非 room 的正式语义

### choice

`choice` 是交互点，不天然等于分支点。

分两种：

1. 线性 choice
2. 分支 choice

#### 线性 choice

满足下面任一情况：

- 只有一个有效后续
- 多个选项，但结构后续相同

行为：

- 不创建子分支
- 选完后默认线性继续

#### 分支 choice

满足：

- 两个及以上有效不同后续

行为：

- 创建子分支
- 每个选项对应一个 branch path

### branch

`branch` 的正式语义是：

- 随机分支

不是手动选择分支。

如果不是随机，本质上就更接近 `choice`。

所以非 room 里：

- `choice` = 玩家选择分支
- `branch` = 系统随机选择分支

## 5. 一个 block 的结构规则

非 room 第一版里，一个 block 只能有一个关键结构点。

也就是：

- 要么没有
- 要么有一个 `choice`
- 要么有一个 `branch`

不允许：

- 一个 block 里多个结构型 `choice`
- 一个 block 同时承担多个 `choice/branch`

这个限制是第一版的重要简化规则。

## 6. 非 room 的目标主流程结构

主流程不是自由 graph。

主流程是：

- 线性 step 数组
- 某些 step 可以长出子分支

概念结构：

```ts
type FlowStep =
  | { type: 'block'; blockId: string }
  | { type: 'room'; roomId: string }
  | {
      type: 'choice_branch';
      sourceBlockId: string;
      sourceChoiceId: string;
      branches: BranchPath[];
      merge: { type: 'next_main_step' };
    }
  | {
      type: 'random_branch';
      sourceBlockId: string;
      branches: BranchPath[];
      merge: { type: 'next_main_step' };
    }
  | { type: 'end_event' }

type BranchPath = {
  id: string;
  label: string;
  weight?: number;
  steps: FlowStep[];
}
```

## 7. 非 room 第一版的两个硬规则

这两个已经确认，后续方案和代码都按它们执行。

### 规则 A：分支汇总方式

非 room 第一版里，分支结束后：

- 只允许回主线下一个位置

也就是：

- `merge = { type: 'next_main_step' }`

第一版先不支持：

- 回主线任意后续 step
- 分支结束后直接再进另一段自由结构

### 规则 B：分支 path 的内容范围

非 room 第一版里，branch path 内：

- 先不允许进入 room

也就是第一版分支 path 里只放：

- block
- choice_branch
- random_branch
- end_event

先不放：

- room

这样可以把第一版范围控制住。

## 8. 非 room block 需要支持的出口

第一版非 room block 只需要支持：

1. 默认顺序到下一个 block
2. 进入一个 room
3. 按 choice 进入子分支
4. 按 branch 进入随机子分支
5. 结束事件

第一版非 room block 不需要支持：

- `completionAction`
- `hold`
- `leave_room`
- room 专属出口

## 9. 运行时目标

非 room runtime 的目标不是“到处跳”。

而是：

1. 主线默认线性推进
2. 遇到线性 choice，选完继续主线
3. 遇到分支 choice，进入 `choice_branch`
4. 遇到随机 branch，进入 `random_branch`
5. 分支跑完后，回主线下一个位置
6. 特殊情况下进入 room 或结束事件

## 10. 要删掉的冗余方向

这次重构的原则不是只加新东西，而是明确未来要删什么。

非 room 这条线上，未来应逐步删除或停用：

- `next_scene_id` 作为主流转机制
- 非 room 中对 `completionAction` 的消费
- 非 room 中对 `hold` 的消费
- 非 room 中散落在 `handleAdvance()` / `finishBlock()` / `handleChoiceSelect()` 的旧跳转逻辑

## 11. handleAdvance 的定位

`handleAdvance()` 保留。

但它的长期职责应该是：

- 玩家推进入口
- 模式分发
- 调用判定函数
- 执行判定结果

而不是继续做所有流转规则的大脑。

## 12. 第一版重构顺序

建议顺序：

1. 只梳理非 room
2. 明确线性 choice / 分支 choice / 随机 branch 三种行为
3. 抽出非 room 的统一判定结果
4. 去掉非 room 对 `completionAction` 的依赖
5. 再考虑如何把旧数据迁到新主流程结构

## 13. 当前最重要的约束

现在最重要的不是做得最炫，而是先稳。

第一版必须坚持：

- 默认线性
- 局部分支树
- choice 不天然等于分支
- branch 明确等于随机分支
- 一个 block 只有一个关键结构点
- 分支先只回主线下一个位置
- 分支 path 第一版不进 room

只要后续改动不突破这些约束，重构就不会越做越乱。
