# Closure Checklist: 12-bottom-panel-logs

> **Change**: 12-bottom-panel-logs | **阶段**: 5.6 Closure-Define | **日期**: 2026-07-09
> **能力 ID**: `log-viewer`（BottomPanel「日志」Tab 完整实现）
> **关联**: [proposal.md](proposal.md) · [specs/log-viewer/spec.md](specs/log-viewer/spec.md) · [design.md](design.md) · [tasks.md](tasks.md) · [contracts/](contracts/)

---

## 0. 范围与目的

> **P0 闭环 = 用户端到端可用的最小业务流**。本 change 不进入 Phase 6 Code（implementer）之前，必须证明每一步可验证。

**最小业务闭环链 (E2E User Flow)**:

```
用户启动应用
   │
   ▼
[1] BottomPanel 容器展开 → 日志 Tab 自动激活
   │
   ▼
[2] LogsView 挂载 → 拉取历史 200 条 → 渲染 LogsList
   │
   ▼
[3] SSE 连接建立 → useLogStream.status='open'
   │
   ▼
[4] 业务模块 emit `tracing::info!()` → LogsLayer 拦截 → ring buffer push → SSE 推送
   │
   ▼
[5] 客户端 EventSource.onmessage → entries 前置追加 → react-virtuoso 自动滚动
   │
   ▼
[6] 用户选择级别/源/关键字过滤 → 列表重新计算 + 工具栏计数更新
   │
   ▼
[7] 用户点击「🗑 清空日志」+ 确认 → DELETE /api/logs → 视图清空
   │
   ▼
[8] 用户点击「⬇ 导出 JSON」→ 浏览器下载 `logs-YYYY-MM-DDTHH-MM-SS.json` + JSON.parse 成功
```

**总门禁**: 上述 8 个 P0 步骤必须全部可验证才能进入 Phase 6 Code。任何一步 FAIL → 🛑 回退 Phase 5 Plan 修正。

---

## 1. P0 闭环步骤详情

> 每步含: 验证命令 / 测试 / 截图 + 关联契约 + 任务映射

### Step [1] — BottomPanel 容器展开 + 日志 Tab 自动激活

| 项目 | 内容 |
|------|------|
| **关联契约** | spec.md §3 BDD S1 + §1.1 + §1.4 OOS §11 + I5 |
| **关联任务** | T3.4 (替换 LogsPlaceholder) |
| **关联测试** | `LogsView.test.tsx` + `e2e/12-bottom-panel-logs.spec.ts E1` |
| **关联 ADR** | ADR-019 (UI 布局) + ADR-020 (5 Store 拆分) |

**验证清单**:
- [ ] `pnpm tauri dev` 启动应用（Tauri 窗口打开）
- [ ] WelcomePanel 可见（首次启动）
- [ ] 点击 StatusBar「∧ 展开面板」按钮
- [ ] BottomPanel 从底部滑入（200ms 动画，高度 200px）
- [ ] BottomPanel 顶部 Tab 栏显示 5 个 Tab（日志/终端/输出/问题/队列）
- [ ] 日志 Tab 高亮下划线（默认 Tab）
- [ ] LogsView 渲染完成（**非** LogsPlaceholder 占位）
- [ ] `grep -r "LogsPlaceholder" src/components/layout/BottomPanelContent.tsx` → 仅 Terminal/Output/Problems/Queue 命中
- [ ] `grep -r "setActiveBottomPanelTab" src/components/bottom-panel/logs/` → **0 命中**（I5 静态检查）

**验证命令**:
```bash
# 单元测试
pnpm test LogsView.test.tsx
pnpm test BottomPanelContent.test.tsx

# 静态检查（I5 契约）
grep -r "setActiveBottomPanelTab" src/components/bottom-panel/logs/ && echo "FAIL" || echo "PASS"

# 启动应用 + 手动验证
pnpm tauri dev
# → 点 StatusBar「∧ 展开面板」→ 看到 LogsView
```

