---
layer: fact
---

# 应用外壳 — 设计提示词 v2.0

> **变更摘要**: 全面升级为翡翠绿色彩体系（#22C55E primary），ActivityBar 扩展至 8 模块图标，Sidebar 变为双 Tab（资源浏览器/筛选器），BottomPanel 纳入 Workbench 骨架，对齐 `aigc-desktop-ui.design/pages/workbench.html` 视觉规范。

## 引用的 HTML 文件

| 角色 | 文件 | `<title>` | 用途 |
|------|------|-----------|------|
| 主页面 | `workbench.html` | 工作台 — AIGC Media Hub | IDE Workbench 主视图 — TitleBar/ActivityBar/Sidebar/Center/RightPanel/BottomPanel/StatusBar 七区域 |
| 辅助 | `sidebar-states.html` | 侧栏状态 — AIGC Media Hub | Sidebar 折叠/展开/双 Tab 切换状态集 |
| 辅助 | `split-screen.html` | 分屏拖拽 — AIGC Media Hub | 四向分屏布局 — 拖拽分割线、递归 SplitNode |
| 辅助 | `command-palette.html` | 命令面板 — AIGC Media Hub | 全局命令面板 — 模糊搜索、键盘导航、最近命令 |

---

## 页面描述

AIGC Media Hub **IDE Workbench 桌面主视图** — VS Code/Trae 风格的多模块工作台容器。布局由 **8 个持久区域** 构成：TitleBar（h-11）→ ActivityBar（w-12）→ Sidebar（w-64）→ Center（TabBar + 内容区）→ RightPanel（w-96）→ BottomPanel（h-48）→ StatusBar（h-7）。支持 Sidebar 双 Tab 切换（资源浏览器/筛选器）、模块 TabBar 多 Tab 并排、四向分屏拖拽、面板折叠和 3 档响应式断点。Shell 类型 `ide-workbench`，面板间以 `1px solid --aigc-border` 分隔，遵循 8px 基础网格。

---

## 布局 ASCII 图

```
┌──────────────────────────────────────────────────────────┐
│  TitleBar  h-11  bg-card  border-b                       │
├───┬─────────┬──────────────────────────┬────────┬────────┤
│ A │ Sidebar │                          │ Right  │        │
│ c │  w-64   │       CenterArea         │ Panel  │        │
│ t │ bg-     │   ┌───────────────────┐  │  w-96  │        │
│ B │ sidebar │   │ TabBar h-9        │  │ bg-    │        │
│ a │ 双Tab   │   │ "资产管理"|"模型"  │  │ card   │        │
│ r │ (浏览/  │   ├───────────────────┤  │ 属性   │        │
│   │ 筛选)   │   │                   │  │ 标签   │        │
│ w │         │   │  模块内容区       │  │        │        │
│ 12│         │   │  flex-1           │  │        │        │
│   │         │   │  (可四向分屏)     │  │        │        │
│   │         │   └───────────────────┘  │        │        │
├───┴─────────┴──────────────────────────┴────────┴────────┤
│  BottomPanel  h-48  bg-card  border-t  (日志|问题|任务)   │
├──────────────────────────────────────────────────────────┤
│  StatusBar  h-7  bg-card  border-t  (●已连接 | v0.9.0)   │
└──────────────────────────────────────────────────────────┘
```

### 8 区域明细

| 区域 | 尺寸 | 背景 | 职责 |
|------|------|------|------|
| **TitleBar** | `h-11` (44px) | `bg-card` | App 标题 "AIGC Media Hub" + cmd-k 搜索入口，`border-b border-border` |
| **ActivityBar** | `w-12` (48px) | `bg-card` | 8 模块图标 + 底部 Settings + `border-r border-border` |
| **Sidebar** | `w-64` (256px) | `bg-sidebar` | 标题栏 + 双 Tab（资源浏览器 / 筛选器）+ 树形目录/筛选面板，`border-r border-border`，宽度可拖拽调整 200–400px |
| **TabBar** | `h-9` (36px) | `bg-muted` | 模块 Tab 并排（icon + label + x）+ 新建按钮，active: `bg-background` + `border-t-2 border-primary` |
| **CenterArea** | `flex-1` | `bg-background` | 模块内容渲染区，支持多 Tab + SplitRoot 递归分屏树，空态居中提示 |
| **RightPanel** | `w-96` (384px) | `bg-card` | 属性面板 + 标签云，`border-l border-border`，空态 "未选择资产" |
| **BottomPanel** | `h-48` (192px) | `bg-card` | 3 Tab（日志/问题{n}/任务队列{n}）+ 折叠按钮，`border-t border-border`，高度可拖拽 120–600px |
| **StatusBar** | `h-7` (28px) | `bg-card` | 左侧连接状态 green-dot + 挂载点数，居中版本号，右侧 UTF-8 / Ln/Col，`border-t border-border` |

