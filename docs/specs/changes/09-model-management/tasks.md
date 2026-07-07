# 09-model-management — Tasks

> **版本**: v1.0 | **日期**: 2026-07-06
> **阶段**: Plan → Implement
> **来源**: design.md (Plan) + contracts/ (domain-models + API + events + validation)
> **总预估**: 14-19 天（按 capability 拆分为 7 个 phase 共 ~35 task）

---

## 1. 任务总览

```
Phase 1: c1 Data Layer        (T1-T4)     4 tasks | ~2.0 天 | 基础：无依赖
Phase 2: c2 Scanner           (T5-T10)    6 tasks | ~3.0 天 | 依赖 Phase 1
Phase 3: c3 Detail View       (T11-T16)   6 tasks | ~2.5 天 | 依赖 Phase 1
Phase 4: c4 Organization      (T17-T23)   7 tasks | ~3.0 天 | 依赖 Phase 3
Phase 5: c5 Recommend         (T24-T26)   3 tasks | ~1.5 天 | 依赖 Phase 1
Phase 6: c6 Cold Storage      (T27-T31)   5 tasks | ~2.0 天 | 依赖 Phase 1
Phase 7: c7 Ecosystem         (T32-T35)   4 tasks | ~2.0 天 | 依赖 Phase 1 + 03-task-queue
```

**可并行化**:
- Phase 1 是基础，必须先行
- Phase 2 + Phase 3 + Phase 5 可在 Phase 1 完成后并行
- Phase 4 依赖 Phase 3（需要列表/详情 API）
- Phase 6 + Phase 7 可在 Phase 1 完成后并行
- 前端 task 与后端 task 在同一 phase 内可并行（不同开发者）

---

## 2. Phase 1: c1 Data Layer（基础数据层）

### T1 🔴 创建 09 模块 migration 文件

- **Capability**: c1 Data Layer
- **预估**: 2h
- **依赖**: 无
- **关联 contract**: domain-models.md §3 (DDL)
- **文件**: `src-tauri/src/db/migrations/20260706_09_model_management.sql`

```
🔴 RED: 编写 8 张表 DDL（models / capabilities / quality_scores /
        recommendations / dependencies / model_tags / scan_history /
        schema_version）+ 所有索引 + CHECK 约束
🟢 GREEN: 运行 sqlx::migrate! 验证 migration 可执行
```

### T2 🔴 创建 Rust 域模型 struct

- **Capability**: c1 Data Layer
- **预估**: 3h
- **依赖**: T1
- **关联 contract**: domain-models.md §2 (Rust struct)
- **文件**: `src-tauri/src/models/model_management/*.rs` (8 个 struct + enums.rs)

```
🔴 RED: 编写 8 个 struct 文件 + enums.rs（VALID_CAPABILITIES/DIMENSIONS/
        MODEL_TYPES/SCAN_EXTENSIONS）+ #[derive(sqlx::FromRow)]
🟢 GREEN: cargo check 通过；编写 model_management/mod.rs re-export
```

### T3 🔴 实现 04-tag-system 兼容性检查

- **Capability**: c1 Data Layer
- **预估**: 1.5h
- **依赖**: T2
- **关联 contract**: domain-models.md §7 (共享契约) + validation-rules.md §1.1
- **文件**: `src-tauri/src/services/model_management/mod.rs` (初始化函数)

```
🔴 RED: 编写 ensure_04_compatibility() + ensure_model_tag_category()
🟢 GREEN: 单元测试：tags/tag_categories/asset_tags 三表缺失时返回
          AppError(901001)；tag_categories 正常时幂等 INSERT
```

### T4 🔴 注册 09 模块到 AppState + 路由

- **Capability**: c1 Data Layer
- **预估**: 1h
- **依赖**: T2, T3
- **关联 contract**: api-contracts.md §1 (端点索引)
- **文件**: `src-tauri/src/api/mod.rs`, `src-tauri/src/lib.rs`

```
🔴 RED: 在 api/mod.rs 添加 model_routes；在 lib.rs 启动时调用
        09 初始化函数
🟢 GREEN: cargo check 通过；`GET /api/v1/models` 返回 200（空列表）
```

---

## 3. Phase 2: c2 Scanner（扫描引擎）

