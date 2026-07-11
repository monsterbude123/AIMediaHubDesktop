# Tasks: 19-source-health-monitor

> **Change**: 19-source-health-monitor | **阶段**: Phase 5 Plan
> **设计**: [design.md](./design.md) ✅ Approved
> **契约**: [contracts/api-contracts.md](./contracts/api-contracts.md) · [domain-models.md](./contracts/domain-models.md) · [events.md](./contracts/events.md) · [validation-rules.md](./contracts/validation-rules.md)
> **关联**: [spec.md](./spec.md) · [proposal.md](./proposal.md) · [prototypes/](./prototypes/)
> **策略**: 方案 B（平衡）— M1 → M2 → M3 → M4 → M5 → §6 文档 → §7 E2E → §8 Review 顺序执行
> **总估时**: 18-25h（2-3 天）
> **依赖**: contracts/ approved ✅ + prototypes v1 approved ✅ + 18-diagnostic 已落地 ✅ + 12 useLogStream 已合并 ✅ + 10 store 已存在 ✅

---

## 📋 任务索引（按 8 阶段分组）

| 阶段 | 任务数 | 时间 | 涉及决策 | 优先级 |
|------|------:|-----:|---------|:---:|
| **§1 后端联通检测** (M1) | 5 | 4-6h | D1, D6 | P0 |
| **§2 18-diagnostic 路径改名** (M1-M2) | 4 | 2-3h | D5 | P0 |
| **§3 useSourceHealth hook** (M3) | 2 | 2-3h | D2, D6, D8 | P0 |
| **§4 UI 圆点 + Banner** (M4) | 4 | 3-4h | D3, D4 | P0 |
| **§5 SettingsPage 集成** (M5) | 3 | 1-2h | D7 | P0 |
| **§6 文档同步** (M5) | 5 | 2-3h | D5 | P0 |
| **§7 E2E + 集成测试** | 3 | 2-3h | D8 | P1 |
| **§8 Review + Commit** | 3 | 1h | — | P0 |
| **总计** | **29** | **~18-25h** | D1-D8 | — |

---

## §1 后端联通检测（M1, 关联 D1/D6）

> 涉及契约: [api-contracts.md §2.1](./contracts/api-contracts.md) + [domain-models.md §3](./contracts/domain-models.md) + [validation-rules.md §2.1 R1](./contracts/validation-rules.md)
> 涉及原型: [prototypes/04-states.md](./prototypes/04-states.md)（启动期状态机）

- [ ] **1.1** T1.1: 后端 `src-tauri/src/models/connectivity.rs` 新增 ConnectivityReport / SourceReadiness / ReadinessStatus struct（30min，[C-domain-models §3.3]）
  - 类型: Rust struct + `#[derive(Serialize, Deserialize)]`
  - 字段: `checked_at: String` + `sources: BTreeMap<String, SourceReadiness>`
  - 方法: `validate()` 校验 10 source 完整 + ready_ms/error 必填
  - 验收: `cargo check` 通过；JSON 序列化字段名与 spec §5.1 一致

- [ ] **1.2** T1.2: 后端 `src-tauri/src/services/source_health.rs` 新建 10 source readiness 检测逻辑（1h，[C-validation-rules §2.1 R1]）
  - 函数: `pub async fn readiness_report(state: &AppState) -> BTreeMap<String, SourceReadiness>`
  - 逻辑: 遍历 10 service init 状态（`service_registry.readiness()`）→ 构造 SourceReadiness
  - 错误处理: 任一 service 未就绪 → 标记 unhealthy（不阻塞响应）
  - 验收: 单元测试 `test_readiness_report_handles_10_sources` + `test_readiness_report_handles_partial_failure`

- [ ] **1.3** T1.3: 后端 `src-tauri/src/api/diagnostic.rs` 新增 `connectivity()` handler（1h，[C-api-contracts §2.1]）
  - 实现: `pub async fn connectivity(State(state): State<AppState>) -> Result<Json<ConnectivityReport>, AppError>`
  - 步骤: (a) 调 `readiness_report()`; (b) 包装 ConnectivityReport（checked_at = Utc::now().to_rfc3339()）; (c) 返回 200 + JSON
  - 验收: `cargo test connectivity_test` 通过；JSON shape 与 spec §5.1 字面一致

- [ ] **1.4** T1.4: 后端 `src-tauri/src/api/mod.rs` 注册新路由（15min）
  - 改动: `api::diagnostic::build_routes()` 中追加 `.route("/api/diagnostics/connectivity", get(connectivity))`
  - 验收: `cargo run` 启动后 `curl http://localhost:1430/api/diagnostics/connectivity` 返回 200

