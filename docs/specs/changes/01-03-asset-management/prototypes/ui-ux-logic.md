---
layer: fact
---

# 资产管理 — UI/UX 交互逻辑

> **视觉源**: [`aigc-desktop-ui.design/pages/assets.html`](../../../../../aigc-desktop-ui.design/pages/assets.html)（标题: 资产管理 — AIGC Media Hub）+ `lightbox.html` / `mount-dialog.html` / `dedup-wizard.html` / `scan-progress.html` / `recommend-panel.html`（同目录）
> 源: `design-prompt.md`（组件清单+设计体系）、`aigc-desktop-ui.design/pages/assets.html`（视觉参照）
> 作用域: 资产管理页面全量交互流程、状态管理、数据流、键盘导航、响应式、错误处理

## 引用的 HTML 文件

| 角色 | 文件 | `<title>` | 用途 |
|------|------|-----------|------|
| 主页面 | `assets.html` | 资产管理 — AIGC Media Hub | 资产画廊 — 网格/列表/树形浏览 + 搜索/筛选/批量操作 + 详情抽屉 |
| 辅助 | `lightbox.html` | 全屏预览 — AIGC Media Hub | Lightbox 全屏查看器 — 图像/视频/3D 预览，键盘快捷键 |
| 辅助 | `mount-dialog.html` | 挂载点编辑 — AIGC Media Hub | 挂载点新增/编辑对话框 — 路径选择、标签配置、扫描策略 |
| 辅助 | `dedup-wizard.html` | 去重向导 — AIGC Media Hub | 重复检测向导 — hash 匹配组、保留策略、批量删除确认 |
| 辅助 | `scan-progress.html` | 扫描进度 — AIGC Media Hub | 扫描进度模态 — 当前文件/总数/SSE 实时进度/取消按钮 |
| 辅助 | `recommend-panel.html` | 智能推荐 — AIGC Media Hub | RightPanel 智能推荐 — 基于标签/历史的相似资产卡片 |

---

## 组件树（含 Tailwind Class）