**E2E 截图**:
- 截图保存 `docs/specs/changes/12-bottom-panel-logs/screenshots/step-1-logs-tab-active.png`

**完成判定**: 所有验证清单 ✅ + 单元测试通过 + E2E Step 1 PASS

---

### Step [2] — LogsView 挂载 + 拉取历史 200 条 + 渲染 LogsList

| 项目 | 内容 |
|------|------|
| **关联契约** | spec.md §3 BDD S1 (And 子句) + api-contracts.md §1.1 + spec §4 AC-1 |
| **关联任务** | T2.1 (GET /api/logs) + T3.2 (useLogStream) + T3.3 (LogsView) |
| **关联测试** | `t1_get_api_logs_happy_path` + `LogsView.test.tsx` |

**验证清单**:
- [ ] LogsView mount 时调用 `GET /api/logs?limit=200`
- [ ] 后端返回 `{ success: true, data: [LogEntry...], count: N, buffer_size: M, buffer_capacity: 10000 }`
- [ ] 解析 LogEntry[] 成功（id/timestamp/level/source/message 5 字段）
- [ ] useLogStream.entries 数组填充
- [ ] LogList (Virtuoso) 渲染最近 200 条
- [ ] 工具栏显示：`10,000 条 | 已加载 200 条`
- [ ] 列表按 timestamp 倒序（最新在前）

**验证命令**:
```bash
# Rust 契约测试
cd src-tauri && cargo test t1_get_api_logs_happy_path -- --nocapture

# 前端组件测试
pnpm test LogsView.test.tsx -t "should display log entries from initialEntries"

# 手动 curl 验证
curl -s "http://127.0.0.1:24680/api/logs?limit=5" | python -m json.tool
```

**完成判定**: curl 返回 200 + 数组长度 ≥ 5 + LogEntry 字段完整 + 组件测试通过

---

### Step [3] — SSE 连接建立 + useLogStream.status='open'

| 项目 | 内容 |
|------|------|
| **关联契约** | spec.md §3 BDD S1 (last And) + events.md §2.4 + api-contracts.md §1.2 |
| **关联任务** | T2.2 (GET /api/logs/stream) + T3.2 (useLogStream) |
| **关联测试** | `t2_sse_log_event_delivery` + `useLogStream.test.ts` |

**验证清单**:
- [ ] LogsView mount 时调用 `useLogStream`
- [ ] useLogStream 内部 `getSseBridge().subscribe('log', onUpdate)`
- [ ] EventSource 连接 `GET /api/logs/stream` 携带 `Accept: text/event-stream` header
- [ ] 服务端校验 Accept 头 → 通过
- [ ] EventSource 收到第 1 个 `:heartbeat` 事件
- [ ] useLogStream.status 从 'connecting' → 'open'
- [ ] EventSource.readyState === 1 (OPEN)

**验证命令**:
```bash
# Rust SSE 契约测试（含 Accept 校验）
cd src-tauri && cargo test t2_sse_log_event_delivery -- --nocapture
cd src-tauri && cargo test t2_sse_missing_accept_header -- --nocapture

# 手动 SSE 连接测试
curl -N -H "Accept: text/event-stream" "http://127.0.0.1:24680/api/logs/stream"
# 期望：:heartbeat\n\n 每 30s

# 前端 Hook 测试
pnpm test useLogStream.test.ts -t "should return initial state"
```

**完成判定**: SSE 端到端 100ms 内收到事件 + status='open' + 客户端连接无错误

---

### Step [4] — 业务模块 emit `tracing::info!()` → LogsLayer 拦截 → ring buffer push → SSE 推送

| 项目 | 内容 |
|------|------|
| **关联契约** | spec.md §3 BDD S2 + spec §4 I1 + I2 + domain-models.md §6 |
| **关联任务** | T1.3 (LogsLayer) + T2.2 (SSE handler) + T5.1 (PERF SSE 延迟) |
| **关联测试** | `t7_emit_tracing_event_to_layer` + `t2_sse_log_event_delivery` + criterion benchmark |

