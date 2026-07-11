# Prototype: DropOverlay Idle 状态（C14 增量 — baseline 无拖拽）

> **对应 Spec**: `10-app-shell` §1.5 C14.1 / §16.1 BDD-DND-VSC-03 (idle baseline) / §16.5 4 状态原型 / closure-checklist P0-6
> **技术栈**: React 19 + 原生 HTML5 DnD + `<DropOverlay>` 组件（fixed inset:0 z-50）
> **全局常量**: 见 `README.md` 的「全局设计常量」表
> **字符集**: ┌ ┐ └ ┘ ─ │ ├ ┤ ┬ ┴ ┼
> **关联原型**:
> - `drop-overlay-left-preview.md`（拖到左边缘）
> - `drop-overlay-center-merge.md`（拖到中心）
> - `drop-overlay-corner-preview.md`（拖到角落）
> - `tab-dnd-feedback.md`（C11 修复版 9 宫格，差异对照）

---

## 1. 一句话价值主张

`<DropOverlay>` 组件是 C14 新增的全屏透明覆盖层，仅在 `workbenchStore.draggingTab !== null` 时挂载。本原型展示 **idle 状态（baseline 无拖拽）** — DropOverlay 完全不挂载，DOM 中无 `[data-component="drop-overlay"]` / `[data-component="split-preview"]` / `[data-component="drag-ghost"]` 元素；Workbench 正常显示。

---

## 2. 场景清单

| # | 场景 | 对应线框图 | 关联 BDD |
|---|------|-----------|:--------:|
| S1 | 默认无拖拽（baseline）：TabPane 正常显示，DropOverlay 完全不挂载 | 图 1 | INV-DND-VSC-01 |

---

## 3. 线框图

### 图 1：默认无拖拽（baseline — DropOverlay 不挂载）

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ TitleBar  AIGC Media Hub                                          🔍 搜索...  [─][□][×]│
├──────┬───────────────────────┬────────────────────────────────────────────────────────┤
│      │ SidebarHeader         │ WorkbenchTabBar                                        │
│      │ 资产管理              │ [📦 资产管理] [🤖 AI服务] [📋 任务队列] [✕]    + [新建]  │
│      │             [折叠 ▸]  ├────────────────────────────────────────────────────────┤
│ A    │ ┌───────────────────┐ │                                                        │
│ c  📦│ │ [资源] [筛选]      │ │     ┌──────┬──────┬──────┬──────┐                    │
│ t    │ ├───────────────────┤ │     │🖼️     │🎬     │🖼️     │🎬     │                    │
│ i  🤖│ │ 挂载目录           │ │     │gen_01 │scene  │gen_02 │scene  │                    │
│ v    │ │ ▼ 本地 (1,247)   │ │     │.png   │.mp4   │.png   │.mp4   │                    │
│      │ │   ├ 📁 桌面 (520) │ │     └──────┴──────┴──────┴──────┘                    │
│      │ │   └ 📁 下载 (727)│ │                                                        │
│      │ └───────────────────┘ │     (空闲状态：工作区为资产 Gallery 网格)                 │
├──────┴───────────────────────┴────────────────────────────────────────────────────────┤
│ StatusBar  🟢 就绪   资产:1,247  队列:0  模型:sdxl  v0.22.0                            │
└──────────────────────────────────────────────────────────────────────────────────────┘

组件状态：
  workbenchStore.draggingTab === null
  workbenchStore.dropZone === null
  → <DropOverlay> 组件不挂载（条件渲染：{draggingTab && <DropOverlay />}）
  → DOM 中 querySelectorAll('[data-component="drop-overlay"]').length === 0
  → DOM 中 querySelectorAll('[data-component="split-preview"]').length === 0
  → DOM 中 querySelectorAll('[data-component="drag-ghost"]').length === 0
  → 鼠标 cursor: default
  → WorkbenchTabBar Tab 样式：无半透明、无边框高亮
```

---

## 4. 交互说明

| 元素 | 触发条件 | 行为 | 反馈 |
|------|---------|------|------|
| 任何 Tab | 鼠标按下 | `useDragTab.onDragStart` 触发 | `setDraggingTab({...})` → DropOverlay 挂载（详见 left-preview） |
| 任何非 Tab 区域 | 鼠标按下 | 不触发拖拽 | 无反馈 |

> **关键差异 vs C11**：C11 修复版 9 宫格 DropZoneOverlay 是 **TabPane 内部** 覆盖（`absolute inset-0`），C14 DropOverlay 是 **全视口** 覆盖（`fixed inset: 0 z-50`），与 vscode `editorDropOverlay.ts` 行为一致。

---

## 5. 样式说明

| 项 | 值 |
|----|---|
| DropOverlay 挂载条件 | `draggingTab !== null` |
| DropOverlay 挂载方式 | 条件渲染 `{draggingTab && <DropOverlay />}`（root level） |
| DropOverlay z-index | 50（z-50，确保在所有面板之上，但低于系统 Modal/Toast） |
| DropOverlay position | `fixed inset-0`（覆盖整个视口，不受父容器 overflow 影响） |
| DropOverlay 背景 | 默认透明（`bg-transparent`），仅承载 `<SplitPreview>` 高亮矩形 |
| Tab 透明度（idle） | 100%（不变） |
| Ghost image | 不渲染（idle 状态无拖拽） |

---

## 6. 状态变化

| 状态 | 触发条件 | 线框图差异 | 数据需求 |
|------|---------|-----------|---------|
| **idle**（本原型） | `draggingTab === null` | 图 1（无 overlay） | 无 |
| 拖拽中-左侧预览 | `draggingTab !== null` + zone = 'left' | drop-overlay-left-preview | `draggingTab` + `dropZone` |
| 拖拽中-中心合并 | `draggingTab !== null` + zone = 'center' | drop-overlay-center-merge | `draggingTab` + `dropZone` |
| 拖拽中-角落预览 | `draggingTab !== null` + zone = 'topLeft' 等 | drop-overlay-corner-preview | `draggingTab` + `dropZone` |
| 拖拽结束 | drop / dragend / ESC | 回到 idle | 清空 `draggingTab` + `dropZone` |

---

## 7. 数据需求（来自 workbenchStore）

```typescript
// C11 已有字段（C14 沿用）
workbenchStore.draggingTab: { tabId: string; leafId: string; moduleId: string } | null;
workbenchStore.dropZone: { zone: DropZone; targetLeafId: string; denied: boolean } | null;
workbenchStore.setDraggingTab: (info: typeof draggingTab) => void;
workbenchStore.setDropZone: (info: typeof dropZone) => void;

// C14 新增组件（无需新增 store 字段）
// <DropOverlay> 通过 zustand selector 订阅 draggingTab + dropZone
// useWorkbenchStore(useShallow(s => ({ draggingTab: s.draggingTab, dropZone: s.dropZone })))
```

---

## 8. 移交清单（待 ui-ux-pro-max 确认）

```
[ ] z-index 50 是否合适（vscode 用 z-1000，需评估）
[ ] DropOverlay 背景是否需要半透明遮罩（vscode 透明 vs 浅色 5% 遮罩）
[ ] 条件渲染 vs portal 的选择（React Portal 到 body vs 组件树内）
[ ] isMobile === true 时 DropOverlay 是否需要禁用
[ ] ESC 键退出是否需要在 DropOverlay 层面拦截
```
