# Editor 侧遗留机制消费点

盘点编辑器中对 `next_scene_id`、`completionAction`、`branches`（SceneBlock）的引用。  
目标：当 Player 侧退场后，Editor 侧同步删除。

## next_scene_id（编辑器侧 29 处引用）

### 类型定义（3 处）
- `editor/src/data/types.ts:280` — SceneElement.next_scene_id
- `editor/src/data/types.ts:310` — choiceOptions[].next_scene_id
- `editor/src/data/types.ts:370` — SceneBlockBranch.next_scene_id

### 编辑器 UI 接线（18 处）
- SceneDirector.tsx:113,426,748 — 元素创建/提示显示/分支摘要
- BranchGraph.tsx:78,80,94,113-114,122,568-569,852 — 图布局和分支编辑
- BranchModal.tsx:34,48 — 分支弹窗编辑/创建
- ElementEditor.tsx:326,333 — choiceOption 编辑
- factories.ts:8 — emptyElement 工厂初始化
- flowAdapters.ts:58-61,71-74,120-121,132-133 — 验证和流图构建

### 模型逻辑（7 处）
- blockActions.ts:100,109 — 删除块时清理悬空引用
- VariantContentWorkspace.tsx:53,57 — 变体内容遍历

### 预览运行时模拟（2 处）
- FullPreview.tsx:407,410,429 — 粉点点击导航（**模拟真实运行行为**）
- usePreviewController.ts:124-125 — 旧线性预览推进

### 一次性迁移（2 处）
- sceneMigration.ts:108-116,333-335 — 迁移脚本

## completionAction（编辑器侧 17 处）

### UI
- SceneDirector.tsx:756,760,763,773-776 — 块完成行为下拉编辑

### 模型逻辑
- blockActions.ts:75-76,78,83-93 — 块删除重连逻辑
- blockActions.test.ts:17-21,38-52,58,69-71,82-83 — 重连测试
- flowAdapters.ts:108,140 — 流图边构建和冲突验证
- VariantContentWorkspace.tsx:41,92-94,122 — 变体遍历和插入逻辑

### 预览运行时模拟
- FullPreview.tsx:418 — 运行时注入 choice_branch

### 一次性迁移
- sceneMigration.ts:333,344 — 旧数据迁移

## branches（SceneBlock，编辑器侧 17 处）

### UI（14 处）
- SceneDirector.tsx:315,317,739,742-745 — 分支读/写/显示
- BranchModal.tsx:13,17,18,26,29,34,40,43,48 — 分支弹窗全生命周期
- BranchGraph.tsx:76-77,697,714,721,858 — 图组件分支渲染

### 模型逻辑（3 处）
- blockActions.ts:109-112 — 块删除时分支清理
- flowAdapters.ts:68-70,129-131 — 流图构建
- VariantContentWorkspace.tsx:50,56 — 变体遍历

## 退场路线

1. Player 侧 `next_scene_id` 消费全部换成 `MainFlowNode` 链
2. Player 侧 `completionAction`（非Room）换成 `resolveNonRoomExit`
3. Editor 侧所有编辑 UI 切换到新字段（`mainFlowNodes`、`targetBlockId`）
4. 运行一次 `sceneMigration.ts`，把旧数据全量迁移
5. 删除 editor + player types 里的旧字段

---

> 最后更新：2026-06-30
