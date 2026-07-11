# UI/UX 交互树清单（UI-INTERACTION-TREE）

> **范围**: 02-asset-management + 03-default-asset-mount 全部 UI/UX 交互面
> **阶段**: 步骤 A 前置交付物（v4 原型的设计基础）
> **日期**: 2026-07-10 | **版本**: v1.0
> **目的**: 在产出 v4 ASCII 线框图前，先把所有交互细节、状态分支、决策点梳理成单一真相源。
> **阅读路径**: 用户/审阅者只需读本文件 + `prototypes/README.md` 即可获得全部 UI/UX 设计意图。

---

## 0. 阅读指引

- **§1 范围与对象** — 列出本交互树覆盖的所有 UI 组件
- **§2 关键决策（Q1~Q7）** — 7 个必须先定答案的决策
- **§3 交互区域（A1~A15）** — 15 个交互区的逐项细节
- **§4 状态变化汇总表（A10 展开）** — 11 个状态名 × 触发条件 / 线框图差异 / 数据需求
- **§5 优先级矩阵** — P0 / P1 / P2 标签
- **§6 决策日志** — 决策的变更记录

---

## 1. 范围与对象

### 1.1 覆盖组件清单

| 模块 | 组件 | 嵌入位置 | 优先级 |
|------|------|---------|:-----:|
| 02 | `AssetsModuleView` | WorkbenchArea | P0 |
| 02 | `AssetToolbar` | AssetsModuleView 内部 (h-10) | P0 |
| 02 | `AssetGrid` / `AssetList` | Gallery 区域 | P0 |
| 02 | `AssetCard` | Grid 单元 | P0 |
| 02 | `SearchBar` | AssetToolbar | P0 |
| 02 | `FilterBar` | AssetToolbar 内联 + Sidebar 筛选 Tab | P0 |
| 02 | `SortSelector` | AssetToolbar | P0 |
| 02 | `AssetLightbox` | AssetsModuleView 内 z-100 | P0 |
| 02 | `MetadataSidebar` | Lightbox 右侧 w-80 | P0 |
| 02 | `BatchToolbar` | AssetsModuleView 底部 fixed | P1 |
| 02 | `EmptyState` / `LoadingSkeleton` / `ErrorState` | Gallery 区域 | P0 |
| 02 | `ScanProgressBanner` | Gallery 顶部 | P1 |
| 03 | `MountCard` (is_default 改造) | Sidebar 资源 Tab | P0 |
| 03 | `MountList` (is_default 改造) | Sidebar 资源 Tab | P0 |

### 1.2 涉及规范

- C1 Storage Mount → 02 + 03
- C2 Scanner → 02
- C3 Metadata → 02
- C4 Thumbnail → 02
- C5 Gallery + Browse → 02
- C6 Lightbox + Detail → 02
- C7 AIGC Auto-Register → 02
- C8 Search & Filter → 02
- C9 Favorites → 02
- C10 Batch Operations → 02

---

## 2. 关键决策（Q1~Q7 — 必须先回答）

> 以下 7 个决策是 v4 原型的基础。**所有原型文件以这些决策为前提**，决策变更需走 §6 日志并回退本文件。

### 【决策 Q1】「存储目录管理」放置位置

**答案**：**Sidebar 资源 Tab 紧凑列表**（不再使用主区域顶部大卡片网格）

**理由**：
1. 模块接入标准 §2.4 要求 `sidebarTabs[].component` 承担此类功能
2. v3 原型 `assets-module-view.md` 中已规划此 Tab，但实际未实现，v4 落地
3. 主区域顶部大卡片占用纵向 200-300px，严重挤压 Gallery
4. 紧凑列表（每行 32-40px）让 3 个挂载点仅占 96-120px，符合 §7 紧凑 UI 条款

**落地位置**：`sidebar-explorer.md` v4 §2

**对应反馈问题**：原 v3 `assets-module-view.md` §1 显示主区域顶部有「存储目录管理」大卡片网格 → 移除，迁移到 Sidebar

---

### 【决策 Q2】Sidebar 折叠/展开时，主区域布局如何响应

**答案**：
- 展开（260px）→ WorkbenchArea 占剩余空间，AssetGrid 5 列（≥1280px）
- 折叠（48px 仅图标）→ WorkbenchArea 扩展，AssetGrid 6 列
- 过渡：`transition-[width] 200ms ease-out`

**理由**：参考 `10-app-shell/prototypes/workbench.md` §4.5 ResizeHandle 已定义 200-400px 区间，260px 为默认；折叠后 WorkbenchArea 获得额外 212px 宽度

**落地位置**：`assets-module-view.md` v4 §3

---

### 【决策 Q3】Lightbox 打开时，ActivityBar 和 StatusBar 是否被遮罩

**答案**：**被遮罩**

**理由**：
- Lightbox 是任务焦点态，ActivityBar 切换会破坏浏览上下文
- v3 原型 §1 已确认 `fixed inset-0 z-[100] bg-background/95` 覆盖整个视口
- Esc 关闭后回到 Gallery，ActivityBar 重新可用

**例外**：模块切换 Tab 按钮（WorkbenchTabBar）被遮罩，但 Tauri 窗口标题栏保持可见（OS 控件）

**落地位置**：`lightbox.md` v4 §1

---

### 【决策 Q4】03 默认挂载点在 Sidebar 资源 Tab 的显示样式

**答案**：**列表最顶部 + ⭐ 默认徽标 + 删除按钮隐藏 + 编辑/扫描/验证按钮正常**

