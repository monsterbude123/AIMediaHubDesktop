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