```
AppShell (h-screen flex flex-col)
├── TitleBar
│     h-11 flex items-center px-4 gap-3 border-b border-border bg-card
│     ├── Logo (Layers icon w-5 h-5 text-primary + "AIGC Media Hub" text-sm font-semibold)
│     └── SearchBox (flex-1 max-w-xs mx-auto)
│           flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-input border border-border
│           └── Search icon w-3.5 h-3.5 text-muted-foreground + placeholder text-xs
│
├── MainArea (flex-1 flex min-h-0)
│   ├── ActivityBar
│   │     w-12 shrink-0 flex flex-col items-center py-2 gap-1 border-r border-border bg-card
│   │     ├── NavItem[active]
│   │     │     relative: border-l-[3px] border-primary + bg-primary-muted + icon text-primary
│   │     │     └── icon w-4.5 h-4.5 [FolderGrid]
│   │     └── NavItem[inactive]
│   │           icon text-muted-foreground w-4.5 h-4.5 [WandSparkles / ListChecks / Tags / Settings]
│   │
│   ├── Sidebar (w-64 shrink-0 flex flex-col border-r border-border bg-sidebar)
│   │   ├── SidebarHeader
│   │   │     h-9 flex items-center px-3 shrink-0 border-b border-border
│   │   │     └── text-xs font-semibold tracking-wide text-foreground "资源浏览器"
│   │   ├── SidebarTabs
│   │   │     flex border-b border-border shrink-0
│   │   │     ├── TabButton[active]
│   │   │     │     flex-1 h-7 text-xs font-medium border-b-2 border-primary text-foreground
│   │   │     │     └── FolderTree icon w-3 h-3 + "资源浏览器"
│   │   │     └── TabButton[inactive]
│   │   │           flex-1 h-7 text-xs text-muted-foreground
│   │   │           └── SlidersHorizontal icon w-3 h-3 + "筛选器"
│   │   ├── [资源浏览器Tab] DirectoryTree (flex-1 overflow-y-auto py-1)
│   │   │   ├── TreeNode[expand]
│   │   │   │     flex items-center gap-1 px-2 py-1 cursor-pointer text-foreground
│   │   │   │     └── chevron-down w-3 h-3 + folder-open w-3.5 h-3.5 text-primary + name text-xs
│   │   │   ├── TreeNode[collapse]
│   │   │   │     flex items-center gap-1 px-2 py-1 cursor-pointer text-subtle-foreground
│   │   │   │     └── chevron-right w-3 h-3 + folder w-3.5 h-3.5 text-muted-foreground + name text-xs
│   │   │   ├── TreeNode[leaf, active]
│   │   │   │     flex items-center gap-1 py-1 px-10 cursor-pointer rounded-sm mx-1
│   │   │   │     bg-accent text-foreground
│   │   │   │     └── folder w-3.5 h-3.5 text-muted-foreground + name text-xs + count text-[10px] text-muted-foreground
│   │   │   └── TreeNode[leaf, inactive]
│   │   │         rounded-sm mx-1 text-subtle-foreground
│   │   └── [筛选器Tab] FilterPanel (flex-1 overflow-y-auto p-3)
│   │         ├── Section "文件类型" → checkbox × 5 + 计数
│   │         ├── Section "显示重复" → checkbox + 分组数(N)
│   │         ├── Section "评级" → 1-5 星 toggle
│   │         ├── Section "日期" → 今天/本周/本月/今年
│   │         └── Section "标签" → 彩色圆点 badge 列表
│   │
│   ├── CenterArea (flex-1 flex flex-col min-w-0 min-h-0)
│   │   ├── WorkbenchTabBar
│   │   │     h-9 flex items-end shrink-0 border-b border-border bg-muted
│   │   │     ├── Tab[active]
│   │   │     │     flex items-center px-3 gap-1.5 h-full text-xs border-r border-border -mb-px
│   │   │     │     bg-background border-b-2 border-primary text-foreground
│   │   │     └── Tab[inactive]
│   │   │           flex items-center px-3 gap-1.5 h-full text-xs border-r border-border
│   │   │           text-muted-foreground
│   │   ├── AssetsToolbar
│   │   │     h-10 flex items-center px-3 gap-2 shrink-0 border-b border-border bg-card
│   │   │     ├── SearchInput
│   │   │     │     w-64 h-7 flex items-center gap-1.5 px-2 rounded-md bg-input border border-border
│   │   │     │     └── Search icon w-3.5 h-3.5 text-muted-foreground + text-xs placeholder
│   │   │     ├── ViewToggle
│   │   │     │     flex rounded-md overflow-hidden border border-border
│   │   │     │     ├── Button[grid, active] w-7 h-7 bg-primary-muted text-primary
│   │   │     │     └── Button[list]    w-7 h-7 border-l border-border text-muted-foreground
│   │   │     ├── SortButton
│   │   │     │     h-7 px-2 rounded-md border border-border text-xs text-subtle-foreground
│   │   │     │     └── chevron-up/down w-3 h-3
│   │   │     ├── FilterButton w-7 h-7 border border-border rounded-md text-muted-foreground
│   │   │     └── ScanButton (CTA)
│   │   │           h-7 px-3 rounded-md bg-primary text-primary-foreground text-xs font-medium
│   │   │           └── ScanSearch icon w-3 h-3 + "扫描"
│   │   ├── GalleryArea (flex-1 min-h-0 overflow-y-auto p-3 bg-background)
│   │   │   └── [网格视图] AssetCardGrid (grid grid-cols-5 gap-2)
│   │   │       └── AssetCard × N
│   │   │           ├── 容器: rounded-md overflow-hidden border cursor-pointer
│   │   │           │       默认: border-card bg-card
│   │   │           │       选中: border-primary bg-elevated ring-1 ring-primary
│   │   │           ├── 缩略图区: aspect-square flex items-center justify-center
│   │   │           │       [+hover overlay: absolute inset-0 bg-black/40 opacity-0 hover:opacity-100]
│   │   │           │       └── 4按钮居中: Star/Eye/Trash2/Copy
│   │   │           │            w-8 h-8 rounded-full bg-black/60 text-white hover:bg-primary
│   │   │           ├── AIGC 徽标 (条件): absolute top-1.5 right-1.5
│   │   │           │       bg-primary/20 text-primary text-[9px] px-1.5 py-0.5 rounded-full
│   │   │           ├── 类型 badge: absolute top-1.5 left-1.5
│   │   │           ├── 批量复选框 (条件): absolute top-1 left-1 w-5 h-5
│   │   │           └── 信息区: px-2 py-1.5
│   │   │                   text-xs truncate text-foreground + text-[10px] text-muted-foreground
│   │   └── [列表视图] AssetListTable
│   │         └── AssetListRow
│   │               h-10 flex items-center border-b border-border hover:bg-accent
│   │               ├── 缩略图 40×40
│   │               ├── 文件名 text-xs truncate flex-1
│   │               ├── 类型 / 大小 / 修改日期 / 收藏★ / 操作 ⋮
│   │               └── 选中态: bg-elevated ring-1 ring-primary
│   │
│   └── RightPanel (w-96 shrink-0 flex flex-col border-l border-border bg-card)
│         ├── Header
│         │     h-9 flex items-center px-3 shrink-0 border-b border-border
│         │     └── text-xs font-semibold text-foreground "属性"
│         ├── PreviewArea
│         │     p-3 shrink-0
│         │     └── h-40 rounded-md bg-muted flex flex-col items-center justify-center gap-2
│         │         └── icon w-10 h-10 text-muted-foreground + name text-xs text-muted-foreground
│         ├── PropertyList (flex-1 overflow-y-auto)
│         │     └── divide-y divide-border
│         │         └── PropertyRow × 9
│         │               flex items-start px-3 py-2 gap-2
│         │               ├── label: w-20 shrink-0 text-[11px] text-muted-foreground
│         │               └── value: text-xs truncate flex-1 text-foreground
│         └── TagSection
│               px-3 py-3 border-t border-border
│               ├── title: text-[11px] font-medium text-muted-foreground mb-2 "标签"
│               └── TagChip × N
│                     px-1.5 py-0.5 rounded-full text-[10px]
│                     bg-primary-muted text-primary
│
├── BottomPanel (h-36 shrink-0 flex flex-col border-t border-border bg-card)
│   ├── TabRow
│   │     flex items-end h-7 shrink-0 border-b border-border px-2 gap-0
│   │     ├── Tab[active]
│   │     │     flex items-center px-2.5 h-full text-xs border-b-2 border-primary -mb-px
│   │     │     text-foreground
│   │     └── Tab[inactive]
│   │           flex items-center px-2.5 h-full text-xs text-muted-foreground
│   └── LogContent (flex-1 overflow-y-auto px-3 py-1.5 font-mono text-[11px] bg-background)
│         └── LogLine
│               flex gap-2 space-y-0.5
│               ├── time: text-muted-foreground shrink-0
│               ├── level: [INFO]=text-success [WARN]=text-warning [ERROR]=text-error [SCAN]=text-info
│               └── msg: text-subtle-foreground
│
└── StatusBar (h-7 flex items-center px-3 gap-4 shrink-0 border-t border-border bg-card text-[11px])
      ├── ConnectionDot: w-1.5 h-1.5 rounded-full
      │     green=已连接 / yellow=部分 / red=失效 / gray=离线
      ├── AssetCount: text-muted-foreground
      │     "N 个资产 · 图片:X 视频:Y 音频:Z"
      └── Version: text-muted-foreground ml-auto
```

