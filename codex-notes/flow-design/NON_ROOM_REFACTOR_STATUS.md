# Non-Room Refactor Status

最后更新：2026-06-30（Phase 4 完成后）

## 当前总目标

把非 room 流转收口成：

- editor 明确产出一套语义
- player 非 room 只消费这一套
- 旧字段只作为兼容输入，不再作为正式 authority 扩建

---

## Phase 总览

### Phase 1：Editor Authoring Rules

状态：`completed`

目标：

- 明确非 room editor authoring 的当前现实
- 明确目标状态
- 明确过渡规则

主要产物：

- `codex-notes/NON_ROOM_EDITOR_AUTHORING.md`

review 结论：

- 已通过

通过时的关键结论：

- 当前 `mainFlowNodes` 真实类型仍只有 `block | room`
- `choiceOptions[].next_scene_id`、`branches`、`completionAction` 仍在过渡期参与 editor / player
- 文档已经把“当前现实”和“目标状态”分开，不再混写

---

### Phase 2：Editor Rebuild / Visibility / Validation Surface

状态：`completed`

目标：

- 让 editor 能稳定重建非 room `mainFlowNodes`
- 让用户看见主流程节点数、问题数、明显结构问题
- 不改 player runtime，不扩 `MainFlowNode` 类型

主要产物：

- `editor/src/data/sceneMigration.ts` — `rebuildSceneMainFlow()` 导出
- `editor/src/pages/scene-director/workspaces/MainFlowWorkspace.tsx` — “重建主流程”按钮 + 状态提示

明确不做：

- 不改 `player/src/components/ScenePlayer.tsx`
- 不扩 `choice_branch/random_branch/end_event` main flow node 类型
- 不删 `MainFlowGraphModal`
- 不处理 `endEvent()`

review 结论：

- 已通过。editor 有稳定的重建入口，用户能看见问题摘要，未越界到 player / type-system rewrite

---

### Phase 3：Editor Authoring Surface Convergence

状态：`completed`

目标：

- 明确 choice / branch 的 UI 语义
- 非 room 下弱化或隐藏 `completionAction`
- 减少旧字段作为正式 authoring surface 的存在感

主要结果：

- `SceneDirector.tsx:756-761` — 非 room block 的 completionAction UI opacity 降低 + `Compat · Legacy` badge
- choice / branch 语义边界已明确（choice = 玩家选择分支，branch = 系统随机分支）

review 结论：

- 已通过。非 room completionAction 已视觉降级，不再作为正式 authoring surface 鼓励使用

---

### Phase 4：Player Non-Room Resolver Convergence

状态：`completed`

目标：

- 非 room 只走统一出口判定
- 旧字段退成 compat input

主要结果：

- `handleAdvance()` 更明确地退回到 thin dispatcher 角色
- non-room block 结束逻辑集中通过 resolver / navigation helper 处理
- `handleChoiceSelect()` 继续保留 compat，但没有继续扩散新的组件内 authority
- `ScenePlayer.tsx` 中相关 compat 注入点已显式标注

review 结论：

- 代码结构通过
- 阶段目标达成
- 验证口径已补正

---

### Phase 5：Compatibility Cleanup

状态：`consolidated` — compat 已归拢，不是 completed

本轮性质：**compat 归拢**（consolidated），不是最终 cleanup。旧 compat 路径已收口到单入口但未删除。真正的清理是 Phase 6。

目标：

- 把 non-room 的 compat 从"仍在正式执行"降到"仅兼容旧数据"
- Player: 不再把 next_scene_id / non-room completionAction 当正式 authority 扩建
- Editor: 不再把 non-room completionAction 当正式 authoring surface 鼓励使用

明确不做：

- 不动 preview
- 不动 room 内语义（completionAction 对 room 仍为正式）
- 不拆 endEvent() / end_event / routeAction（留给 Phase 6）
- 不扩 mainFlowNodes 节点类型

**本轮未删除的 compat 消费（仍保留，单入口）：**

- `resolveNonRoomExit()` 仍消费 element.next_scene_id 作为 compat fallback
- `resolveChoiceCompatibility()` 仍保留 non-room compat jump（`compat_jump_to_scene`）
- `endEvent()` 仍保留 element-level next_scene_id legacy jump
- `handleChoiceSelect()` 仍保留 Room compat injection（`completionAction` 注入）
- Editor `MainFlowWorkspace` 已补充 lightweight legacy-flow audit，用于盘点游离 non-room block、元素级 next_scene_id、choice 元素本体 next_scene_id

compat 清理顺序：
1. non-room completionAction 先降级（finishBlock CA 死守卫已删）
2. element next_scene_id 后收窄（保留单入口 compat，不散落）

Review Gate（6 点）：
1. 未新增第二套 authority
2. non-room completionAction 不再是正式执行路径 — `finishBlock()` CA 路径有 Room-only 守卫
3. next_scene_id 不再散落各处 — 每个 context 只有一个 compat 入口
4. 在 editor 数据可见性不足前，不直接删除 `endEvent()` compat jump
4. handleAdvance() 没有膨胀 — 仍是 thin dispatcher
5. Room 逻辑不受影响 — `completionAction` 对 room block 仍为正式
6. tsc --noEmit + tests + build 全通过

---

### Phase 6：Event Exit Separation

状态：`pending`

目标：

- 单独收 `endEvent()` / `end_event` / `routeAction`
- 不和非 room 主流程改造混做

---

## 当前阶段结论

当前所处阶段：

- `Phase 1 completed`
- `Phase 2 completed`
- `Phase 3 completed`
- `Phase 4 completed`
- `Phase 5 in_progress`

当前最重要的边界：

- 正在执行 compat cleanup：non-room completionAction 降级 + next_scene_id 收窄
- 暂时不单独收 `endEvent()`（留给 Phase 6）
- 暂时不扩 main flow node 类型
- preview deferred
- room deferred

## 备注

这个文件只记录阶段状态，不承担详细规则说明。

详细规则看：

- `codex-notes/NON_ROOM_EDITOR_AUTHORING.md`
- `codex-notes/NON_ROOM_REFACTOR_SPEC.md`
- `codex-notes/INTERACTION_LOGIC_CHAIN.md`
- 2026-06-30 Phase 6 progress: `endEvent()` legacy `next_scene_id` compat jump removed; editor `end_event.routeAction` now exposes `ending`.
