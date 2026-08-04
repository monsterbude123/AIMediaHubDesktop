---
layer: fact
---

# 模块 10: Workbench App Shell

> **版本**: v3.0.0-alpha.22  
> **依赖**: `00-base-prepare` ✅、`01-scaffold-foundation` ✅  
> **被依赖**: `02-asset-management`、`04-ai-services`、`05-task-queue`、`01-02-tag-system`（所有后续业务模块）  
> **实施状态**: 🟢 已完成 + V10 Archived — **V10.3.7 6/6 维度硬门禁全 PASS**（2026-07-28），commit 7e818a5— 00-02-app-shell Implement 完成（258/258 测试通过，含原始 215 + 增量 38 + 5 跨 tab storage 边界，TSC 0 errors）。23 个组件 + 5 Store + 4 hooks + 3 类型文件 + 2 utils + 14 测试文件。26-ui-redesign 全局 UI 翻新：WelcomePage + BottomPanel 动态化 + TitleBar 按钮增强 + StatusBar 优化 + ActivityBar 图标导航。  

## §0 摘要

- **功能**: Workbench App Shell 框架（ActivityBar / Sidebar / TabBar / 分屏 / 响应式 / AppConfig 中心）
- **职责**: 统一所有模块的 UI 容器；ModuleConfigContribution 协议入口
- **状态**: 🟢 Accept 完成（4.70/5, 23 组件 + 5 Store + 4 hooks + 3 types + 2 utils, 215/216 tests pass, 0 TSC errors, 含 C11-C15 5 批增量）
- **DoD**: 215/216 tests pass + 0 TSC errors + 4 评审门禁 + 14/14 P0 闭环 + SystemSettingsPage

> **何时读**: 接入 Workbench 模块 / 实现分屏布局 / 接入系统设置
> **不读**: 写业务逻辑（业务模块通过 ModuleDef 注册，本模块不感知）| [返回 INDEX](../INDEX.md)
---

## 1. 职责边界

Workbench App Shell 是所有业务模块的统一容器框架。它将当前简化的 AppShell 布局升级为 VS Code/Trae 风格的盒型 Workbench，提供 ActivityBar → Sidebar → TabBar → WorkbenchArea → RightPanel / BottomPanel 的完整布局体系。

**做什么**:
- 提供 ActivityBar（48px 左侧图标栏）作为模块切换入口
- 提供 Sidebar 抽屉（可折叠、内部多 Tab、宽度可拖拽）
- 提供 WorkbenchTabBar（顶部 Tab 标签栏，支持拖拽/右键菜单/关闭）
- 提供 WorkbenchArea（多模块并行渲染，递归分屏支持）
- 提供 BottomPanel + RightPanel 辅助面板
- 提供模块注册协议（ModuleDef），供业务模块接入
- 支持原生 HTML5 DnD 九宫格拖拽分屏
- 支持响应式 3 断点（桌面/平板/移动）

**不做什么**:
- 不包含具体业务模块内容（资产扫描、AI 服务、任务队列等）
- 不包含 Monaco / xterm.js 等重型编辑器（终端/日志仅预留占位）
- 不包含多窗口/多显示器支持
- 不包含全局命令面板完整实现
- 不包含插件 UI 贡献点的完整生命周期

---

## 2. 设计模式

| 模式 | 场景 | 实现 |
|------|------|------|
| **注册表模式** | 模块注册与管理 | `moduleRegistryStore` (Map-based) |
| **组合模式** | 递归 SplitNode 树 | `SplitRoot` → `TabPane` 递归渲染 |
| **观察者模式** | Zustand selector 精确订阅 | 4 Store 独立，组件级订阅 |
| **策略模式** | 响应式 Shell 切换 | `DesktopShell` vs `MobileShell` |
| **门面模式** | ModuleViewRenderer 动态渲染 | `React.lazy` + `Suspense` + `ErrorBoundary` |

---

## 3. 目录结构

