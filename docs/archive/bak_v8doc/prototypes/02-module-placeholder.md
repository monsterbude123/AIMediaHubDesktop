---
layer: process
---

# Prototype: ModulePlaceholder 统一模块占位页

> **替代目标**: `AIServicesPage.tsx`, `TasksPage.tsx`, `TagsPage.tsx` — 3 个相同零设计模版 | **诊断关联**: P0-2

---

## 0. 设计概览

ModulePlaceholder 是一个统一的占位组件，替代当前 AI 服务/任务队列/标签管理 3 个完全相同且无交互的占位页。它传达"这个模块是什么、能做什么、何时可用"三个核心信息。

**核心设计原则**:
- 居中布局，视觉聚焦
- 功能预告清单分"已完成"和"计划中"
- 提供"回到资产管理"导航出口
- 4 个状态覆盖所有边界情况

---

## 1. 状态 1: 默认 — 功能预告页

```
┌──────────────────────────────────────────────────────────────────┐
│                                                                   │
│                                                                   │
│                          🤖 (Robot 48px, text-primary)            │
│                                                                   │
│                        AI 服务                                    │
│              AI 模型连接与媒体智能处理                              │
│                                                                   │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │  ✅ 已完成                                                  │ │
│  │                                                             │ │
│  │  ☑ 模块路由注册与导航                                        │ │
│  │  ☑ 模块基础框架搭建                                          │ │
│  │                                                             │ │
│  │  ─────────────────────────────────────────────────────────  │ │
│  │                                                             │ │
│  │  📋 计划中                                                  │ │
│  │                                                             │ │
│  │  ☐ AI 模型配置与管理界面                                     │ │
│  │  ☐ 媒体内容自动标注引擎                                      │ │
│  │  ☐ 批量处理任务提交                                          │ │
│  │  ☐ 处理结果预览与导出                                        │ │
│  │                                                             │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                   │
│           预计上线: 2026-Q3  │  优先级: P1                         │
│                                                                   │
│                   [ ← 回到资产管理 ]                              │
│                                                                   │
└──────────────────────────────────────────────────────────────────┘
```

**布局规格**:

| 元素 | Class |
|------|-------|
| 外层容器 | `flex flex-col items-center justify-center h-full py-12 px-6` |
| 模块图标 | `w-12 h-12 text-primary mb-4` |
| 模块标题 | `text-xl font-semibold text-foreground mb-1` |
| 模块描述 | `text-sm text-muted-foreground mb-8` |
| 清单卡片 | `bg-card border border-border rounded-lg p-6 max-w-lg w-full` |
| "已完成" 标题 | `text-sm font-semibold text-primary mb-3` |
| 已完成项 | `text-sm text-muted-foreground line-through` |
| 分隔线 | `border-t border-border my-4` |
| "计划中" 标题 | `text-sm font-semibold text-foreground/60 mb-3` |
| 计划项 | `text-sm text-foreground/70` |
| 排期提示 | `text-xs text-muted-foreground mt-6 text-center` |
| 导航按钮 | `variant="outline"` + ArrowLeft 图标 |

---

## 2. 状态 2: 加载中

模块配置异步加载时的骨架状态。

```
┌──────────────────────────────────────────────────────────────────┐
│                                                                   │
│                                                                   │
│                        ░░░░░░░░ (w-12 h-12, animate-pulse)        │
│                                                                   │
│                     ░░░░░░░░░░░░░░ (w-48 h-6, animate-pulse)      │
│                ░░░░░░░░░░░░░░░░░░░░ (w-64 h-4, animate-pulse)     │
│                                                                   │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │  ░░░░░░░░░░░░                                               │ │
│  │                                                             │ │
│  │  ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░                             │ │
│  │  ░░░░░░░░░░░░░░░░░░░░░░                                     │ │
│  │                                                             │ │
│  │  ─────────────────────────────────────────────────────────  │ │
│  │                                                             │ │
│  │  ░░░░░░░░░░░░                                               │ │
│  │                                                             │ │
│  │  ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░                             │ │
│  │  ░░░░░░░░░░░░░░░░░░░░░░                                     │ │
│  │  ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░                             │ │
│  │  ░░░░░░░░░░░░░░░░░░░░░░                                     │ │
│  │                                                             │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                   │
│              ░░░░░░░░░░░░░░░░░░░░ (w-40 h-3, animate-pulse)       │
│                                                                   │
│                ░░░░░░░░░░░░░░░░ (w-36 h-9, animate-pulse)         │
│                                                                   │
└──────────────────────────────────────────────────────────────────┘
```

**骨架规格**: 使用 shadcn/ui `Skeleton` 组件（`bg-muted animate-pulse rounded-md`），或纯 div + `bg-muted animate-pulse rounded`。

---

## 3. 状态 3: 模块未注册

URL 匹配到未在 `moduleRegistry` 中注册的路由时。

```
┌──────────────────────────────────────────────────────────────────┐
│                                                                   │
│                                                                   │
│                          ❓ (HelpCircle 48px, text-muted-foreground)│
│                                                                   │
│                     未知模块                                      │
│             该模块尚未注册，请检查路由配置                           │
│                                                                   │
│                    [ ← 回到资产管理 ]                             │
│                                                                   │
└──────────────────────────────────────────────────────────────────┘
```

**与状态 1 差异**: 无功能清单卡片，无排期提示，只有错误提示 + 导航按钮。

