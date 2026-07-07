# Design: 02-asset-management

> **Change**: 02-asset-management | **Capabilities**: C1–C10  
> **阶段**: design | **日期**: 2026-07-06  
> **状态**: 方案对比完成，推荐方案 A（分层实现）  
> **输入**: proposal.md + 10 specs + 4 contracts + 3 prototypes + schema.sql + ARCHITECTURE.md + adr.md + 01-asset-management.md + scaffold-roadmap.md  
> **产出**: design.md（本文件）+ tasks.md

---

## 1. 方案对比

### 1.1 方案 A：分层实现（推荐）

**策略**: 按 Capability 依赖链逐层实现，每层可独立验证：

```
C1 Storage trait → C2 Scanner → C3 Metadata → C4 Thumbnail
       ↓              ↓
   后端 API 层 (Rust Axum handlers)
       ↓
C5 Gallery → C6 Lightbox → C7 Auto-Register → C8 Search → C9 Favorites → C10 Batch
```

**优势**:
- **可测试性**: 每层完成后立即可跑 contract test，不需要等全部完成
- **低风险**: C1 是 C2 的硬依赖，先实现 C1 能立即验证 Storage trait 设计是否合理
- **增量交付**: C1 完成后就可以用 curl 验证挂载点 CRUD；C2 完成后可以跑扫描；C1+C5 就有一个可展示的画廊
- **调试友好**: 问题定位精准——C2 扫描有问题就查 scanner，不会和前端筛选混淆
- **符合 ADR-025**: 契约测试前置门禁天然适合分层——每层先写 contract test 骨架再实现

**劣势**:
- 上下文切换较多：Rust → Rust → Rust → Rust → React → React → React
- 前端 UI 在 C5 之前看不到任何东西（但 C1 可用 curl 验证，不算零反馈）

**时间**: 后端基础 3-4 天 + API 1 天 + 前端 1-2 天 = 5-7 天（与 proposal 一致）

---

### 1.2 方案 B：全量同步

**策略**: 一次性实现所有后端 service + API handler → 一次性实现所有前端组件

```
全部后端 (C1-C4 + API) → 全部前端 (C5-C10)
```

**优势**:
- 上下文切换少：专注 Rust 几天，然后专注 React 几天
- 后端完成时可以一次性用 curl 验证所有端点
- 前端可以一次拿到所有 API 端点做集成

**劣势**:
- **高风险**: 后端全部写完才验证，如果 C1 Storage trait 设计有问题，C2-C4 全部要返工
- **调试困难**: 前端全部组件一次性写完后调试，问题来源可能是 C1-C10 任意一处
- **违反 ADR-025**: 契约测试前置门禁在"全部先写后端"模式下变成事后补测试
- **无增量交付**: 在全部完成前，没有可展示的中间产出
- **估时膨胀**: 全量同步容易低估集成时间，实际 7-10 天

---

### 1.3 对比矩阵

| 维度 | 方案 A（分层） | 方案 B（全量同步） |
|------|:-----------:|:-------------:|
| 风险 | 🟢 低（逐层验证） | 🔴 高（全量集成验证） |
| 可测试性 | 🟢 每层独立 contract test | 🟡 仅全量后测试 |
| 增量交付 | 🟢 C1 即可 curl 验证 | 🔴 全部完成才有 |
| 上下文切换 | 🟡 较多（前后端交替） | 🟢 少 |
| 调试难度 | 🟢 问题定位精准 | 🔴 多源排查 |
| ADR-025 合规 | 🟢 天然适配 | 🔴 事后补测 |
| 估时 | 5-7 天 | 7-10 天 |

### 1.4 推荐：方案 A（分层实现，闭环优先）

理由：
1. **架构约束**: C1 → C2 → C3 → C4 是硬依赖链，分层实现是唯一安全的方式
2. **ADR-025 契约门禁**: 要求"实现前必须有测试骨架"，分层实现让每层都能在实现前写好 contract test
3. **现有设计模式验证**: ARCHITECTURE.md §5 已定义「注册表模式」用于 MetadataExtractor、「策略模式」用于 Storage trait、「观察者模式」用于 SSE 进度——分层实现让这些模式逐一落地验证
4. **风险缓解**: proposal.md §5 列出的 4 个风险（ffmpeg 未安装、大目录耗时、PNG 非标准 chunk、缩略图磁盘占用）在分层模式下可以逐层暴露和缓解

