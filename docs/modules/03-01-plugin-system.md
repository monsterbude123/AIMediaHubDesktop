---
layer: fact
---

# 模块 0: 插件系统

> **版本**: v3.0.0-alpha.9  
> **依赖**: 无（平台基础模块）  
> **被依赖**: 资产管理、AI服务、任务队列、标签系统、共享模块、Workbench App Shell（00-02-app-shell）  
> **实施状态**: 🟢 已实现 — 01-scaffold-foundation 完成（Review 4.580/5 CONDITIONAL PASS）。PluginRegistry（扫描/启用/禁用/重扫）+ 6 REST 端点 + SSE 事件流 + plugin_registry 表 migration + 前端 PluginManager + PluginOutlet + pluginStore。26-ui-redesign 新增 PluginSidebar + PluginDetailPanel 独立模块 UI（B 级）。  
> **00-02-app-shell 关系**: `moduleRegistryStore`（Workbench 模块注册）与 `pluginStore`（插件管理）职责不同：前者管理业务模块向 Workbench 容器的注册（ModuleDef），后者管理插件的启用/禁用生命周期。两者独立运行，无直接依赖。
> **26-ui-redesign 增量**: 🟢 PluginSidebar（插件列表 + 搜索/筛选）+ PluginDetailPanel（插件详情 + 启用/禁用/配置）完整 UI（B 级），通过 `module-registry.tsx` 注册为 Workbench 模块

## §0 摘要

- **功能**: 插件生命周期管理（扫描/启用/禁用/重扫）+ manifest 解析 + 6 REST 端点 + SSE 事件流 + plugin_registry 表
- **职责**: 平台扩展机制；不执行插件业务逻辑；不管理插件通信
- **状态**: 🟢 已实现（01-scaffold-foundation, Review 4.580/5 CONDITIONAL PASS + 26-ui-redesign PluginSidebar/PluginDetailPanel B 级 UI）
- **DoD**: manifest 校验 + 持久化 + 标签维度注册 + UI 贡献点 + 隔离数据目录

> **何时读**: 写插件 / 理解 SDK 边界 / 排查插件注册问题
> **不读**: 写资产管理 / 任务队列 / 共享模块功能（这些模块引用本模块但不修改本模块）| [返回 INDEX](../INDEX.md)
---

## 1. 职责边界

插件系统管理所有 AIGC 应用插件的生命周期。它是平台的**扩展机制**，不是平台的功能之一。

**做什么**:
- 扫描 `src/plugins/` 目录发现插件
- 验证 `manifest.json` 格式和权限声明
- 管理插件启用/禁用状态（持久化到 `plugin_registry` 表）
- 动态注册插件路由和侧边栏菜单
- 根据 manifest 创建标签维度和预置标签值
- 为每个插件创建隔离的数据目录

**不做什么**:
- 不执行插件的业务逻辑
- 不管理插件间的通信（插件隔离是原则）
- 不提供插件在线分发（MVP 阶段插件在项目内）

### 与其他模块的关系

```
插件系统 → 标签系统: manifest.tag_dimensions → 自动创建 tag_categories + tags（scope=app:{id}）
插件系统 → 任务队列: 插件提交任务时 Header X-Plugin-ID → aigc_tasks.source
插件系统 → 资产管理: 插件通过共享模块调用 AssetAPI
插件系统 → 共享模块: 插件通过 @shared/ 路径别名引用
```

---

## 2. 设计模式

| 模式 | 场景 | 实现 |
|------|------|------|
| **注册表模式** | PluginRegistry 维护所有插件 | Rust 后端：HashMap<String, PluginManifest> + SQLite 持久化 |
| **观察者模式** | 插件启用/禁用事件通知 | 通过 broadcast channel 通知前端重载路由 |
| **策略模式** | 插件加载方式 | 内联组件（lazy import） vs 预留 iframe 隔离 |

---

## 3. 数据模型

### 3.1 plugin_registry 表

