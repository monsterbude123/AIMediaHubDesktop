# 10-app-shell — 任务列表 (Tasks)

> **Change**: `10-app-shell` | **阶段**: tasks  
> **依赖**: [design.md](./design.md) · [spec.md](./spec.md) · [contracts/](./contracts/)  
> **预计总工时**: ~48-56 hours (纯前端)  
> **核心约束**: 不引入第三方拖拽库、不修改后端、不引入 Monaco/xterm.js

---

## 任务依赖关系图

```
Phase 1: Foundation (类型 + Store)
  T1 ──► T2 ──► T3 ──► T4
                          │
Phase 2: Core Layout       ▼
  T5 ──► T6 ──► T7 ──► T8 ──► T9
                          │
Phase 3: Tab & Split       ▼
  T10 ──► T11 ──► T12 ──► T13
                          │
Phase 4: Drag & Drop       ▼
  T14 ──► T15 ──► T16
                          │
Phase 5: Panels            ▼
  T17 ──► T18 ──► T19
                          │
Phase 6: Responsive        ▼
  T20 ──► T21
                          │
Phase 7: Integration       ▼
  T22 ──► T23 ──► T24 ──► T25
                          │
═══════════════════════════ 增量批次（2026-07-07）═════════════════════
                          │
Phase 8: Tab DnD 修复 (C11) ▼
  T26 ──┐
        │
Phase 9: 诊断 + AppConfig 中心 (C12+C13)
  T27 ──► T28 ──┬──► T29
                └──► T30
```

---

## Phase 1: Foundation — 类型定义 + Store 实现

### T1: 定义 Workbench 类型系统

| 属性 | 值 |
|------|-----|
| **优先级** | P0 (阻塞所有后续任务) |
| **预估** | 2h |
| **依赖** | 无 |
| **契约** | `contracts/domain-models.md` §1-6 |

**产出**:
- `src/shared/types/workbench.ts` — `ModuleDef`, `SidebarTabDef`, `Tab`, `LeafNode`, `SplitBranch`, `SplitNode`, `DropZone`
- `src/shared/types/workbench-events.ts` — `ModuleOpenEvent`, `ModuleCloseEvent`, `TabDragEndEvent`, `LayoutResizeEvent`, `ResponsiveChangeEvent`, `PanelToggleEvent`, `WorkbenchEventMap`, `onWorkbenchEvent()`

**验收**:
- [ ] 所有类型与 `contracts/domain-models.md` 字段 1:1 对齐
- [ ] `SplitNode = LeafNode | SplitBranch` 递归类型正确
- [ ] `DropZone` 包含 9 个字符串字面量
- [ ] `tsc --noEmit` 无错误

---

### T2: 实现 moduleRegistryStore

| 属性 | 值 |
|------|-----|
| **优先级** | P0 |
| **预估** | 1.5h |
| **依赖** | T1 |
| **契约** | `contracts/domain-models.md` §1 (ModuleDef 生命周期) |

**产出**:
- `src/shared/stores/moduleRegistryStore.ts`

**Store 接口**:
```typescript
interface ModuleRegistryState {
  modules: Map<string, ModuleDef>;
  registerModule: (module: ModuleDef) => void;
  unregisterModule: (id: string) => void;
}
```

**行为要求**:
- `registerModule` 幂等覆盖（同 id 再次调用替换旧定义）
- `unregisterModule` 删除条目 + 不关闭已打开的 Tab（由 workbenchStore 监听处理）

**验收**:
- [ ] `registerModule` 后 `modules.size` 增加
- [ ] 重复注册同 id 覆盖旧 ModuleDef
- [ ] `unregisterModule` 后 `modules.has(id) === false`
- [ ] Zustand 订阅者仅在 `modules` Map 变化时重渲染

---

### T3: 扩展 layoutStore

| 属性 | 值 |
|------|-----|
| **优先级** | P0 |
| **预估** | 1.5h |
| **依赖** | T1 |
| **契约** | `contracts/domain-models.md` §4 (LayoutState) |

**产出**:
- 修改 `src/shared/stores/layoutStore.ts`

**新增字段** (基于现有 `LayoutState` 扩展):
```typescript
// 保留现有字段: sidebarCollapsed, bottomPanelOpen, bottomPanelTab, detailPanelTab
// 新增:
sidebarWidth: number;          // 默认 260
rightPanelWidth: number;       // 默认 260
rightPanelOpen: boolean;       // 默认 false
bottomPanelHeight: number;     // 默认 200
isMobile: boolean;             // 默认 false
isTablet: boolean;             // 默认 false
// 新增 actions:
setSidebarWidth: (w: number) => void;   // clamp [200, 400]
setRightPanelWidth: (w: number) => void; // clamp [200, 400]
setBottomPanelHeight: (h: number) => void; // clamp [120, 600]
toggleRightPanel: () => void;
setResponsive: (width: number) => void;
```

**注意**:
- 现有字段 `sidebarCollapsed`, `bottomPanelOpen`, `toggleSidebar`, `toggleBottomPanel` 保留不变
- `bottomPanelTab` 和 `detailPanelTab` 将迁移到 `panelStore`（T4），但暂时保留向后兼容

**验收**:
- [ ] 所有新增字段有默认值且符合 contracts 约束
- [ ] `setSidebarWidth(500)` 被 clamp 到 400
- [ ] `setSidebarWidth(100)` 被 clamp 到 200
- [ ] `setResponsive(700)` 正确设置 `isMobile=true, isTablet=false`
- [ ] 现有使用 `useLayoutStore` 的组件无 broken change

---

### T4: 实现 panelStore + workbenchStore

| 属性 | 值 |
|------|-----|
| **优先级** | P0 |
| **预估** | 3h |
| **依赖** | T1, T2 |
| **契约** | `contracts/domain-models.md` §2-3, §5 |

**产出**:
- `src/shared/stores/panelStore.ts`
- `src/shared/stores/workbenchStore.ts`

**panelStore 接口**:
```typescript
interface PanelState {
  activeSidebarTabByModule: Record<string, string>;
  activeBottomPanelTab: BottomPanelTab;  // 'logs' | 'terminal' | 'output' | 'problems' | 'queue'
  activeRightPanelTab: RightPanelTab;    // 'metadata' | 'properties' | 'tags'
  setActiveSidebarTab: (moduleId: string, tabId: string) => void;
  setActiveBottomPanelTab: (tab: BottomPanelTab) => void;
  setActiveRightPanelTab: (tab: RightPanelTab) => void;
}
```

**workbenchStore 接口** (核心):
```typescript
interface WorkbenchState {
  root: SplitNode;
  activeLeafId: string | null;
  draggingTab: { tabId: string; leafId: string; moduleId: string } | null;
  dropZone: { zone: DropZone; targetLeafId: string; denied: boolean } | null;

  openModule: (moduleId: string, data?: unknown) => void;
  closeTab: (tabId: string) => void;
  closeOtherTabs: (tabId: string) => void;
  closeTabsToRight: (tabId: string) => void;
  moveTab: (tabId: string, targetLeafId: string, index?: number) => void;
  splitTab: (tabId: string, targetLeafId: string, zone: DropZone) => void;
  setActiveTab: (leafId: string, tabId: string) => void;
  setDraggingTab: (info: WorkbenchState['draggingTab']) => void;
  setDropZone: (info: WorkbenchState['dropZone']) => void;
}
```

**workbenchStore 关键 invariant**:
- `openModule` 若已有同 moduleId 的 Tab → 激活而非新建
- `closeTab` 若 Leaf 只剩一个 Tab → Leaf 从 Split 移除 → 若只剩一个 child → 提升
- `splitTab` 从源 Leaf 移除 Tab → 创建新 Leaf → 包裹为 Split
- `moveTab` 中心落点 + 不同 Leaf → 移动 Tab 到目标 Leaf 末尾

**验收**:
- [ ] `openModule('assets')` 创建新 Tab 和 Leaf
- [ ] 重复 `openModule('assets')` 不创建重复 Tab
- [ ] `closeTab` 关闭最后一个 Tab 后 root 为空 Leaf (显示 WelcomePanel)
- [ ] `splitTab` 水平分屏后 root 为 SplitNode(row) 含 2 children
- [ ] `closeOtherTabs` / `closeTabsToRight` 正确过滤
- [ ] Invariant I1-I5 (domain-models.md §3.6) 全部满足

