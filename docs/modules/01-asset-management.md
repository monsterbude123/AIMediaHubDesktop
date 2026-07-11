# 模块 1: 资产管理

> **版本**: v3.0.0-alpha.19  
> **依赖**: 文件系统抽象层（Storage trait）、插件系统  
> **被依赖**: AI服务、任务队列、标签系统、Workbench App Shell（10-app-shell）  
> **实施状态**: 🟢 已完成 — 02-asset-management 全流水线完成（contract → plan → code → review），241 tests pass，0 failures，TypeScript 0 errors  
> **DOC SYNC #2 (2026-07-06)**: ✅ 全量同步完成 — 本文档已与 contracts + 实际代码完全对齐  
> **10-app-shell 嵌入**: `AssetsPage` → `AssetsModuleView`（Workbench Tab）；`AssetSidebar` → Sidebar 抽屉 `sidebarTabs`；`Gallery` → `ModuleViewRenderer`；`Lightbox` → 模块内部全屏遮罩
> **2026-07-10 修缮**: §12 新增"原型与嵌入标准"；§3.1/§3.2/§6.2/§10.1 清理 03 痕迹（已迁出至 03 patch 文档）；§6.2 API 端点来源改用通用描述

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

**不做什么**:
- 不修改源文件（资产管理是只读索引）
- 不打标签（标签系统独立模块）
- 不执行 AI 生成（任务队列负责）

---

## 2. 设计模式

| 模式 | 场景 | 实现 |
|------|------|------|
| **注册表模式** | MetadataExtractorRegistry 按类型注册提取器 | HashMap<MimePattern, Box<dyn Extractor>> |
| **观察者模式** | 扫描进度推送 | Scanner → broadcast::Sender → SSE |
| **策略模式** | 不同存储后端 | Storage trait + LocalStorage/SftpStorage/... |
| **适配器模式** | 统一 Storage trait 对外接口 | |

---

## 3. 数据模型

> **Database Schema**: 完整 DDL（含 FK 约束、索引）见项目 contracts 目录（通过 `python query-index.py --file contracts/schema.sql` 或 doc-map-manager 索引查询）。本节只展示与资产直接相关的表。

### 3.1 核心表

**assets** — 文件资产主表（DDL 权威定义: schema.sql §1）：
```
id (INTEGER PK), file_path, parent_path, file_name, file_size,
file_hash (SHA256), mime_type, file_type (image/video/audio/3d_model/text),
file_ext, created_time, modified_time, last_scanned,
thumbnail_path, is_favorite, technical_meta (JSON),
mount_id (FK→storage_mounts, ON DELETE SET NULL),
created_at, updated_at
```

**aigc_meta** — AIGC 生成参数（1:1 assets，DDL 权威定义: schema.sql §2）：
```
id (INTEGER PK), asset_id (FK→assets, UNIQUE, ON DELETE CASCADE),
source_tool, model_name, model_hash, prompt, negative_prompt,
steps, sampler, cfg_scale, seed, width, height,
workflow_json, raw_parameters, vision_description, extracted_at
```

**storage_mounts** — 存储挂载点（DDL 权威定义: schema.sql §11）：
```
id (TEXT PK), name, mount_type (local/sftp/s3/webdav),
connection_string, credentials_encrypted, base_path,
enabled, scan_interval, last_scanned_at
```

> 注意: `tags` / `asset_tags` / `tag_categories` 属于标签系统模块（04-tag-system），资产模块只持有 `asset_id` 作为外键目标。
> 默认挂载点（`is_default` 字段、`DEFAULT_ASSETS_DIR` 配置项、启动自动初始化、删除 403 保护等）由独立的 03-default-asset-mount change 负责，详见该 change 的 patch 文档。

### 3.2 Rust 领域模型（实际代码结构）

> 源文件: `src-tauri/src/models/asset.rs`, `src-tauri/src/models/aigc_meta.rs`, `src-tauri/src/models/storage_mount.rs`, `src-tauri/src/models/scanner.rs`

