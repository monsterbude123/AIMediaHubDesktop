# Prototype: Tab 拖拽高亮反馈（C11 修复 — 4 状态）

> **对应 Spec**: `10-app-shell` §15.1 / §15.4 BDD-DND-01~03 / closure-checklist P0-1 | **技术栈**: React 19 + 原生 HTML5 DnD + DropZoneOverlay
> **全局常量**: 见 `README.md` 的「全局设计常量」表
> **字符集**: ┌ ┐ └ ┘ ─ │ ├ ┤ ┬ ┴ ┼
> **关联原型**: `tab-dragging.md`（原 9 宫格几何全流程），本文件专注 C11 修复后的**高亮反馈**4 状态

---

## 1. 一句话价值主张

显式 9 宫格 DropZoneOverlay 高亮反馈，鼠标进入 TabPane 即时（rAF 节流 50ms）显示当前 zone，配合 `workbenchStore.dropZone` 单一事实源；边界拒绝（Leaf 宽 < 600）状态用灰色 + `cursor: not-allowed` 明确告知用户当前无法分屏。

---

## 2. 场景清单

| # | 场景 | 对应线框图 | 关联 BDD |
|---|------|-----------|:--------:|
| S1 | 默认无拖拽（baseline）：TabPane 正常显示，无 overlay | 图 1 | — |
| S2 | 拖拽中-中心高亮：鼠标在 TabPane 中心 1/3 → 中心格子变蓝 + 标签「合并到此处」 | 图 2 | BDD-DND-02 |
| S3 | 拖拽中-右侧高亮：鼠标在 TabPane 右侧 1/3 → 右侧格子变蓝 + 标签「分屏到右侧」 | 图 3 | BDD-DND-01 |
| S4 | 拖拽中-拒绝：目标 Leaf 宽度 < 600 → 所有非中心格子变灰 + `cursor: not-allowed` + tooltip | 图 4 | BDD-DND-03 |

---

## 3. 线框图

### 图 1：默认无拖拽（baseline）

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
│      │ └───────────────────┘ │                                                        │
├──────┴───────────────────────┴────────────────────────────────────────────────────────┤
│ StatusBar ...                                                                         │
└──────────────────────────────────────────────────────────────────────────────────────┘

组件状态：
  workbenchStore.draggingTab === null
  workbenchStore.dropZone === null
  → DropZoneOverlay 不渲染
  → 鼠标 cursor: default
```

---

### 图 2：拖拽中-中心高亮（hover 中心 1/3 区域 → 中心格子变蓝）

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ TitleBar ...                                                                          │
├──────┬───────────────────────┬────────────────────────────────────────────────────────┤
│      │ SidebarHeader         │ WorkbenchTabBar                                        │
│      │ 资产管理              │ [📦 资产管理] [🤖 🔥拖拽中] [📋 任务队列]                │
│      │             [折叠 ▸]  ├────────────────────────────────────────────────────────┤
│ A    │ ┌───────────────────┐ │                                                        │
│ c  📦│ │ [资源] [筛选]      │ │  ┌──────────┬──────────┬──────────┐                  │
│ t    │ ├───────────────────┤ │  │          │          │          │                  │
│ i  🤖│ │ 挂载目录           │ │  │          │          │          │                  │
│ v    │ │ ▼ 本地 (1,247)   │ │  ├──────────┼──────────┼──────────┤                  │
│      │ │   ├ 📁 桌面 (520) │ │  │          │ █████████│          │                  │
│      │ │   └ 📁 下载 (727)│ │  │          │ █合并到此处█│          │                  │
│      │ └───────────────────┘ │  ├──────────┼──────────┼──────────┤                  │
│      │                       │  │          │          │          │                  │
│      │                       │  │          │          │          │                  │
│      │                       │  └──────────┴──────────┴──────────┘                  │
│      │                       │                                                        │
│      │                       │  鼠标 cursor: copy (中心为合并语义)                    │
│      │                       │                                                        │
│      │                       │  工具提示 (右上角浮层):                                  │
│      │                       │  ┌─────────────────────┐                               │
│      │                       │  │ 📥 合并到此处         │                               │
│      │                       │  │    Tab 追加到目标    │                               │
│      │                       │  └─────────────────────┘                               │
├──────┴───────────────────────┴────────────────────────────────────────────────────────┤
│ StatusBar ...                                                                         │
└──────────────────────────────────────────────────────────────────────────────────────┘

组件状态：
  workbenchStore.draggingTab = { tabId: 'tab-ai', leafId: 'L1', moduleId: 'ai-services' }
  workbenchStore.dropZone = {
    zone: 'center',
    targetLeafId: 'L1',
    denied: false
  }
  → DropZoneOverlay 渲染中心格子
  → 中心格子样式: bg-blue-500/30 + border-2 border-blue-500 + text-blue-700 "合并到此处"
  → 其他 8 个格子: bg-transparent（不显示）

  useDragTab Hook 调用:
    setDraggingTab({...})           // 拖拽开始
    onDragOver → setDropZone({...}) // rAF 节流 50ms
```

