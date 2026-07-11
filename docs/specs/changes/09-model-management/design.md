# 09-model-management — Plan 阶段实施级设计

> **版本**: v3.0.0-plan | **日期**: 2026-07-06
> **阶段**: Plan（Intake → Proposal → Spec → Contract → **Plan** → Implement）
> **前置产出**: proposal.md (27 Capabilities)、design.md v2.0.0 (产品级)、contracts/ (domain-models + API + events + validation)、7 spec BDD、8 原型文件
> **目标**: 产出可交付给 implementer 的实施级设计 + 任务拆解

---

## 1. 文件布局

### 1.1 Rust 后端 (`src-tauri/src/`)

```
src-tauri/src/
├── models/                                    # 域模型（Rust struct + sqlx::FromRow）
│   ├── mod.rs                                 # [修改] 添加 pub mod model_management
│   └── model_management/
│       ├── mod.rs                             # [新增] re-export
│       ├── model.rs                           # [新增] Model struct (domain-models §2.1)
│       ├── capability.rs                      # [新增] Capability struct (§2.2)
│       ├── quality_score.rs                   # [新增] QualityScore struct (§2.3)
│       ├── recommendation.rs                  # [新增] Recommendation struct (§2.4)
│       ├── dependency.rs                      # [新增] Dependency struct (§2.5)
│       ├── model_tag.rs                       # [新增] ModelTag struct (§2.6)
│       ├── scan_history.rs                    # [新增] ScanHistory struct (§2.7)
│       ├── schema_version.rs                  # [新增] SchemaVersion struct (§2.8)
│       └── enums.rs                           # [新增] VALID_CAPABILITIES/DIMENSIONS/MODEL_TYPES/SCAN_EXTENSIONS
│
├── services/                                  # 业务服务层
│   ├── mod.rs                                 # [修改] 添加 pub mod model_management
│   └── model_management/
│       ├── mod.rs                             # [新增] re-export ModelService
│       ├── model_service.rs                   # [新增] 门面：聚合 scan/meta/recommend/dep/archive
│       ├── scanner_service.rs                 # [新增] c2: 扫描引擎 + BLAKE3/SHA256 双路径
│       ├── metadata_service.rs               # [新增] c3/c4: CRUD 操作
│       ├── recommend_service.rs              # [新增] c5: 智能推荐 4 步 JOIN
│       ├── dependency_service.rs             # [新增] c4: 依赖图 CRUD + 反向查询
│       ├── archive_service.rs                # [新增] c6: 冷热库归档/恢复/批量
│       ├── download_service.rs               # [新增] c7: 下载提交（委托 03-task-queue）
│       ├── orphan_service.rs                 # [新增] c2/c6: 孤立记录检测+清理
│       ├── disk_usage_service.rs             # [新增] c6: 磁盘使用统计
│       └── hash_service.rs                   # [新增] BLAKE3/SHA256 计算 + 降级策略
│
├── api/                                       # Axum HTTP 路由
│   ├── mod.rs                                 # [修改] 添加 model_routes
│   └── models/
│       ├── mod.rs                             # [新增] model 路由模块
│       ├── scan.rs                            # [新增] POST /scan + GET /scan/stream + POST /scan/stop
│       ├── list.rs                            # [新增] GET /models + GET /models/:id + PATCH + DELETE
│       ├── capabilities.rs                    # [新增] GET/POST/DELETE /models/:id/capabilities
│       ├── quality_scores.rs                  # [新增] GET/POST/DELETE /models/:id/quality-scores
│       ├── recommendations.rs                 # [新增] GET/POST/DELETE /models/:id/recommendations
│       ├── dependencies.rs                    # [新增] GET/POST/DELETE /models/:id/dependencies + reverse
│       ├── tags.rs                            # [新增] GET/POST/DELETE /models/:id/tags + batch-tag
│       ├── recommend.rs                       # [新增] GET /models/recommend + cache
│       ├── archive.rs                         # [新增] POST archive/restore + GET disk-usage + SSE
│       ├── download.rs                        # [新增] POST /models/civitai/download + by-hash
│       ├── orphans.rs                         # [新增] GET orphans + POST cleanup
│       └── stats.rs                           # [新增] GET /models/stats + duplicates + scan-history
│
├── db/
│   └── migrations/
│       └── 20260706_09_model_management.sql   # [新增] 8 张表 DDL + 索引 + CHECK 约束
│
└── tests/
    └── model_contract_test.rs                 # [已存在] 42 契约测试骨架 → 补充实现
```

### 1.2 React 前端 (`src/`)