### 浮层组件（非内嵌于 AppShell，按需渲染）

```
Lightbox (全屏覆盖层 z-100)
  fixed inset-0 bg-background/95 backdrop-blur-sm
  ├── CloseButton (absolute top-4 right-4)
  │     w-8 h-8 rounded-full bg-black/60 hover:bg-black/80 text-white
  ├── MediaViewer (flex-1 flex items-center justify-center bg-black/50)
  │     [image] object-contain + 滚轮缩放(0.5x–3x) + 拖拽平移
  │     [video] HTML5 <video controls>
  │     [audio] 波形可视化 + 播放条
  │     [text] monospace 只读
  └── MetadataSidebar (w-80 bg-card border-l border-border overflow-y-auto)
        ├── Section "技术元数据" → 属性行 (label w-24 + value)
        └── Section "AIGC 参数" → prompt / seed / model / steps / sampler / CFG / workflow

BatchToolbar (z-50 sticky bottom-0)
  bg-card border-t border-border h-12 px-4 flex items-center gap-3
  ├── SelectedCount "已选 N 个资产"
  ├── SelectAll 按钮
  ├── Delete 按钮 (N>0 enabled, N=0 disabled)
  └── Cancel 按钮

ScanProgressDialog (模态 z-50)
  fixed inset-0 bg-black/60
  └── DialogBox (w-96 bg-card border border-border rounded-lg shadow-popover p-6)
      ├── ProgressBar (h-2 bg-muted rounded-full)
      │     └── fill: h-full bg-primary transition-all duration-300 ease-out
      ├── CurrentFile (text-xs text-muted-foreground truncate mt-2)
      └── Counts (flex justify-between text-xs mt-1) + Stop 按钮

DedupWizard (模态 z-50)
  └── Step 1 Preview / Step 2 Confirm / Step 3 Result

MountDialog (模态 z-50)
  └── 路径 + 名称 input + 浏览按钮 + 校验提示

ContextMenu (z-60)
  bg-popover border border-border rounded-md shadow-popover py-1 min-w-[160px]
  └── MenuItem: px-3 py-1.5 text-xs hover:bg-accent cursor-pointer flex gap-2
```

