# Domain Models: 02-asset-management

> **Change**: 02-asset-management | **Capabilities**: C1–C10  
> **阶段**: contract | **日期**: 2026-07-06  
> **最后更新**: 2026-07-08（对齐 Workbench 框架 + 新原型 v3）  
> **权威来源**: [schema.sql](../../../../contracts/schema.sql) · [module-integration.md](../../../../standards/module-integration.md) · [proposal.md](../proposal.md)  
> **模式**: 完整模式（对外 API，含 domain-models + api-contracts + events + validation）

---

## 0. 架构定位变更 (v3)

> **关键变更**: 资产管理从"独立页面"模式变更为"嵌入 Workbench 框架"模式。

| 旧架构 (v2) | 新架构 (v3) |
|-------------|-------------|
| 独立页面 `/assets` | Workbench TabPane 内 `AssetsModuleView` |
| 模块自带 Sidebar (220px) | Sidebar 由 Workbench 框架提供 (260px)，通过 `sidebarTabs` 注册 |
| 模块自带 TopBar | `ModuleToolbar` 嵌入 WorkbenchArea 顶部 |
| Lightbox 独立路由 | Lightbox 在 AssetsModuleView 内以 z-100 遮罩打开 |
| Gallery → AssetsPage | Gallery → `AssetsModuleView`（React.lazy 懒加载） |

**框架层领域模型引用**: 参见 [10-app-shell domain-models.md](../../10-app-shell/contracts/domain-models.md)：
- `ModuleDef` — 模块注册协议（`id: "assets"`, `icon: "FolderOpen"`, `order: 10`）
- `SidebarTabDef` — Sidebar 内 Tab 定义（explorer / filter）
- `Tab` — Workbench Tab 实例
- `LayoutState` — 布局几何状态（sidebarWidth=260, rightPanelWidth=260）
- `PanelState` — 面板 Tab 状态（`activeSidebarTabByModule`）

---

## 1. 模型总览

