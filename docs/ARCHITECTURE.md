# AIGC Media Hub v3 — 模块布局全景图

> **版本**: v3.0.0-alpha.27
> **日期**: 2026-07-12
> **核心理念**: 平台是壳（资产/AI路由/任务队列/标签体系），插件是肉（剧本创作台/视频编辑/无限画布/...），零侵入扩展

---

## V8 阶段对照（2026-07-12 治理）

> **依据**: [ADR-028](adr.md#adr-028)「fullstack4traev8 → V8 升级治理（一次切换策略，V7 DEPRECATED）」
> **状态**: 本项目遵循 fullstack4TraeV8 规范，V7 已 DEPRECATED（保留 6 个月兼容期 2026-07-12 ~ 2027-01-12）

| V8 阶段 | 对应本项目 change | 状态 |
|---------|-----------------|------|
| Phase 0: Cockpit | [docs/specs/.state-card.md](specs/.state-card.md) | 🟢 维护中 |
| Phase 1: Intake | 20-docs-v8-governance | 🟢 2026-07-12 |
| Phase 2: Proposal | 02 / 03 / 10 / 15 | ✅ 已 Accept |
| Phase 3: Spec | 15 / 16 | ✅ 已 Spec |
| Phase 3.5: Prototype | 10 / 02 | ✅ 已原型 |
| Phase 4: Contract | 15 / 16 | ✅ 已 Contract |
| Phase 5: Plan | 15 | 🟢 已 Plan |
| Phase 5.5+7.5: DOC SYNC | 12 + 18 + 15 + 20 | 🟢 进行中（合并执行） |
| Phase 5.6: Closure-Define | 15 | ✅ 已 closure-checklist |
| Phase 6: Implement | 09（等待） + 15（临界） | 🟡 准备就绪 |
| Phase 7: Review | 02 / 03 / 10 / 12 / 18 / 19 | ✅ 已 APPROVE |
| Phase 8: Accept | 02 / 03 / 10 / 12 / 18 / 19 | ✅ 已 Accept |

**V7 → V8 阶段编号映射**：

| V7 phase | V8 phase | 差异说明 |
|----------|----------|----------|
| Phase 0: Cockpit | Phase 0: Cockpit | 完全对齐 |
| Phase 1: Intake | Phase 1: Intake | 完全对齐 |
| Phase 2: Proposal | Phase 2: Proposal | 完全对齐 |
| Phase 3: Spec | Phase 3: Spec | 完全对齐 |
| Phase 3.5: Prototype | Phase 3.5: Prototype | V8 新增强制触发（涉及 UI 必须） |
| Phase 4: Contract | Phase 4: Contract | 完全对齐（V8 加 Delta-Check 硬门禁） |
| Phase 5: Plan | Phase 5: Plan | 完全对齐（V8 加方案对比 + Delta-Check） |
| — | **Phase 5.5: DOC SYNC #1** | 🆕 V8 新增（Plan 后立即知识回流） |
| — | **Phase 5.6: Closure-Define** | 🆕 V8 新增（不可跳过，提取 P0 闭环） |
| Phase 6: Code | Phase 6: Implement | 名称变更（Code → Implement）+ V8 加入 CLOSURE GATE / DOC SYNC GATE / CONTRACT GATE 三重前置 |
| Phase 7: Review | Phase 7: Review | 完全对齐（V8 加 DOC SYNC 验证） |
| — | **Phase 7.5: DOC SYNC #2** | 🆕 V8 新增（Review APPROVE 后二次知识回流） |
| Phase 8: Commit | Phase 8: Accept | 名称变更（Commit → Accept，更准确反映交付状态） |

**业务阶段（不变）**：阶段 0a/b/c + 阶段 1/1a/1b/1c + 阶段 2/3/4/5 = 10 个业务阶段，与 V7 完全一致。

---

## 0. 设计哲学：借鉴 Lobechat / Hermes 的插件模式

```
                         ┌───────────────────────────────┐
 Lobechat 怎么做:          │  Hermes 怎么做:                │
  核心 = 聊天引擎 + 模型路由  │  核心 = 工作空间 + 文件管理     │
  插件 = 搜索/画图/翻译/...  │  插件 = AI能力按需接入         │
  每个插件 = 独立的能力单元   │  平台不关心插件内部怎么实现     │
                         └───────────────────────────────┘

 v3.0 怎么做:
  核心 = 资产管理 + OpenAI兼容端点 + 任务队列 + 标签分类体系
  插件 = 剧本创作台 / 视频编辑 / 无限画布 / 虚拟人管理 / ...
  每个插件 = 独立的 AIGC 应用，通过 SDK 使用平台能力
  平台对插件: "我给你资产、任务、标签，你用它们做什么，我不关心"
```

**核心铁律**: 一行插件代码都不应侵入 `src-tauri/src/` 的核心模块。主框架不 import 任何插件代码。

---

## 1. 总体架构全景图

```
┌──────────────────────────────────────────────────────────────────────┐
│                    AIGC Media Hub v3 (Tauri桌面壳)                  │
│                                                                       │
│  ┌─────────────────────────────────────────────────────────────┐     │
│  │                     插件层 (Plugins)                         │     │
│  │                                                              │     │
│  │  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐       │     │
│  │  │剧本创作台 │ │视频编辑器 │ │无限画布   │ │虚拟人管理 │  ...  │     │
│  │  │DramaBench │ │VideoEdit │ │Canvas    │ │Avatar    │       │     │
│  │  └────┬─────┘ └────┬─────┘ └────┬─────┘ └────┬─────┘       │     │
│  │       │            │            │            │              │     │
│  │       └────────────┼────────────┼────────────┘              │     │
│  │                    │            │                            │     │
│  │           ┌────────┴────────────┴────────┐                  │     │
│  │           │     平台共享模块 (Shared)      │  ← 插件唯一入口   │     │
│  │           │   src/shared/api-client.ts    │  API调用封装      │     │
│  │           │   src/shared/hooks/           │  React Hooks     │     │
│  │           │   src/shared/components/      │  可复用UI组件     │     │
│  │           │   src/shared/types/           │  类型定义        │     │
│  │           └────────┬─────────────────────┘                  │     │
│  └────────────────────┼────────────────────────────────────────┘     │
│                       │ HTTP REST + SSE + 事件回调                    │
│  ┌────────────────────┼────────────────────────────────────────┐     │
│  │              平台核心 (Platform Core)                         │     │
│  │                                                              │     │
│  │  ┌──────────────────────────────────────────────────┐      │     │
│  │  │  Plugin Registry  ← 管理所有插件的生命周期          │      │     │
│  │  │  - 注册(register) / 启用(enable) / 禁用(disable)   │      │     │
│  │  │  - 插件元信息(manifest) 持久化                     │      │     │
│  │  │  - 插件 Tag 维度注册  /  插件 UI 贡献点收集        │      │     │
│  │  └──────────────────────────────────────────────────┘      │     │
│  │                                                              │     │
│  │  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐      │     │
│  │  │ 资产管理  │ │ AI服务    │ │ 任务队列  │ │ 标签系统  │      │     │
│  │  │ Service  │ │ Service  │ │ Service  │ │ Service  │      │     │
│  │  └────┬─────┘ └────┬─────┘ └────┬─────┘ └────┬─────┘      │     │
│  │       │             │             │             │           │     │
│  │  ┌────┴─────┐  ┌───┴──────┐  ┌───┴──────┐                 │     │
│  │  │ 扫描引擎  │  │ Provider │  │ 队列引擎  │                 │     │
│  │  │ +元数据   │  │ Registry │  │ +SSE广播  │                 │     │
│  │  │ +缩略图   │  │ +Adapter │  │ +池调度   │                 │     │
│  │  └──────────┘  └──────────┘  └──────────┘                 │     │
│  └────────────────────────────────────────────────────────────┘     │
│                              │                                       │
│  ┌────────────────────────────────────────────────────────────┐     │
│  │  基础抽象层: Storage trait / Crypto / EventBus (broadcast) │     │
│  └────────────────────────────────────────────────────────────┘     │
│                              │                                       │
│  ┌────────────────────────────────────────────────────────────┐     │
│  │  持久化层: SQLite + SQLx                                    │     │
│  │                                                              │     │
│  │  核心表:                                                     │     │
│  │  assets │ aigc_meta │ tags │ asset_tags │ tag_categories    │     │
│  │  ai_service_configs │ ai_service_keys                      │     │
│  │  aigc_tasks │ pool_configs │ storage_mounts                 │     │
│  │  plugin_registry │ system_settings                          │     │
│  │  [09 新增] models │ capabilities │ quality_scores            │     │
│  │  recommendations │ dependencies │ model_tags                │     │
│  │  scan_history │ schema_version                              │     │
│  └────────────────────────────────────────────────────────────┘     │
└──────────────────────────────────────────────────────────────────────┘
```

### 1.1 后端模块实现状态

> **当前阶段**: 阶段 1 (资产管理) — ✅ 全部完成。02-asset-management + 03-default-asset-mount 双 change 均已 Review APPROVED 并实现完成。  
> **02-asset-management**: ✅ 全流水线完成（contract → plan → code → review → doc-sync）。241 tests pass，0 failures，TypeScript 0 errors。Review 4.71/5.0 A级。  
> **03-default-asset-mount**: ✅ 全流水线完成（proposal → spec → design → code → review）。is_default 字段 + 启动自动创建 + DELETE 403 保护。52 后端 tests + 45 前端 tests。Review 4.43/5.0 B级。  
> **基础层**: 01-scaffold-foundation — ✅ 已完成。Review 评分 4.580/5 CONDITIONAL PASS。Rust 后端 29 文件 + 前端 18 文件已产出，tsc 0 errors + vitest 34/34 通过。  
> **框架层 (UI/UX)**: 10-app-shell — ✅ Implement 完成（含 C11/C12/C13/C14/C15 5 批增量，215/216 测试通过，TSC 0 errors）。23 个组件 + 5 Store + 4 hooks + 3 类型文件 + 2 utils + 14 测试文件 + 1 个 contract test（C15）。**C15 增量批次**（2026-07-09）：Workbench 布局 4 个回归 Bug 修复（TabPane per-leaf TabBar + SplitResizeHandle 拖动无抖动 + 嵌套 split wrapper 强制 flex 容器 + mousedown 容器锁定硬编码兜底移除），4 个核心术语（`WorkbenchTabBar.leafScope` / `SplitResizeHandle.containerSizeRef` / `FlexContainerHint` / `GlobalTabBarCondition`），4 个 INV-LAYOUT-01~04 不变式。参见 §3.0a（基础架构） + §3.0b（AppConfig 中心） + §3.0c（C14 DnD 体验） + §3.0d（C15 布局修复）。

#### 01-scaffold-foundation 模块

| 模块 | 目录 | 职责 | 状态 |
|------|------|------|:------:|
| **config** | `src-tauri/src/config.rs` | figment 四层配置合并（default → config.toml → env → cli），AppConfig 结构体 | 🟢 已实现 |
| **db/pool** | `src-tauri/src/db/pool.rs` | SQLx SQLite 连接池，WAL 模式 + FK 启用 | 🟢 已实现 |
| **db/migrations** | `src-tauri/src/db/migrations/` | 12 张核心表 DDL（与 schema.sql 1:1），sqlx::migrate! 幂等执行 | 🟢 已实现 |
| **models** | `src-tauri/src/models/` | ApiResponse\<T\>、HealthCheckResponse 等通用 DTO + 资产/扫描/挂载模型 | 🟢 已实现 |
| **services/plugin_registry** | `src-tauri/src/services/plugin_registry.rs` | 插件扫描/启用/禁用/重扫，内存缓存 + broadcast 事件广播 | 🟢 已实现 |
| **api/health** | `src-tauri/src/api/health.rs` | `GET /api/v1/health` — DB 连接检查 + 版本信息 | 🟢 已实现 |
| **api/plugins** | `src-tauri/src/api/plugins.rs` | `GET/POST /api/v1/plugins/*` — 6 REST 端点（列表/详情/toggle/维度/重扫） | 🟢 已实现 |
| **api/events** | `src-tauri/src/api/events.rs` | `GET /api/v1/events/plugin` — SSE 事件流（plugin:enabled/plugin:disabled + 30s heartbeat） | 🟢 已实现 |
| **utils/error** | `src-tauri/src/utils/error.rs` | AppError 四级分类（Critical/Error/Warning/Info）+ IntoResponse | 🟢 已实现 |
| **utils/tracing_init** | `src-tauri/src/utils/tracing_init.rs` | tracing-subscriber + tracing-appender 日志系统 | 🟢 已实现 |

#### 02-asset-management 新增模块

| 模块 | 目录 | 职责 | 状态 |
|------|------|------|:------:|
| **models/asset** | `src-tauri/src/models/asset.rs` | AssetRow/AssetSummary/AssetDetail + AssetFileType 枚举（含 from_ext 扩展名推断） | 🟢 已实现 |
| **models/aigc_meta** | `src-tauri/src/models/aigc_meta.rs` | AigcMetaSummary（sqlx::FromRow，不含 id/asset_id） | 🟢 已实现 |
| **models/storage_mount** | `src-tauri/src/models/storage_mount.rs` | StorageMountRow/StorageMountDetail + CreateMountRequest/UpdateMountRequest | 🟢 已实现 |
| **models/scanner** | `src-tauri/src/models/scanner.rs` | ScanEvent 枚举（5 变体：Started/Progress/Completed/Error/Stopped）+ ScannerProgress | 🟢 已实现 |
| **services/storage** | `src-tauri/src/services/storage/` | Storage trait（6 方法：list/get/put/delete/exists/stat）+ LocalStorage 实现 | 🟢 已实现 |
| **services/scanner** | `src-tauri/src/services/scanner/` | ScannerService（walkdir 遍历 + 三级跳过 mtime/size/SHA256 + 批量事务 + 并发控制 + 取消支持） | 🟢 已实现 |
| **services/scanner/metadata** | `src-tauri/src/services/scanner/metadata/` | 5 个提取器：png/video/audio/text/model3d（MetadataExtractor trait + ExtractedMeta） | 🟢 已实现 |
| **services/scanner/thumbnail** | `src-tauri/src/services/scanner/thumbnail.rs` | 缩略图生成（image-rs + ffmpeg → WebP 400px） | 🟢 已实现 |
| **api/assets** | `src-tauri/src/api/assets.rs` | 6 REST 端点：list/get/delete/toggle_favorite/batch_delete + SSE scan_stream | 🟢 已实现 |
| **api/storage_mounts** | `src-tauri/src/api/storage_mounts.rs` | 5 CRUD 端点 + scan + verify（含路径规范化+重复检测） | 🟢 已实现 |

#### 09-model-management 新增模块（📐 Plan 完成，待 Implement）

| 模块 | 目录 | 职责 | 状态 |
|------|------|------|:------:|
| **models/model_management** | `src-tauri/src/models/model_management/` | 8 个域模型 struct（Model/Capability/QualityScore/Recommendation/Dependency/ModelTag/ScanHistory/SchemaVersion）+ enums | 📐 Plan 完成 |
| **services/model_management** | `src-tauri/src/services/model_management/` | 10 个 service（ModelService 门面 + Scanner/Hash/Metadata/Recommend/Dependency/Archive/Download/Orphan/DiskUsage） | 📐 Plan 完成 |
| **api/models** | `src-tauri/src/api/models/` | 13 handler 文件（~18 REST 端点 + SSE 扫描/归档进度） | 📐 Plan 完成 |
| **db/migrations** | `src-tauri/src/db/migrations/20260706_09_model_management.sql` | 8 张新表 DDL（models/capabilities/quality_scores/recommendations/dependencies/model_tags/scan_history/schema_version） | 📐 Plan 完成 |
| **前端 ModelsPage** | `src/pages/ModelsPage.tsx` | B 级 Workbench 模块入口（icon=Boxes, order=60），懒加载 | 📐 Plan 完成 |
| **前端 components/models** | `src/components/models/` | 12 个 UI 组件（ModelCard/ModelDetail/FilterBar/ScannerDialog/TagPicker/DependencyList/RecommendPanel/ArchiveDialog/DiskUsagePanel/DownloadDialog/JSONViewer/OrphanList） | 📐 Plan 完成 |

> **变更范围**: 预估 ~14-19 天，35 task 按 7 capability 拆分（c1 Data Layer → c2 Scanner → c3 Detail View → c4 Organization → c5 Recommend → c6 Cold Storage → c7 Ecosystem）。依赖 04-tag-system（复用 tags 主表）、03-task-queue（扩展 Capability::ModelDownload）、01-asset-management（复用 Storage trait）。详见 [09-model-management.md](modules/09-model-management.md)。

#### 12-bottom-panel-logs 新增模块（✅ Implement 完成，Review 4.43/5.0 APPROVED）

> **DOC SYNC #2 完成**（2026-07-10，doc-updater 委派）→ **Phase 9 Archive 完成（2026-07-10）→ 迁移至 `../archive/done/12-bottom-panel-logs/`**。详见 [12-bottom-panel-logs](../archive/done/12-bottom-panel-logs/) + [acceptance-scorecard](../archive/done/12-bottom-panel-logs/acceptance-scorecard.md) + [acceptance-scorecard-ea9d303.md](../archive/done/12-bottom-panel-logs/acceptance-scorecard-ea9d303.md)（新评审 4.45/5.0 含 Round 1+2+3 崩溃修复）。

| 模块 | 目录 | 职责 | 状态 |
|------|------|------|:------:|
| **utils/tracing_init** | `src-tauri/src/utils/tracing_init.rs` | 追加 `LogsLayer` + `buffer` + `broadcaster` 初始化链路（ring buffer 10K + broadcast cap=1024） | 🟢 已实现 |
| **services/logs** | `src-tauri/src/services/logs/{mod,buffer,layer,sensitive,filter,handlers,stream,events}.rs` (8 文件) | LogsBufferState + SharedLogsBuffer + LogsLayer (tracing::Layer) + 14 键敏感字段过滤 + LogFilterParams 校验 + 4 端点 handler + SSE handler + LogClear/LogError 事件 | 🟢 已实现 |
| **api/logs** | `src-tauri/src/api/logs/mod.rs` | 4 端点：GET /api/logs + GET /api/logs/stream (SSE) + DELETE /api/logs + GET /api/logs/export | 🟢 已实现 |
| **前端 LogsView** | `src/components/bottom-panel/logs/LogsView.tsx` | 主组件（react-virtuoso 10K 虚拟滚动 + 级别/源过滤 + 搜索 + SSE 重连横幅） | 🟢 已实现 |
| **前端 LogFilterBar / LogList / LogRow / LogToolbar** | `src/components/bottom-panel/logs/{LogFilterBar,LogList,LogRow,LogToolbar}.tsx` | 过滤栏 + 虚拟列表 + 单行 + 工具栏（复制/导出/清空/自动滚动） | 🟢 已实现 |
| **前端 SseReconnectBanner** | `src/components/bottom-panel/logs/SseReconnectBanner.tsx` | SSE 4 状态横幅（首次断开/重连中/失败/恢复） | 🟢 已实现 |
| **前端 useLogStream** | `src/components/bottom-panel/logs/useLogStream.ts` | React Hook — SSE 订阅 + dedupe by id + cap 10000 + 状态机 | 🟢 已实现 |
| **前端 logFilterStore** | `src/components/bottom-panel/logs/logFilterStore.ts` | Zustand 5 — 过滤参数（level/source/textQuery）+ 自动滚动开关 | 🟢 已实现 |
| **前端 LogsDataSource** | `src/components/bottom-panel/logs/LogsDataSource.ts` | TabDataSource<LogEntry> 抽象首个实现（11 协调 change 派生） | 🟢 已实现 |
| **前端 logsApi** | `src/shared/api-client.ts` | 4 方法：get / stream / delete / export（透传过滤参数） | 🟢 已实现 |
| **前端 types/logs** | `src/components/bottom-panel/logs/types.ts` | LogEntry / LogLevel / LogSource / GetLogsParams 类型镜像 | 🟢 已实现 |

> **变更范围**: 31 个文件（8 后端 + 12 前端 + 8 前端测试 + 1 BottomPanelContent 集成 + 6 共享抽象修改）。**Review 4.43/5.0 APPROVE**（新评审 4.45/5.0 含 Round 1+2+3 崩溃修复）：4 端点 + SSE 4 事件 + 6 错误码 100% 字面契约对齐 + 22 Rust contract test + 8 React 测试文件 + 9 RED→GREEN bug 修复。详见 [acceptance-scorecard](../archive/done/12-bottom-panel-logs/acceptance-scorecard.md) + [acceptance-scorecard-ea9d303.md](../archive/done/12-bottom-panel-logs/acceptance-scorecard-ea9d303.md)。

#### 18-diagnostic-issues-api 新增模块（✅ Implement 完成，Review 4.43/5.0 APPROVED）

> **DOC SYNC #2 完成**（2026-07-10，doc-updater 委派）。详见 [18-diagnostic-issues-api](../archive/done/18-diagnostic-issues-api/) + [acceptance-scorecard](../archive/done/18-diagnostic-issues-api/acceptance-scorecard.md) + [modules/08-diagnostic.md](modules/08-diagnostic.md)（本次新建）。**Phase 9 Archive 完成**（2026-07-11）— 6 文件迁移至 `archive/done/18-diagnostic-issues-api/`（详见 [项目驾驶舱 18 归档详情段](../specs/.state-card.md)）。

| 模块 | 目录 | 职责 | 状态 |
|------|------|------|:------:|
| **services/diagnostic** | `src-tauri/src/services/diagnostic.rs` | `emit_diagnostic_issue()` 公共 API（签名锁定 design §2.4 D5）+ SQLite 写入 + `block_in_place` 防阻塞 + 5 单元测试 | 🟢 已实现 |
| **api/diagnostic** | `src-tauri/src/api/diagnostic.rs` | 4 端点：GET /api/diagnostics/issues + DELETE /api/diagnostics/issues (?resolved=true) + DELETE /api/diagnostics/issues/{id} + GET /api/diagnostics/export (ZIP 3 文件) — M1 迁移（19 引发）：单数路径 301 永久重定向到复数路径（1 release 兼容期）| 🟢 已实现 |
| **models/diagnostic** | `src-tauri/src/models/diagnostic.rs` | DiagnosticIssueRow/Detail + DiagnosticLevel/Source 枚举 + IssuesListQuery + ExportMeta | 🟢 已实现 |
| **db/migrations/015** | `src-tauri/src/db/migrations/015_diagnostic_issues.sql` | 1 张表 `diagnostic_issues`（9 列 + CHECK 约束）+ 2 索引 (`idx_diag_resolved` / `idx_diag_created`) | 🟢 已实现 |
| **前端 types/diagnostic** | `src/shared/types/diagnostic.ts` | DiagnosticIssue / DiagnosticLevel / DiagnosticSource / ListIssuesParams（消费 15 契约） | 🟢 已实现 |
| **前端 diagnosticApi** | `src/shared/api-client.ts` | 4 方法：list / deleteOne / clearResolved / exportZip | 🟢 已实现 |
| **15 消费方契约** | `docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md` | 字面引用 `/api/diagnostics/*` 4 端点（19 M1 迁移后）— 18 实施后**消费方零回流** | 🟢 已验证（15 校准就绪） |

> **变更范围**: 5 个后端文件 + 2 个前端文件 + 1 张新表（`diagnostic_issues`）+ 1 个新依赖（`zip = "2"` deflate）。**Review 4.43/5.0 APPROVE**：4 端点 + 9 字段 + 11 错误场景 100% 字面契约对齐 + 13 单元 + 18 contract test = 31/31 通过 + 9 RED→GREEN bug 修复 + emit 公共 API 签名锁定。详见 [acceptance-scorecard](../archive/done/18-diagnostic-issues-api/acceptance-scorecard.md) + [modules/08-diagnostic.md](modules/08-diagnostic.md)（本次 DOC SYNC #2 新建）。

#### 15-bottom-panel-problems 新增模块（✅ Implement 完成，Review 4.34/5.0 APPROVED）

> **DOC SYNC #2 完成**（2026-07-12，doc-updater 委派）。详见 [15-bottom-panel-problems](../specs/changes/15-bottom-panel-problems/) + [acceptance-scorecard](../specs/changes/15-bottom-panel-problems/acceptance-scorecard.md) + [modules/15-bottom-panel-problems.md](modules/15-bottom-panel-problems.md)（本次新建）。

| 模块 | 目录 | 职责 | 状态 |
|------|------|------|:------:|
| **前端 BottomPanelProblemsView** | `src/components/bottom-panel/BottomPanelProblemsView.tsx` | 容器 — 协调 4 状态 (loading/error/empty/data) + selectedIds + filter 联动 | 🟢 已实现 |
| **前端 ProblemsTable / ProblemRow** | `src/components/bottom-panel/ProblemsTable.tsx` + `ProblemRow.tsx` | 列表 + 单行 — 4 emoji 渲染 (🔴/⚠️/ℹ️/✅) + 4 列 + 复选框 + 200 字符截断 Tooltip | 🟢 已实现 |
| **前端 ProblemsFilter / ProblemsToolbar** | `src/components/bottom-panel/ProblemsFilter.tsx` + `ProblemsToolbar.tsx` | 过滤下拉 (4 选项) + 工具栏 (复制/导出/清除) + aria 规范 | 🟢 已实现 |
| **前端 3 状态组件** | `src/components/bottom-panel/Problems{Skeleton,EmptyState,ErrorState}.tsx` | 设计 D7 三件套：5 行 shimmer + 「✅ 未检测到问题」 + 「⚠️ 加载失败」+ 重试 | 🟢 已实现 |
| **前端 problemsFilterStore** | `src/stores/problemsFilterStore.ts` | Zustand 5 + persist, key=`amh-problems-filter`, 5 INV-PFS-01~05 校验 + migrate | 🟢 已实现 |
| **前端 useProblemsData** | `src/hooks/useProblemsData.ts` | React Query 封装 (30s refetchInterval) + sanitizeFilters 11 INV-VR-* 校验 | 🟢 已实现 |
| **前端 api/diagnostic** | `src/api/diagnostic.ts` | 4 端点类型化封装 (getIssues/deleteIssue/clearResolvedIssues/exportDiagnosticBundle) + DiagnosticApiError + handleDiagnosticError | 🟢 已实现 |
| **前端 types/diagnostic** | `src/types/diagnostic.ts` + `src/types/diagnostic-events.ts` | DiagnosticIssue 镜像 + 4 响应类型 + ProblemsFilterChangeEvent | 🟢 已实现 |
| **前端 utils/diagnostic-validation** | `src/utils/diagnostic-validation.ts` | 6 校验函数 (level/source/boolean/ISO 8601/limit clamp) + VALIDATION_LIMITS 常量 | 🟢 已实现 |
| **前端 StatusBar 增量** | `src/components/layout/StatusBar.tsx` | 「🔴 N 个问题」按钮 + handleOpenProblems 联动 (F1 P1 偏差：二次点击折叠) | 🟢 已实现 |
| **前端 BottomPanelContent 集成** | `src/components/layout/BottomPanelContent.tsx` | 1 行替换 — `<ProblemsPlaceholder />` → `<BottomPanelProblemsView />` | 🟢 已实现 |
| **MSW handlers** | `src/__tests__/msw/handlers/diagnostic.ts` | 4 端点 MSW handler（GET list / DELETE resolved / GET export / DELETE single） | 🟢 已实现 |

> **变更范围**: 12 个新文件 + 2 个修改文件（BottomPanelContent 1 行替换 + StatusBar 增量联动）+ 1 状态卡联动。**Review 4.34/5.0 APPROVE**（192/192 scoped tests + 0 typecheck + bottom-panel 90.26% 覆盖率 + 3 视觉证据存档）。**复用模式**: 12 已有 react-query 集成 + 18 已有 `diagnosticsApiClient` (复用 baseUrl = /api) + 12 既有 `useLogStream` 30s 轮询模式 + 02 已有 Problems 视觉规范 (复用 10 原型图 5) + Zustand 5 persist 模式（11 命中复用）。**契约零回流**: 100% 字面引用 `/api/diagnostics/*` 4 端点（18 Accept 4.43/5.0 后 15 实施零修改契约）。**已修复 DRIFT (commit 7267306)**: (1) clearResolvedIssues type/runtime 漂移 → wrapped.data ?? { deleted: 0 }; (2) ProblemRow Tooltip asChild → render prop; (3) api-contracts.test.ts response 结构断言 body.issues → body.data.issues。**已知 P1 finding**: F1 StatusBar 二次点击折叠 spec 漂移 (1 行修复, 下轮 PR) + F2 api/diagnostic.ts 覆盖率 0% (8 unit test 补, 下轮)。详见 [modules/15-bottom-panel-problems.md](modules/15-bottom-panel-problems.md)（本次 DOC SYNC #2 新建）。

#### 16-bottom-panel-queue 新增模块（✅ Implement 批次 A 完成 + Review 🟢 APPROVE 4.27/5.0, 2026-07-12）

> **DOC SYNC #2 完成**（2026-07-12，doc-updater 委派）— V8 7.5 阶段知识回流：5 步机械验证全 PASS + L1 编译门 0 errors 归零 + 7 维度 4.27/5.0 APPROVE + 4 评审门禁全 PASS + tsconfig.json paths 同步（F1 修复）+ 0 严重 DRIFT。**详见 [16-bottom-panel-queue](../archive/done/16-bottom-panel-queue/) + [modules/16-bottom-panel-queue.md](modules/16-bottom-panel-queue.md)（本次 §12 实施状态段追加）+ [acceptance-scorecard-2026-07-12-fix.md](../archive/done/16-bottom-panel-queue/acceptance-scorecard-2026-07-12-fix.md) + [reports/reviewer-fix-completion-report.md](../archive/done/16-bottom-panel-queue/reports/reviewer-fix-completion-report.md)**。

| 模块 | 目录 | 职责 | 状态 |
|------|------|------|:------:|
| **前端 BottomPanelQueueView** | `src/components/bottom-panel/queue/BottomPanelQueueView.tsx` | 容器 — 4 状态分发 (loading/error/empty/ready) + useQueueData + useQueueSse(active) + 视图状态派生 (deriveQueueViewState) | ✅ 已实现 (批次 A, 批次 B 4 任务 [BLOCKED-05] 等 05 Accept) |
| **前端 QueueList / QueueRow / TaskActionButtons / ProgressBar** | `src/components/bottom-panel/queue/QueueList.tsx` + `QueueRow.tsx` + `TaskActionButtons.tsx` + `ProgressBar.tsx` | 列表 + 单行 + 6 操作按钮 + 进度条 — 7 emoji 渲染 (🔄/⏳/✅/❌/⏸/🚫/⟳) + useMemo 倒序 (INV-002 稳定 key=`task.id`) | ✅ 已实现 |
| **前端 QueueToolbar / QueueFilter / BatchConfirmDialog** | `src/components/bottom-panel/queue/{QueueToolbar,QueueFilter,BatchConfirmDialog}.tsx` | 工具栏（排序下拉 + 4 批量按钮 + shadcn/ui AlertDialog）+ 状态过滤 + 4 种批量操作确认对话框 | ✅ 已实现 |
| **前端 EmptyQueueState / QueueSkeleton / QueueErrorState** | `src/components/bottom-panel/queue/{EmptyQueueState,QueueSkeleton,QueueErrorState}.tsx` | 设计 D7 三件套：✨「队列为空」+ 3 行灰色骨架（pulse 动画） + 🔴「加载失败」+ 重试 | ✅ 已实现 |
| **前端 useQueueStore (业务态)** | `src/stores/queueStore.ts` | Zustand — `tasks: Map<id, Task>` + 11 actions (upsertTask/batchUpdate/optimisticUpdate/rollbackUpdate/setSseConnected/clearCompleted/reset) + 不持久化（任务数据权威源是后端） | ✅ 已实现 (7 invariants) |
| **前端 useQueueSortStore (偏好态)** | `src/stores/queueSortStore.ts` | Zustand 5 + persist, key=`amh-queue-filter`, version=1 + 非法值降级（parseQueueSort fallback 默认）| ✅ 已实现 (INV-001 排序持久化) |
| **前端 useQueueSse Hook** | `src/hooks/useQueueSse.ts` | React Hook — EventSource 订阅生命周期 + cleanup 关闭 + onerror 自动重连 + INV-005 切 Tab 关闭 + 兼容 camelCase + snake_case 事件名 | ✅ 已实现 (骨架 [NOW] / 真实连接 [BLOCKED-05]) |
| **前端 queueApi 客户端** | `src/api-client/queue.ts` | 5 必需端点 + 3 可选端点 (fetchTasks/cancelTask/retryTask/pauseTask/batchPause/deleteCompleted/getTask) + URLSearchParams 多值序列化 + validateFetchParams 客户端预校验 | ✅ 已实现 (骨架 [NOW] / 真实调用 [BLOCKED-05]) |
| **前端 useQueueData / useQueueActions Hook** | `src/hooks/{useQueueData,useQueueActions}.ts` | 数据挂载 + 乐观更新 (cancel/retry/pause/batchPause) + rollback + snapshot 模式 (INV-003 < 16ms) | ✅ 已实现 |
| **前端 Validators** | `src/shared/validators/{task,taskStateMachine,queueView,queueSort,queueBatch,queueInvariants}.ts` | 6 校验器：isValidTaskStatus/canTransition/deriveQueueViewState/sortTasks/countBatchable/verifyQueueInvariants (DEV 模式) | ✅ 已实现 (7 invariants) |
| **前端 types/task** | `src/shared/types/task.ts` | Task / TaskStatus 联合类型 (7 状态: pending/running/paused/completed/failed/cancelled/cancelling) + TaskPriority 4 级别 + 占位声明（05 实施后 import 替换） | ✅ 已实现 |
| **前端 BottomPanelContent 集成** | `src/components/layout/BottomPanelContent.tsx` | 1 行替换 — `<QueuePlaceholder />` → `<BottomPanelQueueView />` | ✅ 已实现 (1 行修改) |
| **前端 StatusBar 联动** | `src/components/layout/StatusBar.tsx` | 「📋 N 任务」按钮 + handleOpenQueue 联动 (toggleBottomPanel + setActiveBottomPanelTab('queue') 同 15 S3 模式) | ✅ 已实现 (5-10 行) |
| **tsconfig.json paths 同步** | `tsconfig.json` | 4 alias 全部声明 (@, @shared, @api-client, @stores) + 与 `vite.config.ts` alias 4 个完全同步 (F1 修复) | ✅ 已修复 (DRIFT 0 严重) |

> **变更范围**: 29 个新文件（8 组件 + 3 状态组件 + 2 store + 1 hook SSE + 1 hook Actions + 1 hook Data + 1 api-client + 6 validators + 1 types + 5 测试文件 + 1 tsconfig.json 配置） + 2 个修改文件（BottomPanelContent 1 行 + StatusBar 增量联动） + 1 状态卡联动。**批次 A 完成度**: 20/20 [NOW] 任务（2-3h）+ 76 测试新增 (13 组件有 __tests__/ 配套) + queueBatch.test.ts 4/4 复活。**批次 B [BLOCKED-05]**: 4 任务 (1-2h) 硬阻塞等 05-task-queue Accept（联调/SSE 真实连接/E2E/性能 P95<500ms）。**Review 4.27/5.0 APPROVE**（fix-task commit 93b7268, 2026-07-13 04:52:11 +0800, 16 文件 / 5289+/32-）：L1 编译门 49 errors → 0 errors (F1 tsconfig 同步触发 37 个下游错误归零) + 938/987 tests passed (queueBatch 4/4 复活) + 0 严重 DRIFT + 3 轻微 finding (F1 batchCancel 终态 / F2 deleteCompleted 回滚 / F3 SSE 指示器定位) + 4 评审门禁全 PASS。**复用模式**: 12 既有 sse-bridge (10s 断线检测 + 自动重连) + 15 已有 Zustand persist (amh-problems-filter → amh-queue-filter) + 15 已有 StatusBar 联动 (S3 模式) + 10 已有 BottomPanel 容器 + panelStore 强类型 + 11 协调规范 (5 Tab 共享 UI 规范)。**契约零回流**: 100% 字面消费 05 `/api/tasks/*` 端点（5 必需 + 3 可选）+ 8 SSE 事件（camelCase + snake_case 兼容）— 05 Accept 后 16 实施零回流。**已修复 DRIFT (commit 93b7268)**: (1) tsconfig.json paths 补充 2 alias (@stores/* + @api-client/*) 触发 37 个下游错误归零; (2) 11 处 noUnusedLocals 清理; (3) queueBatch.ts L14 添加 cancelling 字段 (BatchCounts 类型扩展); (4) BottomPanelQueueView L67/69/159 selectTasks 类型修正。**已知 P1 finding (Reviewer)**: F1 useQueueActions.batchCancel 终态清理 (SSE 推送 cancelled 后未自动清理 — 留待 M7-T1 联调观察) / F2 deleteCompleted 回滚用 batchUpdate 触发 TASKS_MAX 截断检查 (文档化不修复) / F3 SSE 指示器 absolute 定位 (P1 polish 阶段调整)。详见 [modules/16-bottom-panel-queue.md](modules/16-bottom-panel-queue.md)（本次 DOC SYNC #2 追加 §12 实施状态段）+ [acceptance-scorecard-2026-07-12-fix.md](../archive/done/16-bottom-panel-queue/acceptance-scorecard-2026-07-12-fix.md)。

#### 19-source-health-monitor 新增模块（📐 Plan Approved，DOC SYNC #1 完成 2026-07-11）

10 个日志源通道（AXUM / SCANNER / DB / ASSET / PLUGIN / AIGC / HTTP / DIAGNOSTIC / SSE / WORKBENCH）的实时健康度监控 + 启动联通测试 + 异常双重反馈 + 18-diagnostic 路径复数化迁移。

**API 端点**（[design.md §6.3](../archive/done/19-source-health-monitor/design.md)）：
- `GET /api/diagnostics/connectivity`（🆕 19 新增，启动联通测试）
- `GET /api/diagnostics/issues`（从 `/api/diagnostic/issues` 改名，1 release 301 重定向）
- `DELETE /api/diagnostics/issues`（同名改名）
- `DELETE /api/diagnostics/issues/{id}`（同名改名）
- `GET /api/diagnostics/export`（同名改名）

**关键设计**（[ADR-27](adr.md#adr-27) 决策）：
- **被动轮询 + 现有事件聚合**（不新增 SSE 事件）
- 启动 1s 内主动调 `GET /api/diagnostics/connectivity` → LogFilterBar 10 source 圆点显示
- 运行时通过 `useLogStream` 聚合 `lastSeenBySource` → `useSourceHealth` 5s 周期扫描
- 沉寂 → `SourceHealthBanner` 提示 + `emitDiagnosticIssue` 写 diagnostic 日志

**数据流**：
```
应用启动 → 10 service init → service_registry.readiness_report() 缓存
  → t=0s 前端渲染 LogFilterBar（10 按钮，灰点初态）
  → t=1s useSourceHealth → GET /api/diagnostics/connectivity → 圆点显示
持续 logs:log CustomEvent → lastSeenBySource 更新 → 5s 扫描 → 状态切换
```

**模块新增**：
| 模块 | 目录 | 职责 | 状态 |
|------|------|------|:---:|
| **后端 models/connectivity** | `src-tauri/src/models/connectivity.rs` | ConnectivityReport / SourceReadiness / ReadinessStatus struct | 📐 Plan |
| **后端 services/source_health** | `src-tauri/src/services/source_health.rs` | 10 source readiness 检测逻辑 | 📐 Plan |
| **后端 api/diagnostic** | `src-tauri/src/api/diagnostic.rs` | `connectivity()` handler（追加） + 4 路由字符串改复数 + 单数旧路径 301 重定向（M1 迁移） | 📐 Plan |
| **前端 hooks/useSourceHealth** | `src/hooks/useSourceHealth.ts` | 活跃度 + 联通整合 hook（5s timer + 1s 启动联通 + 60s emit 幂等） | 📐 Plan |
| **前端 components/shared** | `SourceHealthDot.tsx` + `SourceHealthTooltip.tsx` | 2×2 圆点组件 + hover tooltip | 📐 Plan |
| **前端 components/bottom-panel/logs** | `SourceHealthBanner.tsx` | 异常提示条（折叠/展开） | 📐 Plan |
| **前端 shared/api-client** | `diagnosticsApi` (复数) | 5 方法集中化 client | 📐 Plan |
| **前端 shared/stores** | `settingsStore` +3 字段 | thresholdMs / checkIntervalMs / diagCooldownMs | 📐 Plan |
| **前端 shared/module-registry** | `DIAGNOSTIC_HEALTH_CONTRIBUTION` | ModuleConfigContribution 协议接入 SystemSettingsPage | 📐 Plan |
| **前端 shared/types** | `sourceHealth.ts` + `sourceHealthConfig.ts` + `connectivity.ts` | SourceHealth / SourceHealthConfigFields / ConnectivityResponse 类型 | 📐 Plan |

**关键数据**：[design.md §6](../archive/done/19-source-health-monitor/design.md) D1-D8 决策 + 29 任务 / 6 🔴RED + M1-M5 迁移策略 + 22 contract test + 3 P0 E2E（启动联通/沉寂检测/阈值实时生效）。详见 [19-source-health-monitor](../archive/done/19-source-health-monitor/)。

#### BottomPanel 5-Tab 进度（11-bottom-panel-shared 协调 — 2026-07-10 DOC SYNC #2 更新）

> **DOC SYNC #2 合并更新**（12 + 18 实施 + Review 完成，从 Plan → Implement → Review → APPROVE）

| Tab | Change | 阶段 | 数据源 | 状态 |
|-----|--------|------|--------|:----:|
| **Logs** | 12-bottom-panel-logs | Implement → Review → **APPROVE 4.43/5.0** | `/api/logs/*` + SSE `/api/logs/stream` | 🟢 已实现 |
| **Problems** | 15-bottom-panel-problems | Implement → Review → **APPROVE 4.34/5.0**（2026-07-12）| `/api/diagnostics/*` 4 端点（18 提供）| 🟢 已实现 |
| **Output** | 14-bottom-panel-output | ⏸️ Proposal 暂缓（PoC 接入方 + SSE 决策） | 待定 | ⏸️ 暂缓 |
| **Queue** | 16-bottom-panel-queue | **📦 Phase 9 Archive** | 05 提供 | 🟢 已实现 (批次 A, Review 4.27/5.0 APPROVE, 2026-07-12, 批次 B 4 任务 [BLOCKED-05] 等 05 Accept) |
| **Terminal** | 13-bottom-panel-terminal | ⏸️ Proposal 暂缓（PoC + 沙箱严格度） | 待定 | ⏸️ 暂缓 |

**关键路径（DOC SYNC #2 后 v3.0.0-alpha.27）**: 12 + 18 + 15 + **16 批次 A** 全 Review APPROVE → 18 emit 公共 API 已就位（15/02/05/09 集成消费）→ 15 ProblemsView 已消费 18 端点（**消费方零回流** + 2 P1 finding 不阻断）→ **16 批次 A Implement + Review 4.27/5.0（commit 93b7268, L1 编译门 49→0 errors + tsconfig.json paths 同步 F1 修复, 76 测试新增 + queueBatch 4/4 复活）→ 16 批次 B 4 任务 [BLOCKED-05] 等 05 Accept**（联调 / SSE 真实连接 / E2E / 性能 P95<500ms）。

#### 03-default-asset-mount 新增模块（ADDITIVE 增量，✅ 已完成）

| 模块 | 目录 | 职责 | 状态 |
|------|------|------|:------:|
| **db/migrations/012** | `src-tauri/src/db/migrations/012_default_mount.sql` | `ALTER TABLE storage_mounts ADD COLUMN is_default` + `CREATE UNIQUE INDEX base_path` | 🟢 已实现 |
| **db/migrations/013** | `src-tauri/src/db/migrations/013_default_mount.sql` | 补充迁移（幂等创建默认挂载点数据） | 🟢 已实现 |
| **models/storage_mount** | `src-tauri/src/models/storage_mount.rs` | StorageMountRow/Detail 追加 `is_default: bool` | 🟢 已实现 |
| **config** | `src-tauri/src/config.rs` | `AppConfig::default_assets_dir()` — 读取 `DEFAULT_ASSETS_DIR` 环境变量 | 🟢 已实现 |
| **lib.rs 启动钩子** | `src-tauri/src/lib.rs` | `init_default_mount()` — 步骤 4.5（migration 后、plugin scan 前），幂等创建默认挂载点 | 🟢 已实现 |
| **api/storage_mounts** | `src-tauri/src/api/storage_mounts.rs` | `delete_mount` 加 `is_default` 检查 → 403 保护 | 🟢 已实现 |
| **前端 MountCard** | `src/components/assets/MountCard.tsx` | `is_default` badge + 条件隐藏删除按钮 | 🟢 已实现 |
| **前端 types** | `src/shared/types/asset.ts` | `StorageMountDetail` 追加 `is_default: boolean` | 🟢 已实现 |

> **变更范围**: 9 个文件（2 新增 migration + 7 修改），方案 A（内联迁移 — 最小侵入）。父变更: 02-asset-management ✅。Review 4.43/5.0 B级。后端 52 tests + 前端 45 tests pass。

**前端共享模块实现**：

| 模块 | 目录 | 职责 | 状态 |
|------|------|------|:------:|
| **api-client** | `src/shared/api-client.ts` | ApiClient 门面（get/post/put/patch/delete + EventSource） | 🟢 已实现 |
| **events** | `src/shared/events.ts` | EventBus（SSE → CustomEvent 分发，含 EventSource 管理器） | 🟢 已实现 |
| **sse-bridge** | `src/shared/sse-bridge.ts` | SSE EventSource 桥接（扫描进度/事件流，自动重连） | 🟢 已实现（02） |
| **types** | `src/shared/types/` | common.ts（ApiResponse）+ plugin.ts（PluginInfo/PluginManifest）+ asset.ts（Asset/AssetDetail/AigcMeta/StorageMount 前端 DTO） | 🟢 已实现 |
| **stores** | `src/shared/stores/` | layoutStore（侧边栏）+ pluginStore（插件列表/菜单）+ assetStore（资产列表/选中/筛选 Zustand 5） | 🟢 已实现 |
| **hooks** | `src/shared/hooks/` | useHealth（健康检查）+ usePlugin（插件管理）+ useAssets（资产列表+筛选）+ useAssetDetail（资产详情）+ useScanProgress（SSE 扫描进度） | 🟢 已实现 |
| **components/assets** | `src/components/assets/` | 16 个组件：AssetGrid/AssetList/AssetCard/AssetLightbox/AssetToolbar/BatchToolbar/BatchDeleteDialog/SearchBar/FilterBar/SortSelector/FavoriteButton/MediaRenderer/MetadataSidebar/LoadingSkeleton/EmptyState/ErrorState | 🟢 已实现（02） |
| **components/plugins** | `src/components/plugins/` | PluginManager.tsx（插件管理面板）+ PluginOutlet.tsx（动态路由出口+Error Boundary） | 🟢 已实现 |
| **support/feedback** | `src/support/feedback.ts` | FeedbackIncident / FeedbackBundle 类型 + 环形缓冲（FIFO max 20）+ 去重 Map（max 50, 3s 窗口）+ build/serialize 诊断包 | 🟢 已实现（07-diagnostic-feedback） |
| **support/feedbackNotifier** | `src/support/feedbackNotifier.ts` | 错误归一化（网络/超时/HTTP 三类）+ reportApiError / reportReactError / reportUnhandledRejection + installGlobalErrorCapture + toast 通知 | 🟢 已实现（07-diagnostic-feedback） |
| **components/ErrorBoundary** | `src/components/ErrorBoundary.tsx` | React Class Component ErrorBoundary + ErrorFallback（路由级）+ GlobalErrorFallback（全局兜底）+ "复制诊断"/"重试"按钮 | 🟢 已实现（07-diagnostic-feedback） |

> **架构决策**: Axum HTTP server 运行于 `127.0.0.1:18080`，与 Tauri 进程共享 Tokio runtime（ADR-002）。前端通过 `ApiClient`（fetch 门面）统一调用，不依赖 Tauri IPC。启动流程（9 步：tracing → config → pool → migrate → PluginRegistry scan → AppState → Axum Router → bind → Tauri 窗口）参见 [lib.rs](../src-tauri/src/lib.rs) 实现。

---

## 2. Agent 层

> **决策依据**: ADR-018 采用 DeepAgents 作为 Agent 框架。  
> **参考来源**: [REASONIX 综合集成报告](references/REASONIX/comprehensive-integration-report.md) §3

AIGC Media Hub v3 引入 AI Agent 能力，让用户通过自然语言与资产管理、任务提交、标签操作、插件调用进行交互。Agent 层是平台核心与 AI 对话之间的桥梁，设计上遵循"主 Agent 协调 + 插件专属 SubAgent"的两级架构。

### 2.1 主 Agent + SubAgent 两级架构

```
┌─────────────────────────────────────────────────────────────────┐
│                    Main Orchestrator Agent                       │
│  system_prompt: "你是AIGC Media Hub的主协调助手..."                │
│  tools: [asset_query, task_submit, tag_manage, plugin_invoke]     │
│  subagents: [drama_agent, video_agent, comfyui_agent, ...]       │
│  backend: FilesystemBackend(root_dir=".", virtual_mode=true)      │
│  checkpointer: SqliteSaver(conn)  ← 复用项目的 SQLite             │
└──────────────────────────┬──────────────────────────────────────┘
                           │ task tool 委派
           ┌───────────────┼───────────────┬───────────────────┐
           ▼               ▼               ▼                   ▼
    ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌──────────────┐
    │ drama_agent │ │video_agent  │ │comfyui_agent│ │ bug-triage   │
    │ (SubAgent)  │ │ (SubAgent)  │ │ (SubAgent)  │ │ (Bug Triage) │
    │             │ │             │ │             │ │              │
    │ 剧本创作     │ │ 视频编辑     │ │ ComfyUI     │ │ 诊断包解析   │
    │ 角色管理     │ │ 时间线操作   │ │ 工作流管理   │ │ 复现 + 截图  │
    │ 分镜策划     │ │ 转场特效     │ │ LoRA训练    │ │ 根因分析     │
    └─────────────┘ └─────────────┘ └─────────────┘ └──────────────┘
```

**核心设计**:

| 层级 | 职责 | 框架/组件 |
|------|------|-----------|
| **Main Orchestrator Agent** | 协调助手：接收用户意图，通过 tool 调用分发到资产查询/任务提交/标签管理/插件调用 | DeepAgents `create_deep_agent()` |
| **SubAgent** | 插件专属 Agent：每个 AIGC 插件可声明自己的 Agent 配置，上下文隔离，独立运行 | DeepAgents SubAgent 模式 |
| **Checkpointer** | 会话持久化：保存 Agent 对话状态，支持中断恢复 | `SqliteSaver`，复用项目已有 SQLite |
| **FilesystemBackend** | 文件访问沙箱：控制 Agent 可读写的目录范围，实现插件间文件隔离 | `virtual_mode=true` |

### 2.2 与现有插件体系的融合

Agent 体系不是独立于插件体系的新系统，而是对现有插件体系的**能力扩展**：

```
现有: PluginRegistry → manifest.json → 插件入口(React组件) → @shared/ API调用
新增: PluginRegistry → AgentConfig → create_deep_agent(subagent=plugin_agent)
      → 插件内通过 @shared/agent.ts 与主 Agent 对话
```

**插件 manifest 扩展** — `agent_config` 字段：

```json
{
  "agent_config": {
    "enabled": true,
    "system_prompt": "你是剧本创作助手...",
    "skills": ["./plugins/drama-bench/skills/"],
    "tools": ["asset_query", "tag_manage", "task_submit"],
    "permissions": {
      "allow": ["/workspace/drama-bench/**"],
      "deny": ["/workspace/other-plugins/**"]
    }
  }
}
```

> **说明**: `agent_config` 是对 [manifest-schema.json](contracts/manifest-schema.json) 的扩展。插件声明自己的 Agent 后，PluginRegistry 在注册插件时同步创建对应的 SubAgent 实例。插件前端通过 `@shared/agent.ts` 与自己的 SubAgent 通信。

### 2.3 Agent 通信层设计

```
┌──────────────────────────────────────────────────────────────────┐
│                      Rust Backend                                │
│                                                                  │
│  PluginRegistry ──→ AgentManager (新增)                          │
│    ├── register_agent(plugin_id, config)                         │
│    ├── get_agent(plugin_id) → DeepAgent instance                 │
│    ├── send_message(plugin_id, content)                          │
│    └── stream_events(plugin_id) → SSE stream                     │
│                                                                  │
│  AgentManager                                                    │
│    ├── 管理 DeepAgents 实例生命周期                               │
│    ├── 通过 broadcast channel 推送事件到前端                      │
│    └── 复用已有 SqlitePool 做 Checkpoint 持久化                   │
└──────────────────────────────────────────────────────────────────┘
         │                                      │
    Tauri invoke                             SSE stream
         │                                      │
┌────────┴──────────────────────────────────────┴──────────────────┐
│                      Frontend                                    │
│                                                                  │
│  @shared/agent.ts (新增)                                         │
│    ├── invoke('send_message', { pluginId, content })             │
│    ├── subscribe(pluginId, onEvent) → EventSource               │
│    └── useAgent(pluginId) → { messages, send, isStreaming }      │
│                                                                  │
│  事件流: agent:thinking → agent:text → agent:tool_call            │
│         → agent:tool_result → agent:turn_done                     │
└──────────────────────────────────────────────────────────────────┘
```

**通信路径**:

| 方向 | 方式 | 说明 |
|------|------|------|
| 前端 → Agent | Tauri `invoke('send_message', ...)` | 发送用户消息到指定插件的 SubAgent |
| Agent → 前端 | SSE stream (EventSource) | 实时推送 thinking/text/tool_call/tool_result/turn_done 事件 |
| Agent 内部 | Python sidecar 进程 | DeepAgents 在独立 Python 进程中运行，通过 HTTP localhost + SSE 与 Rust 后端通信 |
| Agent ↔ 数据库 | SQLite (SqliteSaver) | 复用项目已有的 SQLite 连接池做 Checkpoint 持久化 |

### 2.4 关键决策

| ADR | 决策 | 说明 |
|-----|------|------|
| **ADR-018** | 采用 DeepAgents 作为 Agent 框架 | `create_deep_agent()` + SubAgent 模式；替代方案为自研 Agent 循环（如 REASONIX）或 LangGraph 手工搭建；理由：上下文隔离、Skills 渐进加载、Checkpoint 持久化开箱即用 |
| — | Python sidecar 通信方案 | DeepAgents 运行在独立 Python 进程，通过 HTTP localhost + SSE 与 Rust 后端通信；替代方案为 Rust FFI（PyO3），评估中 |

### 2.5 CodeBuddy Agent 清单（`.codebuddy/agents/`）

> **实施状态**: 🟢 已实施（07-diagnostic-feedback 阶段新增 bug-triage）

| Agent | 文件 | 职责 | 流水线 | 状态 |
|-------|------|------|--------|:--:|
| **implementer** | `implementer.md` | 代码实现：按 tasks.md 逐任务执行 TDD 循环 | implement → verify → report | 🟢 |
| **planner** | `planner.md` | 方案设计：proposal → spec → contract → design → tasks | plan → contracts → design → tasks | 🟢 |
| **reviewer** | `reviewer.md` | 代码审查：implementer 量化汇报 + contracts/ 对齐验证 | review → acceptance-scorecard | 🟢 |
| **doc-updater** | `doc-updater.md` | 文档同步：DOC SYNC 协议 + Cockpit 维护 + prototypes/回流 + archive/维护 + 索引重建 | update → verify → completion-report | 🟢 |
| **bug-triage** | `bug-triage.md` | Bug 诊断：诊断包解析 → 编号 → 复现 → 截图 → 根因分析 → 结构化报告 | 5 步流水线（diagnostic/bugs/ 目录） | 🟢 |

> **AGENTS.md**: 项目根目录 `AGENTS.md` 注册所有 agent 的委派场景和不可委派边界。

---

## 3. UI 布局

> **决策依据**: ADR-019 参考 REASONIX 7 分区方案；ADR-020 状态管理 5 Store 拆分；ADR-021 OKLCH 暗色优先 + 工业克制风格。  
> **参考来源**: [REASONIX 综合集成报告](references/REASONIX/comprehensive-integration-report.md) §4  
> **实施状态**: 00-base-prepare 已完成（2026-07-06），当前为简化的 AppShell 布局（TitleBar + Sidebar + 主内容区 + StatusBar），7 分区方案将在 01-scaffold-foundation 阶段逐步演进。

AIGC Media Hub 的 UI 布局借鉴 REASONIX 的分区方法论与设计 Token 体系，适配 AIGC 资产管理场景。核心原则：**分区独立订阅、暗色优先、工业克制、内联交互**。

### 3.0 当前实施状态（00-base-prepare 交付 → 10-app-shell 实现完成 + C11/C12/C13/C14/C15 5 批增量）

> **10-app-shell**: ✅ Implement 完成（215/216 测试通过，TSC 0 errors；C14 增量后再 +42 contract test）。当前 AppShell 已升级为 VS Code/Trae 风格的 Workbench 容器（ActivityBar → Sidebar → TabBar → WorkbenchArea → RightPanel / BottomPanel）。**5 批增量**详见 §3.0a（基础架构） + §3.0b（AppConfig 中心） + §3.0c（C14 DnD 体验 vscode 化） + §3.0d（C15 Workbench 布局 4 个回归 Bug 修复）。

```
当前 src/ 实际结构:
src/
├── main.tsx              — ThemeProvider + BrowserRouter 入口
├── App.tsx               — React Router 路由表（9 个页面 + AppShell 布局壳 + 404 专用页面）
├── index.css             — Tailwind v4 + @theme 深色色板（slate-950/900）+ green-500 CTA
├── components/
│   ├── layout/
│   │   ├── AppShell.tsx   — 四区布局：TitleBar + Sidebar + <Outlet/> + StatusBar（10-app-shell 将重构为 DesktopShell/MobileShell 切换）
│   │   ├── TitleBar.tsx   — 顶栏（应用标题 + 窗口控制预留）
│   │   ├── Sidebar.tsx    — 侧边栏导航（Home/Assets/AIServices/Tasks/Tags/Plugins/Diagnostic）
│   │   └── StatusBar.tsx  — 底栏状态占位
│   └── ui/ (16 个)        — shadcn/ui 组件封装（button/card/dialog/input/select/sheet/skeleton/table/tabs/toast/tooltip 等）
└── pages/ (9 个)
    ├── HomePage.tsx            — 首页占位
    ├── AssetsPage.tsx          — 资产管理占位
    ├── AIServicesPage.tsx      — AI 服务占位
    ├── TasksPage.tsx           — 任务队列占位
    ├── TagsPage.tsx            — 标签系统占位
    ├── PluginsPage.tsx         — 插件管理占位
    ├── PluginPage.tsx          — 插件动态路由页面（01-scaffold-foundation）
    ├── DiagnosticTestPage.tsx  — 诊断测试页面（07-diagnostic-feedback，7 个测试场景 + ErrorBoundary 隔离区 + 诊断缓冲）
    └── NotFoundPage.tsx        — 404 页面（FileQuestion 图标 + "页面未找到" + "返回首页"按钮，替代 Navigate 重定向）

设计 Token（当前）:
  - 深色主题：Tailwind v4 @theme 变量，slate-950 背景 + slate-900 面板 + green-500 CTA
  - 字体：Fira Code (monospace) + Fira Sans (sans-serif)
  - UI 原语：@base-ui/react（非 Radix UI）
  - 图标：lucide-react

src-tauri/:
  - main.rs + lib.rs + Cargo.toml（Tauri v2 模板，零业务 Rust 代码）
```

### 3.0a Workbench App Shell（10-app-shell — ✅ 实现完成，215/216 测试通过）

10-app-shell 实现了 VS Code/Trae 风格的盒型 Workbench 布局，统一所有业务模块的容器。以下是实现后的架构描述：

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ TitleBar                                                  [搜索] [命令面板]   │
├────┬──────────┬──────────────────────────────┬────────────┬──────────────────┤
│Act │ Sidebar  │   WorkbenchTabBar            │ RightPanel │                  │
│Bar │ (260px)  │ [资产管理] [AI服务] [任务]    │ (可选260px)│                  │
│    │          ├──────────────────────────────┤            │                  │
│48px│┌────────┐│                              │ 元数据/属性 │                  │
│    ││Explorer││   WorkbenchArea              │ /标签      │                  │
│    ││ Filter ││   ┌──────────────────────┐   │            │                  │
│    ││        ││   │ SplitRoot (递归分屏)  │   │            │                  │
│    ││        ││   │  ┌────────┐┌───────┐ │   │            │                  │
│    ││        ││   │  │TabPane ││TabPane│ │   │            │                  │
│    ││        ││   │  │(资产)  ││(AI)   │ │   │            │                  │
│    ││        ││   │  └────────┘└───────┘ │   │            │                  │
│    │└────────┘│   └──────────────────────┘   │            │                  │
│    │          │                              │            │                  │
├────┴──────────┴──────────────────────────────┴────────────┴──────────────────┤
│ BottomPanel (可折叠 200px)                                       [∧ 折叠]     │
│ [日志] [终端] [输出] [问题] [队列]                                              │
├──────────────────────────────────────────────────────────────────────────────┤
│ StatusBar  🟢 已连接 │ 资产 1,247 │ 任务 2/5 │ 模型 │ v3.0.0-alpha            │
└──────────────────────────────────────────────────────────────────────────────┘
```

**核心设计要素**:

| 区域 | 宽度 | 组件 | 职责 |
|------|------|------|------|
| **ActivityBar** | 48px | `ActivityBar.tsx` | 左侧图标栏，模块切换入口，点击展开 Sidebar |
| **Sidebar** | 260px (可拖拽) | `Sidebar.tsx` + `SidebarHeader/TabBar/Content` | 模块专属侧边栏（Explorer/Filter 等多 Tab） |
| **WorkbenchTabBar** | 全宽 | `WorkbenchTabBar.tsx` | 顶部模块 Tab 栏，支持关闭/右键菜单/拖拽 |
| **WorkbenchArea** | flex-1 | `WorkbenchArea.tsx` → `SplitRoot` → `TabPane` | 递归分屏容器，多模块并行渲染 |
| **RightPanel** | 260px (可选) | `RightPanel.tsx` | 右侧辅助抽屉（元数据/属性/标签） |
| **BottomPanel** | 200px (可折叠) | `BottomPanel.tsx` | 底部面板（日志/终端/输出/问题/队列） |
| **StatusBar** | 全宽 28px | `StatusBar.tsx` | 连接状态、资产计数、任务计数、版本号 |

**状态管理（4 Store 拆分 + 已有 Store 共存）**:

| Store | 职责 | 实现 |
|-------|------|------|
| `layoutStore`（扩展） | 纯几何状态（宽度/高度/折叠/响应式断点）+ `isMobile`/`isTablet` 标志 | 已有扩展，含 `setResponsive(width)` action |
| `workbenchStore` | Tab 打开/关闭/移动/分屏（递归 SplitNode 树，~625 行） | 新增，含 DnD 状态（`draggingTab`/`dropZone`） |
| `panelStore` | 各面板内 Tab 切换状态（Sidebar/RightPanel/BottomPanel） | 新增 |
| `moduleRegistryStore` | 模块注册表（`Map<string, ModuleDef>`） | 新增，含 `registerModule`/`unregisterModule` |

> **注**: `assetStore`、`pluginStore` 等业务 Store 与上述 4 Store 并存，各自独立。

**模块注册协议（ModuleDef）**:

业务模块通过 `moduleRegistryStore.registerModule()` 接入 Workbench：
- `id`: 唯一标识（如 `"assets"`, `"ai-services"`）
- `name`: 显示名称（如 "资产管理"）
- `icon`: Lucide 图标名（字符串，ActivityBar/Tab 中使用）
- `order?`: 排序权重（越小越靠前，默认 999）
- `component`: 主视图组件
- `sidebarTabs?`: Sidebar 内注册的 Tab 组（`{ id, label, icon, component }[]`）
- `rightPanelComponent?`: 右侧辅助面板组件（可选）

> 📘 **接入标准**: 下游模块接入前必须阅读 [模块接入标准 v1.2](standards/module-integration.md)（A/B/C 三级标准 + ModuleDef 注册规范 + 命名约定 + 验证清单）。

**与 02-asset-management 的嵌入关系**:
- `AssetsPage` → `AssetsModuleView`（Workbench 中的模块 Tab）
- `AssetSidebar`（MountTree/Filter） → Sidebar 抽屉中的 `sidebarTabs`
- `Gallery` → `ModuleViewRenderer` 渲染的 `AssetsModuleView` 主体
- `Lightbox` → 在 `AssetsModuleView` 内部以全屏遮罩打开

**分屏机制**:
- 递归 `SplitNode` 树（`LeafNode | SplitBranch`），支持 `row`/`column` 方向任意嵌套
- 原生 HTML5 DnD + 九宫格落点（`computeDropZone` 算法，`src/shared/utils/dropZone.ts`）
- 最小 Leaf 宽度 300px / 高度 200px 约束
- 通过 `SplitRoot` 组件递归渲染，每个 Leaf 渲染为 `TabPane`（含本地 TabBar + `ModuleViewRenderer`）

**响应式**:
- 桌面 (≥1024px): 完整 Workbench（`DesktopShell`）
- 平板 (768~1023px): Sidebar 默认折叠，RightPanel 关闭
- 移动 (<768px): `MobileShell` 汉堡菜单 + 全屏页面栈，禁用分屏/拖拽
- 实现：`useResponsive()` hook + `matchMedia` + `layoutStore.setResponsive()`

**Workbench 组件树（实际实现）**:
```
AppShell.tsx
├── useResponsive() + useWorkbenchShortcuts()
├── isMobile ? MobileShell : DesktopShell
│
DesktopShell.tsx
├── TitleBar.tsx (重构 — 搜索/命令面板入口)
├── ActivityBar.tsx (48px, 模块图标栏)
├── Sidebar.tsx (重构 — 抽屉容器，含 SidebarHeader/TabBar/Content)
├── ResizeHandle (V — Sidebar 宽度拖拽)
├── WorkbenchTabBar.tsx (Tab 标签栏，DnD + 右键 ContextMenu)
├── WorkbenchArea.tsx (条件: root空→WelcomePanel / SplitRoot)
│   ├── WelcomePanel.tsx (快捷入口卡片)
│   ├── SplitRoot.tsx (递归渲染 SplitNode 树)
│   │   └── TabPane.tsx (Leaf 区域 + 本地 TabBar)
│   │       └── ModuleViewRenderer.tsx (React.lazy + Suspense + ErrorBoundary)
│   └── DropZoneOverlay.tsx (DnD 九宫格覆盖层)
├── RightPanel.tsx (可选 260px)
├── BottomPanel.tsx (可折叠 200px, BottomPanelTabBar + Content)
└── StatusBar.tsx (扩展 — 面板展开按钮)
```

**关键数据**:
- 10-app-shell change 目录: `docs/archive/done/10-app-shell/`
- 工件: spec.md ✅ + contracts/ (domain-models.md + events.md) ✅ + design.md ✅ + tasks.md ✅ (25 任务 / 7 Phase / ~59h)
- 原型: 6 个（workbench / tab-dragging / module-embedding / bottom-panel / side-effects / README）
- 实际新增/修改: 23 个组件 + 4 Store + 3 hooks + 3 类型文件 + 2 utils + 14 测试文件
- 测试: 215/216 通过（1 预存失败），TSC 0 errors
- 关键修复: Zustand v5 默认 equality `Object.is` → selector 需 `useShallow` 包装

### 3.0b AppConfig 中心（10-app-shell — 增量 C12/C13，2026-07-07 完成）

> 增量批次在 §3.0a Workbench 之上追加**应用配置中心**（5th Store + 系统设置页 + 业务模块贡献协议）。原 4 Store 全部保留。

```
                        ┌─────────────────────────────────────────────┐
                        │             ActivityBar (底部齿轮)            │
                        │         ↓ click → openModule('system-settings')
                        │                                             │
                        │  ┌──────────────────────────────────────┐  │
                        │  │  SystemSettingsPage (Workbench 模块)   │  │
                        │  │  ───────────────────────────────────── │  │
                        │  │  左侧 5 分类导航                       │  │
                        │  │  (外观/工作台/编辑器/扩展/关于)         │  │
                        │  │  右侧设置项列表 + 顶部搜索框            │  │
                        │  └──────────────────┬─────────────────────┘  │
                        │                     │ setSetting(id, value) │
                        │                     ▼                         │
                        │  ┌──────────────────────────────────────┐  │
                        │  │         useAppConfigStore (Zustand 5)   │  │
                        │  │  ───────────────────────────────────── │  │
                        │  │  ui.theme / ui.diagnosticModuleEnabled │  │
                        │  │  workbench.sidebarWidth / bottomPanelHeight / mobileBreakpoint  │
                        │  │  editor.fontSize                       │  │
                        │  │  contributions: ModuleConfigContribution[] │  │
                        │  │  + persist middleware                  │  │
                        │  │    → localStorage 'aigc-app-config-v1' │  │
                        │  │  + storage 事件 (跨 tab 同步)          │  │
                        │  └──────────────────┬─────────────────────┘  │
                        │                     │                         │
                        │  ┌──────────────────┴─────────────────────┐  │
                        │  │        业务模块 (02/04/05/09...)        │  │
                        │  │  通过 registerContribution(c) 贡献      │  │
                        │  │  自己的设置项 (e.g. ai.timeout)         │  │
                        │  │  通过 subscribeSetting(id, cb) 订阅变更 │  │
                        │  └─────────────────────────────────────────┘  │
                        └─────────────────────────────────────────────┘
```

**职责边界（铁律 — INV-SET-02）**:

| 主体 | 拥有 | 可做 | 不可做 |
|------|------|------|--------|
| **10-app-shell（容器）** | `useAppConfigStore.ui.*` / `workbench.*` / `editor.*` 字段 | 暴露 setter / 定义 SystemSettingsPage / 定义 ModuleConfigContribution 协议 | 业务模块私有配置（直接写在 useAppConfigStore.ui.*）|
| **业务模块** | `useAppConfigStore.contributions` 数组中自己的条目 | 通过 `registerContribution` 贡献设置项 / 订阅自身字段 | 直接调用 `setUiTheme` / `setDiagnosticEnabled` 等容器 setter |
| **SystemSettingsPage** | — | 读取 `contributions` 渲染所有贡献字段 | 硬编码任何业务模块的字段 |

**ModuleConfigContribution 协议**（`standards/module-integration.md` §4）:

```typescript
interface ModuleConfigContribution {
  moduleId: string;                  // 与 ModuleDef.id 对齐
  moduleName: string;                // 显示名
  order?: number;                    // 排序（默认 100）
  categories: ConfigCategoryDef[];   // 1+ 类别
}

interface ConfigCategoryDef {
  id: string;                        // 'ai' / 'assets' / 'editor'
  label: string;
  fields: ConfigFieldDef[];          // 字段（switch/select/slider/text/number 5 控件）
}
```

**5 控件契约**: `switch` / `select` / `slider` / `text` / `number` — SystemSettingsPage 自动渲染对应 shadcn/ui 组件（Switch / Select / Slider / Input[type=text] / Input[type=number]）。

**5 分类契约**: `appearance`（主题）/ `workbench`（几何配置）/ `editor`（字号）/ `extensions`（业务模块贡献）/ `about`（版本/链接）。

**持久化与跨标签页同步**:
- Zustand `persist` 中间件 → `localStorage['aigc-app-config-v1']`
- `partialize` 仅持久化 `container` 段（`contributions` 跨 tab 重新注册）
- 监听 `window.storage` 事件，跨 tab 同步（4 边界：正常 / null / 非法 JSON / 不匹配 key）

**事件总线（C13 增量）**:
- `app-config:change`（setSetting 成功）
- `app-config:reset`（resetAll / resetSetting）
- `module-config:contribute`（业务模块 contribute）
- `module-config:uncontribute`（业务模块 unContribute）

**与 §3.0a 4 Store 的关系**:
- `useAppConfigStore` 是**第 5 个 Store**，与 layoutStore / workbenchStore / panelStore / moduleRegistryStore 并列
- `layoutStore` 仍持运行时几何状态（折叠/响应式断点）
- `useAppConfigStore` 持**用户配置意图**（主题/业务模块开关/Workbench 几何配置/业务模块贡献项）
- 两者通过 `workbench:responsive:change` 事件协作（响应式断点切换时合并两侧状态）

**关键数据**（C12/C13 增量）:
- 增量测试: 38 个（SettingItem 7 + SettingsPage 11 + appConfig.persist 7 + E2E scenarios 4 + useAppConfigStore 6 + useModuleConfig 3）
- 全项目测试: 268/268 passed（42 Test Files / 10.07s）
- 增量源文件: 7 个（SettingsPage.tsx + 3 components + appConfigStore.ts + useModuleConfig.ts + codes.ts）
- TSC: 0 errors
- 7 维度复评: 4.857/5.0 A 级 APPROVE（基于 acceptance-scorecard-T28T29T30-2026-07-07.md）
- P0 闭环 P0-1~P0-5: 全部 PASS

### 3.0c C14 DnD 体验 vscode 化（增量 — 2026-07-07）

> 启动原因：用户浏览器验证后反馈「Tab 拖拽吸附体验与 vscode 差距太大」
> 参考实现：D:\workspace\ai-github\vscode\src\vs\workbench\browser\parts\editor\editorDropOverlay.ts
> 增量批次：C14.1 DropOverlay / C14.2 25% 75% 阈值 / C14.3 边缘磁吸 / C14.4 SplitPreview / C14.5 DragGhost

#### 3.0c.1 DropOverlay Portal 模式
- 实现：createPortal(<div data-component="drop-overlay">, document.body)
- 定位：fixed inset:0 z-50 pointer-events-none
- 生命周期：仅在 draggingTab !== null 时挂载，dragend/cancel 时立即卸载
- 事件：dnd:overlay:mount / dnd:overlay:unmount / dnd:split-preview:update
- 与 vscode 对齐：src/vs/workbench/browser/parts/editor/editorDropOverlay.ts

#### 3.0c.2 computeDropZone 阈值参数化
- 默认阈值：DEFAULT_THRESHOLDS = {colLeft:0.25, colRight:0.75, rowTop:0.25, rowBottom:0.75}
- 替代 C13 硬编码 33% 阈值
- 向后兼容：不传 thresholds 参数时使用 DEFAULT_THRESHOLDS
- 自定义场景：通过 props.thresholds 或 localStorage 持久化配置

#### 3.0c.3 SplitPreview 颜色映射
- 边缘 8 zone (left/right/up/down/4 corner) → bg-blue-500/30 + border-blue-500
- 中心 zone (center) → bg-green-500/30 + border-green-500
- denied=true → border-dashed + bg-gray-500/30
- zIndex: 50（与 DropOverlay 父级一致）
- INV-DND-VSC-03 验证

#### 3.0c.4 DragGhost 自定义 div
- 替代 cloneNode 方案
- 样式：border border-primary + rounded-md + shadow-xl + bg-card + opacity 0.85
- 跟手位置：setDragImage 静态限制的兜底（pointermove 中跟手更新）
- DOM 标记：data-component="drag-ghost"（contract test V-DND-GHOST-VISIBLE-01）

#### 3.0c.5 数据流（端到端）
```
useDragTab.onDragStart(tab, e)
  → workbenchStore.setDraggingTab({id, leafId, moduleId})
  → useDragTab.dropOverlayState.visible = true
  → <DropOverlay> 挂载到 document.body
  → <SplitPreview> 接收 targetRect + dropZone 渲染高亮矩形

useDragTab.onDragOver(e, leafId, feasibilityRect)
  → workbenchStore.setDropZone({zone, targetLeafId, denied, targetRect})
  → <SplitPreview> 重新计算 position + color

useDragTab.onDrop(e, leafId, feasibilityRect)
  → splitTab(tabId, leafId, zone) 或 moveTab(tabId, leafId)
  → workbenchStore.setDraggingTab(null)
  → <DropOverlay> 卸载
```

#### 3.0c.6 关键数据（验证证据）
- 42 个 contract test 全过（V-DND-THRESH-01/02/03 + V-DND-GHOST-VISIBLE-01 + V-DND-PREVIEW-COLOR-01 + V-DND-OVERLAY-MOUNT-01）
- 328 个全量 test pass（无回归）
- TSC 0 errors
- 0 严重 DRIFT
- 实施时间：2026-07-07 ~1 天

### 3.0d C15 Workbench 布局 4 个回归 Bug 修复（增量 — 2026-07-09）

> 启动原因：C14 复评通过后用户浏览器验证新发现 4 个 Workbench 布局回归问题（Tab 双行显示 / 拖动分屏中间线抖动 / 二次分屏变黑 / 分屏后 tab 没有 per-pane 分组）。
> 增量批次：C15-1 TabPane per-leaf TabBar 恢复 + C15-2 SplitResizeHandle 拖动无抖动 + C15-3 嵌套 split wrapper 强制 flex 容器 + C15-2 衍生 mousedown 容器解析硬编码兜底移除。
> 关联契约：`archive/done/10-app-shell/contracts/domain-models.md` §C15.1-§C15.4 / `api-contracts.md` §C15.1 / `events.md` §C15.1-§C15.4 / `validation-rules.md` §C15.1-§C15.6。

#### 3.0d.1 TabPane per-leaf TabBar 恢复（修 Bug 1 + Bug 4）

- **核心问题**：C14 引入 DropOverlay 后，WorkbenchTabBar 只在 DesktopShell 顶部挂载 1 次；分屏后多个 Leaf 共享同一个 TabBar 视图，导致 Tab 显示成「双行」且无 per-pane 分组。
- **解决方案**：`TabPane` 内部直接 `import WorkbenchTabBar` 并通过 `leafScope={{ leafId, tabs }}` 渲染该 Leaf 的 tabs；`DesktopShell` 在 `root.type === 'leaf'` 时挂载顶部 global TabBar，split 模式下隐藏避免重复。
- **关键类型**：`WorkbenchTabBar.leafScope?: WorkbenchTabBarScope`（optional prop，**向后兼容**——不传 = 现有全局行为）
- **行为契约**：
  ```typescript
  // WorkbenchTabBar.tsx L42
  if (leafScope) {
    return leafScope.tabs.map(t => ({ ...t, leafId: leafScope.leafId }));
  }
  // L259-269: Plan A + Plan B 落点的 targetLeafId 优先取 leafScope?.leafId ?? activeLeafId
  ```
- **INV-LAYOUT-03**：TabPane 渲染时**总是**含 per-leaf `<WorkbenchTabBar leafScope={...} />`
- **INV-LAYOUT-04**：DesktopShell 顶部 global `<WorkbenchTabBar />` 只在 `root.type === 'leaf'` 时挂载

#### 3.0d.2 SplitResizeHandle 拖动无抖动（修 Bug 2）

- **核心问题**：原 `SplitResizeHandle` 在 mousemove 期间持续读 DOM（`ev.target.closest('.flex')?.clientWidth`）触发 reflow，导致中间线抖动。
- **解决方案**：mousedown 一次性用 `e.currentTarget.parentElement` 锁定 split 容器并缓存 `clientWidth/Height` 到 `containerSizeRef`；mousemove 期间 RAF 直接读 ref 不读 DOM（无 reflow）；拖拽期间不归一化 sizes（避免连续 setState 触发 re-render 抖动）；mouseup 才统一归一化保证 total=100。
- **关键类型**：`SplitResizeHandle.containerSizeRef: { width: number; height: number }`（mousedown 锁定 + 拖拽期间只读）
- **行为契约**：
  ```typescript
  // SplitRoot.tsx L84-86: containerSizeRef / draggingRef 类型即此结构
  // L97-110: mousedown 填充
  // L111-136: mousemove RAF 只读 ref（不读 DOM）
  // 找不到容器或 size <= 0 → 放弃整个拖拽
  ```
- **INV-LAYOUT-02**：SplitResizeHandle mousedown 锁定容器 + mousemove 期间不读 DOM + mouseup 才归一化
- **衍生修复**（C15-2 衍生）：删除原 `ev.target.closest('.flex')?.clientWidth ?? 800` 的硬编码 fallback——`ev.target` 在 mousemove 时会切到子元素导致 closest 找错容器（引发 800/600 错误值导致 delta 转换失真）

#### 3.0d.3 嵌套 split wrapper 强制 flex 容器（修 Bug 3）

- **核心问题**：原 SplitRoot 渲染 split branch 时 child wrapper 仅含 `overflow-hidden`（无 flex），导致 TabPane 内的 `flex-1` 失效；二次分屏后新面板高度坍缩为深色 `bg-background`（"黑屏"）。
- **解决方案**：`SplitRoot` 渲染 Split 时，每个 child 的 wrapper div 强制添加 `flex flex-col`（不只是 `overflow-hidden`）；wrapper 是 flex 容器 → TabPane 内的 `flex-1` 生效 → 嵌套分屏新面板高度填满 wrapper。
- **关键类型**：
  ```typescript
  // contracts/domain-models.md §C15.3
  export type FlexContainerClassName = 'flex flex-col overflow-hidden';
  type FlexContainerHint = FlexContainerClassName;
  ```
- **INV-LAYOUT-01**：SplitRoot 渲染 split branch 时 child wrapper 强制含 `flex flex-col overflow-hidden`

#### 3.0d.4 GlobalTabBarCondition 条件渲染契约

- **核心问题**：DesktopShell 顶部 global TabBar 在 split 模式下不应挂载（否则与 per-leaf bar 重复）。
- **解决方案**：定义 `defaultGlobalTabBarCondition: GlobalTabBarMountCondition = (rootType) => rootType === 'leaf'`
- **关键类型**：
  ```typescript
  // contracts/domain-models.md §C15.4
  export type GlobalTabBarMountCondition = (rootType: SplitNode['type']) => boolean;
  export const defaultGlobalTabBarCondition: GlobalTabBarMountCondition = (rootType) => rootType === 'leaf';
  ```

#### 3.0d.5 4 个核心术语对照表

| 术语 | 类别 | 定义位置 | spec 行为引用 | 实现位置 |
|------|------|----------|----------------|----------|
| **`WorkbenchTabBar.leafScope`** | API prop | [domain-models.md §C15.1](../archive/done/10-app-shell/contracts/domain-models.md) | §18.2 INV-LAYOUT-03 | `src/components/layout/WorkbenchTabBar.tsx` |
| **`SplitResizeHandle.containerSizeRef`** | 内部 ref | [domain-models.md §C15.2](../archive/done/10-app-shell/contracts/domain-models.md) | §18.2 INV-LAYOUT-02 | `src/components/layout/SplitRoot.tsx` |
| **`FlexContainerHint`** (`FlexContainerClassName`) | 类型别名 | [domain-models.md §C15.3](../archive/done/10-app-shell/contracts/domain-models.md) | §18.2 INV-LAYOUT-01 | `src/components/layout/SplitRoot.tsx` |
| **`GlobalTabBarCondition`** | 谓词函数 | [domain-models.md §C15.4](../archive/done/10-app-shell/contracts/domain-models.md) | §18.2 INV-LAYOUT-04 | `src/components/layout/DesktopShell.tsx` |

#### 3.0d.6 关键数据（验证证据）
- 4 个实现文件修改：`src/components/layout/{TabPane,WorkbenchTabBar,DesktopShell,SplitRoot}.tsx`
- 2 个测试文件扩展：`src/components/layout/__tests__/{TabPane,WorkbenchTabBar.drop,SplitRoot}.test.tsx` + 1 个新增 `c15-layout-contract.test.tsx`
- 6 个校验规则：V-LAYOUT-01~06（见 `validation-rules.md §C15.1-§C15.6`）
- TSC 0 errors（待验证）
- 0 严重 DRIFT（待验证）
- 实施时间：2026-07-09 ~0.5 天（实现已落到 working tree，本批次仅补文档 + Contract + 闭环 + State Card）

### 3.1 目标 7 分区布局方案

```
┌───────────────────────────────────────────────────────────────────────────────┐
│ TitleBar                                                           [─] [□] [×]│
│ [🏠资产] [🤖AI服务] [📋任务] [🏷标签] [🔌插件] [⚙设置]        [DeepSeek-V3 ▼] │
├──────────┬────────────────────────┬────────────────────┬──────────────────────┤
│AssetPanel│   PreviewPanel (flex)  │  AgentPanel (320px)│  DetailPanel (260px) │
│(260px)   │                        │                    │                      │
│          │                        │ [💬 Chat] [📋Todo] │ [📋属性][🏷标签][🤖AI]  │
│ 🔍 搜索   │  ┌──────────────────┐ │                    │                      │
│ ──────── │  │                  │ │ ────────────────── │  📋 文件属性           │
│          │  │                  │ │                    │  文件名: gen_001.png   │
│ 📂 本地存储│  │   资产预览区域    │ │ Agent 正在分析...   │  尺寸: 1024×1024      │
│  ├ 📁角色 │  │   (图片/视频/3D) │ │                    │  格式: PNG            │
│  │ ├ gen01│  │                  │ │ 这张图使用了       │  大小: 2.3MB          │
│  │ └ gen02│  └──────────────────┘ │ SD XL 模型,        │                       │
│  ├ 📁场景 │                        │ prompt 是...       │  🏷 标签              │
│  └ 📁风格 │  [←] [→] [↻] [🔍]    │                    │  [角色:主角] [场景:城市]│
│          │                        │ ────────────────── │  [风格:赛博朋克]       │
│ 📂 SFTP  │                        │ @agent 分析这张图  │                       │
│ ──────── │                        │ [输入...]    [发送] │  🤖 AI 元数据          │
│ + 挂载存储│                        │                    │  Model: SD XL         │
│          │                        │                    │  Seed: 1234567890     │
│          │                        │                    │  Steps: 30            │
├──────────┴────────────────────────┴────────────────────┴──────────────────────┤
│ BottomPanel (可折叠)                                            [∧ 折叠]       │
│ [📋任务队列] [📊进度] [📜日志] [🔍产出]                                          │
│ ┌───────────────────────────────────────────────────────────────────────────┐ │
│ │ 任务ID        │ 类型    │ 状态      │ 进度  │ 模型          │ 创建时间      │ │
│ │ task_001      │ 文生图   │ ✅ 完成   │ 100%  │ SD XL        │ 2分钟前       │ │
│ │ task_002      │ 图生视频 │ 🔄 处理中 │ 67%   │ Wan2.1       │ 5分钟前       │ │
│ │ task_003      │ TTS     │ ⏳ 排队中 │ 0%    │ CosyVoice    │ 10分钟前      │ │
│ └───────────────────────────────────────────────────────────────────────────┘ │
├───────────────────────────────────────────────────────────────────────────────┤
│ StatusBar                                                                     │
│ 🟢 已连接 │ 资产 1,247 │ DeepSeek-V3 │ 任务队列 2/5 │ 缓存 82% │ Ln 12        │
└───────────────────────────────────────────────────────────────────────────────┘
```

### 3.2 七分区对照表

| 分区 | 宽度 | 职责 | 对应组件 |
|------|------|------|----------|
| **TitleBar** | 全宽 44px | 功能模块切换（资产/AI服务/任务/标签/插件/设置）+ 模型选择 | `TitleBar.tsx` |
| **AssetPanel** | 260px | 存储挂载树 + 标签分类筛选 + 搜索 | `AssetPanel.tsx` → `StorageTree.tsx` |
| **PreviewPanel** | flex | 资产预览区域（图片/视频/3D），多 Tab 资产切换 | `AssetPreview.tsx` + `AssetTabBar.tsx` |
| **AgentPanel** | 320px | AI 对话（Chat + Todo Tab）、@asset 引用、/skill 命令 | `AgentChat.tsx` + `AgentComposer.tsx` |
| **DetailPanel** | 260px | 文件属性、标签编辑、AI 元数据（三 Tab） | `DetailPanel.tsx` → `MetadataPanel.tsx` + `TagEditor.tsx` |
| **BottomPanel** | 200px（可折叠） | 任务队列 / 进度 / 日志 / 产出（四 Tab） | `BottomPanel.tsx` → `TaskQueuePanel.tsx` + `TaskProgressPanel.tsx` |
| **StatusBar** | 全宽 28px | 连接状态、资产数、当前模型、队列状态 | `StatusBar.tsx` |

### 3.3 设计 Token — OKLCH 色彩系统 + 暗色优先

采纳 REASONIX 的 OKLCH 色彩系统与"工业克制"风格（ADR-021）。核心原则：

- **暗色默认 + 亮色覆盖**：创作者长时间盯屏幕，暗色减少眼疲劳
- **面板层次靠背景色而非阴影**：`bg → bg-soft → bg-elev → bg-elev-2` 四级递进
- **单色 Lucide 图标**：已有依赖 `lucide-react`，标签可半彩色区分维度

```css
:root {
  --bg: oklch(0.15 0.01 260);
  --bg-soft: oklch(0.18 0.01 260);
  --bg-elev: oklch(0.22 0.01 260);
  --bg-elev-2: oklch(0.26 0.01 260);
  --fg: oklch(0.90 0.01 260);
  --fg-dim: oklch(0.65 0.01 260);
  --fg-faint: oklch(0.45 0.01 260);
  --accent: oklch(0.65 0.20 260);
  --accent-soft: oklch(0.25 0.10 260);
  /* AIGCMediaDesktop 专属扩展 */
  --asset-card-bg: oklch(0.16 0.01 260);
  --tag-chip-bg: oklch(0.22 0.08 200);
  --task-processing: oklch(0.60 0.15 220);
  --task-completed: oklch(0.55 0.20 150);
  --task-failed: oklch(0.55 0.20 25);
}
```

**主题策略**: 3 套主题（Dark / Light / Aubergine），3 级字号缩放（小/标准/大）。

### 3.4 状态管理 — 5 Store 拆分

依据 ADR-020，采用 Zustand 5 Store 拆分策略，避免交叉重渲染：

```
┌───────────────────────────────────────────────────────────────┐
│                   Zustand Store 拆分                           │
│                                                               │
│  ┌──────────────────┐  ┌──────────────────┐                  │
│  │ layout.ts         │  │ assetCache.ts    │                  │
│  │ (纯几何状态)       │  │ (资产缓存)        │                  │
│  │ ─────────────────│  │ ──────────────── │                  │
│  │ assetPanelWidth   │  │ entries: Map     │                  │
│  │ agentPanelWidth   │  │ activeAssetId    │                  │
│  │ detailPanelWidth  │  │ maxDomTabs: 3    │                  │
│  │ bottomPanelHeight │  │ LRU 淘汰         │                  │
│  └──────────────────┘  └──────────────────┘                  │
│                                                               │
│  ┌──────────────────┐  ┌──────────────────┐                  │
│  │ panels.ts         │  │ assetTabs.ts     │                  │
│  │ (面板状态)         │  │ (资产Tab)        │                  │
│  │ ─────────────────│  │ ──────────────── │                  │
│  │ bottomPanelOpen   │  │ openAssets[]     │                  │
│  │ bottomPanelTab    │  │ activeAsset      │                  │
│  │ detailPanelTab    │  │ dirtyFlags       │                  │
│  │ titleBarMode      │  │ previewCache     │                  │
│  └──────────────────┘  └──────────────────┘                  │
│                                                               │
│  ┌──────────────────┐                                         │
│  │ taskStore.ts      │  ← @tanstack/react-query 管理          │
│  │ (任务队列数据)     │     SSE 实时更新 + 乐观更新             │
│  └──────────────────┘                                         │
└───────────────────────────────────────────────────────────────┘
```

| Store | 职责 | 技术 |
|-------|------|------|
| `layout.ts` | 面板宽度/高度等纯几何状态 | Zustand |
| `assetCache.ts` | 资产元数据缓存，LRU 淘汰，DOM 缓存策略 | Zustand |
| `panels.ts` | 面板展开/折叠、Tab 切换、TitleBar 模式 | Zustand |
| `assetTabs.ts` | 打开的资产 Tab 列表、活跃 Tab、脏标记 | Zustand |
| `taskStore.ts` | 任务队列数据，SSE 实时更新 | `@tanstack/react-query` |

**DOM 缓存策略**: 活跃 Tab `display:block` 完整渲染；后台 Tab（最多 2 个）`display:none` 保留 DOM；冷 Tab（其余）卸载 DOM 保留元数据，切换时重建。

### 3.5 关键决策

| ADR | 决策 | 说明 |
|-----|------|------|
| **ADR-019** | UI 布局参考 REASONIX 7 分区方案 | AssetPanel \| PreviewPanel \| AgentPanel \| DetailPanel \| BottomPanel \| TitleBar \| StatusBar；替代方案为传统两栏（sidebar + content）或单页全屏；理由：同时展示资产、AI 对话、属性，无需切换视图 |
| **ADR-020** | 状态管理 5 Store 拆分策略 | layout / assetCache / panels / assetTabs / taskStore（react-query）；理由：避免交叉重渲染，精确订阅 |
| **ADR-021** | 设计 Token 采用 OKLCH 暗色优先 + 工业克制风格 | 从 REASONIX UI_UX_DESIGN_PURE.md 迁移核心变量，3 套主题（Dark/Light/Aubergine） |

---

## 4. 核心模块职责边界

### 4.1 插件系统（平台核心第零模块）

> 这是 v3.0 最重要的架构决策：**插件体系不是 Phase 2 的功能，而是平台基因的一部分。**

**职责**: 管理所有 AIGC 应用插件的生命周期，提供插件与平台之间的通信桥梁。

**设计模式**:
- **注册表模式 (Registry Pattern)**: `PluginRegistry` 维护所有已注册插件
- **观察者模式**: 任务/资产事件通过 broadcast channel 推送给插件的回调函数
- **策略模式**: 不同插件加载方式 (内联组件/lazy import) 可替换

```
插件生命周期:
  开发者创建插件目录 → 放到 src/plugins/ 下
    → 目录结构: drama-bench/
        ├── manifest.json   (声明元信息、权限、标签维度、UI贡献点)
        ├── index.tsx       (插件入口组件)
        └── ...             (插件自己的组件/逻辑)

    → 平台启动时 PluginRegistry 扫描 src/plugins/ 目录
    → 读取每个插件的 manifest.json
    → 写入 plugin_registry 表 (enabled=false，首次需用户启用)
    → 用户在设置中启用 → enabled=true

    → 平台根据 manifest 做三件事:
        1. 注册侧边栏菜单 + React Router 路由
        2. 根据 tag_dimensions 声明自动创建标签维度和预置值
        3. 将插件入口组件挂载到对应路由

    → 插件运行时通过 src/shared/ 模块调用平台能力:
        ├── api-client.ts   → 调 REST API (查资产、提交任务、管理标签)
        ├── hooks/          → useAssets / useTasks / useTags
        ├── components/     → AssetPicker / TagSelector 等可复用UI
        └── events.ts       → 订阅平台事件(任务完成/资产创建)

    → 任务完成时: 平台通过 events.ts 的通知机制告知插件
        (不需要 webhook — 插件在同一进程中，直接用回调/事件总线)
```

**插件 manifest.json 示例**:
```json
{
  "id": "drama-bench",
  "name": "剧本创作台",
  "version": "1.0.0",
  "description": "AI辅助剧本创作工具",
  "platform_version": ">=3.0.0",
  "entry": "index.tsx",
  "permissions": ["assets:read", "tasks:create", "tasks:read", "tags:read", "tags:write"],
  "tag_dimensions": [
    { "key": "drama_role", "name": "剧本角色", "parent": null,
      "preset_values": ["主角", "配角", "群演"] },
    { "key": "drama_episode", "name": "剧本集数", "parent": null },
    { "key": "drama_scene_type", "name": "分镜类型", "parent": "scene_type" }
  ],
  "ui_contributions": {
    "sidebar_menu": { "label": "剧本创作", "icon": "drama", "order": 1 },
    "routes": ["/plugins/drama-bench/*"]
  }
}
```
> **说明**: `tag_dimensions` 中的 `preset_values` 在 manifest 解析时自动写入数据库，不需要插件运行时再调 API 注册。`permissions` 声明了插件需要的能力，平台在 API 层做权限校验。

**插件与平台的隔离边界**:

| 边界 | 插件可以 | 插件不可以 |
|------|----------|------------|
| 数据访问 | 通过 SDK 调用 REST API | 直接访问 SQLite 数据库 |
| 文件系统 | 读写自身插件目录 | 访问其他插件的目录或平台核心文件 |
| AI 调用 | 通过平台的任务队列提交任务 | 直接持有 Provider 的 API Key |
| 标签 | CRUD 自己注册的维度的标签 | 修改其他插件注册的标签维度定义 |
| 事件 | 订阅平台广播的任务/资产事件 | 修改其他插件的任务或数据 |

---

### 4.2 平台共享模块 (`src/shared/`) + 诊断反馈 (`src/support/`)

**职责**: 插件与平台通信的**唯一入口**。这是项目内的共享代码目录，不是外部发布的包。插件通过 TypeScript path alias (`@shared/`) 引用。

**组成**:
```
src/shared/
├── api-client.ts      — HTTP客户端 (封装 fetch + 自动附加 X-Plugin-ID + onApiError 回调注入)
├── events.ts           — 事件总线 (基于 CustomEvent，插件订阅任务/资产事件)
├── hooks/
│   ├── useAssets.ts    — 资产列表/详情/筛选
│   ├── useTasks.ts     — 任务提交/进度/结果
│   └── useTags.ts      — 标签查询/维度管理
├── components/
│   ├── AssetPicker.tsx      — 资产选择弹窗
│   ├── TagSelector.tsx      — 标签选择器(多维度筛选)
│   └── TaskProgressCard.tsx — 任务进度卡片
└── types/
    ├── asset.ts        — 与后端 DTO 对齐的前端类型
    ├── task.ts
    └── tag.ts

src/support/                    ← 07-diagnostic-feedback 新增
├── feedback.ts          — 纯数据层：类型定义 + 环形缓冲 + 诊断包构建/序列化
└── feedbackNotifier.ts  — 行为层：错误归一化 + 通知 + 全局捕获安装

src/components/
└── ErrorBoundary.tsx    — 视图层：React ErrorBoundary + Fallback UI（路由级 + 全局兜底）
```

**设计模式**:
- **门面模式**: `api-client.ts` 封装所有 HTTP 请求的通用逻辑
- **观察者模式**: `events.ts` 基于浏览器 CustomEvent，插件通过 `addEventListener` 订阅

**tsconfig.json 路径别名**:
```json
{ "compilerOptions": { "paths": { "@shared/*": ["./src/shared/*"] } } }
```

这样插件代码中直接 `import { useAssets } from '@shared/hooks/useAssets'`。

---

### 4.3 核心模块概览

各模块详细设计见 `modules/` 子目录。此处仅做架构级索引，标注核心业务流。

| 编号 | 模块 | 文档 | 核心业务流 |
|------|------|------|------------|
| 0 | 插件系统 | — | 详见 §4.1：扫描→注册→启用→路由挂载→事件通知 |
| 1 | 资产管理 | [01-asset-management.md](modules/01-asset-management.md) | 挂载存储→扫描文件→提取元数据/缩略图→写入 assets/aigc_meta→SSE 进度推送；[ADDITIVE 03] 含默认挂载点保护（is_default 字段 + 启动自动创建 + 不可删除） | ✅ 已完成 (02-asset-management 4.71/5.0 A级 + 03-default-asset-mount 4.43/5.0 B级，双 change 全部实现) |
| 2 | AI 服务配置 | [02-ai-services.md](modules/02-ai-services.md) | 配置 OpenAI 兼容端点→加密存储 API Key→Key 轮询策略→模型自动发现→供任务队列消费 |
| 3 | 任务队列 | [03-task-queue.md](modules/03-task-queue.md) | 插件提交→入队→Worker 消费→状态变更 SSE 广播→完成/失败→产出自动入库 |
| 4 | 标签系统 | [04-tag-system.md](modules/04-tag-system.md) | 平台预置 system 维度 + 插件注册 app:{id} 维度→多维打标（手动/自动/AI）→筛选资产 |
| 5 | 共享模块 | — | 详见 §4.2：@shared/ 作为插件唯一入口，api-client + hooks + events 事件总线 |
| 6 | AIGC 能力集成 | [06-aigc-capabilities.md](modules/06-aigc-capabilities.md) | 能力枚举(Chat/Image/TTS/ASR/Vision/Embedding)→端点路由→输出适配→任务队列执行 |
| 7 | ComfyUI 集成 | [07-comfyui-integration.md](modules/07-comfyui-integration.md) | WebSocket 连接→提交工作流→轮询进度→多类型输出解析→自动入库 |
| 8 | 诊断问题 API | [08-diagnostic.md](modules/08-diagnostic.md) (DOC SYNC #2 新建) | emit 公共 API + 4 端点（list/delete/clear/export ZIP）+ diagnostic_issues 表（18 提供方，15 消费方 UI） | 🟢 已实现 (18-diagnostic-issues-api 4.43/5.0 APPROVE) |
| 9 | 模型管理 | [09-model-management.md](modules/09-model-management.md) | 跨盘符索引→BLAKE3/SHA256 双路径 hash→7 维度评分→依赖图→智能推荐→冷热分层→Civitai 下载 | 📐 Plan 完成（35 task，7 capability，~14-19 天） |
| 10 | 源健康度监控 | [19-source-health-monitor](../archive/done/19-source-health-monitor/) (Phase 9 Archive 2026-07-11) | 10 source × 启动联通 + 实时活跃度 + UI 圆点 + 双重反馈 + 配置化阈值 + 18-diagnostic 路径复数化迁移 | ✅ 已完成（Review 4.43/5.0 APPROVE, 2026-07-11） |
| 15 | 问题面板 | [15-bottom-panel-problems.md](modules/15-bottom-panel-problems.md) (DOC SYNC #2 新建) | BottomPanel Problems Tab — 4 端点消费（list/delete/clear/export）+ 级别 emoji + 多选 + Zustand 持久化筛选 + 30s React Query 轮询 + StatusBar 联动（消费 18 端点，零后端/零 schema）| ✅ 已完成（Review 4.34/5.0 APPROVE, 2026-07-12） |
| 16 | 任务队列面板 | [16-bottom-panel-queue.md](modules/16-bottom-panel-queue.md) (DOC SYNC #1 新建 2026-07-12 + §12 实施状态段本次追加) | BottomPanel Queue Tab — 5 必需 + 3 可选 API 端点消费（fetch/cancel/retry/pause/batchPause/deleteCompleted/getTask）+ 8 SSE 事件 + 乐观更新 + Zustand 业务态（Map<id,Task>）+ 偏好态（排序持久化）+ StatusBar 联动（消费 05-task-queue 端点，零后端/零 schema）| ✅ 已实现 (批次 A, **Review APPROVE 4.27/5.0**, commit 93b7268, 2026-07-12, 20/20 [NOW] 任务 + 76 测试新增 + L1 编译门 0 errors + tsconfig.json paths 同步 F1 修复 + 4 [BLOCKED-05] 任务等 05 Accept) |

### 4.4 模块间依赖关系

```
                    ┌──────────────┐
                    │ 0. 插件系统   │ ← 平台基因：扫描/注册/启用插件
                    └──────┬───────┘
                           │ manifest 解析 → 自动创建标签维度
                           ▼
     ┌─────────────────────────────────────────────────┐
     │           4. 标签系统（多维分类树）                │
     │   scope: system / app:{id} / user               │
     └──────────────────┬──────────────────────────────┘
                        │ 标签筛选依赖资产
                        ▼
 ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
 │ 1. 资产管理       │  │ 2. AI 服务配置    │  │ 3. 任务队列       │
 │ Storage trait    │  │ OpenAI兼容端点   │  │ 状态机 + 调度     │
 │ 扫描/元数据/缩略图 │  │ 端点管理/Key轮询  │  │ SSE + 事件总线    │
 └──────┬───────────┘  └────────┬─────────┘  └────────┬─────────┘
        │                       │                     │
        │                       ├─────────────────────┤
        │                       ▼                     ▼
        │              ┌──────────────────────────────────┐
        │              │ 6. AIGC 能力集成                  │
        │              │ REST AI 服务管道                │
        │              │ Capability枚举/端点路由/输出适配   │
        │              └──────────────────────────────────┘
        │                                │
        ├────────────────────────────────┤
        │                                │
        ▼                                ▼
 ┌──────────────────┐           ┌──────────────────┐
 │ 9. 模型管理       │           │ 5. 平台共享模块   │
 │ 8 张表+BLAKE3/   │           │ @shared/*         │
 │ SHA256+冷热分层   │           └──────────────────┘
 │ 复用 Storage/标签  │
 │ /下载(Capability)  │
 └────────┬─────────┘
          │ 暴露模型选择 API
          ▼
 ┌──────────────────┐
 │ 7. ComfyUI 集成   │
 │ WebSocket 客户端  │
 └──────────────────┘
```

### 4.5 跨模块通信方式

| 方向 | 方式 | 说明 |
|------|------|------|
| 前端 → Rust 后端 | HTTP REST (fetch) | CRUD 操作 |
| Rust 后端 → 前端 | SSE (EventSource) | 扫描进度、任务进度 |
| Rust 后端 → 前端（插件） | CustomEvent (events.ts) | 插件专属事件 |
| Rust 模块间 | 直接调用 + broadcast channel | 同步数据库操作、异步事件广播 |
| 前端模块间（平台 ↔ 插件） | @shared/ 共享模块 | 通过 API client + hooks |
| 插件间 | 无直接通信 | 插件隔离原则 |
| 前端 → Agent | Tauri invoke | 发送消息到指定插件 SubAgent |
| Agent → 前端 | SSE stream (EventSource) | Agent 事件流（thinking/text/tool_call/tool_result/turn_done） |
| Agent ↔ 后端 | HTTP localhost + SSE | Python sidecar 进程通过 HTTP 与 Rust AgentManager 通信 |
| ApiClient → feedbackNotifier | `onApiError` 回调注入 | `main.tsx` 启动时注入 `reportApiError`；零循环依赖（ApiClient 不 import feedback 模块） |
| ErrorBoundary / window.onerror → feedbackNotifier | 直接函数调用 | `reportReactError()` / `reportUnhandledRejection()` → toast + 环形缓冲 |
| 用户 → 诊断包 | `navigator.clipboard.writeText()` | 用户点击"复制诊断"→ `buildFeedbackBundle()` → `serializeBundleToText()` → 剪贴板 |
| useAppConfigStore → 业务模块订阅者 | `window.dispatchEvent('app-config:change')` + Zustand `subscribe` | 主题/业务模块开关变更通知；业务模块通过 `useAppConfigStore.subscribeSetting(id, cb)` 精确订阅 |
| 业务模块 → useAppConfigStore | `registerContribution(c)` / `unregisterContribution(moduleId)` | 业务模块通过协议贡献设置项；invocation 在应用启动时或模块 lazy mount 时 |
| 跨标签页 → useAppConfigStore | `window.addEventListener('storage', ...)` | 监听 `localStorage['aigc-app-config-v1']` 变化，4 边界：正常 / null / 非法 JSON / 不匹配 key |

### 4.6 架构级章节索引

以下章节属于架构顶层设计，不归入具体模块：

| 章节 | 内容 | 关键决策 |
|------|------|----------|
| §2 Agent 层 | 主 Agent + SubAgent 两级架构、插件 Agent 融合、通信层设计 | ADR-018 (DeepAgents) |
| §3 UI 布局 | 7 分区布局、OKLCH 设计 Token、**6 Store 状态管理**（layout / workbench / panel / moduleRegistry / **appConfig** / 已废弃的 assetCache） | ADR-019~021 |

---

## 5. 设计模式映射表（更新版）

| 模块 | 场景 | 使用模式 |
|------|------|----------|
| 插件系统 | 插件生命周期管理 | **注册表模式** |
| 插件系统 | 不同加载方式 | **策略模式** |
| 共享模块 | 统一API入口 | **门面模式** |
| 共享模块 | 插件事件通知 | **观察者模式** |
| 文件系统抽象层 | 多存储后端 | **策略模式** + **适配器模式** |
| 资产管理 | 多资产类型元数据提取 | **注册表模式** |
| 资产管理 | SSE进度推送 | **观察者模式** |
| 标签系统 | 层次化分类树 | **组合模式** |
| 标签系统 | 标签实例共享 | **享元模式** |
| AI服务 | 端点管理 + Key轮询 | **工厂方法** + **策略模式** |
| 任务队列 | 任务状态生命周期 | **状态模式** |
| 任务队列 | SSE广播+事件回调 | **观察者模式** |
| 任务队列 | 任务对象 | **命令模式** |
| AIGC元数据 | 与资产1:1绑定 | **值对象** |
| 模型管理 | 7 子 service 聚合 | **门面模式** |
| 模型管理 | BLAKE3/SHA256 双路径降级 | **策略模式** |
| 模型管理 | 可取消扫描操作 | **命令模式** |
| 模型管理 | 模型 lifecycle_state | **状态模式** |
| 平台事件 | 插件回调 | **发布-订阅** |
| 平台事件 | 外部AI API隔离 | **防腐层** |
| Agent 层 | SubAgent 上下文隔离 | **委派模式** + **策略模式** |
| Agent 层 | 会话状态持久化 | **备忘录模式** (Checkpointer) |
| Agent 层 | Agent 事件流推送 | **观察者模式** (SSE stream) |
| UI 布局 | 分区独立订阅 | **观察者模式** (Zustand selector) |
| UI 布局 | DOM 缓存 + LRU 淘汰 | **缓存模式** |
| UI 布局 | 设计 Token 变量化 | **策略模式** (OKLCH 主题切换) |

---

## 6. 暂不包含的模块（明确排除）

| 模块 | 原因 | 处理 |
|------|------|------|
| 本地模型库管理 | 功能零散，非平台核心 | 后续由 ComfyUI 插件整合 |
| 用户认证 | MVP为单用户桌面应用 | Plugin Registry 预留 user_id 字段 |
| ONNX本地推理 | Rust ONNX生态不成熟 | Phase 4 |
| 插件市场/商店 | 需要平台成熟后再建 | Phase 3 |

---

## 变更记录

| 日期 | 版本 | 变更 |
|------|------|------|
| 2026-07-12 | v3.0.0-alpha.28 | **Phase 9 Archive (16-bottom-panel-queue 批次 A 归档)**：§1.1 16 模块行追加 §13 Archive Details 引用 + §3 BottomPanel 5-Tab 进度表 Queue 升级为 📦 Phase 9 Archive (✅ 已实现 + Review 4.27/5.0)；§1.1 16 模块说明段路径更新 (`../specs/changes/16-bottom-panel-queue/` → `../archive/done/16-bottom-panel-queue/`)；变更记录追加 |
| 2026-07-12 | v3.0.0-alpha.27 | DOC SYNC #2 (16-bottom-panel-queue 批次 A 实施 + Review APPROVE 4.27/5.0 后)：§1.1 16-bottom-panel-queue 模块表从 📐 Plan 升级为 ✅ 已实现（14 模块行：8 组件含 TaskActionButtons/ProgressBar + 3 状态组件 + 2 store + 3 hook + 1 api-client + 6 validators + 1 types + 2 集成点 + tsconfig.json paths 同步 F1 修复 + 76 测试新增 + queueBatch 4/4 复活 + 4 评审门禁全 PASS + L1 编译门 49→0 errors）；§3 BottomPanel 5-Tab 进度表 Queue 升级为 🟢 已实现 (批次 A) / 🚫 批次 B [BLOCKED-05] 4 任务等 05 Accept；§4.3 核心模块概览表 16 行状态更新；变更记录追加 |
| 2026-07-12 | v3.0.0-alpha.26 | DOC SYNC #2 (15-bottom-panel-problems 实施 + Review APPROVE 后)：§1.1 新增 15-bottom-panel-problems 模块表（12 模块全 🟢 已实现 + 192/192 tests + 4.34/5.0 APPROVE + 2 P1 finding 不阻断 + 3 DRIFT 修复）；§1.1 BottomPanel 5-Tab 进度表 Problems 升级为 🟢 已实现（APPROVE 4.34/5.0）；§4.3 核心模块概览表新增 15 问题面板行（[15-bottom-panel-problems.md](modules/15-bottom-panel-problems.md) DOC SYNC #2 新建）；变更记录追加 |
| 2026-07-11 | v3.0.0-alpha.25 | DOC SYNC #1 (19-source-health-monitor Plan 后知识回流 + 18-diagnostic 路径复数化)：§1.1 18-diagnostic URL 字符串全部更新为 `/api/diagnostics/*`（带 s）+ 新增 19-source-health-monitor 模块表（10 模块全 📐 Plan）+ §1.1 BottomPanel 5-Tab 表 15 消费 URL 同步；§4.3 核心模块概览表新增 10 源健康度监控行；§变更记录追加 |
| 2026-07-10 | v3.0.0-alpha.24 | DOC SYNC #2 (12-bottom-panel-logs + 18-diagnostic-issues-api 实施 + Review APPROVE 后)：§1.1 12-logs + 18-diagnostic 模块表从 📐 Plan 升级为 🟢 已实现（含实施后真实文件路径 + 31/5 文件变更 + 4.43/5.0 双 APPROVE）；§3 BottomPanel 5-Tab 进度表更新（Logs 🟢 已实现，Problems 消费方契约零回流已验证）；§4.3 核心模块概览表新增 08 诊断问题 API 行（[08-diagnostic.md](modules/08-diagnostic.md) DOC SYNC #2 新建）；变更记录追加 |
| 2026-07-10 | v3.0.0-alpha.23 | DOC SYNC #1 (12-bottom-panel-logs + 18-diagnostic-issues-api 合并)：§1.1 新增 12-bottom-panel-logs 模块表（11 模块全部 📐 Plan 完成）+ 18-diagnostic-issues-api 模块表（7 模块 6 📐 Plan + 1 ⏳ 等 15 Implement）+ BottomPanel 5-Tab 进度表（Logs/Problems/Output/Queue/Terminal 5 状态矩阵 + 关键路径）；版本号更新 |
| 2026-07-09 | v3.0.0-alpha.23 | DOC SYNC #4 (10-app-shell C15 增量批次 — Workbench 布局 4 个回归 Bug 修复)：§3.0d 新增（3.0d.1 TabPane per-leaf TabBar 恢复 + 3.0d.2 SplitResizeHandle 拖动无抖动 + 3.0d.3 嵌套 split wrapper 强制 flex 容器 + 3.0d.4 GlobalTabBarCondition 条件渲染契约 + 3.0d.5 4 个核心术语对照表 + 3.0d.6 关键数据）；§1.1 框架层状态更新为含 C11/C12/C13/C14/C15 增量；变更记录追加 |
| 2026-07-06 | v3.0.0-alpha.21 | DOC SYNC #1 (09-model-management Plan 后知识回流)：§1.1 新增 09-model-management 模块表（6 模块全部 📐 Plan 完成）。§4.3 核心模块概览表新增 09 模型管理行。§4.4 依赖关系图新增 09 模块节点（复用 Storage/标签/下载 + 暴露 API 给 07 ComfyUI）。§5 设计模式映射表新增 4 行（门面/策略/命令/状态）。持久化层核心表新增 8 张 09 表名。变更记录追加 |
| 2026-07-06 | v3.0.0-alpha.19 | DOC SYNC #2 (10-app-shell Implement 后同步)：§3.0 更新为「实现完成」；§3.0a 更新为「✅ 实现完成」+ 补充实际组件树 + 实现细节（workbenchStore ~625 行、Zustand v5 useShallow 修复、DnD 状态字段、测试数据 215/216）+ 完整 DesktopShell 组件渲染树；§1.1 框架层状态更新为 ✅ Implement 完成；变更记录追加 |
| 2026-07-06 | v3.0.0-alpha.17 | DOC SYNC #2 (02-asset-management + 03-default-asset-mount 双 Review APPROVED 后)：§1.1 实施状态段更新为阶段 1 全部完成（02 4.71/5.0 A级 + 03 4.43/5.0 B级）。§1.1 03 模块表全部 8 模块从 🟡 待实现 → 🟢 已实现（含 migration 013 补充）。§4.3 资产管理行更新为 ✅ 已完成（02+03 双 change，含默认挂载点保护）。变更范围更新为 9 文件（2 migrations + 7 修改），测试数据更新（52 后端 + 45 前端） |
| 2026-07-06 | v3.0.0-alpha.16 | DOC SYNC #2 (07-diagnostic-feedback E2E 验收后)：§3.0 pages/ 从 7 个更新为 9 个（新增 DiagnosticTestPage + NotFoundPage 从占位升级为完整实现 + PluginPage）；App.tsx 路由表描述更新（9 页面 + 404 专用页面）；Sidebar 导航更新（新增 Diagnostic 菜单项，链接 /diagnostic-test）；§2.1 架构图新增 bug-triage agent；新增 §2.5 CodeBuddy Agent 清单（5 个 agent + AGENTS.md 注册） |
| 2026-07-06 | v3.0.0-alpha.15 | DOC SYNC #1 (03-default-asset-mount plan 后知识回流)：§1.1 新增 03-default-asset-mount 模块表（7 个模块，全部 🟡 待实现）+ 变更范围摘要。§4.3 资产管理行追加 [ADDITIVE 03] 默认挂载点保护标注。实施状态段新增 03 下一阶段信息 |
| 2026-07-06 | v3.0.0-alpha.14 | DOC SYNC #2 (02-asset-management 代码完成后审计)：§4.3 资产管理行从"Contract 完成"更新为"✅ 已完成（241 tests, 0 failures）"。§1.1 拆分为基础层 + 02 新增模块两部分，新增 10 个后端模块（models/asset/aigc_meta/storage_mount/scanner + services/storage/scanner/metadata/thumbnail + api/assets/storage_mounts）标记 🟢。前端表新增 sse-bridge + types/asset.ts + assetStore + useAssets/useAssetDetail/useScanProgress + components/assets（16 组件）。所有端点与 contracts 1:1 对齐（11 endpoints）。 |
| 2026-07-06 | v3.0.0-alpha.13 | DOC SYNC #1 (02-asset-management Contract 后审计)：§4.3 核心模块概览表资产管理行新增"Contract 完成 (02-asset-management)"标记；审计确认 contracts 与 schema.sql 完全一致；module doc (01-asset-management.md) 发现 15+ 处差异标记为 ⚠️ 待 DOC SYNC #2 同步 |
| 2026-07-06 | v3.0.0-alpha.11 | DOC SYNC #3：§1.1 实施状态段更新 — 阶段 0b 完成确认（Axum 集成、SQLx migration 12 表、PluginRegistry、前端骨架）；Review 4.580/5 CONDITIONAL PASS 知识回流；标注全部 tsc 0 errors + vitest 34/34 通过 |
| 2026-07-06 | v3.0.0-alpha.10 | DOC SYNC #2：§1.1 后端 10 模块全部标记为 🟢 已实现；新增前端共享模块实现状态表（api-client/events/types/stores/hooks/components）；更新启动流程引用为 lib.rs 9 步实现 |
| 2026-07-06 | v3.0.0-alpha.9 | 新增 §1.1 后端模块实现状态表：01-scaffold-foundation 规划的 10 个后端模块（config/db/migrations/models/services/api/utils）标注为 🟡 待 implement；标注 Axum 架构决策与通信方式 |
| 2026-07-06 | v3.0.0-alpha.8 | 新增 §3.0 当前实施状态：00-base-prepare 交付的 AppShell 布局 + 26 个 .tsx 文件结构 + 设计 Token 实际取值（Tailwind v4 深色色板、Fira Code/Sans、@base-ui/react）；§3.1 重命名为「目标 7 分区布局方案」 |
| 2026-07-06 | v3.0.0-alpha.7 | 新增 §2 Agent 层（主 Agent + SubAgent 两级架构、插件 Agent 融合、通信层设计）和 §3 UI 布局（7 分区布局、OKLCH 设计 Token、5 Store 状态管理）；原 §2-4 顺延为 §4-6；更新跨模块通信矩阵和设计模式映射表 |
| 2026-07-05 | v3.0.0-alpha.6 | 文档精简：modules.md 的依赖关系图+通信矩阵并入蓝图；§2.3-2.7 替换为模块概览表；删除 architecture-quality-review / feedback-resolution 冗余文档 |
| 2026-06-13 | v3.0.0-alpha.3 | 全面融入插件体系：Plugin Registry + 平台SDK + 标签scope + 任务回调 + manifest设计 |
| 2026-06-13 | v3.0.0-alpha.2 | 文件系统抽象层、标签分类树、AIGC元数据独立、排除模型库 |
| 2026-06-13 | v3.0.0-alpha | 初始PRD草案 |
