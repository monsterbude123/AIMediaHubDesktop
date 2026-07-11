# Prototype: DropOverlay 角落预览（C14 增量 — 拖到四角 + 边界拒绝）

> **对应 Spec**: `10-app-shell` §1.5 C14.1/C14.2/C14.3/C14.4 / §16.1 BDD-DND-VSC-04~05 / §16.5 4 状态原型 / closure-checklist P0-6/P0-8
> **技术栈**: React 19 + 原生 HTML5 DnD + `<DropOverlay>` + `<SplitPreview>` 四角 + 25%/75% 阈值 + 边界拒绝
> **全局常量**: 见 `README.md` 的「全局设计常量」表
> **字符集**: ┌ ┐ └ ┘ ─ │ ├ ┤ ┬ ┴ ┼
> **关联原型**:
> - `drop-overlay-idle.md`（baseline 无拖拽）
> - `drop-overlay-left-preview.md`（拖到左边缘）
> - `drop-overlay-center-merge.md`（拖到中心）
> - `tab-dnd-feedback.md`（C11 修复版，差异对照）

---

## 1. 一句话价值主张

鼠标拖拽 Tab 到目标 TabPane 角落（左上 / 右上 / 左下 / 右下，对应 25% × 25% 矩形区域）→ `<DropOverlay>` 立即挂载 → `<SplitPreview>` 在角落位置显示**蓝色高亮矩形**（按最近主边映射：topLeft/topRight → 'up'，bottomLeft/bottomRight → 'down'）→ 释放 → splitTab 执行垂直分屏。同时支持 **边界拒绝状态**（目标 Leaf 宽 < 300 或高 < 200）：所有非中心格子变灰 + 虚线 + cursor: not-allowed。

---

## 2. 场景清单

| # | 场景 | 对应线框图 | 关联 BDD |
|---|------|-----------|:--------:|
| S1 | 拖拽到目标 Leaf 左上角 25% × 25% 区域 → 角落蓝色 SplitPreview（按 up 处理） | 图 1 | BDD-DND-VSC-04 / INV-DND-VSC-02 / INV-DND-VSC-03 |
| S2 | 拖到小于 300x200 的目标 Leaf → 边界拒绝（灰色 + dashed + not-allowed） | 图 2 | BDD-DND-VSC-05 |

---

## 3. 线框图