---

## Phase 2: Core Layout — 核心布局组件

### T5: 重构 AppShell + 创建 DesktopShell/MobileShell

| 属性 | 值 |
|------|-----|
| **优先级** | P1 |
| **预估** | 2h |
| **依赖** | T3, T4 |
| **契约** | `contracts/events.md` §6 (`workbench:responsive:change`) |

**产出**:
- 重构 `src/components/layout/AppShell.tsx`
- 新增 `src/components/layout/DesktopShell.tsx`
- 新增 `src/components/layout/MobileShell.tsx`

**AppShell 职责**:
```tsx
function AppShell() {
  const isMobile = useLayoutStore(s => s.isMobile);
  return isMobile ? <MobileShell /> : <DesktopShell />;
}
```

**DesktopShell 布局**:
```
TitleBar + (ActivityBar + Sidebar + ResizeHandle + CenterArea + RightPanel) + ResizeHandle + BottomPanel + StatusBar
```

**MobileShell 布局**:
```
MobileTopBar + MobileMenuOverlay + MobilePageStack
```

**验收**:
- [ ] 桌面视口渲染 `<DesktopShell/>`
- [ ] 移动视口渲染 `<MobileShell/>`
- [ ] 现有 `App.tsx` 路由 `<Route element={<AppShell />}>` 无 broken change
- [ ] `useResponsive` hook 正确触发切换

---

### T6: 创建 ActivityBar

| 属性 | 值 |
|------|-----|
| **优先级** | P1 |
| **预估** | 2h |
| **依赖** | T2, T4 |
| **契约** | `contracts/events.md` §2-3 (`module:open`, `module:close`) |

**产出**:
- `src/components/layout/ActivityBar.tsx`

**行为**:
- 从 `moduleRegistryStore.modules` 读取已注册模块，按 `order` 排序
- 每个模块渲染图标按钮 (48×48px)
- 点击图标 → `workbenchStore.openModule(moduleId)` + `layoutStore.toggleSidebar()`
- 活跃模块图标高亮（蓝色左边框 + 蓝色背景）
- hover 200ms 后显示 tooltip（模块名 + 快捷键）

**验收**:
- [ ] 注册 3 个模块后 ActivityBar 显示 3 个图标
- [ ] 点击图标打开对应模块 Tab
- [ ] 活跃模块图标高亮，其他灰色
- [ ] 点击已高亮图标收起 Sidebar
- [ ] tooltip 延迟显示 200ms

---

### T7: 重构 Sidebar + 创建子组件

| 属性 | 值 |
|------|-----|
| **优先级** | P1 |
| **预估** | 3h |
| **依赖** | T2, T3, T4 |
| **契约** | `contracts/domain-models.md` §1 (SidebarTabDef) |

**产出**:
- 重构 `src/components/layout/Sidebar.tsx`
- 新增 `src/components/layout/SidebarHeader.tsx`
- 新增 `src/components/layout/SidebarTabBar.tsx`
- 新增 `src/components/layout/SidebarContent.tsx`

**Sidebar 职责**:
- 宽度 = `layoutStore.sidebarCollapsed ? 0 : layoutStore.sidebarWidth`
- `transition-[width] duration-200 ease-out`
- 从 `workbenchStore` 获取活跃 Leaf 的活跃 Tab → 查找对应 `moduleId` → 渲染 `moduleDef.sidebarTabs`

**SidebarHeader**: 显示模块名 + 折叠按钮 (▸)
**SidebarTabBar**: 渲染 `sidebarTabs` 的 Tab 标签，点击切换 `panelStore.setActiveSidebarTab`
**SidebarContent**: 渲染 `sidebarTabs[activeTabId].component`

**验收**:
- [ ] 折叠/展开动画 200ms ease-out
- [ ] 切换 ActivityBar 模块时 Sidebar 内容跟随切换
- [ ] SidebarTabBar 可切换 Explorer/Filter Tab
- [ ] SidebarHeader 折叠按钮关闭 Sidebar
- [ ] 保留现有 `Sidebar.tsx` 的文件名但内部完全重写

---

### T8: 创建 ResizeHandle

| 属性 | 值 |
|------|-----|
| **优先级** | P1 |
| **预估** | 2h |
| **依赖** | T3 |
| **契约** | `contracts/events.md` §5 (`workbench:layout:resize`) |

**产出**:
- `src/components/layout/ResizeHandle.tsx`

**Props**:
```typescript
interface ResizeHandleProps {
  direction: 'horizontal' | 'vertical';
  onResize: (delta: number) => void;
  onResizeEnd?: () => void;
  minSize?: number;
  maxSize?: number;
}
```

**行为**:
- mousedown → 全局 mousemove 监听（`requestAnimationFrame` 节流）→ mouseup
- 热区 12px（4px 可视 + ::before/::after 各 4px）
- 拖拽中 cursor 变化 (col-resize / row-resize)
- 释放时 dispatch `workbench:layout:resize` 事件
- 双击重置为默认值

**验收**:
- [ ] 水平拖拽 Sidebar 右侧边框，宽度实时变化
- [ ] 释放后 clamp 到 [200, 400]
- [ ] 拖拽到边界时无法继续
- [ ] 双击恢复默认值

---

### T9: 创建 WorkbenchTabBar

| 属性 | 值 |
|------|-----|
| **优先级** | P1 |
| **预估** | 3h |
| **依赖** | T4 |
| **契约** | `contracts/events.md` §2-4 |

**产出**:
- `src/components/layout/WorkbenchTabBar.tsx`
- `src/components/layout/ContextMenu.tsx`

**WorkbenchTabBar 行为**:
- 读取 `workbenchStore` 中活跃 Leaf 的 `tabs` 数组
- 渲染 Tab 标签（图标 + 标题 + 关闭 × 按钮）
- 活跃 Tab 下划线高亮
- 点击 Tab → `workbenchStore.setActiveTab()`
- 点击 × → `workbenchStore.closeTab()`
- 右键 Tab → 弹出 `ContextMenu`（关闭/关闭其他/关闭右侧/分屏/复制名称）
- Tab 拖拽入口：`draggable=true`, `onDragStart` → 设置 ghost + dataTransfer
- Tab 溢出 → 左右滚动箭头

**ContextMenu 行为**:
- 固定定位，计算溢出调整
- ESC/点击外部关闭
- 菜单项根据上下文动态启用/禁用

**验收**:
- [ ] 打开 3 个模块，TabBar 显示 3 个 Tab
- [ ] 点击 × 关闭 Tab，相邻 Tab 自动激活
- [ ] 右键菜单包含所有选项
- [ ] 只有一个 Tab 时"关闭其他"禁用
- [ ] Tab 溢出时显示滚动箭头
- [ ] Tab 可拖拽（dragstart 触发）

---

## Phase 3: Tab & Split — 分屏系统

### T10: 创建 WorkbenchArea + WelcomePanel

| 属性 | 值 |
|------|-----|
| **优先级** | P1 |
| **预估** | 2h |
| **依赖** | T4 |
| **契约** | `contracts/domain-models.md` §3 (SplitNode) |

**产出**:
- `src/components/layout/WorkbenchArea.tsx`
- `src/components/layout/WelcomePanel.tsx`

**WorkbenchArea 行为**:
- 订阅 `workbenchStore.root`
- 若 root 的 Leaf 无 Tab → 渲染 `WelcomePanel`
- 否则 → 渲染 `SplitRoot`

**WelcomePanel 行为**:
- 居中显示 "欢迎来到 AIGC Media Hub"
- 快捷入口卡片：资产管理 / AI服务 / 任务队列 / 标签 / 插件
- 最近打开列表（如有）
- 点击快捷入口 → `workbenchStore.openModule(moduleId)`

**验收**:
- [ ] 无 Tab 时显示 WelcomePanel
- [ ] 快捷入口卡片可点击打开模块
- [ ] 打开模块后 WelcomePanel 消失

---

### T11: 创建 SplitRoot + TabPane

| 属性 | 值 |
|------|-----|
| **优先级** | P1 |
| **预估** | 3.5h |
| **依赖** | T4, T10 |
| **契约** | `contracts/domain-models.md` §3 (递归 SplitNode) |

