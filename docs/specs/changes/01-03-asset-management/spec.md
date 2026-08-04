---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
layer: fact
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

---

## 4. ADDED Requirements（基于 prototype 反推补全）

> **变更范围**: 状态机转换条件、错误边界、持久化语义、并发约束、API 行为、持久化 key + 配置默认值
> **权威原型**: `prototypes/design-prompt.md`（组件清单 + 设计体系）+ `prototypes/ui-ux-logic.md`（交互流 + 状态管理 + 数据流 + 错误处理）
> **视觉源**: `aigc-desktop-ui.design/pages/{assets,lightbox,mount-dialog}.html`

### Requirement: REQ-ASSETS-STATE-01 — Gallery/Scanner/Lightbox 状态机转换条件

Gallery、Scanner、Lightbox、Bulk 四个核心子系统须按确定性状态机推进，每个状态转换必须显式触发条件。

#### Scenario: Gallery 加载三态推进

- **GIVEN** 画廊组件挂载，URL `?view=grid` 已解析
- **WHEN** 调用 `GET /api/v1/assets?page=1&page_size=100` 发起的瞬间
- **THEN** `gallery.loadState` 由 `idle` → `loading`，渲染 12 个 `aspect-square animate-pulse` 骨架卡片
- **AND** 请求在 10s 内成功 → 状态转 `loaded`，渲染 `AssetCardGrid`
- **AND** 请求超过 10s 未返回 → 状态转 `timeout`，渲染 `AlertTriangle` 64px + "加载超时，请检查网络连接" + "重试" 按钮
- **AND** 请求返回 5xx → 状态转 `error`，渲染错误信息 + "重试" 按钮

#### Scenario: Scanner 任务推进与停止

- **GIVEN** `scanner.taskId === null` 且 `enabled_mounts.length >= 1`
- **WHEN** 用户点击 Toolbar "扫描"按钮（`ScanSearch` 图标）
- **THEN** 调用 `POST /api/v1/scanner/scan` 返回 `200 + {task_id}`，`scanner.taskId = taskId`，`scanner.loadState = scanning`
- **AND** 打开 `ScanProgressDialog`，建立 `EventSource /api/v1/scanner/progress?task_id=...`
- **WHEN** SSE `progress` 事件到达，`current` 增加，`scanner.progress = {current, total, skipped, errors}` 更新进度条
- **WHEN** SSE `complete` 事件到达 → 关闭对话框，`scanner.taskId = null`，`loadState = idle`，刷新画廊 `GET /api/v1/assets?sort_by=date&sort_order=desc`
- **WHEN** 用户点击"停止" → `POST /api/v1/scanner/stop` → SSE `stopped` 事件 → 关闭对话框，`taskId = null`，`loadState = idle`

#### Scenario: Lightbox 开关与导航循环

- **GIVEN** 画廊已加载至少 1 张资产
- **WHEN** 用户双击 `AssetCard` 或点击 hover overlay Eye 按钮
- **THEN** `lightbox.currentId = assetId`，渲染 `fixed inset-0 z-100 bg-background/95 backdrop-blur-sm` 全屏遮罩，进入动画 `animate-in fade-in zoom-in-95 duration-200`
- **WHEN** 按 `Esc` 或点击 X 按钮或点击遮罩外
- **THEN** `lightbox.currentId = null`，退出动画 `animate-out fade-out zoom-out-95 duration-150`，移除遮罩
- **WHEN** 按 `→` 在最后一张时 → 循环至第一张（`currentIndex = (currentIndex + 1) % assets.length`）
- **WHEN** 按 `←` 在第一张时 → 循环至最后一张（`currentIndex = (currentIndex - 1 + assets.length) % assets.length`）

#### Scenario: Bulk 模式进入与退出