### 图 1：拖拽中-左上角预览（hover 左上 25% × 25% 区域 → 左上角蓝色高亮，按 up 处理）

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ TitleBar  AIGC Media Hub                                          🔍 搜索...  [─][□][×]│
├──────┬───────────────────────┬────────────────────────────────────────────────────────┤
│      │ SidebarHeader         │ WorkbenchTabBar                                        │
│      │ 资产管理              │ [📦 资产管理] [🤖 AI服务🔥拖拽中] [📋 任务队列]            │
│      │             [折叠 ▸]  ├────────────────────────────────────────────────────────┤
│ A    │ ┌───────────────────┐ │                                                        │
│ c  📦│ │ [资源] [筛选]      │ │  ┌──────────┬──────────────────────────────────┐   │
│ t    │ ├───────────────────┤ │  │ ████████ │                                  │   │
│ i  🤖│ │ 挂载目录           │ │  │ ████████ │                                  │   │
│ v    │ │ ▼ 本地 (1,247)   │ │  │ ████████ │                                  │   │
│      │ │   ├ 📁 桌面 (520) │  │ ████ 左上 │  25% 区域                        │   │
│      │ │   └ 📁 下载 (727)│ │  │ ████████ │  蓝色高亮                       │   │
│      │ └───────────────────┘ │  │ ████████ │  (按 up 处理：                 │   │
│      │                       │  │ ████████ │   释放后上 50% / 下 50%)        │   │
│      │                       │  ├──────────┤                                  │   │
│      │                       │  │          │                                  │   │
│      │                       │  │          │       (中心 50% 区域无 preview) │   │
│      │                       │  │          │       (边缘 25% 区域无 preview) │   │
│      │                       │  │          │                                  │   │
│      │                       │  │          │                                  │   │
│      │                       │  └──────────┴──────────────────────────────────┘   │
│      │                       │                                                        │
│      │                       │   <DropOverlay> 覆盖全视口 (fixed inset:0)            │
│      │                       │   z-50, bg-transparent, pointer-events: none          │
│      │                       │                                                        │
│      │                       │   <SplitPreview> (topLeft 25% × 25% 矩形)              │
│      │                       │     position: absolute                                 │
│      │                       │     left: 目标 Leaf.left + 0px                        │
│      │                       │     top: 目标 Leaf.top                                │
│      │                       │     width: 目标 Leaf.width * 0.25                      │
│      │                       │     height: 目标 Leaf.height * 0.25                   │
│      │                       │     bg-blue-500/30                                    │
│      │                       │     border-2 border-blue-500 border-dashed            │
│      │                       │     cursor: move                                      │
│      │                       │     z-index: 60                                       │
│      │                       │                                                        │
│      │                       │   工具提示 (右上角浮层):                                  │
│      │                       │   ┌─────────────────────┐                              │
│      │                       │   │ ⤴ 分屏到上方          │                              │
│      │                       │   │   释放后垂直拆分为    │                              │
│      │                       │   │   两行 (50% / 50%)    │                              │
│      │                       │   └─────────────────────┘                              │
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
    zone: 'topLeft',     // ← 四角区域
    targetLeafId: 'L1',
    denied: false
  }

  → <DropOverlay> 挂载
  → <SplitPreview> style:
      position: left: 0, top: 0, width: 25%, height: 25%
      background: bg-blue-500/30
      border: 2px dashed #3b82f6
      cursor: move
      z-index: 60
  → 工具提示文字: "⤴ 分屏到上方" (因为 topLeft 按 up 处理)

  useDragTab Hook 调用:
    onDragOver → computeDropZone(clientX, clientY, rect, feasRect, 300, 200, thresholds)
    → col = 0 (x < 25%), row = 0 (y < 25%)
    → zone = 'topLeft'
    → setDropZone({ zone: 'topLeft', targetLeafId: 'L1', denied: false })
    → normalizeZone('topLeft') = 'up' (用于实际 splitTab 调用)
    → <DropOverlay> 重新渲染
```

---

### 图 2：拖拽中-边界拒绝（目标 Leaf 宽 < 300 → 所有非中心格子变灰 + dashed + not-allowed）

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ TitleBar ...                                                                          │
├──────┬───────────────────────┬────────────────────────────────────────────────────────┤
│      │ Sidebar (260px)       │ WorkbenchTabBar                                        │
│      │                       │ [📦 资产] [🤖 AI服务🔥拖拽中]                          │
│      │ ▼ Sidebar 内容        ├────────────────────────────────────────────────────────┤
│      │  ▼ 本地 (1,247)      │                                                        │
│      │   ├ 桌面 (520)        │  ┌──────┬──────┬──────┐                              │
│      │   └ 下载 (727)        │  │░░░░░░│░░░░░░│░░░░░░│                              │
│      │                       │  │░分屏:░│░分屏:░│░分屏:░│                              │
│      │                       │  │░左上 ░│░ 上  ░│░右上 ░│                              │
│      │                       │  │░░░░░░│░░░░░░│░░░░░░│                              │
│      │                       │  ├──────┼──────┼──────┤                              │
│      │                       │  │░░░░░░│      │░░░░░░│                              │
│      │                       │  │░分屏:░│ 中心 │░分屏:░│                              │
│      │                       │  │░ 左  ░│ 50%  │░ 右  ░│                              │
│      │                       │  │░░░░░░│ 区域 │░░░░░░│                              │
│      │                       │  │░░░░░░│ (绿色)│░░░░░░│                              │
│      │                       │  │      │ 可合并│      │                              │
│      │                       │  ├──────┼──────┼──────┤                              │
│      │                       │  │░░░░░░│░░░░░░│░░░░░░│                              │
│      │                       │  │░分屏:░│░分屏:░│░分屏:░│                              │
│      │                       │  │░左下 ░│░ 下  ░│░右下 ░│                              │
│      │                       │  │░░░░░░│░░░░░░│░░░░░░│                              │
│      │                       │  └──────┴──────┴──────┘                              │
│      │                       │                                                        │
│      │                       │   ← 目标 TabPane 实际宽度 280px (< 300)              │
│      │                       │                                                        │
│      │                       │   鼠标 cursor: not-allowed                              │
│      │                       │                                                        │
│      │                       │   工具提示 (右上角浮层):                                  │
│      │                       │   ┌──────────────────────────┐                         │
│      │                       │   │ 🚫 当前区域宽度不足       │                         │
│      │                       │   │    最小需要 300px          │                         │
│      │                       │   │    实际: 280px             │                         │
│      │                       │   └──────────────────────────┘                         │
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
    zone: 'right',       // ← 即使鼠标在右侧 25%
    targetLeafId: 'L2',  // ← 目标 Leaf 宽度 < 300
    denied: true         // ← 关键: denied = true
  }

  → <DropOverlay> 挂载
  → <SplitPreview> 8 个非中心格子:
      background: bg-gray-500/10 (rgba(107, 114, 128, 0.1))
      border: 1px dashed #6b7280
      cursor: not-allowed
  → <SplitPreview> 中心 50% 区域:
      background: bg-green-500/30 ← 关键: 中心仍可合并（不受宽度限制）
      border: 2px dashed #22c55e
      cursor: copy

  onDrop 调用:
    if (result.denied) {
      console.warn('[DnD] split denied: target Leaf too small (280px < 300px)');
      return;  // ← 拒绝执行 splitTab，no-op
    }
```