**验证清单**:
- [ ] 业务模块（02 scanner）执行 `tracing::info!(target: "scanner", "scanning file: {}", path)`
- [ ] LogsLayer.on_event 拦截到该事件
- [ ] 构造 LogEntry（id=next_id+1, timestamp=Utc::now(), level=Info, source=Scanner, target="scanner", message=...）
- [ ] ring buffer.push(entry) → next_id 自增
- [ ] broadcaster.send(Arc::new(entry)) 推送给 SSE 订阅者
- [ ] SSE handler 收到 broadcast → 序列化为 `event: log\ndata: {json}\n\n`
- [ ] 客户端 EventSource.onmessage 触发（延迟 < 200ms，p99）
- [ ] 客户端 broadcast 容错回退：target "scanner" → LogSource::Scanner

**验证命令**:
```bash
# Rust Layer 单元测试
cd src-tauri && cargo test t7_emit_tracing_event_to_layer -- --nocapture

# Rust SSE 端到端测试
cd src-tauri && cargo test t2_sse_log_event_delivery -- --nocapture

# 性能测试（criterion）
cd src-tauri && cargo bench logs_sse_latency
# 期望：p99 < 200ms, p50 < 50ms

# 手动 E2E：触发业务事件
# 1. 启动应用
# 2. 在资产管理 Tab 添加挂载点 + 触发扫描
# 3. 切到日志 Tab
# 4. 观察 scanner 日志实时追加
```

**完成判定**: criterion p99 < 200ms + E2E 触发扫描后日志实时显示

---

### Step [5] — 客户端 EventSource.onmessage → entries 前置追加 → react-virtuoso 自动滚动

| 项目 | 内容 |
|------|------|
| **关联契约** | spec.md §3 BDD S2 (4-6 子句) + spec §4 AC-5 + I3 + I5 |
| **关联任务** | T3.2 (useLogStream) + T3.3 (LogList Virtuoso) + T5.2 (PERF 虚拟滚动) |
| **关联测试** | `useLogStream.test.ts: should dedupe entries by id` + `LogsView.test.tsx` + E2E E2 |

**验证清单**:
- [ ] useLogStream 收到 log 事件 → `setEntries(prev => [entry, ...prev].slice(0, 10000))`
- [ ] 去重逻辑：`if (prev[0]?.id === entry.id) return prev;`（SSE 重连补发防护）
- [ ] entries 数组上限 10000 条（前端也保 10K）
- [ ] react-virtuoso 重新渲染新行
- [ ] 自动滚动：`followOutput="auto"` + `atBottomStateChange` → 滚动到底部
- [ ] 工具栏计数实时增长：`10,000 条 | 已加载 201 条`

**验证命令**:
```bash
# Hook 单元测试
pnpm test useLogStream.test.ts -t "should dedupe entries by id"
pnpm test useLogStream.test.ts -t "should cap entries at 10000"

# 组件测试
pnpm test LogsView.test.tsx -t "should display log entries from initialEntries"

# 性能测试（10K 渲染 FPS）
pnpm e2e perf-virtual-scroll
# 期望：平均 FPS ≥ 55

# E2E 触发扫描
pnpm e2e 12-bottom-panel-logs -t "E2: scanner 日志实时显示"
```

**完成判定**: 10K 条渲染 FPS ≥ 55 + E2E 实时显示 + 计数准确

---

### Step [6] — 用户选择级别/源/关键字过滤 → 列表重新计算 + 工具栏计数更新

| 项目 | 内容 |
|------|------|
| **关联契约** | spec.md §3 BDD S4 + spec §4 AC-2/3/4 + domain-models.md §5 |
| **关联任务** | T3.1 (logFilterStore) + T3.3 (LogFilterBar) + T3.3 (LogList 过滤) |
| **关联测试** | `t6_logFilterStore` + `LogsView.test.tsx: should filter by level dropdown` + E2E E3 |

