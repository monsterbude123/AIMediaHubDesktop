# C4: Thumbnail Generation

> **Capability**: 为图片和视频资产生成缩略图（WebP 格式）
> **依赖**: C2 (Scanner 调用) + image-rs crate + ffmpeg（可选）
> **产出**: `services/scanner/thumbnail.rs`

---

## BDD Scenarios

### Scenario 1: 图片缩略图生成

```
Given 一张 2048x1536 的 JPEG 图片
When  Scanner 调用 generate_thumbnail(image_path)
Then  使用 image-rs 打开 → resize（最大边 400px，保持宽高比）→ 保存为 WebP (q=80%)
And   输出：400x300 WebP 文件，大小 < 50KB
And   保存到 {data_dir}/thumbnails/{hash[:2]}/{hash}.webp
And   更新 assets.thumbnail_path 为该路径
```

### Scenario 2: 视频首帧缩略图

```
Given 一个 1920x1080 MP4 视频文件
When  Scanner 调用 generate_thumbnail(video_path)
Then  执行: ffmpeg -i input.mp4 -ss 00:00:01 -vframes 1 -f image2pipe -
And  通过 pipe 接收 PNG 数据 → image-rs resize(400px) → WebP
And   输出缩略图文件
And   如果 ffmpeg 不可用 → 返回 warning，thumbnail_path 保持 null
```

### Scenario 3: 缩略图 hash 去重共享

```
Given 两个不同路径的文件具有相同的 SHA256（硬链接或副本）
When  第一个文件生成缩略图 → {hash}.webp
And   第二个文件扫描时检测到相同 hash
Then  复用已有缩略图路径，不重新生成
And   两个 assets 记录的 thumbnail_path 指向同一文件
```

### Scenario 4: 缩略图生成失败降级

```
Given 一个无法解码的损坏图片文件
When  调用 generate_thumbnail(corrupt_path)
Then  返回 Err(AppError::ThumbnailGenerationFailed)
And  扫描器捕获错误 → 记录 warning
And   资产正常入库，thumbnail_path 为 null
And   前端展示默认文件类型图标（而非缩略图）
```

---

## Invariants

### I1: 缩略图统一规格

| 参数 | 值 |
|------|-----|
| 格式 | WebP |
| 质量 | 80% |
| 最大边 | 400px |
| 保持比例 | 是 |
| 存储路径 | `{data_dir}/thumbnails/{hash[:2]}/{hash}.webp` |
| 命名 | 基于文件内容 SHA256（非文件路径） |

### I2: 缩略图生命周期

- **创建**：扫描新文件时生成
- **更新**：文件内容变更（SHA256 变化）时重新生成
- **删除**：资产删除时 CASCADE 删除缩略图文件
- **孤儿清理**：每周定期扫描 thumbnails 目录，删除无对应 asset 记录的孤儿文件
- **hash 碰撞**：写入前检查文件是否已存在，共享同一 hash 的不同资产

### I3: 支持的资产类型

| 类型 | 缩略图 | 实现 |
|------|--------|------|
| image | ✅ WebP 缩略图 | image-rs |
| video | ✅ 首帧 WebP | ffmpeg + image-rs |
| audio | ❌ Phase 1 无缩略图 | 前端展示音频图标 |
| 3d_model | ❌ Phase 1 无缩略图 | 前端展示 3D 图标 |
| text | ❌ 无缩略图 | 前端展示文本图标 |

---

## E2E Scenarios

### E2E-1: 批量缩略图生成

```
1. 准备 50 张不同尺寸的图片（512x512 到 4096x2160）
2. 触发扫描
3. 验证：
   - 50 个 .webp 文件在 thumbnails/ 目录
   - 每张最大边 ≤ 400px
   - 每张 < 100KB
   - 所有 assets.thumbnail_path 非 null
```

### E2E-2: 资产删除 → 缩略图清理

```
1. 扫描入库 10 张图片（生成 10 个缩略图）
2. DELETE /api/v1/assets/1（删除第一张）
3. 验证：
   - assets 表剩 9 条
   - thumbnails/ 目录剩 9 个文件（asset 1 的缩略图被删除）
```

### E2E-3: ffmpeg 不可用降级

```
1. 确保系统无 ffmpeg（或 PATH 不可达）
2. 扫描含视频的目录
3. 验证：
   - 视频资产入库（thumbnail_path = null）
   - 图片资产缩略图正常生成
   - 日志含 warning: "ffmpeg not found, skipping video thumbnail"
```

---

## Performance Targets

| 场景 | 目标 |
|------|------|
| 单张图片缩略图 | < 500ms |
| 单段视频首帧 | < 2s（含 ffmpeg 启动） |
| 50 张批量 | < 30s |
| 缩略图文件大小 | < 100KB/张 |

---

## Out of Scope

- 音频波形图生成（Phase 3）
- 3D 模型预览图（Phase 3，展示图标即可）
- 自定义缩略图尺寸（固定 400px）
- 缩略图水印/叠加
- GPU 加速缩略图生成

---

## UI 规范 (v7 §7 引用)

> **权威来源**: [module-integration.md §7](../../../../../standards/module-integration.md) 响应式 + 紧凑 UI 条款

| 维度 | 规范 |
|------|------|
| 缩略图默认尺寸 | 最大边 400px（卡片 1:1 渲染） |
| 缩略图卡片间距 | 网格 `gap-2` (xs) / `gap-3` (sm) / `gap-4` (md+) |
| 缩略图加载态 | 骨架占位 + `animate-pulse`，高度等同实际卡片 |
| 缩略图错误态 | 降级为文件类型图标（`Volume2` / `FileText` / `Box`） |
| 缩略图缓存 | 路径 `{data_dir}/thumbnails/{hash[:2]}/{hash}.webp`（后端责任，UI 不直接处理） |

**关联 UI 规范文档**:
- AssetCard 缩略图渲染 → [prototypes/gallery.md §2.1](../../../prototypes/gallery.md)

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 缩略图生成 BDD/Invariants/E2E 场景 |
| 2026-07-10 | **[doc-updater ADDITIVE 修缮]**: 新增「UI 规范 (v7 §7 引用)」章节 |
