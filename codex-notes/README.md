# Codex Notes

Language Tour 项目知识库，AI 和人都能读。

## 入口地图

**第一次看项目**：`PROJECT_MAP.md` -> 了解整个仓库的结构  
**了解数据**：`TYPES_DIFF.md` -> Editor 和 Player 的类型差异  
**了解运行时**：`PLAYER_DATA_USAGE.md` -> 哪些字段是核心，哪些是装饰  
**了解重构**：`FLOW_LAYER_PLAN.md` -> 流转系统三层架构

## 全部文档

| 文档 | 用途 |
|------|------|
| [`PROJECT_MAP.md`](PROJECT_MAP.md) | 项目地图：目录结构、关键文件、高风险区 |
| [`PLAYER_DATA_USAGE.md`](PLAYER_DATA_USAGE.md) | Player 运行时字段消费清单 |
| [`TYPES_DIFF.md`](TYPES_DIFF.md) | Editor vs Player 类型差异（原始记录） |
| [`TYPE_DRIFT.md`](TYPE_DRIFT.md) | 类型差异盘点（更新版，更简洁） |
| [`ENCODING_DAMAGE.md`](ENCODING_DAMAGE.md) | 编码损坏清单（按优先级） |
| [`TECH_DEBT_PRIORITIES.md`](TECH_DEBT_PRIORITIES.md) | 当前技术债优先级和 editor flow TODO |
| [`CODE_DISCIPLINE.md`](CODE_DISCIPLINE.md) | 通用代码纪律 |
| [`REFACTOR_DISCIPLINE.md`](REFACTOR_DISCIPLINE.md) | 重构阶段纪律 |
| [`REFACTOR_BOUNDARIES.md`](REFACTOR_BOUNDARIES.md) | 重构安全边界：什么能碰、什么不能碰 |
| [`EDITOR_LEGACY_CONSUMPTION.md`](EDITOR_LEGACY_CONSUMPTION.md) | Editor 侧对旧字段的引用盘点 |

### 流转设计 -> [`flow-design/`](flow-design/)

| 文档 | 用途 |
|------|------|
| `FLOW_LAYER_PLAN.md` | 流转系统三层架构方案 |
| `INTERACTION_LOGIC_CHAIN.md` | 交互逻辑链：Editor -> Data -> Player |
| `INTERACTION_JOURNAL.md` | 交互日记：每次 debug 记录的链路笔记 |
| `NON_ROOM_REFACTOR_SPEC.md` | 非 Room 重构执行方案 |
| `NON_ROOM_REFACTOR_STATUS.md` | 各阶段状态追踪 |
| `NON_ROOM_EDITOR_AUTHORING.md` | 编辑器权威规则 |
| `NON_ROOM_SPECIAL_CASES.md` | 特殊场景处理 |
| `COMPAT_LEDGER.md` | 兼容点台账 |
| `ENDEVENT_TEST_DESIGN.md` | endEvent 测试设计 |
| `PHASE5_EXECUTION_PLAN.md` | Phase 5 执行计划 |
| `PHASE6_EVENT_EXIT_PLAN.md` | Phase 6 事件出口分离 |

## 维护规则

- 新规则、新语义、新边界结论 -> 先写入这里，再让代码收敛
- 每次改动如果涉及上述文档覆盖的范围 -> 同步更新对应文档
- 不要只靠对话记忆维护项目方向