**理由**：
- 默认挂载点常驻顶部，让用户明确知道"这是系统自动管理的"
- 视觉差异化使用 ⭐ 徽标（`text-yellow-400 fill-yellow-400`）和「默认」文字（`text-xs text-muted-foreground`）
- 删除按钮隐藏（前端第一道防线），后端 403 作第二道防线（双层防御）

**落地位置**：`sidebar-explorer.md` v4 §2.3 + 新增 `default-mount-states.md` v4

---

### 【决策 Q5】C8 URL 同步 — 刷新页面后筛选条件是否保持

**答案**：**是**（必须保持）

**理由**：
- C8 spec I3 已声明「筛选状态 URL 同步」是 Invariant
- 用户切换 Tab、刷新页面、复制 URL 到新标签页，筛选条件都需保持
- 实现：`useSearchParams` + Zustand `subscribeWithSelector` 双向同步

**例外**：批量选择状态、Lightbox 打开状态、滚动位置 **不**同步到 URL（避免 URL 过长）

**落地位置**：`assets-module-view.md` v4 §3.5 + C8 spec I3/I6

---

### 【决策 Q6】sm 模式下，资源 Tab 内的挂载点如何显示

**答案**：**全屏模态打开（独立 Sheet/Dialog）**

**理由**：
- sm 模式（640-1023px）下 Sidebar 折叠为 48px 图标栏，无空间展示资源列表
- 点击资源 Tab 图标 → 弹出全屏模态（`fixed inset-0 z-50`），显示完整挂载点管理 UI
- 模态右上角 [✕] 关闭，回到 Gallery
- 与 `module-integration.md` §7.2 紧凑模式兼容

**落地位置**：`responsive-breakpoints.md` v4 §3

---

### 【决策 Q7】移动端（xs）资产管理模块行为

**答案**：**stack**（全屏模块栈，与 MobileShell 集成）

**理由**：
- 桌面端为主路径（Tauri 最小宽度 1024px → md+），但 `ModuleDef.responsive.mobileFallback` 必须声明
- 移动端 `stack` 模式：模块作为全屏页面栈渲染，保留搜索/筛选/卡片核心能力，Sidebar/批量选择/拖拽在 xs 下禁用
- `hide` 不适用（资产管理是核心模块，不能隐藏）
- `redirect` 需另建简化版页面，超出本次重置范围

**落地位置**：`responsive-breakpoints.md` v4 §4 + `ResponsiveConfig` 模块定义

---

## 3. 交互区域（A1~A15）

### A1. ActivityBar 区域

| 元素 | 状态 | 视觉 | 触发行为 |
|------|------|------|----------|
| 📦 FolderOpen | hover | `bg-accent` | 显示 tooltip "资产管理 ⌘+1" |
| 📦 FolderOpen | focus | `ring-2 ring-primary` | — |
| 📦 FolderOpen | active（资产模块已打开） | `bg-primary/20` + 左侧 2px `bg-primary` 竖条 | 展开/收起 Sidebar |
| 📦 FolderOpen | 有未读通知 | 右上角蓝色 6px 圆点 | 点击后清除通知（扫描完成/任务完成） |

**与其他模块视觉一致性**：
- 尺寸 48×48px 固定（来自 10-app-shell §1）
- 图标 Lucide 名称：`FolderOpen`（已确认存在）
- 间距 4px，避免误触

**关联 Spec Scenario**：BDD S1（workbench spec）

**Out of Scope**：自定义图标/主题切换

---

### A2. Sidebar 资源 Tab（sidebar-explorer）— v4 重新定义

#### A2.1 整体结构

```
SidebarHeader (h-10, 框架提供)
  "资产管理"                       [折叠 ▸]
SidebarTabBar (h-9, 框架提供)
  [资源] [筛选]
SidebarContent (flex-1, overflow-y-auto)
  ┌─────────────────────────────┐
  │ [+ 添加资产目录]              │  ← h-9, w-full
  │                             │
  │ ── 挂载点 (3) ──            │  ← 分组标题
  │                             │
  │ ⭐ 默认资产目录 [默认]        │  ← is_default badge + 删除按钮隐藏
  │   /tmp/assets               │
  │   1,247 项 · 已扫描         │
  │   [⏸] [🔄] [✏️]             │
  │                             │
  │ 📁 Wallpapers               │
  │   D:\Wallpapers\            │
  │   987 项 · 已扫描           │
  │   [⏸] [🔄] [✏️] [🗑]        │
  │                             │
  │ 📁 ComfyUI Outputs          │
  │   D:\ComfyUI\output\        │
  │   180 项 · 扫描中 68%        │
  │   ████████░░░░ [⏹ 停止]     │
  │                             │
  │ ─────────────────────────  │
  │ 共 2,414 项                 │
  └─────────────────────────────┘
```

#### A2.2 挂载点条目规范

| 维度 | 规范 |
|------|------|
| 高度 | 56px（含 3 行：名称/路径/操作） |
| 背景 | `bg-transparent hover:bg-accent` |
| 名称 | `text-sm font-medium text-foreground truncate` |
| 路径 | `text-xs text-muted-foreground truncate` |
| 状态行 | `text-xs`，见 §3.3 状态表 |
| 间距 | `py-2 px-3` |
| 圆角 | `rounded-md` |

#### A2.3 挂载点状态与操作（v4 扩展）