**验证清单**:
- [ ] LogFilterBar 渲染：级别下拉（ALL/INFO/DEBUG/WARN/ERROR）+ 源多选（10 选项）+ 关键字输入 + 自动滚动开关
- [ ] 用户选择 ERROR → logFilterStore.level='error'
- [ ] 用户选择 source=['scanner'] → logFilterStore.sources=['scanner']
- [ ] 用户输入 'fail' → 200ms debounce → logFilterStore.text='fail'
- [ ] LogList 计算 `filtered = entries.filter(e => matchLevel(e) && matchSource(e) && matchText(e))`
- [ ] 工具栏计数更新：`10,000 条 | 过滤后 N`
- [ ] 过滤操作在 16ms 内完成重渲染（I3 性能预算）

**验证命令**:
```bash
# Store 单元测试
pnpm test logFilterStore.test.ts

# 组件测试
pnpm test LogsView.test.tsx -t "should filter by level dropdown"

# E2E 完整过滤流程（spec E3 11 步）
pnpm e2e 12-bottom-panel-logs -t "E3: 过滤+搜索+自动滚动交互"
```

**完成判定**: 过滤操作 < 16ms + 计数正确 + E2E 11 步全部 PASS

---

### Step [7] — 用户点击「🗑 清空日志」+ 确认 → DELETE /api/logs → 视图清空

| 项目 | 内容 |
|------|------|
| **关联契约** | spec.md §3 BDD S5 + spec §4 AC-7 + api-contracts.md §1.3 + events.md §2.2 |
| **关联任务** | T2.3 (DELETE) + T3.3 (LogToolbar) |
| **关联测试** | `t3_delete_api_logs_clears_buffer` + `t3_delete_api_logs_idempotent` + `t3_delete_api_logs_broadcasts_clear_event` + 组件 + E2E |

**验证清单**:
- [ ] LogToolbar 渲染「🗑 清空日志」按钮
- [ ] 用户点击 → 弹出确认对话框「确认清空所有日志？此操作不可撤销。」
- [ ] 用户点击「确认清空」→ `DELETE /api/logs`
- [ ] 后端 handler 调用 `buffer.clear()` → 返回 `{ cleared: 200 }`
- [ ] 广播 `event: clear` 给所有 SSE 订阅者
- [ ] 客户端收到 clear 事件 → `setEntries([])` + Toast「日志已清空」
- [ ] LogList 显示「暂无日志记录」占位
- [ ] 工具栏计数：`10,000 条 | 已加载 0 条`
- [ ] 重复 DELETE 幂等（第二次 `{ cleared: 0 }`）

**验证命令**:
```bash
# Rust 契约测试（3 个）
cd src-tauri && cargo test t3_delete -- --nocapture

# 前端组件测试
pnpm test LogsView.test.tsx -t "should call DELETE on clear button click"

# 手动 curl
curl -s -X DELETE "http://127.0.0.1:24680/api/logs" | python -m json.tool
# 期望：{"success":true,"data":{"cleared":N}}
```

**完成判定**: 3 个 Rust 契约测试通过 + curl 200 + 组件清空 + Toast 显示

---

### Step [8] — 用户点击「⬇ 导出 JSON」→ 浏览器下载 + JSON.parse 成功

| 项目 | 内容 |
|------|------|
| **关联契约** | spec.md §3 BDD E4 + spec §4 AC-9/10 + api-contracts.md §1.4 + validation-rules.md §2.5 |
| **关联任务** | T2.4 (GET /api/logs/export) + T3.3 (LogToolbar export) |
| **关联测试** | `t4_export_json_format` + `t4_export_text_format` + `t4_export_invalid_format` + `t4_export_filename_format` + 组件 + E2E E4 |

