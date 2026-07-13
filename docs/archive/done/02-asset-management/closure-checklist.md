# 02-asset-management — Closure Checklist

> **阶段**: Closure-Define | **日期**: 2026-07-06
> **来源**: state-card.md 闭环链 S1→S6 + 10 Capability specs + 4 contracts + tasks.md
> **Review 状态**: ✅ APPROVED（重审 4.71/5.0 A级）
> **框架**: fullstack4traev8 V7

---

## 最小业务闭环链

```
S1: 打开应用 → 看到空状态 → 点击"添加资产目录" CTA
S2: 填写挂载点（名称+路径）→ 提交 → 挂载点列表展示新条目
S3: 点击"扫描" → SSE 进度更新 → 扫描完成
S4: 画廊自动刷新 → 资产卡片出现（缩略图+文件名+类型badge）
S5: 点击资产 → Lightbox 全屏预览 → 元数据侧边栏展示技术/AIGC信息
S6: 关闭 Lightbox → 回到画廊
```

---

## P0 闭环步骤（缺一不可交付）

### S1: 空状态 → 添加资产目录 CTA

| # | 验证项 | 验证方法 | 负责文件/测试路径 | 状态 |
|---|--------|---------|------------------|:--:|
| S1.1 | 应用启动后，资产画廊为空时显示 `EmptyState` 组件（FolderOpen 图标 + "还没有资产" 文案） | 浏览器操作：启动应用 → 导航到资产页面 → 截图 | `src/components/assets/EmptyState.tsx` | [ ] |
| S1.2 | EmptyState 渲染 "添加资产目录" CTA 按钮，点击后打开 `MountDialog` | 浏览器操作：点击 CTA 按钮 → 验证 MountDialog 弹出 | `src/pages/AssetsPage.tsx:259` (`onAction` 回调) | [ ] |
| S1.3 | MountDialog 表单包含 name（必填）、base_path（必填）、mount_type（默认 local）三个字段 | 浏览器操作：打开 MountDialog → 检查表单字段 | `src/components/assets/MountDialog.tsx` | [ ] |
| S1.4 | **P0** | MountDialog 表单验证：name 为空时显示 "name 不能为空"；base_path 为空时显示 "base_path 不能为空" | 浏览器操作：留空提交 → 检查错误提示 | `validation.md` V-M1, V-M6 | [ ] |
| S1.5 | MountDialog 取消按钮关闭对话框，不产生任何请求 | 浏览器操作：点击取消 → 检查网络面板无 POST | `src/components/assets/MountDialog.tsx` | [ ] |

### S2: 填写挂载点 → 提交 → 列表展示

| # | 验证项 | 验证方法 | 负责文件/测试路径 | 状态 |
|---|--------|---------|------------------|:--:|
| S2.1 | **P0** | 填写有效 name + base_path → 提交 → `POST /api/v1/storage-mounts` 返回 201 → toast 提示成功 | 浏览器操作 + DevTools Network 面板 | `src/shared/hooks/useStorageMounts.ts` → `useCreateMount` | [ ] |
| S2.2 | **P0** | 创建成功后，挂载点列表自动刷新，新条目出现在列表中（显示名称、路径、类型 badge、资产数=0） | 浏览器操作：提交后观察列表变化 | `src/components/assets/MountList.tsx` | [ ] |
| S2.3 | 重复路径创建 → 后端 409 → toast 提示 "该路径已被挂载点 '{name}' 使用" | API 调用：`curl -X POST ... -d '{"name":"dup","base_path":"/same/path"}'` → 409 | `api/storage_mounts.rs` + `validation.md` V-M8 | [ ] |
| S2.4 | 非绝对路径创建 → 后端 422 → toast 提示 "base_path 必须是绝对路径" | API 调用：`curl -X POST ... -d '{"name":"test","base_path":"relative/path"}'` → 422 | `validation.md` V-M7 | [ ] |
| S2.5 | **P0** | `MountList` 四种状态全覆盖：加载态（Skeleton）、空态（引导文案）、错误态（重试按钮）、正常态（卡片列表） | 自动化测试：`src/components/assets/__tests__/MountList.test.tsx` | `MountList.test.tsx` | [ ] |
| S2.6 | 挂载点卡片显示"扫描"按钮、"验证"按钮、编辑按钮、删除按钮 | 浏览器操作：检查 MountCard 按钮组 | `src/components/assets/MountCard.tsx` | [ ] |
| S2.7 | `App.tsx` 包含 `/storage-mounts` 路由 → `MountList` 组件 | 代码审查：`grep "/storage-mounts" src/App.tsx` | `src/App.tsx:49` | [ ] |