---

## 交互流

### 流 1: 目录扫描 → 资产入库

| 步骤 | 行为 | 状态/方法 |
|------|------|-----------|
| **触发** | 点击 Toolbar "扫描"按钮（ScanSearch 图标），或右键目录 → "扫描此目录" | — |
| **前置检查** | ≥1 个已启用挂载点；无进行中扫描任务（否则 toast "扫描进行中"）；SSE 可用 | — |
| 1 | POST `/api/v1/scanner/scan` `{ mount_id, path? }` → 返回 `task_id` | `scanner.taskId = taskId` |
| 2 | 建立 EventSource `/api/v1/scanner/progress?task_id=...` | 打开 ScanProgressDialog |
| 3a | SSE `progress` → 更新进度条 + 当前文件路径 + 计数（入库/跳过/错误） | `scanner.progress` 更新 |
| 3b | SSE `complete` → 关闭对话框 + 刷新画廊 `GET /api/v1/assets?sort_by=date&sort_order=desc` + 日志追加"扫描完成" | `scanner.taskId = null` |
| 3c | SSE `error` → 对话框内展示错误信息，不关闭 | 等待用户手动停止 |
| 4 | 用户点击"停止" → POST `/api/v1/scanner/stop` → SSE `stopped` → 关闭对话框 | `scanner.taskId = null` |
| **异常** | SSE 断连 → 3 次重连（1s/2s/4s 指数退避），全失败 toast "扫描进度连接丢失" + 保留对话框 | — |
| **异常** | 后端 409（并发扫描）→ toast "已有扫描任务进行中，请稍后重试" | — |

### 流 2: 收藏/取消收藏（乐观更新）

| 步骤 | 行为 | 状态/方法 |
|------|------|-----------|
| **触发** | 点击卡片 hover overlay ★ 或 Lightbox 中按 `F` | — |
| 1 | 前端立即切换 Zustand `assetCache[id].favorite` | UI 即时反映（★ 填充↔空心切换） |
| 2 | 异步 `PATCH /api/v1/assets/:id/favorite` `{ favorite: bool }` | — |
| 3 | 成功 → 无额外操作（状态已是最新） | — |
| 3' | 失败 → 回滚 Zustand + toast "收藏操作失败，请重试" | 连续 3 次失败 → toast "收藏服务暂时不可用" + 回滚，不阻塞浏览 |
| **同步** | Lightbox + Gallery 同时打开同一资产 → `assetCache` 自动同步 ★ 状态 | — |

### 流 3: 批量删除（尽力而为）

