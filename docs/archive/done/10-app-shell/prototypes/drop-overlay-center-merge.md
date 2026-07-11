# Prototype: DropOverlay 中心合并（C14 增量 — 拖到中心 50%）

> **对应 Spec**: `10-app-shell` §1.5 C14.1/C14.2/C14.3 / §16.1 BDD-DND-VSC-02 / §16.5 4 状态原型 / closure-checklist P0-7
> **技术栈**: React 19 + 原生 HTML5 DnD + `<DropOverlay>` + `<SplitPreview>` 中心绿色变体 + 25%/75% 阈值
> **全局常量**: 见 `README.md` 的「全局设计常量」表
> **字符集**: ┌ ┐ └ ┘ ─ │ ├ ┤ ┬ ┴ ┼
> **关联原型**:
> - `drop-overlay-idle.md`（baseline 无拖拽）
> - `drop-overlay-left-preview.md`（拖到左边缘）
> - `drop-overlay-corner-preview.md`（拖到角落）
> - `tab-dnd-feedback.md`（C11 修复版，差异对照）

---

## 1. 一句话价值主张

鼠标拖拽 Tab 到目标 TabPane 中心 50% 区域 → `<DropOverlay>` 立即挂载 → `<SplitPreview>` 在目标 Leaf 中心 50% 位置显示**绿色高亮矩形**（bg-green-500/30 + border-green-500，合并语义视觉区分）→ 鼠标 cursor: copy → 释放 → moveTab 执行，源 Leaf 移除 Tab，目标 Leaf 追加。这是 vscode 编辑器中「拖到中心 = 合并到目标 Tab 组」行为的复刻。

---

## 2. 场景清单

| # | 场景 | 对应线框图 | 关联 BDD |
|---|------|-----------|:--------:|
| S1 | 拖拽到目标 Leaf 中心 50% 区域 → DropOverlay + 中心绿色 SplitPreview | 图 1 | BDD-DND-VSC-02 / INV-DND-VSC-02 / INV-DND-VSC-03 |

---

## 3. 线框图

### 图 1：拖拽中-中心合并（hover 中心 50% 区域 → 中心绿色高亮）

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ TitleBar  AIGC Media Hub                                          🔍 搜索...  [─][□][×]│
├──────┬───────────────────────┬────────────────────────────────────────────────────────┤
│      │ SidebarHeader         │ WorkbenchTabBar                                        │
│      │ 资产管理              │ [📦 资产管理] [🤖 AI服务🔥拖拽中] [📋 任务队列]            │
│      │             [折叠 ▸]  ├────────────────────────────────────────────────────────┤
│ A    │ ┌───────────────────┐ │                                                        │
│ c  📦│ │ [资源] [筛选]      │ │  ┌──────────┬──────────────────────────────────┐   │
│ t    │ ├───────────────────┤ │  │          │                                  │   │
│ i  🤖│ │ 挂载目录           │ │  │          │  ████████████████████████████  │   │
│ v    │ │ ▼ 本地 (1,247)   │ │  │          │  ████████████████████████████  │   │
│      │ │   ├ 📁 桌面 (520) │ │  │ (左侧)   │  █████████ 绿色高亮 ████████  │   │
│      │ │   └ 📁 下载 (727)│ │  │ 25% 区域  │  ██████ (合并到目标) ██████  │   │
│      │ └───────────────────┘ │  │ 无 preview│  ████████████████████████████  │   │
│      │                       │  │ bg-transp │  ████████████████████████████  │   │
│      │                       │  ├──────────┤                                  │   │
│      │                       │  │          │                                  │   │
│      │                       │  │          │       (右侧 25% 区域无 preview) │   │
│      │                       │  │          │                                  │   │
│      │                       │  └──────────┴──────────────────────────────────┘   │
│      │                       │                                                        │
│      │                       │   <DropOverlay> 覆盖全视口 (fixed inset:0)            │
│      │                       │   z-50, bg-transparent, pointer-events: none          │
│      │                       │                                                        │
│      │                       │   <SplitPreview>  (中心 50% 区域)                       │
│      │                       │     position: absolute                                 │
│      │                       │     left: 目标 Leaf.left + 目标 Leaf.width * 0.25       │
│      │                       │     top: 目标 Leaf.top                                 │
│      │                       │     width: 目标 Leaf.width * 0.5                        │
│      │                       │     height: 目标 Leaf.height * 1.0                     │
│      │                       │     bg-green-500/30  ← 关键: 绿色与蓝色区分合并/分屏    │
│      │                       │     border-2 border-green-500 border-dashed            │
│      │                       │     cursor: copy    ← 关键: copy 而非 move (合并语义)  │
│      │                       │     z-index: 60                                       │
│      │                       │                                                        │
│      │                       │   <DragGhost>  (鼠标位置浮层)                            │
│      │                       │     [🤖 AI服务]  ← 自定义 div                          │
│      │                       │     shadow-xl, opacity 0.85                           │
│      │                       │     position: clientX + 8px, clientY + 4px              │
│      │                       │                                                        │
│      │                       │   工具提示 (右上角浮层):                                  │
│      │                       │   ┌─────────────────────┐                              │
│      │                       │   │ 📥 合并到此处          │                              │
│      │                       │   │    Tab 追加到目标     │                              │
│      │                       │   │    同一 Tab 组         │                              │
│      │                       │   └─────────────────────┘                              │
├──────┴───────────────────────┴────────────────────────────────────────────────────────┤
│ StatusBar ...                                                                         │
└──────────────────────────────────────────────────────────────────────────────────────┘

