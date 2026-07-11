# Proposal: 02-asset-management

> **日期**: 2026-07-06 | **状态**: Intake → Proposal
> **来源**: `docs/modules/01-asset-management.md`（权威模块文档）
> **基线**: 01-scaffold-foundation（DDL 已就绪，service/api 待实现）

---

## 1. Why

### 1.1 问题

AIGC 创作者的本地文件系统中散落着数千张生成图、视频、音频文件。这些文件包含珍贵的生成参数（prompt、seed、model、workflow），但目前没有任何工具能够：
- 自动发现并索引这些文件
- 提取嵌入的 AIGC 元数据（ComfyUI workflow、SD WebUI parameters）
- 以画廊形式快速浏览和筛选
- 将文件与生成参数关联

### 1.2 价值

资产管理是整个平台的**数据基础层**。没有资产管理，AI 服务、任务队列、标签系统都失去操作对象。这是 MVP 最核心的模块之一。

### 1.3 当前状态

- ✅ DDL：`assets` / `aigc_meta` / `storage_mounts` 表已创建
- ✅ 依赖：walkdir、image、sha2 已在 Cargo.toml
- ❌ Rust service 层：无
- ❌ API 端点：无
- 🟡 前端：仅 AssetsPage 占位

---

## 2. What

### 2.1 核心交付物

10 个 Capability，分 3 层：

**后端基础层（Rust）**：
| C# | Capability | 产出 |
|----|-----------|------|
| C1 | Storage Mount Management | `services/storage/` — Storage trait + LocalStorage impl + CRUD API |
| C2 | Directory Scanner | `services/scanner/` — ScannerService + 三级跳过 + SSE 进度 |
| C3 | Metadata Extraction | `services/scanner/metadata/` — 5 种提取器 + MetadataExtractor trait |
| C4 | Thumbnail Generation | `services/scanner/thumbnail.rs` — image-rs WebP + ffmpeg 首帧 |

**API 层（Rust → Axum）**：
| C# | Capability | 产出 |
|----|-----------|------|
| — | Asset API | `api/assets/` — CRUD + 扫描触发 + SSE + 收藏 + 批量 |
| — | Storage Mount API | `api/storage_mounts/` — CRUD + 验证连接 |

**前端层（React）**：
| C# | Capability | 产出 |
|----|-----------|------|
| C5 | Gallery + Browse | AssetGrid + AssetCard + 类型筛选 + 视图切换 |
| C6 | Lightbox + Detail | AssetLightbox + MetadataSidebar + 键盘导航 |
| C7 | AIGC Auto-Registration | 事件订阅 + 自动刷新 |
| C8 | Search & Filter | SearchBar + FilterBar + SortSelector |
| C9 | Favorites | FavoriteButton + 收藏筛选 |
| C10 | Batch Operations | MultiSelect + BatchToolbar + BatchDeleteDialog |

### 2.2 非功能性需求

| 维度 | 目标 |
|------|------|
| 扫描性能 | 1000 文件 < 5s（walkdir 并行 + 批量事务） |
| 缩略图生成 | 单张 < 500ms（图片）/ < 2s（视频首帧） |
| 内存 | 扫描期间 < 200MB |
| 前端渲染 | 虚拟滚动（>500 资产时） |
| 数据库 | 每 100 文件一批事务 |

---

## 3. Capabilities 详情

### C1: Storage Mount Management

- Storage trait 六方法：`list` / `get` / `put` / `delete` / `exists` / `stat`
- Phase 1 仅 `LocalStorage` 实现（`std::fs` + `walkdir`）
- CRUD API：`/api/v1/storage-mounts`
- 连接验证：`POST /api/v1/storage-mounts/:id/verify`（检查路径可读）

### C2: Directory Scanner

- ScannerService 核心引擎
- 三级跳过：mtime 未变 → size 未变 → SHA256 未变
- 增量扫描：窗口焦点触发
- SSE 进度：`current_file` + `scanned` + `total`
- 扫描完成：清理孤立记录 + 发射 `scan:completed` 事件

### C3: Metadata Extraction

- 策略模式：`MetadataExtractorRegistry` + `MetadataExtractor` trait
- 5 种提取器：PNG（AIGC chunk）、Video（ffprobe）、Audio（ffprobe）、Text、Model3D
- PNG AIGC 解析：tEXt chunk → "parameters"（SD WebUI）/ "workflow"（ComfyUI）
- 提取失败不阻塞入库（文件仍作为普通资产入库）

### C4: Thumbnail Generation