- **GIVEN** 画廊普通模式 `batchMode = false`
- **WHEN** 用户长按 `AssetCard` 达到 800ms 或点击 Toolbar "多选"按钮
- **THEN** `batchMode = true`，每张卡片左上角显示 `w-5 h-5 rounded border-2` 复选框，底部出现 `BatchToolbar`（`sticky bottom-0 z-50`，slide-in-from-bottom 200ms）
- **WHEN** `gallery.selectedIds.size === 0` 时 BatchToolbar 删除按钮 `disabled`
- **WHEN** `selectedIds.size > 0` 时删除按钮 `enabled`，显示 "已选 N 个资产"
- **WHEN** 用户点击 BatchToolbar "取消"或按 `Escape` → `batchMode = false`，`selectedIds = new Set()`

### Requirement: REQ-ASSETS-ERR-01 — 错误边界与降级路径

9 类错误场景须有确定性表现，确保用户始终获得可操作反馈而非白屏。

#### Scenario: 挂载点路径失效

- **GIVEN** `mounts` 列表中 `mount_id=5` 的 `base_path` 在磁盘上已不可访问
- **WHEN** 后端 `GET /api/v1/mounts` 返回 `enabled=false` 标记
- **THEN** StatusBar 连接灯由绿（`#22C55E`）变红（`#EF4444`），附加 toast "挂载点'{name}'不可访问"
- **AND** 该挂载点下所有 `AssetCard` 渲染为灰色 + `AlertTriangle` Warning 图标叠加层
- **AND** 该挂载点列表节点在 Sidebar 标记为失效态（`text-muted-foreground` 灰色 + warning icon）

#### Scenario: 网络断开降级

- **GIVEN** `ApiClient` 检测到后端 5s 内无响应或 `navigator.onLine === false`
- **WHEN** 网络状态从"已连接"切换至"断开"
- **THEN** StatusBar 连接灯由绿变灰（`#7C8495`），所有写操作按钮（扫描/收藏/批量删除/添加挂载点）`disabled`
- **AND** toast "网络连接已断开，仅可浏览已加载资产"
- **AND** 已加载资产列表保持可读，仅写操作被拦截

#### Scenario: 缩略图加载失败降级

- **GIVEN** `AssetCard` 已挂载，`src` 指向 `/api/v1/assets/{id}/thumbnail`
- **WHEN** `onerror` 事件触发
- **THEN** 渲染按文件类型区分的占位图标：image → `Image`、video → `Video`、audio → `Music`、3D → `Box`、other → `FileImage`（`w-8 h-8 text-muted-foreground`）
- **AND** RightPanel 预览区同步显示相同占位图标
- **AND** 不发起第二次请求（避免雪崩）

#### Scenario: SSE 断连重试

- **GIVEN** 扫描任务进行中，`EventSource` 连接已建立
- **WHEN** 网络抖动导致 `EventSource.onerror` 触发
- **THEN** 按 1s/2s/4s 指数退避重连 EventSource，最多 3 次
- **AND** 3 次均失败 → toast "扫描进度连接丢失"，保留对话框显示最后已知进度
- **AND** 用户可手动点击"停止"按钮结束任务

#### Scenario: 浏览器不支持 SSE 降级

- **GIVEN** `typeof EventSource === 'undefined'`
- **WHEN** 扫描任务发起
- **THEN** 自动降级为 HTTP 轮询：`setInterval(() => fetch('/api/v1/scanner/progress?task_id=...'), 2000)`，每 2s 拉取一次
- **AND** 在 BottomPanel 日志追加 `[WARN] 浏览器不支持 SSE，已降级为 HTTP 轮询（2s/次）`

### Requirement: REQ-ASSETS-PERSIST-01 — 持久化语义与配置默认值

视图偏好、筛选状态、Lightbox 历史须持久化，确保用户会话间体验连续。

#### Scenario: 视图偏好持久化