### S3: 扫描 → SSE 进度 → 扫描完成

| # | 验证项 | 验证方法 | 负责文件/测试路径 | 状态 |
|---|--------|---------|------------------|:--:|
| S3.1 | **P0** | 点击 MountCard "扫描"按钮 → `POST /api/v1/storage-mounts/{id}/scan` 返回 202 `{ scan_id, message: "扫描已启动" }` | 浏览器操作 + DevTools Network | `src/shared/hooks/useStorageMounts.ts` → `useScanMount` | [ ] |
| S3.2 | **P0** | 扫描进行中，前端通过 `EventSource` 接收 SSE `scan:progress` 事件 → 进度条/进度文案更新 | 浏览器操作：触发扫描 → 观察进度指示器 | `src/shared/hooks/useScanProgress.ts` + `events.md` §3.2 | [ ] |
| S3.3 | **P0** | 扫描完成 → SSE `scan:completed` 事件 → 前端 dispatch `scan:completed` CustomEvent | 自动化测试：`useScanProgress` hook 单元测试 | `src/shared/events.ts` (SSE → CustomEvent 桥接) | [ ] |
| S3.4 | 同一挂载点并发扫描 → 后端 409 "该挂载点已有扫描任务进行中" | API 调用：连续两次 `POST /storage-mounts/{id}/scan` → 第二次 409 | `api/storage_mounts.rs` (scan 并发控制) + `validation.md` V-S3 | [ ] |
| S3.5 | 禁用挂载点触发扫描 → 后端 400 | API 调用：先 PATCH enabled=false → POST scan → 400 | `api/storage_mounts.rs` | [ ] |
| S3.6 | 扫描不存在的挂载点 → 后端 404 (101007) | API 调用：`POST /storage-mounts/nonexistent/scan` → 404 | `api/storage_mounts.rs` | [ ] |
| S3.7 | 扫描路径不可读 → 后端 502 (101006) | API 调用：创建挂载点到无权限路径 → POST scan → 502 | `api/storage_mounts.rs` | [ ] |
| S3.8 | 扫描 SSE 连接包含 30s heartbeat，防止代理超时断开 | 代码审查：检查 `GET /api/v1/assets/stream` handler 是否发送 heartbeat | `api/assets.rs` (SSE handler) + `events.md` | [ ] |

### S4: 画廊自动刷新 → 资产卡片展示

| # | 验证项 | 验证方法 | 负责文件/测试路径 | 状态 |
|---|--------|---------|------------------|:--:|
| S4.1 | **P0** | `scan:completed` 事件触发后，画廊自动调用 `queryClient.invalidateQueries(['assets'])` → 列表刷新 | 自动化测试：`useAssets` hook + `scan:completed` 事件模拟 | `src/shared/hooks/useAssets.ts` + `events.md` §3.3 | [ ] |
| S4.2 | **P0** | `AssetCard` 正确渲染：缩略图（`thumbnail_path` 或类型默认图标）+ 文件名 + 类型 badge（image/video/audio/3d_model/text）+ 收藏星标 | 浏览器操作：扫描完成后检查画廊卡片 | `src/components/assets/AssetCard.tsx` | [ ] |
| S4.3 | **P0** | `AssetGrid` 响应式网格布局（2-6 列，随视口变化），资产 >500 条时启用虚拟滚动（`@tanstack/react-virtual`） | 浏览器操作：缩放窗口 + 准备 500+ 资产测试数据 | `src/components/assets/AssetGrid.tsx` | [ ] |
| S4.4 | `AssetList` 表格列表视图：缩略图 + 文件名 + 类型 + 大小 + 修改日期 + 收藏 | 浏览器操作：切换到列表视图 | `src/components/assets/AssetList.tsx` | [ ] |
| S4.5 | `AssetToolbar` 视图切换按钮：网格/列表切换，当前视图高亮 | 浏览器操作：点击视图切换 → 检查 UI 变化 | `src/components/assets/AssetToolbar.tsx` | [ ] |
| S4.6 | **P0** | 画廊四状态全覆盖：默认（资产列表）、加载中（`LoadingSkeleton` 12 个 animate-pulse 骨架卡片）、空（`EmptyState`）、错误（`ErrorState` 错误图标 + "加载失败" + 重试按钮） | 自动化测试：`src/__tests__/Gallery.contract.test.tsx` | `Gallery.contract.test.tsx` | [ ] |
| S4.7 | 视图偏好持久化：切换视图 → 通过 `system_settings` API 写入 `ui.asset_view_mode` → 刷新页面后保持 | 浏览器操作：切换视图 → 刷新 → 检查视图 | `src/pages/AssetsPage.tsx` + C5 spec I3 | [ ] |

