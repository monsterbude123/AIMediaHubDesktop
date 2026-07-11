# Prototype: DropOverlay 左侧预览（C14 增量 — 拖到左边缘 25%）

> **对应 Spec**: `10-app-shell` §1.5 C14.1/C14.2/C14.3/C14.4 / §16.1 BDD-DND-VSC-01 / §16.5 4 状态原型 / closure-checklist P0-6
> **技术栈**: React 19 + 原生 HTML5 DnD + `<DropOverlay>` + `<SplitPreview>` + 25%/75% 阈值
> **全局常量**: 见 `README.md` 的「全局设计常量」表
> **字符集**: ┌ ┐ └ ┘ ─ │ ├ ┤ ┬ ┴ ┼
> **关联原型**:
> - `drop-overlay-idle.md`（baseline 无拖拽）
> - `drop-overlay-center-merge.md`（拖到中心 50%）
> - `drop-overlay-corner-preview.md`（拖到角落）
> - `tab-dnd-feedback.md`（C11 修复版，差异对照）

---

## 1. 一句话价值主张

鼠标拖拽 Tab 到目标 TabPane 左侧 25% 区域 → `<DropOverlay>` 立即挂载（fixed inset:0 z-50）→ `<SplitPreview>` 在目标 Leaf 左侧 50% 位置显示**蓝色高亮矩形**（bg-blue-500/30 + border-blue-500）→ 鼠标 cursor: move → 释放 → splitTab 执行，root 变为 Split(row)。这是 vscode `editorDropOverlay.ts` 行为的核心复刻。

---

## 2. 场景清单

| # | 场景 | 对应线框图 | 关联 BDD |
|---|------|-----------|:--------:|
| S1 | 拖拽到目标 Leaf 左侧 25% 区域 → DropOverlay + 左侧蓝色 SplitPreview | 图 1 | BDD-DND-VSC-01 / INV-DND-VSC-02 / INV-DND-VSC-03 |

---

## 3. 线框图

### 图 1：拖拽中-左侧预览（hover 左侧 25% 区域 → 左侧 50% 蓝色高亮）

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ TitleBar  AIGC Media Hub                                          🔍 搜索...  [─][□][×]│
├──────┬───────────────────────┬────────────────────────────────────────────────────────┤
│      │ SidebarHeader         │ WorkbenchTabBar                                        │
│      │ 资产管理              │ [📦 资产管理] [🤖 AI服务🔥拖拽中] [📋 任务队列]            │
│      │             [折叠 ▸]  ├────────────────────────────────────────────────────────┤
│ A    │ ┌───────────────────┐ │                                                        │
│ c  📦│ │ [资源] [筛选]      │ │  ┌──────────────┬──────────────────────────────────┐  │
│ t    │ ├───────────────────┤ │  │ ████████████ │                                  │  │
│ i  🤖│ │ 挂载目录           │ │  │ ████████████ │       (目标 Leaf 右侧 50% 区域)  │  │
│ v    │ │ ▼ 本地 (1,247)   │ │  │ ████████████ │                                  │  │
│      │ │   ├ 📁 桌面 (520) │ │  │ ████████████ │       (无 preview, bg-transparent)│  │
│      │ │   └ 📁 下载 (727)│ │  │ ████████████ │                                  │  │
│      │ └───────────────────┘ │  │ ████████████ │                                  │  │
│      │                       │  │ ████████████ │                                  │  │
│      │                       │  ├──────────────┴──────────────────────────────────┤  │
│      │                       │  │        <DropOverlay> 覆盖全视口 (fixed inset:0)   │  │
│      │                       │  │        z-50, bg-transparent, pointer-events: none│  │
│      │                       │  │                                                  │  │
│      │                       │  │   <SplitPreview>                                  │  │
│      │                       │  │     position: absolute                            │  │
│      │                       │  │     left: 目标 Leaf.left + 0px                    │  │
│      │                       │  │     top: 目标 Leaf.top                            │  │
│      │                       │  │     width: 目标 Leaf.width * 0.5                  │  │
│      │                       │  │     height: 目标 Leaf.height * 1.0                │  │
│      │                       │  │     bg-blue-500/30                                │  │
│      │                       │  │     border-2 border-blue-500 border-dashed        │  │
│      │                       │  │     cursor: move                                 │  │
│      │                       │  │                                                  │  │
│      │                       │  │   <DragGhost>  (鼠标位置浮层)                     │  │
│      │                       │  │     [🤖 AI服务]  ← 自定义 div, border + rounded    │  │
│      │                       │  │     shadow-xl, opacity 0.85                      │  │
│      │                       │  │     position: absolute, left: clientX + 8px       │  │
│      │                       │  │     top: clientY + 4px                            │  │
│      │                       │  │                                                  │  │
│      │                       │  │  工具提示 (右上角浮层):                              │  │
│      │                       │  │  ┌─────────────────────┐                         │  │
│      │                       │  │  │ ↔ 分屏到左侧          │                         │  │
│      │                       │  │  │   释放后水平拆分为    │                         │  │
│      │                       │  │  │   两列 (50% / 50%)    │                         │  │
│      │                       │  │  └─────────────────────┘                         │  │
│      │                       │  └──────────────────────────────────────────────────┘  │
├──────┴───────────────────────┴────────────────────────────────────────────────────────┤
│ StatusBar ...                                                                         │
└──────────────────────────────────────────────────────────────────────────────────────┘