```sql
CREATE TABLE plugin_registry (
    id              TEXT PRIMARY KEY,         -- e.g. "drama-bench"
    name            TEXT NOT NULL,            -- "剧本创作台"
    version         TEXT NOT NULL,            -- "1.0.0"
    enabled         INTEGER NOT NULL DEFAULT 0,
    manifest_json   TEXT NOT NULL,            -- 完整的 manifest.json 内容
    data_dir        TEXT,                     -- 插件数据目录路径
    installed_at    TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
```

### 3.2 manifest.json 规范

```json
{
  "$schema": "./manifest-schema.json",
  "id": "drama-bench",
  "name": "剧本创作台",
  "version": "1.0.0",
  "description": "AI辅助剧本创作工具",
  "platform_version": ">=3.0.0",
  "entry": "index.tsx",
  "permissions": [
    "assets:read",
    "tasks:create",
    "tasks:read",
    "tags:read",
    "tags:write"
  ],
  "tag_dimensions": [
    {
      "key": "drama_role",
      "name": "剧本角色",
      "parent": null,
      "preset_values": ["主角", "配角", "群演"]
    },
    {
      "key": "drama_episode",
      "name": "剧本集数",
      "parent": null
    }
  ],
  "ui_contributions": {
    "sidebar_menu": {
      "label": "剧本创作",
      "icon": "drama",
      "order": 1
    },
    "routes": ["/plugins/drama-bench/*"]
  }
}
```

### 3.3 字段说明

| 字段 | 必填 | 说明 |
|------|------|------|
| `id` | ✅ | 唯一标识，kebab-case，与目录名一致 |
| `name` | ✅ | 人类可读名称 |
| `version` | ✅ | 语义化版本 |
| `platform_version` | ✅ | 要求的平台最低版本。支持 `>=3.0.0` 格式（`semver` crate 解析）。不支持 `^`/`~` 范围。 |
| `entry` | ✅ | 插件入口组件文件（相对于插件目录） |
| `permissions` | ✅ | 能力声明数组，平台在 API 层校验 |
| `tag_dimensions` | 否 | 插件需要的标签维度，解析时自动创建 |
| `tag_dimensions[].preset_values` | 否 | 预置标签值，自动写入 tags 表 |
| `ui_contributions` | 否 | 插件注册的 UI 贡献点 |

> 完整 JSON Schema 定义见 [manifest-schema.json](../contracts/manifest-schema.json)。PluginRegistry 加载时使用此 Schema 校验。

### 3.4 权限清单

| 权限标识 | 允许的操作 |
|----------|-----------|
| `assets:read` | 查询资产列表、详情、内容、缩略图 |
| `assets:write` | 触发扫描、删除资产 |
| `tasks:create` | 提交 AIGC 任务 |
| `tasks:read` | 查询任务状态、订阅任务事件 |
| `tasks:cancel` | 取消进行中的任务 |
| `tags:read` | 查询标签、标签维度 |
| `tags:write` | 创建/修改/删除标签 |
| `config:read` | 读取插件自身配置 |
| `config:write` | 写入插件自身配置 |

---

## 4. API 设计

### 4.1 插件管理 API

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/plugins` | 列出所有已发现的插件 |
| GET | `/api/v1/plugins/:id` | 获取单个插件的详情 |
| POST | `/api/v1/plugins/:id/enable` | 启用插件 |
| POST | `/api/v1/plugins/:id/disable` | 禁用插件 |

### 4.2 插件配置 API

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/plugins/:id/config` | 读取插件配置 |
| PUT | `/api/v1/plugins/:id/config` | 写入插件配置 |

> 共享模块中的 `PluginAPI` 封装了上述接口，插件开发者不需要直接调 HTTP。

---

## 5. 关键流程

### 5.1 插件发现与注册

```
平台启动 (main.rs)
  → PluginRegistry::scan("src/plugins/")
  → 遍历每个子目录:
      1. 读取 manifest.json
      2. 校验 JSON Schema
      3. 校验 platform_version 兼容性
      4. 检查 plugin_registry 表：
         - 不存在 → INSERT (enabled=false)
         - 存在 → 比对 version，不同则 UPDATE manifest_json
      5. 如果 enabled=true：
         a. 根据 manifest.tag_dimensions 创建/更新标签维度和预置值
         b. 注册 React Router 路由
         c. 注册侧边栏菜单
```