---

### 图 3：拖拽中-右侧高亮（hover 右侧 1/3 区域 → 右侧格子变蓝）

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ TitleBar ...                                                                          │
├──────┬───────────────────────┬────────────────────────────────────────────────────────┤
│      │ SidebarHeader         │ WorkbenchTabBar                                        │
│      │ 资产管理              │ [📦 资产管理] [🤖 🔥拖拽中] [📋 任务队列]                │
│      │             [折叠 ▸]  ├────────────────────────────────────────────────────────┤
│ A    │ ┌───────────────────┐ │                                                        │
│ c  📦│ │ [资源] [筛选]      │ │  ┌──────────┬──────────┬──────────┐                  │
│ t    │ ├───────────────────┤ │  │          │          │          │                  │
│ i  🤖│ │ 挂载目录           │ │  │          │          │          │                  │
│ v    │ │ ▼ 本地 (1,247)   │ │  ├──────────┼──────────┼──────────┤                  │
│      │ │   ├ 📁 桌面 (520) │ │  │          │          │ █████████│                  │
│      │ │   └ 📁 下载 (727)│ │  │          │          │ █分屏:右侧█│                  │
│      │ └───────────────────┘ │  ├──────────┼──────────┼──────────┤                  │
│      │                       │  │          │          │          │                  │
│      │                       │  │          │          │          │                  │
│      │                       │  └──────────┴──────────┴──────────┘                  │
│      │                       │                                                        │
│      │                       │  鼠标 cursor: move (右侧为分屏语义)                    │
│      │                       │                                                        │
│      │                       │  工具提示 (右上角浮层):                                  │
│      │                       │  ┌─────────────────────┐                               │
│      │                       │  │ ↔ 分屏到右侧         │                               │
│      │                       │  │   释放后水平拆分为  │                               │
│      │                       │  │   两列 (50% / 50%)  │                               │
│      │                       │  └─────────────────────┘                               │
├──────┴───────────────────────┴────────────────────────────────────────────────────────┤
│ StatusBar ...                                                                         │
└──────────────────────────────────────────────────────────────────────────────────────┘

组件状态：
  workbenchStore.draggingTab = { tabId: 'tab-ai', leafId: 'L1', moduleId: 'ai-services' }
  workbenchStore.dropZone = {
    zone: 'right',
    targetLeafId: 'L1',
    denied: false
  }
  → DropZoneOverlay 渲染右侧格子
  → 右侧格子样式: bg-blue-500/30 + border-2 border-blue-500 + text-blue-700 "分屏:右侧"
  → 其他 8 个格子: bg-transparent

  useDragTab Hook 调用:
    onDragOver → computeDropZone(clientX, clientY, rect) → 'right'
    → setDropZone({ zone: 'right', targetLeafId: 'L1', denied: false })
    → DropZoneOverlay 重渲染（rAF 50ms 节流）
