# 第二课：顶层 phase 与 Player 主链

## 三个 phase

游戏永远处于三种大状态之一：

```
map ────────→ scene ────────→ ending
地图闲逛      播放剧情         游戏结束
  ↑              │                │
  └── return_map ←──────────────┘
```

| phase | 相当于 | GameLoop 显示什么 |
|-------|--------|------------------|
| `map` | 商场大厅 | MapView（地图界面） |
| `scene` | 一家店里 | ScenePlayer（播剧情） |
| `ending` | 商场关门 | 结局画面 |

---

## 一条完整链路

场景结束后的处理顺序（在 GameLoop 的 reducer 里）：

```
场景结束
  ↓
① completeEvent()    打勾：事件完成 + 自动扫奖励
  ↓
② checkUnlocks()     解锁新地点（如果有）
  ↓
③ applyExit()        执行出口指令：回地图 / 进下一个事件 / 结局
  ↓
④ route()            顶层判断：现在 phase 该是什么？
```

---

## 两个核心函数

### `route()` — 大脑，做判断

只干一件事：**判断当前 phase 应该是什么。**

1. 天数到头 / 触发结局条件？→ `ending`
2. 当前 eventId 在数据里找不到？→ 回 `map`（防卡死）
3. 今天有没做完的强制事件？→ 直接进 `scene`
4. 以上都不是 → `map`

### `applyExit()` — 手，执行出口指令

只干一件事：**忠实地执行 ScenePlayer 传来的出口信号。**

信号包是 `EventEndResult`，核心字段 `route` 有三种值：

| route | 意思 | 执行 |
|-------|------|------|
| `'return_map'` | "逛完了，回大厅" | 扣 1 点 + phase 改 map |
| `'next_event'` | "直接去下一家店" | phase 改 scene + 切 targetEventId |
| `'ending'` | "游戏结束" | phase 改 ending |

**`routeAction` 是谁定的？** 是 SceneElement 里 `type='end_event'` 的元素定的。ScenePlayer 播到它时读出 `routeAction`，结束的时候打包成 `EventEndResult` 发出来。

---

## 信号从哪里来

```
ScenePlayer 播到 end_event 元素
  ↓ 读取 routeAction
  ↓ 打包成 EventEndResult { route, targetEventId, rewards }
  ↓
GameLoop 收到 → dispatch({ type: 'SCENE_COMPLETE', exit })
  ↓
reducer 按顺序跑：completeEvent → checkUnlocks → applyExit → route
  ↓
GameLoop 看新的 state.phase 是什么 → 显示对应画面
```

---

## 奖励怎么发生的

奖励不需要单独的"给奖励"出口。它在两个地方自动发生：

1. **completeEvent()**：扫描事件里所有 `reward` 类型的 SceneElement，自动收入 `collectedRewardIds`
2. **applyExit()**：`EventEndResult` 包里自带的 `rewards`，顺手收进 `collectedRewardIds`

---

---

## 所有涉及函数一览

### GameLoop 的 dispatch（四种 Action）

| Action | 触发时机 | 做什么 |
|--------|---------|--------|
| `START_EVENT` | 玩家点地图上的事件 | `phase = 'scene'`，记录 `currentEventId` |
| `SCENE_COMPLETE` | ScenePlayer 播完 | 跑完整链路：completeEvent → checkUnlocks → applyExit → route |
| `ADVANCE_TIME` | 玩家点 "Next" 按钮 | advanceTimeSlot → route |
| `COLLECT_WORDS` | 对话中遇到词典词 | addLearnedWords |

### 场景结束链路里的 4 个函数

| 函数 | 职责 | 输入 | 输出 |
|------|------|------|------|
| `completeEvent()` | 打勾 + 扫 reward 元素收奖励 | state, eventId, data | 新的 state（completedEventIds + collectedRewardIds 更新） |
| `checkUnlocks()` | 解锁新地点的 zone | state, data | 新的 state（unlockedPointIds 可能更新） |
| `applyExit()` | 执行出口指令 | state, exit（EventEndResult） | 新的 state（phase 可能改，AP 可能扣） |
| `route()` | 顶层判断 phase | state, data | 新的 state（phase 确定） |

### applyExit 内部调用的辅助函数

| 函数 | 做什么 |
|------|--------|
| `spendPoint()` | AP - 1 |
| `maybeAdvanceSlot()` | 如果 AP 耗尽了，自动推进到下一个时段（上午→下午→晚上→次日） |

### route 内部调用的辅助函数

| 函数 | 做什么 |
|------|--------|
| `isEndingReached()` | 判断：天数超上限 / 结局条件满足？ |
| `findEventById()` | 查 eventId 在 data.events 里存不存在 |

### 时间系统相关

| 函数 | 做什么 |
|------|--------|
| `advanceTimeSlot()` | 推进时段（上午→下午→晚上→次日早晨），重置 AP |
| `maybeAdvanceSlot()` | 只在 AP 耗尽时调用 advanceTimeSlot |

### 初始化

| 函数 | 做什么 |
|------|--------|
| `createInitialState()` | 填好 RuntimeGameState 的初始值（day=1, slot='上午', AP=3, phase='map'…） |

### GameLoop 在 scene phase 用到的查询

| 函数 | 做什么 |
|------|--------|
| `findScenePromptByEventId()` | 根据 eventId 找到对应的 ScenePrompt（剧情脚本） |
| `findEventById()` | 根据 eventId 找到 GameEvent（事件元数据） |

### GameLoop 在 map phase 用到的查询

| 函数 | 做什么 |
|------|--------|
| `getAllAvailableEvents()` | 列出当前时段地图上所有可触发的事件 |

---

## 本课记住的句子

- `route()` 是大脑，做判断；`applyExit()` 是手，执行出口。
- SceneElement 决定走哪个门，ScenePlayer 打包发出来，applyExit 忠实执行。
- 奖励不是出口类型，是跟着事件完成自动收的。
- 三个出口：回地图、去下一个事件、进结局。
- GameLoop 的 reducer 是总调度，四种 Action 覆盖了所有状态变化。
