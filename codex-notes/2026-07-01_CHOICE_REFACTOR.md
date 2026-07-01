# 2026-07-01 开发日记

## choice 重构 Phase 1 — 目标真相固定为稳定 id ✅

### 设计决策

choiceOptions 作为边的载体，option 管文案，target 管结构：

```typescript
type SceneChoiceTarget =
  | { kind: 'block'; blockId: string }
  | { kind: 'room'; roomId: string };

interface SceneChoiceOption {
  id: string;
  text: string;
  target?: SceneChoiceTarget;
};
```

规则：
- main flow choice：可指向 block，可指向 room
- room 内 choice：只可指向 block，且只能是同 room 内 block
- target 允许为空，表示未连接
- target 指向稳定实体（blockId / roomId），不指向派生 node

### 已完成的改动

| 文件 | 改动 |
|------|------|
| `shared/gameData.types.ts` | SceneChoiceTarget / SceneChoiceOption 类型 |
| `editor/.../ElementEditor.tsx` | choice option 新增 target 选择下拉（block + room），删除旧提示 |
| `player/.../ScenePlayer.tsx` | handleChoiceSelect 只读 option.target，room 用 jumpToBlock，非 room 用 enterRoom / computeGlobalIndex |
| `editor/.../FullPreview.tsx` | choice 点击读 ch.target，删 next_scene_id / choice_branch / startInteraction hack，检查返回值 |
| `editor/.../flowAdapters.ts` | toMainFlowNodes / toContentFlowNodes 从 opt.target 生成 choice 边 |
| `editor/.../blockActions.ts` | 删 block 时清 target（kind=block）留文案 |
| `editor/.../VariantContentWorkspace.tsx` | choice 遍历读 opt.target，去掉 choice_branch |
| `editor/.../SceneDirector.tsx` | completionAction 下拉无 choice_branch |
| `shared/sceneFlowRuntime.js` | jumpToBlock 公开暴露，无 choice_branch case |

### 本轮 deferred

- room target 随 deleteRoomAndCascade 清理（blockActions）
- flowAdapters 中 choice + next_block 双语义共存（刻意 compat，有 issue 提示）
- Player 内部导航从索引实现换成 blockId 实现（Phase 2）

## ScenePlayer 优化

- `handleAdvance` 三段重复 → `tryAdvancePastBlockEnd()`
- `enterElement` 和 Room useEffect 共用 `dispatchElementContent()`
- STT 语音识别 → `useSTT` hook（含 unmount cleanup）
- init useEffect 提取 4 个命名回调（onDialogueChange / onEventStateChange / onRoomCompleted / onActionApplied）
- 行数：1064 → ~980

## Bug 修复

### blocksRef 索引错位

根因：`blockForElem` 按 `mainBlocks` build 索引，但 `advanceToElement` 用这些索引去 `allBlocks` 取 block。L1 block 之间有 Room block 时索引数字对不上，导致背景/立绘不切换。

修法：新增 `mainBlocksRef`，`advanceToElement` / `finishBlock` / `advanceMainFlow` / `handleChoiceSelect` 全部改用 `mainBlocksRef.current` 做索引访问。Room 代码继续用 `blocksRef`（allBlocks）做 ID 查找。

### sceneFlowRuntime 测试修复

`enterRoom` / `navigateRoom` 后 phase 变为 `interaction`（自动播放入口 block），测试未适配。加 `completeBlock()` 调用链 + 两个 settle helper。

## 死代码清理

- 删除 `choiceFlow.ts` + `choice-flow.test.ts`（resolveChoiceCompatibility 无引用）
- 删除 `nonRoomNavigation.ts` 中未使用的 `NextSceneElementLike` 类型
- ScenePlayer 移除未使用 import `resolveNonRoomExit`

## 测试状态

- Player: 8 files / 102 tests passed
- Editor: 3 files / 29 tests passed
- Shared: 13 tests passed
- tsc --noEmit: player + editor 均零报错

## 下一步

Phase 2（以后）：Player 内部导航从 blockForElem 索引实现换成 blockId 实现
内容：给事件配真正的 choice 分支
