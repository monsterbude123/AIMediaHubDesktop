# Prototype: 诊断模块开关显隐（C12 修复 — 3 状态）

> **对应 Spec**: `10-app-shell` §15.2 / §15.4 BDD-DIAG-01~02 / closure-checklist P0-3 | **技术栈**: React 19 + Zustand persist + shadcn/ui Switch
> **全局常量**: 见 `README.md` 的「全局设计常量」表
> **字符集**: ┌ ┐ └ ┘ ─ │ ├ ┤ ┬ ┴ ┼
> **关联原型**: `workbench.md`（ActivityBar 默认状态），本文件专注 `ui.diagnosticModuleEnabled` 配置项的 3 状态

---

## 1. 一句话价值主张

`diagnostic` 模块按 A 级接入 Workbench（component + sidebarTabs），其 ActivityBar 图标可见性由 `useAppConfigStore.ui.diagnosticModuleEnabled` 控制；切换时实时响应（无需刷新），配置持久化到 localStorage `aigc-app-config-v1`，原独立路由 `/diagnostic-test` 保持 fallback 兼容。

---

## 2. 场景清单

| # | 场景 | 对应线框图 | 关联 BDD |
|---|------|-----------|:--------:|
| S1 | 启用状态：ActivityBar 显示「Activity」诊断图标 | 图 1 | BDD-DIAG-01 |
| S2 | 禁用状态：ActivityBar 不渲染诊断图标（其他模块图标正常） | 图 2 | BDD-DIAG-02 |
| S3 | 切换中：用户在系统设置页面点击 toggle 开关 → ActivityBar 实时移除图标 | 图 3 | BDD-DIAG-02（中间帧） |

---

## 3. 线框图

### 图 1：诊断模块启用（默认状态）

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ TitleBar  AIGC Media Hub                                          🔍 搜索...  [─][□][×]│
├──────┬───────────────────────────────────────────────────────────────────────────────┤
│      │ WorkbenchTabBar                                                             │
│      │ [📦 资产管理] [🤖 AI服务] [📋 任务] [🏷 标签] [🧩 插件]                       │
│ A    ├───────────────────────────────────────────────────────────────────────────────┤
│ c  📦│                                                                              │
│ t    │  ┌────────────────────────────────────────────┐                              │
│ i  🤖│  │  ┌──────┬──────┬──────┬──────┐            │                              │
│ v    │  │  │🖼️     │🎬     │🖼️     │🎬     │            │                              │
│      │  │  │gen_01│scene │gen_02│scene │            │                              │
│ 📊   │  │  │.png  │.mp4  │.png  │.mp4  │            │                              │
│ 诊断 │  │  └──────┴──────┴──────┴──────┘            │                              │
│      │  └────────────────────────────────────────────┘                              │
│      │                                                                              │
│      │                                                                              │
├──────┴───────────────────────────────────────────────────────────────────────────────┤
│ StatusBar ...                                                                        │
└─────────────────────────────────────────────────────────────────────────────────────┘

ActivityBar 完整列表（按 order 排序）:
  1. 📦 assets          (order: 10)
  2. 🤖 ai-services     (order: 20)
  3. 📋 tasks           (order: 30)
  4. 🏷 tags            (order: 40)
  5. 🧩 plugins         (order: 50)
  6. 📊 diagnostic      (order: 200)  ← 可见，active 样式（hover 蓝色背景）

组件状态：
  useAppConfigStore.ui.diagnosticModuleEnabled === true
  moduleRegistryStore.modules.get('diagnostic') !== undefined
  → ActivityBar 渲染 diagnostic 图标
  → 鼠标 hover → tooltip "诊断"
  → 点击 → workbenchStore.openModule('diagnostic') → 打开 DiagnosticTestPage