| 状态 | 标签文字 | 标签颜色 | 可用操作按钮 | 触发条件 |
|------|---------|---------|-------------|----------|
| 已扫描 | `已扫描` | `text-muted-foreground` | 暂停/重新扫描/编辑/删除 | 挂载点存在且上次扫描完成 |
| 扫描中 | `扫描中 🔄` | `text-primary` | 停止扫描/编辑(灰化) | 正在扫描 |
| 已暂停 | `已暂停` | `text-yellow-400` | 恢复/重新扫描/编辑/删除 | 挂载点 enabled=false |
| 错误 | `扫描失败 ⚠️` | `text-destructive` | 重新扫描/查看错误/编辑/删除 | 上次扫描返回错误 |
| 未扫描 | `未扫描` | `text-muted-foreground` | 开始扫描/编辑/删除 | 挂载点已添加但未扫描 |
| **默认** | `默认 ⭐` | `text-yellow-400 fill-yellow-400` (图标) + `text-xs text-muted-foreground` (文字) | 暂停/重新扫描/编辑 | **is_default=true，删除按钮永远不渲染** |

#### A2.4 右键菜单（v4 完整）

```
┌──────────────────┐
│ 🔄 重新扫描       │
│ ⏸ 暂停扫描       │  ← 仅 enabled=true 时显示
│ ▶ 恢复扫描       │  ← 仅 enabled=false 时显示
│ ─────────────── │
│ ✏️ 编辑          │
│ 🗑 移除挂载       │  ← is_default=true 时禁用并显示 tooltip
│ ─────────────── │
│ 📋 复制路径       │
│ 📂 在资源管理器打开 │
│ 🔗 复制 base_path │
└──────────────────┘
```

**关联 Spec**：
- C1 Scenario 1-3（添加/编辑/删除挂载点）
- 03-default-asset-mount Scenario 4（is_default=true 不渲染删除按钮）
- 03-default-asset-mount Scenario 5（API 403 保护）

#### A2.5 添加资产目录对话框（v4 简化）

```
┌─────────────────────────────────────────┐
│  添加资产目录                     [✕]    │
├─────────────────────────────────────────┤
│                                         │
│  目录路径 *                              │
│  ┌─────────────────────────────────┐   │
│  │ D:\AIGC\outputs\          [📂]  │   │  ← 浏览按钮触发原生选择
│  └─────────────────────────────────┘   │
│                                         │
│  名称 (可选)                             │
│  ┌─────────────────────────────────┐   │
│  │ ComfyUI 输出目录                 │   │  ← 留空则用 basename
│  └─────────────────────────────────┘   │
│                                         │
│  类型                                   │
│  ○ 本地目录    ○ 网络路径                │  ← Phase 1 仅本地可用
│                                         │
│  ☑ 添加后立即扫描                       │
│                                         │
│              [取消]    [添加]            │
└─────────────────────────────────────────┘
```

**v4 改进点**：
- 必填项标 `*`
- 类型单选（v3 写为"本地/网络"模糊，v4 明确仅本地）
- 提交按钮 loading 态：添加中显示 spinner
- 错误提示：路径不存在时 inline 红色提示

---

### A3. Sidebar 筛选 Tab（sidebar-filter）— v4 重新定义

#### A3.1 整体结构

```
┌─────────────────────────────┐
│ 资产管理            [折叠 ▸] │
├─────────────────────────────┤
│                             │
│ 状态                        │
│ ☑ ⭐ 仅收藏 (8)              │  ← C9 单 toggle
│                             │
│ 类型                        │
│ ☑ 🖼️ 图片      (900)        │
│ ☑ 🎬 视频      (200)        │
│ ☐ 🎵 音频      (0)          │
│ ☐ 📄 文档      (147)        │
│ ☐ 📦 3D 模型   (12)         │
│                             │
│ 挂载点                      │  ← v4 新增：C8 mount_id 维度
│ ○ 全部                      │
│ ● 默认资产目录 ⭐            │
│ ○ Wallpapers                │
│ ○ ComfyUI Outputs           │
│                             │
│ 标签                        │
│ ┌─────────────────────────┐ │
│ │ 🏷 标签筛选将在 Phase 2  │ │  ← Phase 2 占位
│ │   接入标签系统后实现      │ │
│ └─────────────────────────┘ │
│                             │
│ [清除所有筛选]              │
└─────────────────────────────┘
```

#### A3.2 类型筛选交互

| 行为 | 说明 | 关联 Spec |
|------|------|----------|
| 点击 checkbox | 切换该类型可见性 | C8 Scenario 2 |
| 全部取消 | Gallery 显示「无匹配结果」空态（非错误） | C8 E2E-6 |
| 计数实时 | 数字反映当前挂载点 + 搜索条件下的资产数 | C8 I1 |
| 图标 | `Image` / `Video` / `Music` / `FileText` / `Box` | — |

#### A3.3 挂载点筛选（v4 新增）

- 来源：URL `?mount_id=xxx` 同步
- 单选（v4 决策：单选更简单，避免 mount_id 数组化）
- 全部 = 不筛选
- 默认挂载点标记 ⭐

#### A3.4 标签筛选（Phase 2 占位）

```
🏷 标签筛选将在 Phase 2
   接入标签系统后实现
```

灰色斜体 `text-xs text-muted-foreground/50 italic p-2`

---

### A4. WorkbenchArea 模块主视图（assets-module-view）— v4 重新定义

#### A4.1 关键变化（vs v3）

| v3 问题 | v4 解决方案 |
|---------|-------------|
| 主区域顶部「存储目录管理」大卡片网格 | **删除** → 挂载点管理只在 Sidebar 资源 Tab 出现 |
| 卡片 h-40 非等比 | 1:1 `aspect-square` 卡片 |
| 无 hover overlay | hover 显示操作按钮组 + 降暗缩略图 |
| 无 AIGC 徽标 | 右上角蓝色 `bg-primary/20 text-primary` 徽标 |
| 搜索/筛选/排序未接入 | 全部接入 ModuleToolbar + URL 同步 |
| 响应式 5 档断点不匹配 | 对齐 5/4/3/2/1（v3 实际已 5 档，v4 明确文档） |