---

## 4. 交互说明

| 元素 | 触发条件 | 行为 | 反馈 |
|------|---------|------|------|
| 拖拽到左上 25% × 25% | dragover | `computeDropZone` → 'topLeft' | `<SplitPreview>` 在左上 25% × 25% 显示蓝色高亮 |
| 拖拽到右上 25% × 25% | dragover | `computeDropZone` → 'topRight' | `<SplitPreview>` 在右上 25% × 25% 显示蓝色高亮 |
| 拖拽到左下 25% × 25% | dragover | `computeDropZone` → 'bottomLeft' | `<SplitPreview>` 在左下 25% × 25% 显示蓝色高亮 |
| 拖拽到右下 25% × 25% | dragover | `computeDropZone` → 'bottomRight' | `<SplitPreview>` 在右下 25% × 25% 显示蓝色高亮 |
| 释放鼠标在角落 | drop | `normalizeZone(zone)` → 'up' / 'down' | `splitTab(tabId, leafId, 'up' / 'down')` 执行 |
| 释放鼠标在角落 | drop | root 变 Split(column) | 上下 50% / 50% 垂直分屏 |
| 跨 Leaf 角落拖拽 | dragover | targetLeafId 切换为鼠标所在 Leaf | SplitPreview 跟随 targetLeaf 重新定位 |
| 拖到小目标（宽 < 300） | dragover | `computeDropZone` → denied: true | 8 个非中心格子变灰 + dashed + not-allowed |
| 拖到小目标 | drop | `if (denied) return;` | splitTab 被拒绝，console.warn + no-op |
| 拖到小目标 | dragover | 中心 50% 仍可合并 | 中心格子保持绿色（合并不受宽度限制） |
| 工具提示 | dragover | 鼠标在边缘 → "↔ 分屏到左/右" | 鼠标在角落 → "⤴ 分屏到上" / "⤵ 分屏到下" |

---

## 5. 样式说明

| 项 | 值 |
|----|---|
| SplitPreview 位置（topLeft） | `left: 0; top: 0; width: 25%; height: 25%` |
| SplitPreview 位置（topRight） | `left: 75%; top: 0; width: 25%; height: 25%` |
| SplitPreview 位置（bottomLeft） | `left: 0; top: 75%; width: 25%; height: 25%` |
| SplitPreview 位置（bottomRight） | `left: 75%; top: 75%; width: 25%; height: 25%` |
| SplitPreview 激活背景 | `bg-blue-500/30` |
| SplitPreview 激活边框 | `border-2 border-blue-500 border-dashed` |
| SplitPreview 鼠标 cursor | `move` |
| 拒绝背景（非中心） | `bg-gray-500/10`（rgba(107, 114, 128, 0.1)） |
| 拒绝边框（非中心） | `border border-dashed border-gray-400` |
| 拒绝 cursor | `not-allowed` |
| 拒绝时中心 | 仍 `bg-green-500/30`（中心合并不受宽度限制） |
| 拒绝时工具提示 | "🚫 当前区域宽度不足，最小需要 300px" |
| 角落映射 | topLeft/topRight → 'up'，bottomLeft/bottomRight → 'down' |
| 角落方向显示 | 工具提示: "⤴ 分屏到上方" / "⤵ 分屏到下方" |
| 垂直分屏尺寸 | 上 50% / 下 50%（sizes = [50, 50]） |
| 跨 Leaf 拖拽 | targetLeafId 自动切换，SplitPreview 跟随 targetLeaf 重新定位 |
| 25%/75% 阈值 | 角落矩形是 25% × 25% |
| 最小分屏尺寸 | width < 300 或 height < 200 → denied |