```rust
// ── asset.rs ──
enum AssetFileType { Image, Video, Audio, Model3d, Text }  // serde: snake_case, "3d_model"

struct AssetRow {  // sqlx::FromRow — 直接映射 assets 表
    id: i64, file_path: String, parent_path: Option<String>,
    file_name: String, file_size: Option<i64>, file_hash: Option<String>,
    mime_type: Option<String>, file_type: String, file_ext: Option<String>,
    created_time: Option<String>, modified_time: Option<String>,
    last_scanned: Option<String>, thumbnail_path: Option<String>,
    is_favorite: bool, technical_meta: Option<String>,
    mount_id: Option<String>, created_at: String, updated_at: String,
}

struct AssetSummary {  // 列表响应 DTO — from AssetRow
    id, file_name, file_path, file_type, file_size, file_hash,
    mime_type, file_ext, thumbnail_path, is_favorite,
    technical_meta: Option<serde_json::Value>, mount_id: Option<String>,
}

struct AssetDetail {  // 详情响应 DTO
    asset: AssetSummary,
    aigc_meta: Option<AigcMetaSummary>,
    parent_path, created_time, modified_time, last_scanned,
    created_at, updated_at,
}

// ── aigc_meta.rs ──
struct AigcMetaSummary {  // sqlx::FromRow — 不含 id/asset_id/vision_description
    source_tool, model_name, model_hash, prompt, negative_prompt,
    steps, sampler, cfg_scale, seed, width, height,
    workflow_json, raw_parameters, extracted_at,
}

// ── storage_mount.rs ──
struct StorageMountRow {  // sqlx::FromRow — 不含 credentials_encrypted 明文
    id, name, mount_type, connection_string, credentials_encrypted: Option<String>,
    base_path, enabled: bool, scan_interval: i32, last_scanned_at: Option<String>,
}

struct StorageMountDetail {  // 响应 DTO — 含 asset_count
    // 所有 StorageMountRow 字段 + asset_count: Option<i64>
}

// ── scanner.rs ──
enum ScanEvent {
    Started { scan_id, mount_id, mount_name },
    Progress(ScannerProgress),
    Completed(ScanCompletedSummary),
    Error(ScanErrorSummary),
    Stopped { scan_id, mount_id },
}
```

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
| `LocalStorage` | 默认 | std::fs + walkdir | ✅ Phase 1 |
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

### 5.3 PNG AIGC 元数据提取逻辑

```
打开 PNG 文件 → 读取 tEXt/iTXt chunk
  → 查找 "parameters" key → SD WebUI 格式
  → 查找 "workflow" key   → ComfyUI 格式
  → 如果都不存在 → 不是 AIGC 生成图，跳过
  → 如果存在 → 解析参数：
      parameters: "prompt\nNegative prompt: neg\nSteps: 20, Sampler: Euler..."
      workflow: "{...完整 ComfyUI JSON...}"
```

---

## 6. API 设计

> **权威来源**: 02-asset-management change 下的 api-contracts.md（通过 doc-map-manager 索引 `02-asset-management contracts` 定位）
> **实际实现**: `src-tauri/src/api/assets.rs` + `src-tauri/src/api/storage_mounts.rs`  
> **路由注册**: `src-tauri/src/api/mod.rs` (build_router)

### 6.1 资产端点（6 个）

| 方法 | 路径 | Handler | 说明 |
|------|------|---------|------|
| GET | `/api/v1/assets` | `assets::list_assets` | 资产列表（分页+筛选+排序+搜索） |
| GET | `/api/v1/assets/:id` | `assets::get_asset` | 资产详情（含 aigc_meta） |
| DELETE | `/api/v1/assets/:id` | `assets::delete_asset` | 删除资产（CASCADE aigc_meta + 清理缩略图） |
| PATCH | `/api/v1/assets/:id/favorite` | `assets::toggle_favorite` | 切换收藏状态 |
| GET | `/api/v1/assets/stream` | `assets::scan_stream` | SSE 扫描进度流（30s heartbeat） |
| POST | `/api/v1/assets/batch` | `assets::batch_delete` | 批量删除（尽力而为） |