```

---

### 图 2：诊断模块禁用（用户已通过设置关闭）

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ TitleBar  AIGC Media Hub                                          🔍 搜索...  [─][□][×]│
├──────┬───────────────────────────────────────────────────────────────────────────────┤
│      │ WorkbenchTabBar                                                             │
│      │ [📦 资产管理] [🤖 AI服务] [📋 任务] [🏷 标签] [🧩 插件]                       │
│ A    ├───────────────────────────────────────────────────────────────────────────────┤
│ c  📦│                                                                              │
│ t    │  ┌────────────────────────────────────────────┐                              │
│ i  🤖│  │  ┌──────┬──────┬──────┬──────┐            │                              │
│ v    │  │  │🖼️     │🎬     │🖼️     │🎬     │            │                              │
│      │  │  │gen_01│scene │gen_02│scene │            │                              │
│      │  │  │.png  │.mp4  │.png  │.mp4  │            │                              │
│      │  │  └──────┴──────┴──────┴──────┘            │                              │
│      │  └────────────────────────────────────────────┘                              │
│      │                                                                              │
│      │                                                                              │
│      │                                                                              │
│      │                                                                              │
├──────┴───────────────────────────────────────────────────────────────────────────────┤
│ StatusBar ...                                                                        │
└─────────────────────────────────────────────────────────────────────────────────────┘

ActivityBar 完整列表（按 order 排序，已过滤 diagnostic）:
  1. 📦 assets          (order: 10)
  2. 🤖 ai-services     (order: 20)
  3. 📋 tasks           (order: 30)
  4. 🏷 tags            (order: 40)
  5. 🧩 plugins         (order: 50)
  ← diagnostic 图标消失（ActivityBar 总数 6 → 5）

组件状态：
  useAppConfigStore.ui.diagnosticModuleEnabled === false
  moduleRegistryStore.modules.get('diagnostic') !== undefined  ← 仍存在
  → ActivityBar 过滤掉 diagnostic 模块
  → DOM query: document.querySelectorAll('[data-module-id="diagnostic"]').length === 0
  → 独立路由 /diagnostic-test 仍可访问（URL 直访）

系统设置页面（参考 prototypes/system-settings.md 图 1）:
  工作台 > 启用诊断模块  [☐ OFF]  ← 开关处于关闭态
```

---

### 图 3：切换中（用户点击设置页面 toggle → 实时移除图标）

**Step 3a：用户进入系统设置页面，hover 在「启用诊断模块」开关上**

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ TitleBar ...                                                                          │
├──────┬───────────────────────┬────────────────────────────────────────────────────────┤
│      │ 系统设置               │ WorkbenchTabBar                                        │
│      │                       │ [📦 资产][🤖 AI服务][📋 任务][🏷 标签][🧩 插件]         │
│ A    │  🔍 [搜索设置项...    ]├────────────────────────────────────────────────────────┤
│ c  📦│                       │                                                        │
│ t    │ ▸ 外观                │  工作台                                                 │
│ i  🤖│ ▾ 工作台              │  ┌────────────────────────────────────────────────────┐│
│ v    │  ▶ 启用诊断模块  ☑   │  │ ☑ 启用诊断模块                                      ││
│      │                       │  │   控制 ActivityBar 是否显示诊断模块图标                ││
│ 📊   │  边栏宽度  ━━●━ 260  │  │                                            hover  ││
│ 诊断 │  底部高度  ━━●━ 200  │  │   ┌──────────────┐                            ││
│ ↑    │  移动断点  ━━●━ 768  │  │   │ 蓝色 (高亮)   │  ← toggle hover 状态          ││
│ 高亮 │                       │  │   │ ━━━━━●━━━━ │                              ││
│      │ ▸ 编辑器              │  │   └──────────────┘                            ││
│      │ ▸ 扩展                │  └────────────────────────────────────────────────────┘│
│      │ ▸ 关于                │                                                        │
├──────┴───────────────────────┴────────────────────────────────────────────────────────┤
│ StatusBar ...                                                                         │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