**验证清单**:
- [ ] LogToolbar 渲染「⬇ 导出 JSON ▼」+「⬇ 导出 Text」按钮
- [ ] 用户点击「⬇ 导出 JSON」→ 浏览器下载 `logs-YYYY-MM-DDTHH-MM-SS.json`
- [ ] 文件名格式：`logs-2026-07-09T12-34-56.json`（冒号被替换为 `-`，Windows 合法）
- [ ] 文件内容：JSON 数组，length ≥ 1,000（如果 buffer 有这么多）
- [ ] 每条 LogEntry 包含 id, timestamp, level, source, message 5 字段
- [ ] `JSON.parse(fileContent)` 无错误
- [ ] Text 格式：每行 `[HH:MM:SS.nanoseconds] [LEVEL] [source] message`
- [ ] Text 文件可被 `tail -f` 实时查看
- [ ] 非法 format=xml → HTTP 400 + 错误码 422006

**验证命令**:
```bash
# Rust 契约测试（4 个）
cd src-tauri && cargo test t4_export -- --nocapture

# 手动导出 + 解析验证
curl -s "http://127.0.0.1:24680/api/logs/export?format=json" -o /tmp/test-export.json
python -c "import json; d = json.load(open('/tmp/test-export.json')); assert isinstance(d, list); assert len(d) > 0; assert 'id' in d[0] and 'timestamp' in d[0] and 'level' in d[0] and 'source' in d[0] and 'message' in d[0]; print('PASS')"

# Text 导出
curl -s "http://127.0.0.1:24680/api/logs/export?format=text" -o /tmp/test-export.log
head -3 /tmp/test-export.log
# 期望：[10:23:00.123] [INFO]  [axum]    ...

# 非法 format
curl -s "http://127.0.0.1:24680/api/logs/export?format=xml" -o /dev/null -w "%{http_code}"
# 期望：400

# E2E 完整导出流程
pnpm e2e 12-bottom-panel-logs -t "E4: 导出 JSON → 重新解析回结构化数据"
```

**完成判定**: 4 个 Rust 契约测试通过 + 手动 JSON.parse 成功 + 4 项字段断言 + E2E E4 PASS

---

## 2. 关联矩阵 — 任务 ↔ 闭环步骤 ↔ 契约

| 闭环步骤 | 任务 | 契约 | 测试用例 | 截图 |
|---------|------|------|---------|------|
| **[1] BottomPanel 展开 + Tab 激活** | T3.4 | spec §3 BDD S1 + I5 | LogsView.test.tsx + E1 | step-1-logs-tab-active.png |
| **[2] 拉取历史 + 渲染 LogsList** | T2.1, T3.2, T3.3 | api-contracts §1.1 + spec §4 AC-1 | t1_get_api_logs_happy_path | step-2-history-loaded.png |
| **[3] SSE 连接 + status='open'** | T2.2, T3.2 | events §2.4 + api-contracts §1.2 | t2_sse_log_event_delivery + t2_sse_missing_accept_header | step-3-sse-connected.png |
| **[4] tracing emit → SSE 推送** | T1.3, T2.2, T5.1 | spec §4 I1 + I2 + events §2.1 | t7_emit_tracing_event_to_layer + criterion | step-4-trace-emit.png |
| **[5] 自动追加 + 虚拟滚动** | T3.2, T3.3, T5.2 | spec §3 BDD S2 + I3 + AC-5 | useLogStream dedupe/cap + perf-virtual-scroll | step-5-auto-scroll.png |
| **[6] 过滤 + 搜索 + 自动滚动** | T3.1, T3.3 | spec §3 BDD S4 + AC-2/3/4 | logFilterStore.test + E3 | step-6-filtered.png |
| **[7] 清空日志 + DELETE** | T2.3, T3.3 | spec §3 BDD S5 + AC-7 + api-contracts §1.3 | t3_delete_* (3) | step-7-cleared.png |
| **[8] 导出 JSON + 解析** | T2.4, T3.3 | spec §3 E4 + AC-9/10 + api-contracts §1.4 | t4_export_* (4) | step-8-exported.png |

