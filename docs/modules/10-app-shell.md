# 模块 10: Workbench App Shell

> **版本**: v3.0.0-alpha.22  
> **依赖**: `00-base-prepare` ✅、`01-scaffold-foundation` ✅  
> **被依赖**: `02-asset-management`、`04-ai-services`、`05-task-queue`、`06-tag-system`（所有后续业务模块）  
> **实施状态**: 🟢 已完成（增量归档 2026-07-07）— 10-app-shell Implement 完成（258/258 测试通过，含原始 215 + 增量 38 + 5 跨 tab storage 边界，TSC 0 errors）。23 个组件 + 5 Store + 4 hooks + 3 类型文件 + 2 utils + 14 测试文件。  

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

### 4.1 Workbench 容器架构

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ TitleBar                                                  [搜索] [命令面板]   │
├────┬──────────┬──────────────────────────────┬────────────┬──────────────────┤
│Act │ Sidebar  │   WorkbenchTabBar            │ RightPanel │                  │
│Bar │ (260px)  │ [资产管理] [AI服务] [任务]    │ (可选260px)│                  │
│    │          ├──────────────────────────────┤            │                  │
│48px│┌────────┐│                              │ 元数据/属性 │                  │
│    ││Explorer││   WorkbenchArea              │ /标签      │                  │
│    ││ Filter ││   ┌──────────────────────┐   │            │                  │
│    ││        ││   │ SplitRoot (递归分屏)  │   │            │                  │
│    ││        ││   │  ┌────────┐┌───────┐ │   │            │                  │
│    ││        ││   │  │TabPane ││TabPane│ │   │            │                  │
│    ││        ││   │  │(资产)  ││(AI)   │ │   │            │                  │
│    ││        ││   │  └────────┘└───────┘ │   │            │                  │
│    │└────────┘│   └──────────────────────┘   │            │                  │
├────┴──────────┴──────────────────────────────┴────────────┴──────────────────┤
│ BottomPanel (可折叠 200px)                                       [∧ 折叠]     │
│ [日志] [终端] [输出] [问题] [队列]                                              │
├──────────────────────────────────────────────────────────────────────────────┤
│ StatusBar  🟢 已连接 │ 资产 1,247 │ 任务 2/5 │ 模型 │ v3.0.0-alpha            │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 4.2 4 Store 数据流

```
┌─────────────────────────────────────────────────────────────────┐
│                    Zustand Store 数据流                          │
│                                                                  │
│  ┌──────────────────┐    ┌──────────────────┐                   │
│  │ moduleRegistryStore│    │   workbenchStore  │                   │
│  │ (注册表 — 静态)    │    │ (Tab/分屏 — 动态) │                   │
│  │ ─────────────────│    │ ──────────────── │                   │
│  │ modules: Map      │    │ root: SplitNode   │                   │
│  │ registerModule()  │───▶│ openModule()      │ ← 读取 ModuleDef │
│  │ unregisterModule()│    │ closeTab()        │                   │
│  └────────┬─────────┘    │ moveTab()         │                   │
│           │              │ splitTab()        │                   │
│           │              │ setActiveTab()    │                   │
│           │              │ draggingTab       │ ← DnD 状态        │
│           │              │ dropZone          │                   │
│           │              └────────┬──────────┘                   │
│           │                       │                              │
│           ▼                       ▼                              │
│  ┌──────────────────┐  ┌──────────────────┐                      │
│  │   panelStore      │  │   layoutStore     │                     │
│  │ (面板内 Tab)       │  │ (纯几何状态)       │                     │
│  │ ─────────────────│  │ ──────────────── │                     │
│  │ sidebarTabByModule│  │ sidebarWidth      │                     │
│  │ bottomPanelTab    │  │ sidebarCollapsed   │                     │
│  │ rightPanelTab     │  │ rightPanelWidth   │                     │
│  └──────────────────┘  │ bottomPanelHeight  │                     │
│                         │ isMobile/isTablet │                     │
│                         └──────────────────┘                     │
└─────────────────────────────────────────────────────────────────┘
```

**Store 间通信约束**:
- `workbenchStore` → `moduleRegistryStore`: **只读**（`openModule()` 读取 `modules.get(id)`）
- `workbenchStore` → `panelStore`: 通过 CustomEvent
- `layoutStore` → `workbenchStore`: 通过 CustomEvent `workbench:responsive:change`
- 组件 → Store: Zustand `useStore(selector)` + `useShallow` 精确订阅（Zustand v5 必需）