- [ ] **1.5** T1.5: 🔴RED: connectivity_test.rs 严格断言实施（1h，[C-contract-tests/rust-integration/connectivity_test.rs]）
  - 文件: `src-tauri/tests/connectivity_test.rs`（修改）
  - 严格断言:
    - `test_connectivity_happy_path` → 必为 200 + 10 source 完整 + checked_at ISO 8601
    - `test_connectivity_healthy_has_ready_ms` → ready_ms 必填且 ≥ 0
    - `test_connectivity_unhealthy_has_error` → error 必填且 ≤ 200 字符
    - `test_connectivity_response_time_under_200ms` → measure response time
  - 伪代码:
    ```rust
    #[tokio::test]
    async fn test_connectivity_happy_path() {
        let app = test_app().await;
        let response = app.oneshot(
            Request::builder()
                .uri("/api/diagnostics/connectivity")
                .body(Body::empty()).unwrap()
        ).await.unwrap();
        assert_eq!(response.status(), StatusCode::OK);
        let body = body_to_json(response.into_body()).await;
        assert!(body["checked_at"].is_string());
        assert!(body["sources"].is_object());
        for source in ALL_SOURCES {
            assert!(body["sources"][source].is_object());
            let status = body["sources"][source]["status"].as_str().unwrap();
            assert!(status == "healthy" || status == "unhealthy");
        }
    }
    ```
  - 验收: `cargo test connectivity_test` 4 个测试全过

---

## §2 18-diagnostic 路径改名（M1-M2, 关联 D5）

> 涉及契约: [api-contracts.md §2.2-2.5 + §3.1 M1](./contracts/api-contracts.md)
> 涉及原型: 零（纯后端路由迁移）
> 风险: R8（破坏性迁移影响未消费方）| R9（15 contract 回流）| R10（1 release 后忘记删除）

- [ ] **2.1** T2.1: 后端 `src-tauri/src/api/diagnostic.rs` 4 路由改名为复数 + 旧路径 301 重定向（1h，[C-api-contracts §3.1 M1]）
  - 改动 1: `new_routes` Router 注册 4 个新路径（带 s）
  - 改动 2: `legacy_redirects` Router 注册 3 个旧路径（issues/issues/{id}/export）+ `Redirect::permanent()`
  - 改动 3: 路由参数透传：`/api/diagnostic/issues/{id}` 用 `Path<String>` 接管
  - 验收: `grep -r "/api/diagnostic/" src-tauri/src/api/diagnostic.rs` → 全部 301 重定向代码 + 文档注释同步

- [ ] **2.2** T2.2: 后端 `src-tauri/tests/diagnostic_api_contract_test.rs` 18 个路径断言更新（30min，[C-api-contracts §3.3 M3]）
  - 改动: 18 个 contract test URL 字符串 `/api/diagnostic/*` → `/api/diagnostics/*`
  - 验收: `cargo test diagnostic_api_contract_test` 18 个测试全过

- [ ] **2.3** T2.3: 前端 `src/shared/api-client.ts` 新增 `diagnosticsApi`（复数）+ 旧调用迁移（1h，[C-api-contracts §3.2 M2]）
  - 新增: `diagnosticsApi` 对象含 5 方法（getConnectivity / listIssues / clearResolvedIssues / deleteOneIssue / exportBundle）
  - 验收 1: `grep -r "fetch.*'/api/diagnostic[^s]'" src/` 零命中
  - 验收 2: `pnpm vitest run api-client.test.ts` 单测通过

- [ ] **2.4** T2.4: 🔴RED: legacy_compat test 验证旧路径 301 重定向（30min，[C-contract-tests/rust-integration/connectivity_test.rs R1-R3]）
  - 文件: `src-tauri/tests/connectivity_test.rs`（修改 R1-R3 严格断言）
  - 严格断言:
    - `test_legacy_path_issues_301_redirect` → 必为 301 + Location: `/api/diagnostics/issues`
    - `test_legacy_path_issues_id_301_with_path_param` → 必为 301 + Location 含原 id
    - `test_legacy_path_export_301_redirect` → 必为 301 + Location: `/api/diagnostics/export`
  - 伪代码:
    ```rust
    #[tokio::test]
    async fn test_legacy_path_issues_301_redirect() {
        let app = test_app().await;
        let response = app.oneshot(
            Request::builder()
                .uri("/api/diagnostic/issues")
                .body(Body::empty()).unwrap()
        ).await.unwrap();
        assert_eq!(response.status(), StatusCode::MOVED_PERMANENTLY);
        assert_eq!(
            response.headers().get("Location").unwrap(),
            "/api/diagnostics/issues"
        );
    }
    ```
  - 验收: `cargo test connectivity_test` 7 个测试全过

---

## §3 useSourceHealth hook（M3, 关联 D2/D6/D8）

> 涉及契约: [domain-models.md §1.3](./contracts/domain-models.md) + [events.md §1.1-1.3](./contracts/events.md) + [validation-rules.md §2.2 R2 + §2.4 R4 + §2.5 R5 + §2.6 R6](./contracts/validation-rules.md)
> 涉及原型: [prototypes/02-interactions.md](./prototypes/02-interactions.md)（沉寂检测交互）
> 状态机: [domain-models.md §1.2](./contracts/domain-models.md) 三态转换图