**Step 3b：用户点击 toggle → 立即切换 → ActivityBar 实时移除图标**

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ TitleBar ...                                                                          │
├──────┬───────────────────────┬────────────────────────────────────────────────────────┤
│      │ 系统设置               │ WorkbenchTabBar                                        │
│      │                       │ [📦 资产][🤖 AI服务][📋 任务][🏷 标签][🧩 插件]         │
│ A    │  🔍 [搜索设置项...    ]├────────────────────────────────────────────────────────┤
│ c  📦│                       │                                                        │
│ t    │ ▸ 外观                │  工作台                                                 │
│ i  🤖│ ▾ 工作台              │  ┌────────────────────────────────────────────────────┐│
│ v    │  ▶ 启用诊断模块  ☐   │  │ ☐ 启用诊断模块                          ⚡ 正在保存 ││
│      │                       │  │   控制 ActivityBar 是否显示诊断模块图标                ││
│      │  边栏宽度  ━━●━ 260  │  │   ┌──────────────┐                            ││
│      │  底部高度  ━━●━ 200  │  │   │  灰色 (关闭)  │  ← toggle 关闭态            ││
│      │  移动断点  ━━●━ 768  │  │   │ ●━━━━━━━━━━ │                              ││
│      │                       │  │   └──────────────┘                            ││
│      │ ▸ 编辑器              │  └────────────────────────────────────────────────────┘│
│      │ ▸ 扩展                │                                                        │
│      │ ▸ 关于                │                                                        │
├──────┴───────────────────────┴────────────────────────────────────────────────────────┤
│ StatusBar ...                                                                         │
└──────────────────────────────────────────────────────────────────────────────────────┘

// 同时: ActivityBar 状态从 6 个图标变成 5 个（diagnostic 消失）
// 整个变化是同步的：useAppConfigStore.setDiagnosticEnabled(false) 调用
//   → setState 触发订阅者重渲染
//   → ActivityBar 的 modules.filter(m => m.id !== 'diagnostic' || configEnabled) 重渲染
//   → diagnostic 图标节点从 DOM 移除（200ms fade-out 过渡）
```

**Step 3c：图标消失完成 → 状态稳定**

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ TitleBar ...                                                                          │
├──────┬───────────────────────┬────────────────────────────────────────────────────────┤
│      │ 系统设置               │ WorkbenchTabBar                                        │
│      │                       │ [📦 资产][🤖 AI服务][📋 任务][🏷 标签][🧩 插件]         │
│ A    │  🔍 [搜索设置项...    ]├────────────────────────────────────────────────────────┤
│ c  📦│                       │                                                        │
│ t    │ ▸ 外观                │  工作台                                                 │
│ i  🤖│ ▾ 工作台              │  ┌────────────────────────────────────────────────────┐│
│ v    │  ▶ 启用诊断模块  ☐   │  │ ☐ 启用诊断模块                                      ││
│      │                       │  │   控制 ActivityBar 是否显示诊断模块图标                ││
│      │  边栏宽度  ━━●━ 260  │  │   ┌──────────────┐                            ││
│      │  底部高度  ━━●━ 200  │  │   │  灰色 (关闭)  │                              ││
│      │  移动断点  ━━●━ 768  │  │   │ ●━━━━━━━━━━ │                              ││
│      │                       │  │   └──────────────┘                            ││
│      │ ▸ 编辑器              │  └────────────────────────────────────────────────────┘│
│      │ ▸ 扩展                │                                                        │
│      │ ▸ 关于                │                                                        │
├──────┴───────────────────────┴────────────────────────────────────────────────────────┤
│ StatusBar ...                                                                         │
└──────────────────────────────────────────────────────────────────────────────────────┘

ActivityBar: 5 个图标（无 diagnostic）
localStorage 'aigc-app-config-v1': { "ui": { "diagnosticModuleEnabled": false } }
```

---

## 4. 交互说明

| 元素 | 触发条件 | 行为 | 反馈 |
|------|---------|------|------|
| ActivityBar 诊断图标 | 鼠标 hover | 蓝色背景 + tooltip「诊断」 | 高亮 |
| ActivityBar 诊断图标 | 点击 | `workbenchStore.openModule('diagnostic')` | 打开 DiagnosticTestPage Tab |
| 系统设置「启用诊断模块」toggle | 鼠标 hover | toggle 背景高亮（蓝色 20%） | 高亮 |
| 系统设置「启用诊断模块」toggle | 点击 | `useAppConfigStore.setDiagnosticEnabled(!value)` | 1) toggle 动画；2) 徽章「⚡ 正在保存」；3) ActivityBar 实时移除/恢复图标；4) 持久化 |
| 系统设置 toggle 徽章 | 切换触发 | 100ms 后消失 | 状态稳定 |
| 路由 `/diagnostic-test` | URL 直访 | 渲染 DiagnosticTestPage | 不受 toggle 影响（fallback 兼容） |
| 持久化验证 | 切换后关闭 + 重启应用 | localStorage 读取 | 配置保持 |