组件状态：
  workbenchStore.draggingTab = {
    tabId: 'tab-ai-services',
    leafId: 'L1',
    moduleId: 'ai-services'
  }
  workbenchStore.dropZone = {
    zone: 'left',
    targetLeafId: 'L1',
    denied: false
  }

  → <DropOverlay> 挂载（条件渲染命中）
  → DOM 中 querySelector('[data-component="drop-overlay"]') 存在
  → DOM 中 querySelector('[data-component="split-preview"]') 存在
  → <SplitPreview> style:
      background: bg-blue-500/30   (rgba(59, 130, 246, 0.3))
      border: 2px dashed #3b82f6
      cursor: move
      z-index: 60 (在 overlay 内部最高)
  → <DragGhost> 跟手位置: clientX + 8px, clientY + 4px
      border: 1px solid #3b82f6
      border-radius: 6px (rounded-md)
      box-shadow: 0 10px 15px -3px rgba(0,0,0,0.3) (shadow-xl)
      opacity: 0.85
      字体样式: 与原 Tab 一致
```

---

## 4. 交互说明

| 元素 | 触发条件 | 行为 | 反馈 |
|------|---------|------|------|
| 拖拽 Tab 进入 DropOverlay | dragover (clientX 在目标 Leaf 范围内) | `<DropOverlay>` 挂载 | overlay 在 DOM 中可见 |
| 鼠标在左侧 25% (clientX < rect.width * 0.25) | dragover | `computeDropZone` → 'left' | `<SplitPreview>` 在左侧 50% 显示蓝色高亮 |
| 鼠标在 25% ~ 75% (中间 50%) | dragover | `computeDropZone` → 'center' | `<SplitPreview>` 在中心 50% 显示绿色高亮（详见 center-merge） |
| 鼠标在右侧 75% | dragover | `computeDropZone` → 'right' | `<SplitPreview>` 在右侧 50% 显示蓝色高亮 |
| 鼠标拖出 DropOverlay 范围 | dragleave | `setDropZone(null)` | SplitPreview 消失（仅 DropOverlay 保留） |
| 鼠标拖出视口（clientY < 0） | dragleave | `setDraggingTab(null)` + `setDropZone(null)` | DropOverlay 卸载（详见 idle） |
| 释放鼠标在左侧 25% | drop | `splitTab(tabId, leafId, 'left')` 执行 | root 变 Split(row) + DropOverlay 卸载 |
| 释放鼠标在中心 50% | drop | `moveTab(tabId, leafId)` 执行 | tabs 数组追加 + DropOverlay 卸载 |
| ESC 键 | keydown 'Escape' | 模拟 dragend | DropOverlay 卸载 + draggingTab/dropZone 清空 |

---

## 5. 样式说明

| 项 | 值 |
|----|---|
| DropOverlay position | `fixed inset-0` |
| DropOverlay z-index | 50 |
| DropOverlay pointer-events | none（不拦截鼠标事件，让 dragover 穿透到底层 TabPane） |
| DropOverlay background | `bg-transparent`（不挡视线） |
| SplitPreview 位置 | `absolute`，相对 DropOverlay（DropOverlay 是 fixed 全屏） |
| SplitPreview size (left) | `left: 0; width: 50%; height: 100%`（相对 targetLeaf） |
| SplitPreview size (center) | `left: 25%; width: 50%; height: 100%` |
| SplitPreview size (right) | `left: 50%; width: 50%; height: 100%` |
| SplitPreview 激活背景 | `bg-blue-500/30`（rgba(59, 130, 246, 0.3)） |
| SplitPreview 激活边框 | `border-2 border-blue-500 border-dashed` |
| SplitPreview 鼠标 cursor | `move`（分屏语义，vscode 一致） |
| SplitPreview z-index | 60（DropOverlay 内部最高） |
| SplitPreview 文字 | "↔ 分屏到左侧"（右上角浮层） |
| DragGhost 跟手位置 | clientX + 8px, clientY + 4px（vscode 偏移量） |
| DragGhost 样式 | 自定义 div + `border border-primary` + `rounded-md` + `shadow-xl` + `opacity 0.85` |
| DragGhost 字体 | 与原 Tab 一致（font-size, font-weight, padding） |
| DragGhost 宽度 | 与原 Tab 宽度一致（不截断不省略） |
| rAF 节流 | 50ms（C11 沿用） |
| 25%/75% 阈值 | `thresholds = { colLeft: 0.25, colRight: 0.75, rowTop: 0.25, rowBottom: 0.75 }` |
| 中心 50% 区域 | 25% ~ 75% 之间所有位置 → zone = 'center' |
| 响应式 | 移动端 isMobile=true → DropOverlay 不挂载（draggable=false） |

---

## 6. 状态变化

| 状态 | 触发条件 | 线框图差异 | 数据需求 |
|------|---------|-----------|---------|
| idle | `draggingTab === null` | drop-overlay-idle | 无 |
| **左侧预览**（本原型） | `draggingTab !== null` + zone = 'left' + denied = false | 图 1 | `draggingTab` + `dropZone` |
| 中心合并 | `draggingTab !== null` + zone = 'center' + denied = false | drop-overlay-center-merge | `draggingTab` + `dropZone` |
| 角落预览 | `draggingTab !== null` + zone = 'topLeft' 等 | drop-overlay-corner-preview | `draggingTab` + `dropZone` |
| 拒绝 | `draggingTab !== null` + `dropZone.denied === true` | drop-overlay-corner-preview（图 4 变体） | `draggingTab` + `dropZone.denied` |
| 拖拽结束 | drop / dragend / ESC | 回到 idle | 清空 `draggingTab` + `dropZone` |

---

## 7. 数据需求（来自 workbenchStore）

```typescript
// C14 新增字段：thresholds 参数
workbenchStore.dropZoneThresholds: {     // ← 新增（可选，使用默认 25%/75% 时不需设置）
  colLeft: number;   // 默认 0.25
  colRight: number;  // 默认 0.75
  rowTop: number;    // 默认 0.25
  rowBottom: number; // 默认 0.75
};

