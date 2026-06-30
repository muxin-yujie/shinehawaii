# Interaction Journal — Block Flow

Flip-through reference for how interaction actually works. Update whenever a bug teaches you something.

## Non-Room: Dialogue → Block End

```
点击对话文本框 → handleAdvance
  → dq.idx+1 < queue.length → rt.advance() → 显示下一行（旁白→英文→输入框）
  → dq.idx 超过 queue → isPlayerTurn → 出现输入框
  → pendingEnd && !Room → resolveNonRoomExit → finishBlock / jump_to_scene / advance_linear
```

## Non-Room: Choice

```
点击粉点 → handleChoiceSelect
  → resolveChoiceCompatibility(nextSceneId, inRoom)
  → compat_jump_to_scene → getBlockStartGlobalIndexBySceneId → advanceToElement
  → advance_linear → advanceToElement(elemIdx+1)
```

## Room: Dialogue (known issue)

```
点击文本框 → handleAdvance → Room path
  → roomElemIdxRef++ → updateRoomVisuals → genFirstLine（新元素）
  → BUG: 当前对话队列被跳过，英文对话未显示
  → FIX: Phase 4 handled for non-room; Room still pending
```

## Room: Pink Dot (known issue)

```
点击粉点 → handleChoiceSelect
  → resolveChoiceCompatibility → compat_room_interaction
  → startInteraction REJECTED（phase 已在 interaction 中）
  → fallback: 注入 completionAction → completeBlock → genFirstLine 重新触发
  → 玩家永远到不了输入框
```

## Event Exit

```
Block 链走到尽头 → finishBlock → mainFlowNodes 链 → endEvent()
  → 扫描 allElems 找第一个 end_event 元素
  → routeAction: return_map（回地图）| next_event（下一个事件）| ending（结局）
  → Compat: 如果 curEl.next_scene_id 存在 → 先跳转（Phase 6 清理目标）
```