```
02-asset-management 领域模型（后端 Rust + 前端 TS）

═══════════════════════════════════════════════════════════════════
                    后端领域模型（Rust / SQLite）
═══════════════════════════════════════════════════════════════════

  ┌──────────────────────────┐
  │  StorageMount            │  1 ──── N  assets (FK: mount_id → SET NULL)
  │  ─────────────────────   │
  │  id: String (TEXT PK)    │
  │  name: String            │
  │  mount_type: MountType   │
  │  base_path: String       │
  │  enabled: bool           │
  │  scan_interval: i32      │
  │  last_scanned_at: Option │
  └──────────────────────────┘
           │
           │ 1:N (mount_id FK)
           ▼
  ┌──────────────────────────────────────────────────┐
  │  Asset                                            │
  │  ──────────────────────────────────────────────── │
  │  id: i64 (INTEGER PK)                             │
  │  file_path: String                                │
  │  file_name: String                                │
  │  file_type: AssetFileType  (enum)                 │
  │  file_size: Option<i64>                           │
  │  file_hash: Option<String>   (SHA256)             │
  │  mime_type: Option<String>                        │
  │  thumbnail_path: Option<String>                   │
  │  is_favorite: bool                                │
  │  technical_meta: Option<serde_json::Value>  (JSON) │
  │  mount_id: Option<String>                         │
  │  created_at: String  (ISO 8601)                   │
  │  updated_at: String  (ISO 8601)                   │
  └──────────────────────────────────────────────────┘
           │
           │ 1:1 (asset_id UNIQUE FK, ON DELETE CASCADE)
           ▼
  ┌──────────────────────────────────────┐
  │  AigcMeta                            │
  │  ─────────────────────────────────── │
  │  id: i64 (INTEGER PK)                │
  │  asset_id: i64 (UNIQUE FK → assets)  │
  │  source_tool: Option<String>         │
  │  model_name: Option<String>          │
  │  prompt: Option<String>              │
  │  negative_prompt: Option<String>     │
  │  seed: Option<i64>                   │
  │  steps: Option<i32>                  │
  │  sampler: Option<String>             │
  │  cfg_scale: Option<f64>              │
  │  workflow_json: Option<String>       │
  │  raw_parameters: Option<String>      │
  └──────────────────────────────────────┘

═══════════════════════════════════════════════════════════════════
                    前端领域模型（TypeScript / React）
═══════════════════════════════════════════════════════════════════

  ┌─────────────────────────────────────────────────────────────┐
  │  Workbench 框架层（10-app-shell 提供）                       │
  │  ────────────────────────────────────────────────────────── │
  │  ModuleDef { id:"assets", icon:"FolderOpen", order:10 }     │
  │  ├── sidebarTabs: [                                        │
  │  │     { id:"explorer", label:"资源", icon:"FolderTree" },  │
  │  │     { id:"filter",   label:"筛选", icon:"Filter"    },  │
  │  │   ]                                                     │
  │  └── rightPanelComponent: MetadataSidebar (Phase 2)        │
  └──────────────────────────┬──────────────────────────────────┘
                             │
                             │ 模块主视图 = AssetsModuleView
                             ▼
  ┌─────────────────────────────────────────────────────────────┐
  │  AssetsModuleView (嵌入 WorkbenchArea)                      │
  │  ────────────────────────────────────────────────────────── │
  │  ├── ModuleToolbar (h-10)                                  │
  │  │   ├── SearchInput                                       │
  │  │   ├── TypeDropdown                                      │
  │  │   ├── SortDropdown                                      │
  │  │   ├── ViewToggle (grid/list)                            │
  │  │   └── RefreshButton                                     │
  │  └── GalleryArea (flex-1)                                  │
  │      ├── ScanProgressBanner (条件渲染)                      │
  │      ├── AssetGrid / AssetList                             │
  │      ├── EmptyState / LoadingSkeleton / ErrorState          │
  │      ├── LoadMoreTrigger (触底加载)                         │
  │      ├── BatchToolbar (fixed bottom, 选择模式)              │
  │      └── Lightbox (fixed inset-0 z-[100], 全屏遮罩)        │
  │          ├── PreviewArea (flex-1)                           │
  │          │   ├── TopToolbar (文件名 + 关闭/收藏)            │
  │          │   ├── MediaRenderer (图片/视频/音频/文本)        │
  │          │   ├── NavArrows (← →)                           │
  │          │   └── ThumbnailStrip (底部缩略图条)              │
  │          └── MetadataSidebar (w-80, Phase 1 内嵌)           │
  │              ├── Tab: 属性 (文件信息 + AIGC 参数 + Prompt)   │
  │              ├── Tab: 标签 (已关联标签 chips + 添加入口)    │
  │              └── Tab: 历史 (Phase 2)                       │
  └─────────────────────────────────────────────────────────────┘
```

> **架构决策**: 前端领域模型与后端领域模型通过 REST API + SSE 解耦。`AssetsModuleView` 不直接持有 DB 连接，所有数据通过 `src/shared/api-client.ts` 获取。框架层 `ModuleDef` 在 `src/shared/module-registry.tsx` 中统一注册。

---

## 2. Asset — 资产实体

### 2.1 字段定义

