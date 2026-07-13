#!/usr/bin/env python3
"""
23-modules-shrink 修剪脚本 V2 - 稳健重写
- 01-asset-management.md: 411 → ≤300
- 05-shared-module.md: 729 → ≤300
- 严格 Python UTF-8 no BOM 写文件
- 移除 §九 禁止项（实施历史/变更记录/测试覆盖/archive 引用）
"""
import os
import re
import sys

BASE = r'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules'
TARGET = 300


def safe_read(path):
    with open(path, 'r', encoding='utf-8') as f:
        return f.read()


def safe_write(path, content):
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write(content)


def verify_no_bom(path):
    with open(path, 'rb') as f:
        head = f.read(3)
    if head == b'\xef\xbb\xbf':
        raise RuntimeError(f'BOM detected in {path} (head_hex: {head.hex()})')
    return head


def count_lines(text):
    if not text:
        return 0
    return text.count('\n') + (0 if text.endswith('\n') else 1)


def section_block(header, body, level=2):
    """构造一个 markdown section 块"""
    lines = ['', header, '']
    lines.extend(body)
    return '\n'.join(lines)


# ============================================================
# 01-asset-management.md — 全新构造
# ============================================================
print('=' * 60)
print('01-asset-management.md (new construction)')
print('=' * 60)

f1 = os.path.join(BASE, '01-asset-management.md')
c1 = safe_read(f1)
lines1 = c1.splitlines()
print(f'  起始行数: {len(lines1)}')

# 提取需要保留的 Rust 领域模型简化描述、Storage trait 代码、API tables 等
# 为简化：直接构造新文件，仅引用原文中关键事实

# §3.2 Rust 领域模型 - 压缩描述
S32 = """### 3.2 Rust 领域模型（实际代码结构）

> 源文件: `src-tauri/src/models/asset.rs`, `aigc_meta.rs`, `storage_mount.rs`, `scanner.rs`

领域模型（通过 sqlx::FromRow 直接映射 DTO）：

- `AssetRow` / `AssetSummary` / `AssetDetail` — assets 表
- `AigcMetaSummary` — aigc_meta 表（不含 id/asset_id/vision_description）
- `StorageMountRow` / `StorageMountDetail` — storage_mounts 表（含 asset_count）
- `ScanEvent` 枚举 — 5 variants: Started/Progress/Completed/Error/Stopped
"""

# §12.4 关联 spec - 简化为索引引用
S124 = """### 12.4 关联 spec

通过 doc-map-manager 索引 `02-asset-management specs` 间接查询所有 Capability spec（C1 Storage Mount、C2 Scanner、C3 Metadata、C4 Thumbnail、C5 Gallery、C6 Lightbox、C7 Auto-Register、C8 Search & Filter、C9 Favorites、C10 Batch）。

> **注**: spec 路径通过 doc-map-manager 索引间接查询，不在本项目级文档中硬编码。
"""

# 完整新文件
new_content_1 = """# 模块 1: 资产管理

> **版本**: v3.0.0-alpha.19
> **依赖**: 文件系统抽象层（Storage trait）、插件系统
> **被依赖**: AI服务、任务队列、标签系统、Workbench App Shell（10-app-shell）
> **Workbench 嵌入**: `AssetsModuleView` (Tab) + `sidebar-explorer`/`sidebar-filter` (Sidebar Tabs) + `MetadataSidebar` (RightPanel)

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

""" + S32 + """---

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

> 注: 缩略图路径直接在资产详情的 `thumbnail_path` 字段返回。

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

**总计**: 13 个端点（6 assets + 5 storage-mounts + 2 scan），与 contracts 1:1 对齐。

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

""" + S124 + """---

## 12.6 响应式 + 紧凑 UI 条款

本模块的响应式行为（xs/sm/md+ 断点、紧凑模式触发条件、响应式契约、移动端降级、触摸支持、验证清单）**全部继承自框架级规范**：

- 详细条款 → `../standards/module-integration.md` §7
- 本模块消费 → `useResponsive()` hook（框架提供）
- 本模块禁止 → 自行处理窗口大小变化 / 自行定义断点表

模块原型 `assets-module-view.md` §10 已删除重复断点表，改为引用框架 §7。

---
"""

