---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
---

# 01-03-asset-management — 资产管理

> 合并模块：02-asset-management（资产管理核心）、03-default-asset-mount（默认挂载点）、25-asset-deduplication（资产去重）
>
> 纯产品规格，不涉及技术实现细节。

---

## C1 — 存储挂载

### 1.1 挂载点管理

- 用户可添加/编辑/删除本地存储目录（Phase 1 仅 `local` 类型）
- Storage trait 六方法契约：`list` / `get` / `put` / `delete` / `exists` / `stat`
- 添加时验证连接可达性，禁止重复 `base_path`
- 删除挂载点时，关联资产记录的 `mount_id` SET NULL，**不删除资产文件**

### 1.2 默认挂载点

- 启动时读取环境变量 `DEFAULT_ASSETS_DIR`
  - 路径存在 → 幂等创建挂载点，属性：`name="默认资产目录"`, `mount_type="local"`, `enabled=1`, `is_default=1`
  - 路径不存在 → `warn` 日志跳过
  - 配置为空 → 不创建
- `INSERT OR IGNORE` + `base_path` 唯一索引保证幂等
- **默认挂载点不可通过 API 删除**：后端 `DELETE` 返回 `403 Forbidden`
- UI 显式表达：
  - 默认挂载点显示"默认"badge（蓝色 pill）
  - 列表按 `is_default DESC` 排序，默认挂载点置顶
- `is_default` 不可通过 API 修改：`POST` 强制为 `0`，`PUT` 不接受该字段

---

## C2 — 目录扫描

- **全量扫描**：递归入库所有文件
- **增量扫描**：三级跳过策略
  1. `mtime` 未变 → 跳过
  2. `size` 未变 → 跳过
  3. `SHA256` 未变 → 跳过
- 每 100 文件一批事务提交
- SSE 实时推送进度事件：`progress` / `complete` / `stopped` / `error`
- 支持手动停止扫描
- 扫描完成后清理孤立记录（数据库中已记录但文件系统中已不存在的资产）

---

## C3 — 元数据提取

- **MetadataExtractor 注册表模式**，5 种提取器：
  - `PNG` — ComfyUI workflow chunk / SD WebUI parameters chunk
  - `Video` — ffprobe 技术元数据
  - `Audio` — ffprobe 技术元数据
  - `Text` — 文本属性
  - `Model3D` — 3D 模型属性
- AIGC 参数提取：`prompt` / `seed` / `model` / `steps` / `sampler` / `CFG`
- **提取失败不阻塞入库**：文件仍作为普通资产入库，仅无 AIGC 元数据

---

## C4 — 缩略图生成

- **图片**：`image-rs` → WebP 400px，质量 80%
- **视频**：ffmpeg 首帧截图 → WebP
- 基于文件 `SHA256` 命名，相同文件共享缩略图
- 资产删除时 `CASCADE` 清理缩略图
- 每周定时清理孤儿缩略图（无关联资产的缩略图文件）
- ffmpeg 不可用时**优雅降级**（占位缩略图）

---

## C5 — 画廊浏览

### 5.1 视图与布局

- 网格/列表双视图切换（偏好持久化到 `system_settings`）
- 响应式断点：`grid-cols-2 sm:3 md:4 lg:5 xl:5`
- `AssetCard` 规格：
  - `aspect-square` 1:1 缩略图
  - hover overlay：4 操作按钮（收藏/详情/删除/复制路径）
  - 右上 AIGC 徽标（仅当存在 `technical_meta`）
  - 文件类型 badge
  - 收藏星标
- 工具栏行高 ≤ 40px
- **9 种空状态全覆盖**：无资产/无搜索结果/筛选无结果/扫描中/扫描完成零资产/错误/加载中/挂载点为空/网络断开

### 5.2 URL 同步

- 8 参数双向同步：`?search=&file_type=&favorite_only=&sort_by=&sort_order=&mount_id=&view=&select=`
- 自定义 `useUrlSearchParams` hook：`pushState` + `popstate` + 300ms debounce