**筛选参数**: `page`, `page_size`(1-100), `file_type`(逗号分隔), `search`(≤200字符, 匹配 file_name+prompt), `favorite_only`, `sort_by`(name/date/size/type 白名单), `sort_order`(asc/desc), `mount_id`

**注意**: 原模块文档中的 `GET /api/v1/assets/:id/content` 和 `GET /api/v1/assets/:id/thumbnail` 在当前 contracts 和实现中**不存在**。缩略图路径直接在资产详情的 `thumbnail_path` 字段返回。

### 6.2 存储挂载端点（5 个）

| 方法 | 路径 | Handler | 说明 |
|------|------|---------|------|
| GET | `/api/v1/storage-mounts` | `storage_mounts::list_mounts` | 挂载点列表（含 asset_count） |
| POST | `/api/v1/storage-mounts` | `storage_mounts::create_mount` | 创建挂载点（Phase 1 仅 local） |
| GET | `/api/v1/storage-mounts/:id` | `storage_mounts::get_mount` | 挂载点详情 |
| PUT | `/api/v1/storage-mounts/:id` | `storage_mounts::update_mount` | 更新挂载点（部分更新） |
| DELETE | `/api/v1/storage-mounts/:id` | `storage_mounts::delete_mount` | 删除挂载点（FK SET NULL） |

### 6.3 扫描操作端点（2 个）

| 方法 | 路径 | Handler | 说明 |
|------|------|---------|------|
| POST | `/api/v1/storage-mounts/:id/scan` | `storage_mounts::trigger_scan` | 触发扫描（返回 202 + scan_id） |
| POST | `/api/v1/storage-mounts/:id/verify` | `storage_mounts::verify_mount` | 验证连接（检查路径可读+文件计数） |

**总计**: 11 个端点（6 assets + 5 storage-mounts），与 contracts 1:1 对齐。

---

## 7. 关键流程

### 7.1 扫描流程

```
POST /api/v1/storage-mounts/:id/scan
  → 校验挂载点存在 + enabled + 无并发扫描
  → 检查 base_path 可读
  → ScannerService.start(mount_id, name, base_path)
  → tokio::spawn 异步执行:
      1. walkdir 遍历文件（过滤: 隐藏文件、SYSTEM_FILES 黑名单、IGNORED_DIRS）
      2. AssetFileType::from_ext() 过滤未知扩展名
      3. 三级跳过: mtime → size → SHA256
      4. MetadataExtractor 提取元数据（PNG AIGC chunk / ffprobe / 文本）
      5. 如果是 Image 类型且含 AIGC chunk → 写入 aigc_meta 表
      6. 生成缩略图 → 保存到 {data_dir}/thumbnails/{hash[:2]}/{hash}.webp
      7. 每 100 文件批量事务（BATCH_SIZE=100）:
         BEGIN → INSERT/UPDATE assets + INSERT aigc_meta → COMMIT
      8. scan_event_tx.send(ScanEvent::Progress(...))  → SSE 推送
  → 完成后：清理孤立记录（DB中有但文件系统已删除）
  → scan_event_tx.send(ScanEvent::Completed(...))
  → 更新 storage_mounts.last_scanned_at

并发控制: active_scans: Arc<Mutex<HashSet<String>>> 确保同挂载点最多 1 个扫描
取消支持: ScannerService 支持 cancel_tx (watch channel)
```

### 7.2 缩略图生成与清理

**生成**:
```
Image: image-rs 打开 → resize(最大边 400px) → 保存 WebP (质量 80%)
Video: ffmpeg -i input.mp4 -ss 00:00:01 -vframes 1 → pipe → image-rs resize → WebP
Audio: Phase 1 不生成缩略图（Phase 2：生成波形图）
3D Model: Phase 1 不生成缩略图（展示文件格式图标）
Text: 不生成缩略图
```

**清理策略**:
- 删除资产记录时同步删除对应缩略图文件（best-effort，失败仅 warning）
- 每周定期任务：扫描 thumbnails 目录，删除无对应 asset 记录的孤儿文件
- hash 碰撞：基于文件内容 SHA256 → 碰撞概率可忽略；写入前检查文件是否已存在（同一 hash 的不同资产共享缩略图）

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