---

## 核心组件清单

### 一阶布局组件

| 组件 | Props | 视觉参照 |
|------|-------|---------|
| `DesktopShell` | `children` | `h-screen flex flex-col overflow-hidden bg-background text-foreground font-sans antialiased` |
| `TitleBar` | — | `h-11 shrink-0 flex items-center px-4 gap-3 bg-card border-b border-border` |
| `ActivityBar` | — | `w-12 shrink-0 flex flex-col items-center py-1.5 gap-0.5 bg-card border-r border-border` |
| `Sidebar` | — | `w-64 shrink-0 flex flex-col bg-sidebar border-r border-border`（可拖拽 resize 200–400px） |
| `WorkbenchTabBar` | — | `h-9 shrink-0 flex items-end bg-muted` |
| `CenterArea` | — | `flex-1 flex flex-col min-w-0 min-h-0 bg-background` |
| `RightPanel` | — | `w-96 shrink-0 flex flex-col bg-card border-l border-border` |
| `BottomPanel` | — | `shrink-0 flex flex-col bg-card border-t border-border`（可拖拽 resize 120–600px） |
| `StatusBar` | — | `h-7 shrink-0 flex items-center px-3 text-[11px] bg-card border-t border-border` |

### ActivityBar 组件（含变体）

| 组件/变体 | 渲染条件 | 视觉参照 |
|-----------|---------|---------|
| `ActivityBarIcon` — **default** | `activeModuleId !== icon.id` | `w-12 h-12 flex items-center justify-center text-muted-foreground transition-colors duration-150` |
| `ActivityBarIcon` — **hover** | `:hover` | `bg-[rgba(255,255,255,0.04)]`（--aigc-hover） |
| `ActivityBarIcon` — **active** | `activeModuleId === icon.id` | `text-primary bg-[rgba(255,255,255,0.04)]` + 左侧 `absolute left-0 top-2 bottom-2 w-0.5 rounded-r bg-primary` |
| `ActivityBarDivider` | 固定渲染（settings 上方） | `w-8 my-1 h-px bg-border` |
| `ActivityBarBottom` | Settings 图标 | 最后一个按钮，使用 `flex-1` 推至底部 |

### Sidebar 组件（含变体）

| 组件/变体 | 视觉参照 |
|-----------|---------|
| `SidebarHeader` | `h-9 shrink-0 flex items-center justify-between px-3 border-b border-border-subtle`，标题 `text-xs font-semibold uppercase tracking-wider text-muted-foreground` |
| `SidebarTabButton` — **active** | `flex-1 h-8 text-xs font-medium text-foreground border-b border-primary` |
| `SidebarTabButton` — **inactive** | `flex-1 h-8 text-xs text-muted-foreground`，hover: `text-foreground` |
| `SidebarContent` | `flex-1 overflow-y-auto min-h-0 py-1` |
| `TreeView` | 递归渲染文件夹节点：展开态 `chevron-down` + `text-foreground`，折叠态 `chevron-right` + `text-sidebar-foreground`，文件节点缩进，hover: `bg-[rgba(255,255,255,0.04)]` |
| `FilterPanel` | checkbox 列表（6 种文件类型：图片/视频/音频/文档/其他/AIGC），primary accent 色 |
| `ResizeHandle` — **垂直** | `w-1 h-full cursor-col-resize bg-border hover:bg-primary transition-colors duration-150` |

### TabBar 组件（含变体）

| 组件/变体 | 视觉参照 |
|-----------|---------|
| `Tab` — **active** | `h-9 flex items-center gap-1.5 px-3 text-xs text-foreground bg-background border-t-2 border-primary` |
| `Tab` — **inactive** | `h-9 flex items-center gap-1.5 px-3 text-xs text-muted-foreground border-t-2 border-transparent` |
| `Tab` — **hover** | inactive → hover → `text-foreground`，x 按钮显示 `bg-[rgba(255,255,255,0.04)]` |
| `TabCloseButton` | `ml-1 p-0.5 rounded text-muted-foreground hover:bg-[rgba(255,255,255,0.04)]` |
| `NewTabButton` | `h-9 w-9 flex items-center justify-center text-muted-foreground hover:bg-[rgba(255,255,255,0.04)]` |