#### A4.2 AssetsModuleView 内部结构

```
AssetsModuleView
├── ModuleToolbar (h-10, 40px, flex-shrink-0, border-b)
│   ├── SearchInput (w-64, placeholder "搜索资产...")
│   ├── TypeDropdown (图标 + tooltip "类型筛选")
│   ├── SortDropdown (图标 + 当前排序)
│   ├── ViewToggle (⊞ 网格 / ▤ 列表)
│   ├── ScanButton / StopScanButton (动态)
│   ├── RefreshButton (⟳)
│   └── SelectionModeButton (进入批量选择, v4 新增入口)
└── GalleryArea (flex-1, overflow-y-auto)
    ├── ScanProgressBanner (扫描中显示)
    ├── AssetGrid (1:1 卡片) / AssetList (表格)
    ├── EmptyState (3 种：未挂载/无匹配/首次访问)
    ├── LoadingSkeleton (10 张)
    ├── ErrorState (重试按钮)
    ├── LoadMoreTrigger (触底加载)
    ├── BatchToolbar (选择模式 fixed bottom)
    └── Lightbox (全屏遮罩, z-100)
```

#### A4.3 ModuleToolbar 布局（v4 紧凑）

```
┌──────────────────────────────────────────────────────────────────────┐
│ 🔍 [搜索资产...  ] [📷 类型 ▼] [📅 日期 ▼] [⊞ ▤] [📁 扫描] [🔄] [☐] │  ← h-10
└──────────────────────────────────────────────────────────────────────┘
   ↑ w-64          ↑ 32×32   ↑ 32×32     ↑ 32×32  ↑ 32×32    ↑ 32×32  ↑ 32×32
```

**v4 紧凑改进**：
- 所有按钮 32×32px（v3 部分 28×28）
- 搜索框 w-64（256px）
- 按钮间 gap-1
- 文字标签 hover 时显示，正常状态仅图标 + tooltip

#### A4.4 1:1 卡片规范

```
┌──────────────────┐
│ ⭐ AIGC          │  ← 右上徽标，10px 字号，px-1.5 py-0.5
│                  │
│   [1:1 缩略图]   │  ← aspect-square, object-cover, bg-muted
│                  │
│  ┌──────────────┐│  ← hover overlay: bg-black/50 opacity-0→100
│  │★ ⓘ 🗑 📋      ││     200ms transition
│  └──────────────┘│
├──────────────────┤
│ gen_04.png.truncate│  ← text-sm
│ 图片 · 2.3 MB    │  ← text-xs text-muted-foreground
└──────────────────┘
```

| 元素 | Tailwind |
|------|----------|
| 卡片背景 | `bg-card` |
| 卡片边框 | `border border-border hover:border-primary/50` |
| 缩略图区 | `aspect-square bg-muted overflow-hidden` |
| 文件名 | `text-sm text-foreground/80 truncate` |
| 类型/大小 | `text-xs text-muted-foreground` |
| hover overlay | `bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity duration-200` |
| 操作按钮 | `text-white hover:text-primary` |
| AIGC 徽标 | `absolute top-2 right-2 px-1.5 py-0.5 text-[10px] bg-primary/20 text-primary rounded` |
| 卡片圆角 | `rounded-lg` |
| hover 缩放 | `group-hover:scale-[1.02] transition-transform duration-150` |

#### A4.5 卡片 → 列表 切换（v4 不变）

- 列表视图：表格行高 40px
- 切换按钮在 ViewToggle 中，点击平滑切换（淡入淡出 200ms）

#### A4.6 URL 同步契约（v4 强化）

| URL Param | 绑定 | 默认 |
|-----------|------|------|
| `?search=xxx` | 搜索框值 | 空 |
| `?file_type=image,video` | 类型多选 | 全部 |
| `?favorite_only=true` | 收藏过滤 | false |
| `?sort_by=date` | 排序字段 | `date` |
| `?sort_order=desc` | 排序方向 | `desc` |
| `?mount_id=xxx` | 挂载点过滤 | 全部 |
| `?view=grid\|list` | 视图模式 | `grid` |
| `?select=true` | 批量选择模式 | false |

**实现约束**：
- 页面加载时从 URL 初始化 `assetStore`
- 状态变化时 debounce 300ms 写回 URL
- 浏览器前进/后退按钮触发 `popstate` → 重读 URL

---

### A5. Lightbox 全屏预览（lightbox）— v4 重新定义

#### A5.1 触发与关闭

| 触发方式 | 行为 | 关联 |
|---------|------|------|
| 单击卡片 | 进入 Lightbox（focus 在预览区） | C6 |
| 双击卡片 | 进入 Lightbox（focus 在 MetadataSidebar） | C6 |
| 键盘 Enter（卡片 focus 时） | 进入 Lightbox | C6 + 键盘契约 |
| 卡片右键「查看详情」 | 进入 Lightbox | A9 |
| Esc 键 | 关闭 Lightbox，回到 Gallery | A8 |
| 顶部 [✕] 按钮 | 关闭 Lightbox | — |
| 背景遮罩点击 | 关闭 Lightbox | — |

#### A5.2 层级

- 容器：`fixed inset-0 z-[100] bg-background/95 backdrop-blur-sm`
- 覆盖：ActivityBar、Sidebar、WorkbenchTabBar、StatusBar
- 不覆盖：Tauri 窗口标题栏（OS 控件）