- [ ] **3.1** T3.1: 新建 `src/hooks/useSourceHealth.ts` 维护 lastSeenBySource Map + 联通整合 + 5s timer（1.5h，[C-domain-models §1.3 + C-events §1.1-1.3]）
  - 状态: `lastSeenBySource: Map<LogSource, number>` + `healthMap: SourceHealthMap` + `sseConnected: boolean`
  - 副作用 1: 监听 `logs:log` CustomEvent → 更新 lastSeenBySource
  - 副作用 2: 监听 `sse:status` CustomEvent → 暂停/恢复 timer（R5 缓解）
  - 副作用 3: 启动 1s 后调用 `diagnosticsApi.getConnectivity()` → 初始化 healthMap（D1 + D6 实施）
  - 副作用 4: 5s setInterval 周期扫描（D2 实施）→ 对比 now - lastSeenMs vs thresholdMs
  - 副作用 5: healthy → idle 转换时调用 `emitDiagnosticIssue()`（D8 + R4 + R6 实施）
  - 关键实现片段:
    ```typescript
    // 状态机核心
    useEffect(() => {
      const handler = (e: Event) => {
        const entry = (e as CustomEvent<LogEntry>).detail;
        if (!entry?.source || !ALL_SOURCES.includes(entry.source)) return;
        setLastSeenBySource(prev => {
          const next = new Map(prev);
          next.set(entry.source, Date.now());
          return next;
        });
      };
      window.addEventListener('logs:log', handler);
      return () => window.removeEventListener('logs:log', handler);
    }, []);

    // 5s 周期扫描
    useEffect(() => {
      if (!sseConnected) return;
      const id = setInterval(() => {
        scanHealthMap(lastSeenBySource, thresholdMs, cooldownMs, emitFn);
      }, checkIntervalMs);
      return () => clearInterval(id);
    }, [sseConnected, checkIntervalMs, thresholdMs, cooldownMs]);

    // 启动联通
    useEffect(() => {
      const id = setTimeout(async () => {
        try {
          const res = await diagnosticsApi.getConnectivity();
          initializeHealthMap(res);
        } catch (err) {
          // SH-CONNECTIVITY-001/002/003/004 统一降级：圆点全灰 + banner
          console.error('[useSourceHealth] connectivity failed:', err);
          // 1 次自动重试 (D6)
          setTimeout(retryConnectivity, 5000);
        }
      }, 1000);
      return () => clearTimeout(id);
    }, []);
    ```
  - 验收: `pnpm vitest run useSourceHealth.test.ts` 5 个测试通过

- [ ] **3.2** T3.2: 🔴RED: useSourceHealth 单元测试（healthy/idle/unhealthy 三态 + 阈值边界 + 配置变更 + emit 幂等 + SSE 竞态）（1h，[C-validation-rules §2.2-2.6 R2-R6]）
  - 文件: `src/hooks/__tests__/useSourceHealth.test.ts`（新增）
  - 5 个测试场景:
    - `test_logs_log_event_updates_last_seen` (INV-EV-01)
    - `test_invalid_log_source_ignored` (INV-EV-02)
    - `test_timer_pauses_on_sse_disconnect` (R5)
    - `test_emit_idempotent_within_cooldown` (R4)
    - `test_emit_after_recovery_repeats` (R4 恢复后)
  - 关键测试片段:
    ```typescript
    it('test_emit_idempotent_within_cooldown', async () => {
      // mock emit 计数
      const emitSpy = vi.spyOn(api, 'emitDiagnosticIssue');
      
      // 模拟 AXUM 沉寂 35s (超 30s 阈值)
      act(() => { vi.advanceTimersByTime(35000); });
      
      // 首次进入 idle → emit 1 次
      expect(emitSpy).toHaveBeenCalledTimes(1);
      
      // 持续 idle 60s 内 (cooldown 窗口) → 不再 emit
      act(() => { vi.advanceTimersByTime(60000); });
      expect(emitSpy).toHaveBeenCalledTimes(1);
    });
    ```
  - 验收: `pnpm vitest run useSourceHealth.test.ts` 5 个测试通过

---

## §4 UI 圆点 + Banner（M4, 关联 D3/D4）

> 涉及契约: [domain-models.md §1.3](./contracts/domain-models.md) + [spec §6.1 + §6.3](./spec.md)
> 涉及原型: [prototypes/01-wireframes.md](./prototypes/01-wireframes.md) + [02-interactions.md](./prototypes/02-interactions.md) + [03-styles.md](./prototypes/03-styles.md) + [04-states.md](./prototypes/04-states.md)