**V7.1 闭环优先策略（NEW）**:
分层实现中，优先完成最小业务闭环（S1→S5），确保用户从打开应用到预览第一个资产的全链路可达，再补充 P1 扩展功能。

```
优先级:
  P0（闭环阻断，先做）: C1 后端 + C1 前端UI + C2 + C5 + C6
  P1（闭环后补）:      C3 + C4 + C7 + C8 + C9 + C10
```

---

## 2. 架构决策

### 2.1 Rust 模块拆分

```
src-tauri/src/
├── services/
│   ├── mod.rs                     # 已有
│   ├── plugin_registry.rs         # 已有 (01)
│   ├── storage/                   # ★ C1 新增
│   │   ├── mod.rs                 # Storage trait 定义 + LocalStorage
│   │   └── local.rs               # LocalStorage impl (std::fs + walkdir)
│   └── scanner/                   # ★ C2-C4 新增
│       ├── mod.rs                 # ScannerService 核心引擎
│       ├── metadata/              # ★ C3
│       │   ├── mod.rs             # MetadataExtractor trait + Registry
│       │   ├── png.rs             # PNG AIGC chunk 提取
│       │   ├── video.rs           # ffprobe 视频元数据
│       │   ├── audio.rs           # ffprobe 音频元数据
│       │   ├── text.rs            # 文本编码/行数检测
│       │   └── model3d.rs         # 3D 格式检测（Phase 1 基础）
│       └── thumbnail.rs           # ★ C4: image-rs + ffmpeg
├── api/
│   ├── mod.rs                     # ★ 更新: 注册 assets + storage_mounts 路由
│   ├── health.rs                  # 已有 (01)
│   ├── plugins.rs                 # 已有 (01)
│   ├── events.rs                  # 已有 (01)
│   ├── assets.rs                  # ★ C2/C5-C10: 资产 CRUD + 扫描触发 + SSE
│   └── storage_mounts.rs          # ★ C1: 挂载点 CRUD + verify
└── models/
    ├── mod.rs                     # ★ 更新: 注册 asset 模型
    ├── common.rs                  # 已有 (01)
    ├── asset.rs                   # ★ 新增: AssetRow/AssetDetail/AssetSummary/AigcMetaRow
    └── storage_mount.rs           # ★ 新增: StorageMountRow/StorageMountDetail
```

**遵循 ADR**:
- **ADR-008**: 每个文件 ≤ 400 行。`scanner/mod.rs` 可能接近上限，届时拆分为 `scan_engine.rs` + `progress.rs`
- **ADR-014**: Storage trait 自研，不绑定 stowage。Phase 1 仅 `LocalStorage`（`std::fs` 零额外依赖）
- **ADR-007**: SSE 通过 `tokio::sync::broadcast` → Axum SSE handler

### 2.2 前端组件拆分

```
src/
├── shared/
│   ├── api-client.ts              # 已有 (01) — 复用
│   ├── events.ts                  # ★ 更新: 添加 asset/scan/mount 事件订阅
│   ├── hooks/
│   │   ├── useAssets.ts           # ★ 新增: 资产列表查询 hook
│   │   ├── useAssetDetail.ts      # ★ 新增: 资产详情 + aigc_meta
│   │   ├── useScanProgress.ts     # ★ 新增: SSE 扫描进度订阅
│   │   └── useStorageMounts.ts    # ★ 新增: 挂载点 CRUD hook
│   ├── types/
│   │   ├── common.ts              # 已有 (01)
│   │   ├── plugin.ts              # 已有 (01)
│   │   └── asset.ts               # ★ 新增: 与 domain-models 对齐的前端类型
│   └── stores/
│       ├── layoutStore.ts         # 已有 (01)
│       ├── pluginStore.ts         # 已有 (01)
│       └── assetStore.ts          # ★ 新增: 资产筛选状态 + 多选状态 (Zustand)
├── components/
│   └── assets/                    # ★ C5-C10 全部新增
│       ├── AssetGrid.tsx          # C5: 网格视图
│       ├── AssetList.tsx          # C5: 列表视图
│       ├── AssetCard.tsx          # C5: 资产卡片（网格/列表通用）
│       ├── AssetToolbar.tsx       # C5: 工具栏（搜索 + 筛选 + 排序 + 视图切换）
│       ├── AssetLightbox.tsx      # C6: 全屏预览
│       ├── MetadataSidebar.tsx    # C6: 元数据侧边栏
│       ├── MediaRenderer.tsx      # C6: 多类型媒体渲染器
│       ├── SearchBar.tsx          # C8: 搜索栏（防抖 300ms）
│       ├── FilterBar.tsx          # C8: 类型筛选 + 收藏开关
│       ├── SortSelector.tsx       # C8: 排序下拉
│       ├── FavoriteButton.tsx     # C9: 收藏星标按钮
│       ├── BatchToolbar.tsx       # C10: 批量操作工具栏
│       ├── BatchDeleteDialog.tsx  # C10: 批量删除确认对话框
│       ├── EmptyState.tsx         # 空状态占位
│       ├── LoadingSkeleton.tsx    # 加载骨架屏
│       └── ErrorState.tsx         # 错误状态
└── pages/
    └── AssetsPage.tsx             # ★ 重写: 集成所有 C5-C10 组件
```

