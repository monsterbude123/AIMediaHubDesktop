# 10-app-shell — Workbench App Shell / UI Framework

> **Change**: `10-app-shell`  
> **阶段**: spec  
> **依赖**: `00-base-prepare` ✅、`01-scaffold-foundation` ✅  
> **前置阻塞**: `02-asset-management` 必须等待本 change 完成后再嵌入  
> **技术栈**: React 19 + TypeScript + Tailwind CSS 4 + shadcn/ui + Zustand + React Router  
> **目标**: 建立 VS Code / Trae 风格的盒型 Workbench 布局，作为所有业务模块（资产、AI 服务、任务、标签、插件）的统一容器，并向后兼容现有 `TitleBar` / `Sidebar` / `StatusBar` 的命名与职责。

---

## 1. 变更范围与 Non-Goals

### 1.1 In-Scope（本 change 必须实现）

| # | 范围项 | 说明 |
|---|--------|------|
| 1 | ActivityBar（左侧可收起图标栏） | 48px 固定图标栏，点击展开/收起对应模块的 Sidebar 抽屉 |
| 2 | Sidebar 抽屉（左侧详情面板） | 默认 260px，可拖拽调整宽度；内部支持多 Tab（Explorer / Search / Filter） |
| 3 | WorkbenchTabBar（中间顶部 Tab 栏） | 展示当前打开的模块/页面 Tab，支持关闭、切换、右键菜单 |
| 4 | WorkbenchArea（中间功能区域） | 多模块 Tab 可同时打开，支持上下左右四向分屏 |
| 5 | RightPanel（右侧辅助抽屉，可选） | 为 Lightbox / 属性 / 标签预留扩展位，Phase 1 可先实现占位壳 |
| 6 | BottomPanel（底部可折叠面板） | 可拖拽高度，内部预留日志/终端/输出/问题/队列 Tab |
| 7 | Tab 拖拽与 nine-zone 落点 | 原生 HTML5 DnD + 几何计算，落点分中心、左、右、上、下、四角 |
| 8 | 响应式与移动端降级 | 桌面完整 Workbench；平板自动折叠 Sidebar；移动端汉堡菜单 + 全屏页面栈 |
| 9 | Zustand Store 拆分 | 新增 `layoutStore` 扩展、`workbenchStore`、`panelStore`、`moduleRegistryStore` |
| 10 | 模块注册协议 | 定义模块 manifest，供 `02-asset-management` 等模块接入 |

### 1.2 Out of Scope（本 change 明确排除）

| # | 排除项 | 原因 / 处理方 |
|---|--------|---------------|
| 1 | 具体业务模块内容（资产扫描、AI 服务、任务队列、标签树） | 由各模块 change（02/04/05/06）实现，本 change 仅提供容器与注册协议 |
| 2 | Monaco Editor / xterm.js 等重型编辑器 | 终端/日志仅预留 Panel 与占位组件，具体实现由 05-task-queue / 08-mvp-integration 决定 |
| 3 | 多窗口/多显示器支持 | Phase 2 评估，Tauri 多窗口非 MVP 需求 |
| 4 | 自定义窗口框架（Traffic Light / Windows 三键） | Tauri 默认窗口控件已够用；如后续需要，单独 change |
| 5 | 全局命令面板 / 快捷键完整映射 | 命令面板可复用现有实现；快捷键作为后续增强 |
| 6 | 插件 UI 贡献点的完整生命周期 | 插件注册表已存在（01），本 change 只消费 `ui_contributions.sidebar_menu` 和 `entry` 组件 |
| 7 | 业务数据的 SSE / API 调用 | 保持使用 `@shared/api-client` 与 `events.ts`，本 change 不涉及后端新增 API |

---

## 2. 已知现状

读取仓库时的实际状态（`2026-07-06`）：

