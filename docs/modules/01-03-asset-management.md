---
layer: fact
---

# 模块 1: 资产管理

> **版本**: v3.0.0-alpha.19
> **依赖**: 文件系统抽象层（Storage trait）、插件系统
> **被依赖**: AI服务、任务队列、标签系统、Workbench App Shell（00-02-app-shell）
> **Workbench 嵌入**: `AssetsModuleView` (Tab) + `sidebar-explorer`/`sidebar-filter` (Sidebar Tabs) + `AssetDetailRightPanel` (RightPanel)
> **26-ui-redesign 增量**: 🟢 AssetDetailRightPanel（资产详情面板）+ AssetCard Badge（生成参数/模型标签）+ SidebarExplorer 树形目录增强 + AssetToolbar 优化

## §0 摘要

- **功能**: 资产存储挂载 + 扫描 + 元数据提取 + 缩略图 + CRUD + SSE scan_stream
- **职责**: 平台基础数据层；只读索引；不执行 AI 生成；不打标签
- **DoD**: Storage trait + 5 提取器 + 11 REST 端点 + WebP 400px 缩略图

> **何时读**: 改资产扫描/索引/元数据/缩略图 / 接入新文件类型 / Workbench 嵌入资产模块
> **不读**: 写 AI 服务 / 任务队列 / 标签系统功能 | [返回 INDEX](../INDEX.md)

---

## 1. 职责边界

资产管理是平台的基础数据层。它负责发现、索引和检索用户的所有 AIGC 资产文件。

**做什么**:
- 管理存储挂载点（本地路径、SFTP、S3 等）
- 递归扫描挂载点下的文件
- 提取通用元数据（大小、修改时间、MIME、hash）
- 提取 AIGC 专用元数据（prompt、seed、model、workflow）
- 生成缩略图
- 提供资产的 CRUD 和查询接口
- **25 增量**: 提供基于 SHA256 `file_hash` 的重复检测 + 分组去重（单事务整批 + 缩略图 best-effort + 跨盘保护，与扫描互斥）

**不做什么**:
- 不修改源文件（资产管理是只读索引，**25 增量例外**: 去重执行时仅删 DB 记录 + 缩略图，不删源文件）
- 不打标签（标签系统独立模块）
- 不执行 AI 生成（任务队列负责）

---

## 2. 设计模式

| 模式 | 场景 | 实现 |
|------|------|------|
| **注册表模式** | MetadataExtractorRegistry 按类型注册提取器 | HashMap<MimePattern, Box<dyn Extractor>> |
| **观察者模式** | 扫描进度推送 / **去重 SSE 进度（25 增量）** | Scanner → broadcast::Sender → SSE |
| **策略模式** | 不同存储后端 / **dedupe strategy: keep_newest / keep_oldest / keep_all（25 增量）** | Storage trait + LocalStorage/SftpStorage/... / **`DedupeStrategy` enum + 共享 `partition_groups()`** |
| **适配器模式** | 统一 Storage trait 对外接口 | |
| **应用层互斥** | **25 增量** dedupe 与扫描互斥 | `tokio::sync::Mutex<()>` + `try_lock` 立即 409 |

---

## 3. 数据模型

> **Database Schema**: 完整 DDL（含 FK 约束、索引）见项目 contracts 目录（通过 `python query-index.py --file contracts/schema.sql` 或 doc-map-manager 索引查询）。本节只展示与资产直接相关的表。

### 3.1 核心表

**assets**（DDL 权威: schema.sql §1）: `id PK, file_path, file_name, file_size, file_hash SHA256, mime_type, file_type, thumbnail_path, is_favorite, technical_meta JSON, mount_id FK→storage_mounts ON DELETE SET NULL, created_at, updated_at`

> **25 增量 — 去重复用**:
> - `assets.file_hash` 已有索引 `idx_assets_file_hash` (schema.sql:32)，重复组查询 (`GROUP BY file_hash HAVING COUNT(*) > 1`) 走索引，**零迁移**
> - 去重无新表：`DuplicateGroup` 为运行时聚合结构（不持久化），由 `DedupeGroup { file_hash, count, total_size, earliest_modified, latest_modified, mount_ids[], items[] }` 在 `GET /duplicates` 响应中内嵌返回
> - 跨盘识别靠 `mount_id` 多值 → `mount_ids.len() > 1` 即为跨盘组，**全跳进 `skipped[]`**（ADR-5，优先级 > strategy）

