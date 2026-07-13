# 模块接入标准 v1.2

> **项目级标准**: 本文件从 [archive/done/10-app-shell/module-integration-standard.md](../archive/done/10-app-shell/module-integration-standard.md) 提炼而来（2026-07-10 Phase 9 Archive 同步）— 事实唯一源，所有引用应指向本文件
> **目的**: 所有业务模块接入 Workbench 框架的统一规范，防止遗漏和不一致。
> **适用范围**: 全部下游模块（assets, ai-services, tasks, tags, plugins, aigc, comfyui, models...）
> **创建日期**: 2026-07-06
> **2026-07-07 增量**: 新增 §4 ModuleConfigContribution 协议（系统设置中心贡献项规范），原 §1-§6 全部保留。
> **2026-07-09 增量**: 新增 §7 响应式 + 紧凑 UI 条款
> **提炼日期**: 2026-07-10（归档 → 项目级）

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
// 接入标准: docs/standards/module-integration.md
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

## §4 ModuleConfigContribution 协议（2026-07-07 增量）

> **目的**：定义业务模块如何向系统设置中心（SystemSettingsPage）贡献设置项，遵循「容器拥有配置 / 业务模块贡献配置」职责划分。
> **与 §3 模块注册的关系**：本协议**独立于**模块注册协议，专注系统设置贡献。模块可以只注册不贡献、只贡献不注册（特殊场景），或两者都做。
> **存储后端**：`useAppConfigStore`（Zustand persist 中间件 → localStorage `aigc-app-config-v1`）。

### 4.1 类型定义

```typescript
// src/shared/types/moduleConfigContribution.ts

/** 控件类型 */
export type ConfigControlType = 'switch' | 'select' | 'slider' | 'text' | 'number';

/** 单个配置字段 */
export interface ConfigFieldDef {
  /** 配置项 key，全局唯一（如 'ai.timeout'、'assets.thumbnailSize'） */
  key: string;
  /** 显示标签（中文优先） */
  label: string;
  /** 描述（hover tooltip / 帮助文字） */
  description?: string;
  /** 控件类型 */
  type: ConfigControlType;
  /** 默认值（undefined 时由业务模块自行 fallback） */
  defaultValue: unknown;
  /** 仅 type === 'select' 时有效 */
  options?: Array<{ value: string | number; label: string }>;
  /** 仅 type === 'slider' | 'number' 时有效 */
  min?: number;
  max?: number;
  step?: number;
}

/** 配置类别（一组相关字段） */
export interface ConfigCategoryDef {
  /** 类别 ID（'ai' / 'assets' / 'editor'） */
  id: string;
  /** 类别显示名（中文优先） */
  label: string;
  /** 该类别下的字段列表 */
  fields: ConfigFieldDef[];
}

/** 模块贡献的完整结构 */
export interface ModuleConfigContribution {
  /** 贡献方模块 ID（与 ModuleDef.id 对齐） */
  moduleId: string;
  /** 贡献方模块名（显示在设置页归属下） */
  moduleName: string;
  /** 类别排序（数字越小越靠前，默认 100） */
  order?: number;
  /** 贡献的类别列表（≥ 1 个） */
  categories: ConfigCategoryDef[];
}
```

### 4.2 注册 API

`useAppConfigStore` 暴露以下 API 用于管理 contributions：

```typescript
interface AppConfigState {
  contributions: ModuleConfigContribution[];

  /** 注册贡献（id 已存在则覆盖） */
  registerContribution: (c: ModuleConfigContribution) => void;

  /** 注销贡献（按 moduleId 移除） */
  unregisterContribution: (moduleId: string) => void;
}
```

| API | 调用方 | 时机 | 副作用 |
|-----|--------|------|--------|
| `registerContribution(c)` | 业务模块（推荐在 `registerAllConfigContributions()` 中） | 应用启动时 或 业务模块 lazy mount 时 | 1) 加入 `contributions` 数组；2) 持久化到 localStorage；3) 通知所有订阅者 |
| `unregisterContribution(moduleId)` | 业务模块 unmount 时（极少使用） | 业务模块销毁时 | 1) 从 `contributions` 数组移除；2) 持久化到 localStorage；3) 通知所有订阅者 |