---

## 5. 样式说明

| 项 | 值 |
|----|---|
| ActivityBar 图标尺寸 | 32px（与原 ActivityBar 风格一致） |
| ActivityBar 图标间距 | 4px |
| ActivityBar 图标 hover | `bg-accent` (浅色模式) / `bg-accent` (深色模式) |
| ActivityBar 图标 active | `bg-primary/20` + `text-primary` |
| 系统设置 toggle（开启） | `bg-primary` + 滑块白色 + 右侧 |
| 系统设置 toggle（关闭） | `bg-input` (灰色) + 滑块白色 + 左侧 |
| 系统设置 toggle hover | `bg-primary/80`（开启）/ `bg-input/80`（关闭） |
| toggle 过渡动画 | 200ms ease-out |
| 状态徽章「⚡ 正在保存」 | `bg-blue-500/10` + `text-blue-500` + `text-xs` |
| 图标 fade-out 过渡 | 200ms opacity 0 → 1 |
| 响应式 | 移动端：ActivityBar 改为汉堡菜单，diagnostic 图标仍按配置显隐 |

---

## 6. 状态变化

| 状态 | 触发条件 | 线框图差异 | 数据需求 |
|------|---------|-----------|---------|
| 启用（默认） | `ui.diagnosticModuleEnabled === true` | 图 1 | `useAppConfigStore` 读取 |
| 禁用 | `ui.diagnosticModuleEnabled === false` | 图 2 | `useAppConfigStore` 读取 |
| 切换中 | toggle 动画 200ms 期间 | 图 3 Step 3b | `useAppConfigStore.setDiagnosticEnabled` 调用 |
| 持久化中 | setState 后 100ms | 徽章「⚡ 正在保存」 | localStorage 写入 |
| 持久化完成 | setState 后 100ms | 徽章消失 | localStorage 已写入 |
| 路由 fallback | URL 直访 `/diagnostic-test` | 不受 toggle 影响 | 独立路由 |

---

## 7. 数据需求（来自 useAppConfigStore）

```typescript
// C12 新增字段
useAppConfigStore.ui.diagnosticModuleEnabled  // boolean, 默认 true

// C12 新增 setter
useAppConfigStore.setDiagnosticEnabled(enabled: boolean): void

// 持久化
// localStorage key: 'aigc-app-config-v1'
// localStorage 结构: { "ui": { "diagnosticModuleEnabled": false } }
```

---

## 8. 移交清单（待 ui-ux-pro-max 确认）

```
[ ] 配色：toggle 开关的精确色值（开启 bg-primary 是否合适，也可考虑 bg-blue-500）
[ ] 动画：图标 fade-out 时长（200ms 是否合适，也可考虑 150ms 更敏捷）
[ ] 徽章：状态徽章「⚡ 正在保存」是否需要（也可直接静默保存）
[ ] tooltip：ActivityBar 诊断图标 hover tooltip 文案（"诊断" vs "诊断模块"）
[ ] 路由 fallback：URL 直访 /diagnostic-test 是否需要顶部提示「该模块已禁用」
[ ] Toast：切换后是否弹出 Toast「已保存到设置」（也可静默）
[ ] 持久化：localStorage 写入失败时的降级策略（try/catch 提示？）
[ ] 国际化：toggle label 文案是否需要 i18n（当前「启用诊断模块」硬编码中文）
[ ] 默认值：ui.diagnosticModuleEnabled 默认 true 是否合理（也可默认 false 让用户主动开启）
[ ] 联动：是否需要「诊断模块」开关关闭时自动关闭已打开的 Diagnostic Tab
```