| 步骤 | 行为 | 状态/方法 |
|------|------|-----------|
| **触发** | 长按 AssetCard（≥800ms）或工具栏"多选"按钮 → 进入批量模式 | `batchMode = true` |
| 1 | 每张卡片左上角显示复选框 + 底部浮现 BatchToolbar | — |
| 2 | 点击复选框 / Shift+点击范围选择 / Ctrl+A 全选 | `selectedIds` 更新 |
| 3 | BatchToolbar 实时显示已选计数，N>0 时"删除" enabled | — |
| 4 | 用户点击"删除" → ConfirmDialog："确定删除 N 个资产？此操作不可撤销。" | — |
| 5 | 确认 → POST `/api/v1/assets/batch-delete` `{ ids: [...] }` | — |
| 6a | `deleted_count > 0` → toast "成功删除 N 个资产" + 退出批量模式 + 刷新画廊 | `batchMode = false` |
| 6b | `failed_count > 0` → toast 附带失败详情（文件名+原因） | 成功的移除、失败的保留 |
| 6c | `failed_count == total` → toast "删除失败：{原因}"，保留选择状态 | — |
| **异常** | 网络断开 → toast + 保留选择状态 | — |
| **异常** | 选中的资产被其他来源删除 → 后端返回 `reason="not_found"` → toast "部分资产已不存在" | — |

### 流 4: Lightbox 全屏预览与键盘导航

| 步骤 | 行为 | 状态/方法 |
|------|------|-----------|
| **触发** | 双击 AssetCard 或点击 hover overlay "详情"按钮 | `lightbox.currentId = assetId` |
| 1 | 渲染全屏遮罩 `fixed inset-0 z-100 bg-background/95 backdrop-blur-sm` | 入场动画 `animate-in fade-in zoom-in-95 duration-200` |
| 2 | 左侧加载媒体（图片 object-contain + 缩放 / 视频 HTML5 / 音频 波形 / 文本 monospace） | — |
| 3 | 右侧 MetadataSidebar 加载两区：技术元数据 + AIGC 元数据 | `GET /api/v1/assets/:id` + `GET /api/v1/assets/:id/aigc-meta` |
| 4 | 键盘导航激活（见键盘快捷键表） | — |
| 5 | 关闭：Esc / 点击 X / 点击背景 / 点击遮罩外 | 退出动画 + `lightbox.currentId = null` |
| **异常** | 原图加载失败 → 占位图标 + "图片加载失败" | — |
| **异常** | 视频格式不支持 → "不支持此视频格式" + "尝试外部播放器" | — |
| **异常** | AIGC 元数据超时 → 侧边栏 AIGC 区 "加载超时" | — |

### 流 5: 资产去重（向导三步）

| 步骤 | 行为 | 状态/方法 |
|------|------|-----------|
| **触发** | Sidebar 筛选器勾选"显示重复(N)"，或导航到去重专区 | — |
| **Step 1** | 展示各组重复资产 + 策略 radio（keep_newest/keep_oldest/keep_all）+ 实时计算删除数+释放空间 | 删除数=0 → "下一步" disabled |
| **Step 2** | 待删除列表（缩略图+文件名+路径），跨盘重复 `bg-red-400/10 text-red-400` badge | 用户点击"确认执行" |
| **Step 3** | POST 去重执行 → 显示 成功/失败/跳过/释放字节/警告 | — |
| **异常** | 扫描进行中 → 后端 409 → toast "扫描进行中，请稍后重试" | — |
| **异常** | 文件被占用 → 计入 failed + `rollback_reason` | — |
| **异常** | 全部失败 → Result 页显示 0 成功 + 错误详情 | — |

### 流 6: 挂载点管理

| 步骤 | 行为 | 状态/方法 |
|------|------|-----------|
| **触发** | Sidebar 底部"+"添加按钮 或 右键挂载点节点 | — |
| 1 | MountDialog: 路径输入框 + 名称输入框 + 浏览本地文件夹按钮 | 实时校验：非空、无重复 `base_path` |
| 2 | 提交 → POST/PUT `/api/v1/mounts` | 后端验证连接可达性 |
| 3 | 成功 → 关闭对话框 + Sidebar 刷新挂载点列表 | — |
| 4 | 删除（非默认）→ ConfirmDialog "关联资产将保留" → DELETE `/api/v1/mounts/:id` | — |
| **异常** | 路径不可达 → 后端 400 → `border-red-500` + "路径不存在或无权限访问" | — |
| **异常** | 重复 base_path → 后端 409 → "该路径已作为挂载点存在" | — |
| **异常** | 删除默认挂载点 → 后端 403 → toast "默认挂载点不可删除" | — |