**遵循 ADR**:
- **ADR-020**: assetStore 使用 Zustand，独立于 layout/plugin stores，避免交叉重渲染
- **ADR-021**: 颜色规范参照 prototypes 中定义的 Tailwind classes（slate-900 卡片、green-500/50 hover 边框等）

### 2.3 数据流

```
┌──────────────────────────────────────────────────────────────────────┐
│                         数据流全景                                    │
│                                                                      │
│  用户操作                                                             │
│    │                                                                 │
│    ├─ 添加挂载点 ──→ POST /storage-mounts ──→ StorageMountService     │
│    │                    ──→ INSERT storage_mounts                     │
│    │                    ──→ emit mount:created                        │
│    │                                                                 │
│    ├─ 触发扫描 ──→ POST /storage-mounts/:id/scan                     │
│    │               ──→ ScannerService.start(mount_id)                 │
│    │                   │                                              │
│    │                   ├─ walkdir 遍历文件                             │
│    │                   ├─ 三级跳过 (mtime → size → hash)              │
│    │                   ├─ MetadataExtractorRegistry.extract()         │
│    │                   ├─ ThumbnailGenerator.generate()               │
│    │                   ├─ INSERT/UPDATE assets + aigc_meta (同事务)    │
│    │                   ├─ broadcast::send(scan:progress)               │
│    │                   └─ 完成: 清理孤立 → emit scan:completed         │
│    │                                                                 │
│    └─ 浏览资产 ──→ GET /assets?page=&file_type=&search=...           │
│                    ──→ AssetService.list(query)                       │
│                    ──→ SELECT ... FROM assets LEFT JOIN aigc_meta     │
│                    ──→ ApiResponse<PaginatedAssets>                   │
│                                                                      │
│  SSE 推送                                                             │
│    broadcast::Sender ──→ Axum SSE handler                            │
│      ──→ GET /assets/stream (text/event-stream)                      │
│      ──→ 前端 EventSource ──→ events.ts ──→ CustomEvent              │
│      ──→ useScanProgress hook ──→ 进度条更新                          │
│                                                                      │
│  React 状态                                                           │
│    assetStore (Zustand)                                               │
│      ├─ filters: { fileType, search, favoriteOnly, sortBy, sortOrder }│
│      ├─ selection: Set<number>  (多选模式)                            │
│      ├─ viewMode: 'grid' | 'list'                                    │
│      └─ lightbox: { isOpen, currentIndex, assets[] }                 │
│                                                                      │
│    useAssets hook (@tanstack/react-query)                             │
│      ├─ queryKey: ['assets', filters, page]                          │
│      ├─ queryFn: apiClient.get('/api/v1/assets', { params })         │
│      └─ 自动缓存 + 后台刷新                                           │
└──────────────────────────────────────────────────────────────────────┘
```

### 2.4 复用现有轮子

| 轮子 | 路径 | 复用方式 |
|------|------|----------|
| DB 连接池 | `db/pool.rs` | ScannerService/AssetService/StorageMountService 通过 `AppState.pool` 注入 |
| 配置 | `config.rs` | `AppConfig.data_dir` 用于缩略图缓存路径 |
| 错误处理 | `utils/error.rs` | 新增 8 个资产错误码（101001–101008），复用 AppError 四级分类 + IntoResponse |
| API 客户端 | `src/shared/api-client.ts` | 所有前端 hook 通过 `apiClient.get/post/patch/delete` 调用 |
| 事件总线 | `src/shared/events.ts` | 扩展 SSE 连接（`/api/v1/assets/stream`）+ CustomEvent 桥接 |
| SSE 模式 | `api/events.rs` | 复用 broadcast channel + Axum SSE 模式（30s heartbeat） |
| 诊断反馈 | `src/support/feedbackNotifier.ts` | `reportApiError` 已注入 api-client，资产 API 错误自动报告 |