```
src/
├── shared/
│   ├── types/
│   │   ├── workbench.ts              # 6 大领域模型类型（ModuleDef, Tab, SplitNode, DropZone 等）
│   │   └── workbench-events.ts       # CustomEvent 类型定义
│   ├── stores/
│   │   ├── moduleRegistryStore.ts    # 模块注册表（Map<string, ModuleDef>）
│   │   ├── workbenchStore.ts         # Tab/分屏树/DnD（~625 行核心逻辑）
│   │   ├── layoutStore.ts            # 布局状态（扩展：响应式 + 面板几何）
│   │   └── panelStore.ts             # 面板内 Tab 状态
│   ├── hooks/
│   │   ├── useResponsive.ts          # 响应式断点监听（matchMedia + Zustand）
│   │   ├── useDragTab.ts             # Tab 拖拽逻辑封装
│   │   └── useWorkbenchShortcuts.ts  # Workbench 快捷键绑定
│   └── utils/
│       └── dropZone.ts               # 九宫格落点计算（computeDropZone + normalizeZone）
│
├── components/layout/
│   ├── AppShell.tsx                  # 入口：useResponsive + 条件渲染 DesktopShell/MobileShell
│   ├── DesktopShell.tsx              # 桌面 Workbench 完整布局
│   ├── MobileShell.tsx               # 移动端汉堡菜单 + 全屏页面栈
│   ├── ActivityBar.tsx               # 48px 模块图标栏
│   ├── Sidebar.tsx                   # 重构：抽屉容器（从导航栏 → Workbench Sidebar）
│   ├── SidebarHeader.tsx             # 模块名 + 折叠按钮
│   ├── SidebarTabBar.tsx             # Sidebar 内 Tab（Explorer/Filter 等）
│   ├── SidebarContent.tsx            # Sidebar Tab 内容渲染
│   ├── WorkbenchTabBar.tsx           # 工作区 Tab 标签栏（DnD + 右键 ContextMenu）
│   ├── WorkbenchArea.tsx             # WelcomePanel / SplitRoot 条件渲染
│   ├── WelcomePanel.tsx              # 无 Tab 时的欢迎页（快捷入口卡片）
│   ├── SplitRoot.tsx                 # 递归 SplitNode 树渲染
│   ├── TabPane.tsx                   # 单 Leaf 区域 + 本地 TabBar
│   ├── ModuleViewRenderer.tsx        # 模块视图动态渲染（React.lazy + Suspense + ErrorBoundary）
│   ├── DropZoneOverlay.tsx           # 拖拽落点九宫格覆盖层
│   ├── RightPanel.tsx                # 右侧辅助面板
│   ├── BottomPanel.tsx               # 底部面板容器
│   ├── BottomPanelTabBar.tsx         # 底部面板 Tab 栏
│   ├── BottomPanelContent.tsx        # 底部面板内容渲染
│   ├── ResizeHandle.tsx              # 可拖拽分隔条
│   ├── ContextMenu.tsx               # 右键菜单组件
│   ├── StatusBar.tsx                 # 扩展：面板展开按钮 + 状态信息
│   ├── TitleBar.tsx                  # 重构：搜索/命令面板入口
│   ├── index.ts                      # 统一导出
│   └── __tests__/                    # 14 测试文件
```

---

## 4. 模块接入标准

> 📘 **下游模块开发者必读**: [模块接入标准 v1.2](../standards/module-integration.md) 定义了业务模块如何接入 Workbench 的完整规范，包括：
> - **§1 接入等级**: A 级（完整接入）/ B 级（基础接入）/ C 级（占位接入）三级标准及升级路径
> - **§2 ModuleDef 注册规范**: 命名约定（kebab-case ID / ≤6 字中文名 / Lucide 图标）、组件懒加载要求、SidebarTab 规范
> - **§3 注册清单文件**: `src/shared/module-registry.tsx` 统一入口结构 + 添加新模块步骤
> - **§4 接入状态跟踪**: 全部 9 个模块的当前接入等级与状态
> - **§5 验证清单**: 10 项逐项检查清单（ActivityBar → TabPane → TSC → vitest → 状态泄漏）
> - **§6 禁止行为**: 5 条常见反模式及替代方案
>
> 所有新模块接入前必须阅读并遵循此标准。

