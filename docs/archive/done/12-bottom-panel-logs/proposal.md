# Proposal: 12-bottom-panel-logs

> **Change**: 12-bottom-panel-logs | **阶段**: 2 Proposal | **日期**: 2026-07-09
> **范围**: BottomPanel「日志」Tab 完整实现（替换 LogsPlaceholder 占位）
> **协调来源**: 11-bottom-panel-shared（5 子 change 共享 intake）

---

## 1. Why

10-app-shell 已交付 BottomPanel 容器（`BottomPanelContent.tsx` + `panelStore.activeBottomPanelTab='logs'`）与 LogsPlaceholder 静态占位，但用户实际遇到问题时无法查看运行日志、错误堆栈或扫描器输出，只能切到终端盲猜。本 change 将占位替换为真实日志查看器，作为 5 个 BottomPanel Tab 的**首选实现路径**（参考 11-bottom-panel-shared 实施顺序：阶段 1 启动 12/15 验证 panelStore 接入模式）。

## 2. What

构建一个内存驻留、实时推送的日志查看器，集成 Rust 端 `tracing` 子系统的全部业务日志，支持级别/源过滤、自由文本搜索、虚拟滚动、自动滚动、复制与导出。UI 严格遵循 `docs/specs/changes/10-app-shell/prototypes/bottom-panel.md` 图 2 的线框。

## 3. Capabilities（必须全部可验证）

| # | 能力 | 验证方式 |
|---|------|---------|
| C1 | `tracing` subscriber 自定义 Layer 拦截全部 Rust 模块日志 | 单元测试：emit `tracing::info!` → ring buffer 收到结构化 LogEntry |
| C2 | 内存 ring buffer 默认容量 10,000 条，溢出 FIFO 淘汰 | 边界测试：push 10,001 条 → 头部首条被淘汰，size 仍 = 10,000 |
| C3 | SSE 端点 `GET /api/logs/stream`（text/event-stream）实时推送 | 集成测试：连接 SSE → 服务端 emit → 客户端 100ms 内收到 |
| C4 | 历史查询 `GET /api/logs?level=&source=&from=&to=&limit=` | 集成测试：构造 100 条 → `?level=ERROR&limit=10` 返回 ≤ 10 条且全部 ERROR |
| C5 | 前端虚拟滚动列表（react-virtuoso）渲染 10,000 条 < 16ms/帧 | 性能测试：注入 10K 条 → Chrome DevTools Performance FPS ≥ 55 |
| C6 | UI 级别下拉（ALL/INFO/DEBUG/WARN/ERROR）+ 源多选（Axum/Scanner/Diagnostic/Plugin）+ 关键字输入 | 组件测试：选择 ERROR + source=Axum → 列表只显示匹配项 |
| C7 | 自动滚动开关（用户向上滚动暂停）、选中复制、导出 JSON/Text、清空视图（后端 `DELETE /api/logs`） | 组件+E2E：模拟滚顶 → 新日志不跟随；导出文件可解析回 JSON 数组 |
| C8 | SSE 断线自动重连（EventSource 原生 + UI 显示重连状态） | 集成测试：服务端断开 → 客户端 3s 内重连成功并恢复增量 |

## 4. Non-Goals（明确不做）

- **不做日志持久化**：重启后 ring buffer 清零；V2 视情况评估 SQLite 落盘
- **不做日志聚合/统计图表**：无条形图/趋势线/错误率统计
- **不做跨设备/跨会话同步**：纯本地内存
- **不做搜索高亮/正则匹配**：仅简单子串 contains
- **不做日志订阅规则/告警**：仅基础过滤
- **不做 i18n**：UI 文案中文硬编码
- **不动其他 4 个 Tab 占位组件**：13/14/15/16 由各自 change 实施

## 5. Impact

**技术影响**（来自 intake + 11 协调 intake）：

| 层 | 影响 |
|----|------|
| Rust tracing | `tracing-subscriber` 注册自定义 Layer（追加到现有 default subscriber），无破坏性 |
| Axum Router | 新增 4 个路由：`/api/logs` (GET/DELETE) + `/api/logs/stream` (GET) + `/api/logs/export` (GET) |
| panelStore | 读取 `activeBottomPanelTab === 'logs'` 决定挂载（**只读**，不修改 Store API） |
| 02-asset-management | scanner 业务日志源（已通过 `emit_log()` 注入，零改动） |
| 07-diagnostic-feedback | 诊断模块日志源（已通过 tracing 通道，零改动） |

**业务影响**（用户视角）：
- ✅ 用户可在 BottomPanel「日志」Tab 看到真实运行日志、错误堆栈、扫描进度
- ✅ 调试时无需切换外部终端
- ⚠️ 重启后历史日志消失 → 用户需在重启前导出

**共享规范采纳**（来自 11-bottom-panel-shared intake）：
- 5 Tab 共享数据订阅抽象 `TabDataSource<T>`：本 change 定义 Logs 端实现（contract-writer 负责抽象）
- 共享 UI 规范：过滤栏 + 工具栏 + 4 状态（空/加载/错误/正常）必须遵守

## 6. Out of Scope

- 终端 PTY（13-bottom-panel-terminal）
- 任务输出通道（14-bottom-panel-output，依赖 05）
- 诊断问题列表（15-bottom-panel-problems，依赖 07）
- 任务队列表格（16-bottom-panel-queue，依赖 05）
- 日志聚合服务/ELK/远程上报

---

## 7. 阶段检查清单

- [x] Capabilities 可验证（每条对应测试/检查方式）
- [x] Non-Goals 显式列出
- [x] 影响面分技术+业务两侧
- [x] 词数 ≤ 500（中等变更）
- [x] DELTA ONLY（仅增量，背景引用 docs/ 路径）
