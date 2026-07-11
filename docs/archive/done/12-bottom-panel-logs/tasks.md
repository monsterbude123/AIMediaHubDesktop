# Tasks: 12-bottom-panel-logs

> **Change**: 12-bottom-panel-logs | **阶段**: 5 Plan | **日期**: 2026-07-09
> **关联**: [proposal.md](proposal.md) · [specs/log-viewer/spec.md](specs/log-viewer/spec.md) · [design.md](design.md) · [contracts/](contracts/) · [closure-checklist.md](closure-checklist.md)
> **总预估工期**: 9.5 个工作日（P0 最小闭环 5.5 天 + P1 增强 3 天 + P2 文档/索引 1 天）

---

## 0. 任务索引

> **依赖图**: P0 (最小闭环) → P1 (增强) → P2 (文档/索引)
> **契约引用**: 每个 task 必标 `[Contract: <文件>#<章节>]`
> **质量门禁**: TDD 任务前置 🔴RED → 🟢GREEN → 🔍DRIFT

| Phase | 任务组 | 任务数 | 工期 | 前置 |
|:-----:|--------|:----:|:---:|:----:|
| P0 | T1: Rust 数据层 | 3 | 1.5d | — |
| P0 | T2: Rust 4 端点 + SSE | 4 | 2.0d | T1 |
| P0 | T3: React 组件层 | 4 | 1.5d | T2 |
| P0 | T4: 集成 E2E | 1 | 0.5d | T3 |
| P1 | T5: 性能 + 边界加固 | 3 | 2.0d | T4 |
| P1 | T6: 共享抽象联动 | 1 | 1.0d | T3 |
| P2 | T7: 文档/索引同步 | 2 | 1.0d | T4 + T5 + T6 |

---

## 1. P0 任务组 — 最小业务闭环（5.5 天）

### T1: Rust 数据层（1.5 天）

#### T1.1 [TDD] LogEntry + LogLevel + LogSource 域模型 [Contract: domain-models.md §2]

| 项目 | 内容 |
|------|------|
| **类型** | Backend (Rust) |
| **工期** | 0.5d |
| **前置** | — |
| **标记** | [TDD] 🔴RED → 🟢GREEN |
| **产出** | `src-tauri/src/services/logs/mod.rs` + `buffer.rs` |

**步骤**:
1. 🔴 **RED**: 写单元测试 `tests/logs_domain_test.rs`:
   - `test_log_entry_serialize_roundtrip` — 序列化 + 反序列化字段一致
   - `test_log_level_lowercase_serde` — level JSON 序列化后是小写
   - `test_log_source_from_target` — 映射规则（axum → Axum, scanner/asset → Scanner, sqlx/db → Db, ...）
   - `test_log_source_unknown_fallback_to_axum` — 未知 target → Axum
2. 🟢 **GREEN**: 实现 `LogEntry` / `LogLevel` / `LogSource` + `LogSource::from_target` + `LogSource as_str()` + `truncate_message()`
3. 🔍 **DRIFT**: `cargo test logs_domain_test --no-fail-fast`

**验收**:
- 全部测试通过
- `cargo clippy -- -D warnings` 零警告
- LogEntry 字段 1:1 对应 domain-models §2.2

#### T1.2 [TDD] LogsBufferState ring buffer [Contract: domain-models.md §3 + validation-rules.md §4]

| 项目 | 内容 |
|------|------|
| **类型** | Backend (Rust) |
| **工期** | 0.5d |
| **前置** | T1.1 |
| **标记** | [TDD] [CONTRACT_TEST T6] 🔴RED → 🟢GREEN |
| **产出** | `src-tauri/src/services/logs/buffer.rs` |

**步骤**:
1. 🔴 **RED**: 写单元测试:
   - `t6_ring_buffer_fifo_eviction_at_capacity` — 推 10,001 条 → len=10,000 + 最早 id=0 淘汰
   - `t6_ring_buffer_capacity_clamping` — `LOG_BUFFER_SIZE=500` → clamp 1000；`=200000` → clamp 100000
   - `t6_ring_buffer_min_capacity` — capacity=1000 推 1001 → len=1000
   - `query_desc_by_id` — query 返回倒序（最新在前）