---

## 9. 与其他模块的交互事件

| 事件 | SSE event 名称 | 触发时机 | 订阅者 |
|------|---------------|----------|--------|
| `ScanEvent::Started` | `scan:started` | 扫描启动 | 前端 UI（SSE） |
| `ScanEvent::Progress` | `progress` | 扫描进度更新 | 前端 UI（SSE） |
| `ScanEvent::Completed` | `complete` | 扫描完成 | 前端 UI、插件 |
| `ScanEvent::Error` | `error` | 扫描出错 | 前端 UI |
| `ScanEvent::Stopped` | `stopped` | 扫描被用户中断 | 前端 UI |

---

## 10. 前端组件与状态管理

### 10.1 组件树（`src/components/assets/` — 16 个文件）

| 组件 | 文件 | 职责 |
|------|------|------|
| `AssetGrid` | `AssetGrid.tsx` | 资产网格主视图（Gallery 模式） |
| `AssetList` | `AssetList.tsx` | 资产列表视图（表格模式） |
| `AssetCard` | `AssetCard.tsx` | 资产卡片（缩略图+文件名+元信息） |
| `AssetLightbox` | `AssetLightbox.tsx` | 灯箱预览（大图/视频 + 导航） |
| `AssetToolbar` | `AssetToolbar.tsx` | 视图切换工具栏（Grid/List + 排序） |
| `BatchToolbar` | `BatchToolbar.tsx` | 批量操作工具栏 |
| `BatchDeleteDialog` | `BatchDeleteDialog.tsx` | 批量删除确认对话框 |
| `SearchBar` | `SearchBar.tsx` | 搜索栏（关键词搜索） |
| `FilterBar` | `FilterBar.tsx` | 筛选栏（file_type + favorite） |
| `SortSelector` | `SortSelector.tsx` | 排序选择器 |
| `FavoriteButton` | `FavoriteButton.tsx` | 收藏按钮 |
| `MediaRenderer` | `MediaRenderer.tsx` | 媒体渲染器（图片/视频/音频/3D） |
| `MetadataSidebar` | `MetadataSidebar.tsx` | 元数据侧边栏（属性+标签+AI元数据） |
| `LoadingSkeleton` | `LoadingSkeleton.tsx` | 加载骨架屏 |
| `EmptyState` | `EmptyState.tsx` | 空状态提示 |
| `ErrorState` | `ErrorState.tsx` | 错误状态提示 |
| `MountCard` | `MountCard.tsx` | 挂载点卡片 |
| `MountList` | `MountList.tsx` | 挂载点列表 |

### 10.2 共享模块

| 模块 | 文件 | 职责 |
|------|------|------|
| `assetStore` | `src/shared/stores/assetStore.ts` | Zustand store — 资产列表/选中/筛选状态 |
| `useAssets` | `src/shared/hooks/useAssets.ts` | React Hook — 资产列表查询+筛选 |
| `useAssetDetail` | `src/shared/hooks/useAssetDetail.ts` | React Hook — 资产详情获取 |
| `useScanProgress` | `src/shared/hooks/useScanProgress.ts` | React Hook — SSE 扫描进度订阅 |
| `Asset` types | `src/shared/types/asset.ts` | 前端 DTO 类型（与后端对齐） |
| `sse-bridge` | `src/shared/sse-bridge.ts` | SSE EventSource 桥接（扫描进度/事件流） |

---

## v4.1 增量 UI/UX 修复（2026-07-10）

> **状态**: ✅ 已实施 + Review PASS 4.36/5.0
> **范围**: 前端 UI 组件层（5 个组件修改 + 1 hook 新增 + 2 helper 清理）
> **契约影响**: 零后端契约变更