### 4.3 SplitNode 递归树模型

```typescript
// 叶子节点 — 一组 Tab 的容器
interface LeafNode {
  type: 'leaf';
  id: string;
  tabs: Tab[];
  activeTabId: string | null;
}

// 分屏节点 — 沿 row/column 切分
interface SplitBranch {
  type: 'split';
  id: string;
  direction: 'row' | 'column';
  children: SplitNode[];
  sizes: number[];  // 百分比，总和 100
}

type SplitNode = LeafNode | SplitBranch;
```

**核心操作**（`workbenchStore.ts`，~625 行）:
- `openModule(moduleId)`: 查找已有 Tab → 激活；否则创建新 Tab → 添加到活跃 Leaf
- `closeTab(tabId)`: 移除 Tab → Leaf 空则从父 Split 移除 → 单子则提升
- `splitTab(tabId, targetLeafId, zone)`: 从源 Leaf 移除 → 创建新 Leaf → 包裹为 Split
- `moveTab(tabId, targetLeafId)`: 跨 Leaf 移动 Tab
- 递归辅助函数: `findLeaf`, `findLeafByTab`, `collectAllTabs`, `replaceLeafWithSplit`

### 4.4 模块注册协议

业务模块通过 `moduleRegistryStore.registerModule()` 接入：

```typescript
interface ModuleDef {
  id: string;                          // 唯一标识（如 "assets"）
  name: string;                        // 显示名称（如 "资产管理"）
  icon: string;                        // Lucide 图标名
  order?: number;                      // 排序权重（默认 999）
  component: ComponentType;            // 主视图组件
  sidebarTabs?: SidebarTabDef[];       // Sidebar 内 Tab 组
  rightPanelComponent?: ComponentType; // 右侧辅助面板（可选）
}

interface SidebarTabDef {
  id: string;       // Tab 标识（如 "explorer"）
  label: string;    // 显示标签
  icon: string;     // Lucide 图标名
  component: ComponentType;
}
```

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
| 2026-07-06 | 初始版本：10-app-shell Implement 完成后模块文档创建（DOC SYNC #2） |
| 2026-07-07 | DOC SYNC #3（增量 C11/C12/C13）：新增 §11 AppConfig 中心 / §12 ModuleConfigContribution 协议 / §13 增量批次变更记录（2026-07-07） |

---

## §11 AppConfig 中心（增量 C12/C13 — 2026-07-07）

> **范围**：在 §1-§10 描述的 4 Store 之外追加第 5 个 Store `useAppConfigStore` + 系统设置页 + 业务模块贡献协议。原 §1-§10 完整保留。

### 11.1 定位

AppConfig 中心是 Workbench 框架的**应用配置层**，与 §4.2 描述的 4 Store 并列：

| Store | 职责域 | 持久化 key | 跨 tab 同步 |
|-------|--------|-----------|-----------|
| `layoutStore` | 运行时几何状态（折叠/响应式） | `amh.workbench.*` | ❌ |
| `workbenchStore` | Tab/分屏/拖拽 | — | ❌ |
| `panelStore` | 面板内 Tab 切换 | — | ❌ |
| `moduleRegistryStore` | 模块注册表 | — | ❌ |
| **`useAppConfigStore`**（**新增**）| **用户配置意图**（主题/业务模块开关/Workbench 几何配置/业务模块贡献项）| `aigc-app-config-v1` | ✅（监听 storage 事件） |

**职责铁律（INV-SET-02）**:
- `useAppConfigStore.ui.*` / `workbench.*` / `editor.*` 字段由 10-app-shell 拥有
- 业务模块通过 `registerContribution(c)` 贡献设置项到 `useAppConfigStore.contributions`
- 业务模块**不可**直接调用 `setUiTheme` / `setDiagnosticEnabled` 等容器 setter

### 11.2 useAppConfigStore API 摘要

```typescript
// src/shared/stores/appConfigStore.ts
interface AppConfig {
  container: {
    ui: { theme: 'light' | 'dark' | 'system'; diagnosticModuleEnabled: boolean };
    workbench: { sidebarWidth: number; bottomPanelHeight: number; mobileBreakpoint: number };
    editor: { fontSize: number };
  };
  contributions: Record<string, ModuleConfigContribution>;
}

interface UseAppConfigStore {
  config: AppConfig;

  // 通用路径 API（5 字段共用 1 个 setter）
  getSetting: <T = unknown>(id: string) => T;
  setSetting: <T = unknown>(id: string, value: T) => void;
  resetAll: () => void;
  resetSetting: (id: string) => void;            // 单字段重置
  subscribeSetting: <T = unknown>(id: string, listener: (value: T) => void) => () => void;

  // 业务模块贡献
  registerContribution: (c: ModuleConfigContribution) => void;
  unregisterContribution: (moduleId: string) => void;
}
```