### T5 🔴 实现 HashService（BLAKE3 + SHA256 双路径）

- **Capability**: c2 Scanner
- **预估**: 3h
- **依赖**: T2
- **关联 contract**: validation-rules.md §1.2 (扫描校验)
- **文件**: `src-tauri/src/services/model_management/hash_service.rs`

```
🔴 RED: compute_model_hash() — 优先 BLAKE3，锁/IO/权限/30s 超时降级 SHA256；
        双失败返回 Err；返回 HashRecord{algorithm, blake3_hash?, sha256_hash?}
🟢 GREEN: 单元测试：正常文件 BLAKE3 成功；mock 文件锁降级 SHA256；
          双失败跳过；hash_algorithm 字段正确
```

### T6 🔴 实现 ScannerService 核心扫描逻辑

- **Capability**: c2 Scanner
- **预估**: 4h
- **依赖**: T5, T2
- **关联 contract**: api-contracts.md §2.1-2.3 (scan/stream/stop)
- **文件**: `src-tauri/src/services/model_management/scanner_service.rs`

```
🔴 RED: scan_paths() — walkdir 遍历 → 扩展名白名单过滤 → 三级跳过
        (mtime→size→hash) → INSERT/UPDATE models → 批量事务(50/批) →
        progress_tx.send() → 完成写 scan_history → 触发 orphan check
🟢 GREEN: 集成测试：mock 文件系统；验证三级跳过；验证批量事务；
          验证 scan_history 写入；验证 SSE progress 事件
```

### T7 🔴 实现扫描 API 端点

- **Capability**: c2 Scanner
- **预估**: 2h
- **依赖**: T6, T4
- **关联 contract**: api-contracts.md §2.1-2.3 (POST scan, GET stream, POST stop)
- **文件**: `src-tauri/src/api/models/scan.rs`

```
🔴 RED: POST /api/v1/models/scan → 启动扫描 + 返回 scan_id (202)
        GET /api/v1/models/scan/stream → SSE (progress/complete/stopped/error)
        POST /api/v1/models/scan/stop → 发送取消信号
🟢 GREEN: 契约测试：202 accepted + 409 conflict + 400 empty paths
```

### T8 🔴 实现扫描历史 + 孤立记录 API

- **Capability**: c2 Scanner
- **预估**: 1.5h
- **依赖**: T6
- **关联 contract**: api-contracts.md §2.4-2.6 (scan-history, orphans)
- **文件**: `src-tauri/src/api/models/scan.rs` (追加) + `orphans.rs`

```
🔴 RED: GET /api/v1/scan-history（分页）; GET /api/v1/models/orphans;
        POST /api/v1/models/orphans/cleanup
🟢 GREEN: 契约测试：分页正确；orphans 检测正确；cleanup 需确认
```

### T9 🔴 实现前端扫描对话框 (ScannerDialog)

- **Capability**: c2 Scanner
- **预估**: 3h
- **依赖**: T7
- **关联 contract**: event-contracts.md §2.3-2.5 (scan events) + prototypes/scanner-progress.md
- **文件**: `src/components/models/ScannerDialog.tsx` + `src/hooks/models/useModelScan.ts`

```
🔴 RED: ScannerDialog 组件（4 状态：默认/扫描中/错误/完成）+
        useModelScan hook（SSE 订阅 + CustomEvent 桥接）
🟢 GREEN: vitest 组件测试：4 状态渲染；进度更新；取消按钮
```

### T10 🔴 实现孤立记录前端组件

- **Capability**: c2 Scanner
- **预估**: 1h
- **依赖**: T8
- **关联 contract**: event-contracts.md §2.11 (orphans_detected)
- **文件**: `src/components/models/OrphanList.tsx`

```
🔴 RED: OrphanList 组件（列表 + 确认清理）
🟢 GREEN: vitest 组件测试：列表渲染；清理确认
```

---

## 4. Phase 3: c3 Detail View（详情视图）

### T11 🔴 实现模型列表 API

- **Capability**: c3 Detail View
- **预估**: 3h
- **依赖**: T2, T4
- **关联 contract**: api-contracts.md §3.1 (GET /models)
- **文件**: `src-tauri/src/api/models/list.rs` + `src-tauri/src/services/model_management/metadata_service.rs`