```

---

### 图 4：拖拽中-拒绝（目标 Leaf 宽度 < 600 → 灰色 + not-allowed + tooltip）

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ TitleBar ...                                                                          │
├──────┬───────────────────────┬────────────────────────────────────────────────────────┤
│      │ SidebarHeader         │ WorkbenchTabBar                                        │
│      │ 资产管理              │ [📦 资产管理] [🤖 🔥拖拽中] [📋 任务队列]                │
│      │                       ├────────────────────────────────────────────────────────┤
│ A    │ Sidebar (260px)       │                                                        │
│ c  📦│                       │  ┌──────────┬──────────┬──────────┐                  │
│ t    │ ▼ Sidebar 内容        │  │░░░░░░░░░░│░░░░░░░░░░│░░░░░░░░░░│                  │
│ i  🤖│  ▼ 本地 (1,247)      │  │░░分屏:左 ░│░░分屏:上 ░│░░分屏:右 ░│                  │
│ v    │  ├ 桌面 (520)        │  │░░░░░░░░░░│░░░░░░░░░░│░░░░░░░░░░│                  │
│      │  └ 下载 (727)        │  ├──────────┼──────────┼──────────┤                  │
│      │                       │  │░░░░░░░░░░│          │░░░░░░░░░░│                  │
│      │                       │  │░░分屏:左 ░│  (中心不变)│░░分屏:右 ░│                  │
│      │                       │  │░░░░░░░░░░│          │░░░░░░░░░░│                  │
│      │                       │  ├──────────┼──────────┼──────────┤                  │
│      │                       │  │░░░░░░░░░░│░░░░░░░░░░│░░░░░░░░░░│                  │
│      │                       │  │░░分屏:左下░│░░分屏:下 ░│░░分屏:右下░│                  │
│      │                       │  │░░░░░░░░░░│░░░░░░░░░░│░░░░░░░░░░│                  │
│      │                       │  └──────────┴──────────┴──────────┘                  │
│      │                       │                                                        │
│      │                       │   ← 目标 TabPane 实际宽度 480px (< 600)                 │
│      │                       │                                                        │
│      │                       │   鼠标 cursor: not-allowed                              │
│      │                       │                                                        │
│      │                       │   工具提示 (右上角浮层):                                  │
│      │                       │   ┌──────────────────────────┐                         │
│      │                       │   │ 🚫 当前区域宽度不足       │                         │
│      │                       │   │    最小需要 600px          │                         │
│      │                       │   │    实际: 480px             │                         │
│      │                       │   └──────────────────────────┘                         │
├──────┴───────────────────────┴────────────────────────────────────────────────────────┤
│ StatusBar ...                                                                         │
└──────────────────────────────────────────────────────────────────────────────────────┘

组件状态：
  workbenchStore.draggingTab = { tabId: 'tab-ai', leafId: 'L1', moduleId: 'ai-services' }
  workbenchStore.dropZone = {
    zone: 'right',
    targetLeafId: 'L2',
    denied: true                       // ← 关键: denied = true
  }
  → DropZoneOverlay 渲染所有 9 个格子
  → 非中心 8 个格子样式: bg-gray-500/10 + border border-dashed border-gray-400 + text-gray-500
  → 中心格子样式: 正常（bg-blue-500/30）— 中心合并操作不受宽度限制
  → 工具提示: "当前区域宽度不足，最小需要 600px"

  useDragTab Hook 调用:
    onDragOver → computeDropZone(clientX, clientY, rect) → { zone: 'right', denied: true }
    → setDropZone({ zone: 'right', targetLeafId: 'L2', denied: true })
    → DropZoneOverlay 渲染 denied 视觉

  onDrop 调用:
    if (result.denied) return;  // ← 拒绝执行 splitTab，console.warn + no-op
```

---

## 4. 交互说明

| 元素 | 触发条件 | 行为 | 反馈 |
|------|---------|------|------|
| 拖拽 Tab（mousedown + dragstart） | 用户从 WorkbenchTabBar 抓起 Tab | `useDragTab.onDragStart` | `draggingTab` 被设置 + ghost 出现 + Tab 半透明 |
| 鼠标进入目标 TabPane | dragover 事件 | `useDragTab.onDragOver` (rAF 50ms) | `dropZone` 更新 + DropZoneOverlay 渲染高亮 |
| 鼠标在中心 1/3 | dragover | `computeDropZone` → 'center' | 中心格子蓝色高亮 + 工具提示「合并到此处」 |
| 鼠标在左/右 1/3 | dragover | `computeDropZone` → 'left' \| 'right' | 左/右格子蓝色高亮 + 工具提示「分屏到左/右」 |
| 鼠标在上/下 1/3 | dragover | `computeDropZone` → 'up' \| 'down' | 上/下格子蓝色高亮 + 工具提示「分屏到上/下」 |
| 鼠标在四角 | dragover | `computeDropZone` → 'topLeft'/'topRight'/'bottomLeft'/'bottomRight' | 按最近主边映射（topLeft/topRight → 'up'，bottomLeft/bottomRight → 'down'） |
| 目标 TabPane 宽度 < 600 | 任意非中心 zone | `computeDropZone` → `denied: true` | 8 个非中心格子变灰 + cursor: not-allowed + tooltip |
| 鼠标拖出 TabPane | dragleave | `useDragTab.onDragLeave` | `setDropZone(null)` + DropZoneOverlay 消失 |
| 释放鼠标（drop） | drop 事件 | `useDragTab.onDrop` | 1) 解析 dataTransfer; 2) 校验 denied; 3) 调 moveTab/splitTab; 4) 清空状态 |
| 释放鼠标（dragend） | dragend 事件（无论是否 drop） | `useDragTab.onDragEnd` | `setDraggingTab(null)` + `setDropZone(null)` + 移除 ghost |
| ESC 键 | keydown 'Escape' | 模拟 dragend | 状态清空 |
| 拖出窗口边界 | dragend with relatedTarget === null | 模拟 dragend | 状态清空 |

---

## 5. 样式说明

