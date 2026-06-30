# 第03课：数据结构、authority 与 contract

## 课前目标

让学生开始理解“字段不是随便放的”，而是谁说了算、谁负责消费、谁只是过渡。

## 15 分钟结构

### 1. 概念（3 分钟）

讲清三件事：

- authority：谁拥有最终解释权
- contract：哪些字段是真正约定
- transitional field：哪些字段只是过渡兼容

### 2. 读代码（5 分钟）

看这些文件：

- [editor/src/data/types.ts](../../editor/src/data/types.ts)
- [player/src/data/types.ts](../../player/src/data/types.ts)
- [shared/gameData.types.ts](../../shared/gameData.types.ts)
- [editor/src/data/sceneMigration.ts](../../editor/src/data/sceneMigration.ts)

重点只看：

- `MainFlowNode`
- `SceneBlock`
- `next_scene_id`
- `completionAction`
- `choice_branch`

### 3. 小练习（5 分钟）

把下面字段分成三类：

1. 正式 authority
2. 兼容字段
3. 需要退场的字段

字段清单：

- `mainFlowNodes`
- `next_scene_id`
- `branches`
- `completionAction`
- `routeAction`
- `targetEventId`

### 4. 作业（2 分钟）

写一张表：

- 字段名
- 谁拥有解释权
- 谁消费它
- 它是正式还是过渡

## 今日作业

交付物：

- 一张字段表
- 一句 contract 结论

## 讲师备注

这一课是后面所有架构判断的底座。