```
🔴 RED: GET /api/v1/models — 14 个 query 参数动态 SQL 构建 +
        分页 + 排序 + 标签筛选 JOIN；返回含 capabilities + tags 摘要
🟢 GREEN: 契约测试：全部 14 参数组合；分页边界；排序；tag_ids 筛选
```

### T12 🔴 实现模型详情 + CRUD API

- **Capability**: c3 Detail View
- **预估**: 3h
- **依赖**: T11
- **关联 contract**: api-contracts.md §3.2-3.7 (detail/patch/delete/raw-json)
- **文件**: `src-tauri/src/api/models/list.rs` (追加)

```
🔴 RED: GET /api/v1/models/:id（含 4 子表 + 依赖图三段）;
        PATCH /api/v1/models/:id（可选字段更新）;
        DELETE + confirm-delete + cancel-delete（3s 解锁）
🟢 GREEN: 契约测试：详情含子表；PATCH 部分字段；软删除 3s 窗口
```

### T13 🔴 实现前端 ModelsPage + ModelCard

- **Capability**: c3 Detail View
- **预估**: 4h
- **依赖**: T11, T12
- **关联 contract**: prototypes/model-list.md + prototypes/model-detail.md
- **文件**: `src/pages/ModelsPage.tsx` + `src/components/models/ModelCard.tsx`

```
🔴 RED: ModelsPage（网格/列表视图切换 + 工具栏 + 右侧面板预留）;
        ModelCard（缩略图/名称/类型/评分/标签摘要）;
        useModelsList hook（Zustand store 集成）
🟢 GREEN: vitest 组件测试：两种视图渲染；卡片点击事件；空状态
```

### T14 🔴 实现前端 FilterBar

- **Capability**: c3 Detail View
- **预估**: 2h
- **依赖**: T11
- **关联 contract**: api-contracts.md §3.1 (query params)
- **文件**: `src/components/models/FilterBar.tsx`

```
🔴 RED: FilterBar — type/family/capability/storage/framework/keyword 下拉 +
        排序切换 + 收藏过滤
🟢 GREEN: vitest 组件测试：各 filter 触发 query 更新
```

### T15 🔴 实现前端 ModelDetail（右侧面板）

- **Capability**: c3 Detail View
- **预估**: 4h
- **依赖**: T12
- **关联 contract**: prototypes/model-detail.md
- **文件**: `src/components/models/ModelDetail.tsx` + `src/hooks/models/useModelDetail.ts`

```
🔴 RED: ModelDetail — 5 Tab（概览/能力/质量/依赖/标签）+ JSON 查看器;
        软删除 3s 倒计时 UI; PATCH 编辑表单
🟢 GREEN: vitest 组件测试：Tab 切换；JSON 展开；编辑保存
```

### T16 🔴 实现前端 JSONViewer + StarRating 共享组件

- **Capability**: c3 Detail View
- **预估**: 1.5h
- **依赖**: T12
- **关联 contract**: prototypes/README.md §2.3 + §3 (共享组件)
- **文件**: `src/components/models/JSONViewer.tsx` + `src/components/shared/StarRating.tsx`

```
🔴 RED: JSONViewer（折叠/展开 + 语法高亮）; StarRating（1-5 星交互）
🟢 GREEN: vitest 组件测试：JSON 折叠/展开；StarRating 点击评分
```

---

## 5. Phase 4: c4 Organization（组织管理）

### T17 🔴 实现 Capabilities CRUD API

- **Capability**: c4 Organization
- **预估**: 2h
- **依赖**: T12
- **关联 contract**: api-contracts.md §4.1 (capabilities CRUD)
- **文件**: `src-tauri/src/api/models/capabilities.rs`

```
🔴 RED: GET/POST/DELETE /api/v1/models/:id/capabilities;
        枚举校验（VALID_CAPABILITIES）+ UNIQUE 冲突 409
🟢 GREEN: 契约测试：CRUD 完整流程；UNIQUE 冲突；枚举校验 400
```

### T18 🔴 实现 Quality Scores CRUD API

- **Capability**: c4 Organization
- **预估**: 2h
- **依赖**: T12
- **关联 contract**: api-contracts.md §4.2 (quality scores CRUD)
- **文件**: `src-tauri/src/api/models/quality_scores.rs`