2. 🟢 **GREEN**: 实现 `LogsBufferState::new/push/clear/query` + `LogsBufferConfig::from_env` + `SharedLogsBuffer = Arc<Mutex<LogsBufferState>>`
3. 🔍 **DRIFT**: `cargo test logs_buffer_test --no-fail-fast`

**验收**:
- 4 个测试通过
- clamp 行为符合 validation-rules §4.1

#### T1.3 [TDD] LogsLayer tracing Layer + LogSource::from_target [Contract: domain-models.md §6]

| 项目 | 内容 |
|------|------|
| **类型** | Backend (Rust) |
| **工期** | 0.5d |
| **前置** | T1.2 |
| **标记** | [TDD] [CONTRACT_TEST T7] |
| **产出** | `src-tauri/src/services/logs/layer.rs` + `sensitive.rs` |

**步骤**:
1. 🔴 **RED**: 写单元测试:
   - `t7_message_truncation_at_8kb` — 9KB message → 截断至 8KB + `…[truncated]`
   - `t7_sensitive_fields_filtered` — 含 `password` / `api_key` 的 fields 被过滤
   - `t7_id_timestamp_strictly_increasing` — 1000 条 id 严格递增
   - `t7_emit_tracing_event_to_layer` — `tracing::info!(target: "axum", "test")` → ring buffer 收到
2. 🟢 **GREEN**: 实现 `LogsLayer::on_event` + `LogEntryVisitor` (record_debug/record_str) + `sanitize_fields` + `truncate_message`
3. 🔍 **DRIFT**: `cargo test logs_layer_test --no-fail-fast`

**验收**:
- 4 个测试通过
- 敏感字段过滤白名单 14 键（validation-rules §3.1）
- message 截断不破坏 UTF-8 char boundary

### T2: Rust 4 端点 + SSE（2.0 天）

#### T2.1 [CONTRACT_TEST T1] GET /api/logs + LogFilterParams [Contract: api-contracts.md §1.1 + validation-rules.md §2.1-2.4]

| 项目 | 内容 |
|------|------|
| **类型** | Backend (Rust) |
| **工期** | 0.5d |
| **前置** | T1.3 |
| **标记** | [CONTRACT_TEST T1] [DRIFT_CHECK] |
| **产出** | `src-tauri/src/services/logs/filter.rs` + `handlers.rs` |

**步骤**:
1. 🔴 **RED**: 写集成测试 `tests/contract_logs.rs`:
   - `t1_get_api_logs_happy_path` — 100 条 + `?level=ERROR&limit=10` → ≤10 条且全部 ERROR
   - `t1_get_api_logs_source_csv_filter` — `?source=axum,scanner` → 过滤生效
   - `t1_get_api_logs_invalid_level` — `?level=warning` → 422001
   - `t1_get_api_logs_limit_out_of_range` — `?limit=20000` → 422005
2. 🟢 **GREEN**: 实现 `LogFilterParams` + `deserialize_csv` + `validate_level/limit/source/rfc3339` + `get_logs` handler
3. 🔍 **DRIFT**: 运行 `cargo test t1_*` + 检查 API 响应 schema 与 contract test 1:1

**验收**:
- 4 个 contract test 通过
- 错误码 422001/422002/422003/422004/422005 触发路径正确

#### T2.2 [CONTRACT_TEST T2] GET /api/logs/stream SSE [Contract: api-contracts.md §1.2 + events.md §2.1-2.4]

| 项目 | 内容 |
|------|------|
| **类型** | Backend (Rust) |
| **工期** | 0.5d |
| **前置** | T2.1 |
| **标记** | [CONTRACT_TEST T2] |
| **产出** | `src-tauri/src/services/logs/stream.rs` |