- **GIVEN** 系统设置表 `system_settings` 中 `key=assets.view` 当前值为 `grid`
- **WHEN** 用户点击 ViewToggle 切换至 `list`
- **THEN** `PATCH /api/v1/system-settings {key: "assets.view", value: "list"}` 同步到后端
- **AND** URL `?view=list` 立即更新（`pushState`）
- **WHEN** 用户下次打开资产管理页面
- **THEN** Store 初始化从 `system_settings` 读取 `view=list`，渲染 `AssetListRow`（行高 40px，缩略图 40×40）

#### Scenario: URL 搜索参数驱动 Store

- **GIVEN** 当前 URL `?search=夕阳&file_type=image,video&sort_by=date&sort_order=desc&favorite_only=1`
- **WHEN** 页面加载或 `popstate` 事件触发
- **THEN** `search.query = "夕阳"`，`search.fileType = ["image", "video"]`，`search.sortBy = "date"`，`search.sortOrder = "desc"`，`search.favoriteOnly = true`
- **AND** `useUrlSearchParams` hook 通过 300ms debounce 同步 `pushState`
- **WHEN** 用户在搜索框输入"夜景"
- **THEN** 300ms 内不发起请求，300ms 后 `pushState({search: "夜景", file_type: "image,video", ...})`，触发 API 重查

#### Scenario: localStorage 配置默认值

- **GIVEN** 用户首次访问资产管理页面
- **WHEN** `localStorage.getItem("assets.batchToolbarHint")` 返回 `null`
- **THEN** 写入默认值 `"shown"`，并显示 BatchToolbar 引导提示一次
- **WHEN** 用户点击提示"知道了"或拖动 Toolbar 后
- **THEN** 写入 `"dismissed"`，下次不再显示
- **AND** 默认持久化键集合：`assets.batchToolbarHint`、`assets.columnCount`（默认 5，受断点约束）、`assets.lightboxZoom`（默认 1.0）、`assets.scanSortOrder`

#### Scenario: Lightbox 缩放状态保留

- **GIVEN** Lightbox 打开，缩放级别 `100%`
- **WHEN** 用户滚轮放大至 `250%` 后关闭 Lightbox
- **THEN** `localStorage.assets.lightboxZoom = "2.5"`
- **WHEN** 用户下次打开 Lightbox 同一资产或其他资产
- **THEN** 默认缩放级别从 `lightboxZoom` 读取，若超过 3.0 强制重置为 `1.0`

### Requirement: REQ-ASSETS-CONCUR-01 — 并发约束与互斥保护

扫描、去重、批量操作三大写入路径须有显式并发约束，防止数据竞态。

#### Scenario: 扫描任务互斥（同一时刻仅 1 个）

- **GIVEN** 已有扫描任务 `task_id=abc123` 在执行
- **WHEN** 用户再次点击 Toolbar "扫描"按钮
- **THEN** 前端检查 `scanner.taskId !== null`，直接 toast "扫描进行中" 不发起请求
- **WHEN** 后端单独收到并发扫描请求（绕过前端）
- **THEN** 返回 `409 Conflict` + 消息 `"已有扫描任务进行中，请稍后重试"`

#### Scenario: 扫描与去重互斥

- **GIVEN** 扫描任务正在进行
- **WHEN** 用户发起去重操作 `POST /api/v1/dedup/execute`
- **THEN** 后端 `tokio::sync::Mutex<()>` 锁定互斥，返回 `409 Conflict` + `"扫描进行中，请稍后重试"`
- **AND** 前端 toast 同步展示该消息，dedup wizard 保留 Step 1 状态
- **WHEN** 扫描完成（`complete` 事件到达）→ 释放 Mutex，去重操作可重新发起

#### Scenario: 收藏乐观更新失败回滚

- **GIVEN** 用户点击卡片 hover overlay ★ 图标，`assetCache[id].favorite` 由 `false` → `true`
- **WHEN** `PATCH /api/v1/assets/{id}/favorite {favorite: true}` 返回 4xx/5xx
- **THEN** 立即回滚 `assetCache[id].favorite = false`，UI 星标同步恢复空心
- **AND** toast "收藏操作失败，请重试"
- **WHEN** 连续 3 次失败
- **THEN** toast "收藏服务暂时不可用"，不阻塞浏览