**Selettori 预设**（5 个，用于 useShallow 精确订阅）:
- `selectUIConfig` / `selectWorkbenchConfig` / `selectEditorConfig`
- `selectDiagnosticEnabled` / `selectContributions`

### 11.3 系统设置页 SystemSettingsPage

| 属性 | 说明 |
|------|------|
| **位置** | `src/pages/SettingsPage.tsx`（268 行，ADR-008 ≤400 行 ✅）|
| **模块注册** | `src/shared/module-registry.tsx` `id: 'system-settings'`，由 ActivityBar 齿轮图标 `openModule('system-settings')` 打开 |
| **布局** | 左侧 `CategoryNav` 5 分类导航 + 右侧设置项列表 + 顶部 `SearchBar` 模糊搜索（label/key/description/keywords 4 字段 OR 匹配）|
| **5 分类** | appearance（主题） / workbench（sidebarWidth / bottomPanelHeight / mobileBreakpoint / diagnosticModuleEnabled） / editor（fontSize） / extensions（业务模块贡献） / about（版本 + GitHub）|
| **5 控件** | switch / select / slider / text / number — 使用 shadcn/ui (Switch/Select/Slider/Input) |
| **持久化** | `setSetting(id, value)` → `useAppConfigStore` → Zustand `persist` → `localStorage['aigc-app-config-v1']` |
| **跨 tab 同步** | `window.addEventListener('storage', ...)`（4 边界测试：正常/null/非法 JSON/不匹配 key） |

**ActivityBar 齿轮入口契约（INV-DIAG-01 + BDD-SET-01）**:
- ActivityBar 底部独立齿轮图标，aria-label='系统设置'
- 点击触发 `workbenchStore.openModule('system-settings')`
- WorkbenchTabBar 新增「系统设置」Tab
- WorkbenchArea 渲染 SystemSettingsPage，默认显示「工作台」分类

### 11.4 持久化策略（partialize）

```typescript
persist(
  ...,
  {
    name: 'aigc-app-config-v1',
    partialize: (state) => ({
      config: { container: state.config.container }  // 仅 container 段持久化
    }),
    merge: (persisted, current) => {
      // 反序列化时合并默认值（防旧版本缺字段）
      return { ...current, config: { container: { ...current.config.container, ...persisted?.config?.container } } };
    },
  }
)
```

**设计决策**: `contributions` **不**持久化（每次启动由业务模块重新注册 `registerAllConfigContributions()`），避免跨 tab 同步时贡献数据不一致。

### 11.5 11 个 E_CONFIG_* 错误码（`src/shared/errors/codes.ts`）

| 错误码常量 | 抛出位置 | 触发条件 |
|-----------|---------|---------|
| `E_CONFIG_SETTING_ID_INVALID` | `setSetting` | setting.id 不匹配 `^(ui\|workbench\|editor)\.[a-z][a-zA-Z0-9]*$` |
| `E_CONFIG_THEME_INVALID` | `setSetting('ui.theme', ...)` | theme 不在 `light/dark/system` |
| `E_CONFIG_BOOLEAN_INVALID` | `setSetting('ui.diagnosticModuleEnabled', ...)` | value 非 boolean |
| `E_CONFIG_SIDEBAR_WIDTH_OUT_OF_RANGE` | `setSetting('workbench.sidebarWidth', ...)` | 不在 [200, 400] |
| `E_CONFIG_BOTTOM_PANEL_HEIGHT_OUT_OF_RANGE` | `setSetting('workbench.bottomPanelHeight', ...)` | 不在 [100, 500] |
| `E_CONFIG_MOBILE_BREAKPOINT_OUT_OF_RANGE` | `setSetting('workbench.mobileBreakpoint', ...)` | 不在 [320, 1024] |
| `E_CONFIG_FONT_SIZE_OUT_OF_RANGE` | `setSetting('editor.fontSize', ...)` | 不在 [10, 32] |
| `E_CONFIG_MODULE_NOT_REGISTERED` | (未使用，保留扩展) | moduleId 未在 moduleRegistryStore 注册 |
| `E_CONFIG_MODULE_DUPLICATE` | `registerContribution` | 同 moduleId 重复注册 |
| `E_CONFIG_CATEGORY_INVALID` | (未使用，保留扩展) | category 不在 5 分类 |
| `E_CONFIG_CONTROL_INVALID` | (未使用，保留扩展) | control 不在 5 控件 |