| 字段 | Rust 类型 | SQL 列 | 约束 | 说明 |
|------|-----------|--------|------|------|
| `id` | `i64` | `id` | INTEGER PK AUTOINCREMENT | 自增主键 |
| `file_path` | `String` | `file_path` | NOT NULL | 文件绝对路径 |
| `parent_path` | `Option<String>` | `parent_path` | — | 父目录路径 |
| `file_name` | `String` | `file_name` | NOT NULL | 文件名（含扩展名） |
| `file_size` | `Option<i64>` | `file_size` | — | 字节数 |
| `file_hash` | `Option<String>` | `file_hash` | — | SHA256 哈希 |
| `mime_type` | `Option<String>` | `mime_type` | — | MIME 类型 |
| `file_type` | `AssetFileType` | `file_type` | NOT NULL CHECK IN | 资产分类 |
| `file_ext` | `Option<String>` | `file_ext` | — | 扩展名（含点，如 ".png"） |
| `created_time` | `Option<String>` | `created_time` | — | 文件系统创建时间 |
| `modified_time` | `Option<String>` | `modified_time` | — | 文件系统修改时间 |
| `last_scanned` | `Option<String>` | `last_scanned` | — | 最后扫描时间 |
| `thumbnail_path` | `Option<String>` | `thumbnail_path` | — | 缩略图路径 |
| `is_favorite` | `bool` | `is_favorite` | NOT NULL DEFAULT 0 | 收藏标记 |
| `technical_meta` | `Option<Value>` | `technical_meta` | — | JSON: 技术元数据 |
| `mount_id` | `Option<String>` | `mount_id` | FK → storage_mounts(id) ON DELETE SET NULL | 所属挂载点 |
| `created_at` | `String` | `created_at` | NOT NULL DEFAULT datetime('now') | 入库时间 |
| `updated_at` | `String` | `updated_at` | NOT NULL DEFAULT datetime('now') | 最后更新时间 |

### 2.2 Rust 类型定义

```rust
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

/// 数据库行（直接映射 assets 表）
#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct AssetRow {
    pub id: i64,
    pub file_path: String,
    pub parent_path: Option<String>,
    pub file_name: String,
    pub file_size: Option<i64>,
    pub file_hash: Option<String>,
    pub mime_type: Option<String>,
    pub file_type: String,         // DB 存储为字符串
    pub file_ext: Option<String>,
    pub created_time: Option<String>,
    pub modified_time: Option<String>,
    pub last_scanned: Option<String>,
    pub thumbnail_path: Option<String>,
    pub is_favorite: bool,         // SQLite INTEGER → bool
    pub technical_meta: Option<serde_json::Value>,
    pub mount_id: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

/// API 响应 — 资产详情（含 AIGC 元数据）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssetDetail {
    #[serde(flatten)]
    pub asset: AssetSummary,
    pub aigc_meta: Option<AigcMetaSummary>,
    pub parent_path: Option<String>,
    pub created_time: Option<String>,
    pub modified_time: Option<String>,
    pub last_scanned: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

/// API 响应 — 资产列表项（精简字段）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssetSummary {
    pub id: i64,
    pub file_name: String,
    pub file_path: String,
    pub file_type: String,
    pub file_size: Option<i64>,
    pub file_hash: Option<String>,
    pub mime_type: Option<String>,
    pub file_ext: Option<String>,
    pub thumbnail_path: Option<String>,
    pub is_favorite: bool,
    pub technical_meta: Option<serde_json::Value>,
    pub mount_id: Option<String>,
}
```

### 2.3 TechnicalMeta 结构

```rust
/// 技术元数据（从 JSON 反序列化）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TechnicalMeta {
    // 图片
    #[serde(skip_serializing_if = "Option::is_none")]
    pub width: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub height: Option<u32>,

    // 视频/音频
    #[serde(skip_serializing_if = "Option::is_none")]
    pub duration: Option<f64>,      // 秒
    #[serde(skip_serializing_if = "Option::is_none")]
    pub codec: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fps: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sample_rate: Option<u32>,   // Hz
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bitrate: Option<u32>,       // kbps

    // 文本
    #[serde(skip_serializing_if = "Option::is_none")]
    pub encoding: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub line_count: Option<u32>,
}
```

### 2.4 前端类型对齐

```typescript
// src/shared/types/asset.ts

export interface AssetSummary {
  id: number;
  file_name: string;
  file_path: string;
  file_type: AssetFileType;
  file_size?: number;
  file_hash?: string;
  mime_type?: string;
  file_ext?: string;
  thumbnail_path?: string;
  is_favorite: boolean;
  technical_meta?: TechnicalMeta;
  mount_id?: string;
}

export interface AssetDetail extends AssetSummary {
  aigc_meta?: AigcMetaSummary;
  parent_path?: string;
  created_time?: string;
  modified_time?: string;
  last_scanned?: string;
  created_at: string;
  updated_at: string;
}

export interface TechnicalMeta {
  width?: number;
  height?: number;
  duration?: number;
  codec?: string;
  fps?: number;
  sample_rate?: number;
  bitrate?: number;
  encoding?: string;
  line_count?: number;
}

export type AssetFileType = 'image' | 'video' | 'audio' | '3d_model' | 'text';
```

