# endEvent() 兼容跳转测试设计

## 背景

`endEvent()` 中有一块兼容逻辑（ScenePlayer.tsx 第 832-846 行）：

```
if (curEl?.next_scene_id && jumpCountRef.current < 20) {
  // 按 next_scene_id 跳到目标 block 的第一个元素
  const targetIdx = blocksRef.current.findIndex(b => b.scene_id === curEl.next_scene_id)
  if (targetIdx >= 0) {
    let globalIdx = 0
    for (let bi = 0; bi < targetIdx; bi++) globalIdx += blocksRef.current[bi]?.elements?.length
    jumpCountRef.current++
    advanceToElement(globalIdx)
    return
  }
}
```

这是 `next_scene_id` 在非 Room 路径上的最后一处活跃消费点——在事件即将退出时，检查当前元素是否有 `next_scene_id` 指向另一个 scene block，如果有就跳过去而不是退出事件。

## 当前保护

- `jumpCountRef.current < 20` 防无限循环
- `findIndex` 找不到目标时走正常 endEvent 退出

## 所需测试

### 测试 1：endEvent 正常退出

- **条件**：endEvent 被调用，curEl.next_scene_id 为空
- **预期**：调用 `onEventEnd` 回调，Player 回到 map

### 测试 2：endEvent 跳转到另一 Block

- **条件**：curEl.next_scene_id = 'scene-b'，blocksRef 中存在 scene_id='scene-b' 的 block
- **预期**：不调 onEventEnd，而是跳转到目标 block 的第一个元素

### 测试 3：endEvent 目标不存在

- **条件**：curEl.next_scene_id = 'scene-x'，但 blocksRef 中不存在
- **预期**：正常退出（onEventEnd 被调用）

### 测试 4：跳转循环保护

- **条件**：两个 block 互相指向对方（A→B→A→B…），触发跳转 21 次
- **预期**：第 20 次后停止跳转，endEvent 退出

### 测试 5：跳转后目标元素也是 end_event

- **条件**：跳转到的目标 block 第一个元素是 end_event 类型
- **预期**：再次触发 endEvent，走正常退出或继续跳转（取决于 next_scene_id）

## 不适合纯单元测试的原因

- endEvent 依赖 `elementsRef`、`blocksRef`、`jumpCountRef`、`onEventEnd` 等多个闭合变量
- 真正的 `advanceToElement` 调用需要完整的 `ScenePlayer` 状态上下文
- 建议用集成测试（启动完整 Player 场景）验证

## 替代方案：抽取判定逻辑

把 endEvent 的兼容跳转判定抽出来：

```
export function resolveEndEventJump(element, blocks, jumpCount, maxJumps) {
  if (!element?.next_scene_id || jumpCount >= maxJumps) return null
  const targetIdx = blocks.findIndex(b => b.scene_id === element.next_scene_id)
  return targetIdx >= 0 ? targetIdx : null
}
```

抽出来后纯函数可直接测试。但当前不建议——等非 Room 流转收口完成后，整个 `next_scene_id` 兼容路径会被删除，不需要为即将废弃的逻辑抽新函数。

---

> 最后更新：2026-06-30