---

## 3. 关键设计权衡

### 3.1 缩略图：同步生成 vs 异步队列

| 维度 | 同步生成（推荐） | 异步队列 |
|------|:-----------:|:-----:|
| 复杂度 | 🟢 简单：扫描循环内直接调用 image-rs/ffmpeg | 🔴 高：需要任务队列 + Worker + 状态管理 |
| 延迟 | 🟡 单张 <500ms（图片）/ <2s（视频），扫描整体会慢 | 🟢 扫描快速返回，缩略图后台生成 |
| 用户体验 | 🟡 扫描进度条反映真实进度 | 🟢 扫描快速完成但缩略图可能暂时缺失 |
| 错误处理 | 🟢 同步：缩略图失败当场记录 warning | 🔴 异步：需要重试机制 + 失败队列 |
| Phase 1 适合度 | 🟢 完全满足 proposal 要求（1000 文件 <5s 扫描 + 缩略图） | 🔴 过度设计，03-task-queue 未实现 |

**推荐**: 同步生成。Phase 1 无任务队列（03-task-queue 是独立阶段），引入异步队列会引入未实现的依赖。同步方式下扫描进度条天然反映实际进度。后续 Phase 2 可迁移到异步。

### 3.2 扫描方式：walkdir 全量 vs 增量（mtime）

| 维度 | 全量扫描 | mtime 增量（推荐） |
|------|:-----:|:-----------:|
| 首次扫描 | 相同 | 相同 |
| 二次扫描 (1000 文件，0 变更) | 1000 次 DB 查询 | 1000 次 mtime 比对（fs::metadata），0 次 DB 查询 |
| CPU 消耗 | 每次都 SHA256 | 仅变更文件 SHA256 |
| 实现复杂度 | 🟢 简单 | 🟡 需要 mtime 比对逻辑 |

**推荐**: mtime 增量。proposal 明确要求"三级跳过：mtime 未变 → size 未变 → SHA256 未变"。C2 spec I1 也定义了三级策略。对于创作者反复扫描同一目录的常见场景，增量模式能带来 10-100x 的性能提升。

### 3.3 前端大数据：无限滚动 vs 虚拟滚动

| 维度 | 无限滚动 | 虚拟滚动（推荐） |
|------|:-----:|:-----------:|
| >500 资产 | 🔴 大量 DOM 节点，滚动卡顿 | 🟢 仅渲染可视区域 (~20 个节点) |
| 实现复杂度 | 🟢 简单：IntersectionObserver + 追加数据 | 🟡 需要虚拟滚动库或自研 |
| 搜索/筛选 | 🟢 直接操作数据 | 🟡 需要配合虚拟列表重新计算 |
| proposal 要求 | ❌ 不满足 NFR（>500 资产需虚拟滚动） | ✅ 满足 NFR |

**推荐**: 虚拟滚动。proposal §2.2 NFR 明确要求"虚拟滚动（>500 资产时）"。推荐使用 `@tanstack/react-virtual`（与已有的 `@tanstack/react-query` 同生态），轻量且支持动态行高。

### 3.4 搜索：SQL LIKE vs FTS5

| 维度 | SQL LIKE（推荐） | FTS5 |
|------|:-----------:|:---:|
| 实现复杂度 | 🟢 简单：`WHERE file_name LIKE ? OR prompt LIKE ?` | 🔴 需要 FTS5 虚拟表 + 触发器同步 |
| 中文搜索 | 🟡 LIKE 可用但无分词 | 🟢 需额外分词器 |
| Phase 1 适合度 | 🟢 完全满足（C8 spec 明确 LIKE） | 🔴 Phase 2 计划 |

**推荐**: SQL LIKE。C8 spec I1 明确使用 LIKE，FTS5 已标记为 Phase 2。参数化查询（`LIKE ?`）天然防 SQL 注入。

---

## 4. 关键流程设计

### 4.1 扫描流程详细设计