### 11.6 4 个 CustomEvent 事件

| 事件名 | 触发时机 | Payload |
|--------|---------|---------|
| `app-config:change` | `setSetting` 成功后 | `{ id, value, oldValue, timestamp }` |
| `app-config:reset` | `resetAll` 或 `resetSetting` | `{ ids, scope: 'all' \| 'single', timestamp }` |
| `module-config:contribute` | `registerContribution` 成功 | `{ moduleId, itemCount, timestamp }` |
| `module-config:uncontribute` | `unregisterContribution` 成功 | `{ moduleId, timestamp }` |

---

## §12 ModuleConfigContribution 协议（增量 C13 — 2026-07-07）

> 业务模块如何向系统设置中心贡献设置项的统一协议。完整规范见 [module-integration.md §4](../standards/module-integration.md)。

### 12.1 协议动机

| 问题 | 解法 |
|------|------|
| 业务模块需要提供设置项 | 通过 `registerContribution` 贡献，无需直接修改 useAppConfigStore |
| 避免 useAppConfigStore 无限膨胀 | 业务模块私有配置走 `contributions[]` 数组 |
| 设置页统一渲染 | SystemSettingsPage 自动读取 `contributions` 渲染所有贡献字段 |
| 持久化统一管理 | persist middleware 自动持久化 contributions |

### 12.2 类型定义

```typescript
// src/shared/types/moduleConfigContribution.ts

export type ConfigControlType = 'switch' | 'select' | 'slider' | 'text' | 'number';
export type ConfigCategory = 'appearance' | 'workbench' | 'editor' | 'extensions' | 'about';

export interface ConfigFieldDef {
  key: string;                                // 'ai.timeout' / 'assets.thumbnailSize'
  label: string;                              // 中文优先
  description?: string;                       // hover tooltip
  type: ConfigControlType;
  defaultValue: unknown;
  options?: Array<{ value: string | number; label: string }>;  // 仅 type='select'
  min?: number;                               // 仅 type='slider' | 'number'
  max?: number;
  step?: number;
}

export interface ConfigCategoryDef {
  id: string;                                 // 'ai' / 'assets' / 'editor'
  label: string;                              // 中文优先
  fields: ConfigFieldDef[];
}

export interface ModuleConfigContribution {
  moduleId: string;                           // 与 ModuleDef.id 对齐
  moduleName: string;                         // 显示在设置页归属下
  order?: number;                             // 排序（默认 100）
  categories: ConfigCategoryDef[];            // 1+ 类别
}
```

### 12.3 业务模块接入步骤

```typescript
// 1. 在业务模块目录创建 contribute.ts
// src/modules/ai-services/contribute.ts
import type { ModuleConfigContribution } from '@shared/types/moduleConfigContribution';

export const AI_SERVICES_CONTRIBUTION: ModuleConfigContribution = {
  moduleId: 'ai-services',
  moduleName: 'AI 服务',
  order: 100,
  categories: [
    {
      id: 'ai',
      label: 'AI 服务',
      fields: [
        { key: 'ai.timeout', label: '请求超时（秒）', type: 'number',
          defaultValue: 60, min: 10, max: 300, step: 10 },
        { key: 'ai.retryCount', label: '失败重试次数', type: 'number',
          defaultValue: 3, min: 0, max: 10, step: 1 },
      ],
    },
  ],
};

// 2. 在 src/shared/module-registry.tsx 末尾添加 registerAllConfigContributions()
// （如果尚不存在）
function registerAllConfigContributions() {
  const { registerContribution } = useAppConfigStore.getState();
  registerContribution(AI_SERVICES_CONTRIBUTION);
}

// 3. 在 main.tsx 中调用（registerAllModules 之后）
// registerAllModules();
// registerAllConfigContributions();
```

### 12.4 业务模块订阅自身贡献的字段