**步骤**:
1. 🔴 **RED**: 写集成测试:
   - `t2_sse_log_event_delivery` — 100ms 内收到事件
   - `t2_sse_missing_accept_header` — 缺 Accept → 406
   - `t2_sse_heartbeat_interval` — 30s 内收到至少 1 次 `:heartbeat`（可缩短为 1s 测）
   - `t2_sse_broadcast_lagged_error` — 推 1100 条 + 慢消费者 → `RecvError::Lagged`
2. 🟢 **GREEN**: 实现 `get_logs_stream` handler + `BroadcastStream::new(rx).filter_map(...)` + `KeepAlive::interval(30s)` + Accept 头校验
3. 🔍 **DRIFT**: `cargo test t2_*`

**验收**:
- 4 个 contract test 通过
- SSE 协议与 modules/05-shared-module.md §5.1 对齐
- BROADCAST_LAGGED 错误事件 payload 与 events.md §2.3 一致

#### T2.3 [CONTRACT_TEST T3] DELETE /api/logs [Contract: api-contracts.md §1.3 + events.md §2.2]

| 项目 | 内容 |
|------|------|
| **类型** | Backend (Rust) |
| **工期** | 0.5d |
| **前置** | T2.2 |
| **标记** | [CONTRACT_TEST T3] |
| **产出** | `handlers.rs` (delete_logs) |

**步骤**:
1. 🔴 **RED**: 写集成测试:
   - `t3_delete_api_logs_clears_buffer` — 200 条 → DELETE → `{cleared: 200}` + buffer 空
   - `t3_delete_api_logs_idempotent` — 连续 2 次 DELETE → 第二次 `cleared: 0`
   - `t3_delete_api_logs_broadcasts_clear_event` — 广播 `event: clear` 给 SSE 订阅者
2. 🟢 **GREEN**: 实现 `delete_logs` handler + 调用 `buffer.clear()` + `broadcaster.send(LogClearEvent)`
3. 🔍 **DRIFT**: `cargo test t3_*`

**验收**:
- 3 个 contract test 通过
- `next_id` 不重置（spec §4 I1）
- clear 事件 broadcast 成功

#### T2.4 [CONTRACT_TEST T4] GET /api/logs/export [Contract: api-contracts.md §1.4 + events.md §0]

| 项目 | 内容 |
|------|------|
| **类型** | Backend (Rust) |
| **工期** | 0.5d |
| **前置** | T2.3 |
| **标记** | [CONTRACT_TEST T4] |
| **产出** | `handlers.rs` (get_logs_export) + 路由注册 |

**步骤**:
1. 🔴 **RED**: 写集成测试:
   - `t4_export_json_format` — JSON 数组合法解析 + 5 字段
   - `t4_export_text_format` — 每行 `[HH:MM:SS.nanoseconds] [LEVEL] [source] message`
   - `t4_export_invalid_format` — `?format=xml` → 422006
   - `t4_export_filename_format` — 文件名含 UTC 时间戳 + 无冒号
2. 🟢 **GREEN**: 实现 `get_logs_export` handler + JSON / Text 序列化 + Content-Disposition header + filename 构造
3. 🔍 **DRIFT**: `cargo test t4_*`

**验收**:
- 4 个 contract test 通过
- 路由注册 `src-tauri/src/api/logs/mod.rs::router()` + 主 Router 集成

### T3: React 组件层（1.5 天）

#### T3.1 [TDD] ApiClient 扩展 + logFilterStore [Contract: api-contracts.md §3.1 + domain-models.md §5]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.5d |
| **前置** | T2.4（后端可调用） |
| **标记** | [TDD] [CONTRACT_TEST T6] |
| **产出** | `src/shared/api-client.ts` (扩展) + `logFilterStore.ts` |

**步骤**:
1. 🔴 **RED**: 写组件测试 `src/components/bottom-panel/logs/__tests__/logFilterStore.test.ts`:
   - `should set level correctly` — setLevel('error') → state.level='error'
   - `should toggle source correctly` — toggleSource('axum') 2 次 → 回到 []
   - `should reset all filters to defaults` — reset() → 恢复默认
   - `should set text correctly` — setText('fail') → state.text='fail'