| 文件 | 当前状态 | 本 change 处理方式 |
|------|----------|------------------|
| `src/App.tsx` | 使用 `AppShell` 包裹 9 个路由页面 | 保留路由入口；`AppShell` 内部改为 Workbench 布局；建议增加路由重定向 `/assets` → `/workbench?module=assets` |
| `src/components/layout/AppShell.tsx` | 当前为合法 TSX（简单 TitleBar + Sidebar + Outlet + StatusBar） | 用户反馈曾出现 Markdown 异常；若实施前仍发现异常内容，必须先作为 **blocker** 修复后再继续 |
| `src/components/layout/Sidebar.tsx` | 左侧固定 256px 导航栏，含固定菜单 + 插件菜单 | 职责改为 **Sidebar 抽屉容器**；导航入口迁移到 ActivityBar；插件菜单通过 `moduleRegistryStore` 动态注册 |
| `src/components/layout/TitleBar.tsx` | 顶部应用标题 + 路由 Tab 导航 | 职责改为 **全局应用标题 + 全局控制（搜索、命令面板入口）+ 窗口按钮占位**；路由/模块页签迁移到 `WorkbenchTabBar` |
| `src/components/layout/StatusBar.tsx` | 底部状态栏（就绪指示 + 版本） | 复用并扩展，增加连接状态、资产计数、任务队列、模型选择等上下文信息 |
| `src/shared/stores/layoutStore.ts` | 已存在（01） | 扩展字段：Sidebar 宽度/折叠、BottomPanel 高度/展开、RightPanel 宽度、移动端断点 |

> **注意**：本 change 不删除上述组件，而是重新定义其职责，保证现有引用（`App.tsx`、`main.tsx`）在短期内仍可编译，降低重构风险。

---

## 3. 去重报告（30% 规则）

| 对比对象 | 重叠度 | 判定 |
|----------|--------|------|
| vs `00-base-prepare` | 5%（仅项目初始化与基础 CSS 变量） | 新建 |
| vs `01-scaffold-foundation` | 25%（目录结构、shadcn/ui 组件、部分 layoutStore 字段） | 新建（布局模型从「单页路由」变为「Workbench 盒型」） |
| vs `02-asset-management` | 10%（AssetsPage 将作为第一个被嵌入的模块） | 候选（正常模块边界：02 消费本 change 的容器） |
| vs `03-default-asset-mount` | 0% | 新建 |
| vs `04-ai-services` | 0% | 新建 |
| vs `05-task-queue` | 5%（BottomPanel 预留队列/日志 Tab） | 候选（05 消费 BottomPanel 占位） |
| vs `06-tag-system` | 0% | 新建 |
| vs `07-diagnostic-feedback` | 0% | 新建 |

**结论**：核心需求（VS Code 式盒型布局、ActivityBar + Sidebar + 多 Tab + 拖拽分屏 + BottomPanel）与现有 change 无实质重叠，直接新建 `10-app-shell`。与 `02`/`05` 的交叉点属于正常「容器 ↔ 模块」消费关系，通过模块注册协议解耦。

---

## 4. 参考文档继承与裁剪

### 4.1 与 `AIGCMediaHubAlpah/docs/prototypes/app-layout.md` 的继承 / 裁剪

| 继承项 | 说明 |
|--------|------|
| 左侧可折叠导航栏 | 保留「可展开/收起」的左侧区域概念，但升级为 **ActivityBar + Sidebar 抽屉** 两层结构 |
| 底部 AIGC 操作栏 | 保留底部固定区域概念，但升级为 **可折叠、可拖拽高度、多 Tab 的 BottomPanel** |
| 移动端汉堡菜单 | 保留 `<768px` 隐藏导航、使用汉堡菜单的降级策略 |
| 暗色主题与工业风格 | 保留深色背景、紧凑面板、Lucide 图标 |

| 裁剪项 | 说明 |
|--------|------|
| 左侧导航仅作路由切换 | 改为 ActivityBar 触发模块级 Sidebar + 打开模块 Tab |
| 顶部「各页面自定义 TopBar」 | 改为 Workbench 统一的 `WorkbenchTabBar` + 模块内部 `Toolbar`；避免每个页面重复画标题 |
| 简单单页内容区 | 改为可多开、可分屏的 `WorkbenchArea` |
| 底部固定高度的 AIGC 栏 | 改为可折叠、可切换 Tab 的 BottomPanel，给日志/终端/队列预留空间 |

### 4.2 与 `docs/references/REASONIX/layout-revamp/design.md` 的继承 / 裁剪