---

## 3. AigcMeta — AIGC 元数据实体

### 3.1 字段定义

| 字段 | Rust 类型 | SQL 列 | 约束 | 说明 |
|------|-----------|--------|------|------|
| `id` | `i64` | `id` | INTEGER PK AUTOINCREMENT | 自增主键 |
| `asset_id` | `i64` | `asset_id` | UNIQUE FK → assets(id) ON DELETE CASCADE | 1:1 关联 |
| `source_tool` | `Option<String>` | `source_tool` | — | "comfyui" / "automatic1111" / "midjourney" |
| `model_name` | `Option<String>` | `model_name` | — | 模型名称 |
| `model_hash` | `Option<String>` | `model_hash` | — | 模型哈希 |
| `prompt` | `Option<String>` | `prompt` | — | 正向提示词 |
| `negative_prompt` | `Option<String>` | `negative_prompt` | — | 负向提示词 |
| `steps` | `Option<i32>` | `steps` | — | 采样步数 |
| `sampler` | `Option<String>` | `sampler` | — | 采样器名称 |
| `cfg_scale` | `Option<f64>` | `cfg_scale` | — | CFG 引导系数 |
| `seed` | `Option<i64>` | `seed` | — | 随机种子 |
| `width` | `Option<i32>` | `width` | — | 生成宽度 |
| `height` | `Option<i32>` | `height` | — | 生成高度 |
| `workflow_json` | `Option<String>` | `workflow_json` | — | ComfyUI workflow JSON 原文 |
| `raw_parameters` | `Option<String>` | `raw_parameters` | — | 其他工具参数原文 |
| `vision_description` | `Option<String>` | `vision_description` | — | AI 视觉描述（Phase 2+） |
| `extracted_at` | `Option<String>` | `extracted_at` | — | 提取时间 |

### 3.2 Rust 类型定义

```rust
/// 数据库行（直接映射 aigc_meta 表）
#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct AigcMetaRow {
    pub id: i64,
    pub asset_id: i64,
    pub source_tool: Option<String>,
    pub model_name: Option<String>,
    pub model_hash: Option<String>,
    pub prompt: Option<String>,
    pub negative_prompt: Option<String>,
    pub steps: Option<i32>,
    pub sampler: Option<String>,
    pub cfg_scale: Option<f64>,
    pub seed: Option<i64>,
    pub width: Option<i32>,
    pub height: Option<i32>,
    pub workflow_json: Option<String>,
    pub raw_parameters: Option<String>,
    pub vision_description: Option<String>,
    pub extracted_at: Option<String>,
}

/// API 响应 — AIGC 元数据摘要（不返回 workflow_json/raw_parameters 全文）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AigcMetaSummary {
    pub source_tool: Option<String>,
    pub model_name: Option<String>,
    pub model_hash: Option<String>,
    pub prompt: Option<String>,
    pub negative_prompt: Option<String>,
    pub steps: Option<i32>,
    pub sampler: Option<String>,
    pub cfg_scale: Option<f64>,
    pub seed: Option<i64>,
    pub width: Option<i32>,
    pub height: Option<i32>,
    pub workflow_json: Option<String>,    // 详情接口才返回
    pub raw_parameters: Option<String>,   // 详情接口才返回
    pub extracted_at: Option<String>,
}
```

### 3.3 前端类型对齐

```typescript
export interface AigcMetaSummary {
  source_tool?: string;
  model_name?: string;
  model_hash?: string;
  prompt?: string;
  negative_prompt?: string;
  steps?: number;
  sampler?: string;
  cfg_scale?: number;
  seed?: number;
  width?: number;
  height?: number;
  workflow_json?: string;
  raw_parameters?: string;
  extracted_at?: string;
}
```