### 4.3 注册步骤（业务模块接入指南）

```
1. 在 src/shared/types/moduleConfigContribution.ts 确认类型已定义
2. 在业务模块目录创建 contribute.ts（或 contribute.tsx）：
     export const myModuleConfigContribution: ModuleConfigContribution = {
       moduleId: 'my-module',
       moduleName: '我的模块',
       order: 50,
       categories: [
         { id: 'mymodule', label: '我的模块', fields: [...] },
       ],
     };
3. 在 src/shared/module-registry.tsx 末尾添加 registerAllConfigContributions()：
     function registerAllConfigContributions() {
       const { registerContribution } = useAppConfigStore.getState();
       registerContribution(myModuleConfigContribution);
     }
4. 在应用入口（main.tsx）调用 registerAllConfigContributions()（在 registerAllModules() 之后）
5. 业务模块订阅自身贡献的字段：
     useEffect(() => {
       const unsub = useAppConfigStore.subscribe(
         (s) => s.contributions,  // 或更精确的 selector
         (contributions) => { /* 读取字段值 */ }
       );
       return unsub;
     }, []);
```

### 4.4 完整示例（mock 注册 — AI 服务模块）

```typescript
// src/shared/module-registry.tsx
import { useAppConfigStore } from '@shared/stores/appConfigStore';
import type { ModuleConfigContribution } from '@shared/types/moduleConfigContribution';

// ── 配置贡献清单 ──

const AI_SERVICES_CONTRIBUTION: ModuleConfigContribution = {
  moduleId: 'ai-services',
  moduleName: 'AI 服务',
  order: 100,
  categories: [
    {
      id: 'ai',
      label: 'AI 服务',
      fields: [
        {
          key: 'ai.timeout',
          label: '请求超时（秒）',
          description: '单次 API 请求的最大等待时间',
          type: 'number',
          defaultValue: 60,
          min: 10,
          max: 300,
          step: 10,
        },
        {
          key: 'ai.retryCount',
          label: '失败重试次数',
          description: '请求失败时自动重试的次数',
          type: 'number',
          defaultValue: 3,
          min: 0,
          max: 10,
          step: 1,
        },
        {
          key: 'ai.provider',
          label: '默认 Provider',
          type: 'select',
          defaultValue: 'openai',
          options: [
            { value: 'openai', label: 'OpenAI' },
            { value: 'gemini', label: 'Google Gemini' },
            { value: 'comfyui', label: 'ComfyUI（本地）' },
          ],
        },
      ],
    },
  ],
};

// ── 注册入口 ──

function registerAllConfigContributions(): void {
  const { registerContribution } = useAppConfigStore.getState();
  registerContribution(AI_SERVICES_CONTRIBUTION);
}

// 在 main.tsx 中调用：
//   registerAllModules();
//   registerAllConfigContributions();
```

### 4.5 5 种控件契约

| 控件类型 | UI 形态 | 字段要求 | SystemSettingsPage 渲染 |
|---------|--------|---------|------------------------|
| `switch` | toggle / switch（boolean） | `key`, `label`, `defaultValue: boolean` | `<Switch checked={value} onChange={...} />` |
| `select` | 下拉单选 | `key`, `label`, `options[]` | `<Select value={value} onChange={...}>` |
| `slider` | 滑块（数字） | `key`, `label`, `min`, `max`, `step`, `defaultValue: number` | `<Slider value={value} min={min} max={max} step={step} />` |
| `text` | 文本输入 | `key`, `label`, `defaultValue: string` | `<Input type="text" value={value} onChange={...} />` |
| `number` | 数字输入（带 +/-） | `key`, `label`, `min`, `max`, `step`, `defaultValue: number` | `<Input type="number" value={value} onChange={...} />` |

### 4.6 职责划分（铁律）