```
POST /api/v1/storage-mounts/:id/scan
  │
  ├─ 1. 校验
  │   ├─ 挂载点存在？ → 否 → 404 (101007)
  │   ├─ enabled=true？ → 否 → 400
  │   ├─ 已有扫描进行中？ → 是 → 409 (101005)
  │   └─ base_path 可读？ → 否 → 502 (101006)
  │
  ├─ 2. 生成 scan_id (UUID v4)
  ├─ 3. spawn tokio::task（不阻塞请求线程）
  │   │
  │   ├─ 3.1 遍历: walkdir(base_path).filter(非隐藏文件).filter(已知扩展名)
  │   ├─ 3.2 统计 total = 文件数
  │   ├─ 3.3 emit scan:started → broadcast
  │   │
  │   ├─ 3.4 每 100 个文件一个事务批次:
  │   │   │
  │   │   ├─ BEGIN TRANSACTION
  │   │   ├─ 对批次内每个文件:
  │   │   │   ├─ 查询 DB: SELECT id, file_hash, modified_time FROM assets WHERE file_path = ?
  │   │   │   ├─ 三级跳过:
  │   │   │   │   ├─ Level 1: mtime 未变 → skipped++, continue
  │   │   │   │   ├─ Level 2: size 未变 → 重新 SHA256
  │   │   │   │   │   ├─ hash 未变 → skipped++, continue
  │   │   │   │   │   └─ hash 变更 → updated++
  │   │   │   │   └─ Level 3: mtime+size 变更 → new/updated
  │   │   │   ├─ 提取元数据 (MetadataExtractorRegistry)
  │   │   │   │   └─ 提取失败 → warning 日志，继续入库
  │   │   │   ├─ 生成缩略图 (图片/视频)
  │   │   │   │   └─ 生成失败 → warning 日志，thumbnail_path = NULL
  │   │   │   ├─ INSERT/UPDATE assets
  │   │   │   ├─ 如有 AIGC meta → INSERT/UPDATE aigc_meta
  │   │   │   └─ emit scan:progress → broadcast
  │   │   ├─ COMMIT
  │   │   └─ 每批次后 yield 给 tokio runtime（避免阻塞其他任务）
  │   │
  │   ├─ 3.5 清理孤立记录:
  │   │   └─ DELETE FROM assets WHERE mount_id = ? AND file_path NOT IN (当前文件列表)
  │   │
  │   ├─ 3.6 emit scan:completed → broadcast
  │   └─ 3.7 更新 storage_mounts.last_scanned_at
  │
  └─ 4. 返回 202 { scan_id, message: "扫描已启动" }
```

### 4.2 缩略图缓存路径策略

```
{data_dir}/thumbnails/{hash_prefix}/{full_hash}.webp

示例:
  SHA256 = "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0"
  路径 = /data/thumbnails/a1/a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0.webp

优势:
  - hash 前缀分片避免单目录文件过多
  - 同一文件（相同 SHA256）共享缩略图
  - 资产删除时同步删除缩略图（如无其他资产引用）
```

### 4.3 前端状态管理设计

```typescript
// assetStore.ts (Zustand)
interface AssetStore {
  // 筛选状态
  filters: {
    fileType: AssetFileType[];    // 多选类型
    search: string;               // 搜索关键词
    favoriteOnly: boolean;        // 仅收藏
    sortBy: 'name' | 'date' | 'size' | 'type';
    sortOrder: 'asc' | 'desc';
  };
  
  // 视图状态
  viewMode: 'grid' | 'list';
  
  // 多选状态 (C10)
  selectionMode: boolean;
  selectedIds: Set<number>;
  lastSelectedIndex: number | null;  // Shift 范围选择
  
  // Lightbox 状态 (C6)
  lightbox: {
    isOpen: boolean;
    currentIndex: number;
    assets: AssetSummary[];  // 当前浏览列表
  } | null;
  
  // 操作
  setFilter: (key, value) => void;
  resetFilters: () => void;
  toggleViewMode: () => void;
  enterSelectionMode: () => void;
  exitSelectionMode: () => void;
  toggleSelect: (id: number) => void;
  rangeSelect: (fromIndex: number, toIndex: number) => void;
  openLightbox: (assets: AssetSummary[], index: number) => void;
  closeLightbox: () => void;
  navigateLightbox: (direction: 'prev' | 'next') => void;
}
```

---

## 5. 文档影响清单