**aigc_meta**（1:1 assets, DDL 权威: schema.sql §2）: `id PK, asset_id FK→assets UNIQUE ON DELETE CASCADE, source_tool, model_name, prompt, negative_prompt, steps, sampler, cfg_scale, seed, width, height, workflow_json, raw_parameters, extracted_at`

**storage_mounts**（DDL 权威: schema.sql §11）: `id TEXT PK, name, mount_type (local/sftp/s3/webdav), connection_string, credentials_encrypted, base_path, enabled, scan_interval, last_scanned_at`

> 注意: `tags` / `asset_tags` / `tag_categories` 属于标签系统模块（01-02-tag-system），资产模块只持有 `asset_id` 作为外键目标。
> 默认挂载点（`is_default` 字段、`DEFAULT_ASSETS_DIR` 配置项、启动自动初始化、删除 403 保护等）由独立的 03-default-asset-mount change 负责，详见该 change 的 patch 文档。

### 3.2 Rust 领域模型（实际代码结构）

> 源文件: `src-tauri/src/models/asset.rs`, `aigc_meta.rs`, `storage_mount.rs`, `scanner.rs`

领域模型（通过 sqlx::FromRow 直接映射 DTO）：

- `AssetRow` / `AssetSummary` / `AssetDetail` — assets 表
- `AigcMetaSummary` — aigc_meta 表（不含 id/asset_id/vision_description）
- `StorageMountRow` / `StorageMountDetail` — storage_mounts 表（含 asset_count）
- `ScanEvent` 枚举 — 5 variants: Started/Progress/Completed/Error/Stopped
---

## 4. Storage Trait（文件系统抽象）

> 此为 Storage trait 的**权威定义**。其他文档引用此节，不应重复定义。
> 源文件: `src-tauri/src/services/storage/mod.rs`

```rust
pub trait Storage: Send + Sync {
    async fn list(&self, path: &Path) -> Result<Vec<FileEntry>, AppError>;
    async fn get(&self, path: &Path) -> Result<Vec<u8>, AppError>;
    async fn put(&self, path: &Path, data: &[u8]) -> Result<(), AppError>;
    async fn delete(&self, path: &Path) -> Result<(), AppError>;
    async fn exists(&self, path: &Path) -> Result<bool, AppError>;
    async fn stat(&self, path: &Path) -> Result<FileMetadata, AppError>;
}

pub struct FileEntry {
    pub path: String, pub name: String, pub size: u64,
    pub modified: Option<String>, pub is_dir: bool,
}

pub struct FileMetadata {
    pub size: u64, pub modified: Option<String>,
    pub created: Option<String>, pub is_readable: bool,
}
```

方法列表:
| 方法 | 返回 | 说明 |
|------|------|------|
| `list` | `Vec<FileEntry>` | 目录枚举（非递归，调用方自行递归） |
| `get` | `Vec<u8>` | 读取文件全部字节（缩略图生成、元数据提取） |
| `put` | `()` | 写入文件（任务产出入库、插件数据持久化） |
| `delete` | `()` | 删除文件（资产删除时同步清理） |
| `exists` | `bool` | 快速存在性检查 |
| `stat` | `FileMetadata` | 文件元数据（扫描阶段判断是否更新） |

**实现清单**:
| 实现 | Feature Gate | 依赖 | Phase |
|------|-------------|------|-------|
| `LocalStorage` | 默认 | std::fs + walkdir | Phase 1 |
| `SftpStorage` | `sftp` | ssh2 crate | Phase 2 |
| `S3Storage` | `s3` | rust-s3 crate | Phase 2 |

---

## 5. 元数据提取器

> 源文件: `src-tauri/src/services/scanner/metadata/` — 5 个提取器模块

### 5.1 提取器注册

```rust
// metadata/mod.rs
pub trait MetadataExtractor: Send + Sync {
    fn supported_types(&self) -> Vec<AssetFileType>;
    fn extract(&self, path: &Path) -> Result<ExtractedMeta, AppError>;
}

pub struct ExtractedMeta {
    pub aigc: Option<AigcMetaSummary>,
    pub technical: Option<serde_json::Value>,
}
```