#### A5.3 布局（图片类型，v4 增强）

```
┌──────────────────────────────────────────────────────────────────────────┐
│ ✕                                                                        │
│ ┌────────────────────────────────────┐ ┌─────────────────────────────────┐│
│ │ ← 上一张   gen_04.png  1024×1024   │ │ [属性] [标签] [历史]            ││
│ │              2.3MB · 3/856  下一张→ │ ├─────────────────────────────────┤│
│ │                                    │ │ 文件信息                       ││
│ │   ┌──────────────────────┐         │ │ 名称: gen_04.png              ││
│ │   │                      │         │ │ 目录: /Wallpapers/            ││
│ │   │                      │         │ │ 尺寸: 1024 × 1024             ││
│ │   │   [大图预览]           │         │ │ 大小: 2.3 MB                  ││
│ │   │                      │         │ │ 格式: PNG                     ││
│ │   │                      │         │ │ ...                           ││
│ │   │                      │         │ │                              ││
│ │   └──────────────────────┘         │ │ AIGC 生成信息                  ││
│ │                                    │ │ ...                           ││
│ │ [⬇ 下载] [📋 复制Prompt] [★ 收藏]  │ │                              ││
│ │                                    │ │ 标签                          ││
│ │ ── 缩略图导航 ──                  │ │ 角色 · 写实 · 人物             ││
│ │ [□][□][■][□][□][□][□][□][□]    │ │ [+ 添加标签]                  ││
│ │                                   │ │                               ││
│ │  ← 滚轮翻页 →                    │ │       [复制 Prompt] [导出 PNG] ││
│ └────────────────────────────────────┘ └─────────────────────────────────┘│
└──────────────────────────────────────────────────────────────────────────┘
```

#### A5.4 4 种媒体类型（v4 不变）

- 图片：object-contain，缩放/拖拽
- 视频：HTML5 video controls（play/pause/seek/volume）
- 音频：HTML5 audio + 大波形图（Phase 3）→ 当前仅展示播放器
- 3D：占位 + 文件格式图标（Phase 3 缩略图）

#### A5.5 键盘快捷键（v4 完整）

| 按键 | 行为 |
|------|------|
| `←` | 上一张 |
| `→` | 下一张 |
| `Esc` | 关闭 Lightbox |
| `Space` | 视频播放/暂停 |
| `F` | 切换收藏 |
| `D` | 下载（v4 新增） |
| `Del` | 删除（带确认弹窗，v4 新增） |
| `Tab` | 焦点循环：预览区 → MetadataSidebar Tab → 操作按钮 → 缩略图 |
| `Home` | 跳到第 1 张 |
| `End` | 跳到最后 1 张 |

#### A5.6 底部缩略图导航（v4 增强）

- 高度 64px
- 水平滚动
- 当前 `ring-2 ring-primary`
- 缩略图 40×40px
- 滚动到当前时自动居中

---

### A6. MetadataSidebar（metadata-sidebar）— v4 重新定义

#### A6.1 3 个 Tab

| Tab | 内容 | Phase |
|-----|------|:-----:|
| **属性** | 技术元数据 + AIGC 元数据 + Prompt + Workflow | 1 |
| **标签** | chips + 添加入口 | 1 |
| **历史** | Phase 2 占位 | 2 |

#### A6.2 属性 Tab 结构

```
┌─────────────────────────────────┐
│ 技术元数据                       │
│ ─────────────────────────────   │
│ 文件名:    gen_04.png           │
│ 目录:      /Wallpapers/         │
│ 尺寸:      1024 × 1024          │
│ 大小:      2.3 MB               │
│ 格式:      PNG                  │
│ 创建:      2026-07-06 18:32:45  │
│ SHA256:    a1b2c3d4e5f6... 📋  │
│                                 │
│ ─────────────────────────────   │
│ AIGC 生成信息                   │
│ ─────────────────────────────   │
│ 来源: ComfyUI                   │
│ 模型: sd_xl_base_1.0            │
│                                 │
│ Prompt:                         │
│ ┌─────────────────────────────┐ │
│ │ a girl with flowers...     │ │  ← max-h-24, overflow-y-auto
│ │                       [📋] │ │
│ └─────────────────────────────┘ │
│                                 │
│ Negative Prompt:                │
│ ┌─────────────────────────────┐ │
│ │ blurry, low quality...     │ │
│ └─────────────────────────────┘ │
│                                 │
│ ┌──────┬──────┐                │
│ │Steps │ 20   │                │
│ │Sampler│ Euler│                │
│ │CFG  │ 7.0  │                │
│ │Seed │ 384729104 │            │
│ └──────┴──────┘                │
│                                 │
│ ▸ Workflow JSON（可折叠）       │
│   ┌──────────────────────────┐  │
│   │ { "last_node_id": 123,  │  │
│   │   "nodes": [...] }       │  │
│   └──────────────────────────┘  │
│                                 │
│ ─────────────────────────────   │
│ 标签                             │
│ ─────────────────────────────   │
│ 角色 · 写实 · 人物              │
│ [+ 添加标签]                    │
└─────────────────────────────────┘
```

#### A6.3 视频/音频/3D 字段差异

| 字段 | 图片 | 视频 | 音频 | 3D |
|------|:----:|:----:|:----:|:--:|
| 时长 | — | ✅ MM:SS | ✅ MM:SS | — |
| 编码 | — | ✅ h264 | ✅ mp3 | — |
| 分辨率 | — | ✅ 1920×1080 | — | — |
| FPS | — | ✅ 30 | — | — |
| 采样率 | — | — | ✅ 44100 Hz | — |
| 比特率 | — | — | ✅ 320 kbps | — |
| 格式版本 | — | — | — | ✅ GLB 2.0 |
| 多边形 | — | — | — | ✅ 12,000（Phase 2） |