// C14 新增方法
workbenchStore.setDropZoneThresholds: (t: typeof dropZoneThresholds) => void;

// C11 已有字段（C14 沿用）
workbenchStore.draggingTab: { tabId: string; leafId: string; moduleId: string } | null;
workbenchStore.dropZone: { zone: DropZone; targetLeafId: string; denied: boolean } | null;
workbenchStore.splitTab: (tabId: string, sourceLeafId: string, zone: DropZone) => void;
workbenchStore.moveTab: (tabId: string, targetLeafId: string) => void;

// 类型
type DropZone = 'left' | 'right' | 'up' | 'down' | 'center'
              | 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';

// computeDropZone 新签名（C14 向后兼容）
function computeDropZone(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  feasibilityRect?: DOMRect,
  minWidth?: number,   // 默认 300
  minHeight?: number,  // 默认 200
  thresholds?: {       // ← 新增可选参数
    colLeft: number;
    colRight: number;
    rowTop: number;
    rowBottom: number;
  }
): DropZoneResult;
```

---

## 8. 移交清单（待 ui-ux-pro-max 确认）

```
[ ] DropOverlay pointer-events: none 是否需要切换为 auto 以拦截 ESC
[ ] SplitPreview 位置算法：相对 targetLeaf vs 相对 DropOverlay（前者更直观但需传 rect）
[ ] DragGhost 与原生 setDragImage 的关系：完全替换 vs 同时设置（vscode 两者都有）
[ ] 蓝色透明度 30% 是否合适（也可考虑 20% / 40%）
[ ] 虚线边框 border-dashed vs 实线 border-solid（vscode 用虚线）
[ ] cursor: move vs cursor: cell（语义对比）
[ ] 工具提示位置：右上角 vs 跟随鼠标 vs 中心上方
[ ] DragGhost 跟手偏移量：+8px/+4px vs +12px/+8px
[ ] DropOverlay z-index 50 vs vscode 1000
[ ] rAF 节流 50ms vs 33ms（30fps）
[ ] 25%/75% 阈值是否需要可配置（vscode 硬编码）
[ ] 跨 Leaf 拖拽时 DropOverlay 是否需要重新定位（详见 corner-preview）
```