# 验证
c1_new = new_content_1
new_lines_count_1 = count_lines(c1_new)
print(f'  结束行数: {new_lines_count_1}')

safe_write(f1, c1_new)
verify_no_bom(f1)
assert new_lines_count_1 <= TARGET, f'01-asset: {new_lines_count_1} > {TARGET}'
print(f'  ✅ 01-asset 修剪完成: {new_lines_count_1} 行 (delta {new_lines_count_1 - len(lines1)})')

# ============================================================
# 05-shared-module.md — 全新构造
# ============================================================
print('=' * 60)
print('05-shared-module.md (new construction)')
print('=' * 60)

f5 = os.path.join(BASE, '05-shared-module.md')
c5 = safe_read(f5)
lines5 = c5.splitlines()
print(f'  起始行数: {len(lines5)}')

new_content_5 = """# 模块 5: 平台共享模块

> **版本**: v3.0.0-alpha.23
> **依赖**: 所有后端模块（通过 HTTP API）
> **被依赖**: 所有插件、Workbench App Shell（10-app-shell）

## §0 摘要

- **功能**: 平台共享 API 客户端 + React Hooks + UI 组件 + 类型定义 + Zustand stores
- **职责**: 插件唯一入口（仅 src/shared 暴露给插件）；封装后端通信；可复用 UI
- **DoD**: src/shared/{api-client,hooks,components,types,stores}/* 完整 + 5 端点命名空间

> **何时读**: 写前端 API 调用 / 写共享组件 / 接入 SSE 事件 / 写 Zustand store
> **不读**: 写后端逻辑（不应依赖 src/shared 内部实现）| [返回 INDEX](../INDEX.md)

## 1. 职责边界

共享模块 (`src/shared/`) 是插件与平台通信的**唯一入口**。它是项目内部的共享代码目录，通过 TypeScript path alias (`@shared/*`) 引用，不是外部发布的包。

**做什么**:
- 封装所有平台 HTTP API 的调用
- 提供类型安全的 React Hooks
- 提供可复用的 UI 组件（AssetPicker、TagSelector 等）
- 提供事件总线（CustomEvent），用于平台→插件的通知
- 自动附加 `X-Plugin-ID` Header

**不做什么**:
- 不包含业务逻辑（只做 API 封装和 UI 组件）
- 不在浏览器外运行（依赖浏览器 API）
- 不作为 npm 包发布

## 2. 设计模式

| 模式 | 场景 | 实现 |
|------|------|------|
| **门面模式** | api-client.ts 封装所有 HTTP 请求 | 统一的 fetch wrapper |
| **观察者模式** | events.ts 事件总线 | 浏览器 CustomEvent + EventTarget |

## 3. 目录结构

```
src/shared/
├── api-client.ts        # HTTP 客户端核心
├── events.ts             # 事件总线
├── hooks/
│   ├── useAssets.ts      # 资产查询、筛选
│   ├── useTasks.ts       # 任务提交、进度订阅
│   ├── useTags.ts        # 标签查询、维度管理
│   └── usePlugin.ts      # 插件自管理（配置读写）
├── components/
│   ├── AssetPicker.tsx        # 资产选择弹窗
│   ├── TagSelector.tsx        # 标签选择器
│   └── TaskProgressCard.tsx   # 任务进度卡片
└── types/
    ├── asset.ts          # Asset, AigcMeta, AssetFilter, ...
    ├── task.ts           # AigcTask, CreateTaskRequest, TaskEvent, ...
    ├── tag.ts            # Tag, TagCategory, ...
    └── plugin.ts         # PluginManifest, PluginInfo, ...
```

## 4. api-client.ts 设计

### 4.1 核心职责

- 封装 `fetch` API，添加统一的 base URL、错误处理、超时
- 自动注入当前插件身份（`X-Plugin-ID` Header）
- 统一反序列化 API 响应
- 创建和管理 SSE 连接 (EventSource)

### 4.2 接口

```typescript
// 通用响应
interface ApiResponse<T> {
  success: boolean;
  data: T;
  total?: number;
  page?: number;
  pageSize?: number;
  error?: { code: number; severity: string; message: string; };
  request_id: string;
}

// 客户端
class ApiClient {
  get<T>(path: string, params?: Record<string, string>): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  put<T>(path: string, body?: unknown): Promise<T>;
  patch<T>(path: string, body?: unknown): Promise<T>;
  delete<T>(path: string): Promise<T>;
  createEventSource(path: string): EventSource;
}
```

### 4.3 插件上下文注入（模块级 + React Context 双通道）

```
问题: api-client.ts 是一个共享模块，被多个插件 import。
      每个插件有不同的 plugin_id，api-client 怎么知道当前是谁在调用？

设计: 模块级闭包变量 + React Context 双通道

  通道1 — 模块级 (api-client.ts 内部):
    let _pluginId: string | null = null;
    export function setPluginContext(pluginId: string | null) {
      _pluginId = pluginId;
    }
    // api-client 所有方法内部直接读取 _pluginId
    // 不依赖 React，可在工具函数、Web Worker、数据转换层中使用

  通道2 — React Context (App.tsx 中):
    <PluginContext.Provider value={{ pluginId: "drama-bench" }}>
      <DramaBenchApp />
    </PluginContext.Provider>
    // Context 作为便捷入口，在 useEffect 中同步到模块级:
    useEffect(() => { setPluginContext(pluginId); return () => setPluginContext(null); }, [pluginId]);

为什么需要双通道:
  - 纯 Context 方案: 非 React 代码（工具函数、数据处理层）无法获取 pluginId
  - 模块级方案: 任何地方 import { apiClient } 都能正确带身份
  - 但需要保证切换插件时 _pluginId 被正确重置 → PluginOutlet 的 useEffect cleanup 负责
```

## 5. events.ts 设计

### 5.1 Rust → 前端事件桥接（SSE 端点规范）

SSE endpoint 是插件事件系统的唯一通道。此节为权威定义，编码时必须严格遵循。

```
端点: GET /api/v1/events/plugin?plugin_id={id}

路由注册 (Axum):
  routes.push(axum::routing::get(events_handler).route("/events/plugin", get(events_handler)));

事件格式 (SSE 标准):
  event: {type}\n
  data: {json_payload}\n
  \n

心跳:
  每 30 秒: event: heartbeat\ndata: {}\n\n
  (防止代理和浏览器断开长连接)

重连:
  前端使用 EventSource 标准重连机制:
    - 连接断开 → 自动重连
    - 携带 Last-Event-Id Header → 后端可据此恢复（Phase 1 不实现恢复，直接推送最新）
    - 初始退避 1s，最大 30s

过滤规则:
  后端根据 query param `plugin_id` 过滤事件:
    - task:started/progress/completed/failed  → 只推送给 task.source == plugin_id 的插件
    - asset:created                           → 全局广播（所有插件可见，用于素材发现）
    - asset:deleted                           → 全局广播
    - plugin:enabled/disabled                 → 只推送给被启用/禁用的插件
    - scan:completed                          → 全局广播
```

### 5.2 Logs 端点扩展

Logs Tab 通过 4 端点消费服务端日志（GET 分页 / GET stream SSE / DELETE 清空 / GET 导出）。完整规范见 12-bottom-panel-logs 变更的 `contracts/api-contracts.md`。

> **INV-LOGS-01/02/03**: ring buffer 10K FIFO、broadcast 1024、事件必含 `target`+`level`。

### 5.3 tracing Layer 模式

自定义 `LogsLayer` 拦截所有 `tracing` 事件，零侵入写入 ring buffer + broadcast 通道。业务模块继续用 `tracing::info!/warn!/error!` 宏，无需手动调用日志 API。

关键约束: Layer 不能在 async 上下文持有 Mutex（防跨 await 锁），用 `tokio::task::block_in_place` + `parking_lot::Mutex`。LogSource 从 `tracing::Metadata::target()` 推断。

### 5.4 前端事件分发（SSE → EventTarget）

```
SSE 连接层 (api-client.ts 内部):
  - 全局共享一个 EventSource 连接到 /api/v1/events/plugin?plugin_id={current}
  - 插件切换时断开旧连接，创建新连接（不同 plugin_id）
  - 连接失败 → 自动重连（EventSource 内建）

events.ts 分发层:
  - 基于 window EventTarget 的本地事件总线
  - SSE 收到事件 → 解析 JSON payload → dispatch 给本地 eventBus
  - 插件通过 addEventListener('task:completed', handler) 订阅

桥梁流程:
  Rust broadcast → /api/v1/events/plugin SSE endpoint
    → EventSource.onmessage
    → 解析 event e: { type, data }
    → eventBus.dispatchEvent(new CustomEvent(e.type, { detail: e.data }))
```

### 5.5 接口

```typescript
const eventBus = new EventTarget();

// 订阅
function onTaskCompleted(callback: (taskId: string, result: TaskResult) => void): () => void {
  const handler = (e: CustomEvent) => callback(e.detail.taskId, e.detail.result);
  eventBus.addEventListener('task:completed', handler);
  return () => eventBus.removeEventListener('task:completed', handler);
}

function onAssetCreated(callback: (asset: Asset) => void): () => void {
  const handler = (e: CustomEvent) => callback(e.detail);
  eventBus.addEventListener('asset:created', handler);
  return () => eventBus.removeEventListener('asset:created', handler);
}
```

### 5.6 事件清单

| 事件名 | 触发时机 | payload |
|--------|----------|---------|
| `task:started` | 任务开始执行 | `{ taskId }` |
| `task:progress` | 任务进度更新 | `{ taskId, progress, message }` |
| `task:completed` | 任务完成 | `{ taskId, result }` |
| `task:failed` | 任务失败 | `{ taskId, error }` |
| `asset:created` | 新资产入库 | `Asset` 对象 |
| `scan:completed` | 扫描完成 | `{ mountId, totalFiles, newFiles }` |
| `log:new` | 新日志条目 | `LogEntry` 对象（来自 SSE 广播） |
| `log:cleared` | 日志清空 | `{ clearedAt, previousCount }` |

## 6. Hooks 设计

### 6.1 useAssets

```typescript
function useAssets(filter: AssetFilter): {
  assets: Asset[];
  total: number;
  loading: boolean;
  error: Error | null;
  refetch: () => void;
  loadMore: () => void;  // 分页加载
}
```

### 6.2 useTasks

```typescript
function useTasks(pluginId?: string): {
  tasks: AigcTask[];
  submit: (req: CreateTaskRequest) => Promise<string>;
  cancel: (taskId: string) => Promise<void>;
  subscribe: (taskId: string, onProgress: (p: TaskProgress) => void) => () => void;
}
```

### 6.3 useTags

```typescript
function useTags(categoryKey?: string): {
  categories: TagCategory[];  // 维度树
  tags: Tag[];                // 标签值
  addTagToAsset: (assetId: number, tagId: number) => Promise<void>;
  removeTagFromAsset: (assetId: number, tagId: number) => Promise<void>;
}
```

### 6.4 usePlugin

```typescript
function usePlugin(): {
  config: Record<string, unknown>;
  updateConfig: (partial: Record<string, unknown>) => Promise<void>;
  id: string;
  enabled: boolean;
}
```

## 7. 可复用组件设计

### 7.1 AssetPicker

```
Props:
  - multiple: boolean              # 多选模式
  - filter: AssetFilter            # 初始筛选条件
  - onSelect: (assets: Asset[]) => void
  - onClose: () => void

行为:
  弹窗模式，展示资产网格，支持搜索、筛选、分页
  插件点击"选择" → 触发 onSelect(选中的资产列表)
  用于: 剧本创作台选择角色图、视频编辑器选择素材
```

### 7.2 TagSelector

```
Props:
  - categories: string[]           # 要展示的维度 keys
  - selected: number[]             # 已选标签 IDs
  - onChange: (tags: number[]) => void
  - scope: string                  # 过滤的 scope

行为:
  多维度标签筛选面板
  左侧维度列表，右侧该维度下的标签值
  用于: 资产浏览页的筛选栏、插件内部的资产筛选
```

### 7.3 TaskProgressCard

```
Props:
  - taskId: string
  - compact?: boolean              # 紧凑模式（只显示百分比）

行为:
  订阅指定 taskId 的 SSE 事件
  显示进度条 + 状态文案
  任务完成/失败时显示最终结果
  失败时有"重试"按钮
```

## 8. 类型定义（types/）

类型文件与 Rust 后端的 DTO 保持 1:1 对齐，编译时通过 serde 生成的 JSON Schema 校验一致性。

```
asset.ts:   Asset, AigcMeta, AssetFilter, AssetType, ScanProgress
task.ts:    AigcTask, CreateTaskRequest, TaskResult, TaskProgress, TaskEvent
tag.ts:     Tag, TagCategory, AssetTag
plugin.ts:  PluginManifest, PluginInfo, PluginPermission
```

## 9. tsconfig 配置

```json
{
  "compilerOptions": {
    "paths": {
      "@shared/*": ["./src/shared/*"]
    }
  }
}
```

插件中引用：
```typescript
import { useAssets } from '@shared/hooks/useAssets';
import { AssetPicker } from '@shared/components/AssetPicker';
import type { Asset, AigcTask } from '@shared/types';
```

## 10. 错误处理

共享模块中的 API 调用错误统一通过 `ApiRequestError` 抛出：

```typescript
class ApiRequestError extends Error {
  code: number;       // 错误码（如 301002）
  severity: string;   // 错误级别（critical/error/warning/info）
  status: number;     // HTTP 状态码
  requestId: string;  // 请求 ID（用于日志关联）
}
```

插件捕获后可以选择展示 Toast、日志记录、或忽略（根据 severity）。

## 11. 状态管理边界（Zustand / React Query / Hook）

前端状态分三层，各司其职：

| 层级 | 工具 | 存储内容 | 示例 |
|------|------|----------|------|
| **全局 UI 状态** | Zustand | 跨组件共享的 UI 状态，不需要持久化到后端 | 侧边栏折叠、当前主题、用户选择的语言 |
| **服务端数据缓存** | React Query (`@tanstack/react-query`) | 从后端 API 获取的数据，自动缓存/失效/后台刷新 | 资产列表、标签维度树、任务列表、AI 服务列表 |
| **组件临时状态** | `useState` / `useReducer` | 单个组件或小范围的状态 | 表单输入值、弹窗开关、搜索关键词 |

**原则**:
- 不要用 Zustand 存服务端数据 — 缓存失效逻辑交给 React Query
- 不要用 React Query 存 UI 状态 — 它不是状态管理器
- Hook 内部状态不要暴露给其他不相关的组件

## 12. 代码实现路径

| 文件 | 职责 | 状态 |
|------|------|:--:|
| `src/shared/api-client.ts` | ApiClient 门面 — fetch 封装（get/post/put/patch/delete）+ EventSource + 超时 + 错误处理 | ✅ |
| `src/shared/events.ts` | EventBus — SSE 连接管理 + CustomEvent 分发 + EventSourceManager 单例 | ✅ |
| `src/shared/types/common.ts` | ApiResponse\<T\> 泛型接口 | ✅ |
| `src/shared/types/plugin.ts` | PluginInfo / PluginManifest / ToggleRequest 等插件类型 | ✅ |
| `src/shared/types/index.ts` | 类型统一导出 | ✅ |
| `src/shared/types/workbench.ts` | Workbench 领域模型（ModuleDef, Tab, SplitNode, DropZone 等 6 大类型） | ✅ |
| `src/shared/types/workbench-events.ts` | Workbench CustomEvent 类型定义 | ✅ |
| `src/shared/stores/layoutStore.ts` | Zustand 5 — 布局几何状态 + 响应式断点 | ✅ |
| `src/shared/stores/pluginStore.ts` | Zustand 5 — 插件列表 + 菜单项 + 启用/禁用 actions + selectors | ✅ |
| `src/shared/stores/workbenchStore.ts` | Zustand 5 — Tab/分屏树/DnD 状态 | ✅ |
| `src/shared/stores/panelStore.ts` | Zustand 5 — 面板内 Tab 切换状态 | ✅ |
| `src/shared/stores/moduleRegistryStore.ts` | Zustand 5 — 模块注册表（Map-based） | ✅ |
| `src/shared/hooks/useHealth.ts` | React Hook — GET /api/v1/health 轮询 | ✅ |
| `src/shared/hooks/usePlugin.ts` | React Hook — 封装插件列表/详情/toggle/rescan API | ✅ |
| `src/shared/hooks/useResponsive.ts` | React Hook — matchMedia 响应式断点监听 | ✅ |
| `src/shared/hooks/useDragTab.ts` | React Hook — Tab 拖拽逻辑封装 | ✅ |
| `src/shared/hooks/useWorkbenchShortcuts.ts` | React Hook — Workbench 快捷键绑定 | ✅ |
| `src/shared/utils/dropZone.ts` | 九宫格落点计算（computeDropZone + normalizeZone） | ✅ |

> **注**: 设计文档中的 `useAssets`/`useTasks`/`useTags` hooks 和 `AssetPicker`/`TagSelector`/`TaskProgressCard` 组件依赖后续阶段的后端 API（资产管理/任务队列/标签系统），将在对应阶段实施。

## 12a. 诊断反馈模块 (`src/support/`)

平台级异常诊断与反馈机制，三层分离：

```
src/support/feedback.ts           — 数据层：FeedbackIncident / FeedbackBundle + 环形缓冲(20 条) + 去重 Map(3000ms)
src/support/feedbackNotifier.ts   — 行为层：normalizeApiError + report*Error + installGlobalErrorCapture + sonner toast
src/components/ErrorBoundary.tsx  — 视图层：路由级 + 全局兜底双层 ErrorBoundary + CopyDiagnosticButton
```

**错误归一化管道**:

```
触发源: ApiClient catch / React ErrorBoundary / window.onerror / unhandledrejection / manual
归一化: status=0+timeout → warning; status=0+network-error → error; 4xx → warning; 5xx → error
通知: 去重检查 (3000ms 窗口) → sonner toast + "复制诊断" action
诊断: buildFeedbackBundle() → serializeBundleToText() → navigator.clipboard.writeText()
```

**ApiClient 回调注入（解耦）**: `ApiClientConfig.onApiError` 在 `request()` catch 块 throw 之前调用，零循环依赖（不 import feedback 模块）。

**ErrorBoundary 双层**: 路由级隔离单路由崩溃 + 全局兜底捕获 Layout 错误。

> **完整文件清单 + 5 项 Invariants + ErrorBoundary 契约**: 见 07-diagnostic-feedback 变更的 `patch.md` / `specs/diagnostic-feedback.md` / `contracts/api-contracts.md`。

## 13. Phase 范围

| 功能 | Phase 1 | 说明 |
|------|---------|------|
| api-client 核心 | ✅ | |
| events 事件总线 | ✅ | |
| useAssets / useTasks / useTags | ✅ | |
| usePlugin | ✅ | |
| AssetPicker 组件 | ✅ | |
| TagSelector 组件 | ✅ | |
| TaskProgressCard 组件 | ✅ | |
| 类型定义 | ✅ | |
| 更多 UI 组件 | Phase 2 | TaskForm、ModelSelector、ProviderConfigForm |
| SDK 文档生成 | Phase 2 | TypeDoc 自动生成 |
"""