| 继承项 | 说明 |
|--------|------|
| TitleBar 作为全局顶栏 | 保留 TitleBar 位于最顶部，但 AIGC Media Hub 不需要 Reasonix 的「7 种模式切换」，改为应用标题 + 全局搜索/命令面板入口 |
| 左侧 TaskPanel 概念 | 迁移为 **按模块组织的 Sidebar 抽屉**（资产模块展示 MountTree/Filter，AI 服务模块展示端点列表） |
| 中心 Editor + Tab 机制 | 迁移为 **WorkbenchArea**：每个模块是一个 Tab，支持拖拽到上下左右分屏 |
| RightPanel 右侧辅助面板 | 保留右侧 260px 辅助面板，作为 Lightbox 元数据 / 标签 / 属性的扩展位 |
| BottomPanel 可折叠底部面板 | 完整保留：日志/终端/输出/问题/队列 Tab |
| 状态管理 5 Store 拆分思想 | 保留「按职责拆 Store」原则，具体 Store 名称根据 AIGC Media Hub 场景调整 |
| DOM 缓存与 Tab 切换优化思想 | 保留后台 Tab 可 `display:none` 或 `content-visibility` 缓存，但具体实现由模块决定 |

| 裁剪项 | 说明 |
|--------|------|
| AgentChat / Builder 面板 | AIGC Media Hub 当前阶段不需要代码编辑器内的 Agent Chat，Agent 能力通过插件/任务模块接入 |
| Monaco / xterm.js 编辑器 | 明确不引入；终端/日志仅预留 Panel 与占位组件 |
| LSP / 诊断问题 / Git 集成 | 不属于 AIGC Media Hub MVP 范围，BottomPanel 的「问题」Tab 先作为占位 |
| Wails 绑定 / Go 后端 | 项目使用 Tauri v2 + Rust Axum，前端通过 HTTP/SSE 通信；本 change 为纯前端布局 |
| 会话缓存（Session Cache）与 TaskPanel 的会话树 | 替换为模块级 Tab 与分屏模型 |

---

## 5. 与 VS Code / Trae 布局的对比

| 区域 | VS Code | Trae IDE | AIGC Media Hub（本 change） |
|------|---------|----------|----------------------------|
| 左侧 | ActivityBar + Explorer/Search/SCM 等 Sidebar | 对话任务列表 + 文件 | **ActivityBar** 显示模块图标；点击展开对应模块的 **Sidebar 抽屉** |
| 中上 | 文件 Tab 栏 | 文件/对话 Tab 栏 | **WorkbenchTabBar** 显示打开的模块 Tab，支持关闭/右键/拖拽 |
| 中心 | 编辑器（主体） | Chat (左) + Editor (右) | **WorkbenchArea** 渲染模块内容；支持上下左右分屏 |
| 右侧 | 辅助面板（Outline、Copilot 等） | 文件树 / 检查器 / Skills | **RightPanel** 预留：Lightbox 元数据、标签、属性（Phase 1 可占位） |
| 底部 | Terminal / Output / Problems / Debug Console | Terminal / Output | **BottomPanel**：日志、终端、输出、问题、队列 |
| 顶部 | Title Bar + Menu Bar | Title Bar + 模式切换 | **TitleBar** 应用标题 + 全局搜索 + 命令面板入口 |
| 底部栏 | Status Bar | Status Bar | **StatusBar** 复用扩展：连接状态、资产数、任务队列、模型 |
| 核心隐喻 | 文件编辑器 | AI 编码助手 | **AIGC 创作工作台**：资产、AI 服务、任务、标签一体化 |
| AI 集成 | Copilot 扩展 | 原生 Chat | 通过任务队列 + 插件机制原生集成，Agent 能力后续由插件提供 |

---

## 6. 关键架构组件树

```
App.tsx
└── AppShell (Workbench 容器)
    ├── TitleBar                # 应用标题 + 全局搜索/命令面板 + 窗口按钮占位
    ├── WorkbenchLayout
    │   ├── ActivityBar         # 模块图标栏，48px，可点击切换 Sidebar
    │   ├── Sidebar             # 左侧详情抽屉容器
    │   │   ├── SidebarHeader   # 模块标题 + 折叠按钮
    │   │   ├── SidebarTabBar   # Explorer / Search / Filter 等内 Tab
    │   │   └── SidebarContent  # 模块注册的 Sidebar 组件（如 MountTree / TypeFilter）
    │   ├── ResizeHandle (V)    # 调整 Sidebar 宽度
    │   ├── CenterArea
    │   │   ├── WorkbenchTabBar # 中间顶部模块 Tab 栏
    │   │   ├── WorkbenchArea   # 多 Tab / 分屏区域
    │   │   │   └── SplitRoot   # 递归分屏节点：Leaf 或 Split(row/column)
    │   │   │       ├── TabPane # 单组 Tab 容器
    │   │   │       │   ├── TabItem[]
    │   │   │       │   └── ModuleViewRenderer # 根据 moduleId 渲染对应模块主视图
    │   │   │       └── ResizeHandle (H/V) # 分屏分隔线
    │   │   └── EmptyState / WelcomePanel # 无 Tab 时展示
    │   ├── RightPanel (可选)    # 右侧辅助抽屉
    │   │   ├── RightPanelTabBar
    │   │   └── RightPanelContent
    │   └── ResizeHandle (V)    # 调整 RightPanel 宽度
    ├── BottomPanel
    │   ├── BottomPanelTabBar   # 日志/终端/输出/问题/队列
    │   ├── BottomPanelContent  # 占位组件（日志/终端/输出/问题/队列）
    │   └── ResizeHandle (H)     # 调整 BottomPanel 高度
    └── StatusBar               # 连接状态、资产数、任务队列、模型、版本
```