---

## 4. StorageMount — 存储挂载点实体

### 4.1 字段定义

| 字段 | Rust 类型 | SQL 列 | 约束 | 说明 |
|------|-----------|--------|------|------|
| `id` | `String` | `id` | TEXT PK | UUID v4 |
| `name` | `String` | `name` | NOT NULL | 人类可读名称 |
| `mount_type` | `MountType` | `mount_type` | NOT NULL CHECK IN | 存储类型 |
| `connection_string` | `Option<String>` | `connection_string` | — | 连接字符串（SFTP/S3 用） |
| `credentials_encrypted` | `Option<String>` | `credentials_encrypted` | — | 加密凭证 |
| `base_path` | `String` | `base_path` | NOT NULL | 根路径 |
| `enabled` | `bool` | `enabled` | NOT NULL DEFAULT 1 | 是否启用 |
| `scan_interval` | `i32` | `scan_interval` | NOT NULL DEFAULT 0 | 0=手动触发 |
| `last_scanned_at` | `Option<String>` | `last_scanned_at` | — | 最后扫描时间 |

### 4.2 Rust 类型定义

```rust
/// 数据库行（直接映射 storage_mounts 表）
#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct StorageMountRow {
    pub id: String,
    pub name: String,
    pub mount_type: String,
    pub connection_string: Option<String>,
    pub credentials_encrypted: Option<String>,
    pub base_path: String,
    pub enabled: bool,
    pub scan_interval: i32,
    pub last_scanned_at: Option<String>,
}

/// API 响应 — 挂载点详情
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StorageMountDetail {
    pub id: String,
    pub name: String,
    pub mount_type: String,
    pub base_path: String,
    pub enabled: bool,
    pub scan_interval: i32,
    pub last_scanned_at: Option<String>,
    pub asset_count: Option<i64>,     // 关联资产数
}

/// API 请求 — 创建挂载点
#[derive(Debug, Clone, Deserialize)]
pub struct CreateMountRequest {
    pub name: String,
    pub mount_type: String,
    pub base_path: String,
}

/// API 请求 — 更新挂载点
#[derive(Debug, Clone, Deserialize)]
pub struct UpdateMountRequest {
    pub name: Option<String>,
    pub base_path: Option<String>,
    pub enabled: Option<bool>,
    pub scan_interval: Option<i32>,
}

/// 连接验证结果
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VerifyResult {
    pub status: String,          // "ok" | "error"
    pub message: String,
    pub file_count: Option<u32>,
}
```

### 4.3 前端类型对齐

```typescript
export interface StorageMountDetail {
  id: string;
  name: string;
  mount_type: MountType;
  base_path: string;
  enabled: boolean;
  scan_interval: number;
  last_scanned_at?: string;
  asset_count?: number;
}

export interface CreateMountRequest {
  name: string;
  mount_type: MountType;
  base_path: string;
}

export interface UpdateMountRequest {
  name?: string;
  base_path?: string;
  enabled?: boolean;
  scan_interval?: number;
}

export interface VerifyResult {
  status: 'ok' | 'error';
  message: string;
  file_count?: number;
}

export type MountType = 'local' | 'sftp' | 's3' | 'webdav';
```

### 4.4 挂载点扫描状态（前端）

```typescript
/// 挂载点扫描状态枚举（前端 UI 状态，非持久化）
export type MountScanStatus = 'idle' | 'scanning' | 'paused' | 'error';

/// 挂载点前端视图模型（组合后端数据 + UI 状态）
export interface MountViewModel {
  mount: StorageMountDetail;
  scanStatus: MountScanStatus;
  scanProgress?: ScannerProgress;  // 仅 scanning 时有值
}
```

---

## 5. 枚举定义

### 5.1 AssetFileType