#### Scenario: SSE 暂停避免扫描期间数据漂移

- **GIVEN** 扫描任务进行中，SSE 正在推送 `progress` 事件
- **WHEN** 去重互斥锁请求到达后端
- **THEN** 后端先暂停 SSE 推送（`scanner.notify_pause()`），完成去重预检后恢复
- **AND** 期间所有 `AssetCreatedEvent` 暂存于内存队列，扫描结束后批量写入

### Requirement: REQ-ASSETS-BATCH-01 — 批量操作 API 行为

批量删除、批量收藏须有尽力而为语义，确保部分失败时 UI 反馈准确。

#### Scenario: 批量删除尽力而为策略

- **GIVEN** 用户选中 `ids=[1, 2, 3, 4, 5]` 并确认删除
- **WHEN** `POST /api/v1/assets/batch-delete {ids: [1,2,3,4,5]}` 执行
- **THEN** 后端逐个删除，不采用单事务全局回滚
- **AND** 返回 `{deleted_count: 3, failed_count: 2, failed_items: [{id: 4, reason: "not_found"}, {id: 5, reason: "permission_denied"}]}`
- **AND** 前端 toast "成功删除 3 个资产，2 个失败"，附带失败详情列表
- **WHEN** `deleted_count > 0` → 从 `assetCache` 移除成功项，从 `selectedIds` 移除，刷新画廊
- **WHEN** `failed_count === total` → 保留选择状态，toast "删除失败：{原因}"

#### Scenario: 全选走后端批量查询

- **GIVEN** 当前筛选条件下资产总数为 5000 条
- **WHEN** 批量模式下用户按 `Ctrl+A` 全选
- **THEN** 不在前端遍历所有 5000 个 id（避免阻塞），改用 `POST /api/v1/assets/batch-select-all {filter_params: {...}}` 走后端查询
- **AND** 后端返回 `{ids: [...5000 个]}`，`selectedIds = new Set(ids)`
- **WHEN** 资产总数 > 10000
- **THEN** 后端限制单次最多返回 10000 个 id，超出部分提示用户"分批操作"

#### Scenario: 跨页选择保留

- **GIVEN** 用户在第 1 页选中 `ids=[2, 5, 8]` 后翻页至第 2 页
- **WHEN** 第 2 页加载完成
- **THEN** `selectedIds` 仍保留 `[2, 5, 8]`，不受翻页影响
- **AND** BatchToolbar 计数正确显示 "已选 3 个资产"
- **WHEN** 用户点击 BatchToolbar "全选"
- **THEN** 全选仅作用于当前筛选条件下的全部资产（含已选 + 未选）

### Requirement: REQ-ASSETS-MOUNT-01 — 挂载点编辑与校验规则

挂载点新增/编辑对话框须执行前端 + 后端双重校验，确保路径合法且不重复。

#### Scenario: 路径校验前后端一致