组件状态：
  workbenchStore.draggingTab = {
    tabId: 'tab-ai-services',
    leafId: 'L1',         // ← 源 Leaf (可能与 targetLeafId 相同或不同)
    moduleId: 'ai-services'
  }
  workbenchStore.dropZone = {
    zone: 'center',
    targetLeafId: 'L1',   // ← 目标 Leaf (可能与源 Leaf 相同)
    denied: false
  }

  → <DropOverlay> 挂载
  → <SplitPreview> style:
      background: bg-green-500/30  (rgba(34, 197, 94, 0.3))  ← 合并语义
      border: 2px dashed #22c55e
      cursor: copy  ← 合并语义
      z-index: 60
  → <DragGhost> 跟手位置: clientX + 8px, clientY + 4px
  → 工具提示文字: "📥 合并到此处" (vscode 一致)

  useDragTab Hook 调用:
    onDragOver → computeDropZone(clientX, clientY, rect, feasRect, 300, 200, { colLeft: 0.25, colRight: 0.75, ... })
    → zone = 'center'
    → setDropZone({ zone: 'center', targetLeafId: 'L1', denied: false })
    → <DropOverlay> 重新渲染（rAF 50ms 节流）
```

---

## 4. 交互说明

| 元素 | 触发条件 | 行为 | 反馈 |
|------|---------|------|------|
| 拖拽 Tab 进入目标 Leaf | dragover | `<DropOverlay>` 挂载 | overlay 在 DOM 中 |
| 鼠标在 25% ~ 75% 中心 50% 区域 | dragover | `computeDropZone` → 'center' | `<SplitPreview>` 在中心 50% 显示绿色高亮 |
| 鼠标在 25% ~ 75% 中心 50% 区域 | dragover | 颜色 = 绿（bg-green-500/30） | 视觉区分（vs 蓝色的 split 语义） |
| 鼠标在中心 50% 区域 | dragover | cursor: copy | 鼠标变化（vs cursor: move 的 split） |
| 释放鼠标在中心 50% | drop | `moveTab(tabId, targetLeafId)` 执行 | sourceLeaf 移除 tabId + targetLeaf tabs 末尾追加 |
| 释放鼠标在中心 50% | drop | 目标 Leaf activeTabId 切换为新 Tab | 用户可见的 Tab 高亮跳转 |
| 源 Leaf 变空 | drop | 源 Leaf 仍保持合法 Leaf | 显示 WelcomePanel（不删除 Leaf） |
| root 退化（split row 移除） | drop | split row 中只剩 1 个 Leaf 时，root 退化为单 Leaf | UI 平滑过渡 |
| 拖出 DropOverlay | dragleave | SplitPreview 消失（仅 DropOverlay 保留） | 准备下次 dragover |
| ESC 键 | keydown 'Escape' | 模拟 dragend | DropOverlay 卸载 + 状态清空 |

---

## 5. 样式说明

| 项 | 值 |
|----|---|
| SplitPreview 位置（center） | `left: 25%; width: 50%; height: 100%`（相对 targetLeaf） |
| SplitPreview 激活背景（center） | `bg-green-500/30`（rgba(34, 197, 94, 0.3)）**合并语义** |
| SplitPreview 激活边框（center） | `border-2 border-green-500 border-dashed` |
| SplitPreview 鼠标 cursor（center） | `copy`（vs split 的 move） |
| SplitPreview z-index | 60 |
| SplitPreview 文字 | "📥 合并到此处"（右上角浮层） |
| 中心 50% 区域 | 25% ~ 75% 之间所有位置 → zone = 'center'（thresholds 参数化） |
| 合并 vs 分屏 视觉对比 | 中心 = 绿（合并）/ 边缘 = 蓝（分屏）—— 颜色差异是最强视觉信号 |
| 跨 Leaf 中心合并 | 源 Leaf ≠ 目标 Leaf 时，moveTab 仍执行（不要求同 Leaf） |
| 同 Leaf 中心合并 | 源 Leaf === 目标 Leaf + zone = 'center' → no-op（C11 沿用） |
| 移动端禁用 | isMobile=true → DropOverlay 不挂载（移动端不实现分屏与拖拽） |

---

## 6. 状态变化

| 状态 | 触发条件 | 线框图差异 | 数据需求 |
|------|---------|-----------|---------|
| idle | `draggingTab === null` | drop-overlay-idle | 无 |
| 左侧预览 | `draggingTab !== null` + zone = 'left' + denied = false | drop-overlay-left-preview | `draggingTab` + `dropZone` |
| **中心合并**（本原型） | `draggingTab !== null` + zone = 'center' + denied = false | 图 1 | `draggingTab` + `dropZone` |
| 角落预览 | `draggingTab !== null` + zone = 'topLeft' 等 | drop-overlay-corner-preview | `draggingTab` + `dropZone` |
| 拒绝（中心不变） | `draggingTab !== null` + `dropZone.denied === true` + zone = 'center' | 中心仍绿色（中心不受宽度限制） | `draggingTab` + `dropZone.denied` |
| 拖拽结束 | drop / dragend / ESC | 回到 idle | 清空 `draggingTab` + `dropZone` |

---

## 7. 数据需求（来自 workbenchStore）

```typescript
// C11 已有方法（C14 沿用，center 语义不变）
workbenchStore.moveTab: (tabId: string, targetLeafId: string) => void;
// moveTab 行为契约:
//   1. sourceLeaf.tabs 移除 tabId
//   2. sourceLeaf.tabs 为空 → sourceLeaf 仍保留 (显示 WelcomePanel)，不删除
//   3. sourceLeaf.parent 是 split 且只剩 1 个 child → split 退化为 child (root 平滑退化)
//   4. targetLeaf.tabs 末尾追加 tabId
//   5. targetLeaf.activeTabId 切换为新 tabId

