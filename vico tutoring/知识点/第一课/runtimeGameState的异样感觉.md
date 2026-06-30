# 第一课：runtimeGameState 的异样感觉

## 我当时的感觉

我一开始觉得 `phase = 'map'`、`day = 1`、`slot = '上午'`、`pointsLeft = 3` 这些字段像是散着放的，没看出它们为什么要放在一起。

我还会把 `phase` 和 `currentEventId` 当成一类东西，但后来发现它们其实不是同一个层面。

## 我现在的理解

### `RuntimeGameState` 是统一的状态包

这些字段不是散乱的，它们统一放在 `RuntimeGameState` 里。

它像一张“游戏当前状态卡”，上面记录：

- 现在处于哪个模式
- 当前在哪个事件
- 第几天
- 什么时段
- 还剩多少行动点
- 哪些地点已解锁
- 哪些事件已完成
- 哪些奖励已收集
- 哪些角色已见过
- 哪些词条已学会

### `phase` 和 `currentEventId` 不在同一层

- `phase` 是大模式，决定现在是 `map / scene / ending`
- `currentEventId` 是当前场景指针，只在 `scene` 里有意义

它们不是并列关系，而是上下层配合：

- `phase` 决定要不要进场景
- `currentEventId` 决定进了场景后播哪一个事件

## `createInitialState()` 在做什么

`createInitialState()` 的作用是初始化这一整包 `RuntimeGameState`。

它会给这些字段填初始值，比如：

- `phase: 'map'`
- `currentEventId: null`
- `day: 1`
- `slot: '上午'`
- `pointsLeft: 3`

## 我对 `GameState` 和 `GameLoop` 的新感觉

- `GameState` 更像规则和状态
- `GameLoop` 更像总调度和页面控制

我以前会觉得它们有点混，但现在知道：

- `GameState` 负责状态怎么变
- `GameLoop` 负责现在该显示什么

## 这一课我记住的句子

`RuntimeGameState` 不是散字段，它是游戏当前状态的统一容器。  
`phase` 管大模式，`currentEventId` 管当前事件。  
`createInitialState()` 就是把这张状态卡先填好。