### 4.5 响应式策略

| 断点 | ActivityBar | Sidebar | WorkbenchArea | RightPanel | BottomPanel | DnD | 分屏 |
|------|:----------:|:-------:|:------------:|:----------:|:-----------:|:---:|:----:|
| 桌面 (≥1024px) | 显示 | 可展开/折叠 | 完整 | 可选 | 可展开 | ✅ | ✅ |
| 平板 (768~1023px) | 显示 | 默认折叠 | 完整 | 关闭 | 可手动展开 | ✅ | ✅ |
| 移动 (<768px) | **隐藏** | 隐藏 | MobileShell | 隐藏 | 不可展开 | ❌ | ❌ |

实现: `useResponsive()` hook → `matchMedia` 监听 → `layoutStore.setResponsive(width)` → `AppShell` 条件渲染 `DesktopShell`/`MobileShell`。

---

## 5. 拖拽系统

### 5.1 九宫格落点算法

`src/shared/utils/dropZone.ts` 实现：
- `computeDropZone(clientX, clientY, rect)`: 将鼠标坐标映射到 3×3 九宫格 → 返回 `DropZone`（center/left/right/up/down + 四角）
- `normalizeZone(zone)`: 四角映射到主边（topLeft/topRight → up, bottomLeft/bottomRight → down）
- 边界拒绝: 目标宽度 < minWidth×2 且水平分屏 → denied

### 5.2 DnD 事件流

```
TabItem.onDragStart → setDragImage(ghost) + set draggingTab
TabPane.onDragOver [throttle 50ms] → computeDropZone → 更新 dropZoneOverlay
TabPane.onDrop → normalizeZone → splitTab / moveTab
TabItem.onDragEnd → 清除 ghost + draggingTab + dropZone
```

---

## 6. 关键技术决策

| 决策 | 选择 | 说明 |
|------|------|------|
| 拖拽方案 | 原生 HTML5 DnD | 零外部依赖，与 VS Code 实现思路一致 |
| 分屏模型 | 递归 SplitNode 树 | 天然支持任意嵌套分屏 |
| 状态管理 | Zustand v5 4 Store 隔离 | layout/workbench/panel/moduleRegistry 严格分离 |
| Zustand v5 兼容 | `useShallow` 包装 selector | v5 默认 equality 从 `===` 改为 `Object.is` |
| 响应式 | matchMedia + Zustand | 3 断点，跨断点触发 CustomEvent |
| 模块渲染 | React.lazy + Suspense + ErrorBoundary | 按需加载，错误隔离 |

---

## 7. 质量门禁

| 门禁 | 状态 |
|------|:----:|
| TSC 类型检查 | ✅ 0 errors |
| Vitest 组件测试 | ✅ 215/216 通过（1 预存失败） |
| 组件覆盖率 | 14 测试文件，覆盖全部 23 个组件 |
| ADR-008 行数约束 | ✅ 全部 ≤ 400 行（workbenchStore 除外，为核心逻辑 ~625 行） |

---

## 9. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | DOC SYNC #3：新增 §4「模块接入标准」引用（module-integration.md v1.2，2026-07-10 提炼至项目级），引导下游模块开发者按 A/B/C 三级标准接入 |
| 2026-07-06 | 初始版本：00-02-app-shell Implement 完成后模块文档创建（DOC SYNC #2） |
| 2026-07-07 | DOC SYNC #3（增量 C11/C12/C13）：新增 §11 AppConfig 中心 / §12 ModuleConfigContribution 协议 / §13 增量批次变更记录（2026-07-07） |

---

## 10. UI 设计规格

> 来源：`docs/prototypes/00-appshell.md`、`00-activitybar-states.md`、`02-module-placeholder.md`、`02-welcome-panel.md`  
> 本文节提炼原型中的设计决策，非原文搬运 ASCII 线框图。完整线框参见各原型文件。

### 10.1 AppShell 布局组件

**区域划分**：桌面 Workbench 采用盒式布局，7 个功能区域协同工作：