### 5.2 提取器矩阵

| 提取器 | 文件 | 支持类型 | 提取内容 | 条件 |
|--------|------|---------|----------|------|
| `PngMetadataExtractor` | `png.rs` | Image (PNG/JPEG) | prompt, seed, model, workflow | 仅当文件包含 AIGC metadata chunk |
| `VideoMetadataExtractor` | `video.rs` | Video (MP4/MOV/WebM/...) | duration, codec, fps, resolution | 依赖 ffprobe |
| `AudioMetadataExtractor` | `audio.rs` | Audio (MP3/WAV/FLAC/...) | duration, codec, sample_rate, bitrate | 依赖 ffprobe |
| `TextMetadataExtractor` | `text.rs` | Text | encoding, line_count | 无外部依赖 |
| `ModelMetadataExtractor` | `model3d.rs` | Model3d (GLB/FBX/...) | format, poly_count（文件头解析） | Phase 1 仅基础格式检测 |

---

## 6. API 设计

> **权威来源**: 02-asset-management change 下的 api-contracts.md（通过 doc-map-manager 索引 `02-asset-management contracts` 定位）
> **实际实现**: `src-tauri/src/api/assets.rs` + `src-tauri/src/api/storage_mounts.rs`  
> **路由注册**: `src-tauri/src/api/mod.rs` (build_router)

### 6.1 资产端点（6 + 3 = 9，**25 增量追加 3 端点**）

| 方法 | 路径 | Handler | 说明 |
|------|------|---------|------|
| GET | `/api/v1/assets` | `list_assets` | 资产列表（分页+筛选+排序+搜索，**25 增量**: 加 `duplicates_only: Option<bool>` 向后兼容字段）|
| GET | `/api/v1/assets/:id` | `get_asset` | 资产详情（含 aigc_meta，缩略图通过 `thumbnail_path` 字段返回） |
| DELETE | `/api/v1/assets/:id` | `delete_asset` | 删除资产（CASCADE aigc_meta + 清理缩略图） |
| PATCH | `/api/v1/assets/:id/favorite` | `toggle_favorite` | 切换收藏状态 |
| GET | `/api/v1/assets/stream` | `scan_stream` | SSE 扫描进度流（30s heartbeat） |
| POST | `/api/v1/assets/batch` | `batch_delete` | 批量删除（尽力而为） |
| **GET** | **`/api/v1/assets/duplicates`** | **`list_duplicates`** | **25 增量**: 重复组查询（按 `file_hash` 分组，`?file_type=image,video` + `?page=&page_size=`）|
| **POST** | **`/api/v1/assets/dedupe`** | **`dedupe`** | **25 增量**: 去重执行（`{strategy, file_type, preview}` body；单事务整批 + 缩略图 best-effort + 跨盘保护）|
| GET | `/api/v1/assets?duplicates_only=1` | `list_assets` 复用 | **25 增量**: 列表过滤（向后兼容 `duplicates_only=1` 仅显示有重复的资产）|

**筛选参数**: `page`, `page_size`(1-100), `file_type`, `search`(≤200字符), `favorite_only`, `sort_by`(name/date/size/type), `sort_order`, `mount_id`, **`duplicates_only`**（25 增量）

### 6.2 存储挂载端点（5）

| 方法 | 路径 | Handler | 说明 |
|------|------|---------|------|
| GET | `/api/v1/storage-mounts` | `list_mounts` | 挂载点列表（含 asset_count） |
| POST | `/api/v1/storage-mounts` | `create_mount` | 创建挂载点（Phase 1 仅 local） |
| GET | `/api/v1/storage-mounts/:id` | `get_mount` | 挂载点详情 |
| PUT | `/api/v1/storage-mounts/:id` | `update_mount` | 更新挂载点（部分更新） |
| DELETE | `/api/v1/storage-mounts/:id` | `delete_mount` | 删除挂载点（FK SET NULL） |

### 6.3 扫描操作端点（2）

| 方法 | 路径 | Handler | 说明 |
|------|------|---------|------|
| POST | `/api/v1/storage-mounts/:id/scan` | `trigger_scan` | 触发扫描（返回 202 + scan_id） |
| POST | `/api/v1/storage-mounts/:id/verify` | `verify_mount` | 验证连接（检查路径可读+文件计数） |