---

## 3. P1 增强闭环（不阻塞 P0 Code，但必须 Record）

| 增强 | 关联任务 | 关联契约 | 阻断? |
|------|---------|---------|:----:|
| SSE 端到端 p99 < 200ms | T5.1 | spec §4 I2 | 🟡 MEDIUM |
| 虚拟滚动 10K FPS ≥ 55 | T5.2 | spec §4 I3 | 🟡 MEDIUM |
| 边界 + 异常路径 | T5.3 | validation-rules §3-5 | 🟢 LOW |
| TabDataSource 抽象 | T6.1 | domain-models §7 | 🟡 MEDIUM |

**规则**: P1 增强**允许**在 P0 Code 完成后异步推进，但必须在 **Phase 7 Review 之前**完成（否则 Scorecard 评分受影响）。

---

## 4. 总门禁

> **核心铁律**: 所有 8 个 P0 闭环步骤必须全部 ✅ 才能进入 Phase 6 Code（implementer）。任何一步 FAIL → 🛑 回退。

| # | P0 步骤 | 验证方式 | 门禁状态 |
|:-:|--------|---------|:--------:|
| 1 | BottomPanel 展开 + Tab 激活 | E2E + 静态检查 (I5) | ☐ |
| 2 | 拉取历史 + 渲染 LogsList | curl + 单元测试 | ☐ |
| 3 | SSE 连接 + status='open' | curl + 单元测试 | ☐ |
| 4 | tracing emit → SSE 推送 | criterion + 单元测试 | ☐ |
| 5 | 自动追加 + 虚拟滚动 | 性能测试 + Hook 测试 | ☐ |
| 6 | 过滤 + 搜索 + 自动滚动 | 组件测试 + E2E E3 | ☐ |
| 7 | 清空日志 + DELETE | curl + 契约测试 (3) | ☐ |
| 8 | 导出 JSON + 解析 | curl + 契约测试 (4) + E2E E4 | ☐ |

**总门禁**: 8/8 ✅ = PASS，可进入 Phase 6 Code  
**失败处理**: 任意 ☐ = 🛑 立即停止，记录失败原因，回退 Phase 5 Plan 修正

---

## 5. 阻塞登记

> 当前已知阻塞（来自 state-card.md + proposal §5）：

| 阻塞 | 等级 | 来源 | 解锁条件 |
|------|:----:|------|---------|
| **TabDataSource<T> 抽象定义未落定** | 🟡 MEDIUM | 11 协调 change | 11 contract-writer 在 contract 阶段产出 `panelStore.types.ts` 类型定义 |
| 02-asset-management Review 阶段 | 🟡 MEDIUM | 11-bottom-panel-shared 依赖 | 02 通过 Review（scanner 日志源契约生效） |
| 11 协调 change 5 Tab 数据源注册顺序 | 🟢 LOW | 11 协调 change | Logs → Problems → Output → Queue → Terminal（11 推荐顺序） |

**注**: 本 change 是 11 协调 change 抽象的**首个具体实现**，T6.1 任务承担协调职责。

---

## 6. 阶段检查清单

- [x] 最小业务闭环链 8 步完整（启动 → 展开 → 拉取 → SSE → 推送 → 过滤 → 清空 → 导出）
- [x] P0 闭环步骤每步可验证（含验证命令/测试/截图）
- [x] 关联矩阵 — 任务 ↔ 闭环步骤 ↔ 契约（8 行 × 5 列全覆盖）
- [x] 总门禁: 8 个 P0 步骤全部 ✅ 才能进 Phase 6 Code
- [x] P1 增强不阻塞 P0 Code（明确标注等级）
- [x] 阻塞登记（3 项，含解锁条件）