```rust
/// 资产文件类型（与 DB CHECK 约束对齐）
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AssetFileType {
    Image,
    Video,
    Audio,
    #[serde(rename = "3d_model")]
    Model3d,
    Text,
}

impl AssetFileType {
    /// 从扩展名推断文件类型
    pub fn from_ext(ext: &str) -> Option<Self> {
        match ext.to_lowercase().as_str() {
            ".png" | ".jpg" | ".jpeg" | ".gif" | ".webp" | ".bmp" | ".tiff" | ".avif" => Some(Self::Image),
            ".mp4" | ".mov" | ".webm" | ".avi" | ".mkv" | ".m4v" => Some(Self::Video),
            ".mp3" | ".wav" | ".flac" | ".aac" | ".ogg" | ".m4a" | ".wma" => Some(Self::Audio),
            ".glb" | ".gltf" | ".fbx" | ".obj" | ".blend" | ".stl" | ".usd" | ".usdz" => Some(Self::Model3d),
            ".txt" | ".json" | ".yaml" | ".yml" | ".csv" | ".md" | ".log" | ".xml" | ".toml" => Some(Self::Text),
            _ => None,
        }
    }

    /// 转 DB 字符串
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Image => "image",
            Self::Video => "video",
            Self::Audio => "audio",
            Self::Model3d => "3d_model",
            Self::Text => "text",
        }
    }

    /// 从 DB 字符串解析
    pub fn from_db_str(s: &str) -> Option<Self> {
        match s {
            "image" => Some(Self::Image),
            "video" => Some(Self::Video),
            "audio" => Some(Self::Audio),
            "3d_model" => Some(Self::Model3d),
            "text" => Some(Self::Text),
            _ => None,
        }
    }
}
```

### 5.2 MountType

```rust
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MountType {
    Local,
    Sftp,
    S3,
    Webdav,
}

impl MountType {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Local => "local",
            Self::Sftp => "sftp",
            Self::S3 => "s3",
            Self::Webdav => "webdav",
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "local" => Some(Self::Local),
            "sftp" => Some(Self::Sftp),
            "s3" => Some(Self::S3),
            "webdav" => Some(Self::Webdav),
            _ => None,
        }
    }
}
```

### 5.3 前端 AssetFileType 与 Lucide 图标映射

> 原型 `sidebar-filter.md` 和 `assets-module-view.md` 定义了前端类型图标映射。

```typescript
// src/shared/types/asset.ts

/// 类型 → Lucide 图标映射（与 sidebar-filter.md 原型一致）
export const ASSET_TYPE_ICON: Record<AssetFileType, string> = {
  image:    'Image',
  video:    'Video',
  audio:    'Music',
  text:     'FileText',      // 注意：DB 用 "text"，前端图标用 "FileText"
  '3d_model': 'Box',
};
```

> **说明**: DB schema 中的 `file_type` 值为 `text`（文档类型），但前端 Lucide 图标使用 `FileText`，筛选面板中使用 `document` 作为筛选值。API 层不做转换，前端自行映射。

---

## 6. ScannerProgress — 扫描进度 SSE 事件模型

### 6.1 Rust 类型定义

```rust
/// SSE 扫描进度事件
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScannerProgress {
    pub scan_id: String,
    pub current_file: Option<String>,
    pub scanned: u32,
    pub total: u32,
    pub status: ScanStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ScanStatus {
    Progress,
    Completed,
    Stopped,     // ★ v3 新增：用户手动暂停
    Error,
}

/// 扫描完成摘要
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanCompletedSummary {
    pub scan_id: String,
    pub status: String,         // "completed"
    pub scanned: u32,
    pub new: u32,
    pub updated: u32,
    pub skipped: u32,
}

/// 扫描错误摘要
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanErrorSummary {
    pub scan_id: String,
    pub error: String,
    pub error_code: u32,
}

/// 扫描触发请求
#[derive(Debug, Clone, Deserialize)]
pub struct ScanTriggerRequest {
    pub mount_id: String,
}

/// ★ v3 新增：扫描停止请求
#[derive(Debug, Clone, Deserialize)]
pub struct ScanStopRequest {
    pub scan_id: String,
}
```

### 6.2 前端类型对齐

