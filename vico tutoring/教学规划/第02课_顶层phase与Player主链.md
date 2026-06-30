# 第02课：顶层 phase 与 Player 主链

## 课前目标

让学生理解顶层状态如何流转，以及 Player 主链怎么把事件、场景、结局串起来。

## 15 分钟结构

### 1. 概念（3 分钟）

讲清三个 phase：

- map
- scene
- ending

### 2. 读代码（5 分钟）

看这些文件：

- [player/src/state/game-state.ts](../../player/src/state/game-state.ts)
- [player/src/components/GameLoop.tsx](../../player/src/components/GameLoop.tsx)
- [player/src/state/__tests__/game-state.test.ts](../../player/src/state/__tests__/game-state.test.ts)

重点只看：

- `route()`
- `applyExit()`
- `completeEvent()`

### 3. 小练习（5 分钟）

学生回答：

1. 谁决定从 scene 回 map？
2. 谁决定进 ending？
3. `applyExit` 处理什么，`route` 处理什么？

### 4. 作业（2 分钟）

写一条完整链路：

`触发事件 -> 播放场景 -> 结束事件 -> 退出 -> 顶层 phase 更新`

## 今日作业

交付物：

- 一条调用链
- 一句“谁说了算”

## 讲师备注

这一课要强调：顶层 phase 是总调度，不是细节执行。

