# 模块接入标准 v1.0

> **目的**: 所有业务模块接入 Workbench 框架的统一规范，防止遗漏和不一致。
> **适用范围**: 全部下游模块（assets, ai-services, tasks, tags, plugins, aigc, comfyui, models...）
> **创建日期**: 2026-07-06

---

## §1 接入等级

| 等级 | 条件 | 描述 |
|------|------|------|
| **A 级**（完整接入） | `component` + `sidebarTabs` (≥1) + `rightPanelComponent` | 功能完整，Sidebar 和 RightPanel 齐全 |
| **B 级**（基础接入） | `component` 有意义（非占位） | 核心视图已实现，Sidebar/RightPanel 待补充 |
| **C 级**（占位接入） | 占位组件显示"开发中" | 模块存在但业务逻辑未实现，仅预留 ActivityBar 入口 |

### 升级路径

```
C 级 → B 级: component 从占位替换为真实组件
B 级 → A 级: 添加 sidebarTabs + rightPanelComponent
```

---

## §2 ModuleDef 注册规范

### 2.1 命名约定

| 字段 | 规范 | 示例 |
|------|------|------|
| `id` | 小写 kebab-case | `assets`, `ai-services`, `tasks` |
| `name` | 中文短名称 ≤ 6 字 | "资产管理"、"AI 服务" |
| `icon` | Lucide 图标名（PascalCase） | `FolderOpen`, `Bot`, `ListTodo` |
| `order` | 10 的倍数（预留插入空间） | 10, 20, 30, 40 |

### 2.2 必需的 Lucide 图标映射

```typescript
// 每个模块必须使用 Lucide 图标库中存在的图标名称
assets       → FolderOpen
ai-services  → Bot
tasks        → ListTodo  
tags         → Tags
plugins      → Puzzle
diagnostic   → Activity
```

### 2.3 组件懒加载要求

```typescript
// ✅ 正确: React.lazy 懒加载
component: React.lazy(() => import('@/pages/AssetsPage')),

// ❌ 错误: 直接引用（导致首屏加载全部模块）
component: AssetsPage,
```

> **例外**: C 级占位组件体量极小（< 30 行），允许直接引用。

### 2.4 SidebarTab 规范

```typescript
sidebarTabs: [
  {
    id: 'explorer',           // 小写 kebab-case
    label: '资源浏览器',       // ≤ 5 字
    icon: 'FolderTree',        // Lucide 图标名
    component: React.lazy(...), // 懒加载
  },
],
```

- 每个模块至少 1 个 SidebarTab（A 级要求）
- SidebarTab 组件必须自包含（不接受外部 props，或从全局 Store 获取）

---

## §3 注册清单文件

### 3.1 文件位置

```
src/shared/module-registry.tsx
```

### 3.2 文件结构

```typescript
// src/shared/module-registry.tsx
// 模块注册清单 — 所有业务模块入口统一管理
//
// 接入标准: docs/specs/changes/10-app-shell/module-integration-standard.md
//
// 添加新模块步骤:
//   1. 在此文件添加模块注册条目
//   2. 确认 icon 在 Lucide 中存在
//   3. 确认 component 路径正确
//   4. 运行 tsc + vitest 验证

import React from 'react';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import type { ModuleDef } from '@shared/types/workbench';

// ── 模块定义清单 ──

const MODULE_DEFS: ModuleDef[] = [
  // 在此按 order 排序添加模块
];

// ── 注册入口 ──

export function registerAllModules(): void {
  const { registerModule } = useModuleRegistryStore.getState();
  MODULE_DEFS.forEach((mod) => registerModule(mod));
}
```

### 3.3 添加新模块步骤

```
1. 在 MODULE_DEFS 数组中添加条目（按 order 排序）
2. 确认 icon 字符串在 Lucide 中存在
3. 确认 component 的 import 路径正确
4. 更新下方接入状态表
5. 运行 pnpm tsc && pnpm vitest run 验证
```

---

## §4 接入状态跟踪

| 模块 ID | 等级 | component | sidebarTabs | rightPanel | 接入日期 | 备注 |
|---------|:----:|-----------|:-----------:|:----------:|---------|------|
| `assets` | B→A | AssetsPage | MountList (计划) | MetadataSidebar (计划) | 2026-07-06 | 核心功能完整，Sidebar/RightPanel 待补充 |
| `ai-services` | C | AIServicesPage (占位) | — | — | 2026-07-06 | 仅 migration 建表，业务逻辑待 spec |
| `tasks` | C | TasksPage (占位) | — | — | 2026-07-06 | 仅 migration 建表，业务逻辑待 spec |
| `tags` | C | TagsPage (占位) | — | — | 2026-07-06 | 仅 migration 建表，业务逻辑待 spec |
| `plugins` | B | PluginManager | — | — | 2026-07-06 | 插件管理已实现，无 sidebar |
| `diagnostic` | N/A | 独立路由 `/diagnostic-test` | — | — | — | 不接入 Workbench |
| `aigc` | — | 未实现 | — | — | — | 待 modules/06-aigc-capabilities.md |
| `comfyui` | — | 未实现 | — | — | — | 待 modules/07-comfyui-integration.md |
| `models` | B→A | ModelsPage (未实现) | model-explorer (plan) | ModelDetail (plan) | — | spec回流完成，接入标准已对齐，待用户审批 |

---

## §5 验证清单

每个模块接入后，逐项检查：

```
[ ] ActivityBar 中出现图标按钮
[ ] WelcomePanel 中出现快捷入口卡片
[ ] 点击图标后 TabPane 正确渲染模块内容
[ ] 模块组件无控制台错误
[ ] SidebarTab（如有）正确渲染
[ ] RightPanel（如有）正确渲染
[ ] TSC 0 errors
[ ] vitest 全部通过
[ ] 切换模块时无状态泄漏
```

---

## §6 禁止行为

| 禁止 | 替代 |
|------|------|
| 在组件内部调用 `registerModule()` | 统一在 `module-registry.tsx` 注册 |
| 不经过 module-registry.tsx 直接注册 | 所有注册走清单文件 |
| icon 使用不存在的 Lucide 图标 | 先确认 exist，再注册 |
| C 级模块使用 React.lazy 包装 | C 级体量极小，直接引入即可 |
| 忘记更新接入状态表 | 接入时同步更新 §4 |