### CenterArea 空态组件（含变体）

| 变体 | 视觉参照 |
|------|---------|
| **空 Tab** | 居中：`w-16 h-16 rounded-xl bg-muted border border-border flex items-center justify-center` 内含 `file-search` 图标 + 下方 `text-sm text-muted-foreground` "选择一个文件开始浏览" + `text-xs text-border-strong` 提示 |
| **模块加载失败** | `alert-triangle` 红色图标 + `text-sm text-foreground` "模块加载失败: {msg}" + "重试"/"关闭" 按钮 |

### RightPanel 组件（含变体）

| 变体 | 视觉参照 |
|------|---------|
| **选中资产** | Header `h-9 flex items-center justify-between px-3 border-b border-border-subtle`，内容区 `p-3`：文件图标 + 名称 + `PropertyTable`（key-value）+ `TagCloud`（primary-muted 标签） |
| **空态** | 居中 `file-search` 图标 + `text-sm text-muted-foreground` "未选择资产" |

### BottomPanel 组件（含变体）

| 组件/变体 | 视觉参照 |
|-----------|---------|
| `BottomTabHeader` | `h-9 shrink-0 flex items-center justify-between px-3 border-b border-border-subtle` |
| `BottomTab` — **active** | `text-xs font-medium text-foreground` |
| `BottomTab` — **inactive** | `text-xs text-muted-foreground` |
| `BottomTabBadge` — **error** | `ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] bg-[#EF4444] text-white` |
| `BottomTabBadge` — **info** | `ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] bg-[#3B82F6] text-white` |
| `CollapseButton` | `p-0.5 rounded text-muted-foreground hover:bg-[rgba(255,255,255,0.04)]`，chevron 图标旋转动画 |
| `LogView` | `font-mono text-xs`，每行：`text-muted-foreground` 时间戳 + colored dot + 级别标签 + `text-subtle-foreground` 消息 |
| `BottomResizeHandle` | `h-1 w-full cursor-row-resize bg-border hover:bg-primary transition-colors duration-150` |

### StatusBar 组件

| 子组件 | 视觉参照 |
|--------|---------|
| `ConnectionStatus` | `flex items-center gap-1.5`：green-dot `w-2 h-2 rounded-full bg-[#22C55E]` + `text-subtle-foreground` "已连接" + `text-border` 分隔符 + 挂载点数量 |
| `VersionDisplay` | 居中：`text-muted-foreground` "AIGC Media Hub v0.9.0" |
| `EncodingInfo` | 右侧：`text-subtle-foreground` "UTF-8" + `text-border` 分隔符 + "Ln 1, Col 1" |

### 拖拽分屏组件

| 组件 | 视觉参照 |
|------|---------|
| `SplitRoot` | `flex-1` 递归容器，根据 `SplitNode.type` 分发到 `LeafPane` / `SplitPane` |
| `LeafPane` | `flex-1 flex flex-col`，内含 per-leaf TabBar + active Tab content |
| `SplitPane` | `flex row` 或 `flex flex-col`，children 间以 `ResizeHandle` 分隔 |
| `DragGhost` | `opacity-0.85 rounded-md shadow-xl pointer-events-none`，`position: fixed` 跟随鼠标 |
| `DropOverlay` | Portal → `document.body`，`fixed inset-0 z-50`，`pointer-events: none` |
| `DropZone` — **中心合并** | `rgba(34,197,94,0.3)` 半透明绿覆盖 |
| `DropZone` — **边缘分屏** | `rgba(34,197,94,0.2)` 半透明蓝绿条 |
| `DropZone` — **拒绝** | `rgba(127,127,127,0.2)` 灰 + `cursor: not-allowed` |
| `ContextMenu` | Portal，`bg-popover border rounded-md shadow-popover min-w-40 py-1`，菜单项 `hover:bg-accent` |

---

## 色彩 & 排版引用

### CSS 变量体系