| 组件 | 职责 | 备注 |
|------|------|------|
| `AppShell` | Workbench 顶层容器，组合所有布局分区 | 复用现有文件名，内部重写 |
| `TitleBar` | 全局应用标题、全局搜索、命令面板入口、窗口按钮占位 | 不再承担路由导航 |
| `ActivityBar` | 展示模块图标，响应点击展开/收起 Sidebar | 48px 宽，活动模块高亮 |
| `Sidebar` | 左侧详情抽屉容器，宽度可拖拽 | 复用现有文件名，职责改为容器 |
| `SidebarHeader` | 显示当前模块名称 + 关闭/折叠按钮 | — |
| `SidebarTabBar` | Sidebar 内部 Tab 切换（如 Explorer / Search / Filter） | 模块可注册自己的 Sidebar Tab |
| `WorkbenchTabBar` | 中间顶部模块 Tab 栏，支持关闭、右键、新建、切换 | 不是路由导航 |
| `WorkbenchArea` | 中心功能区域，渲染分屏后的 Tab 组 | 核心交互区 |
| `SplitRoot` | 递归分屏布局：叶子节点（Leaf）或 Split（row/column） | 支持上下左右四向分屏 |
| `TabPane` | 一组 Tab 的容器，包含 TabItem 列表和 ModuleViewRenderer | 一个 leaf 可含多个 Tab |
| `ModuleViewRenderer` | 根据 `moduleId` 从 `moduleRegistryStore` 查找并渲染模块主视图 | 模块接入点 |
| `RightPanel` | 右侧辅助抽屉，可折叠/可拖拽宽度 | Phase 1 可占位 |
| `BottomPanel` | 底部可折叠面板，多 Tab | 预留日志/终端/输出/问题/队列 |
| `ResizeHandle` | 可拖拽的分隔线（H/V） | 复用原生 mouse/touch 事件 |
| `StatusBar` | 底部状态信息 | 复用现有文件名，扩展字段 |
| `MobileShell` | 移动端布局：汉堡菜单 + 全屏页面栈 | 响应式切换 |

---

## 7. 状态管理方案（Zustand Store 拆分）

依据 ADR-020「按职责拆分 Store，避免交叉重渲染」，本 change 引入/扩展以下 Store：

### 7.1 `layoutStore`（扩展）

```typescript
interface LayoutState {
  sidebarWidth: number;        // 默认 260, min 200, max 400
  sidebarCollapsed: boolean;   // ActivityBar 是否收起 Sidebar
  rightPanelWidth: number;     // 默认 260, min 200, max 400
  rightPanelOpen: boolean;
  bottomPanelHeight: number;   // 默认 200, min 120, max 600
  bottomPanelOpen: boolean;
  isMobile: boolean;           // < 768px
  isTablet: boolean;           // 768px ~ 1024px
  setSidebarWidth: (w: number) => void;
  toggleSidebar: () => void;
  // ...
}
```

### 7.2 `workbenchStore`（新增）

```typescript
type Tab = {
  id: string;                 // 全局唯一，如 tab-assets-001
  moduleId: string;           // 对应 moduleRegistry 中的模块
  title: string;              // 模块名或自定义标题
  icon: string;               // Lucide 图标名称
  data?: unknown;             // 模块私有 payload（如 assetId）
  dirty?: boolean;            // 是否未保存（后续扩展）
};

type LeafNode = {
  type: 'leaf';
  id: string;
  tabs: Tab[];
  activeTabId: string | null;
};

type SplitNode = LeafNode | {
  type: 'split';
  id: string;
  direction: 'row' | 'column';
  children: SplitNode[];
  sizes: number[];            // 百分比，和为 100
};

interface WorkbenchState {
  root: SplitNode;
  activeLeafId: string | null;
  openModule: (moduleId: string, data?: unknown) => void;
  closeTab: (tabId: string) => void;
  closeOtherTabs: (tabId: string) => void;
  closeTabsToRight: (tabId: string) => void;
  moveTab: (tabId: string, targetLeafId: string, index?: number) => void;
  splitTab: (tabId: string, zone: DropZone) => void;
  setActiveTab: (leafId: string, tabId: string) => void;
}
```