#### A6.4 v4 增强

- AIGC 区域可折叠（点击「AIGC 生成信息」标题）
- Workflow JSON 默认折叠，点击展开
- Prompt 框：超 4 行显示滚动条
- 每个字段旁 hover 显示复制图标

---

### A7. 响应式契约（严格遵守 module-integration.md §7）

#### A7.1 三档断点（v4 不变）

| 断点 | 屏幕宽度 | 设备 | 行为 |
|------|---------|------|------|
| `xs` | < 640px | 移动端 | MobileShell：stack 模式 |
| `sm` | 640-1023px | 平板 | 紧凑模式：Sidebar 折叠为图标，资源 Tab 全屏模态 |
| `md+` | ≥ 1024px | 桌面 | 标准 Workbench 完整布局 |

#### A7.2 Grid 列数（v4 与 §7 对齐）

| 断点 | 列数 | 单卡宽度（1280px 视口） |
|------|------|------------------------|
| xs (< 640) | 2 | ~160px |
| sm (640-1023) | 3 | ~213px |
| md (1024-1279) | 4 | ~256px |
| lg (1280-1535) | 5 | ~256px |
| xl (≥ 1536) | 5 | ~307px（与 §7.2「紧凑」一致，不额外加列） |

**v4 修正**：v3 原型曾用 `xl:grid-cols-6`，v4 改为 `xl:grid-cols-5`（对齐 §7 紧凑条款，避免大屏过密）

#### A7.3 紧凑模式（默认 md+ 也遵守）

- 工具栏按钮：图标 + tooltip 优先
- 列表行高：≤ 40px
- 卡片内边距：≤ 12px
- 表格行高：≤ 36px
- 字号：12-14px（caption / body），16px+ 仅限标题

---

### A8. 键盘交互树（v4 完整）

| 按键 | 上下文 | 行为 |
|------|--------|------|
| `Cmd/Ctrl + F` | 任何位置 | 聚焦 ModuleToolbar 搜索框 |
| `Cmd/Ctrl + A` | Gallery focus | 全选当前可见资产（进入选择模式） |
| `Esc` | Lightbox 打开 | 关闭 Lightbox |
| `Esc` | 批量选择模式 | 退出选择模式 |
| `Esc` | 模态打开 | 关闭模态（添加/编辑/删除对话框） |
| `←` | Lightbox 打开 | 上一张 |
| `→` | Lightbox 打开 | 下一张 |
| `Space` | Lightbox 视频 focus | 播放/暂停 |
| `F` | Lightbox 打开 | 切换收藏 |
| `D` | Lightbox 打开 | 下载当前 |
| `Del` | Lightbox 打开 | 删除当前（带确认） |
| `Tab` | 任何位置 | 焦点循环（按 DOM 顺序） |
| `↑ / ↓` | AssetList focus | 上下导航列表行 |
| `Enter` | AssetCard focus | 打开 Lightbox |
| `Space` | AssetCard focus | 切换选中（批量模式） |
| `Shift + Space` | AssetCard focus | 范围选中（批量模式） |
| `1 / 2 / 3` | Sidebar 资源 Tab 打开 | 切换挂载点 1/2/3 选中状态 |
| `Cmd/Ctrl + R` | 任何位置 | 刷新当前模块 |

**实现约束**：
- 焦点环可见：`focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2`
- 快捷键提示：在 tooltip 中显示（hover 按钮时）

---

### A9. 右键菜单树（v4 完整）

#### A9.1 卡片右键（v4 新增）

```
┌──────────────────┐
│ ⭐ 收藏 / 取消收藏 │
│ ─────────────── │
│ ⓘ 查看详情       │
│ ─────────────── │
│ 🏷 添加标签...    │
│ ─────────────── │
│ 🗑 删除          │
│ ─────────────── │
│ 📋 复制文件名    │
│ 🔗 复制 SHA256   │
│ 🤖 复制 Prompt  │  ← 仅 AIGC 资产显示
│ ─────────────── │
│ 📂 在资源管理器打开 │
└──────────────────┘
```

#### A9.2 列表行右键

- 同 A9.1（卡片右键）

#### A9.3 Sidebar 资源项右键

- 见 A2.4

#### A9.4 Lightbox 预览区右键

```
┌──────────────────┐
│ 📋 复制图片       │  ← 图片类型
│ 🔗 复制文件路径   │
│ 📂 在资源管理器打开 │
│ ─────────────── │
│ ⭐ 收藏 / 取消收藏 │
│ 🗑 删除          │
└──────────────────┘
```

---

### A10. 状态变化汇总表

> 11 个状态名 × {触发条件 / 线框图差异 / 数据需求}。详细差异见各原型文件。