**产出**:
- `src/components/layout/SplitRoot.tsx`
- `src/components/layout/TabPane.tsx`

**SplitRoot 行为**:
```tsx
function SplitRoot({ node }: { node: SplitNode }) {
  if (node.type === 'leaf') {
    return <TabPane leaf={node} />;
  }
  // SplitBranch
  return (
    <div style={{ display: 'flex', flexDirection: node.direction }}>
      {node.children.map((child, i) => (
        <Fragment key={child.id}>
          <SplitRoot node={child} />
          {i < node.children.length - 1 && (
            <ResizeHandle direction={node.direction === 'row' ? 'horizontal' : 'vertical'} />
          )}
        </Fragment>
      ))}
    </div>
  );
}
```

**TabPane 行为**:
- 渲染本 Leaf 的 Tab 列表（迷你 TabBar）
- 渲染活跃 Tab 对应的 `ModuleViewRenderer`
- 作为 DnD 落点容器：`onDragOver` / `onDragLeave` / `onDrop`
- 渲染 `DropZoneOverlay`（拖拽中时）

**验收**:
- [ ] 单 Leaf 正确渲染 TabPane
- [ ] Split(row) 水平分屏两个 Leaf
- [ ] Split(column) 垂直分屏两个 Leaf
- [ ] 递归嵌套 Split 正确渲染
- [ ] ResizeHandle 分隔线可拖拽调整 sizes

---

### T12: 创建 ModuleViewRenderer

| 属性 | 值 |
|------|-----|
| **优先级** | P1 |
| **预估** | 1.5h |
| **依赖** | T2, T11 |
| **契约** | `contracts/domain-models.md` §1 (ModuleDef.component) |

**产出**:
- `src/components/layout/ModuleViewRenderer.tsx`

**行为**:
```tsx
function ModuleViewRenderer({ moduleId, tabId }: { moduleId: string; tabId: string }) {
  const moduleDef = useModuleRegistryStore(s => s.modules.get(moduleId));
  if (!moduleDef) return <ErrorState message={`模块 "${moduleId}" 未注册`} />;

  const Component = moduleDef.component;
  return (
    <ErrorBoundary fallback={<ModuleErrorFallback moduleId={moduleId} />}>
      <Suspense fallback={<ModuleSkeleton />}>
        <Component tabId={tabId} />
      </Suspense>
    </ErrorBoundary>
  );
}
```

**验收**:
- [ ] 已注册模块正确渲染
- [ ] 未注册模块显示错误状态
- [ ] 懒加载模块显示 Suspense 骨架屏
- [ ] 模块抛异常被 ErrorBoundary 捕获

---

### T13: 实现 workbenchStore 的完整 SplitNode 操作

| 属性 | 值 |
|------|-----|
| **优先级** | P1 |
| **预估** | 3h |
| **依赖** | T4, T11 |
| **契约** | `contracts/domain-models.md` §3.5-3.6 |

**产出**:
- 完善 `src/shared/stores/workbenchStore.ts` 中的 `splitTab`, `moveTab`, `closeTab` 的递归树操作

**关键算法**:
1. `findLeaf(root, leafId)` — 递归查找 Leaf 节点
2. `removeTab(root, tabId)` — 递归查找并移除 Tab
3. `replaceLeafWithSplit(root, leafId, direction, newLeaf, insertBefore)` — 将单个 Leaf 替换为 Split
4. `mergeLeaf(root, leafId)` — 关闭最后一个 Tab 后清理空 Leaf
5. `collapseSplit(root)` — 若 Split 只剩一个 child，提升为 root

**验收**:
- [ ] 所有 Invariant (I1-I5) 通过单元测试
- [ ] 拖拽分屏后 `sizes` 总和 = 100
- [ ] 关闭最后一个 Tab 后正确显示 WelcomePanel
- [ ] 嵌套分屏的 resize handle 正确更新 sizes

---

## Phase 4: Drag & Drop — 拖拽系统

### T14: 实现九宫格几何计算 + useDragTab Hook

| 属性 | 值 |
|------|-----|
| **优先级** | P1 |
| **预估** | 2h |
| **依赖** | T1 |
| **契约** | `contracts/domain-models.md` §6 (DropZone) |

**产出**:
- `src/shared/utils/dropZone.ts`
- `src/shared/hooks/useDragTab.ts`

**dropZone.ts**:
- `computeDropZone(clientX, clientY, rect, minWidth, minHeight): DropZoneResult`
- `normalizeZone(zone: DropZone): 'center' | 'left' | 'right' | 'up' | 'down'`

**useDragTab Hook**:
- 封装 Tab 拖拽的完整生命周期
- 管理 `draggingTab` 和 `dropZone` 状态
- throttle `dragover` 处理（50ms）
- 返回 `{ onDragStart, onDragOver, onDragLeave, onDrop, onDragEnd, dragState }`

**验收**:
- [ ] `computeDropZone` 正确区分 9 个区域
- [ ] 鼠标在中心区域返回 `{ zone: 'center', denied: false }`
- [ ] 宽度 < 600 时水平分屏返回 `denied: true`
- [ ] `normalizeZone` 正确将四角映射到主边

---

### T15: 创建 DropZoneOverlay

| 属性 | 值 |
|------|-----|
| **优先级** | P1 |
| **预估** | 2h |
| **依赖** | T14, T11 |
| **契约** | `contracts/domain-models.md` §6.3-6.4 |

**产出**:
- `src/components/layout/DropZoneOverlay.tsx`

**行为**:
- 3×3 CSS Grid overlay，覆盖在 TabPane 之上
- 当前 hover 的格子高亮（蓝色半透明 + 边框）
- 被拒绝的格子灰色 + `cursor: not-allowed`
- 中心格子显示"合并到此处"
- 边缘格子显示"分屏到左/右/上/下"
- 仅在 `draggingTab !== null` 时渲染

**验收**:
- [ ] 拖拽 Tab 进入 TabPane 时 overlay 出现
- [ ] 鼠标在不同区域移动时高亮跟随
- [ ] 拖拽离开 TabPane 时 overlay 消失（150ms fade-out）
- [ ] 边界拒绝时格子变灰

---

### T16: 集成 DnD 到 WorkbenchTabBar + TabPane

| 属性 | 值 |
|------|-----|
| **优先级** | P1 |
| **预估** | 3h |
| **依赖** | T9, T11, T14, T15 |
| **契约** | `contracts/events.md` §4 (`workbench:tab:drag-end`) |

**产出**:
- 修改 `WorkbenchTabBar.tsx` — 添加 `onDragStart`
- 修改 `TabPane.tsx` — 添加 `onDragOver`/`onDrop`
- 修改 `workbenchStore.ts` — 集成 `splitTab`/`moveTab` 调用

**行为**:
- Tab 拖拽开始 → ghost 创建 + `setDragImage`
- 拖拽到 TabPane → overlay 显示 + 九宫格高亮
- 中心落点 → `workbenchStore.moveTab()`
- 边缘落点 → `workbenchStore.splitTab()`
- 释放 → ghost 消失 + overlay 消失 + dispatch `workbench:tab:drag-end`
- ESC / 拖到窗口外 → 取消

**验收**:
- [ ] 完整拖拽流程：抓起 → 悬浮 → 落点高亮 → 释放 → 分屏结果
- [ ] 中心落点合并 Tab
- [ ] 右侧落点水平分屏
- [ ] 下方落点垂直分屏
- [ ] ESC 取消拖拽，布局不变
- [ ] 移动端不触发拖拽

---

## Phase 5: Panels — 面板组件

### T17: 创建 BottomPanel + BottomPanelTabBar + BottomPanelContent

| 属性 | 值 |
|------|-----|
| **优先级** | P2 |
| **预估** | 3h |
| **依赖** | T3, T4 |
| **契约** | `contracts/events.md` §7 (`workbench:panel:toggle`) |

**产出**:
- `src/components/layout/BottomPanel.tsx`
- `src/components/layout/BottomPanelTabBar.tsx`
- `src/components/layout/BottomPanelContent.tsx`