### 7.3 `panelStore`（新增）

```typescript
interface PanelState {
  activeSidebarTabByModule: Record<string, string>; // moduleId -> sidebarTabId
  activeBottomPanelTab: 'logs' | 'terminal' | 'output' | 'problems' | 'queue';
  activeRightPanelTab: 'metadata' | 'properties' | 'tags';
  setActiveSidebarTab: (moduleId: string, tabId: string) => void;
  // ...
}
```

### 7.4 `moduleRegistryStore`（新增 / 扩展 pluginStore）

```typescript
interface SidebarTabDef {
  id: string;
  label: string;
  icon: string;
  component: React.ComponentType;
}

interface ModuleDef {
  id: string;
  name: string;
  icon: string;                               // Lucide 图标名
  order?: number;
  component: React.ComponentType;             // 主视图组件
  sidebarTabs?: SidebarTabDef[];              // 模块的 Sidebar Tab 组
  rightPanelComponent?: React.ComponentType;    // 右侧辅助面板组件
}

interface ModuleRegistryState {
  modules: Map<string, ModuleDef>;
  registerModule: (module: ModuleDef) => void;
  unregisterModule: (id: string) => void;
}
```

### 7.5 Store 拆分原则

| Store | 职责 | 避免的问题 |
|-------|------|-----------|
| `layoutStore` | 纯几何状态（宽度/高度/折叠/响应式） | 避免拖拽 ResizeHandle 触发全树重渲染 |
| `workbenchStore` | Tab 打开/关闭/移动/分屏 | 避免面板折叠/展开影响 Tab 状态 |
| `panelStore` | 各面板当前 Tab 状态 | 避免 Sidebar 内 Tab 切换触发 WorkbenchArea 重渲染 |
| `moduleRegistryStore` | 模块注册表 | 避免模块列表变化影响布局几何状态 |

---

## 8. 模块注册与 `02-asset-management` 嵌入方式

### 8.1 模块注册协议（伪代码）

```typescript
// src/modules/asset/index.ts
import { registerModule } from '@/stores/moduleRegistryStore';
import { AssetsModuleView } from './AssetsModuleView';
import { AssetSidebarExplorer } from './AssetSidebarExplorer';
import { AssetSidebarFilter } from './AssetSidebarFilter';

registerModule({
  id: 'assets',
  name: '资产管理',
  icon: 'Package',
  order: 10,
  component: AssetsModuleView,         // 对应原 AssetsPage 中间 Gallery 区域
  sidebarTabs: [
    { id: 'explorer', label: '资源', icon: 'FolderOpen', component: AssetSidebarExplorer },
    { id: 'filter',   label: '筛选', icon: 'Filter',     component: AssetSidebarFilter },
  ],
});
```

### 8.2 与 `02-asset-management` 的协调

| 原 `02-asset-management` 元素 | 在 Workbench 中的映射 | 说明 |
|------------------------------|----------------------|------|
| `AssetsPage`（独立路由页面） | `AssetsModuleView`（Workbench 中可打开的 Tab/模块） | 不再作为独立路由页面，而是 Workbench 中的一个模块 |
| `AssetSidebar`（MountTree / TypeFilter） | Sidebar 抽屉中的 `sidebarTabs` | 点击 ActivityBar「资产」图标后，Sidebar 显示 Explorer / Filter |
| `Gallery`（资产网格/列表） | `ModuleViewRenderer` 渲染的 `AssetsModuleView` 主体 | 位于 Workbench 中心区域 |
| `Lightbox`（全屏预览） | 在 `AssetsModuleView` 内部以全屏遮罩打开 | 保持原有行为；`MetadataSidebar` 在 Lightbox 中保持右侧抽屉 |
| `AssetTopBar`（页面标题 + 搜索 + 全局操作） | 拆分为：Workbench 的 `WorkbenchTabBar`（标题） + `AssetsModuleView` 内部工具栏（搜索/扫描/上传） | 避免重复画页面标题栏 |
| `MetadataSidebar`（元数据） | **Phase 1**：在 Lightbox 中保持右侧 320px；**Phase 2**：可作为 Workbench `RightPanel` 的元数据 Tab | 不阻塞 Phase 1 |