```
src/
├── pages/
│   └── ModelsPage.tsx                         # [新增] B 级模块入口（懒加载）
│
├── components/
│   └── models/
│       ├── ModelCard.tsx                      # [新增] 模型卡片（网格/列表双模式）
│       ├── ModelDetail.tsx                    # [新增] 详情侧边栏（5 Tab）
│       ├── FilterBar.tsx                      # [新增] 多维筛选条
│       ├── ScannerDialog.tsx                  # [新增] 扫描进度对话框
│       ├── TagPicker.tsx                      # [新增] 标签选择器
│       ├── DependencyList.tsx                 # [新增] 依赖列表/编辑
│       ├── RecommendPanel.tsx                 # [新增] 智能推荐面板
│       ├── ArchiveDialog.tsx                  # [新增] 归档对话框
│       ├── DiskUsagePanel.tsx                 # [新增] 磁盘使用面板
│       ├── DownloadDialog.tsx                 # [新增] 下载对话框
│       ├── JSONViewer.tsx                     # [新增] JSON 元数据查看器
│       ├── OrphanList.tsx                     # [新增] 孤立记录列表
│       └── __tests__/                         # [新增] 组件测试
│           ├── ModelsPage.test.tsx
│           ├── ModelCard.test.tsx
│           ├── FilterBar.test.tsx
│           └── ...
│
├── hooks/
│   └── models/
│       ├── useModelsList.ts                   # [新增] 列表查询 hook
│       ├── useModelDetail.ts                  # [新增] 详情查询 hook
│       ├── useModelMutations.ts              # [新增] PATCH/DELETE mutations
│       ├── useModelScan.ts                    # [新增] 扫描 SSE 订阅
│       ├── useRecommend.ts                    # [新增] 推荐查询 + 缓存
│       ├── useArchive.ts                      # [新增] 归档/恢复 mutations
│       ├── useDownload.ts                     # [新增] 下载 SSE 订阅
│       └── __tests__/                         # [新增] hooks 测试
│
├── stores/
│   └── modelStore.ts                          # [新增] Zustand store（列表状态 + 筛选 + 选中项）
│
├── shared/
│   ├── module-registry.tsx                    # [修改] 添加 models 模块注册条目
│   └── events.ts                              # [修改] 添加 MODEL_EVENTS 常量
│
└── __tests__/
    └── contract/                              # [新增] 前端契约测试
        └── models.contract.test.ts
```

### 1.3 测试文件布局

```
src-tauri/tests/
└── model_contract_test.rs                     # [已存在] 42 骨架 → 补充实现

src/__tests__/contract/
└── models.contract.test.ts                    # [新增] 前端契约测试

src/components/models/__tests__/              # [新增] 组件测试 (vitest)
src/hooks/models/__tests__/                    # [新增] hooks 测试 (vitest)
```

---

## 2. 架构决策

### 2.1 新决策

| # | 决策 | 理由 | Ponytail 阶梯 |
|---|------|------|--------------|
| D1 | **ModelService 作为门面聚合 7 个子 service** | 避免 API 层直接依赖 7 个子 service（散落），统一事务边界和事件发布 | L3: 门面模式 — design.md §3 已定义，符合已有模式 |
| D2 | **ScannerService 内部管理 scan_id + 取消令牌** | 使用 `tokio::sync::watch` 发送取消信号，避免全局状态 | L2: 命令模式 — 扫描是可取消的长时间操作 |
| D3 | **推荐缓存使用 `moka::sync::Cache`（非异步）** | SQLite 查询是 CPU-bound 的，推荐查询 4 步 JOIN 不涉及 I/O 等待；同步缓存减少 clone 开销 | L3: 与 ADR-017 (moka) 一致 |
| D4 | **标签 API 不新建独立端点，复用 04-tag-system 的 tags 表** | design.md v1.2.0-rev2 决策；避免重复造轮子，通过 `category_key='model_tag'` 隔离 | L4: 共享契约 — design.md §10.5 |
| D5 | **下载走 03-task-queue `Capability::ModelDownload`** | 不重复实现 HTTP Range 下载、断点续传、重试；复用 03 的 SSE 进度推送 | L4: 复用现有模块 — proposal §6.1 |
| D6 | **Migration 追加为单文件而非分表** | 8 张表全部属于 09 模块，一次迁移确保原子性；与项目 `db/migrations/` 编号递增模式一致 | L2: 简单优先 — 单文件迁移是项目惯例 |
| D7 | **前端不实现依赖图力导向可视化（Phase 3）** | Phase 1 用 DependencyList 列表视图足够；力导向图需引入 D3/vis-network（~30KB gzip），当前不是核心路径 | L1: YAGNI — proposal §5 明确 Phase 3 才做 F-27 |
| D8 | **ModelsPage 的 rightPanelComponent 在 Phase 1 即实现** | proposal §2.3.2 定义 Phase 1 为 B 级；详情侧边栏是 B 级核心交互（列表→点击→右侧面板），非可选 | L3: 接入标准 — 模块接入标准 v1.0 |