```
🔴 RED: GET/POST/DELETE /api/v1/models/:id/quality-scores;
        评分 [1.0,5.0] 校验 + dimension 枚举 + UNIQUE(model_id,dimension,source)
🟢 GREEN: 契约测试：CRUD；评分越界 400；UNIQUE 冲突 409
```

### T19 🔴 实现 Recommendations CRUD API

- **Capability**: c4 Organization
- **预估**: 1.5h
- **依赖**: T12
- **关联 contract**: api-contracts.md §4.3 (recommendations CRUD)
- **文件**: `src-tauri/src/api/models/recommendations.rs`

```
🔴 RED: GET/POST/DELETE /api/v1/models/:id/recommendations;
        task 非空 + ≤200 字符
🟢 GREEN: 契约测试：CRUD；空 task 400；超长 400
```

### T20 🔴 实现 Dependencies CRUD + 反向查询 API

- **Capability**: c4 Organization
- **预估**: 2.5h
- **依赖**: T12
- **关联 contract**: api-contracts.md §4.4 (dependencies + reverse)
- **文件**: `src-tauri/src/api/models/dependencies.rs` + `src-tauri/src/services/model_management/dependency_service.rs`

```
🔴 RED: GET/POST/DELETE /api/v1/models/:id/dependencies;
        GET /api/v1/models/:id/reverse-dependencies;
        自循环检测 400 + UNIQUE 冲突 409
🟢 GREEN: 契约测试：CRUD；自循环拒绝；反向查询正确
```

### T21 🔴 实现 Tags CRUD API（复用 04-tag-system）

- **Capability**: c4 Organization
- **预估**: 2.5h
- **依赖**: T12, T3
- **关联 contract**: api-contracts.md §4.5-4.6 (tags + batch-tag)
- **文件**: `src-tauri/src/api/models/tags.rs`

```
🔴 RED: GET/POST/DELETE /api/v1/models/:id/tags（内部两步：查/插 tags →
        插 model_tags）; POST /api/v1/models/batch-tag;
        category_key 限定 + scope 保护
🟢 GREEN: 契约测试：标签创建+关联；跨 category 拒绝 400；
          system 标签删除拒绝 403
```

### T22 🔴 实现前端组织管理组件（TagPicker + DependencyList）

- **Capability**: c4 Organization
- **预估**: 3h
- **依赖**: T20, T21
- **关联 contract**: prototypes/tag-management.md + prototypes/dependency-graph.md
- **文件**: `src/components/models/TagPicker.tsx` + `src/components/models/DependencyList.tsx`

```
🔴 RED: TagPicker（颜色选择器 + 推荐标签快速选择）;
        DependencyList（列表视图 + 添加/编辑/删除 + 关系类型选择）
🟢 GREEN: vitest 组件测试：标签增删；依赖编辑
```

### T23 🔴 实现前端状态管理 (modelStore)

- **Capability**: c4 Organization
- **预估**: 2h
- **依赖**: T13, T15
- **关联 contract**: event-contracts.md §2.1-2.2 (index_changed, metadata_updated)
- **文件**: `src/stores/modelStore.ts` + `src/hooks/models/useModelMutations.ts`

```
🔴 RED: modelStore（列表缓存 + 筛选状态 + 选中项）;
        useModelMutations（PATCH/DELETE mutations + 事件订阅刷新）
🟢 GREEN: vitest store 测试：筛选更新；事件触发刷新
```

---

## 6. Phase 5: c5 Recommend（智能推荐）

### T24 🔴 实现 RecommendService

- **Capability**: c5 Recommend
- **预估**: 3h
- **依赖**: T2
- **关联 contract**: api-contracts.md §5.1-5.3 (recommend + cache)
- **文件**: `src-tauri/src/services/model_management/recommend_service.rs`

```
🔴 RED: recommend() — 4 步 JOIN（capabilities → quality_scores →
        recommendations LIKE → rating DESC）+ moka cache(TTL=1s) +
        include_dependencies 按需组装 + suggestions 空结果提示
🟢 GREEN: 单元测试：4 步 JOIN 正确；缓存 hit/miss；空结果 suggestions
```

