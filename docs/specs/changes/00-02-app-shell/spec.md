---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
---

# 00-02-app-shell — 应用外壳

> VS Code 风格的多模块工作台容器。对标 VS Code / Trae 布局风格。

---

## 布局架构

```
┌────────┬──────────────────────────┬─────────┐
│        │ WorkbenchTabBar          │         │
│ ActBar │──────────────────────────│  Right  │
│ 48px   │ WorkbenchArea            │  Panel  │
│        │ (可多 Tab + 四向分屏)      │         │
│        │                          │         │
├────────┴──────────────────────────┴─────────┤
│ BottomPanel (可折叠多 Tab)                    │
└─────────────────────────────────────────────┘
```

- **ActivityBar**: 48px 固定左侧图标栏
- **Sidebar**: 260px 可拖拽 (200-400px)
- **WorkbenchTabBar**: 中间顶部模块 Tab 栏
- **WorkbenchArea**: 中央功能区域
- **RightPanel**: 右侧辅助抽屉
- **BottomPanel**: 底部可折叠面板

---

## 核心区域

### C1 — ActivityBar

- 48px 固定宽度左侧图标栏
- 点击图标展开/收起对应模块的 Sidebar 抽屉
- 图标高亮同步当前活动模块
- 每个模块通过 ModuleDef.icon 注册其图标

### C2 — Sidebar

- 左侧详情抽屉容器，默认宽度 260px
- 宽度可拖拽调整，范围 200-400px
- 内部支持多 Tab 切换 (Explorer / Search / Filter 等)
- 模块可通过 `ModuleDef.sidebarTabs` 贡献自定义 Tab
- 点击 ActivityBar 图标切换展开/收起

### C3 — WorkbenchTabBar

- 中间顶部模块 Tab 栏
- 支持关闭、切换、右键菜单、拖拽重排
- 分屏模式下各 pane 有独立 TabBar（VSCode 风格分组）
- leaf 模式下仅 DesktopShell 顶部挂载全局 TabBar

### C4 — WorkbenchArea

- 中央功能区域，支持多模块 Tab 同时打开
- 支持上下左右四向分屏
- 递归 SplitNode 树作为分屏数据模型：
  ```typescript
  type SplitNode = Leaf | Split;
  type Leaf = { type: 'leaf'; tabs: Tab[]; activeTabId: string };
  type Split = { type: 'split'; direction: 'row' | 'column'; children: SplitNode[]; sizes: number[] };
  ```

### C5 — Tab 拖拽与分屏

- **技术选型**: 原生 HTML5 Drag and Drop API，零外部依赖
- **9-zone 落点检测**: 中心 / 左 / 右 / 上 / 下 / 四角
- **DragGhost**: 自定义 div 拖拽幽灵，样式 `border + rounded-md + shadow-xl + opacity-0.85`
- **DropOverlay**: Portal 挂载到 document.body，仅在 draggingTab 非空时显示
- **SplitPreview**: 实时预览蓝色=边缘分屏，绿色=中心合并，灰色=拒绝
- **阈值**: 25%/75% 对齐 VS Code 行为
- **SplitResizeHandle**: 零 DOM Reflow 策略 — mousedown 缓存尺寸，mousemove 仅读 ref

### C6 — RightPanel

- 右侧辅助抽屉
- Phase 1 占位，预留给 Lightbox 元数据/属性/标签面板

### C7 — BottomPanel

- 底部可折叠多 Tab 面板
- Tab 类型: 日志 / 终端 / 输出 / 问题 / 队列
- 高度可拖拽调整，范围 120-600px

### C8 — 响应式

| 断点 | 行为 |
|------|------|
| >= 1024px | 桌面完整布局 |
| 768-1023px | 平板模式，自动折叠 Sidebar |
| < 768px | 移动端汉堡菜单 + 全屏页面栈，禁用分屏和拖拽 |

---

## 状态管理

4 个 Zustand Store，严格隔离职责：

