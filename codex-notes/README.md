# Codex Notes

Language Tour 阳光夏威夷的项目知识库。AI 和人都能读。

## 入口地图

**第一次看项目**：`PROJECT_MAP.md` → 了解整个仓库的结构

**了解数据**：`TYPES_DIFF.md` → Editor 和 Player 的类型差异

**了解运行时**：`PLAYER_DATA_USAGE.md` → 哪些字段是核心，哪些是装饰

**了解重构**：`FLOW_LAYER_PLAN.md` → 流转系统三层架构

## 全部文档

| 文档 | 用途 |
|------|------|
| [`PROJECT_MAP.md`](PROJECT_MAP.md) | 项目地图：目录结构、关键文件、高风险区 |
| [`PLAYER_DATA_USAGE.md`](PLAYER_DATA_USAGE.md) | Player 运行时字段消费清单 |
| [`TYPES_DIFF.md`](TYPES_DIFF.md) | Editor vs Player 类型差异（原始记录） |
| [`TYPE_DRIFT.md`](TYPE_DRIFT.md) | 类型差异盘点（更新版，更简洁） |
| [`FLOW_LAYER_PLAN.md`](FLOW_LAYER_PLAN.md) | 流转系统三层架构方案 |
| [`NON_ROOM_REFACTOR_SPEC.md`](NON_ROOM_REFACTOR_SPEC.md) | 非 Room 重构执行方案 |
| [`COMPAT_LEDGER.md`](COMPAT_LEDGER.md) | 兼容点台账：正式语义 vs 兼容层 vs 未来删除 |
| [`EDITOR_LEGACY_CONSUMPTION.md`](EDITOR_LEGACY_CONSUMPTION.md) | Editor 侧对 next_scene_id / completionAction / branches 的引用盘点 |
| [`ENCODING_DAMAGE.md`](ENCODING_DAMAGE.md) | 编码损坏清单（按优先级） |
| [`ENDEVENT_TEST_DESIGN.md`](ENDEVENT_TEST_DESIGN.md) | endEvent 兼容跳转的测试设计 |
| [`CODE_DISCIPLINE.md`](CODE_DISCIPLINE.md) | 通用代码纪律 |
| [`REFACTOR_DISCIPLINE.md`](REFACTOR_DISCIPLINE.md) | 重构阶段纪律 |
| [`REFACTOR_BOUNDARIES.md`](REFACTOR_BOUNDARIES.md) | 重构安全边界：什么能碰、什么不能碰 |
| [`NON_ROOM_EDITOR_AUTHORING.md`](NON_ROOM_EDITOR_AUTHORING.md) | 非 Room 编辑器权威规则：当前现实 vs 目标状态 |
| [`NON_ROOM_REFACTOR_STATUS.md`](NON_ROOM_REFACTOR_STATUS.md) | 非 Room 重构各阶段状态追踪 |
| [`INTERACTION_LOGIC_CHAIN.md`](INTERACTION_LOGIC_CHAIN.md) | 交互逻辑链总览：Editor → Data → Player 真实链路 |
| [`PHASE5_EXECUTION_PLAN.md`](PHASE5_EXECUTION_PLAN.md) | Phase 5 兼容清理执行计划 |
| [`PHASE6_EVENT_EXIT_PLAN.md`](PHASE6_EVENT_EXIT_PLAN.md) | Phase 6 事件出口分离设计 |

## 维护规则

- 新规则、新语义、新边界结论 → 先写入这里，再让代码收敛
- 每次改动如果涉及上述文档覆盖的范围 → 同步更新对应文档
- 不要只靠对话记忆维护项目方向