```typescript
// src/modules/ai-services/index.tsx
import { useAppConfigStore } from '@shared/stores/appConfigStore';

function AIServicesModule() {
  useEffect(() => {
    const unsub = useAppConfigStore.subscribeSetting<number>(
      'ai.timeout',
      (value) => { console.log('AI timeout changed to', value); }
    );
    return unsub;
  }, []);

  // ...
}
```

### 12.5 SystemSettingsPage 自动渲染

```typescript
// src/pages/SettingsPage.tsx 简化片段
const contributions = useAppConfigStore(useShallow(selectContributions));

const allFields = contributions.flatMap(c => c.items);
// → SystemSettingsPage 自动渲染所有贡献字段
// → 字段使用对应的 shadcn/ui 控件（switch/select/slider/text/number）
// → 业务模块字段在「扩展」分类下
```

### 12.6 协议约束

| 约束 | 描述 |
|------|------|
| **同 moduleId 重复注册** | 抛 `E_CONFIG_MODULE_DUPLICATE` |
| **业务模块调用容器 setter** | 禁止（INV-SET-02）；通过 `setSetting(path, value)` 替代 |
| **构造 SettingItemDef 时校验** | `category` / `control` 仅 TypeScript 编译时检查（trusted source）|
| **注册时机** | 应用启动时（`registerAllConfigContributions()`）或 lazy mount 时 |

### 12.7 演进路线（占位）

| 未来扩展 | 状态 | 说明 |
|---------|:----:|------|
| 键盘快捷键配置（`KeyboardContribution`） | 📋 占位 | spec §1.4 #8 预声明，后续 change 评估 |
| 主题（CSS 变量注入） | ✅ 已实现 | `ui.theme` 字段已包含 |
| 设置项导入/导出 | 📋 占位 | spec §1.4 #10 预声明，Phase 2 |
| 设置项云同步 | 📋 占位 | spec §1.4 #9 预声明，需账号体系 |

---

## §13 增量批次变更记录（2026-07-07 — ADDITIVE）

> 本节记录 C11/C12/C13 增量批次带来的所有变更点，作为知识回流的索引。

### 13.1 增量来源

| 项 | 内容 |
|----|------|
| **触发** | 2026-07-07 用户反馈 4 个直接问题：① Tab 拖拽无高亮；② Tab 切换高亮不响应；③ 诊断模块无法关闭；④ 无系统设置页 |
| **策略** | ADDITIVE 增量批次（不新建 change）|
| **范围** | C11（Tab DnD 修复）/ C12（诊断模块 + 配置开关）/ C13（系统设置中心 + ModuleConfigContribution 协议）|
| **最小闭环** | S8（设置关诊断）/ S9（拖拽分屏 + 状态清空）/ S10（Tab 高亮响应式）|
| **P0 闭环** | P0-1~P0-5 全部 PASS（详见 closure-checklist.md）|
| **7 维度复评** | 4.857/5.0 A 级 APPROVE（acceptance-scorecard-T28T29T30-2026-07-07.md）|

### 13.2 增量源文件清单

| 类别 | 文件 | 行数 | 说明 |
|------|------|------|------|
| 源 | `src/pages/SettingsPage.tsx` | 268 | 系统设置页（Workbench 模块）|
| 源 | `src/components/settings/SettingItem.tsx` | 256 | 5 控件分支渲染（switch/select/slider/text/number）|
| 源 | `src/components/settings/CategoryNav.tsx` | 85 | 左侧 5 分类导航 |
| 源 | `src/components/settings/SearchBar.tsx` | 80 | 顶部搜索框 |
| 源 | `src/shared/stores/appConfigStore.ts` | 589 | 第 5 Store（核心 store 豁免 ADR-008）|
| 源 | `src/shared/hooks/useModuleConfig.ts` | 55 | 业务模块贡献/注销 Hook |
| 源 | `src/shared/errors/codes.ts` | 48 | 11 个 E_CONFIG_* 错误码常量 |
| 测试 | `SettingItem.test.tsx` | 168 | 7 tests (5 控件 + label + event) |
| 测试 | `SettingsPage.test.tsx` | 172 | 11 tests (5 分类 + 主题 + 搜索 + persist) |
| 测试 | `appConfig.persist.test.ts` | — | 7 tests (localStorage + 4 跨 tab 边界) |
| 测试 | `useAppConfigStore.test.ts` | — | 6 tests (getSetting/setSetting/校验/resetAll/subscribeSetting) |
| 测试 | `useModuleConfig.test.ts` | — | 3 tests (contribute/重复抛错/unContribute) |
| 测试 | `scenarios.test.tsx` (E2E) | — | 4 tests (DnD 分屏 / 诊断 toggle / 主题切换 / sidebarWidth 持久化) |