---

## 6. 状态变化

| 状态 | 触发条件 | 线框图差异 | 数据需求 |
|------|---------|-----------|---------|
| idle | `draggingTab === null` | drop-overlay-idle | 无 |
| 左侧预览 | `draggingTab !== null` + zone = 'left' | drop-overlay-left-preview | `draggingTab` + `dropZone` |
| 中心合并 | `draggingTab !== null` + zone = 'center' | drop-overlay-center-merge | `draggingTab` + `dropZone` |
| **角落预览**（本原型 S1） | `draggingTab !== null` + zone = 'topLeft'/'topRight'/'bottomLeft'/'bottomRight' | 图 1 | `draggingTab` + `dropZone` |
| **边界拒绝**（本原型 S2） | `draggingTab !== null` + `dropZone.denied === true` | 图 2 | `draggingTab` + `dropZone.denied` |
| 拖拽结束 | drop / dragend / ESC | 回到 idle | 清空 `draggingTab` + `dropZone` |

---

## 7. 数据需求（来自 workbenchStore）

```typescript
// C14 computeDropZone 返回值（含 9 个 zone + denied）
interface DropZoneResult {
  zone: DropZone;       // 'left' | 'right' | 'up' | 'down' | 'center' | 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight'
  denied: boolean;      // 边界拒绝: width < minWidth*2 || height < minHeight*2
}

// C11 已有方法（C14 沿用，角落映射）
workbenchStore.splitTab: (tabId: string, sourceLeafId: string, zone: DropZone) => void;
// splitTab 内部 normalizeZone:
//   'topLeft' | 'topRight' → 'up'
//   'bottomLeft' | 'bottomRight' → 'down'
//   'left' | 'right' | 'up' | 'down' | 'center' → 保持

// C14 新增：SplitPreview 拒绝颜色映射
const SPLIT_PREVIEW_DENIED_COLOR = 'bg-gray-500/10 border-dashed border-gray-400';
const SPLIT_PREVIEW_DENIED_CURSOR = 'not-allowed';

// C14 拒绝状态: 中心 50% 仍可合并（不变颜色）
//   const centerStyle = denied ? SPLIT_PREVIEW_DENIED_COLOR : SPLIT_PREVIEW_COLOR.center;
//   → 中心在 denied=true 时仍为绿色
```

---

## 8. 移交清单（待 ui-ux-pro-max 确认）

```
[ ] 角落矩形 25% × 25% 视觉权重：是否需要加粗边框 vs 边缘 2px
[ ] 角落工具提示方向图标：⤴ ⤵ ↔ ↕ 哪个最直观
[ ] 跨 Leaf 角落拖拽：targetLeafId 切换时 SplitPreview 是否需要过渡动画
[ ] 边界拒绝视觉对比：gray-500/10 透明度 10% 是否足够 vs 20%
[ ] 拒绝时中心 50% 仍绿色：是否需要加注 "中心可合并" 文字
[ ] 工具提示位置：右上角 vs 跟随鼠标 vs 中心上方
[ ] 拒绝时是否完全禁用中心 50%（更严格）vs 仍可合并（vscode 行为）
[ ] 角落映射文案：topLeft 显示 "分屏到上" vs "分屏到左上"
[ ] 垂直分屏时 sizes 默认 50/50 vs 70/30（vscode 用 50/50）
[ ] 角落的 25% × 25% 是否偏小（可考虑 33% × 33%）
```