- [ ] **4.1** T4.1: 新建 `src/components/shared/SourceHealthDot.tsx` 2×2 圆点组件 + tooltip（1h，[C-spec §6.1]）
  - Props: `source: LogSource` + `status: SourceHealthStatus` + `lastSeenMs?: number` + `error?: string`
  - 渲染: 2×2 div + absolute top-0 right-0 + Tailwind className（healthy/idle/unhealthy）
  - 颜色: #2ecc71 (绿) / #95a5a6 (灰) / #e74c3c (红) — 暗色背景下对比度 ≥ 3:1
  - Tooltip: hover 显示「AXUM 最后消息: 12秒前 / 沉寂 35s / 启动失败: connection refused」
  - 验收: `pnpm vitest run SourceHealthDot.test.tsx` 3 个测试（className 切换 + 颜色 + tooltip）通过

- [ ] **4.2** T4.2: 改 `src/components/bottom-panel/logs/LogFilterBar.tsx` 集成 SourceHealthDot（10 source × 圆点）（1h，[C-spec §6.1]）
  - 改动: 每个 source 按钮右上角叠加 `<SourceHealthDot source={source} status={...} />`
  - Props: 新增 `sourceHealth?: SourceHealthMap`（可选，向后兼容 — 不传时无圆点）
  - 数据源: `const { healthMap } = useSourceHealth()` + 顶层调用 hook
  - 验收: 启动应用 → LogFilterBar 显示 10 source × 圆点（绿/红/灰）→ hover 显示 tooltip

- [ ] **4.3** T4.3: 新建 `src/components/bottom-panel/logs/SourceHealthBanner.tsx` 异常提示条（折叠/展开）（1.5h，[C-spec §6.3]）
  - 数据源: `useSourceHealth().detailedHealth`
  - 行为: 过滤 idle/unhealthy source → 显示 banner
  - 文案: idle =「AXUM 已沉寂 35s」/ unhealthy =「SCANNER 启动失败: connection refused」
  - 折叠: 超过 3 个 source 异常 → 显示「N 个 source 异常」+ 展开按钮
  - 动画: 状态变化时 200ms 淡入淡出
  - 位置: SseReconnectBanner 下方（同级别 banner）
  - 验收: `pnpm vitest run SourceHealthBanner.test.tsx` 1 个测试（折叠行为）通过

- [ ] **4.4** T4.4: 改 `src/components/bottom-panel/logs/LogsView.tsx` 集成 SourceHealthBanner（30min）
  - 改动: 顶层调用 `useSourceHealth()` + 在 SseReconnectBanner 下方插入 `<SourceHealthBanner />`
  - 验收: 启动应用 → LogsView 显示 banner（启动成功时无 banner；启动失败时显示红字「SCANNER 启动失败」）

---

## §5 SettingsPage 集成（M5, 关联 D7）

> 涉及契约: [domain-models.md §2.5](./contracts/domain-models.md) + [validation-rules.md §1 + §2.3 R3](./contracts/validation-rules.md)
> 涉及原型: [prototypes/05-handoff.md](./prototypes/05-handoff.md)（配置项交付）

- [ ] **5.1** T5.1: 改 `src/shared/stores/settingsStore.ts` 新增 3 字段（thresholdMs / checkIntervalMs / diagCooldownMs）（30min，[C-domain-models §2.3]）
  - 改动: extend 而非覆盖，新增 3 字段 + DEFAULT_SOURCE_HEALTH_CONFIG 默认值
  - 持久化: Zustand persist 自动序列化到 `aigc-app-config-v1`
  - 验收: `pnpm vitest run settingsStore.test.ts` 2 个测试（初始化 + 持久化）通过

- [ ] **5.2** T5.2: 改 `src/shared/module-registry.tsx` 末尾追加 `DIAGNOSTIC_HEALTH_CONTRIBUTION`（1h，[C-domain-models §2.5]）
  - 改动: 末尾追加 1 个 `ModuleConfigContribution`，含 3 个 slider fields
  - field 1: `sourceHealthThresholdMs` (min=5000, max=300000, step=5000, default=30000)
  - field 2: `sourceHealthCheckIntervalMs` (min=1000, max=30000, step=1000, default=5000)
  - field 3: `sourceHealthDiagCooldownMs` (min=10000, max=600000, step=10000, default=60000)
  - 验收: 启动应用 → 打开 SettingsPage → 找到「扩展 → 诊断 → 源健康度」分类 → 看到 3 个滑块

- [ ] **5.3** T5.3: 🔴RED: settings store 边界值校验测试（30min，[C-validation-rules §2.3 R3]）
  - 文件: `src/shared/stores/__tests__/settingsStore.test.ts`（修改）
  - 3 个测试场景:
    - `test_config_migrate_invalid_to_default` (SH-CONFIG-001/002, INV-SHC-04)
    - `test_config_clamp_to_bounds` (R3 边界，< min 截断为 min, > max 截断为 max)
    - `test_config_persists_across_reload` (INV-SHC-03)
  - 验收: `pnpm vitest run settingsStore.test.ts` 3 个测试通过

