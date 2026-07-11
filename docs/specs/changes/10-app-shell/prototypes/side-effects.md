# Prototype: 边界状态 — 右键菜单、ResizeHandle、快捷键、ActivityBar Tooltip

> **对应 Spec**: `10-app-shell` §1.1 全覆盖 | **技术栈**: React 19 + Tailwind CSS 4
> 本文档汇总不属于主布局线框图（workbench.md）的交互细节。

---

## 1. 一句话价值主张

覆盖主布局线框图中不适合放大的局部交互：右键上下文菜单、可拖拽分隔线、ActivityBar tooltip、键盘快捷键，确保实现时无遗漏。

---

## 2. 场景清单

| # | 场景 | 对应线框图 |
|---|------|-----------|
| S1 | WorkbenchTabBar Tab 右键菜单 | 图 1 |
| S2 | ActivityBar 图标 hover tooltip | 图 2 |
| S3 | ResizeHandle 拖拽（Sidebar 宽度） | 图 3 |
| S4 | ResizeHandle 拖拽（RightPanel 宽度） | 图 4 |
| S5 | ResizeHandle 拖拽（分屏分隔线） | 图 5 |
| S6 | 键盘快捷键总览 | 表 1 |
| S7 | 最小尺寸约束触发 | 图 6 |
| S8 | Tab 超多时的溢出处理 | 图 7 |

---

## 3. 线框图

### 图 1：WorkbenchTabBar Tab 右键上下文菜单

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ WorkbenchTabBar                                                                       │
│ [📦 资产管理] [🤖 AI服务] [📋 任务队列] [✕]                                             │
│               ┌──────────────────────────────┐                                       │
│               │  关闭                         │  Ctrl+W                                │
│               │  关闭其他                      │                                        │
│               │  关闭右侧                      │                                        │
│               ├──────────────────────────────┤                                        │
│               │  复制模块名称                   │                                        │
│               │  复制模块 ID                   │                                        │
│               ├──────────────────────────────┤                                        │
│               │  垂直分屏                      │  ⇧+Alt+↓                               │
│               │  水平分屏                      │  ⇧+Alt+→                               │
│               ├──────────────────────────────┤                                        │
│               │  在新窗口打开                  │  (Phase 2)                              │
│               │  固定到 ActivityBar            │                                        │
│               └──────────────────────────────┘                                        │
│                                                                                      │
│  样式: bg-slate-800, border, rounded-lg, shadow-lg, py-1                               │
│  分隔线: border-t border-slate-700, my-1                                               │
│  hover: bg-accent/20                                                                  │
│  快捷键: text-right, text-gray-500, text-xs                                            │
│  禁用项: text-gray-600, cursor-default                                                 │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

### 图 2：ActivityBar 图标 hover tooltip

```
┌──────┐
│      │
│ A  📦│──→ ┌────────────────────────┐
│ c    │    │ 资产管理                │
│ t 📦 │    │ ⌘+1                   │
│ i    │    └────────────────────────┘
│ v  🤖│
│ i    │  (tooltip 出现在图标右侧 8px，延迟 200ms 显示)
│ t    │
│ y  📋│──→ ┌────────────────────────┐
│ B    │    │ 任务队列                │
│ a    │    │ ⌘+3                   │
│ r  🏷️│    └────────────────────────┘
│      │
│    🔌│  样式:
│      │  bg-gray-900, border border-gray-700
│    ⚙️│  rounded-md, shadow-xl, px-3 py-1.5
│      │  text-sm, z-200
│      │  三角箭头指向图标中心
└──────┘
```

### 图 3：ResizeHandle 拖拽（Sidebar 宽度调整）

```
          ┌─────────────────────────────────────────────────────┐
          │  Sidebar              ▓▓ 拖拽中 ▓▓    WorkbenchArea  │
          │                       cursor: col-resize            │
          │  ┌───────────────────┐                               │
          │  │ MountTree         │  当前宽度: 320px              │
          │  │                   │  (范围: 200px ~ 400px)        │
          │  │                   │                               │
          │  └───────────────────┘                               │
          │                                                     │
          └─────────────────────────────────────────────────────┘

  样式:
  - ResizeHandle 默认宽度: 4px, background: transparent
  - hover/active: background: var(--accent-soft) 或 border
  - 热区扩大: ::before + ::after 各 +4px = 12px 有效宽度
  - 拖拽中: cursor 变为 col-resize，WorkbenchArea 宽度实时变化
  - 释放后: 持久化到 localStorage `amh.workbench.sidebarWidth`
```

### 图 4：ResizeHandle 拖拽（右侧 RightPanel 宽度）

```
          ┌──────────────────────────────────────────────┐
          │                     ▓▓ 拖拽中 ▓▓   RightPanel │
          │  WorkbenchArea      cursor: col-resize        │
          │                                             │
          │                     当前宽度: 280px           │
          │                     (范围: 200px ~ 400px)     │
          │                                             │
          │                     拖拽方向: → (增大)        │
          │                     或 ← (缩小)               │
          └──────────────────────────────────────────────┘

  注意: RightPanel 默认宽度 0（折叠状态），首次展开=260px
```