| 区域 | 尺寸/位置 | 职责 |
|------|----------|------|
| TitleBar | h-11 (44px)，顶部通栏 | 标签式模块导航（TabBar 风格），支持搜索/命令面板入口 |
| ActivityBar | w-12 (48px)，左侧极窄竖栏 | 5 个模块图标按钮 + 底部连接状态指示器，模块切换主入口 |
| Sidebar | w-64 (260px)，ActivityBar 右侧 | 导航菜单（固定项 + 动态插件菜单），可折叠，内部多 Tab 支持 |
| WorkbenchArea | flex-1，中央主区域 | `<Outlet />` 路由内容渲染区，含 TabBar + 分屏树 + WelcomePanel |
| RightPanel | 右侧辅助面板 | 可选展开，属性/详情面板 |
| BottomPanel | 底部面板 | 可展开，含日志/终端/输出等 Tab |
| StatusBar | h-7 (28px)，底部通栏 | 连接状态指示 + 版本信息 + 面板展开按钮 |

**组件树**（React Router 7 嵌套路由）：

```
<App> → <BrowserRouter> → <Routes>
  <Route element={<AppShell />}>          ← 布局壳
    <Route path="/" element={<HomePage />} />
    <Route path="/assets" element={<AssetsPage />} />
    <Route path="/ai-services" element={<AIServicesPage />} />
    <Route path="/tasks" element={<TasksPage />} />
    <Route path="/tags" element={<TagsPage />} />
    <Route path="/plugins" element={<PluginsPage />} />
  </Route>
</Routes>
```

**AppShell 内部布局结构**（`src/components/layout/AppShell.tsx`）：

```
<div className="flex flex-col h-screen">
  <TitleBar />
  <div className="flex flex-1 overflow-hidden">
    <ActivityBar />
    <Sidebar />
    <main className="flex-1 overflow-auto">
      <Outlet />
    </main>
  </div>
  <StatusBar />
</div>
```

**Sidebar 动态菜单**：固定菜单（首页/资产/AI服务/任务/标签/插件管理/设置）通过 `SidebarSeparator` 与插件动态菜单分隔。插件菜单从 `pluginStore.selectSidebarMenuItems()` 读取，按 `manifest.ui_contributions.sidebar_menu.order` 排序，图标通过名称映射 `lucide-react` 组件。

**连接状态**：StatusBar 底部显示 `🟢 就绪`（`bg-primary` 绿色圆点）或 `⚫ 未连接`（`bg-muted-foreground` 灰色圆点），通过心跳/SSE 连接状态驱动。

**关键源码对照**：

| 组件 | 源码文件 |
|------|---------|
| AppShell 入口 | `src/components/layout/AppShell.tsx` |
| DesktopShell | `src/components/layout/DesktopShell.tsx` |
| MobileShell | `src/components/layout/MobileShell.tsx` |
| TitleBar | `src/components/layout/TitleBar.tsx` |
| ActivityBar | `src/components/layout/ActivityBar.tsx` |
| Sidebar | `src/components/layout/Sidebar.tsx` |
| StatusBar | `src/components/layout/StatusBar.tsx` |
| WelcomePanel | `src/components/layout/WelcomePanel.tsx` |
| PluginManager | `src/components/plugins/PluginManager.tsx` |

### 10.2 ActivityBar 状态设计

ActivityBar（48px 宽）承载 5 个模块图标 + 底部连接状态指示器，共 4 种交互状态：

| 状态 | 触发条件 | 视觉差异 |
|------|----------|---------|
| **默认** | 组件挂载，无交互 | 所有图标 `text-muted-foreground`，连接点 `bg-primary`（绿色） |
| **活跃** | 用户点击模块图标 / 路由匹配 | 对应图标 `text-primary` + `border-l-2 border-primary`（左侧 2px 绿色指示条），可选 `bg-accent/50` |
| **Hover** | 鼠标悬停任意图标 | `bg-accent` + `text-foreground`，`transition-colors duration-150`。活跃态叠加 hover 时使用 `hover:bg-accent/50` |
| **未连接** | 后端心跳失败 / SSE 断开 | 底部圆点切换为 `bg-muted-foreground`（灰色），tooltip 变为"未连接 — 请检查后端"，可选 `animate-pulse` 脉冲动画 |