### 修复内容
1. **主区域大卡片移除**（D1）: AssetsPage 顶部 MountList 移除 + module-registry 切换到 AssetsModuleView
2. **Sidebar 资源 Tab 优化**（D2+D6）: 56px 紧凑行高 + ⭐ 默认挂载点 + 6 种状态 + 删除按钮隐藏
3. **AssetCard 1:1 比例 + hover overlay + AIGC 徽标**（D3）: aspect-square + 4 操作按钮 + 右上 AIGC 徽标
4. **AssetGrid 5/4/3/2/1 响应式**（D4）: sm/md/xl/2xl 断点对齐 standards/module-integration.md §7
5. **URL 同步 8 param**（D5）: useUrlSearchParams hook（debounce 300ms + popstate）
6. **ModuleToolbar 紧凑**（D1+D5）: TypeDropdown / SelectionModeButton / ScanButton

### 涉及组件
- src/modules/assets/SidebarExplorer.tsx（M）
- src/modules/assets/AssetsModuleView.tsx（M）
- src/components/assets/AssetCard.tsx（M）
- src/components/assets/AssetGrid.tsx（M）
- src/shared/hooks/useUrlSearchParams.ts（A）
- src/shared/stores/assetStore.ts（M，加 mountId）

### 测试覆盖
- 单元测试 50/50 PASS（增量）
- 全量测试 516/516 PASS
- TDD 显式 RED→GREEN（6 文件）

### 引用
- 详细决策: docs/specs/changes/02-asset-management/design.md
- 任务清单: docs/specs/changes/02-asset-management/tasks.md
- 验收卡: docs/specs/changes/02-asset-management/acceptance-scorecard-2026-07-10-v4-implementation.md

---

## 11. Phase 范围

| 功能 | Phase 1 | 说明 |
|------|---------|------|
| 本地路径扫描 | ✅ | walkdir + SHA256 去重 + mtime 增量 |
| PNG AIGC 元数据提取 | ✅ | ComfyUI + SD WebUI |
| 视频元数据（ffprobe） | ✅ | |
| 音频元数据（ffprobe） | ✅ | |
| 图片/视频缩略图 | ✅ | image-rs + ffmpeg |
| 文本/3D 元数据提取 | ✅ | 基础格式检测 |
| SFTP 挂载 | Phase 2 | feature gate |
| S3 挂载 | Phase 2 | feature gate |
| 3D 模型缩略图 | Phase 3 | |
| 音频波形图 | Phase 3 | |
| 资产集合（Project/Playlist） | Phase 2 | |

---

## 12. 原型与嵌入标准

> 本节面向 v7 框架（10-app-shell Workbench）下的资产管理模块前端集成。所有路径引用通过 doc-map-manager 索引间接定位，不使用直接相对路径。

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

模块原型已拆分到 02-asset-management change 下的 `prototypes/` 目录，按 Workbench 框架的不同嵌入位置组织：

| 原型文件 | 嵌入位置 | 功能 | 对应 Capability |
|---------|---------|------|----------------|
| `assets-module-view.md` | WorkbenchArea | 模块主视图（工具栏 + Gallery + 状态） | C5 (Gallery) |
| `sidebar-explorer.md` | Workbench Sidebar「资源」Tab | 挂载点管理 + 扫描触发 | C1 + C2 |
| `sidebar-filter.md` | Workbench Sidebar「筛选」Tab | 类型/收藏/挂载点筛选 | C8 |
| `lightbox.md` | AssetsModuleView 内部 (z-100) | 全屏预览 + MetadataSidebar | C6 |
| `metadata-sidebar.md` | Lightbox 内部 | AIGC 元数据侧边栏 | C6 |
| `gallery.md` | 指针引用 | 已废弃，指向上述 4 个文件 | — |
| `assets-page.md` | 指针引用 | v1 完整页面布局（已废弃） | — |

> **注**: 原型文件路径通过 doc-map-manager 索引 `02-asset-management prototypes` 间接查询，不在本项目级文档中硬编码直接相对路径。

### 12.4 关联 spec