| 项 | 值 |
|----|---|
| Overlay 位置 | `absolute inset-0` 覆盖在 TabPane 容器之上（z-20） |
| Overlay 9 宫格 | `grid grid-cols-3 grid-rows-3` 占满整个 TabPane |
| 中心格子（可合并）激活态 | `bg-blue-500/30` + `border-2 border-blue-500` |
| 非中心格子激活态 | `bg-blue-500/30` + `border-2 border-blue-500` |
| 非中心格子拒绝态 | `bg-gray-500/10` + `border border-dashed border-gray-400` |
| 格子中心文字 | `text-sm font-medium text-blue-700`（激活）/ `text-gray-500`（拒绝） |
| 格子文字 | "合并到此处" / "分屏:左" / "分屏:右" / "分屏:上" / "分屏:下" / "分屏:左上" 等 |
| 工具提示 | 右上角浮层，`bg-popover text-popover-foreground`，shadow-lg |
| 工具提示文字 | "📥 合并到此处" / "↔ 分屏到右侧" / "🚫 当前区域宽度不足" |
| 鼠标 cursor | 中心 `cursor: copy` / 非中心 `cursor: move` / 拒绝 `cursor: not-allowed` |
| Ghost 透明度 | `opacity: 0.8` |
| Ghost 阴影 | `box-shadow: 0 4px 12px rgba(0,0,0,0.3)` |
| 拖拽期间 Tab 原位 | 透明度降到 0.3，提示用户「正在拖拽」 |
| rAF 节流 | 50ms（与 `useDragTab.ts:65` 一致） |
| 响应式 | 移动端 isMobile=true → TabPane 不接受 dragover 事件（draggable=false） |

---

## 6. 状态变化

| 状态 | 触发条件 | 线框图差异 | 数据需求 |
|------|---------|-----------|---------|
| 默认 | `draggingTab === null` | 图 1（无 overlay） | 无 |
| 拖拽中-中心 | `draggingTab !== null` + zone === 'center' | 图 2（中心高亮） | `draggingTab` + `dropZone` |
| 拖拽中-边缘 | `draggingTab !== null` + zone === 'left'/'right'/'up'/'down' | 图 3（边缘高亮） | `draggingTab` + `dropZone` |
| 拖拽中-拒绝 | `draggingTab !== null` + `dropZone.denied === true` | 图 4（灰色 + not-allowed） | `draggingTab` + `dropZone.denied` |
| 拖拽中-四角 | `draggingTab !== null` + zone === 'topLeft' 等 | 图 3 类似（按最近主边高亮） | `draggingTab` + `dropZone` |
| 拖拽结束 | drop / dragend / ESC | 回到图 1 | 清空 `draggingTab` + `dropZone` + ghost 移除 |

---

## 7. 数据需求（来自 workbenchStore）

```typescript
// C11 增量字段（必须在 workbenchStore 中存在）
workbenchStore.draggingTab: { tabId: string; leafId: string; moduleId: string } | null;
workbenchStore.dropZone: { zone: DropZone; targetLeafId: string; denied: boolean } | null;
workbenchStore.setDraggingTab: (info: typeof draggingTab) => void;
workbenchStore.setDropZone: (info: typeof dropZone) => void;

// 已有方法（保持不变）
workbenchStore.moveTab: (tabId: string, targetLeafId: string) => void;
workbenchStore.splitTab: (tabId: string, sourceLeafId: string, zone: DropZone) => void;

// 类型
type DropZone = 'left' | 'right' | 'up' | 'down' | 'center'
              | 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';

// computeDropZone 返回值
interface ComputeDropZoneResult {
  zone: DropZone;    // 含四角
  denied: boolean;   // 宽度 < 600 时 true
}
```

---

## 8. 移交清单（待 ui-ux-pro-max 确认）

```
[ ] 配色：激活高亮 bg-blue-500/30 透明度（30% 是否合适，也可考虑 20%/40%）
[ ] 边框：激活态 border-2 粗细（也可考虑 border-4 增强视觉）
[ ] 文字：中心格子文字「合并到此处」是否需要国际化（中/英切换）
[ ] 工具提示：右上角浮层 vs 鼠标跟随 tooltip 的选择（前者稳定，后者更直观）
[ ] Ghost 透明度：当前 0.8，是否调整为 0.6 增强原位对比
[ ] 拒绝态边框：dashed vs dotted 的选择
[ ] rAF 节流：50ms 是否合理（也可考虑 33ms 达到 30fps）
[ ] 工具提示位置：右上角 vs 中心上方 vs 跟随鼠标
[ ] 中心格子：拒绝态时中心仍可合并，是否需要视觉区分
[ ] 拖拽期间 Tab 原位：opacity 0.3 vs 0.5 的选择
```