| 主体 | 可做 | 不可做 |
|------|------|--------|
| **10-app-shell（容器）** | 拥有 `useAppConfigStore.ui.* / workbench.* / editor.*` 字段；提供 `setUiTheme / setDiagnosticEnabled` 等 setter；定义 `SystemSettingsPage` 容器；定义 `ModuleConfigContribution` 类型 | 业务模块私有配置（如 `ai.timeout`）应通过 `registerContribution` 贡献，不直接写在 `useAppConfigStore` |
| **业务模块** | 通过 `registerContribution` 贡献设置项；订阅 `useAppConfigStore` 读取自身贡献的字段值 | 直接调用 `setUiTheme` / `setDiagnosticEnabled` 等 10-app-shell 拥有的 setter；直接修改 `useAppConfigStore.ui.*` |
| **SystemSettingsPage** | 读取 `useAppConfigStore.contributions` 渲染所有贡献字段 | 硬编码任何业务模块的字段 |

### 4.7 验证清单（接入后必查）

```
[ ] ModuleConfigContribution 类型在 src/shared/types/moduleConfigContribution.ts 已定义
[ ] 业务模块的 contribution 对象在 src/shared/module-registry.tsx 末尾定义
[ ] registerAllConfigContributions() 在 main.tsx 中被调用（位于 registerAllModules 之后）
[ ] 应用启动后 useAppConfigStore.contributions.length === 业务模块数
[ ] SystemSettingsPage「扩展」分类下出现该模块的字段
[ ] 字段使用对应的控件（switch / select / slider / text / number）
[ ] 修改字段值 → 立即写回 useAppConfigStore
[ ] 刷新页面后字段值保持（持久化生效）
[ ] 业务模块订阅字段变更的回调能触发
[ ] TSC 0 errors
[ ] vitest 全部通过
```

### 4.8 禁止行为

| 禁止 | 替代 | 原因 |
|------|------|--------|
| 业务模块直接调用 `useAppConfigStore.setUiTheme()` 等容器 setter | 不调用 | 容器配置由 10-app-shell 拥有，违反职责划分 |
| 业务模块硬编码字段到 `useAppConfigStore.ui.*` | 通过 `registerContribution` 贡献 | 避免容器 Store 膨胀 |
| 业务模块设置项未走 `registerContribution` 直接渲染到 `SystemSettingsPage` | 必须通过协议 | 否则设置页无法统一管理、无法持久化 |
| 同一 moduleId 注册多次 | 框架覆盖处理（基于 moduleId 去重） | 避免重复字段 |
| `registerContribution` 在组件 render 期间调用 | 仅在 effect / 注册入口调用 | 避免重复注册 + render 性能问题 |

### 4.9 演进路线（Out of Scope 占位）

| 未来扩展 | 状态 | 说明 |
|---------|:----:|------|
| 键盘快捷键配置（`KeyboardContribution`） | 📋 占位 | spec §1.4 #8 已声明，后续 change 评估 |
| 主题（CSS 变量注入） | ✅ 已实现 | `ui.theme` 字段已包含 |
| 设置项导入/导出 | 📋 占位 | spec §1.4 #10 已声明，Phase 2 |
| 设置项云同步 | 📋 占位 | spec §1.4 #9 已声明，需账号体系 |

---

## §5 接入状态跟踪（原 §4，顺延）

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

## §6 验证清单（原 §5，顺延）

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

## §7 响应式 + 紧凑 UI 条款

> **目的**：解决 02+03 模块暴露的"UI/UX 紧凑、无响应式"问题（用户原始反馈：02+03 的 UI/UX 目前紧凑，没有响应式导致一些 UI/UX 的问题），为所有业务模块接入 Workbench 提供响应式与紧凑 UI 规范基线，防止问题复现。
> **适用范围**：所有 ≥ B 级模块（A/B 级强制遵守；C 级仅作预留）。
> **创建日期**：2026-07-09
> **Tauri 主路径**：Tauri 窗口最小宽度 1024px → 业务模块主流程只走 `md+` 路径；`xs/sm` 路径主要为 web 端兜底（未来拓展预留）。

### 7.1 三档断点定义

| 断点 | 屏幕宽度 | 设备 | 行为 |
|------|---------|------|------|
| `xs` | < 640px | 移动端 | 移动端优先：汉堡菜单 + 全屏模块栈（`MobileStack` 模式） |
| `sm` | 640-1023px | 平板 | 紧凑模式：Sidebar 折叠为图标，RightPanel 默认隐藏，模块工具栏降级为图标按钮 |
| `md+` | ≥ 1024px | 桌面 | 标准模式：完整 Workbench 布局（ActivityBar + Sidebar + RightPanel + BottomPanel 全开） |