**行为**:
- 高度 = `layoutStore.bottomPanelOpen ? layoutStore.bottomPanelHeight : 0`
- `transition-[height] duration-200 ease-out`
- 5 个 Tab：日志/终端/输出/问题/队列
- 点击 Tab → `panelStore.setActiveBottomPanelTab()`
- 折叠按钮 ∧
- 上方 ResizeHandle 拖拽调整高度
- StatusBar 联动：点击状态栏计数 → 展开 + 切换到对应 Tab

**各 Tab 内容**:
- 日志：占位（预留虚拟滚动日志列表）
- 终端：占位（"终端功能预留 — Phase 2 实现"）
- 输出：占位
- 问题：占位（预留诊断问题列表）
- 队列：占位（预留任务队列表格）

**验收**:
- [ ] 点击 StatusBar 展开按钮 → 面板 slide-up
- [ ] 折叠按钮 → 面板 slide-down
- [ ] Tab 切换正确
- [ ] 拖拽分隔线调整高度
- [ ] 高度 clamp [120, 600]
- [ ] 所有 5 个 Tab 都有占位内容

---

### T18: 创建 RightPanel (Phase 1 占位壳)

| 属性 | 值 |
|------|-----|
| **优先级** | P3 (Phase 1 仅占位) |
| **预估** | 1.5h |
| **依赖** | T3, T4 |
| **契约** | `contracts/domain-models.md` §5 |

**产出**:
- `src/components/layout/RightPanel.tsx`

**行为**:
- 宽度 = `layoutStore.rightPanelOpen ? layoutStore.rightPanelWidth : 0`
- 3 个 Tab 占位：元数据/属性/标签
- 折叠按钮
- 左侧 ResizeHandle 拖拽调整宽度
- Phase 1 内容为占位文本

**验收**:
- [ ] 默认折叠（宽度 0）
- [ ] 展开/折叠动画
- [ ] 3 个 Tab 可切换
- [ ] 宽度拖拽 clamp [200, 400]

---

### T19: 扩展 StatusBar

| 属性 | 值 |
|------|-----|
| **优先级** | P2 |
| **预估** | 1.5h |
| **依赖** | T3, T4, T17 |
| **契约** | `contracts/events.md` §7 |

**产出**:
- 修改 `src/components/layout/StatusBar.tsx`

**新增显示项**:
- 连接状态指示器 (🟢/🟡/🔴)
- 资产计数（点击 → 打开资产模块）
- 任务计数（点击 → 展开 BottomPanel + 切换到队列 Tab）
- 当前模型
- 版本号
- BottomPanel 展开/折叠按钮

**验收**:
- [ ] 所有指示器正确显示
- [ ] 点击任务计数 → BottomPanel 展开 + 队列 Tab
- [ ] 点击资产计数 → 打开资产模块
- [ ] 展开/折叠按钮切换 BottomPanel

---

## Phase 6: Responsive — 响应式适配

### T20: 实现 useResponsive Hook

| 属性 | 值 |
|------|-----|
| **优先级** | P1 |
| **预估** | 1.5h |
| **依赖** | T3 |
| **契约** | `contracts/events.md` §6 |

**产出**:
- `src/shared/hooks/useResponsive.ts`

**行为**:
- 使用 `window.matchMedia` 监听断点变化
- 调用 `layoutStore.setResponsive(width)` 更新 `isMobile`/`isTablet`
- 跨断点时 dispatch `workbench:responsive:change` CustomEvent

**验收**:
- [ ] 初始加载时正确检测断点
- [ ] 窗口 resize 时正确更新
- [ ] 跨断点时 dispatch 事件

---

### T21: 实现 MobileShell + MobileTopBar + MobileMenuOverlay + MobilePageStack

| 属性 | 值 |
|------|-----|
| **优先级** | P1 |
| **预估** | 3h |
| **依赖** | T5, T20 |
| **契约** | spec.md §10.2 |

**产出**:
- 完善 `src/components/layout/MobileShell.tsx`（含子组件）

**行为**:
- MobileTopBar：汉堡按钮 ☰ + 应用标题
- MobileMenuOverlay：从左侧滑出，显示模块列表，半透明遮罩
- MobilePageStack：当前打开的模块全屏渲染
- 点击模块 → 关闭菜单，全屏显示模块
- 模块内返回按钮 → 返回模块列表
- 移动端禁用分屏和拖拽

**验收**:
- [ ] < 768px 视口渲染 MobileShell
- [ ] 汉堡菜单滑出/滑入动画
- [ ] 选择模块后全屏渲染
- [ ] 返回按钮回到模块列表
- [ ] 遮罩点击关闭菜单

---

## Phase 7: Integration — 集成与收尾

### T22: 重构 TitleBar + 路由调整

| 属性 | 值 |
|------|-----|
| **优先级** | P1 |
| **预估** | 2h |
| **依赖** | T5, T6 |
| **契约** | spec.md §2 |

**产出**:
- 修改 `src/components/layout/TitleBar.tsx`
- 修改 `src/App.tsx`

**TitleBar 重构**:
- 移除路由导航 Tab（迁移到 WorkbenchTabBar）
- 保留：应用标题 + 全局搜索入口 + 命令面板入口 + 窗口按钮占位

**App.tsx 路由调整**:
- 保留 `<Route element={<AppShell />}>` 包裹
- 移除各页面路由（或改为重定向到 `/workbench`）
- 添加 `/workbench` 路由（默认）
- 保留 `/diagnostic-test`、`/plugins/:pluginId/*`、`*` (404)

**验收**:
- [ ] TitleBar 不再包含页面导航
- [ ] 现有路由不 broken（至少 `/` 和 `/diagnostic-test` 可访问）
- [ ] Workbench 模式下所有模块通过 ActivityBar 打开

---

### T23: 添加 localStorage 持久化

| 属性 | 值 |
|------|-----|
| **优先级** | P2 |
| **预估** | 1.5h |
| **依赖** | T3 |
| **契约** | `contracts/domain-models.md` §4.5 |

**产出**:
- 在 `layoutStore` 中添加 Zustand `persist` middleware 或手动持久化

**持久化字段**:
- `amh.workbench.sidebarWidth`
- `amh.workbench.sidebarCollapsed`
- `amh.workbench.rightPanelWidth`
- `amh.workbench.rightPanelOpen`
- `amh.workbench.bottomPanelHeight`
- `amh.workbench.bottomPanelOpen`

**不持久化**: `isMobile`, `isTablet`

**验收**:
- [ ] 刷新页面后 Sidebar 宽度保持
- [ ] 刷新页面后 BottomPanel 折叠状态保持
- [ ] 移动端状态不持久化

---

### T24: 添加键盘快捷键

| 属性 | 值 |
|------|-----|
| **优先级** | P3 |
| **预估** | 2h |
| **依赖** | T6, T9, T11, T17 |
| **契约** | prototypes/side-effects.md §4 |

**产出**:
- `src/shared/hooks/useWorkbenchShortcuts.ts`