### S5: Lightbox 全屏预览 → 元数据侧边栏

| # | 验证项 | 验证方法 | 负责文件/测试路径 | 状态 |
|---|--------|---------|------------------|:--:|
| S5.1 | **P0** | 点击 `AssetCard` → `assetStore.openLightbox` → `AssetLightbox` 全屏遮罩（`bg-black/90`）打开，显示媒体内容 | 浏览器操作：点击资产卡片 | `src/components/assets/AssetLightbox.tsx` | [ ] |
| S5.2 | **P0** | `MediaRenderer` 五种媒体类型正确渲染：image（`<img>` object-contain）、video（`<video>` controls）、audio（`<audio>` controls）、text（`<pre>` 只读）、3d_model（图标 + "Phase 2 支持"） | 自动化测试：`src/__tests__/Lightbox.contract.test.tsx` | `src/components/assets/MediaRenderer.tsx` + C6 spec I3 | [ ] |
| S5.3 | **P0** | Lightbox 顶部工具栏：文件名 + 收藏按钮（F 键快捷切换）+ 关闭按钮 | 浏览器操作：打开 Lightbox → 检查工具栏 | `src/components/assets/AssetLightbox.tsx` | [ ] |
| S5.4 | **P0** | 键盘导航：← 上一个、→ 下一个、Esc 关闭、Space 暂停/播放（视频） | 浏览器操作：打开 Lightbox → 按各键验证 | `src/components/assets/AssetLightbox.tsx` + C6 spec I2 | [ ] |
| S5.5 | 第一个资产时 ← 箭头 disabled；最后一个资产时 → 箭头 disabled；仅 1 个资产时两箭头 disabled | 自动化测试：`Lightbox.contract.test.tsx` E2E-2 | `AssetLightbox.tsx` 边界逻辑 | [ ] |
| S5.6 | **P0** | `MetadataSidebar` 展示技术元数据分区：文件名、尺寸（宽×高）、时长（视频/音频）、编码、文件大小、SHA256（可点击复制） | 浏览器操作：打开 Lightbox → 检查右侧 MetadataSidebar | `src/components/assets/MetadataSidebar.tsx` + C6 spec S6 | [ ] |
| S5.7 | **P0** | `MetadataSidebar` AIGC 参数分区（条件渲染）：仅 AIGC 资产展示 source_tool、model、prompt、negative_prompt、steps、sampler、cfg_scale、seed（可复制）、workflow_json（可展开） | 浏览器操作：打开含 AIGC chunk 的 PNG 资产 → 检查 MetadataSidebar | `src/components/assets/MetadataSidebar.tsx` + C6 spec S7 | [ ] |
| S5.8 | 非 AIGC 资产（如普通 JPEG）不显示 AIGC 参数分区 | 自动化测试：`Lightbox.contract.test.tsx`（非 AIGC 资产用例） | `MetadataSidebar.tsx` 条件渲染逻辑 | [ ] |
| S5.9 | Lightbox 打开时 `useAssetDetail(id)` 通过 `GET /api/v1/assets/{id}` 获取含 `aigc_meta` 的完整详情 | 代码审查 + DevTools Network | `src/shared/hooks/useAssetDetail.ts` | [ ] |