// C14 新增颜色映射（C14.1 C14.2 C14.3 + INV-DND-VSC-03）
const SPLIT_PREVIEW_COLOR: Record<DropZone, string> = {
  center: 'bg-green-500/30 border-green-500',          // 合并
  left: 'bg-blue-500/30 border-blue-500',              // 分屏
  right: 'bg-blue-500/30 border-blue-500',             // 分屏
  up: 'bg-blue-500/30 border-blue-500',                // 分屏
  down: 'bg-blue-500/30 border-blue-500',              // 分屏
  topLeft: 'bg-blue-500/30 border-blue-500',           // 分屏 (按 up)
  topRight: 'bg-blue-500/30 border-blue-500',          // 分屏 (按 up)
  bottomLeft: 'bg-blue-500/30 border-blue-500',        // 分屏 (按 down)
  bottomRight: 'bg-blue-500/30 border-blue-500',       // 分屏 (按 down)
};

const SPLIT_PREVIEW_CURSOR: Record<DropZone, string> = {
  center: 'copy',   // 合并
  left: 'move',     // 分屏
  right: 'move',
  up: 'move',
  down: 'move',
  topLeft: 'move',
  topRight: 'move',
  bottomLeft: 'move',
  bottomRight: 'move',
};
```

---

## 8. 移交清单（待 ui-ux-pro-max 确认）

```
[ ] 中心合并 vs 边缘分屏 的颜色对比：绿 vs 蓝 是否足够清晰（也可考虑加图标）
[ ] 中心区域是否需要 4px 边框 vs 边缘的 2px 边框（增强视觉权重）
[ ] 工具提示 "📥 合并到此处" vs "↔ 合并"（vscode 用 ↩ Move）
[ ] 源 Leaf 变空后的 WelcomePanel：自动显示 vs 用户手动添加 Tab
[ ] 同 Leaf 中心拖拽的 no-op：是否有必要显示 "已在当前组" 提示
[ ] 中心合并后 activeTabId 自动切换：是否符合用户预期
[ ] 跨 Leaf 中心合并的动画：从源 Leaf 滑出 + 目标 Leaf 滑入（vscode 无动画）
[ ] 颜色对比度：bg-green-500/30 在 dark/light 主题下是否都清晰
[ ] 中心区域在 denied=true 时仍绿色：是否需要额外提示
[ ] cursor: copy 在不同操作系统的视觉效果差异
```
