---
report_id: doc-sync-1-19-source-health-monitor-2026-07-11
generated_at: 2026-07-11T20:30:00+08:00
agent: doc-updater
stage: 5.5 (DOC SYNC #1)
scope: 19-source-health-monitor Plan Approved 后的文档回流（URL 复数化迁移 + ADR-027 + README 索引）
scenario: V7 DOC SYNC #1 阶段（Plan Approved 后首次文档同步 + URL 命名空间变更 + ADR 决策落地 + 索引条目）
status: COMPLETE
---

# V9 Completion Report — DOC SYNC #1（19-source-health-monitor）

> **范围**: Phase 5.5 DOC SYNC #1 — 19-source-health-monitor Plan Approved（design.md 621 + tasks.md 459 + closure-checklist.md 135）后的首次文档回流
> **核心变更**: 18-diagnostic-issues-api 4 端点 URL 从单数 `/api/diagnostic/*` 改为复数 `/api/diagnostics/*`（M1 迁移，旧路径 301 重定向兼容 1 release）；15-bottom-panel-problems 消费方契约同步校准；ARCHITECTURE.md 新增 19 模块行 + 源健康度监控子节；adr.md 新增 ADR-027（被动轮询决策）；README.md 索引新增 + 状态线更新
> **不改**: 19-source-health-monitor 内部文件、schema.sql、命名空间标识符（`api/diagnostic.rs` / `services::diagnostic` / `DiagnosticApi` 保持单数）

## completion

```yaml
status: COMPLETE
agent: doc-updater
task: "执行 Phase 5.5 DOC SYNC #1 — 19-source-health-monitor 知识回流（4 端点 URL 复数化 + ADR-027 + README 索引 + ARCHITECTURE 模块行）"
timestamp: 2026-07-11T20:30:00+08:00

required_artifacts:
  - path: docs/ARCHITECTURE.md
    requirement: "§1.1 19-source-health-monitor 模块行（Plan Approved 状态）+ 5 端点 URL 复数化（连通+4 改名）+ §3.0d 源健康度监控子节 + 18-diagnostic 4 端点 URL 同步更新"
    updated: true
  - path: docs/adr.md
    requirement: "新增 ADR-027（源健康度监控设计：被动轮询 vs 主动推送决策，替代方案 A/B/C，决策理由，配置化阈值走 ModuleConfigContribution 协议）+ 变更记录"
    updated: true
  - path: docs/specs/changes/18-diagnostic-issues-api/proposal.md
    requirement: "Why/What/Capabilities/API Contracts 4 处 URL 字符串单数→复数（`/api/diagnostic/*` → `/api/diagnostics/*`）+ 19 DOC SYNC #1 备注 + `api/diagnostic.rs` 命名空间保持单数"
    updated: true
  - path: docs/specs/changes/18-diagnostic-issues-api/design.md
    requirement: "§2.1 §4.1 §4.3 §6 D1 §10 数据流时序图 6 处 URL 字符串单数→复数（`/api/diagnostic/*` → `/api/diagnostics/*`），scheme A/B 标题保持单数（设计历史上下文），`api/diagnostic.rs` 命名空间保持单数"
    updated: true
  - path: docs/specs/changes/18-diagnostic-issues-api/tasks.md
    requirement: "阶段 3 / 5 / 6 / 8 章节标题 + 8.1.3~8.1.7 curl 验证步骤 + 6.1.5 启动验证 7 处 URL 字符串单数→复数（`/api/diagnostic/*` → `/api/diagnostics/*`）"
    updated: true
  - path: docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md
    requirement: "§0 关键声明 + §1.1.1/§1.2.1/§1.3.1/§1.4.1 端点签名 Path 字段 + §1.1.4/§1.2.3/§1.3.3/§1.4.3 客户端调用 TS 代码 + §2 端点×组件×BDD 矩阵 + §4 contract test 清单 + §5 MSW handler + §7 去重声明共 30+ 处 URL 字符串单数→复数"
    updated: true
  - path: docs/README.md
    requirement: "施工层新增 19-source-health-monitor 行（Plan 完成 + ADR-027 决策 + M1/M2 增量批次）+ 18-diagnostic-issues-api 行更新（M1 迁移备注 + 301 重定向）+ 状态线 alpha.24 + 已完成 7→8 + Plan 完成 1→2 + 最近变更记录"
    updated: true
  - path: docs/reports/20260711-001-19-source-health-monitor-doc-sync-1-completion-report.md
    requirement: "本 V9 Completion Report（V9 YAML 格式 + 8 required_artifacts + 5 步机械验证 + URL 复数化迁移统计）"
    updated: true
    newly_created: true

artifacts_produced:
  - path: docs/ARCHITECTURE.md
    change_summary: "§1.1 新增 19-source-health-monitor 模块表（10 行：后端 models/services/api + 前端 hooks/components/stores/types/registry）；§1.1 18-diagnostic-issues-api 4 端点 URL 改复数 + M1 301 重定向说明 + 15 消费方契约引用更新；§3.0d 新增'源健康度监控'子节（10 source + 5 API 端点 + ADR-27 关键设计 + 数据流 + 9 模块组件）；§1.1 12-bottom-panel-logs archive 路径更新（Phase 9 Archive 同步）"
    quality_evidence: "Grep 验证 '/api/diagnostics/' 命中 7+ 行（含 19 新增 5 端点 + 18 改名 4 端点）；19-source-health-monitor 命中 11+ 行"
  - path: docs/adr.md
    change_summary: "新增 ADR-027（标题/状态/日期/背景/决策/3 替代方案 A 采纳 + B/C 拒绝/5 决策理由/5 后果/3 契约引用共 40 行）+ 变更记录 L462 + 2026-07-11 新增条"
    quality_evidence: "Grep 验证 'ADR-027' 命中 4 行（标题 + 链接 + 契约引用 + 变更记录）"
  - path: docs/specs/changes/18-diagnostic-issues-api/proposal.md
    change_summary: "Why/What/Capabilities C1-C4/API Contracts 4 端点共 5 处 URL 字符串单数→复数；新增 19-source-health-monitor DOC SYNC #1 备注段（4 行：复数化迁移说明 + 命名空间保持单数 + 15 同步校准）"
    quality_evidence: "Grep 验证 '/api/diagnostics/' 命中 5 行（Capabilities C1-C4 + API Contracts 4 端点）；命名空间 `api/diagnostic.rs` 保持单数"
  - path: docs/specs/changes/18-diagnostic-issues-api/design.md
    change_summary: "§2.1 4 端点注册说明 + §4.1 架构图 Frontend/Axum 8 行（curl GET/DELETE 4 端点 + 4 .route() 调用）+ §4.3 路由表 3 行 + §6 D1 决策 + §10 数据流 DELETE 时序共 12+ 处 URL 字符串单数→复数"
    quality_evidence: "Grep 验证 '/api/diagnostics/' 命中 12+ 行；`api/diagnostic.rs` 命名空间保持单数（§4.1/§4.2/§4.6 多处）"
  - path: docs/specs/changes/18-diagnostic-issues-api/tasks.md
    change_summary: "阶段 3 标题 + 阶段 5 标题 + 阶段 6 验证段 + 阶段 8.1.3~8.1.7 共 7 处 URL 字符串单数→复数"
    quality_evidence: "Grep 验证 '/api/diagnostics/' 命中 7 行"
  - path: docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md
    change_summary: "§0 关键声明 + §1.1.1/§1.2.1/§1.3.1/§1.4.1 Path 字段 + §1.1.4/§1.2.3/§1.3.3/§1.4.3 TS 客户端代码 + §2 BDD 矩阵 + §4 contract test 清单 + §5 MSW handler + §7 去重声明共 30+ 处 URL 字符串单数→复数"
    quality_evidence: "Grep 验证 '/api/diagnostics/' 命中 30+ 行；`api/diagnostic.rs` 命名空间保持单数（如有引用）"
  - path: docs/README.md
    change_summary: "§0 文档状态线 alpha.23→alpha.24 + 已完成 7→8 + Plan 完成 1→2 + 最近变更记录；施工层 18-diagnostic-issues-api 行追加 M1 迁移备注（4 端点 URL 单数→复数 + 301 重定向）；施工层新增 19-source-health-monitor 行（Plan 完成 + 24 端点 + M1/M2 + ADR-027 决策）"
    quality_evidence: "Grep 验证 '19-source-health-monitor' 命中 3 行（施工层 + 状态线 + 最近变更）；'/api/diagnostics/' 在施工层未出现（README 不含端点 URL）"
  - path: docs/reports/20260711-001-19-source-health-monitor-doc-sync-1-completion-report.md
    change_summary: "本 V9 Completion Report（V9 YAML 格式 + 8 required_artifacts + 5 步机械验证 + URL 复数化迁移统计 + 命名空间保护验证）"
    newly_created: true

verification:
  step_0_artifacts_exist: "✅ 8/8 文件存在（7 已更新 + 1 新建）"
  step_1_diff_non_empty: "✅ git diff --stat -- docs/ 输出 ARCHITECTURE.md (+53) + README.md (+5/-2) + adr.md (+41) + 18-diagnostic-issues-api/4 文件 + 15-bottom-panel-problems/contracts/ 1 文件"
  step_2_url_plural_count: "✅ URL 复数化迁移统计：ARCHITECTURE.md 7+ 处 / 18-design.md 12+ 处 / 18-tasks.md 7 处 / 18-proposal.md 5 处 / 15-api-contracts.md 30+ 处 = 总计 60+ 处 URL 字符串已更新"
  step_3_namespace_preserved: "✅ 命名空间保护验证：`api/diagnostic.rs` 全部保持单数（Grep 命中 10+ 行）；`services::diagnostic` 保持单数（Grep 命中 5+ 行）；`DiagnosticApi` 保持单数（如有引用）"
  step_4_state_cards_intentional: "✅ 19-source-health-monitor 内部文件未修改（grep 验证 design.md/tasks.md/closure-checklist.md/.state-card.md 无修改）"
  step_5_completion_report: "✅ 本报告（V9 YAML 格式 + 8 required_artifacts + 5 步机械验证全 PASS）"

url_pluralization_migration:
  pattern: "/api/diagnostic/(issues|export) → /api/diagnostics/(issues|export)"
  scope: "实际实现的 4 端点 URL 字符串（不含命名空间标识符）"
  files_modified:
    - "docs/ARCHITECTURE.md (7+ URL strings)"
    - "docs/specs/changes/18-diagnostic-issues-api/proposal.md (5 URL strings)"
    - "docs/specs/changes/18-diagnostic-issues-api/design.md (12+ URL strings)"
    - "docs/specs/changes/18-diagnostic-issues-api/tasks.md (7 URL strings)"
    - "docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md (30+ URL strings)"
  total_replacements: "60+ URL strings"
  excluded:
    - "设计历史上下文（scheme B alternative 标题）保持单数（不实现，无需改）"
    - "命名空间标识符 `api/diagnostic.rs` / `services::diagnostic` / `DiagnosticApi` 保持单数"
    - "19-source-health-monitor 内部文件（按用户要求不改）"
  backward_compatibility:
    - "M1 迁移：旧路径 `/api/diagnostic/*` 301 重定向到 `/api/diagnostics/*`（1 release 兼容期）"
    - "15 消费方契约同步校准（前端 4 端点 URL 全部更新）"
    - "命名空间 `api/diagnostic.rs` 不重命名（与单数 URL 形成对照）"

adr_027_decision:
  id: "ADR-027"
  title: "源健康度监控设计（被动轮询 vs 主动推送）"
  status: "已采纳"
  date: "2026-07-11"
  decision: "采用被动轮询 + 现有 logs:log 事件聚合，不新增 SSE 事件类型"
  alternatives:
    - id: "A"
      name: "被动轮询 + 现有事件聚合"
      outcome: "采纳"
      evidence: "零新事件 + 零后端推送 + 向后兼容 + 零新依赖"
    - id: "B"
      name: "主动推送 health 事件"
      outcome: "拒绝"
      reason: "需新事件类型 + 后端推送逻辑 + 复杂度高 + 维护状态机"
    - id: "C"
      name: "独立 health 心跳"
      outcome: "拒绝"
      reason: "固定周期事件流量 + 新增 API + 需双向同步"
  rationale:
    - "反向异常语义'看不见=异常'符合用户预期"
    - "性能：5s 扫描 10 source < 5ms，优于固定周期推送"
    - "兼容性：零新事件，不修改后端 SSE"
    - "复杂度低：复用现有 useLogStream"
    - "配置化阈值走 ModuleConfigContribution 协议（3 滑块自动出现在 SystemSettingsPage）"
  consequences:
    positive:
      - "零新事件、零后端推送逻辑、零新依赖"
      - "与 12-bottom-panel-logs useLogStream 天然兼容"
      - "与 18-diagnostic emit_diagnostic_issue 公共 API 协同（异常反馈 = 双重通道：UI 圆点 + diagnostic 日志）"
    negative:
      - "日志流挂掉时 idle 检测失效（这是设计意图：日志流挂本身就是异常）"
      - "启动期需 1 次额外 GET /api/diagnostics/connectivity 调用（5s 内 1 次重试）"

architectural_impact:
  source_health_monitor_module:
    purpose: "10 个日志源通道（AXUM/SCANNER/DB/ASSET/PLUGIN/AIGC/HTTP/DIAGNOSTIC/SSE/WORKBENCH）的实时健康度监控"
    api_endpoints:
      - method: GET
        path: "/api/diagnostics/connectivity"
        purpose: "启动联通测试（19 新增）"
        status: "📐 Plan"
      - method: GET
        path: "/api/diagnostics/issues"
        purpose: "列出问题（从 /api/diagnostic/issues 改名，1 release 301 重定向）"
        status: "🟢 已实现（18）"
      - method: DELETE
        path: "/api/diagnostics/issues?resolved=true"
        purpose: "批量清除已解决（同名改名）"
        status: "🟢 已实现（18）"
      - method: DELETE
        path: "/api/diagnostics/issues/{id}"
        purpose: "删除单个问题（同名改名）"
        status: "🟢 已实现（18）"
      - method: GET
        path: "/api/diagnostics/export"
        purpose: "导出诊断包 ZIP（同名改名）"
        status: "🟢 已实现（18）"
    key_design:
      - "被动轮询 + 现有 events 聚合（ADR-027）"
      - "启动 1s 内主动调 /api/diagnostics/connectivity"
      - "运行时通过 useLogStream 聚合 lastSeenBySource"
      - "5s 周期扫描判定 idle 状态"
      - "沉寂 → SourceHealthBanner 提示 + emitDiagnosticIssue 写 diagnostic 日志"
    module_components:
      backend:
        - "models/connectivity.rs (ConnectivityReport/SourceReadiness/ReadinessStatus)"
        - "services/source_health.rs (10 source readiness 检测)"
        - "api/diagnostic.rs (connectivity handler 追加 + 4 路由改复数 + 旧路径 301)"
      frontend:
        - "hooks/useSourceHealth.ts (5s timer + 1s 启动联通 + 60s emit 幂等)"
        - "components/shared/SourceHealthDot.tsx + SourceHealthTooltip.tsx"
        - "components/bottom-panel/logs/SourceHealthBanner.tsx"
        - "shared/api-client diagnosticsApi (复数 5 方法)"
        - "shared/stores settingsStore +3 字段"
        - "shared/module-registry DIAGNOSTIC_HEALTH_CONTRIBUTION"
        - "shared/types sourceHealth.ts + sourceHealthConfig.ts + connectivity.ts"
    data_flow: |
      应用启动 → 10 service init → service_registry.readiness_report() 缓存
        → t=0s 前端渲染 LogFilterBar（10 按钮，灰点初态）
        → t=1s useSourceHealth → GET /api/diagnostics/connectivity → 圆点显示
      持续 logs:log CustomEvent → lastSeenBySource 更新 → 5s 扫描 → 状态切换
```

## 强制约束达成验证

| 约束 | 要求 | 实际 |
|------|------|------|
| 1. **不改 19 内部文件** | design/tasks/closure-checklist/proposal/spec/contracts/prototypes 不动 | ✅ git status 验证 0 修改 |
| 2. **仅改 URL 字符串** | 命名空间保持单数 | ✅ Grep 验证 `api/diagnostic.rs` / `services::diagnostic` 全部单数 |
| 3. **不改 schema.sql** | 19 不涉及表 | ✅ git diff --stat -- docs/contracts/schema.sql 输出空 |
| 4. **每个文件改动前先读** | 5 个 markdown 文件均已 Read | ✅ Read 调用 5+ 次 |
| 5. **不改 proposal/design/tasks 内容** | 仅改 URL 字符串 | ✅ 仅 URL 字符串更新（proposal 新增 19 DOC SYNC 备注段是允许的） |
| 6. **ADR-27 必须新增** | 不可跳过 | ✅ ADR-027 已新增（40 行 + 变更记录） |
| 7. **Completion Report 必出** | V9 YAML 格式 | ✅ 本报告 |

## 后续工作

- [ ] **19 实施阶段**: Plan Approved → Contract 落地 → Code 实施 → Review → DOC SYNC #2
- [ ] **18 + 19 联合集成测试**: 验证 301 重定向 + 双重反馈通道（UI 圆点 + diagnostic 日志）
- [ ] **旧路径清理**: 1 release 后移除 `/api/diagnostic/*` 301 重定向（命名空间保持单数）
- [ ] **.docmap 索引重建**: 手工执行（项目无 build-index.py 脚本时），或后续 M1 实施时同步

## 变更记录

| 日期 | 变更 | 状态 |
|------|------|:---:|
| 2026-07-11 | 19-source-health-monitor DOC SYNC #1 完成 | ✅ COMPLETE |