### S6: 关闭 Lightbox → 回到画廊

| # | 验证项 | 验证方法 | 负责文件/测试路径 | 状态 |
|---|--------|---------|------------------|:--:|
| S6.1 | **P0** | Lightbox 关闭按钮点击 → `assetStore.closeLightbox()` → Lightbox 消失，回到画廊视图 | 浏览器操作：点击关闭按钮 | `src/components/assets/AssetLightbox.tsx` + `src/shared/stores/assetStore.ts` | [ ] |
| S6.2 | **P0** | Esc 键关闭 Lightbox，回到画廊 | 浏览器操作：按 Esc | `AssetLightbox.tsx` 键盘事件监听 | [ ] |
| S6.3 | 关闭后画廊保持原来的筛选/排序/滚动位置 | 浏览器操作：搜索 → 打开 Lightbox → 关闭 → 检查画廊状态 | `assetStore` 状态保持 + `useAssets` query 缓存 | [ ] |

---

## 契约达标验证（C1–C10 Capabilities）

### C1: Storage Mount Management

| # | 验证项 | 验证方法 | 契约引用 | 状态 |
|---|--------|---------|---------|:--:|
| C1.1 | `GET /api/v1/storage-mounts` 返回挂载点列表（含 asset_count） | `curl -s http://127.0.0.1:18080/api/v1/storage-mounts` → 200 + JSON 数组 | `api-contracts.md` §3.1 | [ ] |
| C1.2 | `POST /api/v1/storage-mounts` 创建挂载点 → 201 + 返回 `StorageMountDetail` | `curl -X POST ... -d '{...}'` → 201 | `api-contracts.md` §3.2 | [ ] |
| C1.3 | `GET /api/v1/storage-mounts/{id}` 返回单个挂载点详情 → 200 | `curl` → 200 | `api-contracts.md` §3.3 | [ ] |
| C1.4 | `PUT /api/v1/storage-mounts/{id}` 部分更新 → 200 | `curl -X PUT ... -d '{"name":"new"}'` → 200 | `api-contracts.md` §3.4 | [ ] |
| C1.5 | `DELETE /api/v1/storage-mounts/{id}` → 204，关联 assets.mount_id SET NULL | `curl -X DELETE` → 204 → 再 GET → 404 | `api-contracts.md` §3.5 | [ ] |
| C1.6 | `POST /api/v1/storage-mounts/{id}/verify` → 200 + `{ readable: true, file_count: N }` | `curl -X POST .../verify` → 200 | `api-contracts.md` §3.7 | [ ] |
| C1.7 | `Storage` trait 六方法（list/get/put/delete/exists/stat）contract test 通过 | `cargo test storage_contract_test` | `tasks.md` 1.2.3 | [ ] |
| C1.8 | `LocalStorage` 路径越界拒绝：`base_path=/home/user`，尝试访问 `/etc/passwd` → Err | `cargo test local_storage_boundary` | C1 spec E2E-3 | [ ] |

### C2: Directory Scanner

| # | 验证项 | 验证方法 | 契约引用 | 状态 |
|---|--------|---------|---------|:--:|
| C2.1 | 首次全量扫描：walkdir 递归遍历 → 过滤隐藏文件 + 系统文件 + 未知扩展名 → 入库 | 准备 100 文件测试目录 → POST scan → 检查 DB assets 表行数 = 100 | `tasks.md` 2.4.1 | [ ] |
| C2.2 | 三级跳过：新增 2 文件 → 再次扫描 → 仅处理 2 文件（mtime/size/hash 比对） | 对比两次扫描的 DB 变更数 | `tasks.md` 2.4.2 + C2 spec I1 | [ ] |
| C2.3 | 孤立记录清理：删除 2 文件 → 扫描 → DB 记录减少 2 | `tasks.md` 2.4.3 + C2 spec I3 | [ ] |
| C2.4 | 批量事务：每 100 文件一个事务，失败时回滚当前批次不影响已提交批次 | 代码审查：检查 ScannerService 事务边界 | C2 spec I2 | [ ] |
| C2.5 | SHA256 流式计算：大文件（>100MB）不 OOM | 准备 200MB 测试文件 → 扫描 → 检查内存峰值 | `domain-models.md` §10 | [ ] |
| C2.6 | `stop()` 取消扫描：当前批次提交后停止，不丢数据 | 触发扫描 → 立即调用 stop → 检查 DB 完整性 | C2 spec S4 | [ ] |

