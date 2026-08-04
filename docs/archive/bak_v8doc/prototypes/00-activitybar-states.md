---
layer: process
---

# Prototype: ActivityBar 各状态

> **组件**: `src/components/layout/ActivityBar.tsx` | **技术栈**: React 19 + Tailwind 4 + shadcn/ui | **主题**: 暗色主题

---

## 0. 设计概览

ActivityBar 是左侧极窄垂直栏（`w-12`，48px），承载 5 个模块图标按钮 + 底部连接状态指示器。它是模块切换的主入口。

```
┌────┐
│ 📦 │  ← 资产管理
│ 🤖 │  ← AI 服务
│ 📋 │  ← 任务队列
│ 🏷  │  ← 标签管理
│ 🔌 │  ← 插件管理
│    │
│    │
│ 🟢 │  ← 连接状态指示器
└────┘
```

---

## 1. 状态 1: 默认态

所有图标为 `text-muted-foreground`，底部连接指示器为绿色圆点（`bg-primary`）。

```
┌────┐
│    │  ← bg-sidebar (w-12, h-full)
│ 📦 │  ← text-muted-foreground, tooltip="资产管理"
│    │
│ 🤖 │  ← text-muted-foreground, tooltip="AI 服务"
│    │
│ 📋 │  ← text-muted-foreground, tooltip="任务队列"
│    │
│ 🏷  │  ← text-muted-foreground, tooltip="标签管理"
│    │
│ 🔌 │  ← text-muted-foreground, tooltip="插件管理"
│    │
│    │  (flex-1 空白区域)
│    │
│ 🟢 │  ← bg-primary (绿色圆点 w-2 h-2 rounded-full)
│    │     tooltip="已连接"
└────┘
```

**样式规格**:

| 元素 | Class |
|------|-------|
| 容器 | `flex flex-col items-center py-3 gap-1 w-12 h-full bg-sidebar border-r border-sidebar-border` |
| 图标按钮 (默认) | `w-9 h-9 flex items-center justify-center rounded-md text-muted-foreground` |
| Tooltip | shadcn/ui Tooltip 组件，`side="right" sideOffset={8}` |
| 底部连接点容器 | `mt-auto pb-3` |
| 连接点 (已连接) | `w-2 h-2 rounded-full bg-primary` |

---

## 2. 状态 2: 活跃态（当前选中模块）

当前激活的模块图标高亮为 `text-primary`，左侧有 `border-l-2 border-primary` 指示条。

> **示例: 资产管理模块激活**

```
┌────┐
│    │
│ ▐📦 │  ← border-l-2 border-primary + text-primary（活跃）
│    │
│ 🤖 │  ← text-muted-foreground（非活跃）
│    │
│ 📋 │  ← text-muted-foreground
│    │
│ 🏷  │  ← text-muted-foreground
│    │
│ 🔌 │  ← text-muted-foreground
│    │
│    │
│ 🟢 │  ← bg-primary
└────┘
```

**活跃态样式**:

| 元素 | Class |
|------|-------|
| 活跃图标按钮 | `w-9 h-9 flex items-center justify-center rounded-md text-primary border-l-2 border-primary` |
| 背景变化 | 可选加 `bg-accent/50` 强调 |

---

## 3. 状态 3: Hover 态

鼠标悬停时图标按钮过渡到 `bg-accent text-foreground`，带 150ms transition。

> **示例: 鼠标悬停在 AI 服务图标上**

```
┌────┐
│    │
│ 📦 │  ← text-muted-foreground（非活跃）
│    │
│ ░🤖░│  ← bg-accent + text-foreground（hover 态）
│    │      transition-colors duration-150
│ 📋 │  ← text-muted-foreground
│    │
│ 🏷  │  ← text-muted-foreground
│    │
│ 🔌 │  ← text-muted-foreground
│    │
│    │
│ 🟢 │
└────┘
```

**Hover 态样式**:

| 元素 | Class |
|------|-------|
| 图标按钮 (hover) | `hover:bg-accent hover:text-foreground transition-colors duration-150` |
| 活跃态 + hover | `text-primary border-l-2 border-primary hover:bg-accent/50`（叠加） |

---

## 4. 状态 4: 未连接态

后端不可达时，底部绿色圆点变为灰色（`bg-muted-foreground`），tooltip 变为"未连接"。

```
┌────┐
│    │
│ 📦 │  ← 图标正常显示，但点击可能触发错误
│    │
│ 🤖 │
│    │
│ 📋 │
│    │
│ 🏷  │
│    │
│ 🔌 │
│    │
│    │
│ ⚫ │  ← bg-muted-foreground（灰色圆点）
│    │     tooltip="未连接 — 请检查后端"
└────┘
```

**未连接态样式**:

| 元素 | Class |
|------|-------|
| 连接点 (未连接) | `w-2 h-2 rounded-full bg-muted-foreground` |
| 脉冲动画（可选） | `animate-pulse` 表示连接中断中 |

---

## 5. 状态变化表

| 状态 | 触发条件 | 视觉差异 |
|------|----------|---------|
| **默认** | 组件挂载，无交互 | 所有图标 `text-muted-foreground`，连接点绿色 |
| **活跃** | 用户点击某个模块图标 / 路由匹配 | 对应图标 `text-primary` + `border-l-2 border-primary` |
| **Hover** | 鼠标悬停任意图标 | `bg-accent` + `text-foreground`，150ms 过渡 |
| **未连接** | 后端心跳失败 / SSE 断开 | 底部圆点变为 `bg-muted-foreground`，tooltip 更新 |

---

## 6. 颜色令牌使用

| 视觉元素 | 主题令牌 | 说明 |
|---------|---------|------|
| ActivityBar 背景 | `bg-sidebar` | 与 Sidebar 一致 |
| 右边框 | `border-sidebar-border` | 分割线 |
| 默认图标色 | `text-muted-foreground` | 弱化非活跃项 |
| 活跃图标色 | `text-primary` | 主色调高亮 |
| 活跃指示条 | `border-primary` | 左侧 2px 绿条 |
| Hover 背景 | `bg-accent` | 次级高亮 |
| Hover 文字 | `text-foreground` | 前景白 |
| 连接点 (在线) | `bg-primary` | 绿色 |
| 连接点 (离线) | `bg-muted-foreground` | 灰色 |

---

## 7. 源码对照

| 原型区域 | 源码文件 |
|---------|---------|
| ActivityBar 容器 | `src/components/layout/ActivityBar.tsx` |
| 模块注册/图标映射 | `src/components/layout/module-registry.tsx` |
| 连接状态 | `src/store/connectionStore.ts` / `src/hooks/useConnectionStatus.ts` |