| Capability | 主 spec | 关联 spec |
|-----------|---------|----------|
| C1 Storage Mount | 02-asset-management specs/c1-storage-mount | 03-default-asset-mount（is_default 改造） |
| C2 Scanner | 02-asset-management specs/c2-scanner | — |
| C3 Metadata | 02-asset-management specs/c3-metadata | — |
| C4 Thumbnail | 02-asset-management specs/c4-thumbnail | — |
| C5 Gallery | 02-asset-management specs/c5-gallery | — |
| C6 Lightbox | 02-asset-management specs/c6-lightbox | — |
| C7 Auto-Register | 02-asset-management specs/c7-auto-register | — |
| C8 Search & Filter | 02-asset-management specs/c8-search-filter | — |
| C9 Favorites | 02-asset-management specs/c9-favorites | — |
| C10 Batch | 02-asset-management specs/c10-batch | — |

> **注**: spec 路径通过 doc-map-manager 索引 `02-asset-management specs` 间接查询。

### 12.5 响应式 + 紧凑 UI 条款

本模块的响应式行为（xs/sm/md+ 断点、紧凑模式触发条件、响应式契约、移动端降级、触摸支持、验证清单）**全部继承自框架级规范**：

- 详细条款 → `../standards/module-integration.md` §7
- 本模块消费 → `useResponsive()` hook（框架提供）
- 本模块禁止 → 自行处理窗口大小变化 / 自行定义断点表

模块原型 `assets-module-view.md` §10 已删除重复断点表（v3.1 2026-07-10），改为引用框架 §7。

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-10 | **v3.0.0-alpha.19** — [doc-updater ADDITIVE 修缮]: §12 新增"原型与嵌入标准"；§12.4 删除 spec 路径直接引用列，改为 doc-map-manager 索引说明；§12.5 改为指向 module-integration.md §7；§3.1/§3.2/§6.2/§10.1 清理 03 痕迹（is_default 字段、`DEFAULT_ASSETS_DIR`、`init_default_mount`、MountCard/MountList 03 标注、DELETE 403 注解）—— 03 行为唯一记录于 03-default-asset-mount patch 文档 |
| 2026-07-06 | v3.0.0-alpha.17 — DOC SYNC #2 (03-default-asset-mount 实现完成)：§3.1 is_default 字段从 [ADDITIVE 03] 标注更新为已实现状态。§3.2 Rust 领域模型确认 is_default 已存在于实际代码。§6.2 DELETE 403 保护已实现。§10.1 MountCard/MountList is_default UI 已实现。整体实施状态确认双 change 全部完成（02 4.71/5.0 A级 + 03 4.43/5.0 B级） |
| 2026-07-06 | v3.0.0-alpha.11 — DOC SYNC #1 (03-default-asset-mount)：§3.1 storage_mounts 模型追加 `is_default: bool` 字段 + 不可删除约束。§6.2 DELETE 端点标注 403 场景。§3.2 Rust 领域模型 StorageMountRow/StorageMountDetail 追加 is_default。§10.1 组件表追加 MountCard/MountList 并标注 [ADDITIVE 03] is_default 改造 |
| 2026-07-06 | 初始版本 |
| 2026-07-06 | v3.0.0-alpha.9 — DOC SYNC #1 审计：标记 15+ 差异与 02-asset-management contracts，待 DOC SYNC #2 同步 |
| 2026-07-06 | v3.0.0-alpha.10 — DOC SYNC #2：全量同步。更新实施状态为 🟢 已完成（241 tests, 0 failures）。API 端点表重写为与 contracts 1:1 对齐（6 assets + 5 storage-mounts + 2 扫描操作 = 11 endpoints）。Rust 领域模型更新为实际代码结构（AssetRow/AssetSummary/AssetDetail/AigcMetaSummary/StorageMountRow/StorageMountDetail/ScanEvent）。新增 §10 前端组件与状态管理（16 组件 + 6 共享模块）。Storage trait 定义同步为实际代码（Vec<FileEntry> 替代 Stream，FileMetadata 含 created + is_readable）。移除不存在的端点 `GET /api/v1/assets/:id/content` 和 `GET /api/v1/assets/:id/thumbnail`。事件表更新为 5 种 ScanEvent 变体 + SSE event 名称。 |