**总计**: 13 个端点（6 assets + 5 storage-mounts + 2 scan），与 contracts 1:1 对齐。

---

## 7. 关键流程

### 7.1 扫描流程

```
POST /api/v1/storage-mounts/:id/scan
  → 校验挂载点存在 + enabled + 无并发扫描
  → tokio::spawn 异步执行:
      1. walkdir 遍历（过滤隐藏文件 / SYSTEM_FILES / IGNORED_DIRS）
      2. AssetFileType::from_ext() 过滤未知扩展名
      3. 三级跳过: mtime → size → SHA256
      4. MetadataExtractor 提取元数据（PNG AIGC chunk / ffprobe / 文本）
      5. Image+AIGC chunk → 写入 aigc_meta 表
      6. 缩略图 → {data_dir}/thumbnails/{hash[:2]}/{hash}.webp
      7. BATCH_SIZE=100 批量事务 + SSE Progress 推送
  → 完成后：清理孤立记录 → Completed 事件 → 更新 last_scanned_at

并发控制: active_scans: Arc<Mutex<HashSet<String>>>
取消支持: cancel_tx (watch channel)
```

### 7.2 重复检测与去重流程（**25 增量**，2026-07-19 计划 + Code 阶段实现完成）

```
GET /api/v1/assets/duplicates?file_type=image,video
  → list_duplicates(Query)
  → 纯查询（不持 dedupe_lock）
  → SQL: SELECT file_hash, COUNT(*), MIN/MAX(modified_time),
              json_group_array(DISTINCT mount_id) AS mount_ids
         FROM assets
         WHERE file_type IN ('image','video') AND file_hash IS NOT NULL
         GROUP BY file_hash
         HAVING COUNT(*) > 1
         ORDER BY COUNT(*) DESC
         LIMIT ? OFFSET ?
  → for each group: 子查询 items (id, file_path, file_size,
                                       modified_time, tag_count, thumbnail_path)
  → 200 OK { data: { groups: [...], total_groups, total_duplicates } }

POST /api/v1/assets/dedupe { strategy, file_type, preview }
  → dedupe(Json<DedupeRequest>)
  → (1) try_lock(dedupe_lock) → 失败立即 409 (与扫描互斥)
  → (2) DedupeService::execute()
      → [BEGIN TRANSACTION]
      → (a) 重复组查询（同 GET /duplicates）
      → (b) cross_mount_filter: 跨盘组 (mount_ids.len() > 1) → skipped[]
      → (c) 应用 strategy:
            - keep_newest  → 每组选 MAX(modified_time) 保留, 其余进 deleted_ids
            - keep_oldest  → 每组选 MIN(modified_time) 保留, 其余进 deleted_ids
            - keep_all     → noop, note="keep_all 是 noop, 无实际删除"
      → (d) 快照 deleted_ids + freed_bytes
      → (e) 逐 id DELETE（带资产 rows + 触发 CASCADE 清理 aigc_meta/tags）
      → 任意失败 → ROLLBACK + 500
      → [COMMIT]
  → (3) [事务外] 缩略图 best-effort 清理
        for each deleted_id: cleanup_thumbnail_best_effort()
        失败 → tracing::warn! + thumbnail_cleanup_warnings++
  → _guard drop（释放 dedupe_lock）
  → 200 OK { data: DedupeResponse { deleted_ids, kept_ids, skipped, failed,
                                     freed_bytes, warnings } }

preview=true: 走 (a)(b)(c) 不执行 (d)(e), 返回与执行同结构 (DedupeResponse),
              note="preview 模式, 未实际删除" + deleted_ids 字段为空
```

**与扫描互斥时序**（关键约束）:
- `AppState.dedupe_lock: Arc<tokio::sync::Mutex<()>>`（与 `scan_event_tx` 同级）
- `try_lock` 模式（**不**是 `lock().await`）保证去重请求不挂死
- 扫描 handler 同样在 `state.dedupe_lock.try_lock()`，扫描启动遇去重则 409
- Preview 不持锁（避免阻塞扫描）→ 与扫描可并发
- 单次操作上限 1000 group（防长事务锁表）

---

## 8. 错误处理