### 图 5：ResizeHandle 拖拽（分屏分隔线）

```
  ┌──────────────────────────────┬──────────────────────────────┐
  │                              │                              │
  │  左 Leaf (📦 资产管理)        │  右 Leaf (🤖 AI服务)          │
  │  宽度: 45%                   │  宽度: 55%                   │
  │  ┌──────┬──────┐            │  ┌─────────────────────────┐│
  │  │🖼️     │🎬      │            │  │ DeepSeek-V3    ● 已连接 ││
  │  │gen_01 │scene  │            │  │ OpenAI         ● 已连接 ││
  │  │.png   │.mp4   │            │  └─────────────────────────┘│
  │  └──────┴──────┘            │                              │
  │                              │                              │
  └──────────────────────────────┴──────────────────────────────┘
                                ▓▓
                          cursor: col-resize
                          拖拽中显示分隔线高亮
                          释放后更新 `sizes: [45, 55]` → `sizes: [40, 60]`
```

### 图 6：最小尺寸约束触发

```
  当拖拽结果将导致任意 Leaf < 300px(宽) 或 < 200px(高):
    │
    ├ → ResizeHandle 停止跟随鼠标，固定在最小尺寸位置
    ├ → 分隔线变色: border-red-500 (警告色)
    │
    └ → 显示 tooltip: "已达到最小宽度 300px"

  ┌───────────────────┬─────────────────────────────────┐
  │  左 Leaf (300px)   │  右 Leaf (xxx → 拖拽到 295)       │
  │  已到最小           │  ▓▓  ❌ 295px < 300px           │
  └───────────────────┴─────────────────────────────────┘
```

### 图 7：Tab 超多时的溢出处理

```
  WorkbenchTabBar:
  ┌──────────────────────────────────────────────────────────────────────────────────┐
  │ [📦 资产管理] [🤖 AI服务] [📋 任务队列] [🏷️ 标签系统] [🔌 插件管理] [⚙️ 设置] [⋯]  │
  │ ◀ 左滚                                                              右滚 ▶  │
  └──────────────────────────────────────────────────────────────────────────────────┘

  - TabBar 宽度固定，超出部分隐藏 (overflow-x: auto，隐藏滚动条)
  - 左右箭头按钮仅在 Tab 被截断时出现
  - 滚轮事件 (wheel) 或 Shift+滚轮 可水平滚动 TabBar
  - 活跃 Tab 始终自动滚动到可见区域 (scrollIntoView)
```

---

## 4. 键盘快捷键总览

### 表 1：全局快捷键

| 快捷键 | 功能 | 备注 |
|--------|------|------|
| `⌘ + 1~5` | 切换 ActivityBar 第 1~5 个模块 | 对应 `order` 排序后的前 5 个模块 |
| `⌘ + J` | 切换 BottomPanel 展开/折叠 | VS Code 兼容 |
| `⌘ + ⇧ + J` | 展开 BottomPanel 并切换 Tab | 循环: 日志→终端→输出→问题→队列 |
| `⌘ + B` | 切换 Sidebar 展开/折叠 | VS Code 兼容 |
| `⌘ + ⇧ + E` | 展开 Sidebar 并切换到 Explorer Tab | VS Code 兼容 |
| `⌘ + ⇧ + F` | 展开 Sidebar 并切换到 Filter Tab | — |
| `⌘ + \` | 水平分屏（当前活跃 Tab 从原 Leaf 分离到右侧） | VS Code 兼容 |
| `⌘ + ⇧ + \` | 垂直分屏（当前活跃 Tab 从原 Leaf 分离到下方） | — |
| `⌘ + W` | 关闭当前活跃 Tab | VS Code 兼容 |
| `⌘ + ⇧ + T` | 重新打开最近关闭的 Tab | VS Code 兼容 |
| `⌘ + P` | 打开命令面板 / 模块快速切换 | VS Code 兼容 |
| `⌘ + ⇧ + P` | 打开命令面板（所有命令） | VS Code 兼容 |
| `⌘ + ,` | 打开设置 | — |
| `Esc` | 关闭 Lightbox / 关闭右键菜单 / 取消拖拽 | 多用途 |

### 表 2：Workbench 内焦点移动

| 快捷键 | 功能 |
|--------|------|
| `⌘ + 0` | 焦点回到 WorkbenchArea（从 Sidebar / BottomPanel 返回） |
| `⌘ + 1` | 焦点到 ActivityBar |
| `⌘ + 2` | 焦点到 Sidebar（如果展开） |
| `Tab` | 在 WorkbenchArea 内的 Leaf 间切换 |
| `⌘ + ←/→` | 切换到上一个/下一个 Leaf 内的 Tab |

---

## 5. 交互说明

### 5.1 右键菜单通用行为

| 行为 | 说明 |
|------|------|
| 打开条件 | 右键点击 Tab（WorkbenchTabBar 上） |
| 关闭条件 | 点击外部任意位置 / ESC / 点击菜单项 |
| 位置 | 右键位置 ± overflow 调整（不超出视口边界） |
| 动画 | scale(0.95)→scale(1), opacity 0→1, 150ms ease-out |
| 已禁用的项 | 灰度显示 + cursor:default（如: 只有一个 Tab 时「关闭其他」禁用） |

### 5.2 ResizeHandle 通用行为

| 操作 | 行为 |
|------|------|
| mousedown 在分隔线 12px 范围内 | 开始拖拽，`useState` 标记为 dragging |
| mousemove（全局） | 实时更新尺寸，用 `requestAnimationFrame` 节流 |
| mouseup | 停止拖拽；clamp 到 [min, max]；持久化到 localStorage |
| 拖拽中鼠标离开窗口 | 使用 `document.addEventListener('mouseup', ...)` 捕获释放 |
| 双击分隔线 | 重置为默认值（Sidebar: 260, BottomPanel: 200, Split: 50/50） |

---

## 6. 样式说明

### 6.1 ResizeHandle CSS

```css
.resize-handle {
  position: relative;
  flex-shrink: 0;
}