**快捷键**:
- `⌘+B` — 切换 Sidebar
- `⌘+J` — 切换 BottomPanel
- `⌘+W` — 关闭当前 Tab
- `⌘+\` — 水平分屏
- `⌘+⇧+\` — 垂直分屏
- `⌘+1~5` — 切换 ActivityBar 第 1~5 个模块
- `Esc` — 关闭 Lightbox / 右键菜单 / 取消拖拽

**验收**:
- [ ] 所有快捷键在桌面端可用
- [ ] 移动端不触发快捷键
- [ ] `⌘+B` 切换 Sidebar 折叠

---

### T25: 组件测试 + E2E 验证

| 属性 | 值 |
|------|-----|
| **优先级** | P1 |
| **预估** | 6h |
| **依赖** | T1-T24 |
| **契约** | spec.md §11-13 |

**产出**:
- `src/components/layout/__tests__/` — Vitest 组件测试

**测试覆盖**:
| 测试文件 | 测试内容 | 数量 |
|----------|---------|------|
| `ActivityBar.test.tsx` | 图标渲染、点击展开、高亮状态 | ≥ 3 |
| `Sidebar.test.tsx` | 折叠/展开、Tab 切换 | ≥ 3 |
| `WorkbenchTabBar.test.tsx` | Tab 渲染、关闭、右键菜单 | ≥ 4 |
| `WorkbenchArea.test.tsx` | WelcomePanel、SplitRoot 渲染 | ≥ 2 |
| `SplitRoot.test.tsx` | Leaf/Split 递归渲染、ResizeHandle | ≥ 3 |
| `TabPane.test.tsx` | Tab 列表、ModuleViewRenderer | ≥ 2 |
| `BottomPanel.test.tsx` | 折叠/展开、Tab 切换 | ≥ 3 |
| `ResizeHandle.test.tsx` | 拖拽、clamp、双击重置 | ≥ 3 |
| `dropZone.test.ts` | computeDropZone、normalizeZone | ≥ 5 |
| `workbenchStore.test.ts` | openModule、closeTab、splitTab、moveTab、invariants | ≥ 8 |
| `layoutStore.test.ts` | 扩展字段、clamp、响应式 | ≥ 4 |
| `panelStore.test.ts` | Tab 切换、默认值 | ≥ 3 |
| `moduleRegistryStore.test.ts` | 注册、覆盖、注销 | ≥ 3 |

**E2E 场景** (Playwright — 手动验证):
- [ ] E2E-1: 资产模块嵌入工作区 (spec §13)
- [ ] E2E-2: 多模块并行工作 (spec §13)
- [ ] E2E-3: 响应式布局验证 (spec §13)

**验收**:
- [ ] 所有组件测试通过 (≥ 40 tests)
- [ ] `tsc --noEmit` 0 errors
- [ ] 3 个 E2E 场景手动验证通过

---

## 任务汇总

| Phase | 任务数 | 预估总工时 | 关键产出 |
|-------|:------:|-----------|---------|
| Phase 1: Foundation | 4 | 8h | 类型系统 + 4 个 Store |
| Phase 2: Core Layout | 5 | 12h | ActivityBar + Sidebar + TabBar + ResizeHandle |
| Phase 3: Tab & Split | 4 | 10h | SplitRoot + TabPane + ModuleViewRenderer + SplitNode 操作 |
| Phase 4: Drag & Drop | 3 | 7h | 九宫格算法 + DropZoneOverlay + DnD 集成 |
| Phase 5: Panels | 3 | 6h | BottomPanel + RightPanel + StatusBar |
| Phase 6: Responsive | 2 | 4.5h | useResponsive + MobileShell |
| Phase 7: Integration | 4 | 11.5h | 路由调整 + 持久化 + 快捷键 + 测试 |
| **小计（基线）** | **25** | **~59h** | |
| Phase 8: Tab DnD 修复（C11） | 1 | 2h | useDragTab 集成 + activeTabId 订阅修复 |
| Phase 9: 诊断 + AppConfig 中心（C12+C13） | 4 | 10.5h | appConfigStore + SystemSettingsPage + 持久化 + E2E |
| **总计（含增量）** | **30** | **~71.5h** | |

---

## 关键里程碑

| 里程碑 | 完成条件 | 预计 |
|--------|---------|------|
| M1: Store Ready | T1-T4 完成 + Store 单元测试通过 | Day 2 |
| M2: Layout Visible | T5-T9 完成 + 桌面 Workbench 布局可见 | Day 5 |
| M3: Split Working | T10-T13 完成 + 分屏操作可用 | Day 8 |
| M4: DnD Working | T14-T16 完成 + 拖拽分屏可用 | Day 10 |
| M5: Full Feature | T17-T24 完成 + 响应式 + 面板 | Day 13 |
| M6: QA Pass | T25 完成 + 所有测试通过 | Day 15 |
| **M7: 增量 DnD 修复** | **T26 完成 + useDragTab/workbenchStore 8 case 通过 + E2E-1** | **Day 17** |
| **M8: 增量配置中心** | **T27-T30 完成 + 6+3 contract test + 4 E2E** | **Day 20** |

---

## Phase 8: Tab DnD 修复（C11 — 问题 1+2）

### T26: 修复 useDragTab 集成 + activeTabId 响应式

| 属性 | 值 |
|------|-----|
| **优先级** | P0 (阻塞 02 嵌入) |
| **预估** | 2h |
| **依赖** | T1-T16（已有） |
| **契约** | `contracts/api-contracts.md` §Y.1+§Y.2 |
| **闭环** | P0-1 + P0-2 |

**产出**：
- `src/components/layout/WorkbenchTabBar.tsx` — 引入 useDragTab.onDragStart/onDragEnd
- `src/components/layout/TabPane.tsx` — 引入 useDragTab.onDragOver/onDragLeave/onDrop
- `src/shared/stores/workbenchStore.ts` — 新增 `selectActiveTabId(leafId)` selector
- `src/__tests__/contract/useDragTab.test.ts` — 已存在，需 4 case 通过
- `src/__tests__/contract/workbenchStore.activeTabId.test.ts` — 已存在，需 4 case 通过

**验收**：
- [ ] workbenchStore.dropZone 在 onDragOver 期间实时更新
- [ ] WorkbenchTabBar 调用 useDragTab.onDragStart
- [ ] TabPane 调用 useDragTab.onDragOver
- [ ] activeTabId 用 useShallow 订阅，切换 Tab 后 selector 立即返回新值
- [ ] 4 + 4 contract test 全部通过

**关键变更**：
```typescript
// WorkbenchTabBar.tsx
const { onDragStart, onDragEnd } = useDragTab({ tab, leafId });
// 用 useShallow 组合 selector
const { tabs, activeTabId } = useWorkbenchStore(
  useShallow(s => ({
    tabs: activeLeaf?.tabs ?? [],
    activeTabId: s.activeTabId,
  }))
);
```

```typescript
// TabPane.tsx
const { onDragOver, onDragLeave, onDrop } = useDragTab({ tab, leafId: leaf.id });
```

```typescript
// workbenchStore.ts (新增)
export const selectActiveTabId = (leafId: string) => (s: WorkbenchState): string | null => {
  const leaf = findLeaf(s.root, leafId);
  return leaf?.activeTabId ?? null;
};
```

---

## Phase 9: 诊断模块 + AppConfig 中心（C12 + C13 — 问题 3+4）

### T27: 实现 useAppConfigStore + diagnostic 模块注册

| 属性 | 值 |
|------|-----|
| **优先级** | P0 |
| **预估** | 3h |
| **依赖** | T26 |
| **契约** | `contracts/api-contracts.md` §X.1+§X.2 / `contracts/validation-rules.md` §X |
| **闭环** | P0-3 |

**产出**：
- `src/shared/stores/appConfigStore.ts`（Zustand + persist + Zod 校验）
- `src/shared/hooks/useModuleConfig.ts`
- `src/shared/errors/codes.ts`（E_CONFIG_* 错误码定义）
- `src/shared/module-registry.tsx` — 添加 diagnostic 条目
- `src/__tests__/contract/useAppConfigStore.test.ts` — 已存在，需 6 case 通过
- `src/__tests__/contract/useModuleConfig.test.ts` — 已存在，需 3 case 通过

**验收**：
- [ ] getSetting/setSetting 通过 Zod 校验，失败抛 E_CONFIG_*
- [ ] persist 写入 localStorage `app-config:v1`
- [ ] diagnostic 模块出现在 ActivityBar（默认）
- [ ] `setSetting('ui.diagnosticModuleEnabled', false)` 后 ActivityBar 不再显示 diagnostic
- [ ] 路由 `/diagnostic-test` 仍可访问
- [ ] 6 + 3 contract test 全部通过

**关键代码（appConfigStore）**：
```typescript
// src/shared/stores/appConfigStore.ts
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { z } from 'zod';

const AppConfigSchema = z.object({
  ui: z.object({
    theme: z.enum(['light', 'dark', 'system']).default('system'),
    diagnosticModuleEnabled: z.boolean().default(true),
  }),
  workbench: z.object({
    sidebarWidth: z.number().min(200).max(400).default(260),
    bottomPanelCollapsed: z.boolean().default(true),
  }),
});

export type AppConfig = z.infer<typeof AppConfigSchema>;