---

## 状态管理

| 状态名 | 类型 | 初始值 | 变化触发 | 影响范围 |
|--------|------|--------|---------|---------|
| `gallery.assets` | `Asset[]` | `[]` | 搜索/筛选/排序/分页/扫描完成后刷新 | GalleryArea, StatusBar |
| `gallery.view` | `"grid" \| "list"` | 从 `system_settings` 读 | 视图切换 toggle → 同步 URL `?view=` | GalleryArea 渲染模式 |
| `gallery.selectedIds` | `Set<number>` | `new Set()` | 批量模式下点击/Shift范围选择/取消/全选 | AssetCard 复选框, BatchToolbar |
| `gallery.batchMode` | `boolean` | `false` | 长按≥800ms / 工具栏"多选" 进入; "取消" / 操作完成 退出 | 复选框显隐, BatchToolbar 显隐 |
| `assetCache` | `Map<number, Asset>` | `new Map()` | asset 数据写入; 收藏乐观更新; 删除移除 | Gallery, Lightbox, RightPanel 一致性 |
| `search.query` | `string` | URL `?search=` | 输入 → 300ms debounce → 同步 URL | 画廊过滤 |
| `search.fileType` | `string[]` | URL `?file_type=` | FilterPanel checkbox → 同步 URL | 画廊过滤 |
| `search.favoriteOnly` | `boolean` | URL `?favorite_only=` | ★ 切换 → 同步 URL | 画廊过滤 |
| `search.sortBy` | `"name"\|"date"\|"size"\|"type"` | URL `?sort_by=` | 排序下拉 → 同步 URL | 画廊排序 |
| `search.sortOrder` | `"asc"\|"desc"` | URL `?sort_order=` | chevron 方向点击 → 同步 URL | 画廊排序 |
| `search.duplicatesOnly` | `boolean` | `false` | "显示重复" checkbox → URL `?duplicates=` | 画廊过滤（仅重复资产） |
| `sidebar.mountId` | `number\|null` | URL `?mount_id=` | 点击 DirectoryTree 节点 | 画廊过滤（该挂载点资产） |
| `lightbox.currentId` | `number\|null` | `null` | 双击/详情按钮 打开; Esc/X/背景 关闭 | Lightbox 显隐 + 当前资产 |
| `scanner.taskId` | `string\|null` | `null` | 扫描发起→设置; 完成/停止/错误→清空 | ScanProgressDialog 显隐 |
| `scanner.progress` | `{current,total,skipped,errors}` | `{0,0,0,0}` | SSE `progress` 事件 | 对话框内容 |
| `panel.selectedAsset` | `number\|null` | `null` | 单击 AssetCard | RightPanel 内容 |

---

## 数据流

```
┌─────────────────────────────────────────────────────────────┐
│                      URL (单一真相源)                        │
│ ?search=&file_type=&favorite_only=&sort_by=&sort_order=     │
│  &duplicates=&mount_id=&view=&select=                       │
└───────────────┬─────────────────────────────────────────────┘
                │ 读写同步
    ┌───────────┼───────────┐
    ▼           ▼           ▼
┌──────┐  ┌──────────┐  ┌──────────┐
│Search│  │  Gallery │  │ Sidebar  │
│Store │  │  Store   │  │  Store   │
└──┬───┘  └────┬─────┘  └────┬─────┘
   │           │              │
   │ 搜索/筛选参数       选中状态│
   │           │              │
   ▼           ▼              ▼
┌──────────────────────────────────────┐
│            API Layer                 │
│ GET  /api/v1/assets (分页+过滤)       │
│ GET  /api/v1/assets/:id              │
│ GET  /api/v1/assets/:id/aigc-meta    │
│ PATCH /api/v1/assets/:id/favorite    │
│ POST /api/v1/assets/batch-delete     │
│ POST /api/v1/scanner/scan            │
│ GET  /api/v1/scanner/progress (SSE)  │
│ POST /api/v1/scanner/stop            │
│ GET/POST/PUT/DELETE /api/v1/mounts   │
└──────────────────┬───────────────────┘
                   │
                   ▼
┌──────────────────────────────────────┐
│          Zustand assetCache           │
│ (Map<id, Asset>) — 跨组件共享        │
│ Gallery ↔ Lightbox ↔ RightPanel      │
└──────────────────────────────────────┘
```