### C3: Metadata Extraction

| # | 验证项 | 验证方法 | 契约引用 | 状态 |
|---|--------|---------|---------|:--:|
| C3.1 | PNG AIGC chunk 提取：ComfyUI PNG → prompt/seed/steps/sampler/cfg_scale/model 非空 | `cargo test metadata_extractor_contract_test` | `tasks.md` 3.1.2 | [ ] |
| C3.2 | ffprobe 视频元数据：duration/codec/fps/resolution 正确 | 准备已知视频文件 → 扫描 → 检查 `technical_meta` JSON | `tasks.md` 3.2.2 | [ ] |
| C3.3 | ffprobe 音频元数据：duration/codec/sample_rate/bitrate 正确 | 准备已知音频文件 → 扫描 → 检查 `technical_meta` | `tasks.md` 3.2.3 | [ ] |
| C3.4 | 文本元数据：encoding 检测 + line_count 正确 | `tasks.md` 3.2.4 | [ ] |
| C3.5 | 3D 格式检测：文件头魔数识别（Phase 1 基础） | `tasks.md` 3.2.5 | [ ] |
| C3.6 | 优雅降级：ffprobe 不可用时 → warning 日志，跳过视频/音频元数据，资产仍入库 | 在无 ffprobe 环境运行扫描 | `proposal.md` §5 | [ ] |
| C3.7 | PNG chunk 解析失败 → warning 日志，资产作为普通图片入库 | 准备非标准 PNG → 扫描 | `proposal.md` §5 | [ ] |

### C4: Thumbnail Generation

| # | 验证项 | 验证方法 | 契约引用 | 状态 |
|---|--------|---------|---------|:--:|
| C4.1 | 图片缩略图：PNG/JPEG → WebP 400px（最大边）+ q=80 | `cargo test thumbnail_contract_test` → 检查输出 .webp 尺寸 | `tasks.md` 4.1.6 | [ ] |
| C4.2 | 视频缩略图：ffmpeg 取 00:00:01 帧 → pipe → image-rs → WebP 400px | 准备测试视频 → 扫描 → 检查 thumbnail_path 非空 + 文件存在 | `tasks.md` 4.1.3 | [ ] |
| C4.3 | 缓存路径策略：`{data_dir}/thumbnails/{hash[..2]}/{hash}.webp`，写入前检查已存在则跳过 | 代码审查：检查 ThumbnailGenerator 路径生成逻辑 | `design.md` §4.2 | [ ] |
| C4.4 | 资产删除时同步删除缩略图（`std::fs::remove_file`，失败不阻塞删除） | `DELETE /assets/{id}` → 检查 thumbnail 文件已删除 | `tasks.md` 4.2.2 | [ ] |
| C4.5 | ffmpeg 不可用时：视频 thumbnail_path = NULL，warning 日志 | 无 ffmpeg 环境测试 | `tasks.md` 4.1.5 | [ ] |

### C5: Gallery + Browse

| # | 验证项 | 验证方法 | 契约引用 | 状态 |
|---|--------|---------|---------|:--:|
| C5.1 | `GET /api/v1/assets?page=1&page_size=50` 返回分页结果 | `curl` → 200 + `{ data: [...], pagination: { page, page_size, total, total_pages } }` | `api-contracts.md` §2.1 | [ ] |
| C5.2 | `useAssets` hook 基于 `@tanstack/react-query`，queryKey 含 filters + page，30s staleTime | 代码审查：`src/shared/hooks/useAssets.ts` | `tasks.md` 6.1.2 | [ ] |
| C5.3 | 前端类型 `AssetSummary`/`AssetDetail`/`AigcMetaSummary`/`AssetFileType` 与 `domain-models.md` §2.4/§3.3/§8.2 对齐 | 代码审查：`src/shared/types/asset.ts` vs contracts | `tasks.md` 6.1.1 | [ ] |
| C5.4 | `assetStore` (Zustand) 状态：filters / viewMode / selectionMode / selectedIds / lightbox 字段完整 | 代码审查：`src/shared/stores/assetStore.ts` | `design.md` §4.3 | [ ] |
| C5.5 | Gallery contract test 通过：渲染空状态 / 渲染资产卡片 / 视图切换 / 加载状态 | `npx vitest run src/__tests__/Gallery.contract.test.tsx` | `tasks.md` 6.3.4 | [ ] |