export const useAppConfigStore = create<AppConfig & {
  getSetting: <K extends keyof AppConfig>(key: K) => AppConfig[K];
  setSetting: <K extends keyof AppConfig>(key: K, value: AppConfig[K]) => void;
}>()(
  persist(
    (set, get) => ({
      ...AppConfigSchema.parse({}),
      getSetting: (key) => get()[key],
      setSetting: (key, value) => {
        const parsed = AppConfigSchema.deepPartial().parse({ [key]: value });
        set({ [key]: parsed[key] } as any);
        window.dispatchEvent(new CustomEvent('app-config:change', { detail: { key, value } }));
      },
    }),
    {
      name: 'app-config:v1',
      storage: createJSONStorage(() => localStorage),
    }
  )
);
```

**关键代码（diagnostic 注册）**：
```typescript
// src/shared/module-registry.tsx (增量)
registerModule({
  id: 'diagnostic',
  name: '诊断',
  icon: Activity,
  order: 100,
  component: lazy(() => import('@/pages/DiagnosticTestPage')),
  sidebarTabs: [
    { id: 'overview', label: '总览', component: DiagnosticOverview },
  ],
});
```

**ActivityBar 订阅（消费侧）**：
```typescript
const diagnosticEnabled = useAppConfigStore(s => s.getSetting('ui').diagnosticModuleEnabled);
{diagnosticEnabled && <ActivityBarIcon moduleId="diagnostic" />}
```

---

### T28: 实现系统设置页 UI（C13）

| 属性 | 值 |
|------|-----|
| **优先级** | P0 |
| **预估** | 4h |
| **依赖** | T27 |
| **契约** | `contracts/domain-models.md` §9 / `contracts/validation-rules.md` §X |
| **闭环** | P0-4 |

**产出**：
- `src/pages/SettingsPage.tsx`（5 分类 + 搜索 + 设置项列表）
- `src/components/settings/SettingItem.tsx`（5 控件分支）
- `src/components/settings/CategoryNav.tsx`
- `src/components/settings/SearchBar.tsx`
- `src/components/layout/ActivityBar.tsx` — 追加齿轮入口
- `src/components/layout/WorkbenchTabBar.tsx` — 注入 SettingsPage Tab
- `src/components/layout/__tests__/SettingsPage.test.tsx`（集成测试）
- `src/components/settings/__tests__/SettingItem.test.tsx`

**验收**：
- [ ] 点击 ActivityBar 齿轮 → Workbench 出现「系统设置」Tab
- [ ] 5 分类渲染正确（外观/工作台/编辑器/扩展/关于）
- [ ] 至少 3 个 switch 配置项（theme / diagnosticModuleEnabled / bottomPanelCollapsed）
- [ ] 搜索框过滤生效
- [ ] 设置变更通过 CustomEvent 'app-config:change' 派发
- [ ] vitest 通过 + tsc --noEmit 无错误

**SettingItem 5 控件分支**：
```typescript
type ConfigControlType = 'switch' | 'select' | 'slider' | 'text' | 'number';

function SettingItem({ field }: { field: ConfigFieldDef }) {
  switch (field.type) {
    case 'switch':  return <Switch checked={field.value} onChange={...} />;
    case 'select':  return <Select value={field.value} options={field.options} onChange={...} />;
    case 'slider':  return <Slider min={field.min} max={field.max} step={field.step} value={field.value} onChange={...} />;
    case 'text':    return <Input type="text" value={field.value} onChange={...} />;
    case 'number':  return <Input type="number" min={field.min} max={field.max} value={field.value} onChange={...} />;
  }
}
```

---

### T29: 持久化集成 + 跨标签页同步

| 属性 | 值 |
|------|-----|
| **优先级** | P0 |
| **预估** | 1.5h |
| **依赖** | T27, T28 |
| **契约** | `contracts/api-contracts.md` §X.3 |
| **闭环** | P0-4 持久化部分 |

**产出**：
- `src/shared/stores/appConfigStore.ts` — 添加 `storage` 事件监听
- `src/__tests__/integration/appConfig.persist.test.ts`

**验收**：
- [ ] setSetting 后刷新页面，配置保持
- [ ] 标签页 A 改 theme → 标签页 B 自动更新
- [ ] persist test 通过

**关键代码（跨标签页同步）**：
```typescript
// appConfigStore.ts (增量)
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'app-config:v1' && e.newValue) {
      useAppConfigStore.setState(JSON.parse(e.newValue).state);
    }
  });
}
```

---

### T30: 端到端验收（4 E2E 场景）

| 属性 | 值 |
|------|-----|
| **优先级** | P0 |
| **预估** | 2h |
| **依赖** | T26-T29 |
| **契约** | spec.md §15 E2E |
| **闭环** | P0-1~P0-5 全部 |

**产出**：
- `e2e/tab-dnd.spec.ts`（Playwright）
- `e2e/settings-page.spec.ts`
- `e2e/diagnostic-toggle.spec.ts`
- `e2e/responsive-config.spec.ts`

**验收**：
- [ ] 拖拽 AI 服务 Tab → 资产管理 Tab 右侧 → 出现左右分屏
- [ ] 设置页关闭诊断 → 重新加载 → 诊断图标不显示
- [ ] 切换 dark/light theme → 所有面板颜色正确切换
- [ ] Sidebar 宽度 260 → 350 → 设置页显示 workbench.sidebarWidth=350

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本：25 个任务，7 个 Phase，6 个里程碑 |
| 2026-07-07 | 增量批次：追加 Phase 8（T26） + Phase 9（T27~T30）共 5 个任务，~12.5h；总计 30 个任务，8 个里程碑；关联 C11/C12/C13 + spec §15 |
| 2026-07-07 | C14 增量批次：追加 Phase 10（T31~T36）共 6 个任务，~3.5 天；总计 36 个任务，9 个里程碑；关联 C14 + spec §16（DnD 体验 vscode 化：Portal-based DropOverlay + 25%/75% 阈值 + 边缘磁吸 + SplitPreview + DragGhost 优化） |

---

## Phase 10: DnD 体验 vscode 化（C14 — 2026-07-07）

> **背景**：本批次为 C14 增量变更，对齐 vscode 拖拽体验。
> 上游：spec §16 / `contracts/domain-models.md` §C14.1-§C14.4 / `contracts/api-contracts.md` §C14.1-§C14.4 / `contracts/events.md` §C14.1-§C14.3 / `contracts/validation-rules.md` §C14.1-§C14.5。
> 下游：implementer 按 T34 → T33 → T32 → T31 → T35 → T36 顺序实现。
> 关联 contract test：`contracts/contract-tests/dropOverlay.test.ts` (6 .todo) / `splitPreview.test.ts` (11 .todo) / `dragGhost.test.ts` (6 .todo) / `dropZoneThresholds.test.ts` (8 .todo) / `dropZoneThresholdsBackwardCompat.test.ts` (5 .todo)。

### T31: DropOverlay 组件实现（Portal-based）

| 属性 | 值 |
|------|-----|
| **优先级** | P1 |
| **预估** | 0.5 天 (4h) |
| **依赖** | T32, T33, T34 |
| **契约** | `contracts/api-contracts.md` §C14.1 / `contracts/domain-models.md` §C14.1 / `contracts/events.md` §C14.1 |
| **闭环** | P0-6 |
| **风险** | LOW |

**产出**:
- `src/components/layout/DropOverlay.tsx`（新增）— Portal 组件，挂载到 `document.body`
- `src/components/layout/DropOverlay.test.tsx`（新增）— 6 个 .todo 测试覆盖

**实现要点**:
- 使用 `createPortal` 把 overlay 挂载到 `document.body`
- 样式：`fixed inset-0 z-50 pointer-events-none`
- 接收 props: `visible` / `targetLeafId` / `dropZone` / `targetRect` / `draggingTab` / `onSplit` / `onCancel`
- `visible=false` 或 `draggingTab=null` 时返回 `null`（卸载）
- 集成 `SplitPreview` 和 `DragGhost` 子组件

**验收**:
- [ ] Portal 节点在 `document.body` 末尾，DOM 查询 `data-testid="drop-overlay"` 存在
- [ ] `draggingTab=null` 时不渲染 portal
- [ ] `visible=true` 时 portal 出现，fixed inset-0 z-50 样式正确
- [ ] 6 个 V-DND-OVERLAY-MOUNT-01 contract test 全部通过
- [ ] `tsc --noEmit` 0 errors

**关键代码（占位）**:
```typescript
// src/components/layout/DropOverlay.tsx
import { createPortal } from 'react-dom';
import { SplitPreview } from './SplitPreview';
import { DragGhost } from './DragGhost';