2. 🟢 **GREEN**: 实现 `logsApi = { get, delete, export, stream }` + `useLogFilterStore` (Zustand)
3. 🔍 **DRIFT**: `pnpm test logFilterStore.test`

**验收**:
- 4 个 Store 单元测试通过
- `ApiClient.logsApi` 错误统一抛 `ApiRequestError`

#### T3.2 [TDD] useLogStream Hook + sse-bridge 订阅 [Contract: events.md §2.1-2.3 + domain-models.md §8]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.5d |
| **前置** | T3.1 |
| **标记** | [TDD] [CONTRACT_TEST T8] |
| **产出** | `useLogStream.ts` + `LogsDataSource.ts` |

**步骤**:
1. 🔴 **RED**: 写 Hook 测试 `useLogStream.test.ts`:
   - `should return initial state` — status='connecting', entries=[]
   - `should dedupe entries by id` — 重复 id 跳过
   - `should cap entries at 10000` — 推 10001 → len=10000
   - `should disconnect on unmount` — unsubscribe 调用
   - `should clear local entries on clear()` — 调用后 entries=[]
2. 🟢 **GREEN**: 实现 `useLogStream(options)` + `logsDataSource: TabDataSource<LogEntry>` + sse-bridge subscribe('log'/'clear'/'error')
3. 🔍 **DRIFT**: `pnpm test useLogStream.test`

**验收**:
- 5 个 Hook 单元测试通过
- 自动重连 + 横幅状态机（connecting/open/reconnecting/offline/closed）

#### T3.3 [CONTRACT_TEST T7] LogsView + LogFilterBar + LogList + LogToolbar 组件 [Contract: spec.md §3 BDD S1-S6 + prototypes/log-viewer-*.md]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.5d |
| **前置** | T3.2 |
| **标记** | [CONTRACT_TEST T7] [TDD] |
| **产出** | `LogsView.tsx` + `LogFilterBar.tsx` + `LogList.tsx` + `LogRow.tsx` + `LogToolbar.tsx` + `SseReconnectBanner.tsx` |

**步骤**:
1. 🔴 **RED**: 写组件测试 `LogsView.test.tsx`:
   - `should render logs list when activeBottomPanelTab === 'logs'`
   - `should display "暂无日志记录" empty state`
   - `should filter by level dropdown` — 选 ERROR → 仅 ERROR
   - `should show SSE reconnect banner on disconnect`
   - `should call DELETE on clear button click`
2. 🟢 **GREEN**: 实现组件:
   - `LogsView` 主组件（替换 LogsPlaceholder）
   - `LogFilterBar` 级别下拉 + 源多选 + 关键字 200ms debounce + 自动滚动切换
   - `LogList` react-virtuoso + `followOutput="auto"` + `atBottomStateChange` 自动滚动暂停
   - `LogRow` 单行渲染（时间 + 级别色 + 源 + message）
   - `LogToolbar` 计数 + 清空 + 导出 JSON/Text + 复制选中
   - `SseReconnectBanner` 顶部横幅 4 变体（connecting/reconnecting/offline/connected）
3. 🔍 **DRIFT**: `pnpm test LogsView.test`

**验收**:
- 5 个组件测试通过
- 颜色与 07 诊断模块同色系（INFO=green-400 / WARN=yellow-400 / ERROR=red-400）
- 关键交互：滚顶暂停 / 点底部恢复 / 双击复制 / 导出文件名格式

#### T3.4 [TDD] 替换 LogsPlaceholder + BottomPanelContent 集成 [Contract: spec.md §1.1 + I5]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.25d（半天 - 集成） |
| **前置** | T3.3 |
| **标记** | [TDD] [DRIFT_CHECK] |
| **产出** | `src/components/layout/BottomPanelContent.tsx` (修改) |

**步骤**:
1. 🔴 **RED**: 写组件测试:
   - `LogsPlaceholder should not be rendered when activeBottomPanelTab === 'logs'`
   - `LogsView should be rendered when activeBottomPanelTab === 'logs'`
   - **静态检查**: `grep -r "setActiveBottomPanelTab" src/components/bottom-panel/logs/` → 0 命中