### 5.2 插件启用

```
用户点击"启用" → POST /api/v1/plugins/:id/enable
  → PluginRegistry::enable(id)
  → 更新 plugin_registry.enabled = true
  → 执行标签维度创建
  → 通过 broadcast channel 通知前端：
      → 前端 PluginLoader 动态懒加载插件入口组件
      → 注册到 React Router
      → 侧边栏添加菜单项
```

### 5.3 插件运行

```
用户点击侧边栏菜单 → React Router 匹配 /plugins/drama-bench/*
  → 加载插件入口组件 (React.lazy import)
  → 插件内部 @shared/api-client 调平台 API
  → Header 自动附加 X-Plugin-ID: drama-bench
  → 平台校验权限 → 执行操作 → 返回结果
```

---

## 6. 权限校验方案

### 6.1 Axum Middleware 层实现

```
请求进入 → PluginPermissionLayer (Tower Layer)
  → 读取 Header X-Plugin-ID
  → 如果为空 → pass（平台 UI 自身调用，全权限）
  → DB 查询 plugin_registry → manifest.permissions
  → 请求路径匹配 RoutePermissionMap:
      GET  /api/v1/assets              → assets:read
      POST /api/v1/aigc/tasks           → tasks:create
      PUT  /api/v1/assets/:id/tags      → tags:write
      ...
  → permissions 包含所需权限 → pass
  → 不包含 → 403 Forbidden + 错误码 501004
```

RoutePermissionMap 在应用启动时从路由定义中构建，不需要每个 handler 手动校验。

### 6.2 Phase 1 隔离边界（明确标注）

Phase 1 的插件隔离是基于**约定**的，不是沙箱级别的：

| 插件可以做 | 插件不应做（约定） | 实际能否阻止 |
|-----------|-------------------|:---:|
| 通过 @shared/ 调平台 API | 直接 fetch 第三方 API | ❌ 无法阻止 |
| 在自己的插件目录读写文件 | 访问其他插件数据目录 | ❌ 约定 |
| 订阅 events 事件 | 修改平台 DOM / CSS 变量 | ❌ 约定 |
| 使用 localStorage | 读取其他插件存储的 key | ❌ 约定 |

> **明确声明**: Phase 1 的隔离基于开发者约定，非运行时沙箱。用户应只安装可信来源的插件。Phase 3 将引入 iframe 隔离。

## 7. 插件卸载与数据清理

| 操作 | 标签维度 (scope=app:{id}) | 任务记录 (source=plugin:{id}) | 数据目录 | 配置 |
|------|--------------------------|------------------------------|----------|------|
| **禁用** | 保留（标签关联的资产不受影响） | 保留（历史审计） | 保留 | 保留 |
| **删除插件目录** | 保留（不自动清理） | 保留 | 不自动删除 | 不自动删除 |

清理逻辑：用户可在设置中手动"清除插件数据"，此操作不可逆。Phase 1 不提供自动清理 — 先观察实际使用模式再决定。

**"重置插件数据"按钮**（Phase 1 提供，应对反复安装/卸载导致的数据目录堆积）:
- 清空插件数据目录但保留目录结构
- 删除该插件 scope=app:{id} 的标签（CASCADE 到 asset_tags）
- 保留任务记录（source=plugin:{id} 的任务保留，用于审计）
- 不可逆操作，带确认弹窗

---

## 8. 错误处理

| 错误码 | 场景 | HTTP 状态码 |
|--------|------|------------|
| 501001 | 插件目录不存在或无 manifest | 404 |
| 501002 | 插件未启用 | 403 |
| 501003 | manifest JSON Schema 校验失败 | 400 |
| 501004 | 插件权限不足 | 403 |
| 501005 | platform_version 不兼容 | 400 |
| 501006 | 重复启用/禁用 | 409 |

---

## §9. 组件接入模式（00-01-foundation 沉淀）