export function DropOverlay({ visible, dropZone, targetRect, draggingTab }: DropOverlayProps) {
  if (!visible || !draggingTab) return null;
  return createPortal(
    <div data-testid="drop-overlay" className="fixed inset-0 z-50 pointer-events-none">
      {dropZone && targetRect && (
        <SplitPreview targetRect={targetRect} zone={dropZone.zone} denied={dropZone.denied} />
      )}
      <DragGhost tab={draggingTab} />
    </div>,
    document.body,
  );
}
```

---

### T32: SplitPreview 组件实现

| 属性 | 值 |
|------|-----|
| **优先级** | P1 |
| **预估** | 0.5 天 (4h) |
| **依赖** | T34 |
| **契约** | `contracts/api-contracts.md` §C14.4 / `contracts/validation-rules.md` §C14.2 |
| **闭环** | P0-8 |
| **风险** | LOW |

**产出**:
- `src/components/layout/SplitPreview.tsx`（新增）— 实时预览矩形
- `src/components/layout/SplitPreview.test.tsx`（新增）— 11 个 .todo 测试覆盖

**实现要点**:
- props: `targetRect: DOMRect` / `zone: DropZone` / `denied: boolean`
- 计算预览矩形几何（中心 50% / 边缘 50%）
- 颜色映射：
  - 边缘（left/right/up/down + 四角）→ `border-blue-500 bg-blue-500/30`
  - 中心（center）→ `border-green-500 bg-green-500/30`
  - 拒绝（denied）→ `border-gray-400 border-dashed bg-gray-200/30`
- 圆角 `rounded-md` / 边框 `border-2` / `pointer-events-none` / `aria-hidden="true"`

**验收**:
- [ ] 9 个 zone 颜色全部正确（8 蓝 1 绿，denied 灰）
- [ ] denied 状态边框变 dashed
- [ ] `data-testid="split-preview-{zone}"` 唯一标识
- [ ] 11 个 V-DND-PREVIEW-COLOR-01 contract test 全部通过
- [ ] `tsc --noEmit` 0 errors

**关键代码（占位）**:
```typescript
// src/components/layout/SplitPreview.tsx
export function SplitPreview({ targetRect, zone, denied }: SplitPreviewProps) {
  const style = computePreviewStyle(targetRect, zone);
  const colorClass = denied
    ? 'border-gray-400 border-dashed bg-gray-200/30'
    : zone === 'center'
    ? 'border-green-500 bg-green-500/30'
    : 'border-blue-500 bg-blue-500/30';
  return (
    <div
      data-testid={`split-preview-${zone}`}
      className={`fixed pointer-events-none ${colorClass} border-2 rounded-md`}
      style={style}
      aria-hidden="true"
    />
  );
}
```

---

### T33: DragGhost 组件实现

| 属性 | 值 |
|------|-----|
| **优先级** | P1 |
| **预估** | 0.5 天 (4h) |
| **依赖** | T32 |
| **契约** | `contracts/api-contracts.md` §C14.4 / `contracts/validation-rules.md` §C14.3 |
| **闭环** | P0-9 |
| **风险** | LOW |

**产出**:
- `src/components/layout/DragGhost.tsx`（新增）— 自定义 div ghost
- `src/components/layout/DragGhost.test.tsx`（新增）— 6 个 .todo 测试覆盖

**实现要点**:
- props: `tab: { tabId, moduleId, title, icon? }`
- 自定义 div（不再用 `cloneNode` + `setDragImage`）
- 样式：`fixed pointer-events-none z-[51] border border-blue-400 rounded-md shadow-lg bg-background/85 px-3 py-1.5 text-sm font-medium flex items-center gap-2 opacity-85`
- 默认 `transform: translate(-9999px, -9999px)` 隐藏
- useDragTab 在 dragover 中通过 ref 跟手更新 `transform`

**验收**:
- [ ] `data-testid="drag-ghost"` 存在
- [ ] 默认 transform 隐藏
- [ ] dragover 中 transform 跟手更新（rAF 节流）
- [ ] dragstart → ghost 存在，dragend → ghost 移除
- [ ] 6 个 V-DND-GHOST-VISIBLE-01 contract test 全部通过
- [ ] `tsc --noEmit` 0 errors

**关键代码（占位）**:
```typescript
// src/components/layout/DragGhost.tsx
export function DragGhost({ tab }: DragGhostProps) {
  return (
    <div
      data-testid="drag-ghost"
      className="fixed pointer-events-none z-[51] border border-blue-400 rounded-md
                 shadow-lg bg-background/85 px-3 py-1.5 text-sm font-medium
                 flex items-center gap-2 opacity-85"
      style={{ transform: 'translate(-9999px, -9999px)' }}
    >
      {tab.icon && <span className="text-base">{tab.icon}</span>}
      <span>{tab.title}</span>
    </div>
  );
}
```

---

### T34: computeDropZone 阈值参数化

| 属性 | 值 |
|------|-----|
| **优先级** | P0 (阻塞 T31/T32/T33) |
| **预估** | 0.5 天 (4h) |
| **依赖** | 无（纯函数扩展） |
| **契约** | `contracts/api-contracts.md` §C14.2 / `contracts/validation-rules.md` §C14.1 |
| **闭环** | P0-7 + P0-10 |
| **风险** | LOW |

**产出**:
- `src/shared/utils/dropZone.ts`（修改）— 追加 `thresholds` / `feasibilityRect` 参数
- `src/shared/constants/dnd.ts`（新增）— `DEFAULT_THRESHOLDS` / `DEFAULT_GHOST_STYLE` 常量
- `src/shared/utils/__tests__/dropZoneThresholds.test.ts`（新增）— 8 个 .todo
- `src/shared/utils/__tests__/dropZoneThresholdsBackwardCompat.test.ts`（新增）— 5 个 .todo

**实现要点**:
- 新增 `DropZoneThresholds` interface（`primaryStart` / `primaryEnd`）
- `DEFAULT_THRESHOLDS = Object.freeze({ primaryStart: 0.25, primaryEnd: 0.75 })`
- 完整签名：`computeDropZone(clientX, clientY, rect, feasibilityRect?, thresholds?, minWidth?, minHeight?)`
- 向后兼容 C13 旧调用（thresholds 取默认）
- `feasibilityRect` 用于嵌套分屏下的可用空间判断

**验收**:
- [ ] colLeft=0.25 → left，colRight=0.75 → right，中心 0.5,0.5 → center
- [ ] 显式传 0.33/0.66 阈值 → 行为与 C13 等价
- [ ] 8 个 V-DND-THRESH-01 + 5 个 V-DND-THRESH-02 contract test 全部通过
- [ ] 旧 C13 调用（不带 thresholds）行为不变
- [ ] `Object.freeze(DEFAULT_THRESHOLDS)` 防止意外修改
- [ ] `tsc --noEmit` 0 errors

**关键代码（占位）**:
```typescript
// src/shared/utils/dropZone.ts
export interface DropZoneThresholds {
  readonly primaryStart: number;
  readonly primaryEnd: number;
}

export const DEFAULT_THRESHOLDS: DropZoneThresholds = Object.freeze({
  primaryStart: 0.25,
  primaryEnd: 0.75,
});