```css
/* Brand */
--aigc-primary: #22C55E;
--aigc-primary-foreground: #020617;
--aigc-primary-hover: #16A34A;
--aigc-primary-muted: rgba(34, 197, 94, 0.15);

/* Surface (3-tier depth) */
--aigc-background: #0B0E14;
--aigc-card: #11151C;
--aigc-elevated: #191E28;

/* Text */
--aigc-foreground: #E2E8F0;
--aigc-muted-foreground: #7C8495;
--aigc-subtle-foreground: #A0A8B8;

/* Borders */
--aigc-border: #1E2430;
--aigc-border-subtle: #161B24;
--aigc-border-strong: #2A3040;

/* Interactive */
--aigc-accent: #1A2030;
--aigc-hover: rgba(255, 255, 255, 0.04);
--aigc-input: #161B24;
--aigc-ring: #22C55E;

/* Sidebar */
--aigc-sidebar: #0F1218;
--aigc-sidebar-foreground: #7C8495;
--aigc-sidebar-accent: #1A2030;

/* Semantic */
--aigc-state-success: #22C55E;
--aigc-state-warning: #F59E0B;
--aigc-state-error: #EF4444;
--aigc-state-info: #3B82F6;

/* Popover */
--aigc-popover: #191E28;
--aigc-overlay: rgba(0, 0, 0, 0.6);

/* Radius */
--aigc-radius-sm: 4px;
--aigc-radius-md: 6px;
--aigc-radius-lg: 8px;
--aigc-radius-xl: 12px;

/* Shadow (only floating layers) */
--aigc-shadow-popover: 0 8px 30px rgba(0, 0, 0, 0.6);
```

### Tailwind Token 映射