| # | 状态 | 触发条件 | 线框图差异 | 数据需求 |
|---|------|---------|-----------|---------|
| 1 | 默认有资产 | Gallery 有数据 | 卡片网格 + ModuleToolbar | `assets.length > 0` |
| 2 | 加载中 | 初次加载/筛选切换 | 10 张骨架卡 + 工具栏骨架 | `loading=true` |
| 3 | 空数据（无资产） | 0 个资产 | EmptyState + 「添加资产目录」CTA | `assets.length === 0 && mounts.length > 0` |
| 4 | 空数据（未挂载） | 无挂载点 | EmptyState + 「添加资产目录」CTA（更突出） | `mounts.length === 0` |
| 5 | 空匹配结果 | 筛选后无数据 | EmptyState + 「清除筛选」CTA | `assets.length === 0 && filtersSet` |
| 6 | 错误 | API 失败 | ErrorState + 重试按钮 + 错误详情 | `error != null` |
| 7 | 扫描中 | 任一挂载点扫描中 | ScanProgressBanner + Gallery 显示已有资产 + 工具栏 [停止] | `scanningMountIds.size > 0` |
| 8 | 扫描完成 | 扫描刚完成 | Toast 通知 + Gallery 自动刷新 | `scan:completed` 事件 |
| 9 | 扫描错误 | 扫描失败 | 黄色横幅 + 错误文件列表 + 重试 | `scan:error` 事件 |
| 10 | 批量选择 | `?select=true` 或用户点击 | BatchToolbar + 卡片 checkbox + 序号 | `selectedIds.size > 0` |
| 11 | Lightbox | 卡片被点击 | 全屏遮罩 + 预览区 + MetadataSidebar | `lightboxAssetId != null` |

**数据需求字段说明**：
- `assets` — 资产列表
- `mounts` — 挂载点列表
- `filtersSet` — 是否有任意筛选条件
- `selectedIds` — 批量选择 ID 集合
- `lightboxAssetId` — 当前 Lightbox 显示的资产 ID
- `scanningMountIds` — 正在扫描的挂载点 ID 集合

---

### A11. Drag & Drop 树（Phase 2 占位）

| 场景 | Phase | 行为 |
|------|:-----:|------|
| 卡片拖拽到其他模块 | 2 | 跨模块资产传递（如 → 标签系统打标） |
| 挂载点排序 | 2 | Sidebar 内拖动改变 order 字段 |
| 资产拖拽到 Lightbox | 2 | 快速切换显示 |
| 资产拖拽到批量选择区 | 2 | 拖入即选中 |

**Phase 1**：禁用所有 DnD
**v4 范围**：仅声明占位结构，不实现

---

### A12. 降级与异常处理树

| 异常 | 降级行为 | 用户提示 |
|------|----------|----------|
| 缩略图加载失败 | 显示类型图标（Image/Video/Audio/Box） | 卡片右下角红色圆点 hover tooltip「缩略图加载失败」 |
| 元数据加载失败 | 重试按钮 + 「重试」文字 | ErrorState 嵌入 MetadataSidebar 顶部 |
| SSE 断连 | 自动重连（指数退避 1s/2s/4s/8s/最大 30s） | 顶部黄色横幅「SSE 连接中断，正在重连...」 |
| 离线模式（Tauri 不可用） | 禁用扫描按钮 + 灰化全部操作 | 「应用未就绪，请稍候」横幅 |
| API 404 资产不存在 | Lightbox 显示「资产已被删除」+ [关闭] 按钮 | Toast「资产不存在」 |
| API 500 错误 | ErrorState + 重试 + 复制诊断信息按钮 | Toast「操作失败」+ 复制错误码 |
| ffmpeg 缺失 | 视频/音频缩略图不生成，元数据提取失败 | 卡片正常入库 + 黄色 warning badge「缩略图不可用」 |
| 路径不存在（挂载点） | 扫描失败，标记挂载点为「错误」状态 | 红色「路径不可访问」文字 |

---

### A13. AIGC 识别交互

| 状态 | 卡片表现 | 详情面板 |
|------|----------|----------|
| 有 AIGC 元数据 | 右上角 AIGC 徽标（蓝色 `bg-primary/20`） | AIGC 生成信息展开（不折叠） |
| 无 AIGC 元数据 | 无徽标 | AIGC 区域显示「此文件不含 AIGC 元数据」灰色提示 |
| 部分 AIGC | 徽标 + tooltip「部分 AIGC 参数缺失」 | AIGC 区域显示「部分参数缺失」+ 列出缺失字段 |

**v4 增强**：
- AIGC 卡片 hover 徽标扩展为「SD XL · ComfyUI」文字
- Prompt 复制按钮：复制完整 prompt（含 Negative Prompt）
- Workflow JSON：点击展开后高亮 JSON 语法（仅展示，可折叠）
- 鼠标 hover「来源工具」字段显示「ComfyUI / SD WebUI / NovelAI / 其他」分类

---

### A14. 批量操作交互

#### A14.1 进入选择模式

| 入口 | 行为 |
|------|------|
| 工具栏 [☐] 按钮 | 立即进入选择模式，当前页资产全选 |
| 卡片长按（200ms） | 单卡进入选择模式 |
| 列表行 Cmd/Ctrl + 点击 | 单行选中 |
| 列表行 Shift + 点击 | 范围选中 |
| 键盘 Cmd/Ctrl + A | 当前可见资产全选 |

#### A14.2 选择模式 UI 变化

- BatchToolbar 出现：`fixed bottom-0 left-0 right-0 h-16 bg-card border-t z-40`
- 卡片左上角 checkbox 出现（normal 时隐藏）
- 选中卡片：checkbox + 序号 badge「1」「2」「3」
- ModuleToolbar 切换为：[☑ 全选] [✕ 取消]  已选 8 项  [⊞ ▤] [🔄]

#### A14.3 批量操作

| 操作 | 行为 | 关联 Spec |
|------|------|----------|
| 批量删除 | 弹出 BatchDeleteDialog（显示选中列表 + 确认） | C10 |
| 批量打标 | 弹出 TagSelectorDialog（Phase 2） | C10 + 06-tag-system |
| 批量收藏 | 标记所有选中为收藏 | C9 |
| 批量取消收藏 | 同上反向 | C9 |
| 批量下载 | 打包为 zip 下载（Phase 2） | — |