> **Tauri 窗口**最小宽度 1024px → 主上下文只走 `md+` 路径。`xs/sm` 路径主要为 web 端兜底。

### 7.2 紧凑模式触发条件（默认 md+ 也遵守）

模块**默认必须**遵循紧凑 UI 规范（即使在桌面端）：

- 工具栏按钮：图标 + tooltip 优先，纯文字标签只在用户聚焦/悬停时显示
- 列表行高：≤ 40px（资产列表/任务列表/标签列表）
- 卡片内边距：≤ 12px
- 表格行高：≤ 36px
- 字号：12-14px（caption / body），16px+ 仅限标题

**反例（02+03 现状）**：模块工具栏堆叠纯文字标签 + 大内边距卡片 → 1280×800 窗口下频繁滚动。

### 7.3 响应式契约（必须遵守）

每个模块必须实现：

```typescript
// src/shared/types/moduleDef.ts (新增字段)
export interface ResponsiveConfig {
  /** 何时启用紧凑模式（默认 'md'） */
  compactThreshold?: 'sm' | 'md';
  /** xs 断点下的行为（默认 'hide'） */
  mobileFallback?: 'hide' | 'stack' | 'redirect';
}
```

- `ModuleDef.responsive?: ResponsiveConfig`（可选，缺省 = 紧凑模式）
- `ResponsiveConfig.compactThreshold` 默认 `'md'`
- `ResponsiveConfig.mobileFallback` 默认 `'hide'`

### 7.4 移动端降级模式（xs）

由 Workbench 框架自动处理（`MobileShell`）：

- `hide`：模块不在移动端显示（默认用于 C 级占位模块）
- `stack`：模块作为全屏页面栈（用户可手势返回）
- `redirect`：跳转到简化版页面（如资产的移动端 Gallery）

模块**禁止**自行处理窗口大小变化 → 必须通过 `useResponsive()` hook 消费断点。

### 7.5 触摸支持（仅 xs/sm）

- 所有可点击元素：最小 44×44px 触摸目标
- 拖拽手势：在 `xs/sm` 下禁用，改用「长按 200ms 弹出操作菜单」替代
- 滚动：禁止依赖 hover 状态显示

### 7.6 验证检查清单（接入前必查）

```
[ ] 模块在 1280×800 窗口下首屏可见核心功能（无滚动）
[ ] 工具栏图标优先，无纯文字标签堆叠
[ ] 列表行高 ≤ 40px
[ ] 所有可点击元素 ≥ 32px（md+） / 44px（sm/xs）
[ ] 已在 useResponsive() hook 下测试断点切换
```

### 7.7 关联工件

| 关联 | 路径 | 状态 |
|------|------|:----:|
| 响应式 hook | `src/shared/hooks/useResponsive.ts` | 🟡 框架预留，业务模块必须使用 |
| 移动端 Shell | `src/components/layout/MobileShell.tsx` | 🟡 框架预留 |
| 02+03 反例 | `src/modules/assets/` + `src/modules/default-asset-mount/` | 待修复（不在本任务） |

---

## §8 禁止行为（原 §7，顺延）

| 禁止 | 替代 |
|------|------|
| 在组件内部调用 `registerModule()` | 统一在 `module-registry.tsx` 注册 |
| 不经过 module-registry.tsx 直接注册 | 所有注册走清单文件 |
| icon 使用不存在的 Lucide 图标 | 先确认 exist，再注册 |
| C 级模块使用 React.lazy 包装 | C 级体量极小，直接引入即可 |
| 忘记更新接入状态表 | 接入时同步更新 §4 |

---

## §9 V8 治理条款（2026-07-12 起强制）