### 数据流向规则

1. **URL 驱动**: 所有搜索/筛选/排序参数写 URL → Zustand Store 从 URL 初始化 → API 调用使用 URL 参数
2. **乐观更新**: 收藏操作先改 `assetCache` 再发 PATCH，失败回滚
3. **单向数据流**: API → `assetCache` → 组件消费（Gallery/Lightbox/RightPanel 都只读 `assetCache`）
4. **SSE 流式**: 扫描进度通过 EventSource 实时推送，不经过 REST 轮询

---

## 键盘快捷键

### 全局

| 快捷键 | 行为 | 前置条件 |
|--------|------|---------|
| `Ctrl+K` | 聚焦搜索框 | 任何状态 |
| `Ctrl+F` | 聚焦搜索框（备用） | 任何状态 |

### 画廊（GalleryArea 聚焦时）

| 快捷键 | 行为 | 前置条件 |
|--------|------|---------|
| `Tab` | 卡片间移动焦点 | 画廊有焦点 |
| `Enter` | 打开 Lightbox | 卡片有焦点 |
| `Space` | 选中/取消选中（批量模式） | `batchMode = true` |
| `Ctrl+A` | 全选 | `batchMode = true` |
| `Escape` | 退出批量选择模式 | `batchMode = true` |
| `Shift+Click` | 范围选择 | `batchMode = true` |
| `长按 ≥800ms` | 进入批量选择模式 | 鼠标/触摸 |

### Lightbox（Lightbox 打开时独占键盘）

| 快捷键 | 行为 | 说明 |
|--------|------|------|
| `←` | 上一张资产 | 到第一张时循环或停止 |
| `→` | 下一张资产 | 到最后一张时循环或停止 |
| `Home` | 跳到第一张 | — |
| `End` | 跳到最后一张 | — |
| `Space` | 视频/音频播放暂停 | 仅视频/音频模式有效 |
| `F` | 收藏切换 | 乐观更新 |
| `Delete` | 删除当前资产 | 弹出 ConfirmDialog |
| `Esc` | 关闭 Lightbox | 返回画廊 |
| `?` | 快捷键帮助面板 | 浮层展示所有快捷键 |

### 工具栏

| 快捷键 | 行为 | 前置条件 |
|--------|------|---------|
| `Ctrl+S` | 触发扫描 | 有挂载点 + 非扫描中 |

---

## 响应式设计

### 断点与布局映射

| 断点 | 宽度 | ActivityBar | Sidebar | Center 列数 | RightPanel | BottomPanel |
|------|------|:----------:|:-------:|:----------:|:----------:|:----------:|
| **xl** | ≥1280px | ✅ w-12 | ✅ w-64 | 5 列 | ✅ w-96 | ✅ h-36 |
| **lg** | 1024-1279px | ✅ w-12 | ✅ w-64 | 4 列 | ✅ w-80 | ✅ h-36 |
| **md** | 768-1023px | ✅ w-12 | 图标（hover 展开） | 3 列 | ❌ 折叠 | 可折叠 |
| **sm** | <768px | ✅ w-12 | ❌ 隐藏 | 2 列/列表 | ❌ BottomSheet | ❌ 隐藏 |

> Tauri 窗口最小宽度 1024px → 主流程走 `lg/xl` 路径。`md/sm` 为 web 端兜底。

### 紧凑模式（所有断点遵守，`module-integration.md` §7.2）

| 规则 | 值 |
|------|-----|
| 工具栏按钮 | 图标 + tooltip 优先，文字标签仅在 hover/focus 时显示 |
| 列表行高 | ≤ 40px |
| 卡片内边距 | ≤ 12px |
| 表格行高 | ≤ 36px |
| 基础字号 | 12-14px（标题 12px，正文 12px，元数据 10-11px） |

### 组件在各断点的行为