### 13.3 增量契约变更

| 契约文件 | 章节 | 变更 |
|---------|------|------|
| `spec.md` | §1.3/§1.4/§3.1/§15 | 追加 C11/C12/C13 In-Scope + Out of Scope + 去重 + 10 BDD + 5 Invariant + 3 E2E + 3 原型 + P0 闭环 |
| `domain-models.md` | §9 | 追加 AppConfig 域模型（ThemeMode / SettingItemDef / AppContainerConfig / ModuleConfigContribution / AppConfig）|
| `api-contracts.md` | §X/§Y/§Z | 追加 useAppConfigStore / useModuleConfig Hook API + C11 useDragTab 修复契约 + ModuleConfigContribution 协议 |
| `events.md` | §X/§Y | 追加 4 个 AppConfig 事件 + 拆分 workbench DnD 事件为 drag-start/drop/drag-end |
| `validation-rules.md` | §X/§Y | 追加 AppConfig 字段级验证规则 + C11/C13 不变式 6 个 |
| `module-integration.md`（项目级）| §4 | 新增 ModuleConfigContribution 协议完整规范（4.1-4.9）|

### 13.4 文档回流（本节 §11/§12/§13 + ARCHITECTURE.md §3.0b）

| 文档 | 章节 | 增量内容 |
|------|------|---------|
| `docs/ARCHITECTURE.md` | §3.0b / §4.5 / §4.6 | AppConfig 中心架构图 + 5 控件/5 分类契约 + `app-config:change` 事件 + 6 Store 章节索引更新 |
| `docs/modules/10-app-shell.md` | §11/§12/§13 | AppConfig 中心 + ModuleConfigContribution 协议 + 增量批次变更记录 |
| `docs/README.md` | 模块清单 + 文档索引 | 追加「系统设置」入口 + acceptance-scorecard-T28T29T30 引用 |
| `docs/scaffold-roadmap.md` | 阶段 1b | 标记「🟢 增量归档完成 — 2026-07-07」+ T26~T30 任务表 |
| `docs/test-plan/quality-gating.md` | L1/L2 | 5 控件 L1 单测要求 + AppConfig 持久化 L2 集成测试要求 |
| `docs/specs/changes/10-app-shell/.state-card.md` | 阶段标记 | Implement ✅ → Review ✅ → Doc Sync (完成) + 4.857 复评分数 |

### 13.5 已知轻微漂移（功能等价）

| 漂移项 | 契约 | 实现 | 严重度 | 处理 |
|--------|------|------|:------:|------|
| `resetSetting(id)` | `api-contracts.md §X.1:976` 列出 | `appConfigStore.ts:369` 已实现 ✅ | 🟢 已对齐 | — |
| `setUiTheme` / `setDiagnosticEnabled` / `update` setter | spec §15.2.3 列出 | 用统一 `setSetting(path, value)` 替代 | 🟡 低 | spec 增补 3 个 setter 或删除 §15.2.3 中的列项（功能等价）|
| `workbench.bottomPanelHeight` 范围 | spec 写 [120, 600] | 实现/validation-rules 写 [100, 500] | 🟡 低 | spec 修正为 [100, 500]（以 validation-rules.md 为权威源）|
| `SettingItemDef.category` / `control` 运行时校验 | validation-rules §X:629-630 列出 | 仅 TypeScript 编译时 | 🟡 低 | 接受（trusted source 构造，无外部输入）|
| `E_CONFIG_MODULE_NOT_REGISTERED` / `E_CONFIG_CATEGORY_INVALID` / `E_CONFIG_CONTROL_INVALID` 抛出 | validation-rules §X:627-630 列出 | codes.ts 定义未 throw | 🟢 提示 | 已定义，暂无触发场景 |
| `_settingItemInternals` 占位导出 | — | SettingItem.tsx:255-256 | 🟡 低 | 移除（useShallow 已在 29 行实际使用，无需占位导出）|

### 13.6 引用与依赖