---

## §6 文档同步（M5, 关联 D5 + R9）

> 涉及契约: [api-contracts.md §3.5 M5](./contracts/api-contracts.md)
> 涉及: 18 + 15 + ARCHITECTURE + adr + modules/05 + README + .docmap

- [ ] **6.1** T6.1: 改 `docs/ARCHITECTURE.md` §API 列表 + 18-diagnostic 改名说明（1h，[C-doc-impact §2.1]）
  - 改动 1: §API 列表新增 `GET /api/diagnostics/connectivity`
  - 改动 2: §API 列表将 4 个 `/api/diagnostic/*` 改为 `/api/diagnostics/*`（带 s）
  - 验收: `grep -r '/api/diagnostic[^s]' docs/ARCHITECTURE.md` 零命中（排除注释/归档）

- [ ] **6.2** T6.2: 改 `docs/specs/changes/18-diagnostic-issues-api/{proposal,design,tasks,contracts/api-contracts}.md` URL 同步（30min）
  - 改动: 4 文件 URL 字符串 `/api/diagnostic/*` → `/api/diagnostics/*`（共 ~19 处）
  - 验收: `grep -r '/api/diagnostic[^s]' docs/specs/changes/18-diagnostic-issues-api/` 零命中

- [ ] **6.3** T6.3: 改 `docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md` §1.1.1/1.2.1/1.3.1/1.4.1 共 4 处 URL 同步（15min）
  - ⚠️ **责任方：15 contract-writer（24h SLA，proposal §0 校准触发 #1）** — 19 委派 **doc-updater** 通知 + 跟踪
  - 改动: 4 处 URL `/api/diagnostic/*` → `/api/diagnostics/*`
  - 验收: `grep -r '/api/diagnostic[^s]' docs/specs/changes/15-bottom-panel-problems/` 零命中

- [ ] **6.4** T6.4: 新增 `docs/adr.md` ADR-27 源健康度监控设计（30min）
  - 内容: 决策背景（被动轮询 vs 主动推送）+ 决策（5s 周期 timer + 1 次性 GET）+ 量化分析（5s 粒度足够 + 零后端改动 + 0.5ms CPU）
  - 验收: `docs/adr.md` 末尾追加 ADR-27 章节

- [ ] **6.5** T6.5: 改 `docs/README.md` 19-source-health-monitor 索引 + `docs/.docmap/docmap.db` rebuild（30min）
  - 改动 1: `docs/README.md` 索引添加 19 条目
  - 改动 2: `python docs/.docmap/build.py` 重建 SQLite 索引
  - 验收: `docs/.docmap/docmap.db` mtime 更新

---

## §7 E2E + 集成测试（关联 D8）

> 工具: Playwright + 视觉回归 + dev 服务
> 协议: [spec §4 E2E 1-4](./spec.md) + [validation-rules §7 contract test 校验矩阵](./contracts/validation-rules.md)

- [ ] **7.1** T7.1: Playwright E2E 1: 启动期健康度全链路（1h，[C-spec §4 E2E 1]）
  - 步骤: (1) 启动应用 (`pnpm tauri dev`); (2) 等待 2s; (3) 截图 LogFilterBar; (4) 断言 10 source 全部有圆点
  - 断言: 红点数量 ≤ 启动失败 source 数（mock 后端返回 1 unhealthy）; SourceHealthBanner 不显示; 联通 API 响应 < 200ms
  - 验收: `pnpm playwright test e2e-1-connectivity` 通过

- [ ] **7.2** T7.2: Playwright E2E 2: 沉寂检测 + 反馈（1h，[C-spec §4 E2E 2]）
  - 步骤: (1) 启动应用; (2) mock SCANNER 停止输出; (3) 等待 35s; (4) 截图 LogFilterBar + SourceHealthBanner
  - 断言: SCANNER 圆点为灰; Banner 显示「SCANNER 已沉寂 35s」; curl `/api/diagnostics/issues` 有 warn 条目; cooldown 60s 内仅 1 次; mock 恢复 → 圆点变绿
  - 验收: `pnpm playwright test e2e-2-idle-detection` 通过

- [ ] **7.3** T7.3: Playwright E2E 3: 阈值实时生效（1h，[C-spec §4 E2E 3]）
  - 步骤: (1) 启动应用; (2) 进入 SystemSettingsPage; (3) 拖动「源活跃度阈值」滑块到 5000ms; (4) 等待 7s; (5) 截图
  - 断言: 之前活跃但 7s 无新消息的 source 全部变灰; F5 刷新后阈值仍为 5000ms（持久化生效）
  - 验收: `pnpm playwright test e2e-3-threshold` 通过

---

## §8 Review + Commit（关联 D8）

> 协议: fullstack4TraeV7 V7 + reviewer 7 维度评审
> 工具: detect_changes + cargo test + pnpm vitest + pnpm tsc + pnpm playwright