**图标按钮基础样式**（默认态）：`w-9 h-9 flex items-center justify-center rounded-md text-muted-foreground`

**容器样式**：`flex flex-col items-center py-3 gap-1 w-12 h-full bg-sidebar border-r border-sidebar-border`

**连接指示器**：底部 `mt-auto pb-3` 区域，圆点 `w-2 h-2 rounded-full`，tooltip 使用 shadcn/ui `Tooltip` 组件（`side="right" sideOffset={8}`）。

**颜色令牌映射**：

| 视觉元素 | 令牌 | Hex |
|---------|------|-----|
| ActivityBar 背景 | `bg-sidebar` | `#0F172A` |
| 右边框 | `border-sidebar-border` | `#1E293B` |
| 默认图标色 | `text-muted-foreground` | `#94A3B8` |
| 活跃图标色 / 指示条 | `text-primary` / `border-primary` | `#22C55E` |
| Hover 背景 | `bg-accent` | `#1E293B` |
| Hover 文字 | `text-foreground` | `#F8FAFC` |
| 连接点 (在线) | `bg-primary` | `#22C55E` |
| 连接点 (离线) | `bg-muted-foreground` | `#94A3B8` |

**源码对照**：

| 关注点 | 源码文件 |
|--------|---------|
| ActivityBar 容器 | `src/components/layout/ActivityBar.tsx` |
| 模块注册/图标映射 | `src/components/layout/module-registry.tsx` |
| 连接状态 | `src/store/connectionStore.ts` / `src/hooks/useConnectionStatus.ts` |

### 10.3 ModulePlaceholder 占位模式

`ModulePlaceholder` 是统一占位组件，替代当前 3 个相同零设计模板页面（AI 服务/任务队列/标签管理），传达"是什么、能做什么、何时可用"三个核心信息。居中布局，视觉聚焦。

**4 状态矩阵**：

| 状态 | 触发条件 | 视觉要素 | 数据需求 |
|------|----------|---------|----------|
| **默认（功能预告）** | 模块已注册 + 功能未完成 | 模块图标（`text-primary` 48px）+ 标题 + 描述 + 功能清单卡片（已完成/计划中，含分隔线）+ 排期提示 + "回到资产管理"导航按钮 | `ModulePlaceholderConfig` |
| **加载中** | 模块配置异步获取中 | 全部替换为 `Skeleton` 骨架屏（`bg-muted animate-pulse rounded`）：图标位置 48px 方块、标题行 w-48、描述行 w-64、清单卡片内容行 | 无 |
| **未注册** | 路由匹配但 `moduleRegistry` 无此模块 | `HelpCircle` 图标（`text-muted-foreground`）+ "未知模块" 提示 + 导航按钮，无功能清单卡片 | 无 |
| **开发中** | 模块标记 `status: 'in-progress'` | `Construction` 图标（`text-amber-400`）+ "功能开发中" + 进度条式功能清单（已完成 ✅ / 进行中 🔄 / 待开始 ⏳） | `ModulePlaceholderConfig` + `status` |

**配置接口签名**（TypeScript，建议在 `module-registry.tsx` 中扩展）：

```typescript
interface ModulePlaceholderConfig {
  icon: LucideIcon;
  title: string;
  description: string;
  completed: string[];    // 已完成功能项
  planned: string[];      // 计划中功能项
  eta: string;            // 预计上线，如 "2026-Q3"
  priority: 'P0' | 'P1' | 'P2' | 'P3';
}
```

**各模块占位配置数据**：

| 模块 key | 图标 | 标题 | 计划功能 | 预计 | 优先级 |
|----------|------|------|---------|------|:---:|
| `ai-services` | `Robot` | AI 服务 | AI 模型配置管理、媒体自动标注引擎、批量任务提交、结果预览导出 | 2026-Q3 | P1 |
| `tasks` | `ListTodo` | 任务队列 | 可视化面板、优先级调度、失败重试、执行日志查看 | 2026-Q3 | P1 |
| `tags` | `Tags` | 标签管理 | CRUD 管理界面、层级树展示、自动标记规则引擎、批量操作 | 2026-Q4 | P2 |