### 8.3 实施顺序

1. **先完成 `10-app-shell`**：实现 ActivityBar、Sidebar、WorkbenchTabBar、WorkbenchArea、BottomPanel、StatusBar、拖拽框架、Store 拆分。
2. **再重构 `02-asset-management`**：将 `AssetsPage` 拆分为 `AssetsModuleView` + `AssetSidebarExplorer` / `AssetSidebarFilter`，并通过 `registerModule` 接入 Workbench。
3. **验证最小业务闭环**：`S1 → S5`（打开应用 → 添加挂载点 → 扫描 → 画廊 → Lightbox）在 Workbench 容器内完整跑通。

---

## 9. Tab 拖拽与分屏设计

### 9.1 拖拽目标（Nine-Zone）

每个 `TabPane` 作为落点容器，其可视区域按 3×3 划分为 9 个区域：

```
┌─────────┬─────────┬─────────┐
│ 左上    │   上    │  右上   │
│ 分屏    │  分屏   │  分屏   │
├─────────┼─────────┼─────────┤
│  左     │  中心   │   右    │
│  分屏   │  合并   │  分屏   │
├─────────┼─────────┼─────────┤
│ 左下    │   下    │  右下   │
│  分屏   │  分屏   │  分屏   │
└─────────┴─────────┴─────────┘
```

| 落点区域 | 行为 |
|----------|------|
| 中心（中间 3×3 中心格） | 将拖拽的 Tab 合并到目标 TabPane 的 Tab 列表末尾 |
| 上 / 下 / 左 / 右 | 在目标 TabPane 的对应方向新建分屏，拖拽 Tab 成为新 Leaf |
| 四角（左上/右上/左下/右下） | 按最近的主边分屏（如左上按「上」处理） |

### 9.2 拖拽实现方案

- **技术选型**：原生 HTML5 Drag and Drop API。
- **原因**：
  - 不需要第三方库即可完成 Tab 拖拽与几何落点计算；
  - 与 `react-dnd` / `dnd-kit` 相比，减少约 ~15KB 依赖；
  - Tauri 桌面环境对原生 DnD 支持良好。
- **限制**：原生 DnD 不提供拖拽过程中的实时坐标更新；通过 `dragover` 事件 + `throttle` 计算落点区域，并渲染高亮 overlay。
- **Ghost 方案**：使用 `setDragImage` 设置一个克隆的 Tab 元素（透明背景 + 投影），拖拽时显示半透明预览。

### 9.3 数据结构变更示例

```typescript
// 拖拽前：单 Leaf 含两个 Tab
{ type: 'leaf', id: 'L1', tabs: [T1, T2], activeTabId: T2.id }

// 将 T2 拖到右侧后：Split(row) 含两个 Leaf
{
  type: 'split',
  id: 'S1',
  direction: 'row',
  children: [
    { type: 'leaf', id: 'L1', tabs: [T1], activeTabId: T1.id },
    { type: 'leaf', id: 'L2', tabs: [T2], activeTabId: T2.id },
  ],
  sizes: [50, 50]
}
```

### 9.4 边界约束

- 最小分屏尺寸：每个 Leaf 宽度 ≥ 300px，高度 ≥ 200px；小于时禁止继续分屏。
- 单个 TabPane 内 Tab 数量无硬限制，但 DOM 缓存策略建议最多保留 3 个活跃/后台 Leaf（其余可卸载 DOM）。
- 拖拽自己的 Tab 到原容器中心：无操作。

---

## 10. 响应式与移动端降级

### 10.1 断点策略

| 断点 | 行为 |
|------|------|
| `≥ 1024px`（桌面） | 完整 Workbench：ActivityBar + Sidebar + WorkbenchArea + 可选 RightPanel + BottomPanel |
| `768px ~ 1023px`（平板） | Sidebar 自动折叠为 ActivityBar 模式；BottomPanel 可收起；RightPanel 自动关闭 |
| `< 768px`（移动端） | ActivityBar 隐藏；顶部显示汉堡菜单；模块切换为全屏页面栈；BottomPanel 收起 |

### 10.2 移动端页面栈

```
MobileShell
├── MobileTopBar（汉堡菜单 + 标题）
├── MobileMenuOverlay（从左侧滑出，覆盖全屏）
│   └── ModuleList（资产 / AI服务 / 任务 / 标签 / 插件）
└── MobilePageStack
    └── 当前打开的模块全屏页面
```