- [ ] **8.1** T8.1: 跑全栈测试套件（30min）
  - 命令: `pnpm tsc --noEmit` (0 errors) + `cargo test` (22 contract test + 单元测试) + `pnpm vitest run` (16 单元 + 6 contract 骨架) + `pnpm playwright test` (3 E2E)
  - 验收: 0 fail；覆盖率 ≥ 80%

- [ ] **8.2** T8.2: 委派 reviewer 7 维度评审（30min）
  - 维度: 正确性 / 一致性 / 性能 / 安全 / 可维护性 / 可观察性 / 文档
  - 工具: `TRAE-code-review` skill
  - 产出: `acceptance-scorecard-2026-07-11.md`（7 维度评分 ≥ 4.0 + 单维度 ≥ 3.0 + 安全 ≥ 4.0）
  - 验收: 总分 ≥ 4.0 + 单维度 ≥ 3.0 + 安全 ≥ 4.0

- [ ] **8.3** T8.3: 单 PR commit + 归档（**用户自行 commit**）
  - 命令: `git add .` + `git commit -m "feat(19): 10 source health monitor + 18-diagnostic path pluralization"`
  - 归档: `git log --oneline | head -8` 验证 8 个 commit（spec §11 实施拆分）
  - commit 列表:
    1. `feat(19-backend): connectivity API + 18-diagnostic path migration (M1)`
    2. `test(19): 22 contract tests (18 改 + 4 旧兼容)`
    3. `feat(19-frontend): diagnosticsApi client + api-client 集中化`
    4. `feat(19-frontend): useSourceHealth hook + useLogStream integration`
    5. `feat(19-frontend): LogFilterBar 圆点 + SourceHealthBanner`
    6. `feat(19-frontend): ModuleConfigContribution for source health settings`
    7. `test(19-e2e): visual regression + Playwright E2E`
    8. `docs(19): ARCHITECTURE + 18/15 docs sync (M5)`
  - 验收: `git status` 干净 + `detect_changes()` 影响面 < 15 文件

---

## 📊 任务汇总

| 任务组 | 任务数 | 总时间 | 状态 |
|-------|------:|------:|:---:|
| §1 后端联通检测 | 5 | 4-6h | ⏳ |
| §2 18-diagnostic 路径改名 | 4 | 2-3h | ⏳ |
| §3 useSourceHealth hook | 2 | 2-3h | ⏳ |
| §4 UI 圆点 + Banner | 4 | 3-4h | ⏳ |
| §5 SettingsPage 集成 | 3 | 1-2h | ⏳ |
| §6 文档同步 | 5 | 2-3h | ⏳ |
| §7 E2E + 集成测试 | 3 | 2-3h | ⏳ |
| §8 Review + Commit | 3 | 1h | ⏳ |
| **总计** | **29** | **~18-25h (2-3 天)** | — |

---

## 🔴 TDD 红绿循环追踪

> 严格模式 V7 要求 TDD 🔴RED → 🟢GREEN。每个关键功能必须先写失败测试。

| 任务 | 🔴RED 起点 | 🟢GREEN 终点 | 关联契约 |
|------|---------|-----------|---------|
| T1.5 | connectivity_test.rs 4 个严格断言 | 4 个测试通过 | [C-contract-tests/rust-integration/connectivity_test.rs] |
| T2.4 | legacy_compat R1-R3 严格断言 | 3 个测试通过 | [C-api-contracts §3.3 M3] |
| T3.2 | useSourceHealth 5 个单元测试 | 5 个测试通过 | [C-validation-rules §2.2-2.6 R2-R6] |
| T4.1 | SourceHealthDot 3 个测试 | 3 个测试通过 | [C-spec §6.1] |
| T4.3 | SourceHealthBanner 1 个测试 | 1 个测试通过 | [C-spec §6.3] |
| T5.3 | settingsStore 3 个测试 | 3 个测试通过 | [C-validation-rules §2.3 R3] |
| **总计** | — | **19 场景** | — |

---

## ⚠️ 外部依赖（用户/后端/15 contract-writer 驱动）

> 部分任务必须等用户或后端就绪才能继续，**不能并行**。

| 任务 | 阻塞依赖 | 解阻动作 |
|------|---------|---------|
| T1.1-T1.5 | 无 | 可立即开始 |
| T2.1 | 18-diagnostic 既有代码已落地 | 已确认 18 已合并 ✅ |
| T3.1-T3.2 | §1 后端联通 API 实施完成 | T1.5 通过 |
| T4.1-T4.4 | §3 hook 实施完成 | T3.2 通过 |
| T5.1-T5.3 | 无（独立于 §1-§4）| 可与 §3-§4 并行 |
| T6.3 | **15 contract-writer 24h SLA** | 委派 doc-updater 通知 + 跟踪 |
| T7.1-T7.3 | **dev 服务启动** + T1.1-T6.5 全部完成 | `bash ./scripts/dev-service.sh start` |
| T8.3 | **用户显式 commit 指令** | 主上下文询问用户 |

