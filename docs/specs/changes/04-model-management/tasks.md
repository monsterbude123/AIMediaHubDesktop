# tasks.md — 04 模型管理实现任务

> 变更号: 04-model-management | 基于 define.md + spec.md + design.md + prototypes/

---

## Phase 0: 数据层（DB Migration + 种子数据）

- [ ] T0.1 `migrations/`: 创建 `models` 表（含双列哈希互斥 CHECK + rating 1-5 + storage CHECK + lifecycle_state 11 值 CHECK + aigc_meta JSON）
- [ ] T0.2 `migrations/`: 创建 `capabilities` / `quality_scores` / `recommendations` / `dependencies` / `model_tags` 5 张关联表
- [ ] T0.3 `migrations/`: 创建 `scan_history` 表
- [ ] T0.4 `migrations/`: `tag_categories` 预注册 5 个维度（`INSERT OR IGNORE`）
- [ ] T0.5 `migrations/`: 所有 CHECK constraints（capability name 26 枚举 / quality score 0-10 / dependency relation_type / model_tags unique）
- [ ] T0.6 `seed/`: 创建 `known-models.yaml`（70+ 条目：文件名 + family + hash + capabilities + dependencies）
- [ ] T0.7 `models.rs`: Rust DTO — `ModelRow` / `ModelCreate` / `ModelUpdate`（字段对齐 `models` 表）
- [ ] T0.8 `models.rs`: Rust DTO — `ModelView`（camelCase 治本 DTO，对齐 contracts/domain-models §2）
- [ ] T0.9 `types.ts`: TypeScript 类型 — `ModelView` / `ModelType` / `Storage` / `LifecycleState` / `Capability` / `RelationType` / `QualityDimension`（对齐 contracts）

## Phase 1: 后端 API（Rust / Axum）

- [ ] T1.1 `GET/PATCH /api/v1/models` — 模型列表（分页 + file_type/model_family/search/storage 筛选 + sort_by/sort_order）
- [ ] T1.2 `GET /api/v1/models/:id` — 模型详情（JOIN capabilities/quality_scores/recommendations/dependencies/tags）
- [ ] T1.3 `PATCH /api/v1/models/:id` — 更新模型（rating/capabilities/quality_scores/recommendations 双源写入 scope=user）
- [ ] T1.4 `POST /api/v1/models/scan` — 启动扫描（walkdir + 12 扩展名白名单 + BLAKE3 主路径 + SHA256 降级 + SSE progress）
- [ ] T1.5 `GET /api/v1/models/scan/history` — 扫描历史
- [ ] T1.6 `GET /api/v1/models/scan/orphans` — 孤儿文件（file_path 不可达检测）
- [ ] T1.7 `GET /api/v1/models/duplicates` — 重复模型（按 blake3_hash/sha256_hash 分组）
- [ ] T1.8 `POST /api/v1/models/:id/download` — 提交下载任务（创建 03-task-queue `Capability::ModelDownload`）
- [ ] T1.9 `GET /api/v1/models/recommend` — 智能推荐（4 步 JOIN + Moka LRU 缓存 1s TTL）
- [ ] T1.10 `POST /api/v1/models/:id/archive` / `restore` — 归档/恢复（同盘 rename / 跨盘 copy+delete+tempfile 回滚 + SSE 进度）
- [ ] T1.11 `POST/DELETE /api/v1/models/:id/tags` — 模型标签关联
- [ ] T1.12 `GET/POST/DELETE /api/v1/models/:id/dependencies` — 依赖管理（requires / compatible_with）
- [ ] T1.13 `GET /api/v1/models/:id/reverse-dependencies` — 反向依赖
- [ ] T1.14 `PATCH /api/v1/models/:id/auxiliary-files` — 附属文件（.cm-info.json / .preview.{png,jpg,webp} / .yaml）
- [ ] T1.15 `GET/PUT /api/v1/config/models` — root_path / max_concurrent_downloads 读写（持久化 settings.toml）
- [ ] T1.16 `GET/POST/DELETE /api/v1/models/api-keys` — CivitAI/HuggingFace API Key 管理
- [ ] T1.17 `POST /api/v1/models/:id/sync` — 联网同步元数据（CivitAI/HuggingFace API）
- [ ] T1.18 SSE 推送：`model:scan_progress` / `model:scan_completed` / `model:scan_failed` / `model:archive_progress`
- [ ] T1.19 `known_models.rs`: 加载 known-models.yaml + 启发式匹配（哈希精确 → 文件名+famliy 模糊）
- [ ] T1.20 后台 enrich：`tokio::spawn` 异步 cm-info.json 嗅探 + known-models 匹配 + capabilities 自动写入(scope=auto)

## Phase 2: 前端核心（Store + Hooks + Types）