> **来源**: 01-scaffold-foundation 实现 + 26-ui-redesign 布局重构  
> **沉淀日期**: 2026-07-23  
> **适用范围**: 所有业务模块的 UI 组件开发

### 9.1 纯展示组件模式

所有 00-01-foundation 组件遵循**纯展示组件**约定：只接收 `Props`，数据由父组件注入。

> 反模式：子组件禁止直接 import/读 Store，详见 `../standards/component-patterns.md` §1.1

| 规则 | 说明 | 正确示例 |
|------|------|---------|
| Props 驱动 | 组件只通过 Props 接口接收数据 | `ActivityBarIcon(Props)`, `NavLink(Props)` |
| 禁止 Store | 组件文件内禁止 `import { useXxxStore }` — 详见 `../standards/component-patterns.md` §1.2 | 所有 00-01-foundation 组件 0 Store import |
| Props 对齐契约 | Props 类型必须与 `docs/specs/contracts/component-props.md` 定义一致 | `ActivityBarIconProps` 字段名/类型完全对齐契约 |

**示例 — ActivityBarIcon / NavLink 纯 Props 模式**：

```typescript
// src/components/00-01-foundation/ActivityBarIcon.tsx
export interface ActivityBarIconProps {
  icon: LucideIcon;         // ← 来自父组件传入，不读 Store
  label: string;
  moduleId: string;
  isActive: boolean;        // ← layoutStore 数据由父组件注入
  onClick: (moduleId: string) => void;
}
```

> 代码见 `src/components/00-01-foundation/ActivityBarIcon.tsx` (43 行) 和 `NavLink.tsx` (49 行)。两者文件内无任何 Store import。

### 9.2 DesktopShell 单一数据注入点

只有 `DesktopShell.tsx` 读取全部 Store，所有子组件通过 Props 接收数据。

**Props 链示例**: DesktopShell → WelcomeContent → QuickActionCard：

```
DesktopShell.tsx          ← 唯一 Store 读取点
  ├── useLayoutStore()    ← 读 breakpoint/sidebarExpanded/...
  ├── useWorkbenchStore() ← 读 root/activeModuleId/...
  └── Props 注入子组件

WelcomeContent.tsx         ← 纯 Props 组件
  └── WelcomeContentProps
      ├── modules: ModuleDef[]         ← 来自 moduleRegistryStore
      ├── version: string              ← 来自 appConfigStore
      ├── recentItems: RecentItem[]    ← 来自 recentItemsStore
      └── onXxx callbacks              ← 回调不穿透 Store

QuickActionCard.tsx        ← 纯 Props 组件（最深叶子）
  └── QuickActionCardProps
      ├── icon: LucideIcon
      ├── title: string
      ├── description: string
      └── onClick: () => void
```

> 源码验证: `DesktopShell.tsx` 第 29-37 行集中 import Store；`WelcomeContent.tsx` 第 13-23 行 Props 接口；`QuickActionCard.tsx` 第 6-11 行 Props 接口。三者均无跨层 Store 引用。

**禁止模式**：

> 反模式：子组件禁止直接 import/读 Store、禁止跨层透传 Store 引用、禁止 Context 绕过 Props — 详见 `../standards/component-patterns.md` §1.1。00-01-foundation 暂不引入 Context（保持简单）。

### 9.3 组件目录约定

所有 UI 组件按模块分组，遵循固定目录结构：

```
src/components/{NN}-{name}/     ← 新建模块组件放此
├── ComponentA.tsx               ← 每个组件一个文件，不内联
├── ComponentB.tsx
├── __tests__/                   ← 测试放在同目录
│   ├── contract.test.tsx        ← 契约测试（必含）
│   ├── ComponentA.test.tsx      ← 单元测试
│   └── ComponentB.test.tsx
└── index.ts                     ← barrel export（可选）
```

| 约定 | 说明 |
|------|------|
| 目录名 | `{NN}-{kebab-case}`，NN = 模块编号（00=foundation, 01=layout, ...） |
| 一组件一文件 | 禁止将多个组件写在同一文件（详见 `../standards/component-patterns.md` §11） |
| 测试放 `__tests__/` | 与 Vitest 默认配置对齐 |
| contract.test.tsx 必含 | 每个组件目录必须有此文件（见 §9.4） |