```typescript
export interface ScannerProgress {
  scan_id: string;
  current_file?: string;
  scanned: number;
  total: number;
  status: 'progress' | 'completed' | 'stopped' | 'error';
}

export interface ScanCompletedSummary {
  scan_id: string;
  status: 'completed';
  scanned: number;
  new: number;
  updated: number;
  skipped: number;
}

export interface ScanErrorSummary {
  scan_id: string;
  error: string;
  error_code: number;
}
```

---

## 7. 批量操作模型

### 7.1 Rust 类型定义

```rust
/// 批量删除请求
#[derive(Debug, Clone, Deserialize)]
pub struct BatchDeleteRequest {
    pub ids: Vec<i64>,
}

/// 批量删除响应
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchDeleteResponse {
    pub deleted: u32,
    pub failed: Vec<BatchDeleteFailure>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchDeleteFailure {
    pub id: i64,
    pub reason: String,
}
```

### 7.2 前端类型对齐

```typescript
export interface BatchDeleteRequest {
  ids: number[];
}

export interface BatchDeleteResponse {
  deleted: number;
  failed: BatchDeleteFailure[];
}

export interface BatchDeleteFailure {
  id: number;
  reason: string;
}
```

---

## 8. 查询参数模型

### 8.1 资产列表查询

```rust
#[derive(Debug, Deserialize)]
pub struct AssetListQuery {
    #[serde(default = "default_page")]
    pub page: u32,
    #[serde(default = "default_page_size")]
    pub page_size: u32,
    pub file_type: Option<String>,        // 逗号分隔: "image,video"
    pub search: Option<String>,           // 关键词搜索
    pub favorite_only: Option<bool>,      // 仅收藏
    pub sort_by: Option<String>,          // name|date|size|type
    #[serde(default = "default_sort_order")]
    pub sort_order: String,               // asc|desc
    pub mount_id: Option<String>,         // 按挂载点筛选
}

fn default_page() -> u32 { 1 }
fn default_page_size() -> u32 { 50 }
fn default_sort_order() -> String { "desc".to_string() }
```

### 8.2 前端查询参数类型

```typescript
export interface AssetListQuery {
  page?: number;
  page_size?: number;
  file_type?: string;          // "image,video,audio"
  search?: string;
  favorite_only?: boolean;
  sort_by?: 'name' | 'date' | 'size' | 'type';
  sort_order?: 'asc' | 'desc';
  mount_id?: string;
}
```

---

## 9. 前端视图状态模型 (v3 新增)

### 9.1 AssetsModuleView 状态

```typescript
/// AssetsModuleView 的 UI 状态枚举
export type ModuleViewState =
  | { kind: 'loading' }
  | { kind: 'ready'; assets: AssetSummary[]; total: number }
  | { kind: 'empty' }
  | { kind: 'error'; message: string; detail?: string }
  | { kind: 'scanning'; progress: ScannerProgress; assets: AssetSummary[] };

/// 视图模式
export type ViewMode = 'grid' | 'list';

/// 批量选择模式
export interface BatchSelectionState {
  enabled: boolean;
  selectedIds: Set<number>;
}
```

### 9.2 Lightbox 状态

```typescript
/// Lightbox 打开/关闭状态
export interface LightboxState {
  open: boolean;
  currentIndex: number;          // 当前资产在 gallery 列表中的索引
  assetList: AssetSummary[];     // Lightbox 可导航的资产列表（受当前筛选影响）
}

/// MetadataSidebar 内 Tab
export type MetadataSidebarTab = 'properties' | 'tags' | 'history';
```

### 9.3 Sidebar Explorer 状态

```typescript
/// Sidebar Explorer Tab 状态
export interface SidebarExplorerState {
  mounts: MountViewModel[];
  expandedMountId: string | null;   // 当前展开的挂载点
}
```

---

## 10. 模型间关系图