### 2.2 引用已有 ADR

| ADR | 影响 |
|-----|------|
| ADR-002 (Axum) | 所有 API 端点走 Axum Router + Tower middleware |
| ADR-003 (SQLx) | 编译时 SQL 校验 (`sqlx::query!`)，migration 用 `sqlx::migrate!` |
| ADR-007 (SSE) | 扫描/归档/下载进度用 `tokio::sync::broadcast` → SSE |
| ADR-008 (400行) | 每个 service 文件 <400 行；API handler 按子资源拆分 |
| ADR-010 (IPC vs HTTP) | 模型 CRUD 全部走 HTTP API；文件对话框走 Tauri Command |
| ADR-013 (CustomEvent) | 前端用 CustomEvent 订阅 `model:*` 事件 |
| ADR-014 (Storage trait) | 复用 01 的 `Storage` trait 做文件系统操作 |
| ADR-017 (moka) | 推荐缓存用 moka LRU |
| ADR-022 (测试架构) | G1 单元测试 + G2 集成测试 + G3 前端组件测试 + G5 契约测试 |
| ADR-025 (契约前置) | 42 个契约测试骨架已存在，implement 阶段先让骨架通过 |

---

## 3. 数据流

### 3.1 扫描入库流程（c2）

```
┌─────────────────────────────────────────────────────────────────────┐
│ 用户点击 [扫描模型仓库]                                                 │
│   │                                                                  │
│   ▼                                                                  │
│ ScannerDialog ──POST /api/v1/models/scan──▶  scanner::start_scan()   │
│   │                                            │                     │
│   │  SSE /api/v1/models/scan/stream             │  walkdir 遍历       │
│   │  ◀──────── event:progress ──────────────── │  扩展名白名单过滤    │
│   │  ◀──────── event:complete ──────────────── │  三级跳过检查        │
│   │                                            │  BLAKE3/SHA256 计算  │
│   │                                            │  INSERT models       │
│   │                                            │  INSERT scan_history │
│   │                                            │  触发 orphan check    │
│   │                                            │  publish event       │
│   ▼                                            ▼                      │
│ 扫描完成 → model:scan_completed → 列表自动刷新                         │
└─────────────────────────────────────────────────────────────────────┘
```

**事务边界**:
- 每个模型文件独立事务（INSERT models + ON CONFLICT UPDATE）
- 批量提交：每 50 个文件一个事务批次
- scan_history 在扫描完成后单独 INSERT（不在批量事务内）

**并发模型**:
- 文件遍历：单线程（walkdir 迭代器）
- Hash 计算：`tokio::task::spawn_blocking`（BLAKE3/SHA256 是 CPU-bound）
- SSE 推送：`tokio::sync::broadcast::Sender`（scan_event_tx 已在 AppState）

### 3.2 推荐查询流程（c5）

```
┌─────────────────────────────────────────────────────────────────────┐
│ 用户在 RecommendPanel 输入 "写实人像" (200ms 防抖)                       │
│   │                                                                  │
│   ▼                                                                  │
│ GET /api/v1/models/recommend?task=写实人像&capability=text_to_image   │
│   │  &min_overall_score=4.0&include_dependencies=true                │
│   ▼                                                                  │
│ RecommendService::recommend(query)                                   │
│   │                                                                  │
│   ├─ Step 1: moka cache 查询 (key = query params hash)               │
│   │   ├─ hit → 返回缓存结果                                           │
│   │   └─ miss ↓                                                      │
│   │                                                                  │
│   ├─ Step 2: capabilities JOIN → 能力匹配模型                        │
│   ├─ Step 3: quality_scores JOIN → 评分过滤                          │
│   ├─ Step 4: recommendations LIKE → 任务关键词匹配                   │
│   ├─ Step 5: rating DESC + name ASC 排序 → Top 10                    │
│   │                                                                  │
│   ├─ Step 6 (optional): include_dependencies=true                    │
│   │   └─ 对 Top 10 逐条查 dependencies + known-models missing       │
│   │                                                                  │
│   ├─ Step 7: 写入 moka cache (TTL=1s)                                │
│   └─ Step 8: 返回结果 + cache_hit=false                              │
│   ▼                                                                  │
│ RecommendPanel 渲染 Top 10 卡片 + 依赖完整性注解                       │
└─────────────────────────────────────────────────────────────────────┘
```