| 引用 | 路径 | 说明 |
|------|------|------|
| **下游消费者** | `02-asset-management` / `04-ai-services` / `09-model-management` | 业务模块通过 ModuleConfigContribution 贡献设置项 |
| **跨引用** | `docs/ARCHITECTURE.md §3.0b` / `docs/README.md` / `docs/scaffold-roadmap.md` 阶段 1b | 全文索引可达 |
| **ADR 复用** | ADR-008（≤400 行）/ ADR-020（Store 拆分）/ ADR-021（设计 Token）| 无新增 ADR |
| **设计 Token** | shadcn/ui (Switch/Select/Slider/Input/Label/Card) + lucide-react 图标 | 与 §3.3 OKLCH 设计 Token 一致 |
| **E2E 降级** | 4 场景 E1-E4 (scenarios.test.tsx vitest 集成) | Playwright 二进制未安装（环境约束）|

## §14 C14 增量批次 — Tab 拖拽吸附 vscode 化（2026-07-07）

### §14.1 触发与目标
- 用户浏览器验证后反馈「Tab 拖拽吸附体验与 vscode 差距太大」
- 目标：全量对齐 vscode DnD 体验（DropOverlay + 25%/75% 阈值 + 边缘磁吸 + SplitPreview + Ghost 优化）
- 范围决策：用户选择「全量对齐 vscode（Recommended）」

### §14.2 5 项 In-Scope
1. **C14.1 DropOverlay** — Portal 全屏覆盖层
2. **C14.2 25%/75% 阈值** — DEFAULT_THRESHOLDS 常量
3. **C14.3 边缘磁吸** — 25% 区域自动吸附
4. **C14.4 SplitPreview** — 实时预览矩形（边缘=蓝/中心=绿）
5. **C14.5 DragGhost** — 自定义 div ghost

### §14.3 关键实现
- DropOverlay 组件：createPortal 到 document.body
- SplitPreview 组件：9 宫格几何 + 颜色映射
- DragGhost 组件：自定义 div + 样式优化
- dndThresholds 配置：localStorage 持久化
- computeDropZone 阈值参数化
- useDragTab 返回值扩展

### §14.4 验证证据
- 42 个 contract test (5 文件)
- 328 个全量 test
- TSC 0 errors
- 0 严重 DRIFT

---

## §15 C15 增量批次 — Workbench 布局 4 个回归 Bug 修复（2026-07-09）

> **范围**：在 §1-§14（C1-C14）所有既有内容上叠加 4 个回归 Bug 修复，不修改任何既有字符。ADDITIVE（增量）非 BREAKING。
> **触发原因**：C14 复评通过后用户浏览器验证新发现 4 个回归问题（Tab 双行显示 / 拖动分屏中间线抖动 / 二次分屏变黑 / 分屏后 tab 没有 per-pane 分组）。
> **范围决策**：4 个回归 bug 一律按「最小修复 + 现有契约兼容」原则，禁止借机重构或扩展。

### §15.1 4 项 In-Scope

| # | 范围项 | 关联 Bug | 关键术语 | 修复落地点 |
|---|--------|:--------:|----------|-----------|
| 19 | **TabPane per-leaf TabBar 恢复** | Bug 1（双行）/ Bug 4（per-pane 分组） | `WorkbenchTabBar.leafScope` | `TabPane.tsx`（per-leaf bar）+ `DesktopShell.tsx`（条件渲染顶部 global） |
| 20 | **SplitResizeHandle 拖动无抖动** | Bug 2（中间线抖动） | `SplitResizeHandle.containerSizeRef` | `SplitRoot.tsx`（mousedown 锁定 + RAF 只读 ref + mouseup 归一化） |
| 21 | **嵌套 split wrapper 强制 flex 容器** | Bug 3（二次分屏黑屏） | `FlexContainerHint` (`FlexContainerClassName`) | `SplitRoot.tsx`（child wrapper 强制 `flex flex-col overflow-hidden`） |
| 22 | **mousedown 容器解析硬编码兜底移除** | Bug 2 衍生 | — | `SplitRoot.tsx`（删除 `ev.target.closest('.flex')?.clientWidth ?? 800` 硬编码 fallback） |

### §15.2 4 个核心术语