---

## 4. 状态 4: 开发中（有内容但不可交互）

当模块有部分 UI 框架但核心功能未完成时。

```
┌──────────────────────────────────────────────────────────────────┐
│                                                                   │
│                                                                   │
│                          🚧 (Construction 48px, text-amber-400)   │
│                                                                   │
│                     功能开发中                                    │
│             该模块正在积极开发中，敬请期待                           │
│                                                                   │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │  📋 功能预告                                                │ │
│  │                                                             │ │
│  │  ☑ 模块路由与导航 ✅                                        │ │
│  │  ☑ 基础 UI 框架 ✅                                          │ │
│  │  ☐ 核心功能联调 🔄 (进行中)                                 │ │
│  │  ☐ 端到端测试 ⏳                                            │ │
│  │  ☐ 用户文档 📝                                              │ │
│  │                                                             │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                   │
│                   [ ← 回到资产管理 ]                              │
│                                                                   │
└──────────────────────────────────────────────────────────────────┘
```

---

## 5. 颜色令牌使用

| 视觉元素 | 主题令牌 | 说明 |
|---------|---------|------|
| 页面背景 | `bg-background` | 继承主背景 |
| 模块图标 | `text-primary` | 主色绿 |
| 模块标题 | `text-foreground` | 前景白 |
| 模块描述 | `text-muted-foreground` | 弱化 |
| 清单卡片背景 | `bg-card` | 卡片色 |
| 清单卡片边框 | `border-border` | 边框色 |
| 已完成标题 | `text-primary` | 绿色强调 |
| 已完成项 | `text-muted-foreground line-through` | 删除线 + 弱化 |
| 分隔线 | `border-border` | 边框色 |
| 计划中标题 | `text-foreground/60` | 半透 |
| 计划项 | `text-foreground/70` | 半透 |
| 排期信息 | `text-muted-foreground` | 弱化 |
| 导航按钮 | `variant="outline"` (shadcn/ui) | 次级按钮 |
| 骨架屏 | `bg-muted animate-pulse` | 次级容器 |
| 开发中图标 | `text-amber-400` | 警告色（建设中语义） |

---

## 6. 各模块配置数据

```typescript
// 建议在 module-registry.tsx 中扩展
interface ModulePlaceholderConfig {
  icon: LucideIcon;
  title: string;
  description: string;
  completed: string[];   // 已完成功能项
  planned: string[];     // 计划中功能项
  eta: string;           // 预计上线
  priority: 'P0' | 'P1' | 'P2' | 'P3';
}

const MODULE_PLACEHOLDER_CONFIG: Record<string, ModulePlaceholderConfig> = {
  'ai-services': {
    icon: Robot,
    title: 'AI 服务',
    description: 'AI 模型连接与媒体智能处理',
    completed: ['模块路由注册与导航', '模块基础框架搭建'],
    planned: ['AI 模型配置与管理界面', '媒体内容自动标注引擎', '批量处理任务提交', '处理结果预览与导出'],
    eta: '2026-Q3',
    priority: 'P1',
  },
  'tasks': {
    icon: ListTodo,
    title: '任务队列',
    description: '后台任务管理与执行监控',
    completed: ['模块路由注册与导航', '模块基础框架搭建'],
    planned: ['任务队列可视化面板', '任务优先级调度', '失败任务自动重试', '任务执行日志查看'],
    eta: '2026-Q3',
    priority: 'P1',
  },
  'tags': {
    icon: Tags,
    title: '标签管理',
    description: '自定义标签体系创建与管理',
    completed: ['模块路由注册与导航', '模块基础框架搭建'],
    planned: ['标签 CRUD 管理界面', '层级标签树形展示', '自动标记规则引擎', '标签批量操作'],
    eta: '2026-Q4',
    priority: 'P2',
  },
};
```

---

## 7. 状态变化表

| 状态 | 触发条件 | 视觉差异 | 数据需求 |
|------|----------|---------|----------|
| **默认** | 模块已注册 + 功能未完成 | 显示图标 + 标题 + 功能清单（已完成/计划中）+ 排期 + 导航按钮 | `ModulePlaceholderConfig` |
| **加载中** | 模块配置异步获取中 | 全部替换为 `Skeleton` 占位 | 无 |
| **未注册** | 路由匹配但 moduleRegistry 无此模块 | 仅显示 ❓ + "未知模块" + 导航按钮 | 无 |
| **开发中** | 模块标记为 `status: 'in-progress'` | 🚧 图标 + 进度条式清单 | `ModulePlaceholderConfig` + `status` |

---

## 8. 源码对照

| 原型区域 | 源码文件 |
|---------|---------|
| ModulePlaceholder 组件 | 待创建: `src/components/layout/ModulePlaceholder.tsx` |
| 占位页 (AI服务) | `src/pages/AIServicesPage.tsx` → 替换为 `<ModulePlaceholder moduleKey="ai-services" />` |
| 占位页 (任务队列) | `src/pages/TasksPage.tsx` → 替换为 `<ModulePlaceholder moduleKey="tasks" />` |
| 占位页 (标签管理) | `src/pages/TagsPage.tsx` → 替换为 `<ModulePlaceholder moduleKey="tags" />` |
| 模块注册数据 | `src/components/layout/module-registry.tsx` → 扩展 `ModulePlaceholderConfig` |