| 错误码 | 场景 | HTTP |
|--------|------|------|
| 101001 | 资产不存在 | 404 |
| 101002 | 文件已被占用或不可读 | — |
| 101003 | 元数据提取失败（文件损坏、格式不支持） | — |
| 101004 | 缩略图生成失败 | — |
| 101005 | 扫描任务已在进行中 | 409 |
| 101006 | 挂载点连接失败/不可访问 | 502 |
| 101007 | 挂载点不存在 | 404 |
| 101008 | 重复文件扫描（幂等，返回已有记录） | — |
| 100001 | 数据库查询失败 | 500 |
| **102001** | **去重执行与扫描冲突（dedupe_lock 已被持）**（**25 增量**）| **409** |
| **102002** | **去重事务回滚（任意 DELETE 失败）**（**25 增量**）| **500** |
| **102003** | **去重 group 数超 1000 上限**（**25 增量**）| **400** |

---

## 9. 与其他模块的交互事件

| ScanEvent variant | SSE event | 触发时机 | 订阅者 |
|-------------------|-----------|----------|--------|
| `Started` | `scan:started` | 扫描启动 | 前端 UI |
| `Progress` | `progress` | 进度更新 | 前端 UI |
| `Completed` | `complete` | 扫描完成 | 前端 UI + 插件 |
| `Error` | `error` | 扫描出错 | 前端 UI |
| `Stopped` | `stopped` | 用户中断 | 前端 UI |

---

## 11. Phase 范围

| Phase 1 ✅ | Phase 2 | Phase 3 |
|------------|---------|---------|
| 本地路径扫描 (walkdir + SHA256 + mtime 增量) | SFTP / S3 挂载 (feature gate) | 3D 模型缩略图 |
| PNG AIGC 元数据 (ComfyUI + SD WebUI) | 资产集合 (Project/Playlist) | 音频波形图 |
| 视频/音频元数据 (ffprobe) | **重复检测 + 去重（25 增量，2026-07-19 Code 完成）** | |
| 图片/视频缩略图 (image-rs + ffmpeg) | | |
| 文本/3D 元数据 (基础检测) | | |

---

## 12. 原型与嵌入标准

> 本节面向 v7 框架（00-02-app-shell Workbench）下的资产管理模块前端集成。所有路径引用通过 doc-map-manager 索引间接定位，不使用直接相对路径。

### 12.1 嵌入位置

资产管理作为 A 级模块嵌入 Workbench 框架：

- **ActivityBar 图标**：`FolderOpen`（Lucide），`order=10`
- **Workbench TabPane**：`AssetsModuleView`（React.lazy 懒加载）
- **Sidebar Tab**：`explorer`（资源） + `filter`（筛选）
- **RightPanel**：`MetadataSidebar`（Phase 2，模块自管理）

### 12.2 框架级约束

遵循 `../standards/module-integration.md`：

- §2 A 级接入：模块主视图、Sidebar Tab、RightPanel 槽位分配
- §3 注册中心：`src/shared/module-registry.tsx` 统一注册
- §5 验证清单：接入前必查项

### 12.3 原型文件清单

模块原型位于 02-asset-management change 的 `prototypes/` 目录，按 Workbench 框架的不同嵌入位置组织：

- **WorkbenchArea**: `assets-module-view.md` — 模块主视图（C5 Gallery）
- **Sidebar「资源」Tab**: `sidebar-explorer.md` — 挂载点管理 + 扫描触发（C1+C2）
- **Sidebar「筛选」Tab**: `sidebar-filter.md` — 类型/收藏/挂载点筛选（C8）
- **Lightbox**: `lightbox.md`（z-100 全屏预览 + MetadataSidebar，C6）+ `metadata-sidebar.md`（AIGC 元数据，C6）
- **已废弃**: `gallery.md`（指针引用）、`assets-page.md`（v1 布局）

> **注**: 原型文件路径通过 doc-map-manager 索引 `02-asset-management prototypes` 间接查询。
### 12.4 关联 spec

通过 doc-map-manager 索引 `02-asset-management specs` 间接查询所有 Capability spec（C1 Storage Mount、C2 Scanner、C3 Metadata、C4 Thumbnail、C5 Gallery、C6 Lightbox、C7 Auto-Register、C8 Search & Filter、C9 Favorites、C10 Batch）。

> **注**: spec 路径通过 doc-map-manager 索引间接查询，不在本项目级文档中硬编码。