#### A14.4 退出选择模式

- BatchToolbar [✕ 取消] 按钮
- 键盘 Esc
- 切换模块 Tab

---

### A15. C8 搜索筛选交互

#### A15.1 搜索框（ModuleToolbar 内）

| 行为 | 关联 |
|------|------|
| 输入文字 | 300ms 防抖 → 触发 API 请求 |
| 显示清除按钮 | 输入框有内容时右侧显示 [✕] |
| 点击清除 | 立即清空，恢复全部资产 |
| 搜索目标 | file_name + prompt + file_path（SQL LIKE） |
| URL 同步 | `?search=xxx` |
| 关键词长度 | ≤ 200 字符（C8 I1） |

#### A15.2 类型多选

- ModuleToolbar 内 TypeDropdown（多选下拉）
- Sidebar 筛选 Tab 内 TypeFilter（多选 checkbox）
- 双向同步：URL `?file_type=image,video`
- 全部取消 = 不过滤（v4 决策）

#### A15.3 收藏过滤

- ModuleToolbar 内 [⭐] toggle 按钮
- Sidebar 筛选 Tab 内 [⭐ 仅收藏] checkbox
- URL `?favorite_only=true`

#### A15.4 排序

| 选项 | sort_by | sort_order |
|------|---------|-----------|
| 名称 A-Z | name | asc |
| 名称 Z-A | name | desc |
| 日期最新优先 | date | desc |
| 日期最旧优先 | date | asc |
| 大小最大优先 | size | desc |
| 大小最小优先 | size | asc |
| 类型 | type | asc |

- ModuleToolbar 内 SortDropdown
- URL `?sort_by=xxx&sort_order=asc|desc`

#### A15.5 挂载点过滤

- Sidebar 筛选 Tab 内「挂载点」单选组
- URL `?mount_id=xxx`
- 默认 = 不过滤

#### A15.6 URL 同步规则

- 页面加载：从 URL 初始化 `assetStore.filters`
- 状态变化：debounce 300ms 写回 URL（不写 selection / lightbox / scroll）
- 浏览器前进/后退：popstate 事件触发重读
- 分享 URL：新标签页打开相同筛选条件

---

## 4. 状态变化汇总表（详见 §3 A10）

> 见 A10 节。共 11 个状态名，是 v4 各原型文件 §状态变化 章节的索引。

---

## 5. 优先级矩阵

| 优先级 | 项 | 关联原型 |
|:-----:|------|---------|
| **P0** | 移除主区域「存储目录管理」大卡片 | assets-module-view v4 |
| **P0** | 卡片 1:1 比例 + hover overlay + AIGC 徽标 | assets-module-view v4 |
| **P0** | 接入 SearchBar / FilterBar / SortSelector | assets-module-view v4 |
| **P0** | URL 同步 8 个 query param | assets-module-view v4 |
| **P0** | Sidebar 资源 Tab 紧凑列表 | sidebar-explorer v4 |
| **P0** | 03 默认挂载点 badge + 删除按钮隐藏 | default-mount-states v4 |
| **P0** | 响应式 5/4/3/2/1 列对齐 | responsive-breakpoints v4 |
| **P0** | 工具栏 32×32px 紧凑按钮 | assets-module-view v4 |
| **P1** | BatchToolbar 入口 + 批量选择模式 | batch-states v4 |
| **P1** | ScanProgressBanner 扫描进度可视化 | scan-states v4 |
| **P1** | 键盘快捷键完整树 | keyboard-shortcuts v4 |
| **P1** | 右键菜单完整树 | context-menus v4 |
| **P1** | 9 种空状态分类 | empty-states v4 |
| **P1** | Lightbox 底部缩略图导航 | lightbox v4 |
| **P2** | AIGC Prompt 复制 + Workflow 高亮 | metadata-sidebar v4 |
| **P2** | DnD 拖拽支持 | （Phase 2 占位） |

---

## 6. 决策日志

| 日期 | 决策 | 变更理由 |
|------|------|----------|
| 2026-07-10 | Q1 答案：Sidebar 资源 Tab | 用户反馈 v3 主区域顶部大卡片重复 |
| 2026-07-10 | Q2 答案：折叠后 6 列 | 与 10-app-shell §4.5 ResizeHandle 一致 |
| 2026-07-10 | Q3 答案：Lightbox 遮罩覆盖 | v3 原型已确认 |
| 2026-07-10 | Q4 答案：⭐ 徽标 + 列表顶部 + 删除隐藏 | 03-default-asset-mount D3 双重保护 |
| 2026-07-10 | Q5 答案：是 | C8 I3 Invariant |
| 2026-07-10 | Q6 答案：全屏模态 | sm 模式无空间展示 |
| 2026-07-10 | Q7 答案：stack | 核心模块不可隐藏 |

---

## 7. 关联文档

- 02-asset-management proposal → `docs/specs/changes/02-asset-management/proposal.md`
- 02-asset-management ui-ux-gap-analysis → `docs/specs/changes/02-asset-management/reports/ui-ux-gap-analysis.md`
- 03-default-asset-mount spec → `docs/specs/changes/03-default-asset-mount/spec.md`
- 模块接入标准 → `docs/standards/module-integration.md` §7
- 模块文档（权威）→ `docs/modules/01-asset-management.md` §12
- v4 原型文件 → `docs/specs/changes/02-asset-management/prototypes/`

---

## 8. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-10 | 初始版本 v1.0 — 15 个交互区 + 7 个决策 + 11 个状态 + 优先级矩阵 |