```
                    ┌─────────────────────────┐
                    │  StorageMount            │
                    │  ─────────────────────   │
                    │  id: TEXT PK             │
                    │  mount_type: MountType   │
                    │  base_path: String       │
                    │  enabled: bool           │
                    └───────┬─────────────────┘
                            │
                            │ 1:N (assets.mount_id FK)
                            │ ON DELETE SET NULL
                            ▼
                    ┌─────────────────────────┐
                    │  Asset                   │
                    │  ─────────────────────   │
                    │  id: INTEGER PK          │
                    │  file_type: AssetFileType│
                    │  is_favorite: bool       │
                    │  technical_meta: JSON    │
                    └───────┬─────────────────┘
                            │
                            │ 1:1 (aigc_meta.asset_id UNIQUE FK)
                            │ ON DELETE CASCADE
                            ▼
                    ┌─────────────────────────┐
                    │  AigcMeta                │
                    │  ─────────────────────   │
                    │  id: INTEGER PK          │
                    │  asset_id: UNIQUE FK     │
                    │  source_tool: String     │
                    │  prompt/seed/steps/...   │
                    └─────────────────────────┘

  框架层关系（前端）:
  
  ModuleDef (id="assets")
  ├── sidebarTabs[0] → SidebarTabDef (id="explorer") → SidebarExplorer (MountViewModel[])
  ├── sidebarTabs[1] → SidebarTabDef (id="filter")   → SidebarFilter
  ├── component      → AssetsModuleView
  │                     ├── ModuleToolbar
  │                     ├── GalleryArea (AssetGrid/AssetList)
  │                     │   └── Lightbox (LightboxState + MetadataSidebar)
  │                     └── BatchToolbar (BatchSelectionState)
  └── rightPanelComponent → MetadataSidebar (Phase 2)

  ScannerProgress (瞬时，不持久化):
    scan_id → current_file, scanned, total, status
    通过 SSE broadcast channel 推送，前端 EventSource 消费
```

---

## 11. 约束速查

| 实体 | 约束 | 来源 |
|------|------|------|
| `Asset.file_type` | CHECK IN ('image','video','audio','3d_model','text') | schema.sql |
| `Asset.file_hash` | SHA256，可选但扫描后必填 | scanner invariant |
| `Asset.mount_id` | FK → storage_mounts(id) ON DELETE SET NULL | schema.sql |
| `AigcMeta.asset_id` | UNIQUE FK → assets(id) ON DELETE CASCADE | schema.sql |
| `StorageMount.mount_type` | CHECK IN ('local','sftp','s3','webdav') | schema.sql |
| `StorageMount.base_path` | 应用层唯一性（同 mount_type） | C1 spec I3 |
| `ScannerProgress.status` | progress → completed/stopped/error 终态 | C2 spec |
| `BatchDeleteRequest.ids` | 非空 Vec，至少 1 个元素 | C10 spec |
| `AssetListQuery.page` | ≥ 1，默认 1 | validation-rules.md |
| `AssetListQuery.page_size` | 1–100，默认 50 | validation-rules.md |
| `AssetListQuery.sort_by` | 白名单: name/date/size/type | validation-rules.md |
| `ModuleDef.id` | 全局唯一 `"assets"` | module-integration.md §2.1 |
| `ModuleDef.icon` | 有效 Lucide 图标名 `"FolderOpen"` | module-integration.md §2.2 |
| `ModuleDef.order` | 10（资产管理排第一） | module-integration.md §2.1 |
| `SidebarTabDef.component` | React.lazy 懒加载 | module-integration.md §2.3 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — Asset / AigcMeta / StorageMount / ScannerProgress / 枚举 / 批量操作 / 查询参数模型 |
| 2026-07-08 | **v3 对齐**: 新增前端视图状态模型（§9）、ModuleDef 注册上下文（§0）、挂载点扫描状态（§4.4）、ScanStatus.Stopped 变体（§6.1）、框架层约束（§11）；更新架构定位说明（§0）；模型关系图增加框架层关系 |
| 2026-07-10 | **[doc-updater 修缮]**: 删除 [ADDITIVE 03] 03 痕迹（is_default 字段、DEFAULT_ASSETS_DIR 配置项、4 条约束速查行）—— 03 行为唯一记录于 03-default-asset-mount patch 文档 |