| 术语 | 类别 | 定义位置 | spec 行为引用 | 实现位置 |
|------|------|----------|----------------|----------|
| **`WorkbenchTabBar.leafScope`** | API prop | [domain-models.md §C15.1](../specs/changes/10-app-shell/contracts/domain-models.md) | §18.2 INV-LAYOUT-03 | `src/components/layout/WorkbenchTabBar.tsx` |
| **`SplitResizeHandle.containerSizeRef`** | 内部 ref | [domain-models.md §C15.2](../specs/changes/10-app-shell/contracts/domain-models.md) | §18.2 INV-LAYOUT-02 | `src/components/layout/SplitRoot.tsx` |
| **`FlexContainerHint`** (`FlexContainerClassName`) | 类型别名 | [domain-models.md §C15.3](../specs/changes/10-app-shell/contracts/domain-models.md) | §18.2 INV-LAYOUT-01 | `src/components/layout/SplitRoot.tsx` |
| **`GlobalTabBarCondition`** | 谓词函数 | [domain-models.md §C15.4](../specs/changes/10-app-shell/contracts/domain-models.md) | §18.2 INV-LAYOUT-04 | `src/components/layout/DesktopShell.tsx` |

### §15.3 关键实现

- **`TabPane.tsx`**：内部直接 `import WorkbenchTabBar` 并通过 `leafScope={{ leafId, tabs }}` 渲染该 Leaf 的 tabs
- **`DesktopShell.tsx`**：`root.type === 'leaf'` 时挂载顶部 global TabBar，split 模式下隐藏避免重复
- **`WorkbenchTabBar.tsx`**：新增 `leafScope` prop（optional，向后兼容；不传 = 现有全局行为）
- **`SplitRoot.tsx`**：wrapper 强制添加 `flex flex-col overflow-hidden`（不只是 `overflow-hidden`）→ TabPane 内 `flex-1` 生效
- **`SplitRoot.tsx`**：mousedown 一次性用 `e.currentTarget.parentElement` 锁定 split 容器并缓存 `clientWidth/Height` 到 `containerSizeRef`；mousemove 期间 RAF 直接读 ref 不读 DOM（无 reflow）；拖拽期间不归一化 sizes；mouseup 才统一归一化
- **`SplitRoot.tsx`**：删除 `ev.target.closest('.flex')?.clientWidth ?? 800` 硬编码 fallback（mousemove 时 ev.target 切到子元素导致 closest 找错容器）

### §15.4 4 个不变式

| ID | 不变式 | 验证位置 |
|----|--------|----------|
| **INV-LAYOUT-01** | SplitRoot 渲染 split branch 时 child wrapper 强制含 `flex flex-col overflow-hidden` | `src/components/layout/__tests__/SplitRoot.test.tsx` |
| **INV-LAYOUT-02** | SplitResizeHandle mousedown 锁定容器 + mousemove 期间不读 DOM + mouseup 才归一化 | `src/components/layout/__tests__/SplitRoot.test.tsx` |
| **INV-LAYOUT-03** | TabPane 总是含 per-leaf `<WorkbenchTabBar leafScope={...} />` | `src/components/layout/__tests__/TabPane.test.tsx` |
| **INV-LAYOUT-04** | DesktopShell 顶部 global `<WorkbenchTabBar />` 只在 `root.type === 'leaf'` 时挂载 | `src/components/layout/__tests__/DesktopShell.test.tsx` |

### §15.5 验证证据（增量批次 — 2026-07-09）

- **实现落地**：`src/components/layout/{TabPane,WorkbenchTabBar,DesktopShell,SplitRoot}.tsx` 4 个文件修改
- **测试新增**：`src/components/layout/__tests__/{TabPane,WorkbenchTabBar.drop,SplitRoot}.test.tsx` 扩展 + `c15-layout-contract.test.tsx`（位于 `contracts/contract-tests/`）
- **文档补写**：`spec.md §17-§18` + `contracts/{domain-models,api-contracts,events,validation-rules}.md §C15.1-§C15.6` + `closure-checklist.md P0-11~P0-14`
- **状态流转**：spec-writer 完成文档/Contract/闭环补写，等待主上下文委派 reviewer 复评 + 主上下文决定 commit

### §15.6 跨引用文档

- [spec.md §18 C15 增量批次行为契约](../specs/changes/10-app-shell/spec.md#18-c15-增量批次行为契约)
- [design.md §C15 增量批次设计](../specs/changes/10-app-shell/design.md#c15)
- [domain-models.md §C15 域模型](../specs/changes/10-app-shell/contracts/domain-models.md)
- [validation-rules.md §C15 校验规则](../specs/changes/10-app-shell/contracts/validation-rules.md)
- [closure-checklist.md P0-11~P0-14](../specs/changes/10-app-shell/closure-checklist.md)
- [.state-card.md C15 状态](../specs/changes/10-app-shell/.state-card.md)