---

## C6 — Lightbox 详情

- 全屏遮罩预览：
  - **图片**：缩放/拖拽
  - **视频**：播放控件
  - **音频**：播放条
  - **文本**：只读 monospace 展示
- 右侧 `MetadataSidebar` 320px，分两区：
  - 技术元数据（分辨率/编码/时长/大小等）
  - AIGC 参数（prompt/seed/model/steps/sampler/CFG）
- 键盘导航：`←` `→` 切换 / `Esc` 关闭 / `Space` 播放暂停 / `F` 收藏
- 四状态全覆盖：默认 / 加载中 / 空内容 / 错误

---

## C7 — AIGC 自动入库

- 事件驱动：TaskQueue 完成 → 广播 `AssetCreatedEvent` → `ScannerService.scan_single`
- 异步非阻塞，幂等入库
- 任务参数直接写入 `aigc_meta`，避免从 PNG chunk 重复解析

---

## C8 — 搜索筛选

- 关键词 `LIKE` 匹配：`file_name` + `prompt` + `file_path`
- 类型多选筛选（逗号分隔值）
- 四种排序：`name` / `date` / `size` / `type`
- 分页支持
- URL query params 同步
- 搜索框位于 TopBar 全局，300ms 防抖

---

## C9 — 收藏

- **乐观更新**：前端立即切换星标状态，后台 `PATCH` 异步同步，失败回滚 + toast 提示
- Zustand `assetCache` 统一管理跨视图同步
- 快捷键 `F` 支持 Lightbox 内切换

---

## C10 — 批量操作

- 长按或工具栏按钮进入多选模式
- `Shift` 范围选择，复选框位于卡片左上角
- `BatchToolbar` 固定底部：已选计数 + 全选 + 删除 + 取消
- 批量删除确认对话框 + 结果 toast 反馈（含部分失败详情）
- 批量删除采用**尽力而为**策略：逐个收集失败项，不采用单事务全局回滚

---

## C11 — 资产去重（25-asset-deduplication 合并）

### 11.1 重复检测

- `GET /api/v1/assets/duplicates?file_type=image,video`
  - 按 `file_hash` GROUP BY HAVING COUNT(*) > 1 分组返回
  - 每组含 `items` 列表（缩略图/文件大小/路径/修改时间/tag数/mount_id）
  - 按 `modified_time ASC` 排序
  - 唯一 hash 不出现在结果中

### 11.2 列表过滤

- `list_assets` 新增 `duplicates_only` 参数（缺省 `false`，向后兼容）
- Sidebar 新增"显示重复(N)"复选框，N 为分组数
- URL 双向同步 `?duplicates=1`

### 11.3 三种去重策略

| 策略 | 行为 |
|------|------|
| `keep_newest` | 保留 `modified_time` 最新的 |
| `keep_oldest` | 保留 `modified_time` 最早的 |
| `keep_all` | 无操作（no-op） |

### 11.4 Preview 预览

- 策略 radio 选择，实时展示各组保留明细
- 显示预计删除条数 + 释放空间
- **跨盘重复**：红色 badge 标记 → 永不进入 `deleted_ids`，仅出现在 `skipped[]` 中（`reason="cross_mount_duplicates"`）
- 删除数为 0 时"下一步"按钮 disabled

### 11.5 Confirm 确认

- 显示待删除资产列表：缩略图 + 文件名 + 路径
- "确认执行"按钮

### 11.6 Result 结果

- 显示执行结果：成功数 / 失败数 / 跳过数 / 释放字节 / 缩略图清理警告数
- 失败时显示错误详情和 `rollback_reason`

### 11.7 并发安全

- 去重操作与扫描任务通过 `tokio::sync::Mutex<()>` 互斥
- 扫描进行中去重返回 `409 Conflict`
- 单事务全部回滚（文件占用/DB 错误等情况）
- 跨挂载点永不删除
- 缩略图 best-effort 清理 + 幂等（`NotFound` 不报错）