- **GIVEN** 用户在 MountDialog 输入路径 `D:\Media\Assets` + 名称 "媒体素材库"
- **WHEN** 点击"保存"按钮
- **THEN** 前端校验：路径非空、格式合法（Windows 盘符或 Unix 路径）、不含 `..\` 父目录穿越
- **AND** 调用 `POST /api/v1/mounts {base_path: "D:\\Media\\Assets", name: "媒体素材库"}`
- **WHEN** 后端验证路径不可达（无权限或不存在）
- **THEN** 返回 `400 Bad Request` + 消息 `"路径不存在或无权限访问"`
- **AND** 前端 `path-input` 渲染 `border-red-500 text-red-400` + 错误提示 `text-xs text-red-400 mt-1`

#### Scenario: 重复 base_path 拒绝

- **GIVEN** `mounts` 表已存在 `base_path="D:\\Media\\Assets"` 的记录
- **WHEN** 用户尝试添加相同路径
- **THEN** 后端返回 `409 Conflict` + 消息 `"该路径已作为挂载点存在"`
- **AND** 前端 toast "路径已存在" + 表单标红
- **AND** 数据库层 `base_path` UNIQUE 索引兜底（即使应用层校验绕过）

#### Scenario: 路径实时校验与子目录列表

- **GIVEN** 用户输入合法路径 `D:\Media\Assets`（输入框 `border-color: var(--aigc-primary)` 高亮）
- **WHEN** 后端实时调用 `GET /api/v1/mounts/validate?path=D:\Media\Assets`
- **THEN** 返回 `{valid: true, file_count: 1234, sub_dirs: [{name: "风景素材", file_count: 328}, ...]}`
- **AND** 前端 MountDialog 显示 `check-circle-2` 绿色图标 + 文字 "路径有效，包含 1,234 个文件"
- **AND** 渲染子目录列表（每行 `h-9 px-3` + folder 图标 + 文件计数）

#### Scenario: 编辑模式加载现有配置

- **GIVEN** 用户右键挂载点节点选择"编辑挂载点"
- **WHEN** MountDialog 打开
- **THEN** 标题显示 "编辑挂载点"，path input 预填 `base_path`，name input 预填 `name`
- **AND** 子目录列表显示当前扫描结果（4 个目录）
- **WHEN** 用户修改 name 字段后点击"保存"
- **THEN** 调用 `PUT /api/v1/mounts/{id} {name: "新名称"}`
- **WHEN** 用户尝试修改 `base_path`
- **THEN** 调用 `PUT /api/v1/mounts/{id} {base_path: "新路径"}`，触发重新校验 + 子目录刷新

### Requirement: REQ-ASSETS-LIGHTBOX-01 — Lightbox 全屏预览与键盘导航

Lightbox 须支持四类媒体渲染、键盘导航、AIGC 元数据懒加载、错误降级。

#### Scenario: 图片缩放与拖拽

- **GIVEN** Lightbox 打开，渲染图片 `object-contain`，初始缩放 100%
- **WHEN** 用户滚轮向前滚动（放大方向）
- **THEN** 缩放级别按 `0.1` 步进递增（100% → 110% → ... → 300%），最大 `3.0x`
- **WHEN** 滚轮向后（缩小）→ 缩放级别递减，最小 `0.5x`
- **WHEN** 缩放超过 100% 后鼠标拖拽 → 平移图片（`transform: translate(x, y)`）
- **AND** 底部工具栏实时显示缩放百分比（`text-[11px] px-2 font-mono`）

#### Scenario: 键盘导航独占

- **GIVEN** Lightbox 打开且获得焦点
- **WHEN** 用户按 `←` → 调用 `prevAsset()`，索引减 1（首张时循环至末张）
- **WHEN** 按 `→` → 调用 `nextAsset()`，索引加 1（末张时循环至首张）
- **WHEN** 按 `Home` → 跳至第一张（`currentIndex = 0`）
- **WHEN** 按 `End` → 跳至最后一张（`currentIndex = assets.length - 1`）
- **WHEN** 按 `Space`（仅视频/音频模式）→ 切换播放/暂停
- **WHEN** 按 `F` → 触发收藏乐观更新（同 REQ-ASSETS-CONCUR-01 流程）
- **WHEN** 按 `Delete` → 弹出 ConfirmDialog "确定删除该资产？" → 确认后 `DELETE /api/v1/assets/{id}`
- **WHEN** 按 `Esc` → 关闭 Lightbox
- **WHEN** 按 `?` → 显示快捷键帮助面板（浮层覆盖 Lightbox 之上）

#### Scenario: AIGC 元数据懒加载与超时

- **GIVEN** Lightbox 打开，渲染图片中
- **WHEN** MediaViewer 渲染完成瞬间
- **THEN** 异步调用 `GET /api/v1/assets/{id}/aigc-meta`
- **WHEN** 请求在 5s 内成功 → MetadataSidebar "AIGC 参数"区渲染 prompt/seed/model/steps/sampler/CFG
- **WHEN** 请求超过 5s 未返回 → 该区显示 "加载超时"（不阻塞其他元数据渲染）
- **WHEN** 返回 404 → 显示 "暂无 AIGC 参数"（非 AIGC 资产）

#### Scenario: 原图加载失败降级

- **GIVEN** Lightbox 渲染图片，`onload` 事件未触发
- **WHEN** `onerror` 事件触发
- **THEN** 渲染占位图标 `image` 64px + 文案 "图片加载失败"
- **AND** 不发起第二次重试
- **WHEN** 视频格式不支持（如 codec 缺失）
- **THEN** 渲染 "不支持此视频格式" + "尝试外部播放器" 链接

### Requirement: REQ-ASSETS-SEARCH-01 — 搜索与筛选同步

搜索、筛选、排序须经 URL 双向同步，300ms debounce 避免请求雪崩。

#### Scenario: 搜索防抖与字段匹配

- **GIVEN** 搜索框为空
- **WHEN** 用户快速输入 "夕" → "夕阳" → "夕阳风景"
- **THEN** 300ms 内不触发任何请求
- **WHEN** 最后一次输入后 300ms
- **THEN** `pushState({search: "夕阳风景"})` + 调用 `GET /api/v1/assets?search=夕阳风景`
- **AND** 后端 `WHERE file_name LIKE '%夕阳风景%' OR prompt LIKE '%夕阳风景%' OR file_path LIKE '%夕阳风景%'` 参数化绑定
- **WHEN** 返回 0 条结果 → 渲染空态 `SearchX` 图标 64px + "未找到与'夕阳风景'匹配的资产" + "清除搜索"链接

#### Scenario: 类型多选筛选

- **GIVEN** 当前 `search.fileType = []`（空）
- **WHEN** 用户勾选 FilterPanel "图片" + "视频" 复选框
- **THEN** `search.fileType = ["image", "video"]`，URL 更新为 `?file_type=image,video`
- **AND** 发送 `GET /api/v1/assets?file_type=image,video`
- **WHEN** URL `?file_type=foo` 解析
- **THEN** 后端 `parse("foo")` 返回 `None`，响应 `400 Bad Request` + `"非法 file_type: foo"`

#### Scenario: 排序与方向切换

- **GIVEN** 当前 `sortBy="name"`，`sortOrder="asc"`
- **WHEN** 用户点击排序按钮（`名称`）选择 "修改日期"
- **THEN** `sortBy = "date"`，URL `?sort_by=date`
- **WHEN** 用户点击 chevron 方向图标
- **THEN** `sortOrder` 在 `asc`/`desc` 间切换，URL `?sort_order=desc`
- **AND** `GET /api/v1/assets?sort_by=date&sort_order=desc`
- **WHEN** URL `?sort_by=foo`
- **THEN** 后端返回 `400` + `"非法 sort_by: foo（仅支持 name|date|size|type）"`

#### Scenario: 重复资产筛选

- **GIVEN** FilterPanel "显示重复"复选框初始未勾选
- **WHEN** 用户勾选该复选框
- **THEN** `search.duplicatesOnly = true`，URL `?duplicates=1`
- **AND** 调用 `GET /api/v1/assets?duplicates_only=true`，后端 `WHERE file_hash IN (SELECT file_hash FROM assets GROUP BY file_hash HAVING COUNT(*) > 1)`
- **WHEN** 重复组数 N=0 → 复选框显示 `(0)` 且 disabled，复选框右侧文字 "显示重复(0)"
- **WHEN** N > 0 → 显示 "显示重复(N)"，可勾选