| 组件 | lg/xl | md | sm |
|------|-------|----|----|
| Sidebar | 完整展开 w-64 | 折叠为图标列（hover 浮层展开） | 隐藏，通过汉堡菜单访问 |
| RightPanel | 完整展开 w-80~96 | 隐藏，通过按钮 toggle | BottomSheet 弹出 |
| Gallery 列数 | 4-5 列 | 3 列 | 2 列或列表视图 |
| AssetCard 缩略图 | aspect-square | aspect-square | aspect-square（较小） |
| BottomPanel | 完整 h-36 | 可折叠（默认折叠） | 隐藏 |
| BatchToolbar | sticky bottom-0 | sticky bottom-0 | fixed bottom |
| Lightbox | 左右分栏 | 左右分栏 | 全屏 + 属性底部弹出 |

---

## 错误与边界处理

| 场景 | 行为 |
|------|------|
| 画廊数据超时（>10s） | GalleryArea 显示 "加载超时，请检查网络连接" + "重试"按钮。Sidebar/Toolbar 不受影响 |
| 搜索无匹配 | 空态："未找到与'{keyword}'匹配的资产" + "清除搜索"链接 |
| 筛选无结果 | 空态："当前筛选条件下无匹配资产" + "清除筛选"链接 |
| 挂载点为空目录 | 空态："'{dirName}'中没有文件" + "扫描其他目录"链接 |
| 挂载点路径失效 | StatusBar 连接灯红 + toast，该挂载点资产灰色+Warning 图标 |
| 扫描中关闭页面 | `beforeunload` 弹确认"扫描进行中，离开将中止"，确认后 SSE 断开+后端标记 stopped |
| 缩略图生成失败 | 卡片使用按类型占位图标（Image/Video/Music/Box），RightPanel 同样显示占位图 |
| 资产数 > 10000 | 虚拟滚动 + 后端分页 100 条/页，不一次性加载全量 |
| 超长文件名（>100 字符） | 卡片 truncate + title；属性面板 break-all 换行 |
| 极端缩略图 | 服务端限制 4-4096px，超出等比缩放 |
| 批量删除时资产被其他来源删除 | 后端返回 `reason="not_found"` → toast "部分资产已不存在" |
| 去重时新文件入库 | 后端 Mutex 互斥 + 409 → toast "资产正在变更中，请稍后重试" |
| AIGC 元数据提取失败 | 资产正常入库，AIGC 徽标不显示，属性面板"AIGC 引擎"显示"—" |
| 网络完全断开 | StatusBar 连接灯灰 + toast + 所有写操作 disabled；已加载资产可离线浏览 |
| 浏览器不支持 SSE | 降级为 HTTP 轮询（每 2s GET），日志追加警告行 |

---

## 空状态矩阵（7 种）

| # | 场景 | 图标 | 文案 | CTA |
|---|------|------|------|-----|
| 1 | 无资产（首次使用） | `FolderOpen` 64px | "暂无资产，请先添加存储目录" | "添加挂载点" primary 按钮 |
| 2 | 有挂载点未扫描 | `ScanSearch` 64px | "目录已添加，点击扫描开始索引资产" | "扫描" primary 按钮 |
| 3 | 搜索无结果 | `SearchX` 64px | "未找到与'{keyword}'匹配的资产" | "清除搜索" 链接 |
| 4 | 筛选无结果 | `FilterX` 64px | "当前筛选条件下无匹配资产" | "清除筛选" 链接 |
| 5 | 扫描中 | Spinner | "正在扫描目录..." | 扫描进度对话框 |
| 6 | 扫描完成零资产 | `Inbox` 64px | "扫描完成，目录中未发现支持的媒体文件" | "更改目录" 链接 |
| 7 | 目录为空 | `FolderOpen` 64px | "'{dirName}'中没有文件" | "扫描其他目录" 链接 |

> 所有空状态居中于 GalleryArea，图标 `w-12 h-12 text-muted-foreground`，文案 `text-sm text-muted-foreground mt-2`。

---

## 遵守标准

- `docs/standards/module-integration.md` §2：`SidebarTab` 规范（id kebab-case, label ≤ 5字, Lucide 图标, React.lazy 懒加载）
- `docs/standards/module-integration.md` §7：响应式三档断点 + 紧凑 UI 基线 + `useResponsive()` hook 消费断点
- 所有可点击元素 ≥ 32px（md+） / 44px（sm/xs）
- 模块在 1280×800 窗口下首屏可见核心功能（无滚动）