- 点击汉堡菜单 → 滑出模块列表。
- 选择模块 → 关闭菜单，将该模块以全屏形式渲染。
- 模块内部返回按钮 → 返回模块列表或关闭当前模块。
- 移动端不实现分屏与拖拽。

### 10.3 尺寸持久化

- Sidebar 宽度、BottomPanel 高度、RightPanel 宽度、折叠状态持久化到 `localStorage`（key 前缀：`amh.workbench.`）。
- 移动端状态不持久化，每次进入移动端使用默认全屏栈。

---

## 11. BDD Scenarios（≥ 5）

### Scenario 1: ActivityBar 展开/收起 Sidebar

```
Given 用户在桌面端，Workbench 已加载
And 当前没有打开任何模块
When 点击 ActivityBar 上的「资产」图标
Then Sidebar 从左侧展开，宽度 260px，显示资产模块的 Sidebar Tab 组（Explorer / Filter）
And ActivityBar 上的「资产」图标高亮
When 再次点击「资产」图标
Then Sidebar 收起，宽度变为 0（ActivityBar 保持 48px）
And 图标高亮消失
```

### Scenario 2: 打开模块为 Tab

```
Given 用户在桌面端，Workbench 已加载
And 当前没有打开的 Tab
When 点击 ActivityBar 上的「资产」图标
Then WorkbenchTabBar 出现「资产管理」Tab
And WorkbenchArea 渲染资产模块主视图（Gallery）
When 点击 ActivityBar 上的「AI服务」图标
Then WorkbenchTabBar 新增「AI服务」Tab
And 点击 Tab 可在两个模块之间切换
```

### Scenario 3: 拖拽 Tab 到右侧分屏

```
Given 用户已打开「资产」和「AI服务」两个 Tab
And 它们位于同一个 TabPane
When 拖拽「AI服务」Tab 到当前 TabPane 的右侧落点区域
Then WorkbenchArea 水平拆分为两个 TabPane
And 左侧保持「资产」Tab
And 右侧显示「AI服务」Tab
And 两个 Tab 可以独立关闭
```

### Scenario 4: 底部 Panel 展开与 Tab 切换

```
Given 用户在桌面端，BottomPanel 处于折叠状态
When 点击 StatusBar 左侧的展开按钮
Then BottomPanel 从底部展开，默认高度 200px
And 默认显示「日志」Tab
When 点击「队列」Tab
Then 面板内容切换为队列占位视图
When 点击面板右上角的折叠按钮
Then BottomPanel 收起，高度变为 0
```

### Scenario 5: 无 Tab 时的空状态

```
Given 用户刚打开应用，没有任何模块 Tab
When WorkbenchArea 渲染完成
Then 显示 WelcomePanel：
    - 标题：「欢迎来到 AIGC Media Hub」
    - 快捷入口：资产管理、AI服务、任务队列、标签
    - 最近打开（如有）
When 点击「资产管理」快捷入口
Then 打开资产模块 Tab，WelcomePanel 消失
```

### Scenario 6: 移动端降级

```
Given 视口宽度 < 768px
When Workbench 加载完成
Then ActivityBar 和 Sidebar 隐藏
And 顶部显示汉堡菜单 + 应用标题
When 点击汉堡菜单
Then 从左侧滑出模块列表
When 选择「资产」
Then 菜单关闭，全屏显示资产模块主视图
When 点击模块内返回按钮
Then 返回模块列表
```

---

## 12. Invariants（≥ 3）

### I1: Tab 唯一性

```typescript
∀ tab ∈ allTabs, tab.id 唯一
```
- 一个 Tab ID 只能出现一次；关闭后不可重复。

### I2: 每个 Leaf 有且仅有一个 Active Tab

```typescript
∀ leaf, leaf.tabs.length > 0 ⇒ leaf.activeTabId ∈ leaf.tabs.map(t => t.id)
∀ leaf, leaf.tabs.length === 0 ⇒ leaf.activeTabId === null
```
- 若 Leaf 中最后一个 Tab 被关闭，则该 Leaf 应从父 Split 中移除；若 root 变为空，则显示 WelcomePanel。

### I3: 面板尺寸受限于最小/最大边界

```typescript
sidebarWidth ∈ [200, 400]
rightPanelWidth ∈ [200, 400]
bottomPanelHeight ∈ [120, 600]
```
- ResizeHandle 拖拽时，任何计算出的尺寸必须 clamp 到边界内。