.resize-handle::before,
.resize-handle::after {
  content: '';
  position: absolute;
}

/* 水平方向 (Sidebar / RightPanel / Split 分隔线) */
.resize-handle--horizontal {
  width: 4px;
  cursor: col-resize;
}
.resize-handle--horizontal::before {
  top: 0; bottom: 0;
  left: -4px; right: -4px;  /* 12px 实际热区 */
}

/* 垂直方向 (BottomPanel 分隔线) */
.resize-handle--vertical {
  height: 4px;
  cursor: row-resize;
}
.resize-handle--vertical::before {
  top: -4px; bottom: -4px;
  left: 0; right: 0;
}

.resize-handle:hover,
.resize-handle--dragging {
  background: var(--accent-soft);
}
```

### 6.2 右键菜单 CSS

```css
.context-menu {
  position: fixed;
  z-index: 300;
  min-width: 180px;
  max-width: 280px;
  background: var(--bg-elev);
  border: 1px solid var(--border);
  border-radius: 8px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
  padding: 4px 0;
  animation: contextMenuIn 150ms ease-out;
}

@keyframes contextMenuIn {
  from { opacity: 0; transform: scale(0.95); }
  to { opacity: 1; transform: scale(1); }
}

.context-menu-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  font-size: 13px;
  cursor: pointer;
}

.context-menu-item:hover {
  background: var(--accent-soft);
}

.context-menu-item--disabled {
  color: var(--text-disabled);
  cursor: default;
}

.context-menu-separator {
  height: 1px;
  background: var(--border);
  margin: 4px 0;
}

.context-menu-shortcut {
  color: var(--text-secondary);
  font-size: 12px;
  margin-left: 24px;
}
```

---

## 7. 状态变化

| 状态名 | 触发条件 | 视觉差异 | 数据需求 |
|--------|---------|---------|---------|
| 右键菜单打开 | 右键 Tab | 菜单弹出，背景模糊 | 菜单项列表（根据 Tab 位置动态生成） |
| 右键菜单关闭 | 点击外部 / ESC / 选择菜单项 | 菜单消失（fade-out 100ms） | — |
| 分隔线 hover | 鼠标进入 12px 热区 | 分隔线变色 (accent-soft) | — |
| 分隔线拖拽中 | mousedown + mousemove | 分隔线高亮，cursor 改变，尺寸实时更新 | 当前像素值 |
| 分隔线释放 | mouseup | 分隔线恢复默认色，尺寸持久化 | localStorage |
| 最小尺寸警告 | 拖拽到边界 | 分隔线红色，tooltip 显示 | min-width/height |
| Tooltip 显示 | hover ActivityBar 图标 200ms | tooltip 出现（fade-in 150ms） | 模块名称 + 快捷键 |
| TabBar 溢出 | Tab 总宽 > 容器宽 | 左右滚动箭头出现 | TabBar clientWidth < scrollWidth |

---

## 8. 移交清单

| 待定项 | 说明 | 建议处理方 |
|--------|------|-----------|
| 右键菜单「固定到 ActivityBar」 | 是否需要此功能（类似 VS Code 的 pin） | Phase 2 评估 |
| 右键菜单「在新窗口打开」 | 依赖 Tauri 多窗口 | Phase 2 |
| 快捷键冲突检测 | ⌘+W 和浏览器关闭 Tab 冲突（Tauri 内无问题） | 无需处理 |
| TabBar 溢出滚动灵敏度 | 滚轮每次滚动多少个 Tab？每个 120px | 实现后测试 |
| 双击分隔线重置 | 是否所有分隔线都支持双击重置 | 按需实现 |
| Tooltip 延迟 | 200ms 是否合适 VS Code 的标准 | ui-ux-pro-max |

---

> 本文件补充 `workbench.md` 的局部交互细节。与 Spec §9 拖拽、§10 响应式、§11 BDD Scenarios 对齐。