- 图片：image-rs → resize(400px) → WebP (q=80%)
- 视频：ffmpeg → 首帧截图 → pipe → image-rs → WebP
- 缓存：`{data_dir}/thumbnails/{hash[:2]}/{hash}.webp`
- 清理：资产删除时同步删除；每周孤儿清理

### C5: Gallery + Browse

- 双视图：网格（默认）+ 列表
- 类型卡片：图片/视频/音频/3D/文本各自展示（缩略图 + 文件类型图标）
- 筛选栏：类型 checkbox、收藏开关、排序下拉
- 响应式：网格 2-6 列自适应

### C6: Lightbox + Detail

- 全屏预览：图片（缩放/拖拽）、视频（播放控制）、音频（播放条）、文本（只读）
- MetadataSidebar：技术元数据（尺寸/时长/编码）+ AIGC 参数（prompt/seed/model/workflow）
- 键盘导航：← → 切换、Esc 关闭、Space 播放/暂停
- 四状态：默认/加载中/空内容/加载错误

### C7: AIGC Auto-Registration

- 监听 `asset:created` 事件
- 任务完成产出自带 source_tool 参数
- 自动关联 aigc_meta

### C8: Search & Filter

- 关键词：LIKE 匹配 file_name + prompt
- 类型筛选：CHECK IN ('image','video','audio','3d_model','text')
- 排序：name / date / size / type，asc/desc
- 分页：page + page_size

### C9: Favorites

- 单资产收藏切换：PATCH `is_favorite`
- 收藏筛选：`favorite_only` 参数

### C10: Batch Operations

- 多选模式：Checkbox + Shift 范围选择
- 批量操作：删除（确认对话框）、打标（预留接口）

---

## 4. Non-Goals（明确不做）

| 排除项 | 原因 |
|--------|------|
| SFTP/S3/WebDAV 挂载 | Phase 2 feature gate |
| 文件夹树导航 | Phase 2（当前平铺浏览） |
| 标签系统 | 独立模块 04-tag-system |
| AI 自动打标 | 独立模块 05 |
| 重复文件检测/管理 | Phase 2 |
| 图片编辑（裁剪/滤镜） | Phase 3 |
| 音频波形图 | Phase 3 |
| 3D 模型缩略图 | Phase 3（当前展示图标） |
| 文件系统实时监听（notify） | Phase 2（当前仅焦点增量） |
| 资产集合（Project/Playlist） | Phase 2 |
| 用户认证/多用户 | MVP 单用户桌面应用 |

---

## 5. 风险 & 缓解

| 风险 | 影响 | 缓解 |
|------|------|------|
| ffmpeg/ffprobe 未安装 | 视频/音频元数据+缩略图无法生成 | 优雅降级：记录警告，资产仍入库 |
| 大目录扫描耗时 | UI 卡顿 | walkdir 并行 + SSE 实时进度 + 批量事务 |
| PNG 非标准 chunk | AIGC 元数据提取失败 | 跳过，作为普通图片入库 |
| 缩略图磁盘占用 | 大量缩略图占空间 | WebP 压缩 + hash 去重共享 + 每周孤儿清理 |

---

## 6. 最小业务闭环（V7.1 NEW — 验收硬标准）

> 闭环断裂 = 不可交付。以下步骤全部在浏览器中可达，才通过验收。

```
S1: 打开应用 → 空状态 → 点击"添加资产目录"CTA → 挂载管理UI弹出
S2: 填写挂载点（名称+本地路径）→ 提交 → 列表展示新条目
S3: 点击"扫描" → SSE进度更新 → 扫描完成通知
S4: 画廊自动刷新 → 资产卡片（缩略图+文件名+类型badge）出现
S5: 点击资产 → Lightbox全屏预览 → 元数据侧边栏展示
S6: ← → 切换资产 / Esc 关闭 → 回到画廊
```

**闭环阻断项（缺一不可交付）**:
- StorageMount 管理 UI（C1 前端：列表 + 添加Dialog + 删除 + 验证按钮）
- EmptyState CTA 回调连接（C1→C5 桥接）
- AssetGrid/AssetCard 数据渲染（C5）
- AssetLightbox + MetadataSidebar（C6）

## 7. 时间估算

| 层级 | 内容 | 预估 |
|------|------|------|
| 后端基础 | C1 Storage + C2 Scanner + C3 Metadata + C4 Thumbnail | 3-4 天 |
| API 层 | assets + storage-mounts REST + SSE | 1 天 |
| 前端闭环（P0） | C1 挂载管理UI + C5 画廊 + C6 Lightbox | 1-2 天 |
| 前端扩展（P1） | C7-C10 Search/Favorites/Batch/Auto-Register | 1 天 |
| **总计** | | **6-8 天**（闭环优先，扩展后补） |