### 3.3 下载流程（c7 → 03-task-queue）

```
┌─────────────────────────────────────────────────────────────────────┐
│ 用户在 DownloadDialog 输入 Civitai URL + target_path                   │
│   │                                                                  │
│   ▼                                                                  │
│ POST /api/v1/models/civitai/download                                 │
│   │  { civitai_url, expected_blake3, target_path, ... }              │
│   ▼                                                                  │
│ DownloadService::submit()                                            │
│   │                                                                  │
│   ├─ 1. 检查 target_path 是否已存在 → 409                             │
│   ├─ 2. 组装 params_json (design.md §8.3)                            │
│   ├─ 3. INSERT INTO aigc_tasks (capability='model-download',          │
│   │      service_id=NULL, params_json=..., status='pending')         │
│   ├─ 4. 返回 task_id                                                  │
│   ▼                                                                  │
│ 前端订阅 SSE /api/v1/aigc/stream/:task_id (复用 03 SSE)               │
│   │                                                                  │
│   ▼                                                                  │
│ 03 Worker::execute(ModelDownload task)                               │
│   │                                                                  │
│   ├─ reqwest HTTP Range 流式下载                                      │
│   ├─ 流式 BLAKE3 计算                                                 │
│   ├─ 比对 expected_blake3 → 不符则 failed + retry                    │
│   ├─ 写入磁盘 → INSERT models + previews                              │
│   ├─ publish model:index_changed                                      │
│   └─ UPDATE aigc_tasks status='completed'                            │
│   ▼                                                                  │
│ model:download_completed → 前端跳转到新 model 详情                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 4. 迁移策略

### 4.1 Migration 文件

**文件**: `src-tauri/src/db/migrations/20260706_09_model_management.sql`

**内容**: 8 张表 DDL（与 domain-models.md §3 完全一致）

```sql
-- 13. models (模型主表)
-- 14. capabilities (能力表)
-- 15. quality_scores (质量评分表)
-- 16. recommendations (推荐用途表)
-- 17. dependencies (依赖图表)
-- 18. model_tags (模型-标签关联)
-- 19. scan_history (扫描历史)
-- 20. schema_version (Schema 版本)
```

### 4.2 向上兼容保证

| 保证 | 实现方式 |
|------|---------|
| 不破坏现有 11 张表 | 8 张新表名不与现有表冲突（已验证） |
| model_tags 引用 04 tags | FK `REFERENCES tags(id)`，09 启动时检查 tags 表存在性 |
| hash 互斥 CHECK | DB 层约束 + 应用层 `Model::validate_hash_mutex()` |
| schema_version 协议 | 初始 INSERT v1，后续仅追加新版本 |
| 标签隔离 | 09 只写 `category_key='model_tag'`，不动 04 数据 |

### 4.3 迁移执行流程

1. `sqlx::migrate!("src/db/migrations")` 自动检测新 migration 文件
2. 按编号顺序执行（`20260706_09_model_management.sql` 排在现有 14 个 migration 之后）
3. 09 模块启动时调用 `ensure_04_compatibility()` + `ensure_model_tag_category()`
4. `INSERT OR IGNORE INTO schema_version (version, description) VALUES (1, '09 模块 8 张表初始 schema')`

---

## 5. Ponytail 决策阶梯检查

| 阶梯 | 决策点 | 评估 |
|------|--------|------|
| L1: YAGNI | 不做依赖图力导向可视化 (Phase 3) | ✅ 通过 — D7 |
| L1: YAGNI | 不做 Civitai 在线搜索主流程 (Phase 3) | ✅ 通过 — proposal §5 |
| L1: YAGNI | 不做 by-hash 在线元数据实现 (Phase 3) | ✅ 通过 — 仅占位 API |
| L2: 简单优先 | Migration 单文件非分表 | ✅ 通过 — D6 |
| L2: 简单优先 | 使用 moka sync cache 而非异步 | ✅ 通过 — D3 |
| L3: 设计模式 | 门面模式聚合 service | ✅ 通过 — D1, 与 design.md §3 一致 |
| L3: 设计模式 | 状态模式 lifecycle_state | ✅ 通过 — domain-models §4.1 |
| L4: 复用 | 标签复用 04-tag-system | ✅ 通过 — D4 |
| L4: 复用 | 下载复用 03-task-queue | ✅ 通过 — D5 |
| L4: 复用 | 文件操作复用 Storage trait | ✅ 通过 — ADR-014 |
| L5: 平台化 | Workbench B 级接入 | ✅ 通过 — D8, module-registry 注册 |

**结论**: 无过度工程，所有决策均走决策阶梯验证。

---

## 6. 文档影响清单

> 本次变更（09-model-management 实施）会影响以下 docs/ 下的文件。

### 6.1 modules/ 目录

| 文件 | 影响类型 | 说明 |
|------|---------|------|
| `docs/modules/01-asset-management.md` | **引用更新** | 09 消费 Storage trait，需在"被依赖"行添加 09-model-management |
| `docs/modules/03-task-queue.md` | **引用更新** | 09 扩展 `Capability::ModelDownload`，需在"被依赖"行添加 09-model-management |
| `docs/modules/04-tag-system.md` | **引用更新** | 09 复用 tags 主表（`category_key='model_tag'`），需在"被依赖"行添加 09-model-management |
| `docs/modules/05-shared-module.md` | **引用更新** | 09 在 module-registry.tsx 注册，在 events.ts 添加 MODEL_EVENTS |
| `docs/modules/10-app-shell.md` | **引用更新** | 09 作为 Workbench 模块接入，ActivityBar 新增 Boxes 图标 |
| `docs/modules/00-plugin-system.md` | **引用更新** | 09 触发 `plugin_event: model:*` 事件 |

### 6.2 prototypes/ 目录

| 文件 | 影响类型 | 说明 |
|------|---------|------|
| `docs/prototypes/00-activitybar-states.md` | **内容更新** | ActivityBar 新增 models 模块图标状态 |
| `docs/prototypes/02-welcome-panel.md` | **内容更新** | WelcomePanel 新增"模型管理"快捷入口卡片 |
| `docs/prototypes/02-module-placeholder.md` | **引用更新** | ModelsPage 占位状态已消除（Phase 1 实现） |

### 6.3 test-plan/ 目录

| 文件 | 影响类型 | 说明 |
|------|---------|------|
| `docs/test-plan/quality-gating.md` | **引用更新** | 09 模块测试需通过 L1-L4 门禁 |
| `docs/test-plan/README.md` | **引用更新** | 新增 G2 集成测试（model_contract_test） + G3 组件测试（models/__tests__/） |

### 6.4 架构文档

| 文件 | 影响类型 | 说明 |
|------|---------|------|
| `docs/ARCHITECTURE.md` | **内容更新** | 平台核心层新增 09 模型管理模块；依赖关系图更新 |
| `docs/CODEMAPS/*.md` + `docs/.docmap/docmap.db` | **自动更新** | `build-index.py` 重新生成（新文件 + 修改文件纳入 SQLite 索引） |
| `docs/adr.md` | **无需修改** | 09 模块不引入新 ADR（全部引用已有决策） |
| `docs/scaffold-roadmap.md` | **引用更新** | 09-model-management 从 "🟡 表结构已创建" 更新为 "🟢 已实施" |

### 6.5 新增文档

| 文件 | 说明 |
|------|------|
| `docs/modules/09-model-management.md` | 09 模块职责边界 + 设计模式 + 目录结构（遵循 modules/ 目录规范） |

---

## 7. 与已有模块的集成点

| 集成点 | 方式 | 代码位置 |
|--------|------|---------|
| Storage trait | `use crate::services::storage::Storage` | scanner_service.rs / archive_service.rs |
| DB pool | `AppState.pool` 注入 | 所有 service |
| scan_event_tx | `AppState.scan_event_tx` (broadcast) | scanner_service.rs |
| 03 Capability::ModelDownload | `aigc_tasks` 表 INSERT | download_service.rs |
| 04 tags 主表 | `INSERT INTO tags WHERE category_key='model_tag'` | metadata_service.rs (tag 部分) |
| module-registry | `MODULE_DEFS.push({id:'models',...})` | module-registry.tsx |
| events.ts | `MODEL_EVENTS` 常量导出 | events.ts |
| SSE 桥接 | `sse-bridge.ts` (复用 02 的 SSE→CustomEvent 桥) | hooks/models/useModelScan.ts |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — Plan 阶段实施级设计：文件布局 + 8 架构决策 + 3 数据流时序图 + 迁移策略 + Ponytail 检查 + 文档影响清单（6 modules + 3 prototypes + 2 test-plan + 4 架构文档） |
