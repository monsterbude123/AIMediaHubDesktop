# 00-02-app-shell — Define

> VS Code 风格 8 区域 IDE Workbench 容器。4 个 Zustand Store + 递归 SplitNode 分屏树 + 原生 HTML5 DnD 拖拽 + 响应式断点。

## Capabilities

| # | 能力 | 关键决策 | 链路 |
|---|------|---------|------|
| C1 | **8 区域桌面布局** | TitleBar/ActivityBar/Sidebar/TabBar/CenterArea/RightPanel/BottomPanel/StatusBar | D7: 固定 6-pane |
| C2 | **递归分屏 + Tab 管理** | SplitNode 树 (Leaf\|Split)，4 向分屏，9-zone DnD 落点检测 | D1/D3/D4/D5 |
| C3 | **模块注册 + 松耦合通信** | ModuleDef 协议，Props 入参+CustomEvent 出参，模块不感知 Shell | D6: 解耦 |
| C4 | **面板折叠/拖拽 + 响应式** | ResizeHandle clamp 边界，3 档断点 desktop/tablet/mobile | — |
| C5 | **键盘快捷键 + 命令面板** | ⌘K 命令面板、⌘1-9 模块切换、⌘B/⌘J 面板切换、⌘W 关 Tab、⌘⇧T 重开 | — |

## Non-Goals

- Monaco Editor / xterm.js 集成 | 多窗口支持 | 自定义窗口框架 | 键盘快捷键自定义 UI | 云同步布局

## Plan — 实现策略

### Phase 1: Store 域层（无 UI）

1. `layoutStore` MODIFIED — 重命名 4 字段 (sidebarExpanded/bottomPanelExpanded/rightPanelVisible/breakpoint)，ADD activateModule/openCommandPalette
2. `workbenchStore` MODIFIED — ADD reopenLastTab/mergeLeafs，改 splitLeaf 参数
3. `panelStore` MODIFIED — ADD selectedAsset/isDragging + 搬运 bottomPanel 相关字段
4. `moduleRegistryStore` MODIFIED — ADD sidebarTabs/loading/error/reload

### Phase 2: 布局骨架（DesktopShell → 8 区域纯展示组件）

5. DesktopShell 容器（取 Store → Props 注入）
6. TitleBar + ActivityBar + Sidebar（含 ActivityBarIcon/SidebarTabButton）
7. RightPanel + BottomPanel + StatusBar

### Phase 3: Workbench 核心

8. WorkbenchTabBar + Tab + TabCloseButton + NewTabButton
9. WorkbenchArea → SplitRoot → LeafPane/SplitPane 递归渲染
10. DnD 拖拽分屏：DragGhost + DropOverlay + SplitPreview
11. 右键上下文菜单 (ContextMenu) + Tab 拖拽重排

### Phase 4: 交互层

12. 键盘快捷键绑定（useKeyboardShortcuts）
13. 响应式断点（useResponsive + ResizeObserver）
14. 命令面板骨架（CommandPalette 占位）

### Phase 5: 错误/边界 + 测试

15. 边界处理：空 Leaf 合并、DnD 拒绝回退、模块加载 ErrorBoundary、ResizeHandle clamp
16. Store 单元测试 ×4 + 组件渲染测试 + DnD 交互测试 + E2E 冒烟测试

## Closure

- 所有 8 区域可视且可交互，面板可拖拽/折叠，尺寸 clamp 在 [min,max]
- 分屏 DnD 拖拽 Tab 落点生效，DropOverlay 仅在 draggingTab 非空时出现
- Store 字段重命名无遗留旧名，Props 由 DesktopShell 显式注入（组件不直读 Store）
- 5 态全覆盖：default/hover/active/empty/error 在 prototype 视觉参照下正确渲染
- 响应式 3 断点行为正确，Tauri 窗口 1024px+ 走 Desktop 路径
- 所有不变量（I1-I5 + INV-DND + INV-LAYOUT-01/03）机械验证通过


### 归档日期
2026-07-28（V10 10.3.7 硬门禁全 PASS — 6/6 维度 PASS：code/uiux/boundary/drift_detect/artifact_schema + api N/A；190 前端测试 + E2E 100% 勾选 + ModuleDef/SidebarTabDef drift 0 项 + 6 件标准件齐全 + DOC SYNC GATE 通过）