2. 🟢 **GREEN**: 修改 `BottomPanelContent.tsx`:
   - `if (activeBottomPanelTab === 'logs') return <LogsView />`
   - 保留其他 4 Tab 占位（Terminal/Output/Problems/Queue 不动）
3. 🔍 **DRIFT**: `pnpm test BottomPanelContent.test` + `pnpm lint` + `tsc --noEmit`

**验收**:
- LogsView 替换 LogsPlaceholder
- panelStore 只读契约 grep 验证 0 命中
- 其他 4 Tab 占位组件**未修改**

### T4: 集成 E2E（0.5 天）

#### T4.1 [E2E] Playwright E2E 4 场景 [Contract: spec.md §5 E1-E4 + acceptance-scorecard]

| 项目 | 内容 |
|------|------|
| **类型** | Test (E2E) |
| **工期** | 0.5d |
| **前置** | T3.4 + T2.4（前后端贯通） |
| **标记** | [E2E] [DRIFT_CHECK] |
| **产出** | `e2e/12-bottom-panel-logs.spec.ts` |

**步骤**:
1. 🔴 **RED**: 写 E2E 场景（playwright）:
   - **E1**: 启动应用 → 展开 BottomPanel → 看到日志 Tab → 列表显示 ≥ 5 条
   - **E2**: 触发扫描器 → 日志 Tab 实时显示 scanner 源日志
   - **E3**: 过滤 + 搜索 + 自动滚动交互全流程（10 步）
   - **E4**: 导出 JSON → 重新解析 → 字段完整
2. 🟢 **GREEN**: 实现页面对象 + 步骤 + 断言
3. 🔍 **DRIFT**: `pnpm e2e 12-bottom-panel-logs`（本地需启动 dev service）

**验收**:
- 4 个 E2E 场景全通过
- 截图存档（spec §5 E4 验证导出文件名格式）

---

## 2. P1 任务组 — 性能 + 边界加固 + 共享抽象（3.0 天）

### T5: 性能 + 边界加固（2.0 天）

#### T5.1 [PERF] SSE 端到端延迟 < 200ms [Contract: spec.md §4 I2 + events.md §4.1]

| 项目 | 内容 |
|------|------|
| **类型** | Test (Performance) |
| **工期** | 0.5d |
| **前置** | T4.1 |
| **标记** | [PERF] |
| **产出** | `benches/logs_sse_latency.rs` (criterion) |

**步骤**:
1. 写 criterion benchmark: 1000 次 emit → SSE 端到端延迟
2. 断言 p99 < 200ms, p50 < 50ms
3. 若不达标：优化 LogsLayer on_event（用 `parking_lot::Mutex` 替换 tokio Mutex）+ 调整 broadcast 容量

**验收**:
- p99 < 200ms
- p50 < 50ms

#### T5.2 [PERF] 虚拟滚动 10K 条 FPS ≥ 55 [Contract: spec.md §4 I3]

| 项目 | 内容 |
|------|------|
| **类型** | Test (Performance) |
| **工期** | 0.5d |
| **前置** | T4.1 |
| **标记** | [PERF] |
| **产出** | `e2e/perf-virtual-scroll.spec.ts` + Chrome DevTools script |

**步骤**:
1. 注入 10K 条 mock 日志到 LogList
2. Chrome DevTools Performance profile 60 秒
3. 断言平均 FPS ≥ 55
4. 若不达标：调整 Virtuoso `overscan` 参数 + memoize LogRow

**验收**:
- 平均 FPS ≥ 55
- 偶发掉帧 < 5%

#### T5.3 [TDD] 边界 + 异常路径加固 [Contract: validation-rules.md §3-5]

| 项目 | 内容 |
|------|------|
| **类型** | Backend + Frontend |
| **工期** | 1.0d |
| **前置** | T4.1 |
| **标记** | [TDD] [CONTRACT_TEST T7] |
| **产出** | 多个测试文件 |