### C6: Lightbox + Detail

| # | 验证项 | 验证方法 | 契约引用 | 状态 |
|---|--------|---------|---------|:--:|
| C6.1 | `GET /api/v1/assets/{id}` 返回 `AssetDetail`（含 `aigc_meta`） | `curl` → 200 + 完整 JSON | `api-contracts.md` §2.2 | [ ] |
| C6.2 | Lightbox contract test 通过：渲染图片 Lightbox / 键盘导航 / MetadataSidebar AIGC 展示 / 非 AIGC 资产 | `npx vitest run src/__tests__/Lightbox.contract.test.tsx` | `tasks.md` 7.2.4 | [ ] |
| C6.3 | 左/右鼠标点击导航按钮切换资产 | 自动化测试：`Lightbox.contract.test.tsx` | C6 spec S2-S3 | [ ] |

### C7: AIGC Auto-Registration

| # | 验证项 | 验证方法 | 契约引用 | 状态 |
|---|--------|---------|---------|:--:|
| C7.1 | `src/shared/events.ts` 包含 `GET /api/v1/assets/stream` SSE 连接 + `scan:progress`/`scan:completed`/`scan:error` → CustomEvent 桥接 | 代码审查：`events.ts` SSE 订阅逻辑 | `events.md` §5.1 | [ ] |
| C7.2 | `useScanProgress` hook 监听 `scan:progress` CustomEvent，返回 `{ currentFile, scanned, total, phase }` | 自动化测试：hook 单元测试 | `events.md` §5.3 | [ ] |
| C7.3 | Gallery 在 `scan:completed` 事件后自动刷新（`queryClient.invalidateQueries(['assets'])`） | 自动化测试：模拟 `scan:completed` → 检查 `invalidateQueries` 调用 | `events.md` §3.3 | [ ] |

### C8: Search & Filter

| # | 验证项 | 验证方法 | 契约引用 | 状态 |
|---|--------|---------|---------|:--:|
| C8.1 | `SearchBar` 防抖 300ms → 更新 `assetStore.filters.search` → `useAssets` 自动重新查询 | 浏览器操作：输入关键词 → 检查 Network 请求参数 | `tasks.md` 9.1.1 + C8 spec S1 | [ ] |
| C8.2 | `FilterBar` 类型 Checkbox（image/video/audio/3d_model/text）+ 收藏开关 | 浏览器操作：勾选/取消类型 → 检查列表过滤 | `tasks.md` 9.1.2 + C8 spec S2 | [ ] |
| C8.3 | `SortSelector` 下拉：名称 A-Z / Z-A / 日期最新/最旧 / 大小最大/最小 / 类型 | 浏览器操作：切换排序 → 检查列表顺序 | `tasks.md` 9.1.3 + C8 spec S3 | [ ] |
| C8.4 | URL 同步：筛选条件 ↔ URL query params（`useSearchParams`），支持浏览器前进/后退 + 书签 | 浏览器操作：筛选 → 检查 URL → 刷新 → 筛选保持 | `tasks.md` 9.1.4 + C8 spec I3 | [ ] |
| C8.5 | Search/Filter contract test 通过：关键词搜索 / 类型筛选 / 排序切换 / 组合筛选 / URL 持久化 | `npx vitest run src/__tests__/SearchFilter.contract.test.tsx` | `tasks.md` 9.1.7 | [ ] |
| C8.6 | 后端搜索使用参数化 SQL LIKE（`WHERE file_name LIKE ? OR prompt LIKE ?`），防 SQL 注入 | 代码审查：`api/assets.rs` list_assets handler | `design.md` §3.4 | [ ] |

### C9: Favorites