| Store | 职责 | 数据 |
|-------|------|------|
| `layoutStore` | 几何状态 | 宽度/高度/折叠/响应式断点 |
| `workbenchStore` | Tab 管理 | Tab 打开/关闭/移动/分屏，递归 SplitNode 树 |
| `panelStore` | 面板状态 | BottomPanel/RightPanel 当前 Tab 状态 |
| `moduleRegistryStore` | 模块注册 | 静态模块注册表 |

另有 `useAppConfigStore` 专管应用配置（`ui.*` / `workbench.*` / `editor.*` 字段）。

**Store 间通信规则**:
- `workbenchStore` → `moduleRegistryStore`: 只读
- `layoutStore` / `panelStore`: 通过 CustomEvent 通信

---

## 模块注册协议 (ModuleDef)

```typescript
interface ModuleDef {
  id: string;
  name: string;
  icon: string;
  order?: number;
  component: React.ComponentType;
  sidebarTabs?: SidebarTabDef[];
  rightPanelComponent?: React.ComponentType;
}

interface SidebarTabDef {
  id: string;
  label: string;
  icon: string;
  component: React.ComponentType;
}
```

**解耦原则**:
- 业务模块**不感知 Shell 存在**（不 import Shell 组件）
- Shell **不持有业务状态**
- 通信: Props 入参 + CustomEvent 出参

---

## 不变量

| ID | 不变量 |
|----|--------|
| I1 | Tab ID 全局唯一 |
| I2 | 每个 Leaf 有且仅有一个 Active Tab |
| I3 | 面板尺寸 clamp 在 [min, max] 边界内 |
| I4 | ActivityBar 高亮与当前 activeTab.moduleId 同步 |
| I5 | 移动端 (<768px) 禁用分屏与拖拽 |
| INV-DND | DropOverlay 永远只在 draggingTab 非空时显示 |
| INV-LAYOUT-01 | SplitRoot wrapper div 必须含 class "flex" |
| INV-LAYOUT-03 | TabPane 仅在 split 模式渲染 per-leaf TabBar |

---

## 明确排除 (Non-Goals)

- Monaco Editor / xterm.js 等重型编辑器集成
- 多窗口 / 多显示器支持
- 自定义窗口框架 (Tauri 原生窗口装饰)
- 键盘快捷键自定义 UI（业务模块自行处理）
- 云同步用户布局配置

---

## 4. ADDED Requirements（基于 prototype HTML 反推）