---

## 🎯 验收门禁（机械判定）

```
[ ] TSC 0 errors（pnpm tsc --noEmit）
[ ] cargo test 全部通过 — 22 个 contract test + 单元测试
[ ] vitest 全部通过 — 16 个单元 + 6 个 contract 骨架补全
[ ] Playwright 视觉验证 3 个 P0 E2E（见 closure-checklist.md）
[ ] 启动期 1.5s 内显示红/绿点
[ ] 沉寂检测准确（mock 35s 前 lastSeen → 灰点）
[ ] 配置阈值实时生效（设置页修改 → UI 立即变化）
[ ] 双重反馈（diagnostic 日志 + UI banner）正常
[ ] 联通 API 响应 < 200ms；timer 扫描 < 5ms
[ ] 18-diagnostic 旧路径 301 + Location 头正确
[ ] 22 个 contract test 全过（18 改 + 4 旧兼容）
[ ] docs/ 文档全量同步（18 4 文件 + 15 1 文件 + ARCHITECTURE + adr + modules + README）
[ ] 单元测试覆盖率 ≥ 80%
[ ] 29 个任务全部 ✅
```

---

## 📋 任务依赖图

```
§1 后端联通 (T1.1-T1.5) ─┐
                         ├─→ §3 useSourceHealth (T3.1-T3.2) ─→ §4 UI 圆点+Banner (T4.1-T4.4) ─→ §7 E2E (T7.1-T7.3) ─→ §8 Review (T8.1-T8.3)
§2 18 路径改名 (T2.1-T2.4) ┘                                    ↑
                         ↑                                       │
§5 SettingsPage (T5.1-T5.3) ─────────────────────────────────────┘
                         ↑
§6 文档同步 (T6.1-T6.5) ─────────────────────────────────────────┘
```

---

## 变更记录

| 日期 | 变更 | 作者 |
|------|------|------|
| 2026-07-11 | 初始 v1 — Phase 5 Plan 任务清单（29 任务 + 6 🔴RED 测试）| planner |

---

## 📎 附录 A: 关键文件路径速查

### A.1 新增文件（8 个）

| 路径 | 用途 | 关联任务 |
|------|------|---------|
| `src/hooks/useSourceHealth.ts` | 活跃度 + 联通整合 hook | T3.1 |
| `src/hooks/__tests__/useSourceHealth.test.ts` | hook 单元测试 | T3.2 |
| `src/components/shared/SourceHealthDot.tsx` | 2×2 圆点组件 | T4.1 |
| `src/components/shared/SourceHealthTooltip.tsx` | hover tooltip 组件 | T4.1 |
| `src/components/bottom-panel/logs/SourceHealthBanner.tsx` | 异常提示条 | T4.3 |
| `src/shared/types/sourceHealth.ts` | SourceHealth 类型定义 | T3.1 |
| `src/shared/types/sourceHealthConfig.ts` | 3 配置字段类型 | T5.1 |
| `src/shared/types/connectivity.ts` | ConnectivityResponse 类型 | T3.1 |
| `src-tauri/src/services/source_health.rs` | 10 source readiness 检测 | T1.2 |
| `src-tauri/src/models/connectivity.rs` | ConnectivityReport Rust struct | T1.1 |

### A.2 修改文件（11 个）

| 路径 | 改动类型 | 关联任务 |
|------|---------|---------|
| `src/components/bottom-panel/logs/LogFilterBar.tsx` | 加圆点 | T4.2 |
| `src/components/bottom-panel/logs/LogsView.tsx` | 加 banner | T4.4 |
| `src/components/bottom-panel/logs/useLogStream.ts` | 暴露 entries.sources | T3.1 |
| `src/shared/api-client.ts` | 新增 diagnosticsApi | T2.3 |
| `src/shared/module-registry.tsx` | 追加 DIAGNOSTIC_HEALTH_CONTRIBUTION | T5.2 |
| `src/shared/stores/settingsStore.ts` | 新增 3 字段 | T5.1 |
| `src-tauri/src/api/diagnostic.rs` | 4 路由改复数 + 旧路径 301 + connectivity handler | T1.3, T2.1 |
| `src-tauri/src/api/mod.rs` | 注册新路由 | T1.4 |
| `src-tauri/src/services/diagnostic.rs` | 导出 connectivity | T1.2 |
| `src-tauri/src/models/diagnostic.rs` | 文档注释同步 | T2.1 |
| `src-tauri/tests/connectivity_test.rs` | 严格断言 | T1.5, T2.4 |
| `src-tauri/tests/diagnostic_api_contract_test.rs` | 18 个 URL 改新路径 | T2.2 |

### A.3 文档修改（7 个）