## 12.6 响应式 + 紧凑 UI 条款

响应式行为（xs/sm/md+ 断点、紧凑模式、响应式契约、移动端降级、触摸支持、验证清单）**全部继承自框架级规范** → `../standards/module-integration.md` §7。

本模块消费 `useResponsive()` hook（框架提供）。

> 反模式：禁止自行处理窗口 resize / 自行定义断点表，详见 `../standards/module-integration.md` §7

---

## 13. UI 设计规格

> 来源：`docs/prototypes/02-gallery.md`、`docs/prototypes/02-lightbox.md`、`docs/prototypes/02-metadata-sidebar.md`
> 本节提炼原型中的设计决策，非 ASCII 线框搬运。完整交互细节参见各原型文件。

### 13.1 Gallery 资产画廊

**布局模式**：双模式切换 — 网格视图（默认）与列表视图，通过工具栏按钮切换。

**AssetCard 网格卡片组件**：
| 区域 | 规格 |
|------|------|
| 缩略图区 | 高度 160px，`object-cover`。图片显示 WebP 缩略图；视频显示首帧 + ▶ 叠加图标（右下）；音频显示 ♪ 图标居中（`bg-muted`）；3D 显示 📦 图标居中（`bg-muted`）；文本显示 📄 图标居中（`bg-muted`） |
| 信息区 | 文件名 `text-sm text-foreground/80 truncate`（14px）；类型 badge `text-xs text-muted-foreground`（11px） |
| 交互 | hover 时边框高亮 `border-primary/50`；星标空心 `text-muted-foreground` / 实心 `text-yellow-500 fill-yellow-500` |

**排序筛选工具栏**：搜索输入框（🔍 前缀）、网格/列表切换按钮、文件类型复选框（image/video/audio）、★仅收藏开关、日期排序下拉。所有控件紧凑排列，11px/14px 字号。

**响应式网格断点**：≥1280px → 6 列 (~200px)；≥1024px → 4 列 (~240px)；≥768px → 3 列 (~240px)；<768px → 2 列 (~160px)。列数由框架 `useResponsive()` hook 驱动。

**多选批量操作**：支持选中多张卡片后触发批量操作（删除等），通过 `POST /api/v1/assets/batch` 端点执行。

**列表视图**：表格结构，列 = 40×40 缩略图 | 文件名 | 类型 | 大小 | 修改日期 | 收藏。文件名可点击进入 Lightbox。

**空状态**：FolderOpen 图标（64px, muted）+ "还没有资产" + 引导文案 + "添加资产目录" CTA 按钮。

**错误状态**：AlertTriangle 图标（64px, amber-500）+ 错误描述 + "重试"按钮 + 可展开错误详情（`Connection refused` 等）。

**加载骨架屏**：12 张占位卡片 + `animate-pulse`，模拟卡片结构（缩略图区 + 信息区）。

### 13.2 Lightbox 全屏预览

**整体布局**：左侧预览区（`flex` 剩余空间，`max-w-[90vw] max-h-[85vh]` 内容居中）+ 右侧元数据侧边栏（320px 固定宽度，`overflow-y auto`）。顶部栏 = 返回按钮 + 文件名 + 收藏星标 + 关闭按钮。遮罩背景 `bg-black/90`。

**4 种资产类型预览区**：

| 资产类型 | 预览区内容 |
|---------|-----------|
| 图片 | `object-contain` 居中显示原始分辨率，可缩放/拖拽 |
| 视频 | HTML5 `<video>` 播放器，含播放/暂停、进度条、音量、时间显示控件 |
| 音频 | 音频播放器，中央 ♪ 图标 + 进度条 + ▶ 播放按钮 + 当前时间/总时长 |
| 文本 | 文本内容 `whitespace-pre-wrap` 直接渲染，overflow 滚动 |

**颜色令牌映射**：

> 反模式：禁止硬编码颜色（如 `slate-*`），详见 `../standards/component-patterns.md` §2.2

| 元素 | 令牌 |
|------|------|
| 遮罩背景 | `bg-black/90` |
| 侧边栏背景 | `bg-sidebar border-l border-sidebar-border` |
| 分区标题 | `text-sm font-semibold text-muted-foreground uppercase tracking-wider` |
| 标签 | `text-xs text-muted-foreground` |
| 值 | `text-sm text-foreground/80` |
| Prompt 文本 | `text-sm text-foreground/70 leading-relaxed whitespace-pre-wrap` |
| 导航箭头 | `text-muted-foreground hover:text-foreground` |
| 关闭按钮 | `text-muted-foreground hover:text-destructive` |