**步骤**:
1. **Rust 边界**:
   - `t6_ring_buffer_capacity_zero_panics_at_startup` — capacity=0 启动期 panic（fail-fast）
   - `t7_unknown_level_falls_back_to_info` — level 容错
   - `t2_sse_broadcast_lagged_error` — 慢消费者 BROADCAST_LAGGED
2. **Rust 导出**:
   - 空 buffer 导出返回 `[]` / 空字符串 + HTTP 200
3. **Rust 敏感信息**:
   - 14 键白名单（password/token/api_key/...）过滤 + emit warn
   - 字段长度限制（url ≤ 2KB, body ≤ 4KB, stack ≤ 8KB, 其他 ≤ 1KB）
4. **前端异常**:
   - DELETE 失败 → Toast「清空失败」+ entries 保留
   - 导出失败 → Toast「导出失败」
   - 关键字搜索空字符串 → 不过滤
5. 🔍 **DRIFT**: `cargo test` + `pnpm test`

**验收**:
- 8 个边界测试通过
- 错误码 100002/100003/422007 触发路径正确

### T6: 共享抽象联动（1.0 天）

#### T6.1 [CONTRACT_TEST T5] TabDataSource<LogEntry> 抽象契约 [Contract: domain-models.md §7 + 11 协调 change]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) + 跨 change 协调 |
| **工期** | 1.0d |
| **前置** | T3.2（logsDataSource 已实现） |
| **标记** | [CONTRACT_TEST T5] |
| **产出** | `src/shared/stores/panelStore.types.ts` (与 11 协调 change 对齐) |

**步骤**:
1. **协调 11-bottom-panel-shared contract-writer**:
   - 确认 `TabDataSource<T>` 类型定义在 `panelStore.types.ts`
   - 字段：`fetch(params) → Promise<T[]>` / `subscribe(onUpdate) → unsubscribe` / `clear?() → Promise<void>`
2. 写 contract test T5 (react-component.test.tsx):
   - `logsDataSource.fetch({level: 'info'})` → 调用 GET /api/logs
   - `logsDataSource.subscribe(onUpdate)` → SSE log 事件触发 onUpdate
   - `logsDataSource.clear()` → 调用 DELETE /api/logs
   - 类型检查 `const source: TabDataSource<LogEntry> = logsDataSource` 编译通过
3. 🔍 **DRIFT**: `pnpm test t5_*`

**验收**:
- 3 个 contract test 通过
- 类型与 11 协调 change 完全一致
- LogsDataSource 是 11 协调 change 抽象的**首个具体实现**（供 13/14/15/16 复用）

---

## 3. P2 任务组 — 文档/索引同步（1.0 天）

### T7: 文档/索引同步（1.0 天）

#### T7.1 [Doc] DOC SYNC #1 — 文档回流 [Contract: fullstack workflow §5.5]

| 项目 | 内容 |
|------|------|
| **类型** | Doc |
| **工期** | 0.5d |
| **前置** | T4.1 + T5 + T6 |
| **标记** | [Doc] |
| **产出** | 更新 `docs/contracts/manifest-schema.json` (如适用) + `docs/CODEMAPS/*.md` + `docs/.docmap/docmap.db` + `docs/scaffold-roadmap.md` 状态 |