| # | 验证项 | 验证方法 | 契约引用 | 状态 |
|---|--------|---------|---------|:--:|
| C9.1 | `PATCH /api/v1/assets/{id}/favorite` → `{ is_favorite: true/false }` → 返回更新后的 `AssetSummary` | `curl -X PATCH ... -d '{"is_favorite":true}'` → 200 | `api-contracts.md` §2.4 | [ ] |
| C9.2 | `FavoriteButton` 星标按钮：空心 ☆ ↔ 实心 ★，点击 → `apiClient.patch(...)` → 乐观更新 | 浏览器操作：点击星标 → 检查 UI 立即变化 + Network 请求 | `tasks.md` 10.1.1 | [ ] |
| C9.3 | AssetCard 网格视图右下角 + 列表视图最右列 集成 FavoriteButton | 浏览器操作：检查两种视图下的星标位置 | `tasks.md` 10.1.2 | [ ] |
| C9.4 | Lightbox 工具栏集成 FavoriteButton + F 键快捷键 | 浏览器操作：打开 Lightbox → 按 F → 检查星标状态 | `tasks.md` 10.1.3 | [ ] |
| C9.5 | Favorites contract test 通过：切换收藏 / 乐观更新 / 收藏筛选 | `npx vitest run src/__tests__/Favorites.contract.test.tsx` | `tasks.md` 10.1.5 | [ ] |

### C10: Batch Operations

| # | 验证项 | 验证方法 | 契约引用 | 状态 |
|---|--------|---------|---------|:--:|
| C10.1 | 多选模式：AssetCard 长按/右键 → `enterSelectionMode` → 复选框显示 | 浏览器操作：进入多选模式 | `tasks.md` 11.1.1 + C10 spec I1/S1-S2 | [ ] |
| C10.2 | Shift 范围选择：点击第一个 → Shift+点击最后一个 → 中间全部选中 | 浏览器操作：Shift 范围选择 | `tasks.md` 11.1.1 + C10 spec S2 | [ ] |
| C10.3 | `BatchToolbar`："已选 N 项" + 全选/取消全选 + 批量删除按钮（红色，未选 disabled）+ 取消 | 浏览器操作：选中多个 → 检查 BatchToolbar | `tasks.md` 11.1.3 | [ ] |
| C10.4 | `BatchDeleteDialog`："确定删除选中的 N 个资产吗？此操作不会删除源文件。" + 取消/确认删除 | 浏览器操作：点击批量删除 → 检查对话框 | `tasks.md` 11.1.4 + C10 spec S3 | [ ] |
| C10.5 | `POST /api/v1/assets/batch` → `{ deleted: [...], failed: [...] }`（尽力而为） | `curl -X POST ... -d '{"ids":[1,2,999]}'` → 200 + 部分成功 | `api-contracts.md` §2.6 | [ ] |
| C10.6 | 批量删除完成后：toast 通知 + 退出多选模式 + 刷新列表 | 浏览器操作：确认删除 → 检查结果 | `tasks.md` 11.2.1 + C10 spec S5 | [ ] |
| C10.7 | Esc 键退出多选模式 | 浏览器操作：多选模式 → 按 Esc | `tasks.md` 11.2.2 + C10 spec S4 | [ ] |
| C10.8 | Batch contract test 通过：进入多选 / Shift 范围选择 / 批量删除 / 部分失败 / 空选择保护 | `npx vitest run src/__tests__/BatchOperations.contract.test.tsx` | `tasks.md` 11.2.4 | [ ] |

---

## 诊断覆盖验证

> **V7 约束**: 每个页面路由必须被 ErrorBoundary 包裹，所有 API 调用必须使用统一 ApiClient（非裸 fetch）。