> 参考: `src/components/00-01-foundation/` — 9 个组件 + `__tests__/` 目录含 contract.test.tsx + 8 个独立测试文件。

### 9.4 关联文档

| 文档 | 路径 | 说明 |
|------|------|------|
| 组件 Props 契约 | `docs/specs/contracts/component-props.md` | 所有组件 Props 接口定义 |
| 交互状态契约 | `docs/specs/contracts/interaction-states.md` | 5 态矩阵 + 空态矩阵 |
| 设计令牌契约 | `docs/specs/contracts/design-tokens.md` | CSS 令牌 + Tailwind 映射 |
| Store 契约 | `docs/specs/contracts/store-contracts.md` | Zustand Store 接口 |
| 组件模式标准 | `docs/standards/component-patterns.md` | 编码规范（§6 DesktopShell 单一注入点 / §7 Portal 浮层 / §8 ErrorBoundary / §9 可选 Props） |

### 9.5 ActivityBar 图标注册 / SidebarTab 注册

> **来源**: 00-02-app-shell 实现，DesktopShell Props 注入链路

#### 9.5.1 模块注册入口

每个业务模块在 `moduleRegistryStore` 中注册 `ModuleDef`，由 `DesktopShell` 统一读取后注入给 `ActivityBar` 和 `Sidebar`：

```typescript
// moduleRegistryStore 中注册模块示例
moduleRegistryStore.registerModule({
  id: 'queue-manager',
  name: '队列管理',
  icon: 'ListOrdered',          // ← lucide 图标名，ActivityBar 渲染
  order: 3,
  sidebarTabs: [                 // ← SidebarTab 定义，注入给 Sidebar
    { id: 'all-queues', label: '所有队列', icon: 'List' },
    { id: 'completed', label: '已完成', icon: 'CheckCircle' },
    { id: 'failed', label: '失败', icon: 'XCircle' },
  ],
  mainComponent: lazy(() => import('./QueueModule')),
});
```

#### 9.5.2 注入链路

```
moduleRegistryStore.registerModule(ModuleDef)
  ↓
DesktopShell.tsx
  ├── useModuleRegistryStore → modules (ModuleDef[])
  │     ├── ActivityBar ← Props: modules, activeModuleId, onActivate
  │     │   └── 渲染: modules.map(m → ActivityBarIcon({ icon: m.icon, label: m.name, ... }))
  │     │
  │     └── activeModuleId → moduleDef
  │           └── Sidebar ← Props: sidebarTabs (= moduleDef.sidebarTabs), moduleName, ...
  │               └── 渲染: sidebarTabs.map(t → NavLink(t))
```

#### 9.5.3 关键约束

| 约束 | 说明 |
|------|------|
| `icon` 字段 | 必须为 `lucide-react` 图标名（字符串），`DesktopShell` 通过 `getIcon()` 解析 → `LucideIcon` 组件 |
| `sidebarTabs` | 可选，模块无侧边栏时不定义 |
| Props 唯一来源 | `ActivityBar` / `Sidebar` 不直接 import `moduleRegistryStore`，所有数据来自 `DesktopShell` Props 注入（符合 §9.2 单一注入点模式） |
| 纯展示组件 | `ActivityBarIcon` / `NavLink` 本身不 import 任何 Store，纯 Props 驱动（见 §9.1） |

#### 9.5.4 与 pluginStore 的区别

| 维度 | `moduleRegistryStore` | `pluginStore` |
|------|----------------------|---------------|
| 职责 | 业务模块向 Workbench 注册 | 插件生命周期（启用/禁用/扫描） |
| 数据 | `ModuleDef`（icon/sidebarTabs/mainComponent） | `PluginManifest`（permissions/tag_dimensions/ui_contributions） |
| 注入点 | DesktopShell → ActivityBar/Sidebar | PluginManager → PluginOutlet |
| 关系 | 无直接依赖，独立运行 | 无直接依赖，独立运行 |

---