export function computeDropZone(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  feasibilityRect?: DOMRect,
  thresholds: DropZoneThresholds = DEFAULT_THRESHOLDS,
  minWidth = 300,
  minHeight = 200,
): DropZoneResult {
  // 见 design.md §C14.2 完整实现
}
```

---

### T35: useDragTab Hook 扩展 + WorkbenchArea 集成

| 属性 | 值 |
|------|-----|
| **优先级** | P0 (顶层集成) |
| **预估** | 1 天 (8h) |
| **依赖** | T31, T32, T33, T34 |
| **契约** | `contracts/api-contracts.md` §C14.3 / `contracts/events.md` §C14.1-§C14.2 |
| **闭环** | P0-6 ~ P0-10 全部 |
| **风险** | MEDIUM (跨组件集成) |

**产出**:
- `src/shared/hooks/useDragTab.ts`（修改）— 返回值扩展 `dropOverlayState` / `dragGhostState`
- `src/components/layout/WorkbenchArea.tsx`（修改）— 挂载 `DropOverlay`
- `src/components/layout/WorkbenchTabBar.tsx`（修改）— 移除 cloneNode 路径，引入 `useDragTab`
- `e2e/dnd-vscode.spec.ts`（新增）— Puppeteer E2E (E2E-DND-VSC-01/02/03)

**实现要点**:
- useDragTab 返回值扩展：
  - `dropOverlayState: { visible: boolean; targetRect: DOMRect | null; dropZone: DropZoneResult | null }`
  - `dragGhostState: { tab: Tab | null; clientX: number; clientY: number }`
- rAF 节流（16ms）内更新 dropZone / dragGhost position
- `pointermove` 中直接更新 ghost DOM 元素的 `transform`
- WorkbenchArea 顶层挂载 `<DropOverlay {...dropOverlayState} draggingTab={dragGhostState.tab} />`
- WorkbenchTabBar 移除 `setDragImage(cloneNode(...))` 路径

**验收**:
- [ ] 拖拽 AI 服务 Tab → 资产 Tab 右侧 → 实时看到 blue-500 preview 矩形
- [ ] 边缘 25% 区域立即高亮（无延迟）
- [ ] 拖拽期间 ghost 跟手移动（rAF 节流 16ms）
- [ ] 释放后 overlay 消失，状态清空
- [ ] E2E-DND-VSC-01/02/03 三个 Playwright 场景通过
- [ ] 跨 Leaf 拖拽正常（无父级 transform 干扰）
- [ ] 嵌套分屏下 inner Leaf 拖拽正常（Portal 跨所有 SplitNode）

**关键变更（useDragTab）**:
```typescript
// src/shared/hooks/useDragTab.ts (增量)
return {
  // ... 既有字段
  dropOverlayState: {
    visible: draggingTab !== null,
    targetRect,
    dropZone,
  },
  dragGhostState: {
    tab: draggingTab,
    clientX: lastClientX,
    clientY: lastClientY,
  },
};
```

**关键变更（WorkbenchArea）**:
```typescript
// src/components/layout/WorkbenchArea.tsx (增量)
const { dropOverlayState, dragGhostState } = useDragTab({ tab, leafId });
return (
  <>
    <SplitRoot node={root} />
    <DropOverlay {...dropOverlayState} draggingTab={dragGhostState.tab} />
  </>
);
```

---

### T36: 5 个 contract test 骨架填充

| 属性 | 值 |
|------|-----|
| **优先级** | P0 (质量门禁) |
| **预估** | 0.5 天 (4h) |
| **依赖** | T31-T35 |
| **契约** | `contracts/contract-tests/*.test.ts`（已存在 5 个 .test.ts + 36 个 .todo） |
| **闭环** | P0-6 ~ P0-10 全部的测试门禁 |
| **风险** | LOW |

**产出**:
- `contracts/contract-tests/dropOverlay.test.ts` — 6 个 .todo 填充
- `contracts/contract-tests/splitPreview.test.ts` — 11 个 .todo 填充
- `contracts/contract-tests/dragGhost.test.ts` — 6 个 .todo 填充
- `contracts/contract-tests/dropZoneThresholds.test.ts` — 8 个 .todo 填充
- `contracts/contract-tests/dropZoneThresholdsBackwardCompat.test.ts` — 5 个 .todo 填充

**实现要点**:
- 36 个 `.todo` 全部填充为实际 test body
- 使用 Vitest + @testing-library/react + jsdom
- 跨模块引用用相对路径 `../../src/components/layout/...`

**验收**:
- [ ] 36 个 contract test 全部通过（`pnpm vitest run contracts/contract-tests`）
- [ ] 测试覆盖：mount/unmount 时序 / 9 区域颜色 / ghost 渲染 / 阈值对称性 / 向后兼容
- [ ] `tsc --noEmit` 0 errors
- [ ] 测试通过率 100%（0 fail / 0 skip）

**测试分布**:

| 测试文件 | 验证闭环 | 用例数 |
|---------|---------|:------:|
| `dropOverlay.test.ts` | P0-6 | 6 |
| `splitPreview.test.ts` | P0-8 | 11 |
| `dragGhost.test.ts` | P0-9 | 6 |
| `dropZoneThresholds.test.ts` | P0-7 | 8 |
| `dropZoneThresholdsBackwardCompat.test.ts` | P0-10 | 5 |
| **合计** | — | **36** |

---

## 任务汇总（更新 — 含 C14 增量）

| Phase | 任务数 | 预估总工时 | 关键产出 |
|-------|:------:|-----------|---------|
| Phase 1: Foundation | 4 | 8h | 类型系统 + 4 个 Store |
| Phase 2: Core Layout | 5 | 12h | ActivityBar + Sidebar + TabBar + ResizeHandle |
| Phase 3: Tab & Split | 4 | 10h | SplitRoot + TabPane + ModuleViewRenderer + SplitNode 操作 |
| Phase 4: Drag & Drop | 3 | 7h | 九宫格算法 + DropZoneOverlay + DnD 集成 |
| Phase 5: Panels | 3 | 6h | BottomPanel + RightPanel + StatusBar |
| Phase 6: Responsive | 2 | 4.5h | useResponsive + MobileShell |
| Phase 7: Integration | 4 | 11.5h | 路由调整 + 持久化 + 快捷键 + 测试 |
| **小计（基线）** | **25** | **~59h** | |
| Phase 8: Tab DnD 修复（C11） | 1 | 2h | useDragTab 集成 + activeTabId 订阅修复 |
| Phase 9: 诊断 + AppConfig 中心（C12+C13） | 4 | 10.5h | appConfigStore + SystemSettingsPage + 持久化 + E2E |
| **小计（C11~C13 增量）** | **5** | **~12.5h** | |
| Phase 10: DnD vscode 化（C14） | 6 | ~28h (~3.5 天) | DropOverlay + SplitPreview + DragGhost + 阈值参数化 + useDragTab 扩展 + 36 个 contract test |
| **总计（含全部增量）** | **36** | **~99.5h** (~12.5 工作日) | |

---

## 关键里程碑（更新 — 含 C14 增量）

| 里程碑 | 完成条件 | 预计 |
|--------|---------|------|
| M1: Store Ready | T1-T4 完成 + Store 单元测试通过 | Day 2 |
| M2: Layout Visible | T5-T9 完成 + 桌面 Workbench 布局可见 | Day 5 |
| M3: Split Working | T10-T13 完成 + 分屏操作可用 | Day 8 |
| M4: DnD Working | T14-T16 完成 + 拖拽分屏可用 | Day 10 |
| M5: Full Feature | T17-T24 完成 + 响应式 + 面板 | Day 13 |
| M6: QA Pass | T25 完成 + 所有测试通过 | Day 15 |
| M7: 增量 DnD 修复 | T26 完成 + useDragTab/workbenchStore 8 case 通过 + E2E-1 | Day 17 |
| M8: 增量配置中心 | T27-T30 完成 + 6+3 contract test + 4 E2E | Day 20 |
| **M9: DnD vscode 化** | **T31-T36 完成 + 36 个 contract test 通过 + 3 Puppeteer E2E** | **Day 24** |

---

## Phase 10 依赖关系图（C14 增量）

```
Phase 10: DnD vscode 化 (C14)
  T34 (computeDropZone 阈值参数化) ──┬──► T32 (SplitPreview)
                                     ├──► T33 (DragGhost)
                                     └──► T31 (DropOverlay)
                                                       │
                                                       ▼
                                              T35 (useDragTab 扩展 + 集成)
                                                       │
                                                       ▼
                                              T36 (5 个 contract test 填充)
```

**关键依赖**:
- T34 是所有 UI 组件的基础（无 thresholds 则 preview/ghost 无法对齐 vscode 25%/75%）
- T31 依赖 T32 + T33（容器依赖子组件）
- T35 顶层集成 T31-T34
- T36 验证 T31-T35 全部实现

**契约引用**:
- T31 → `contracts/api-contracts.md` §C14.1
- T32 → `contracts/api-contracts.md` §C14.4 / `validation-rules.md` §C14.2
- T33 → `contracts/api-contracts.md` §C14.4 / `validation-rules.md` §C14.3
- T34 → `contracts/api-contracts.md` §C14.2 / `validation-rules.md` §C14.1
- T35 → `contracts/api-contracts.md` §C14.3 / `events.md` §C14.1-§C14.2
- T36 → `contracts/contract-tests/*.test.ts` 全部