**步骤**:
1. **更新 CODEMAPS/*.md**（按模块拆分）: 添加本 change 的 design.md / tasks.md / closure-checklist.md 索引；同时 SQLite 索引由 `doc-map-manager` 技能自动增量更新
2. **更新 scaffold-roadmap.md**: 在「12」位置标注「✅ Phase 6 Code 完成」（如适用）
3. **更新 .state-card.md**: 阶段从 `5` 推进到 `6`
4. **更新 index**: `python build-index.py --incremental --no-zvec --no-chroma`（仅 SQLite 加速）

**验收**:
- `git diff --stat -- docs/` 展示变更
- `python build-index.py --diff` 列出新增文件

#### T7.2 [Doc] Acceptance Scorecard 生成 [Contract: fullstack workflow §7]

| 项目 | 内容 |
|------|------|
| **类型** | Doc |
| **工期** | 0.5d |
| **前置** | T4.1 + T5 + T6 |
| **标记** | [Doc] |
| **产出** | `docs/specs/changes/12-bottom-panel-logs/acceptance-scorecard.md` |

**步骤**:
1. 由 implementer 提交量化汇报（含测试通过率 / coverage / lint 0 / typecheck 0 / performance 指标）
2. 由 reviewer 评分（7 维度 + 总分 ≥ 4.0 + 单维度 ≥ 3.0 + 安全 ≥ 4.0）

**验收**:
- Scorecard 完整 7 维度评分
- 25 个 Acceptance Criteria 全部 PASS

---

## 4. 任务依赖图

```
P0 最小闭环
═══════════════════════════════════════════════════════════════
T1.1 (LogEntry+LogLevel+LogSource) ──→ T1.2 (LogsBufferState) ──→ T1.3 (LogsLayer)
                                                                          │
                                                                          ▼
T3.1 (ApiClient+logFilterStore) ←── T2.1 (GET /api/logs) ←── T2.2 (GET /stream SSE)
                                              │                      │
                                              ▼                      ▼
                                        T2.3 (DELETE) ←──── T2.4 (export)
                                              │
                                              ▼
                                        T3.1 (ApiClient+logFilterStore) ──→ T3.2 (useLogStream)
                                                                                       │
                                                                                       ▼
                                                                                T3.3 (LogsView 组件)
                                                                                       │
                                                                                       ▼
                                                                                T3.4 (替换 LogsPlaceholder)
                                                                                       │
                                                                                       ▼
                                                                                T4.1 (E2E 4 场景)
                                                                                       │
                                                                                       ▼
P1 增强                                                                  ──→ T5.1 (PERF SSE)
═══════════════════════════════════════════════════════════════                                                │
                                                                                                              ▼
                                                                                                       T5.2 (PERF 虚拟滚动)
                                                                                                              │
                                                                                                              ▼
                                                                                                       T5.3 (边界+异常)
                                                                                                              │
                                                                                                              ▼
                                                                                                       T6.1 (TabDataSource 联动)
                                                                                                              │
                                                                                                              ▼
P2 文档/索引                                                            ──→ T7.1 (DOC SYNC #1) → T7.2 (Scorecard)
═══════════════════════════════════════════════════════════════
```

---

## 5. 总工期估算

| 阶段 | 任务数 | 工期 |
|------|:-----:|:---:|
| P0 (T1-T4) | 12 | 5.5d |
| P1 (T5-T6) | 4 | 3.0d |
| P2 (T7) | 2 | 1.0d |
| **合计** | **18** | **9.5d** |

> 9.5 个工作日 ≈ 2 个工作周（按 5d/week 计）

---

## 6. 任务标注速查

| 标签 | 含义 | 数量 |
|------|------|:----:|
| [TDD] | 测试驱动（🔴RED → 🟢GREEN） | 8 |
| [CONTRACT_TEST] | 契约测试（来自 contracts/contract-tests/） | 7 (T1-T7 + T8 + T5) |
| [DRIFT_CHECK] | 契约 vs 代码漂移检查 | 4 |
| [E2E] | 端到端测试 | 1 (含 4 场景) |
| [PERF] | 性能测试 | 2 |
| [Doc] | 文档/索引 | 2 |

---

## 7. 阶段检查清单

- [x] 任务粒度 1-2 天可完成（最大 1.0d，最小 0.25d）
- [x] 任务标注契约（每个 task 引用 contract 路径/章节）
- [x] 任务分类: Backend (Rust) / Frontend (React) / Test / Doc
- [x] 任务依赖 (P1 → P2 → P3)
- [x] 任务标注 [TDD] / [CONTRACT_TEST] / [DRIFT_CHECK] / [PERF] / [E2E] / [Doc]
- [x] 总预估工期 9.5 天（2 周）
- [x] 依赖图清晰可见