### T25 🔴 实现推荐 API 端点

- **Capability**: c5 Recommend
- **预估**: 1.5h
- **依赖**: T24, T4
- **关联 contract**: api-contracts.md §5.1-5.3
- **文件**: `src-tauri/src/api/models/recommend.rs`

```
🔴 RED: GET /api/v1/models/recommend（11 query 参数校验）;
        GET /api/v1/models/recommend/cache-stats;
        DELETE /api/v1/models/recommend/cache
🟢 GREEN: 契约测试：参数校验 400；正常推荐 200；缓存清除
```

### T26 🔴 实现前端推荐面板 (RecommendPanel)

- **Capability**: c5 Recommend
- **预估**: 3h
- **依赖**: T25, T13
- **关联 contract**: prototypes/recommendation-panel.md
- **文件**: `src/components/models/RecommendPanel.tsx` + `src/hooks/models/useRecommend.ts`

```
🔴 RED: RecommendPanel — "我想要 XXX" 输入框（200ms 防抖）+
        高级筛选展开 + Top 10 卡片 + 依赖完整性注解;
        useRecommend hook（含 cache_hit 状态）
🟢 GREEN: vitest 组件测试：输入防抖；结果渲染；高级筛选
```

---

## 7. Phase 6: c6 Cold Storage（冷热存储）

### T27 🔴 实现 ArchiveService

- **Capability**: c6 Cold Storage
- **预估**: 3h
- **依赖**: T2
- **关联 contract**: api-contracts.md §6.1-6.5 (archive/restore/disk-usage)
- **文件**: `src-tauri/src/services/model_management/archive_service.rs`

```
🔴 RED: archive_model() — 同盘 rename / 跨盘 copy+delete + tempfile 回滚;
        restore_model() — 反向操作; batch_archive();
        get_disk_usage() — storage × type 二维聚合
🟢 GREEN: 单元测试：同盘 rename；跨盘 copy；已归档拒绝 409；
          磁盘空间聚合正确
```

### T28 🔴 实现归档 API 端点

- **Capability**: c6 Cold Storage
- **预估**: 2h
- **依赖**: T27, T4
- **关联 contract**: api-contracts.md §6.1-6.5
- **文件**: `src-tauri/src/api/models/archive.rs`

```
🔴 RED: POST /api/v1/models/:id/archive + restore;
        POST /api/v1/models/archive (批量);
        GET /api/v1/disk-usage; GET /api/v1/events/archive (SSE)
🟢 GREEN: 契约测试：归档 200；已归档 409；未归档恢复 409；
          批量部分失败；磁盘使用 JSON 结构
```

### T29 🔴 实现前端归档对话框 (ArchiveDialog)

- **Capability**: c6 Cold Storage
- **预估**: 2.5h
- **依赖**: T28, T13
- **关联 contract**: prototypes/archive-dialog.md
- **文件**: `src/components/models/ArchiveDialog.tsx` + `src/hooks/models/useArchive.ts`

```
🔴 RED: ArchiveDialog — 单模型归档确认（同盘/跨盘自动判定）+
        批量归档 + 跨盘 copy 进度 SSE; DiskUsagePanel（饼图 + 条形图）
🟢 GREEN: vitest 组件测试：归档确认；批量选择；进度显示
```

### T30 🔴 实现前端磁盘使用面板 (DiskUsagePanel)

- **Capability**: c6 Cold Storage
- **预估**: 2h
- **依赖**: T28
- **关联 contract**: api-contracts.md §6.4 (disk-usage)
- **文件**: `src/components/models/DiskUsagePanel.tsx`

```
🔴 RED: DiskUsagePanel — 总大小 + storage 分布 + type 分布 +
        storage×type 二维矩阵 + 磁盘分布饼图
🟢 GREEN: vitest 组件测试：数据渲染；饼图数据映射
```

### T31 🔴 实现 DiskUsageService

- **Capability**: c6 Cold Storage
- **预估**: 1h
- **依赖**: T2
- **关联 contract**: api-contracts.md §6.4
- **文件**: `src-tauri/src/services/model_management/disk_usage_service.rs`

```
🔴 RED: get_disk_usage() — 聚合查询：总大小 + by_storage + by_type +
        by_storage_and_type
🟢 GREEN: 单元测试：聚合结果正确
```