> **依据**: [ADR-028「fullstack4traev8 → V8 升级治理（一次切换）」](../adr.md#adr-028)
> **生效日期**: 2026-07-12
> **DEPRECATED 窗口期**: 6 个月（2026-07-12 ~ 2027-01-12），V7 技能调用入口保留但告警

### 9.1 V8 唯一规范

所有新模块接入必须按 [fullstack4TraeV8 SKILL.md](file:///c:/Users/septe/.trae-cn/skills/fullstack4TraeV8/SKILL.md) §0 骨架流程 + §1 相位门禁表执行：

- **V8 11 phase 流水线**：Phase 0 Cockpit → Phase 1 Intake → Phase 2 Proposal → Phase 3 Spec → [Phase 3.5 Prototype] → Phase 4 Contract → Phase 5 Plan → **Phase 5.5 DOC SYNC #1** → **Phase 5.6 Closure-Define** → Phase 6 Implement → Phase 7 Review → **Phase 7.5 DOC SYNC #2** → Phase 8 Accept
- **不可跳过阶段**：Contract / Closure-Define / DOC SYNC（DOC SYNC #1 + #2 必须执行）
- **硬门禁链**（V8 §1）：Intake→Proposal→Spec→Contract→Plan→Closure-Define→Implement→Review→Accept，每道门禁不可越级

### 9.2 V7 DEPRECATED 兼容期

| 范围 | 状态 | 处理 |
|------|:--:|------|
| `fullstack4traev8` skill name | 🟡 保留 | 旧 change 工件可继续加载，但默认调用 V8 |
| V7 阶段术语（Cockpit/Intake/Proposal/Spec/Contract/Plan/Code/Review/Commit = 9 phase） | 🟡 保留 | 已 Accept change 中可继续使用，但新 change 必须用 V8 11 phase 编号 |
| V7 文档归档（archive/done/*） | ✅ 保留 | 旧 change 工件完整保留，含 V7 阶段引用，不重写 |
| V7 主驾驶舱 L3「框架」字段 | 🛑 已升级 | [docs/specs/.state-card.md](../specs/.state-card.md) 顶部「框架: fullstack4traev8 V8」 |
| V7 config.yaml L2 | 🛑 已升级 | [docs/specs/config.yaml](../specs/config.yaml) L2「遵循 fullstack4traev8 V8 规范」 |
| 2027-01-12 后 | 🔴 V7 完全废弃 | V7 skill 删除 + V7 阶段引用清零 |

### 9.3 阶段对照（V7 → V8）

| V7 phase | V8 phase | 差异说明 |
|----------|----------|----------|
| Phase 0: Cockpit | Phase 0: Cockpit | 完全对齐 |
| Phase 1: Intake | Phase 1: Intake | 完全对齐 |
| Phase 2: Proposal | Phase 2: Proposal | 完全对齐 |
| Phase 3: Spec | Phase 3: Spec | 完全对齐 |
| Phase 3.5: Prototype | Phase 3.5: Prototype | V8 新增强制触发（涉及 UI 必须） |
| Phase 4: Contract | Phase 4: Contract | 完全对齐（V8 加 Delta-Check 硬门禁） |
| Phase 5: Plan | Phase 5: Plan | 完全对齐（V8 加方案对比 + Delta-Check） |
| — | **Phase 5.5: DOC SYNC #1** | 🆕 V8 新增（Plan 后立即知识回流） |
| — | **Phase 5.6: Closure-Define** | 🆕 V8 新增（不可跳过，提取 P0 闭环） |
| Phase 6: Code | Phase 6: Implement | 名称变更（Code → Implement）+ V8 加入 CLOSURE GATE / DOC SYNC GATE / CONTRACT GATE 三重前置 |
| Phase 7: Review | Phase 7: Review | 完全对齐（V8 加 DOC SYNC 验证） |
| — | **Phase 7.5: DOC SYNC #2** | 🆕 V8 新增（Review APPROVE 后二次知识回流） |
| Phase 8: Commit | Phase 8: Accept | 名称变更（Commit → Accept，更准确反映交付状态） |

**业务阶段（与 V7/V8 治理无关）**：阶段 0a/b/c + 阶段 1/1a/1b/1c + 阶段 2/3/4/5 = 10 个业务阶段保持不变。V8 治理的是流水线 phase（11 个），不涉及业务阶段（[docs/scaffold-roadmap.md](../scaffold-roadmap.md)）。

### 9.4 双层状态卡（V8 §0 状态卡方法论）

- **项目级状态卡**：[docs/specs/.state-card.md](../specs/.state-card.md) — 维护活跃 change 清单 + 健康度
- **per-change 状态卡**：`docs/specs/changes/{NN}-{name}/.state-card.md` — 单个 change 的阶段推进
- **更新时机**：intake 初始化 / 阶段切换 / 工件完成 / 健康度变化 / 阻塞发生 / 用户询问
- **格式**：基本信息 + 工件进度（✅⏳❌🚫） + 健康度（🟢🟡🔴） + 下一步 + 阻塞

### 9.5 索引规范（与 doc-map-manager 技能强绑定）

> **铁律**: 文档索引必须通过 `doc-map-manager` 技能更新，禁止直接操作 `.docmap/` 或 `.docindex.json`

- **构建索引**：`python build-index.py --docs-dir ./docs --no-zvec --no-chroma`（V8 默认跳过向量同步加速）
- **查询索引**：`python query-index.py --grab "关键词"`（P0 首选）/ `--lookup "关键词"`（精确匹配）/ `--file`（浏览文件结构）
- **变更检测**：`python build-index.py --git-diff`（与 HEAD 对比）
- **增量构建**：`python build-index.py --incremental --no-zvec --no-chroma`
- **完整流水线参考**：[doc-map-manager 技能 SKILL.md](file:///c:/Users/septe/.trae-cn/skills/doc-map-manager/SKILL.md)

### 9.6 GOVERNANCE 责任边界

| 主体 | 职责 |
|------|------|
| **主上下文** | 维护项目级状态卡 + 治理活跃 change 清单 + 阶段切换决策 + 委派 subagent |
| **intake agent** | Phase 1 Intake 阶段执行者（subagent_type=search 轻量） |
| **proposal/spec/contract/planner/implementer/reviewer/doc-updater agents** | 各 phase 执行者（subagent_type=general_purpose_task 完整工具集） |
| **doc-updater** | DOC SYNC #1（Phase 5.5）+ DOC SYNC #2（Phase 7.5）双触发点，合并执行场景（一次同步多个 change） |

### 9.7 禁止行为（V8 §5 强化）

| 禁止 | 替代 | 后果 |
|------|------|------|
| 跳过 Contract 阶段直接进 Plan | 按 V8 §1 门禁链顺序执行 | 退回 Intake 重新走 |
| 跳过 Closure-Define 阶段直接进 Implement | 必须先提取 P0 闭环链 | 退回 Plan 重新走 |
| 跳过 DOC SYNC（#1 或 #2） | DOC SYNC #1 在 Plan 后立即执行，#2 在 Review APPROVE 后执行 | 阻塞 Commit |
| 主上下文直接 Edit/Write 源码 | 委派 implementer subagent | 结构性失败（误用 = 重新委派） |
| 直接操作 `.docmap/` 或 `.docindex.json` | 通过 `doc-map-manager` 技能 | 重置索引 |
| coding agent 使用 `subagent_type=search` | 必须是 `general_purpose_task` | 结构性失败（无 Write 工具） |
| agent 声称完成但无 Completion Report | 必须含 V9 YAML + 5 步机械验证 | 退回重做 |
| 接受"非阻塞 P1"分类的 FAIL | FAIL = FAIL，立即修复 | 不通过门禁 |

### 9.8 验证清单（V8 阶段切换时必查）

```
[ ] Phase 5.5 DOC SYNC #1：状态卡更新 + CODEMAPS/ARCHITECTURE 回流 + 索引增量同步
[ ] Phase 5.6 Closure-Define：closure-checklist.md P0 闭环步骤非空
[ ] Phase 6 Implement 前：CLOSURE GATE / DOC SYNC GATE / CONTRACT GATE 三重前置全 PASS
[ ] Phase 7 Review 后：7 维度 ≥ 4.0 + 单维度 ≥ 3.0 + 安全 ≥ 4.0
[ ] Phase 7.5 DOC SYNC #2：Reviewer 待办落实 + 二次知识回流 + 索引同步
[ ] Phase 8 Accept 前：detect_changes() 结果符合预期 + docs/reports/ 路径检查
```
