# 模块 10: Workbench App Shell

> **版本**: v3.0.0-alpha.19  
> **依赖**: `00-base-prepare` ✅、`01-scaffold-foundation` ✅  
> **被依赖**: `02-asset-management`、`04-ai-services`、`05-task-queue`、`06-tag-system`（所有后续业务模块）  
> **实施状态**: 🟢 已实现 — 10-app-shell Implement 完成（215/216 测试通过，TSC 0 errors）。23 个组件 + 4 Store + 3 hooks + 3 类型文件 + 2 utils + 14 测试文件。  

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

> 📘 **下游模块开发者必读**: [模块接入标准 v1.0](../specs/changes/10-app-shell/module-integration-standard.md) 定义了业务模块如何接入 Workbench 的完整规范，包括：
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
| 2026-07-06 | DOC SYNC #3：新增 §4「模块接入标准」引用（module-integration-standard.md v1.0），引导下游模块开发者按 A/B/C 三级标准接入 |
| 2026-07-06 | 初始版本：10-app-shell Implement 完成后模块文档创建（DOC SYNC #2） |