> **变更范围**: 由 4 个 prototype HTML (`workbench.html` / `sidebar-states.html` / `split-screen.html` / `command-palette.html`) + prototypes/*.md 反推得到。覆盖原 §1-§3 中未形式化的状态机转换、错误边界、持久化语义、并发约束、API 行为与配置默认值。
> **权威实现**: `src/components/shell/*` + `src/stores/{layout,workbench,panel,moduleRegistry}Store.ts` + `src/shared/hooks/useResponsive.ts` + `src/shared/hooks/useCommandPalette.ts`

### Requirement: REQ-APPSHELL-STATE-01 — Tab 关闭后 Leaf 合并状态机

`workbenchStore.closeTab(tabId)` 后若 `leaf.tabs.length === 0`，必须按 Split 嵌套深度递归合并兄弟 Leaf，确保不留下空 Leaf 节点，且 `splitRoot` 在唯一 Leaf 也清空时回退为 `null`。

#### Scenario: 关闭 Split 内 Leaf 的最后一个 Tab

- **GIVEN** `splitRoot` 为 `Split(direction='row', children=[LeafA(tabs=[t1]), LeafB(tabs=[t2])])`，activeTabId = `t1`
- **WHEN** 客户端调用 `workbenchStore.closeTab('t1')`
- **THEN** `LeafA.tabs.length === 0` 触发合并：`splitRoot` 简化为 `LeafB`，`LeafB.activeTabId` 保持为 `t2`
- **AND** `splitRoot` 不再是 `Split` 节点
- **AND** React 树中 `SplitPane` 组件 unmount，DOM 节点数减少 1

#### Scenario: 关闭唯一 Leaf 的最后一个 Tab

- **GIVEN** `splitRoot = Leaf(tabs=[t1])`，`activeTabId = t1`
- **WHEN** 客户端调用 `workbenchStore.closeTab('t1')`
- **THEN** `leaf.tabs.length === 0` 触发回退：`splitRoot = null`
- **AND** CenterArea 渲染空态占位（`file-search` 图标 + "选择一个文件开始浏览"）
- **AND** ActivityBar 仍高亮 `t1.moduleId` 对应图标（保持用户上下文）

#### Scenario: 关闭非最后一个 Tab 保持 Leaf

- **GIVEN** `Leaf(tabs=[t1, t2, t3], activeTabId='t2')`
- **WHEN** 客户端调用 `workbenchStore.closeTab('t2')`
- **THEN** `leaf.tabs = [t1, t3]`
- **AND** `activeTabId` 自动指向 `t3`（相邻右侧 Tab）
- **AND** 若 `t2` 是最后一个 tab（仅剩 `t1`），则 `activeTabId = t1` 不变

### Requirement: REQ-APPSHELL-STATE-02 — 命令面板状态机

`layoutStore.openCommandPalette() / closeCommandPalette() / navigateCommandPalette(direction)` 驱动 `commandPaletteStore`（或 `layoutStore` 子切片），状态机包含 `closed | open` 状态与选中项游标。

#### Scenario: Ctrl+K 唤起命令面板

- **GIVEN** 应用处于任意焦点（Workbench / Sidebar / Center / 文本输入框）
- **WHEN** 用户按下 `Ctrl+K`（macOS 为 `Cmd+K`）
- **THEN** `commandPaletteStore.isOpen` 由 `false` 变为 `true`
- **AND** `commandPaletteStore.query` 重置为空字符串
- **AND** `commandPaletteStore.selectedIndex` 重置为 `0`（默认第一条）
- **AND** 浮层挂载到 `document.body` 顶层（`z-index: 50`），背景应用 `filter: blur(4px) brightness(0.5)` + `--aigc-overlay` 半透明遮罩

#### Scenario: 输入框模糊过滤

- **GIVEN** 命令面板已打开，用户在搜索框输入字符串 `q`
- **WHEN** 防抖窗口（150ms）到达后执行 fuzzy 匹配
- **THEN** 命令列表按匹配分数降序排列
- **AND** `selectedIndex` 自动指向第一条命中项
- **AND** 命中数为 0 时显示居中提示 "无匹配命令"

#### Scenario: 键盘 Up/Down 导航选中项

- **GIVEN** 命令面板已打开，命中项 >= 2，`selectedIndex = 0`
- **WHEN** 用户按 `ArrowDown`
- **THEN** `selectedIndex` 自增 1，到达末尾时回环至 0
- **AND** 高亮项应用 `background: var(--aigc-accent)`，其它项 `transparent`
- **AND** `ArrowUp` 反向滚动，越过 0 时回环至末尾

#### Scenario: Enter 执行 + 关闭面板

- **GIVEN** `selectedIndex = N` 对应命令 `cmd_N`
- **WHEN** 用户按 `Enter`
- **THEN** 执行 `cmd_N.handler`（如 `layoutStore.activateModule(cmd_N.moduleId)`）
- **AND** `commandPaletteStore.isOpen = false`
- **AND** 浮层 unmount，焦点返回到工作台

#### Scenario: Escape 关闭面板

- **GIVEN** 命令面板已打开
- **WHEN** 用户按 `Escape`
- **THEN** `commandPaletteStore.isOpen = false`
- **AND** 不执行任何命令，仅关闭浮层

### Requirement: REQ-APPSHELL-DND-01 — Tab 拖拽 9 区落点检测

Tab 从 `WorkbenchTabBar` 拖入 `CenterArea` 时，根据鼠标坐标在目标 Leaf 矩形内的相对位置判定 9 个 drop zone（左 / 中 / 右 / 上 / 下 / 左上 / 右上 / 左下 / 右下），中心区域为"替换"（绿色），边缘 8 区域为"分屏"（蓝绿色），窄 Leaf 判定为"拒绝"（灰色）。

#### Scenario: 拖拽到左半区触发左分屏

- **GIVEN** 当前 Leaf 矩形 `width=W, height=H`，鼠标坐标 `(x, y)`，且 `x < W * 0.25`
- **WHEN** `DropOverlay` 计算 9-zone 命中
- **THEN** `dropZone = 'left'`
- **AND** `DropZone` 渲染 `rgba(34,197,94,0.15)` 半透明绿条（垂直占左侧 25% 宽度）
- **AND** mouseup 时 `workbenchStore.splitLeaf(leafIndex, 'row')` 创建水平 split，原 Leaf 占右 75%，新 Leaf 占左 25%

#### Scenario: 拖拽到中心触发替换

- **GIVEN** 当前 Leaf 矩形 `width=W, height=H`，鼠标坐标 `(x, y)`，且 `W*0.25 <= x <= W*0.75` 且 `H*0.25 <= y <= H*0.75`
- **WHEN** `DropOverlay` 计算 9-zone 命中
- **THEN** `dropZone = 'center'`
- **AND** `DropZone` 渲染 `rgba(34,197,94,0.25)` + 2px 实线边框（视觉强调"替换"）
- **AND** 浮层中央显示 `replace` 图标 + 文字 "替换"
- **AND** mouseup 时 `workbenchStore.moveTabToLeaf(targetLeafId, draggingTab.id)`，不创建新 split

#### Scenario: 拖拽到窄 Leaf 被拒绝

- **GIVEN** 当前 Leaf 实际 `width < 300px` 或 `height < 200px`
- **WHEN** 鼠标进入该 Leaf
- **THEN** `dropZone = 'rejected'`
- **AND** `DropZone` 渲染 `rgba(127,127,127,0.2)` 灰色 + `cursor: not-allowed`
- **AND** mouseup 时 `workbenchStore.splitLeaf` **不**被调用
- **AND** draggingTab 状态保持，dragend 触发回退到原位置

#### Scenario: 拖拽到 split 深度 >= 4 拒绝

- **GIVEN** 目标 Leaf 所在路径上 `splitDepth >= 4`
- **WHEN** 鼠标进入该 Leaf
- **THEN** `dropZone = 'rejected'`
- **AND** `DropZone` 渲染灰色 + not-allowed 光标
- **AND** mouseup 时不创建分屏节点（防止 SplitNode 无限嵌套）

### Requirement: REQ-APPSHELL-SPLIT-01 — ResizeHandle 零 Reflow 拖拽

`SplitResizeHandle` 在 `mousedown` 时缓存容器尺寸与方向，`mousemove` 阶段仅读 ref 写入 CSS 变量，不触发 React state 更新与 DOM 测量，松开后批量 commit 到 store。

#### Scenario: 拖拽水平 ResizeHandle 调整列宽

- **GIVEN** `Split(direction='row', children=[LeafA, LeafB], sizes=[50, 50])`，A 与 B 容器 `width=1000px`
- **WHEN** 用户在中间 `ResizeHandle` 上 `mousedown` -> 鼠标向右移动 100px
- **THEN** `mousemove` handler 仅更新 `handle.style.transform = 'translateX(100px)'`（无 React render）
- **AND** LeafA 与 LeafB 的容器宽度通过 CSS 变量 `--split-pos` 同步缩放
- **AND** `mouseup` 时计算 `sizes = [60, 40]`，commit 到 `workbenchStore.setSizes(splitId, [60, 40])`

#### Scenario: 拖拽到边界自动 clamp

- **GIVEN** 拖拽过程中 `newSize < minSize`（minSize = 200px）
- **WHEN** mousemove handler 计算
- **THEN** `clampedSize = Math.max(200, newSize)`，handle 停止在边界
- **AND** 光标保持 `cursor: col-resize`，handle 不再移动
- **AND** 边界值不写入 store（拖拽结束才 commit，clamp 后的值 commit）

#### Scenario: 移动端禁用 ResizeHandle

- **GIVEN** `useResponsive()` 返回 `breakpoint = 'xs'`
- **WHEN** ResizeHandle 组件渲染
- **THEN** ResizeHandle DOM 节点 `display: none`
- **AND** `mousedown` 监听器不附加
- **AND** Leaf 宽度由 CSS `flex-1` 自动均分

### Requirement: REQ-APPSHELL-STORE-01 — 4-Store 持久化语义与默认值

`layoutStore` / `workbenchStore` / `panelStore` / `commandPaletteStore` 各自有明确的 localStorage 持久化 key、默认值、版本号与不持久化字段。Zustand `persist` 中间件统一注入。

#### Scenario: layoutStore 持久化字段

- **GIVEN** 用户调整 Sidebar 宽度到 280px、激活模块为 `assets`、视口宽度为 1280px
- **WHEN** `layoutStore` 任意 action 修改上述字段
- **THEN** Zustand `persist` 写入 `localStorage` key `aigc-layout-store-v1`
- **AND** 序列化结构 `{sidebarWidth: 280, activeModuleId: 'assets', breakpoint: 'md+', _version: 1}`
- **AND** 不持久化字段：`isResizing`（拖拽中）、`commandPalette.isOpen`（瞬态）、`rightPanelVisible`（会话级）

#### Scenario: 持久化失败降级内存

- **GIVEN** 浏览器禁用 localStorage（隐私模式 / Safari ITP 限制）
- **WHEN** Zustand `persist` 写入抛 `QuotaExceededError` 或 `SecurityError`
- **THEN** `persist` 静默吞下错误，状态保留在内存中
- **AND** `console.warn('[layoutStore] persist failed: ...')` 记录一次
- **AND** 应用继续运行，不白屏崩溃

#### Scenario: 版本升级触发 migration

- **GIVEN** `localStorage['aigc-layout-store-v1']` 存在但 `_version = 0`
- **WHEN** 应用启动读取持久化状态
- **THEN** Zustand `persist` 调用 `migrate(persistedState, oldVersion)` 函数
- **AND** `migrate` 检测到版本降级，执行字段重命名（如 `sidebarExpanded` -> `sidebarVisible`）
- **AND** 迁移后状态合并到当前 store，写回新版本 key
- **AND** 旧版本 key 保留 1 个 release（v0.2 -> v0.3 兼容期），下个 release 删除

#### Scenario: 4-Store 隔离性

- **GIVEN** `layoutStore.setSidebarWidth(300)` 触发 persist 写入
- **WHEN** 验证 4-Store 写入隔离
- **THEN** `workbenchStore` 的 localStorage key 仍为 `aigc-workbench-store-v1`（不变）
- **AND** `panelStore` 的 localStorage key 仍为 `aigc-panel-store-v1`（不变）
- **AND** `commandPaletteStore` **不**持久化（`persist: false`，纯会话级）
- **AND** 4 个 key 互相独立，无交叉污染

#### Scenario: 默认值加载

- **GIVEN** 用户首次启动应用，`localStorage` 中无任何 store key
- **WHEN** 应用初始化 4 个 store
- **THEN** `layoutStore` 默认值：`sidebarWidth=256, sidebarVisible=true, activeModuleId='assets', breakpoint='md+', rightPanelVisible=false`
- **AND** `workbenchStore` 默认值：`splitRoot=null, allTabs=new Map(), draggingTab=null`
- **AND** `panelStore` 默认值：`bottomPanelExpanded=true, bottomPanelHeight=192, activeBottomTab='logs'`
- **AND** `commandPaletteStore` 默认值：`isOpen=false, query='', selectedIndex=0, recentCommands=['assets','diagnostic']`

### Requirement: REQ-APPSHELL-ERR-01 — 错误边界与降级路径

应用外壳在 3 个关键失败场景下必须降级到安全状态：模块 `React.lazy` 加载失败、拖拽被拒绝、`SplitRoot` 与 DOM 不同步。

#### Scenario: 模块懒加载失败

- **GIVEN** `ModuleDef.component = React.lazy(() => import('./broken-module'))`，模块代码 throw
- **WHEN** 用户点击 ActivityBar 图标激活该模块
- **THEN** `React.Suspense` fallback 渲染 + 抛出至 `ErrorBoundary`（路由级 + 全局级两层捕获）
- **AND** 错误 Tab 标题 `color: var(--aigc-state-error)` + `alert-triangle` 图标
- **AND** CenterArea 显示 "模块加载失败: {error.message}" + "重试" 按钮（`bg-primary`） + "关闭" 按钮
- **AND** 点击 "重试" -> 调用 `import('./broken-module')` 重新加载

#### Scenario: SplitNode 与 DOM 节点数不一致

- **GIVEN** `workbenchStore.splitRoot` 含 4 个 Leaf 节点
- **WHEN** `useEffect` 检测 DOM 中实际渲染的 Leaf 节点数 = 3
- **THEN** `console.warn('[SplitRoot] DOM mismatch: store=4, dom=3')` 记录
- **AND** `workbenchStore` 触发 `forceReconcile()` 重新生成 React `key` 强制重挂载
- **AND** `forceReconcile` 后 DOM 节点数 = 4，与 store 一致

#### Scenario: 后端不可达 StatusBar 降级

- **GIVEN** 应用启动时后端 health endpoint `GET /api/diagnostics/connectivity` 返回 `503` 或超时
- **WHEN** StatusBar 组件渲染
- **THEN** 状态点变为 `bg: var(--aigc-state-error)`（红色）+ 文案 "离线"
- **AND** CenterArea 显示 "服务不可用" 回退 UI 卡片（`alert-triangle` 图标 + "重试" 按钮）
- **AND** 不阻塞其他功能（Sidebar / BottomPanel / RightPanel 仍可交互）

#### Scenario: 拖拽被拒绝无副作用

- **GIVEN** 拖拽 Tab 到窄 Leaf（`width < 300px`）
- **WHEN** `dropZone = 'rejected'`
- **THEN** `mousedown` -> `mousemove` -> `mouseup` 全程 **不**修改 `workbenchStore.splitRoot`
- **AND** `mouseup` 后 `draggingTab = null` 清理（拖拽状态机退出）
- **AND** 原 Tab 位置无变化
- **AND** `console.debug` 记录拒绝原因（不进入 error log）

### Requirement: REQ-APPSHELL-UI-01 — Sidebar 双 Tab + BottomPanel Badge 同步

`Sidebar` 内部维护 `activeSidebarTab: 'explorer' | 'filter'` 本地 state，切换不写 store；`BottomPanel` 的 `problems` / `queue` Tab badge 计数由 `diagnosticStore.unresolved` 与 `taskStore.activeCount` 实时订阅。

#### Scenario: Sidebar 切换双 Tab

- **GIVEN** `Sidebar` 当前显示 `activeSidebarTab = 'explorer'`
- **WHEN** 用户点击 "筛选器" Tab
- **THEN** `activeSidebarTab = 'filter'`，SidebarContent 切换为 `FilterPanel`（6 checkbox：图片/视频/音频/文档/其他/AIGC）
- **AND** Tab 视觉变化："筛选器" 应用 `color: var(--aigc-foreground); border-bottom: 1px solid var(--aigc-primary)`，"资源浏览器" 恢复 `color: var(--aigc-muted-foreground)`
- **AND** **不**修改 `workbenchStore` 或 `layoutStore`（本地 state）

#### Scenario: BottomPanel problems badge 实时更新

- **GIVEN** `diagnosticStore.unresolved` 当前为 `3`
- **WHEN** 用户关闭 1 条问题（`diagnosticStore.resolveIssue(id)`）
- **THEN** `BottomPanel` "问题 {N}" Tab badge 由 `3` 变为 `2`
- **AND** badge 背景 `bg: var(--aigc-state-error)` + `color: #fff` + `font-size: 10px`
- **AND** `BottomPanel` 处于折叠态时（仅显示 h-9 header）badge 仍可见

#### Scenario: BottomPanel queue badge 实时更新

- **GIVEN** `taskStore.activeCount = 2`
- **WHEN** 1 个任务开始执行（`taskStore.startTask(id)`）
- **THEN** "任务队列 {N}" Tab badge 由 `2` 变为 `3`
- **AND** badge 背景 `bg: var(--aigc-state-info)`（蓝色，对比问题的红色）

#### Scenario: BottomPanel 折叠态切换

- **GIVEN** `BottomPanel` 展开态 `bottomPanelExpanded = true`，高度 `h-48 (192px)`
- **WHEN** 用户点击 chevron 按钮触发 `panelStore.toggleBottomPanel()`
- **THEN** `bottomPanelExpanded = false`，高度变为 `h-9`（仅 header 36px）
- **AND** chevron 图标旋转 180 度
- **AND** CenterArea 占据 BottomPanel 释放的空间（flex 自动扩展）
- **AND** 折叠过渡动画 `transition-all duration-200`

#### Scenario: 响应式断点切换 Sidebar 自动折叠

- **GIVEN** Desktop 视口 `width >= 1024px`，`breakpoint = 'md+'`
- **WHEN** 用户拖拽窗口宽度缩小到 `768px`（触发 `sm` 断点）
- **THEN** `layoutStore.setBreakpoint('sm')` 触发
- **AND** Sidebar 宽度由 `w-64 (256px)` 变为 `w-12 (48px)` 图标模式
- **AND** SidebarHeader 标题与 Tab 切换器隐藏，仅保留 ActivityBar 图标
- **AND** RightPanel `display: none`
- **AND** 拖拽 Tab 与分屏在 `< 1024px` 下被禁用（`draggingTab = null` 强制清理）

---

## E2E 场景

### E2E-01: Tab 拖拽分屏

**验证项**:
- [x] 拖拽 Tab 到左边缘触发分屏，SplitNode 生成正确
- [x] DropOverlay 消失，draggingTab 置 null
- [x] ActivityBar 高亮与 activeTab.moduleId 同步
- [x] 拖拽到窄 Leaf 边缘显示灰色拒绝
- [x] 移动端（<768px）拖拽不触发

---

### E2E-02: 面板折叠与恢复

**验证项**:
- [x] 点击 Chevron 按钮，Sidebar 收起（w-0 opacity-0）
- [x] 再次点击，Sidebar 恢复（w-64）
- [x] 拖拽 ResizeHandle 调整 BottomPanel 高度
- [x] Sidebar 宽度 clamp(0, width, 400)
- [x] BottomPanel 高度 clamp(120, height, 600)

---

### E2E-03: 模块切换与 Tab 联动

**验证项**:
- [x] 点击 ActivityBar 图标，TabBar 新增对应 Tab
- [x] Sidebar 标题与 activeTab.moduleId 同步
- [x] CenterArea 渲染正确模块组件
- [x] 切换模块时原 Tab 变为 inactive
- [x] ActivityBar 高亮与 activeTab.moduleId 同步

---

### E2E-04: 响应式断点切换

**验证项**:
- [x] 宽度减小到 800px，Sidebar 收起为图标模式（w-12）
- [x] RightPanel 隐藏（display: none）
- [x] 分屏状态丢失，恢复为单 Tab 视图
- [x] 移动端禁用分屏与拖拽
- [x] 所有面板尺寸符合 Tablet 约束## Acceptance Criteria

| ID | 准则 |
|----|------|
| AC-01 | Tab 拖拽分屏支持四向边缘检测，SplitPreview 实时预览 |
| AC-02 | 分屏后 ResizeHandle 拖拽调整尺寸，clamp 在边界内 |
| AC-03 | Sidebar/BottomPanel 折叠/展开动画流畅（<=200ms） |
| AC-04 | 模块切换时 ActivityBar/Sidebar/TabBar 三者联动正确 |
| AC-05 | 响应式断点切换时布局自动降级，无 UI 崩溃 |
| AC-06 | 所有 Store 操作幂等，无孤儿 Tab/Leaf 节点 |
| AC-07 | DropOverlay 仅在 draggingTab 非空时渲染 |
| AC-08 | 键盘快捷键（Cmd+B/Cmd+J/Cmd+W）触发对应 Store action |
| AC-09 | 4 个 Zustand Store 严格隔离，无循环依赖 |
| AC-10 | 移动端禁用分屏/拖拽，TabBar 改为底部导航 |
