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
| AC-03 | Sidebar/BottomPanel 折叠/展开动画流畅（≤200ms） |
| AC-04 | 模块切换时 ActivityBar/Sidebar/TabBar 三者联动正确 |
| AC-05 | 响应式断点切换时布局自动降级，无 UI 崩溃 |
| AC-06 | 所有 Store 操作幂等，无孤儿 Tab/Leaf 节点 |
| AC-07 | DropOverlay 仅在 draggingTab 非空时渲染 |
| AC-08 | 键盘快捷键（⌘B/⌘J/⌘W）触发对应 Store action |
| AC-09 | 4 个 Zustand Store 严格隔离，无循环依赖 |
| AC-10 | 移动端禁用分屏/拖拽，TabBar 改为底部导航 |