> [MUST] 以下清单通过查询 `docs/` 目录索引确认，覆盖所有需同步的持久文档。

| # | 文档 | 路径 | 变更范围 | 同步时机 |
|---|------|------|----------|----------|
| 1 | 资产管理模块 | `docs/modules/01-asset-management.md` | 实施状态从 🟡→🟢；API 端点路径对齐 contracts；事件定义补全；验证规则同步；数据模型字段对齐（parent_path/file_ext 等 15+ 差异） | DOC SYNC #2（代码完成后） |
| 2 | 架构总览 | `docs/ARCHITECTURE.md` | §1.1 后端模块表新增 services/storage + services/scanner + api/assets + api/storage_mounts 行，状态标记为 🟢 已实现；§4.3 资产管理行 Contract 完成标记更新为 Implemented | DOC SYNC #2 |
| 3 | 实施路线图 | `docs/scaffold-roadmap.md` | 阶段 1 任务表（1.1-1.11）更新为 🟢 已完成；阶段 1 整体标记完成 | DOC SYNC #2 |
| 4 | 文档索引 | `docs/README.md` | 02-asset-management 行状态从 🟡 Contract 完成 → 🟢 已完成 | DOC SYNC #2 |
| 5 | 测试质量门禁 | `docs/test-plan/quality-gating.md` | 如有新增测试策略（contract test 骨架路径、E2E 覆盖），更新测试矩阵 | DOC SYNC #2（如需） |
| 6 | 数据库 Schema | `docs/contracts/schema.sql` | 不变更（DDL 已在 01-scaffold-foundation 创建，字段与 contracts 一致） | 无需同步 |
| 7 | ADR | `docs/adr.md` | 不变更（所有相关 ADR 已采纳，无需新决策） | 无需同步 |

**DOC SYNC #1 遗留差异**: `01-asset-management.md` 中 15+ 差异（API 路径 `/api/v1/assets/scan` vs contracts 的 `/api/v1/storage-mounts/:id/scan`、事件定义不完整、数据模型字段缺失 parent_path/file_ext 等）已在 DOC SYNC #1 审计中标记，将在 DOC SYNC #2（代码完成后）统一同步。contracts 为权威来源。

---

## 6. AOP POST 自检

> 在移交 implementer 前，执行以下自检（V7 要求）。

| # | 检查项 | 状态 | 证据 |
|---|--------|:----:|------|
| 1 | 方案对比 ≥ 2 | ✅ | §1: 方案 A（分层）vs 方案 B（全量同步），含对比矩阵 |
| 2 | 推荐方案有明确理由 | ✅ | §1.4: 4 条理由（架构约束 + ADR-025 + 设计模式验证 + 风险缓解） |
| 3 | 引用 Ponytail 决策阶梯 | ✅ | §2: 引用了 ADR-008/014/007/020/021/025 |
| 4 | 关键设计权衡 ≥ 3 | ✅ | §3: 同步 vs 异步缩略图、全量 vs 增量扫描、无限 vs 虚拟滚动、LIKE vs FTS5 |
| 5 | 文档影响清单覆盖 modules/ | ✅ | §5: 01-asset-management.md 变更范围明确 |
| 6 | 文档影响清单覆盖 ARCHITECTURE.md | ✅ | §5: §1.1 模块表 + §4.3 状态更新 |
| 7 | 文档影响清单覆盖 scaffold-roadmap.md | ✅ | §5: 阶段 1 任务表更新 |
| 8 | 文档影响清单覆盖 test-plan/ | ✅ | §5: quality-gating.md 测试矩阵更新（如需） |
| 9 | 文档影响清单覆盖 README.md | ✅ | §5: 状态更新 |
| 10 | contracts 引用一致性 | ✅ | API 端点、事件、模型与 4 contracts 一致 |
| 11 | 现有轮子复用声明 | ✅ | §2.4: 6 个现有轮子复用方式明确 |
| 12 | 非功能性需求覆盖 | ✅ | §3: 虚拟滚动（>500）、缩略图缓存、扫描性能 |

**自检结论**: ✅ 12/12 通过。可以移交 implementer。

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 方案对比（A vs B）+ 架构决策（模块拆分/组件拆分/数据流/轮子复用）+ 4 个设计权衡 + 扫描流程 + 缩略图策略 + 前端状态管理 + 文档影响清单 + AOP 自检 |