| Tailwind Class | CSS Variable |
|---------------|-------------|
| `bg-background` | `--aigc-background` |
| `bg-card` | `--aigc-card` |
| `bg-sidebar` | `--aigc-sidebar` |
| `bg-muted` | `--aigc-muted` (#161B24) |
| `bg-accent` | `--aigc-accent` (#1A2030) |
| `text-primary` | `--aigc-primary` (#22C55E) |
| `text-foreground` | `--aigc-foreground` (#E2E8F0) |
| `text-muted-foreground` | `--aigc-muted-foreground` (#7C8495) |
| `border-border` | `--aigc-border` (#1E2430) |
| `border-primary` | `--aigc-primary` (#22C55E) |

### 排版

| 属性 | 值 |
|------|-----|
| UI 字体 | `Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` |
| 代码字体 | `'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace` |
| 基础字号 | `font-sans` 14px（body/text-sm），13px（text-xs），12px（caption），11px（StatusBar） |
| 等宽字号 | `font-mono` 12px（日志/代码） |
| 字重 | `font-medium`（标题/active Tab），`font-semibold`（面板标题 uppercase） |
| 行高 | `h-5` ~ `h-9`（列表项/按钮/Tab），紧凑优先 |

---

## 5 种交互状态

### 1. 默认态 (Default)

- **TitleBar**: CPU 图标（`bg-primary` 圆角块）+ "AIGC Media Hub" + cmd-k 搜索框（`bg-muted`）
- **ActivityBar**: 资产管理图标 active（`text-primary` + 左侧 2px primary 竖条），其余 7 图标 `text-muted-foreground`
- **Sidebar**: 标题 "资产管理" + "资源浏览器" Tab active（`text-foreground` + `border-b border-primary`），树形目录展开至 D:\素材库
- **TabBar**: "资产管理" + "模型管理" 两个 Tab，"资产管理" active（`bg-background` + `border-t-2 border-primary`）
- **CenterArea**: 空态占位（方格图标 + "选择一个文件开始浏览"）
- **RightPanel**: 空态占位（"未选择资产"）
- **BottomPanel**: "日志" Tab active，显示 6 条日志条目（INFO/WARN/ERR 各色 dot）
- **StatusBar**: green-dot "已连接" + "3 个挂载点" + 居中 "v0.9.0"

### 2. 悬停态 (Hover)

| 目标 | 行为 | 时长 |
|------|------|------|
| ActivityBar 非激活图标 | `text-muted-foreground` → `bg-[rgba(255,255,255,0.04)]`，颜色不变 | `duration-150` |
| Sidebar 树节点 | `bg-transparent` → `bg-[rgba(255,255,255,0.04)]` | `duration-150` |
| TabBar inactive Tab | `text-muted-foreground` → `text-foreground`，关闭按钮可见 | `duration-150` |
| Tab 关闭 x 按钮 | 默认隐藏 → hover Tab 后显示，hover x 按钮 `bg-[rgba(255,255,255,0.04)]` | `duration-150` |
| ResizeHandle | `bg-border` → `bg-primary` | `duration-150` |
| RightPanel 按钮 | `text-muted-foreground` → `bg-[rgba(255,255,255,0.04)]` | `duration-150` |
| BottomPanel 日志条目 | `bg-transparent` → `bg-[rgba(255,255,255,0.04)]` | `duration-150` |
| ContextMenu 菜单项 | `bg-transparent` → `bg-accent` | `duration-150` |
| 树节点拖拽源 | `bg-accent` + 1px dashed border | 即时 |

### 3. 激活态 (Active / Selected)

| 目标 | 视觉 |
|------|------|
| ActivityBar 当前模块 | `text-primary` + `bg-[rgba(255,255,255,0.04)]` + 左侧 `w-0.5 bg-primary` 竖条 |
| TabBar active Tab | `bg-background` + `text-foreground` + `border-t-2 border-primary`（底部无 border，与内容区融合） |
| Sidebar active Tab | `text-foreground` + `border-b border-primary` |
| 树节点 selected | `bg-accent` + `text-foreground` |
| BottomPanel active Tab | `text-foreground`（无下划线，靠内容区分） |
| RightPanel 属性 key | `text-muted-foreground`，value: `text-foreground` |

### 4. 空态 (Empty)

| 区域 | 视觉 |
|------|------|
| CenterArea（无 Tab） | 居中：`w-16 h-16 rounded-xl bg-muted border border-border` 内含 `file-search` 图标 + 下方 `text-sm text-muted-foreground` "选择一个文件开始浏览" + `text-xs text-border-strong` "从左侧资源浏览器中选择文件或文件夹" |
| RightPanel（未选中） | 居中：`w-16 h-16 rounded-xl bg-muted border border-border` 内含 `file-search` 图标 + `text-sm text-muted-foreground` "未选择资产" |
| BottomPanel（日志空） | 居中：`text-xs text-muted-foreground` "暂无日志记录" |
| Sidebar（目录空） | 树节点显示 `folder-open` 图标 + `text-sidebar-foreground` "空文件夹" |
| TabBar（无 Tab） | `NewTabButton` 仅显示 "新建 Tab" tooltip |
| WelcomePanel（首次启动） | 整个 CenterArea 渲染欢迎页：快捷入口卡片 + 最近文件列表 |

### 5. 错误/降级态 (Error / Degraded)

| 场景 | 视觉 |
|------|------|
| **后端不可达** | StatusBar red-dot（`bg-[#EF4444]`）+ `text-subtle-foreground` "离线"，CenterArea 显示 "服务不可用" 回退 UI 卡片 |
| **模块加载失败** | Tab 标题 `text-[#EF4444]` + `alert-triangle` 图标，CenterArea 显示 "模块加载失败: {error.message}" + "重试"（`bg-primary text-primary-foreground`）+ "关闭" 按钮 |
| **拖拽被拒绝** | DropZone 灰色 `rgba(127,127,127,0.2)` + `cursor: not-allowed`，dragend 不执行分屏，Tab 回到原位 |
| **ResizeHandle 边界** | 拖拽到 min/max 自动 clamp，Handle 不再移动，光标不变 |
| **Sidebar 折叠** | `w-0 opacity-0 overflow-hidden`，`transition-all duration-200` |
| **BottomPanel 折叠** | 仅保留 `h-9` Tab header，chevron 旋转 180°，CenterArea 自动扩展 |
| **响应式降级** | Tablet（640-1023px）：Sidebar 缩为 48px 图标模式，RightPanel 隐藏，禁用分屏；Mobile（<640px）：全屏页面栈，所有 ResizeHandle 隐藏 |

---

## 特殊交互视觉

### 侧边栏 Tab 内容切换

```
SidebarHeader "资产管理" + chevron
├── [资源浏览器] active  ← border-b border-primary
└── [筛选器]    inactive ← text-muted-foreground

资源浏览器内容:
  D:\素材库 (展开)
    ├── 项目A (展开)
    │   ├── 风景素材
    │   └── 人物素材
    ├── 视频片段
    └── 音频素材
  E:\Downloads (折叠)

筛选器内容:
  ☑ 图片 (42)
  ☑ 视频 (8)
  ☐ 音频 (3)
  ☐ 文档 (12)
  ☐ 其他 (5)
  ☑ AIGC (156)
```

### 面板分隔纪律

- 所有相邻面板间使用 `1px solid --aigc-border`（非 margin/padding 分隔）
- ActivityBar ↔ Sidebar：`border-r border-border`
- Sidebar ↔ Center：`border-r border-border`
- Center ↔ RightPanel：`border-l border-border`
- TopArea ↔ BottomPanel：`border-t border-border`
- BottomPanel ↔ StatusBar：`border-t border-border`

### 滚动条样式

```css
::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: --aigc-border-strong; border-radius: 4px; }
::-webkit-scrollbar-thumb:hover { background: --aigc-muted-foreground; }
```