**默认态布局关键样式**：

| 元素 | Class |
|------|-------|
| 外层容器 | `flex flex-col items-center justify-center h-full py-12 px-6` |
| 清单卡片 | `bg-card border border-border rounded-lg p-6 max-w-lg w-full` |
| 已完成标题 | `text-sm font-semibold text-primary mb-3` |
| 已完成项 | `text-sm text-muted-foreground line-through` |
| 计划中标题 | `text-sm font-semibold text-foreground/60 mb-3` |
| 计划项 | `text-sm text-foreground/70` |
| 分隔线 | `border-t border-border my-4` |
| 导航按钮 | shadcn/ui `Button variant="outline"` + `ArrowLeft` 图标 |

**颜色令牌补充**（模块占位特有）：

| 元素 | 令牌 |
|------|------|
| 开发中图标 | `text-amber-400`（建设中语义） |
| 骨架屏 | `bg-muted animate-pulse` |

**源码对照**：

| 关注点 | 源码文件 |
|--------|---------|
| ModulePlaceholder 组件 | 待创建：`src/components/layout/ModulePlaceholder.tsx` |
| 替换目标 | `src/pages/AIServicesPage.tsx` / `TasksPage.tsx` / `TagsPage.tsx` |
| 配置数据 | `src/components/layout/module-registry.tsx`（扩展 `ModulePlaceholderConfig`） |

### 10.4 WelcomePanel 欢迎面板

`WelcomePanel` 在当前激活模块无具体内容时展示（如首页或未实现功能的模块）。以 2 列卡片网格布局展示 5 个模块介绍卡片，每张卡片含 icon + 标题 + 描述，hover 时带微动效。

**卡片网格布局**：

- 容器：`grid grid-cols-1 md:grid-cols-2 gap-4`，最大宽度 2 列
- 5 张卡片：资产管理、AI 服务、任务队列、标签管理、插件管理（奇数时最后一张独占一行）
- 页头：欢迎标题 `text-foreground` + 副标题 `text-muted-foreground`

**卡片内部结构**（每张卡片）：

| 元素 | 样式 |
|------|------|
| 图标 | `w-8 h-8 text-primary` |
| 标题 | `text-sm font-semibold text-foreground` |
| 描述 | `text-xs text-muted-foreground leading-relaxed` |

**Hover 动效规格**（`transition-all duration-200 ease-out`）：

| 属性 | 默认值 | Hover 值 |
|------|--------|---------|
| 背景 | `bg-card` | `bg-accent` |
| 边框 | `border border-border` | `border border-primary/30` |
| 阴影 | 无（`shadow-none`） | `shadow-md` |
| 缩放 | `scale-100` | `scale-[1.02]` |

**响应式断点**：

| 视口宽度 | Grid 列数 | 卡片最大宽度 |
|----------|---------|------------|
| ≥ 768px (md) | 2 列 | 无限制 |
| < 768px (sm) | 1 列 | 全宽 |

**空状态变体**：当 `moduleRegistry` 为空或加载失败时，显示 `TriangleAlert` 图标（48px）+ "暂无可用模块" 提示 + "模块注册表为空，请检查应用配置" 说明 + "重新加载" 按钮。

**颜色令牌**：

| 元素 | 令牌 |
|------|------|
| 面板容器 | `bg-background`（继承主背景） |
| 大标题 | `text-foreground` |
| 副标题 / 描述 | `text-muted-foreground` |
| 卡片背景 (默认) | `bg-card` |
| 卡片边框 (默认) | `border-border` |
| 卡片图标 | `text-primary` |
| 卡片标题 | `text-foreground` |
| 卡片 hover 背景 | `bg-accent` |
| 卡片 hover 边框 | `border-primary/30` |

**源码对照**：

| 关注点 | 源码文件 |
|--------|---------|
| WelcomePanel 容器 | `src/components/layout/WelcomePanel.tsx` |
| 模块注册数据 / 图标 | `src/components/layout/module-registry.tsx` |

---
