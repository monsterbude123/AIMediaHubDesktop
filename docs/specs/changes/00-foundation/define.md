# 00-foundation — Define

## Why
应用没有统一的宿主容器和欢迎入口。所有子模块（资产/模型/AI 服务/任务队列/标签）需要一个 IDE 风格的 AppShell 承载，无激活模块时展示快速操作与最近打开，应用连接状态可观测。这是项目的第一块砖——所有子模块在此壳内生长。

## Capabilities (≤5)

1. **AppShell 布局容器** — TitleBar + ActivityBar + Sidebar + 内容区 + StatusBar，flex 弹性布局，残障键盘导航全覆盖
2. **模块切换** — ActivityBar 图标点击触发 `activateModule(id)` → 打开对应 Tab + Sidebar 内容切换，支持 ⌘1–⌘8 快捷键
3. **欢迎页** — WelcomeHeader(产品名+版本徽标) + QuickActionCard 2×2 Grid + RecentItemsList(最近 5 项) + QuickStartTips(3 条快捷键)
4. **连接状态监控** — StatusBar 绿/黄/红三态点 + 文字，每 10s poll `/api/v1/health`，降级/离线 toast 通知
5. **注册表空态兜底** — moduleRegistry 空 → EmptyState（TriangleAlert + "暂无可用模块" + "重新加载"按钮），其余 UI 区域正常渲染

## Non-Goals
- 不做 Workbench 分屏/拖拽/Tab 管理（已有 workbenchStore 体系，非本模块）
- 不做 BottomPanel/RightPanel 内容（已有 panelStore 体系）
- 不做搜索/命令面板（原型仅触发器占位，搜索模块独立实施）
- 不做响应式 Tablet/Mobile 路径（Tauri 最小 1024px，仅 desktop）

## Design

**数据流**：DesktopShell 从 layoutStore/moduleRegistryStore/appConfigStore 读取 → 显式 Props 注入子组件。全部 UI 组件为纯展示，不直接读 Store。
**Store 变更**：layoutStore 重命名 4 字段(isMobile→breakpoint 枚举等) + 新增 activateModule/openCommandPalette；moduleRegistryStore 新增 loading/error/reload/sidebarTabs；新增 recentItemsStore(items/isLoading/error/fetchRecent/addItem/clearAll)。
**CSS 令牌**：index.css @theme 新增 8 个状态/表面/交互色令牌 + accent 颜色修正 #1A2030→#1A2332。

## Closure
产出 `src/components/00-foundation/` 下 11 个组件文件 + 3 个 Store 改造 + index.css 令牌扩展 + module-registry 常量补充。全部 11 个组件通过 Props Contract 校验，5 态覆盖（default/hover/active/empty/error），Tauri 端 `cargo tauri dev` 可运行。无 Workbench/面板内容依赖。

> Capabilities: 5 | Lines: 32 | ✅ ≤80