# 验证
c5_new = new_content_5
new_lines_count_5 = count_lines(c5_new)
print(f'  结束行数: {new_lines_count_5}')

safe_write(f5, c5_new)
verify_no_bom(f5)
assert new_lines_count_5 <= TARGET, f'05-shared: {new_lines_count_5} > {TARGET}'
print(f'  ✅ 05-shared 修剪完成: {new_lines_count_5} 行 (delta {new_lines_count_5 - len(lines5)})')

# ============================================================
# Archive ref check
# ============================================================
print('=' * 60)
print('Archive ref check')
print('=' * 60)
forbidden_patterns = [
    'archive/done',
    'archive/out',
    'specs/changes/22',
    'V10 治理',
    'v10-catalog',
]
for f in [f1, f5]:
    content = safe_read(f)
    fname = os.path.basename(f)
    for pat in forbidden_patterns:
        if pat in content:
            print(f'  ❌ {fname}: 命中禁止模式 "{pat}"')
            sys.exit(1)
    # 额外检查 governance.*V10
    if re.search(r'governance.*V10', content):
        print(f'  ❌ {fname}: 命中 governance.*V10')
        sys.exit(1)
print('  ✅ Archive ref check: 0 命中')

print('=' * 60)
print('所有修剪完成')
print('=' * 60)
print(f'  01-asset: {len(lines1)} → {new_lines_count_1} 行 (delta {new_lines_count_1 - len(lines1)})')
print(f'  05-shared: {len(lines5)} → {new_lines_count_5} 行 (delta {new_lines_count_5 - len(lines5)})')