| 路径 | 关联任务 |
|------|---------|
| `docs/ARCHITECTURE.md` | T6.1 |
| `docs/adr.md` | T6.4 |
| `docs/modules/05-shared-module.md` | T6.5 |
| `docs/README.md` | T6.5 |
| `docs/contracts/api-contracts.md` | T6.1 |
| `docs/specs/changes/18-diagnostic-issues-api/{proposal,design,tasks,contracts/api-contracts}.md` | T6.2 |
| `docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md` | T6.3 |

---

## 📎 附录 B: Contract Test 覆盖矩阵

| Contract 文件 | 测试数 | 实施任务 |
|--------------|:----:|---------|
| `connectivity_test.rs::C1~C3`（联通主路径）| 3 | T1.5 |
| `connectivity_test.rs::R1~R4`（旧路径 301）| 4 | T2.4 |
| `diagnostic_api_contract_test.rs`（18 改路径）| 18 | T2.2 |
| `SourceHealth.contract.test.tsx`（圆点组件）| 5 | T4.1 |
| `useSourceHealth.test.ts`（hook 单元测试）| 5 | T3.2 |
| `SourceHealthBanner.test.tsx`（banner 折叠）| 1 | T4.3 |
| `settingsStore.test.ts`（配置持久化）| 3 | T5.3 |
| **合计** | **39** | — |

---

## 📎 附录 C: 性能基准（spec §7.1 性能指标）

| 指标 | 目标 | 测量方式 | 验收任务 |
|------|------|---------|---------|
| 联通 API 响应时间 | < 200ms | `curl -w "%{time_total}"` | T1.5 / T7.1 |
| timer 扫描耗时 | < 5ms | performance API（10 source × 简单比较）| T3.1 |
| 圆点状态切换渲染 | < 16ms（60 FPS）| React DevTools Profiler | T4.1 / T7.1 |
| 沉寂日志 emit 防抖 | 60s 窗口内仅 1 次 | 单元测试 mock 调用次数 | T3.2 |
| hover tooltip 渲染 | < 50ms | Lighthouse / DevTools | T4.1 / T7.1 |
| 配置阈值传播 | < 100ms | Zustand 订阅计时 | T5.1 / T7.3 |
| 旧路径 301 重定向 | < 10ms | `curl -w "%{time_redirect}"` | T2.4 / T7.1 |

---

## 📎 附录 D: 错误码速查（[validation-rules.md §3.2](./contracts/validation-rules.md)）

| 错误码 | 数值 | 触发 | 客户端降级 |
|--------|:----:|------|-----------|
| `SH-CONNECTIVITY-001` | 130001 | 联通 API 5xx | 圆点全灰 + banner + 1 次重试 |
| `SH-CONNECTIVITY-002` | 130002 | 联通 API 超时 (>2s) | 圆点全灰 + 10s 后重试 |
| `SH-CONNECTIVITY-003` | 130003 | 联通 API 4xx | 圆点全灰 + console.error |
| `SH-CONNECTIVITY-004` | 130004 | 联通响应 JSON 解析失败 | 圆点全灰 + console.error |
| `SH-LEGACY-301` | 130100 | 旧路径 301 重定向 | 自动跟随 redirect |
| `SH-LEGACY-410` | 130110 | 旧路径已删除（M4 后）| 强制刷新 + 提示 |
| `SH-CONFIG-001` | 130201 | 阈值字段越界 | migrate 降级为 DEFAULT + toast |
| `SH-CONFIG-002` | 130202 | 阈值字段 NaN / 负数 | migrate 降级为 DEFAULT |
| `SH-EMIT-001` | 130301 | emit_diagnostic_issue 失败 | console.warn + 静默吞掉 |

---

## 📎 附录 E: 引用源（contracts/）

| 契约文件 | 章节引用 |
|---------|---------|
| [api-contracts.md](./contracts/api-contracts.md) | §2.1 (connectivity 新增) · §2.2-2.5 (4 改名) · §3.1-3.5 (M1-M5) · §4 (事件) · §5 (错误码) |
| [domain-models.md](./contracts/domain-models.md) | §1 (SourceHealth) · §2 (SourceHealthConfig) · §3 (ConnectivityReport) · §4 (schema 关系) |
| [events.md](./contracts/events.md) | §1.1 (logs:log) · §1.2 (sse:status) · §1.3 (emit_diagnostic_issue) · §5 (时序图) |
| [validation-rules.md](./contracts/validation-rules.md) | §1.2 (字段边界) · §2.1-2.6 (R1-R6) · §3.2 (错误码表) · §7 (contract test 矩阵) |
| [contract-tests/rust-integration/connectivity_test.rs](./contracts/contract-tests/rust-integration/connectivity_test.rs) | C1~C3 (联通) · R1~R4 (旧路径 301) |
| [contract-tests/react-component/SourceHealth.contract.test.tsx](./contracts/contract-tests/react-component/SourceHealth.contract.test.tsx) | 5 个圆点测试 + 16 个 TODO 补全 |