### I4: ActivityBar 高亮与当前模块一致

```typescript
ActivityBar 高亮的 moduleId = activeLeaf.activeTab.moduleId
```
- 当用户切换 Tab 时，ActivityBar 的高亮图标同步更新；若当前无 Tab，则无高亮。

### I5: 移动端禁用分屏与拖拽

```typescript
isMobile === true ⇒ splitRoot 只能是单个 Leaf，且禁用 DnD
```
- 移动端的 `workbenchStore.root` 始终为单 Leaf，拖拽事件被忽略。

---

## 13. E2E Scenarios（≥ 3）

### E2E-1: 资产模块嵌入工作区

```
1. 启动应用，Workbench 显示 WelcomePanel
2. 点击 ActivityBar「资产」图标
3. Sidebar 展开，显示 Explorer（MountTree）和 Filter（TypeFilter）
4. 点击「添加资产目录」→ 创建挂载点 → 扫描
5. 扫描完成后，WorkbenchArea 的 Gallery 显示资产卡片
6. 点击卡片 → Lightbox 打开，MetadataSidebar 显示元数据
```

### E2E-2: 多模块并行工作

```
1. 打开「资产」模块
2. 点击 ActivityBar「AI服务」→ 新增 AI 服务 Tab
3. 拖拽 AI 服务 Tab 到右侧 → 屏幕左右分屏
4. 在左侧资产模块中选中一个图片
5. 在右侧 AI 服务模块中提交一个图生图任务
6. 点击 BottomPanel 的「队列」Tab → 看到任务入队
7. 任务完成后，资产模块画廊自动刷新（通过事件总线）
```

### E2E-3: 响应式布局验证

```
1. 桌面端打开资产模块，Sidebar 宽度 260px
2. 将窗口宽度缩小到 900px
3. Sidebar 自动折叠，仅显示 ActivityBar
4. 继续缩小到 700px
5. 进入移动端模式：ActivityBar 隐藏，出现汉堡菜单
6. 点击汉堡菜单，选择「任务」→ 全屏显示任务模块
7. 将窗口恢复到 1200px
8. 回到桌面 Workbench，Sidebar 恢复为展开状态
```

---

## 14. AOP POST 自检（Schema QA）

| # | 检查项 | 状态 | 证据 |
|---|--------|:----:|------|
| 1 | 文档是否引用两个参考文档 | ✅ | §4 引用 `AIGCMediaHubAlpah/app-layout.md` 与 `REASONIX/layout-revamp/design.md` |
| 2 | 是否包含 VS Code / Trae 对比表 | ✅ | §5 对比表覆盖 9 个区域 |
| 3 | 组件树是否 ≥ 10 个组件 | ✅ | §6 列出 16 个组件及职责 |
| 4 | Zustand Store 拆分是否避免单 store 膨胀 | ✅ | §7 定义 4 个独立 Store |
| 5 | BDD Scenarios 是否 ≥ 5 | ✅ | §11 提供 6 个 BDD 场景 |
| 6 | Invariants 是否 ≥ 3 | ✅ | §12 提供 5 个 Invariants |
| 7 | E2E Scenarios 是否 ≥ 3 | ✅ | §13 提供 3 个 E2E 场景 |
| 8 | 是否明确 Out of Scope | ✅ | §1.2 列出 7 项明确排除 |
| 9 | 是否说明与 `02-asset-management` 嵌入方式 | ✅ | §8 详细说明映射关系与实施顺序 |
| 10 | 是否说明 ActivityBar / Sidebar / BottomPanel 行为 | ✅ | §1.1、§11 场景覆盖 |
| 11 | 是否支持拖拽 nine-zone 落点 | ✅ | §9 提供 3×3 落点图与行为表 |
| 12 | 是否包含响应式 / 移动端降级 | ✅ | §10 提供断点策略与移动端页面栈 |
| 13 | 是否明确不引入重型库 | ✅ | §9.2 说明原生 DnD 方案与原因 |
| 14 | 是否标注 AppShell 已知现状 | ✅ | §2 表格说明当前状态与处理 |
| 15 | prototypes 是否包含 5 段内容与 4+ 状态 | ✅ | `prototypes/workbench.md` 包含标题、价值主张、场景、线框图、交互表、状态表、移交清单 |

**自检结论**：✅ 15/15 通过。可以移交 implementer。
