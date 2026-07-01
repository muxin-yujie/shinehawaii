# 2026-07-01 Choice 重构方向

## 已确认的设计决策

### choice 目标 → 稳定实体 id

choiceOptions 只保留文案：
```typescript
choiceOptions: [
  { id: string; text: string; targetBlockId?: string; targetRoomId?: string }
]
```

- option 负责"玩家看见什么"
- target 负责"选了之后去哪"
- 未连线的 option 允许存在，标"未完成"
- target 指向稳定实体（blockId / roomId），不指向派生 node

### 主键方向：从索引换成 blockId

当前 `blockForElem: number[]`（存 block 在 mainBlocks 里的索引）导致索引对不上 bug。
未来换成 `blockIdForElem: string[]`（存 blockId），用 `.find(b => b.id === blockId)` 查 block。
索引对齐问题消失，`mainBlocksRef` / `blocksRef` 双 ref 可以合回一个。

### 分两阶段执行

**Phase 1（今天）：** choice 数据层先收口
- types 里加 `targetBlockId` / `targetRoomId`
- Editor 写口改
- Player 消费时通过 `computeGlobalIndex(blockId)` 桥接到现有索引系统
- 索引系统不动

**Phase 2（以后）：** Player 内部导航从索引实现换成 blockId 实现
- `blockForElem` → `blockIdForElem`
- 删 `computeGlobalIndex`
- `advanceToElement(index)` → `advanceToBlock(blockId)`
- `resolveBlockExit` 返回值从 `targetIndex` 改成 `targetBlockId`

## 今天修的 bug

### blocksRef 索引错位

**根因：** `blockForElem` 按 `mainBlocks`（L1 block 列表）build 索引，但 `advanceToElement` 用这些索引去 `allBlocks`（含 Room block）里取 block。当 L1 block 之间有 Room block 时，索引数字对不上。

**修法：** 新增 `mainBlocksRef` 存 mainBlocks，所有按索引取 block 的地方改用 `mainBlocksRef.current`。Room 相关代码用 `blocksRef`（allBlocks）做 ID 查找，不受影响。

**涉及文件：**
- `player/src/components/ScenePlayer.tsx`：新增 `mainBlocksRef`，4 处索引访问切换
- `shared/sceneFlowRuntime.test.js`：更新测试适配 enterRoom/navigateRoom 后 phase=interaction 的新行为

## 当前状态

- ScenePlayer 从 1064 行精简到 ~980 行（消除 handleAdvance 三段重复、提取 dispatchElementContent、STT 抽 hook、init useEffect 回调命名化）
- 全部 152 个测试通过
- choice 重构 Phase 1 待执行
