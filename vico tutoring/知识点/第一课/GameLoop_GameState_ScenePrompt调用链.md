# 第一课补充：GameLoop、GameState、ScenePrompt 的调用链

## 我现在先记住的秘密

`scenePrompts` 是一整批场景脚本，它不是状态，它是内容。

现在这套流程里，`GameLoader` 先把 `defaultJson` 读成 `GameData`，而 `GameData` 里面就装着很多 `scenePrompts`。

所以不是“直接用 defaultJson 运行游戏”，而是：

`defaultJson -> GameData -> GameLoop -> ScenePrompt -> ScenePlayer`

## 调用链怎么走

### 1. `GameData`

`GameData` 是整包游戏内容。

它里面有：

- `events`
- `scenePrompts`
- `points`
- `characters`
- `rewards`
- `dictionary`

### 2. `GameLoop`

`GameLoop` 是总调度。

它先看 `state.phase`：

- `map`：显示地图
- `scene`：准备播场景
- `ending`：显示结局

### 3. `state.currentEventId`

如果 `phase === 'scene'`，`GameLoop` 再用 `currentEventId` 找当前事件。

### 4. `event -> scenePrompt`

找到事件后，再用这个事件的 id 去找对应的 `scenePrompt`。

这一步对应的辅助函数是：

```ts
findScenePromptByEventId(data, eventId)
```

它会在 `data.scenePrompts` 里找：

```ts
sp.eventId === eventId
```

### 5. `ScenePlayer`

`GameLoop` 把 `event` 和 `scenePrompt` 交给 `ScenePlayer`。

`ScenePlayer` 负责真正播放剧情。

### 6. 播完以后

`ScenePlayer` 结束时会把退出结果回传给 `GameLoop`。

然后 `GameLoop` 再交给 `GameState` 里的规则函数处理：

- `completeEvent`
- `checkUnlocks`
- `applyExit`
- `route`

## 我现在可以讲清楚的一句话

`GameLoop` 是入口调度，`GameState` 是状态规则，`ScenePrompt` 是事件对应的剧情脚本。  
`GameLoader` 只是把 `defaultJson` 读成 `GameData`，真正运行时靠的是 `GameData` 里的 `scenePrompts`。