- [ ] T2.1 `modelStore.ts`: Zustand Store — `models: ModelView[]` + `fetchModels()` + `setFilters()` + `selectModel()`
- [ ] T2.2 `modelStore.ts`: 分页状态 — `page/pageSize/total` + `hasMore`
- [ ] T2.3 `modelStore.ts`: 筛选/排序/搜索状态 — `fileType/search/sortBy/sortOrder`
- [ ] T2.4 `useModels` hook — 封装 `GET /api/v1/models` + 防抖 300ms + stale-while-revalidate 错误态
- [ ] T2.5 `useModelDetail` hook — `GET /api/v1/models/:id` + 5 区数据聚合
- [ ] T2.6 `useScanner` hook — `POST /api/v1/models/scan` + SSE 连接 + ScannerState 状态机
- [ ] T2.7 `useArchive` hook — `POST /api/v1/models/:id/archive` + SSE 进度 + 7 步骤状态
- [ ] T2.8 `useRecommend` hook — `GET /api/v1/models/recommend` + 300ms 防抖 + 能力 chip 多选
- [ ] T2.9 `useDownload` hook — `POST /api/v1/models/:id/download` + 委托 03-task-queue 轮询
- [ ] T2.10 `useOrphanDetection` hook — `GET /api/v1/models/scan/orphans` + 手动触发清理
- [ ] T2.11 `useConfigModels` hook — `GET/PUT /api/v1/config/models` root_path 读写

## Phase 3: 前端组件 — 核心视图

- [ ] T3.1 `ModelGrid.tsx` — 4 列响应式卡片网格 + 虚拟滚动(>1000 条) + 5 态覆盖(loading skeleton/empty 引导/error banner/normal/boundary)
- [ ] T3.2 `ModelCard.tsx` — 4:3 缩略图 + hover overlay + StatusBadge(lifecycle_state 映射) + 4 项元数据 + checkbox 多选
- [ ] T3.3 `ModelList.tsx` — 表格式列表 + 多列 + 排序表头 + 同 ModelCard 的数据流
- [ ] T3.4 `ModelDetailPanel.tsx` — RightPanel 5 区渲染（基础信息/评分⭐/预览+示例图/能力+质量/推荐+依赖）
- [ ] T3.5 `ModelDetailPanel.tsx` — 可编辑字段（评分/能力标签/质量评分/推荐用途）+ PATCH 持久化 + scope=user
- [ ] T3.6 `Toolbar.tsx` — 搜索框(300ms 防抖) + ViewToggle(grid/list) + TypeFilter 下拉 + SortDropdown + ScanButton(主按钮) + DownloadButton + DupDetectBadge
- [ ] T3.7 `ImportDropZone.tsx` — dashed 边框 + DragOver 高亮 + 支持格式提示 + 不支持格式红色闪烁 + 单文件快速扫描
- [ ] T3.8 `ViewModeSwitcher.tsx` — 3 段控件（本地/CivitAI/HuggingFace）控件切换数据源
- [ ] T3.9 `BatchOpsBar.tsx` — ≥1 选中时滑入 + 全选/取消 + 批量移动/删除/更新元数据 + 部分失败处理
- [ ] T3.10 `TypeTree.tsx` — Sidebar 3 级树（model_type → model_family → file_name）+ 数量 badge
- [ ] T3.11 `ScanConfigPanel.tsx` — Sidebar Tab2: 扫描路径列表 + 添加路径 + 哈希算法选择

## Phase 4: 前端组件 — 对话框与面板

- [ ] T4.1 `ScannerDialog.tsx` — 多路径输入 + BLAKE3/SHA256 选项 + ProgressBar + 4 列 StatGrid + DegradedStats + CurrentFile + 6 态状态机(default/scanning/completed/empty/error/cancelled)
- [ ] T4.2 `ArchiveDialog.tsx` — 4 页: ConfirmPage(同盘/跨盘标识) → ProgressPage(7 步 checklist) → DiskUsagePanel(饼图+条形图) → ErrorPage(ENOSPC/权限/中断)
- [ ] T4.3 `RecommendPanel.tsx` — 侧面板: 自由输入 + 26 能力 chip 多选 + Top10 结果 + 依赖状态注解(已安装:N/缺失:M) + 300ms 防抖
- [ ] T4.4 `DownloadDialog.tsx` — URL 自动填充 + BLAKE3 校验开关 + 8 步骤进度 + 3 错误变体(网络/校验/磁盘满) + 实时速率
- [ ] T4.5 `DependencyGraph.tsx` — ListView(requires/compatible_with/variant_of 分组) + ForceGraph 力导向图 + SelfLoopDetect 自循环告警
- [ ] T4.6 `CivitAIBrowser.tsx` — 搜索 + CategoryPills + SortAndPeriod + CivitAICard × N(正方形缩略图+下载量+评分+标签 chip)
- [ ] T4.7 `HuggingFaceBrowser.tsx` — 同 CivitAI 结构
- [ ] T4.8 `DiskUsagePanel.tsx` — 4 维度统计(total/by_storage/by_type/by_storage_and_type) + Chart 可视化

## Phase 5: 集成与迁移

- [ ] T5.1 ActivityBar 注册模型模块（ModuleDef: id="models", icon=cpu, order=2）
- [ ] T5.2 旧 `data/models/` 路径迁移 → 提示用户手动处理（Non-Goal：不自动迁移）
- [ ] T5.3 03-task-queue 扩展 `Capability::ModelDownload` payload（`ModelDownloadPayload` 已定义）
- [ ] T5.4 `model_tags` 关联 04-tag-system `tags` 表（`category_key='model_tag'` INSERT OR IGNORE 幂等）
- [ ] T5.5 `config.rs`: `default_models_root_path()` 改用 `dirs::data_dir()`（生产→AppData；测试退化→data/models）
- [ ] T5.6 `config.rs`: `write_config_toml()` 写回 settings.toml 的 `[models]` section + figment 重载
- [ ] T5.7 `SettingsPage.tsx`: `defaultModelDir` 连通 GET/PUT API（不再是纯 React state）
- [ ] T5.8 启动时 `mkdir -p` root_path + 诊断日志
