# _shared/workbench-frame.md — Workbench 框架结构

> **作用**: 提供 Workbench 完整框架的 ASCII 框图 + 5 槽位位置/宽度/职责说明，所有业务模块的原型文件都引用本文档
> **对应标准**: [standards/module-integration.md §1 接入等级 + §2 ModuleDef 注册规范](../../../standards/module-integration.md)
> **创建日期**: 2026-07-10 | **版本**: v1.0

---

## 1. 5 槽位总览

| 槽位 | 位置 | 宽度 | 职责 | 提供方 |
|------|------|------|------|--------|
| TitleBar | 顶部 | 100% (h-9) | 应用标题 + 窗口控件 | Workbench 框架 |
| ActivityBar | 左侧 | 48px | 模块切换图标列 | Workbench 框架 |
| Sidebar | ActivityBar 右侧 | 260px (可折叠 48px) | 模块相关导航（资源/筛选 Tab） | 业务模块 `sidebarTabs[].component` |
| WorkbenchArea | 中部 | flex-1 | 模块主视图（核心） | 业务模块 `component` |
| StatusBar | 底部 | 100% (h-6) | 全局状态（连接/任务/版本） | Workbench 框架 |

## 2. 完整 Workbench 框图

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ TitleBar  AIGC Media Hub                                                        [─][□][×]│  ← 框架
├────────┬─────────────────────────────────────────────────────────────────────────────┤
│Activity│ WorkbenchTabBar [📦 资产管理]                                                  │  ← 框架
│ Bar    ├───────────────────────────────────────┬─────────────────────────────────────┤
│ (48px) │ Sidebar (260px)                       │ WorkbenchArea (flex-1)              │
│        │ ┌─────────────────────────────────┐   │ ┌─────────────────────────────────┐ │
│   📦   │ │ 模块名                  [折叠 ▸]  │   │ │                                 │ │
│   🤖   │ ├─────────────────────────────────┤   │ │  业务模块主视图                  │ │
│   📋   │ │ [Tab1] [Tab2] [Tab3]            │   │ │  （如 AssetsModuleView）        │ │
│   🏷   │ ├─────────────────────────────────┤   │ │                                 │ │
│   🔌   │ │                                 │   │ │  · 工具栏 h-10                  │ │
│   ⚙    │ │  sidebarTabs[active].component  │   │ │  · Gallery 区域                 │ │
│        │ │                                 │   │ │  · 状态区                       │ │
│        │ │  资源 Tab / 筛选 Tab / ...     │   │ │                                 │ │
│        │ │                                 │   │ │                                 │ │
│        │ └─────────────────────────────────┘   │ └─────────────────────────────────┘ │
├────────┴───────────────────────────────────────┴─────────────────────────────────────┤
│ StatusBar  🟢 已连接  │  资产 2,414  │  任务 0  │  v3.0                                │  ← 框架
└──────────────────────────────────────────────────────────────────────────────────────┘
```

## 3. 5 槽位职责详解

### 3.1 TitleBar (顶部, 框架提供)

- **高度**: 36px (h-9)
- **内容**: 应用图标 + 名称 + 窗口控制（最小化/最大化/关闭）
- **例外**: 桌面端 Tauri 窗口 OS 控件保留

### 3.2 ActivityBar (左侧, 框架提供)

- **宽度**: 48px 固定
- **图标**: 每个模块一个图标按钮（Lucide PascalCase）
- **活跃态**: `bg-primary/20` + 左侧 2px `bg-primary` 竖条
- **资产模块图标**: `FolderOpen`

### 3.3 Sidebar (中部左, 业务模块提供)

- **默认宽度**: 260px
- **折叠态**: 48px 仅图标
- **过渡动画**: `transition-[width] 200ms ease-out`
- **子结构**:
  - `SidebarHeader` (h-10, 框架): 模块名 + [折叠] 按钮
  - `SidebarTabBar` (h-9, 框架): Tab 切换（资源/筛选）
  - `SidebarContent` (flex-1, 业务模块): `sidebarTabs[active].component`
- **资产管理模块**: 资源 Tab（挂载点管理）+ 筛选 Tab（类型/挂载点/收藏）

### 3.4 WorkbenchArea (中部右, 业务模块提供)

- **宽度**: flex-1
- **典型结构**:
  - `ModuleToolbar` (h-10, 业务模块): 搜索/筛选/排序/视图切换/批量入口
  - `GalleryArea` (flex-1, 业务模块): 主内容（卡片网格/列表/空状态/错误态）
  - `BatchToolbar` (fixed bottom, 业务模块): 批量操作时显示
  - `Lightbox` (z-100, 业务模块): 全屏遮罩预览
- **响应式**:
  - md+ (≥1024px): 完整布局
  - sm (640-1023px): Sidebar 折叠为 48px
  - xs (<640px): MobileShell stack 模式

### 3.5 StatusBar (底部, 框架提供)

- **高度**: 24px (h-6)
- **内容**: 连接状态 + 资产统计 + 任务统计 + 版本号
- **可扩展**: 业务模块可通过 `useStatusBarStore` 注入自定义槽位

## 4. 折叠态（Sidebar 48px）

```
┌────┬──────────────────────────────────────────────────┐
│    │ WorkbenchTabBar [📦 资产管理]                       │
│ A  ├──────────────────────────────────────────────────┤
│ c  │ Sidebar 折叠后：48px 仅图标                          │
│ t  │ ┌──┐                                               │
│ i  │ │📦│  WorkbenchArea (flex-1)                      │
│ v  │ │  │  ┌────────────────────────────────────────┐  │
│ i  │ │  │  │ ModuleToolbar (h-10)                  │  │
│ t  │ │  │  ├────────────────────────────────────────┤  │
│ y  │ │  │  │ GalleryArea                            │  │
│    │ │  │  │ (列数自动 +1，因为释放 212px 宽度)      │  │
│ 📦 │ │  │  │                                        │  │
│ 🤖 │ └──┘  └────────────────────────────────────────┘  │
│ 📋 │                                                  │
│ 🏷 │                                                  │
│ 🔌 │                                                  │
│ ⚙  │                                                  │
├────┴──────────────────────────────────────────────────┤
│ StatusBar                                              │
└───────────────────────────────────────────────────────┘
```

> **v4 决策 Q2**: Sidebar 折叠后 WorkbenchArea 获得额外 212px → AssetGrid 6 列

## 5. 5 槽位插槽契约

| 槽位 | 业务模块可定制 | 框架拥有 | ModuleDef 字段 |
|------|:-----------:|---------|----------------|
| TitleBar | ❌ | ✅ | — |
| ActivityBar | ❌ | ✅ | `id`, `icon`, `name` |
| Sidebar | ✅ | 部分 | `sidebarTabs[]` |
| WorkbenchArea | ✅ | ❌ | `component` |
| StatusBar | 部分 | ✅ | — |

**A 级模块**：component + sidebarTabs (≥1) + rightPanelComponent 全部存在
**B 级模块**：component 完整 + sidebarTabs/rightPanel 待补
**C 级模块**：占位组件显示「开发中」

## 6. 关联文档

- 接入标准 §1 接入等级 + §2 ModuleDef → [standards/module-integration.md](../../../standards/module-integration.md)
- 10-app-shell Workbench 框架原型 → `../archive/done/10-app-shell/prototypes/workbench.md`
- 接入状态跟踪表 → [standards/module-integration.md §5](../../../standards/module-integration.md)