**键盘快捷键**（按 `?` 显示/隐藏面板）：

| 快捷键 | 操作 |
|--------|------|
| `←` `→` | 切换上一个/下一个资产 |
| `Space` | 播放/暂停（视频、音频） |
| `F` | 切换收藏 |
| `Esc` | 关闭 Lightbox |
| `?` | 显示/隐藏快捷键提示面板 |

**状态覆盖矩阵**：

| 状态 | 预览区 | 侧边栏 |
|------|--------|--------|
| 默认 | 正常渲染媒体 | 正常显示元数据 |
| 加载中 | Spinner + "加载中..." | 骨架屏 |
| 空 AIGC 元数据 | 正常 | 技术元数据正常 + AIGC 分区显示"暂无 AIGC 参数" |
| 错误 | 错误图标 + "加载失败" + 重试按钮 | 错误信息 |

### 13.3 MetadataSidebar 元数据侧边栏

**4 种资产类型的元数据分区**：

| 类型 | 技术元数据区 | AIGC 参数区 |
|------|-------------|-------------|
| AIGC 图片 | 文件名、尺寸、大小、格式、修改日期、SHA256 | 来源工具、模型、Prompt（多行框）、Negative Prompt（多行框）、Steps/Sampler/CFG/Seed（2×2 网格）、Workflow JSON（可折叠 / monospace / 最大 12 行） |
| 非 AIGC 图片 | 同上 | "暂无 AIGC 参数，此文件不包含生成参数" |
| 视频 | 文件名、时长、编码、分辨率、FPS、大小、修改日期、SHA256 | "暂无 AIGC 参数" |
| 音频 | 文件名、时长、编码、采样率、比特率、大小、修改日期、SHA256 | —（无 AIGC 分区） |

**侧边栏容器**：`w-80 bg-sidebar border-l border-sidebar-border overflow-y-auto`。

**字段渲染规则**：

| 字段 | 适用类型 | 渲染规则 |
|------|---------|----------|
| 文件名 | 通用 | 直接展示 |
| 尺寸 | image/video | `{width} × {height}` |
| 时长 | video/audio | `MM:SS` 格式化 |
| 编码 | video/audio | codec 名称 |
| 分辨率 | video | `{width} × {height}` |
| FPS | video | 整数 |
| 采样率 | audio | `{value} Hz` |
| 比特率 | audio | `{value} kbps` |
| 大小 | 通用 | 人性化单位（KB/MB/GB） |
| SHA256 | 通用 | 前 12 位截断 + 复制按钮 |
| Prompt / Negative Prompt | AIGC | 多行框，最大 4 行可见，`overflow-y-auto` |
| Workflow JSON | AIGC | 可折叠，monospace，最大 12 行 `overflow-y-auto` |
| Steps/Sampler/CFG/Seed | AIGC | 2×2 `grid grid-cols-2 gap-2` |

**颜色令牌**：

| 元素 | 令牌 |
|------|------|
| 侧边栏容器 | `w-80 bg-sidebar border-l border-sidebar-border overflow-y-auto` |
| 分区标题 | `text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3` |
| 标签 | `text-xs text-muted-foreground` |
| 值 | `text-sm text-foreground/80` |
| Prompt/Negative Prompt 框 | `bg-card rounded p-2 text-sm text-foreground/70 leading-relaxed max-h-24 overflow-y-auto` |
| 参数网格 | `grid grid-cols-2 gap-2 text-sm` |
| Workflow 区 | `bg-card rounded p-2 text-xs text-muted-foreground font-mono max-h-48 overflow-y-auto` |
| 复制按钮 | `text-muted-foreground hover:text-foreground/80` |
| 可折叠标题 | `flex items-center gap-1 cursor-pointer hover:text-foreground/80` |

**加载骨架屏**：技术元数据区（标签宽度 + 值宽度脉冲块）+ AIGC 参数区（Prompt 框高度脉冲块 + 2×2 参数网格脉冲块），整体 `animate-pulse`，分区之间由分隔线隔开。