| # | 验证项 | 验证方法 | 阈值 | 状态 |
|---|--------|---------|------|:--:|
| D1 | **P0** | `AssetsPage` 路由被 `ErrorBoundary` 包裹（路由级隔离） | 代码审查：`grep -n "ErrorBoundary" src/App.tsx` 或路由配置中确认 | 命中 ≥ 1 | [ ] |
| D2 | **P0** | `MountList` 路由（`/storage-mounts`）被 `ErrorBoundary` 包裹 | 代码审查：同 D1 | 命中 ≥ 1 | [ ] |
| D3 | **P0** | 全局兜底 `ErrorBoundary` 包裹 `<App />`（捕获 Layout 层级错误） | 代码审查：`grep -n "ErrorBoundary" src/main.tsx` | 命中 ≥ 1 | [ ] |
| D4 | **P0** | 所有资产相关 API 调用（`useAssets`/`useAssetDetail`/`useStorageMounts`/`useScanProgress`）使用 `apiClient`（`src/shared/api-client.ts`），非裸 `fetch()` | 代码审查：`grep -rn "fetch(" src/shared/hooks/use*Assets*.ts src/shared/hooks/useStorageMounts.ts src/shared/hooks/useScanProgress.ts src/shared/hooks/useAssetDetail.ts` | 0 命中裸 fetch | [ ] |
| D5 | `apiClient` 配置了 `onApiError` 回调 → `reportApiError` → 诊断通知 | 代码审查：检查 `apiClient.config.onApiError` 是否在 App 初始化时注入 | 已注入 | [ ] |
| D6 | 前端组件错误不导致白屏：`ErrorBoundary` fallback 渲染 `ErrorState`（图标 + 错误详情可展开 + 重试按钮） | 浏览器操作：模拟组件 throw → 检查 fallback UI | 非白屏 | [ ] |
| D7 | `ErrorState` 组件包含"复制诊断"按钮 → 调用 `feedbackNotifier.copyDiagnostics()` | 浏览器操作：错误态 → 点击"复制诊断" → 检查剪贴板 | 含诊断信息 | [ ] |

---

## 收尾验证

| # | 验证项 | 验证方法 | 阈值 | 状态 |
|---|--------|---------|------|:--:|
| R1 | `cargo test` 全部 Rust 测试通过（含 contract tests） | `cargo test` | 0 fail | [ ] |
| R2 | `npx vitest run` 全部前端测试通过 | `npx vitest run` | 0 fail | [ ] |
| R3 | `npm run tsc` TypeScript strict 模式 0 errors | `npx tsc --noEmit` | 0 errors | [ ] |
| R4 | 全链路 E2E 手动验证：S1→S6 完整走通 | 浏览器操作：从空状态到 Lightbox 关闭全流程 | 全部可达 | [ ] |
| R5 | 性能烟雾测试：100 文件扫描 < 2s + 画廊加载 < 1s | 手动计时 | 满足 | [ ] |
| R6 | ADR-008 文件行数检查：所有新文件 ≤ 400 行 | `find src -name "*.ts" -o -name "*.tsx" | xargs wc -l` | 0 违规 | [ ] |
| R7 | DOC SYNC #2：更新 `01-asset-management.md` / `ARCHITECTURE.md` / `scaffold-roadmap.md` / `README.md` | 按 `design.md` §5 文档影响清单逐项检查 | 5 文档已同步 | [ ] |

---

## 验证方式汇总

| 方式 | 覆盖项 | 工具 |
|------|--------|------|
| **自动化测试** | S4.6, S5.2, S5.5, S5.8, C1.7, C2.5, C3.1, C4.1, C5.5, C6.2, C8.5, C9.5, C10.8, R1, R2, R3 | `cargo test` / `npx vitest` / `npx tsc` |
| **浏览器操作** | S1.1–S1.5, S2.1–S2.7, S3.1–S3.3, S4.1–S4.5, S4.7, S5.1, S5.3–S5.4, S5.6–S5.7, S6.1–S6.3, C8.1–C8.4, C9.2–C9.4, C10.1–C10.4, C10.6–C10.7, D6–D7, R4 | DevTools + 手动操作 |
| **API 调用 (curl)** | S2.3–S2.4, S3.4–S3.7, C1.1–C1.6, C5.1, C6.1, C9.1, C10.5 | `curl` |
| **代码审查** | S2.7, S3.8, S5.9, C2.4, C4.3, C5.2–C5.4, C7.1, C8.6, D1–D5, R6, R7 | `grep` / 文件阅读 |

---

## 完成标准

全部 P0 项 ✅ + 全部契约达标验证 ✅ + 诊断覆盖验证 ✅ + 收尾验证 ✅ → 闭环完整 → 可交付

**当前状态**: [ ] 待验证（Checklist 已定义，等待 implementer 逐项验证）