---

## 8. Phase 7: c7 Ecosystem（生态下载）

### T32 🔴 扩展 03-task-queue Capability 枚举

- **Capability**: c7 Ecosystem
- **预估**: 1.5h
- **依赖**: 无（在 03-task-queue 模块内修改）
- **关联 contract**: domain-models.md §8.1 (Capability enum)
- **文件**: `src-tauri/src/services/task_queue/capability.rs` (修改 03 模块)

```
🔴 RED: 添加 Capability::ModelDownload variant + as_str() + from_str() +
        handler() 返回 ModelDownloadHandler
🟢 GREEN: 单元测试：ModelDownload 序列化/反序列化；handler 分发正确
```

### T33 🔴 实现 DownloadService + API

- **Capability**: c7 Ecosystem
- **预估**: 2.5h
- **依赖**: T32, T2
- **关联 contract**: api-contracts.md §7.1-7.3 (download + by-hash)
- **文件**: `src-tauri/src/services/model_management/download_service.rs` + `src-tauri/src/api/models/download.rs`

```
🔴 RED: submit_download() — 校验 BLAKE3 格式 → 检查 target_path →
        INSERT aigc_tasks(capability='model-download') → 返回 task_id;
        POST /api/v1/models/civitai/download;
        GET /api/v1/models/civitai/by-hash/:blake3 (占位);
        GET /api/v1/models/by-hash/:hash (本地查询)
🟢 GREEN: 契约测试：下载提交 201；重复 409；BLAKE3 格式错误 400
```

### T34 🔴 实现前端下载对话框 (DownloadDialog)

- **Capability**: c7 Ecosystem
- **预估**: 3h
- **依赖**: T33
- **关联 contract**: prototypes/model-download-dialog.md
- **文件**: `src/components/models/DownloadDialog.tsx` + `src/hooks/models/useDownload.ts`

```
🔴 RED: DownloadDialog — URL 输入 + target_path + expected_blake3 +
        自动填充（from known-models）+ 7 步骤进度 SSE（复用 03）+
        失败重试（指数退避）+ 完成跳转详情
🟢 GREEN: vitest 组件测试：表单验证；进度显示；错误处理
```

### T35 🔴 实现 module-registry 注册 + Workbench 集成

- **Capability**: c7 Ecosystem（横切）
- **预估**: 1.5h
- **依赖**: T13, T15
- **关联 contract**: proposal.md §2.3 (Workbench 接入)
- **文件**: `src/shared/module-registry.tsx` + `src/shared/events.ts`

```
🔴 RED: module-registry.tsx 添加 models 条目（id:'models', icon:'Boxes',
        order:60, B 级懒加载）; events.ts 添加 MODEL_EVENTS 常量
🟢 GREEN: TSC 0 errors；ActivityBar 出现 Boxes 图标；点击渲染 ModelsPage
```

---

## 9. TDD 标记说明

| 标记 | 含义 | 执行顺序 |
|------|------|---------|
| 🔴 RED | 先写测试（或契约测试骨架），确认失败 | 每个 task 第一步 |
| 🟢 GREEN | 实现代码使测试通过 | 每个 task 第二步 |

**约定**: 每个 task 的 🔴RED 步骤在开始编码前执行。42 个契约测试骨架已存在（`src-tauri/tests/model_contract_test.rs`），implement 阶段逐步取消 `#[ignore]` 标记。

---

## 10. 依赖图

```
T1 ──→ T2 ──→ T3 ──→ T4
        │       │
        ▼       ▼
    ┌───┴───────┴───────────────────────────────┐
    │                                            │
    ▼            ▼            ▼        ▼        ▼
Phase 2      Phase 3      Phase 5   Phase 6   Phase 7
T5-T10       T11-T16      T24-T26  T27-T31   T32-T35
    │            │
    │            ▼
    │         Phase 4
    │         T17-T23
    │
    └──── T10 ────┘
```

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 35 task 按 7 capability 拆解：Phase 1 基础(4) + Phase 2 扫描(6) + Phase 3 详情(6) + Phase 4 组织(7) + Phase 5 推荐(3) + Phase 6 冷存储(5) + Phase 7 生态(4) |
