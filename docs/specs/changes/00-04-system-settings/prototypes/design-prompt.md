---
layer: fact
---

# 00-04-system-settings — 设计提示词 v1.0

> **变更摘要**: 从零构建 SystemSettingsPage 设计提示词。Settings 入口位于 ActivityBar ⚙️ 图标，页面布局为左侧 CategoryNav（w-56）+ 右侧 SettingsGroup 滚动词，遵循翡翠绿暗色主题体系，基于 `aigc-desktop-ui.design/pages/settings.html` 视觉源。

## 引用的 HTML 文件

| 角色 | 文件 | `<title>` | 用途 |
|------|------|-----------|------|
| 主页面 | `settings.html` | 系统设置 — AIGC Media Hub | SystemSettingsPage 完整视觉规范 — TitleBar/ActivityBar/CategoryNav/SettingsGroup/StatusBar 五区域 |

---

## 页面描述

AIGC Media Hub **系统设置页面** — IDE Workbench 内嵌的模块页面。用户通过 ActivityBar ⚙️ 图标进入，页面采用左侧 CategoryNav（12 个设置分类）+ 右侧 SettingsGroup（按 section 分组渲染表单控件）的经典 IDE 设置布局。每个设置项使用紧凑行内控件（Toggle/Dropdown/SegmentedControl/Stepper/TextInput/Button），所有变更实时自动保存（StatusBar 显示"设置已自动保存"）。

---

## 布局 ASCII 图

```
┌──────────────────────────────────────────────────────────────────┐
│  TitleBar  h-11  bg-card  border-b                               │
│  [◆ AIGC Media Hub]                          [🔍 搜索  ⌘K]       │
├────┬───────────────┬──────────────────────────────────────────────┤
│ Ac│ CategoryNav   │  Settings Content (scrollable)               │
│ ti│  w-56         │  ┌─────────────────────────────────────────┐ │
│ vi│  bg-sidebar   │  │ Header: "通用设置" + description        │ │
│ ty│  border-r     │  ├─────────────────────────────────────────┤ │
│ Ba│               │  │ § 应用程序                              │ │
│ r │ [🔍 搜索...]  │  │  启动时自动检查更新  ────── [●━━━] ON   │ │
│   │               │  │  语言                  ────── [简体中文▾]│ │
│ w │ ┃● 通用       │  │  主题                  ────── [深|浅|系统]│
│ 12│   外观        │  │  开机自启动            ────── [━━━○] OFF │ │
│   │   存储与挂载  │  ├─────────────────────────────────────────┤ │
│   │   AI 服务     │  │ § 窗口                                  │ │
│   │   任务队列    │  │  默认窗口大小          ────── [1280×800▾]│ │
│   │   插件        │  │  记住窗口位置          ────── [●━━━] ON  │ │
│   │   模型管理    │  │  最小化到系统托盘      ────── [●━━━] ON  │ │
│   │   通知        │  ├─────────────────────────────────────────┤ │
│   │   快捷键      │  │ § AI 服务                               │ │
│   │   安全与隐私  │  │  默认 Provider         ────── [ComfyUI▾] │ │
│   │   诊断与日志  │  │  API 请求超时          ────── [30] 秒    │ │
│   │   关于        │  │  并发任务数            ────── [-] 3 [+]  │ │
│   │               │  │  自动故障转移          ────── [●━━━] ON  │ │
│   │               │  │  API Key 管理          ── 已配置3个 [管理]│
│   │               │  ├─────────────────────────────────────────┤ │
│   │               │  │ § 存储与挂载                            │ │
│   │               │  │  默认模型目录  ─── [D:\Models] [浏览]   │ │
│   │               │  │  默认资产目录  ─── [D:\素材库] [浏览]   │ │
│   │               │  │  自动扫描间隔          ── [每 5 分钟▾]  │ │
│   │               │  │  磁盘空间警告阈值      ── [90] %        │ │
│   │               │  ├─────────────────────────────────────────┤ │
│   │               │  │ § 任务队列                              │ │
│   │               │  │  最大并行任务          ────── [-] 3 [+]  │ │
│   │               │  │  失败自动重试          ────── [●━━━] ON  │ │
│   │               │  │  完成后通知            ────── [●━━━] ON  │ │
│   │               │  │  自动清理已完成任务    ── [保留 7 天▾]   │ │
│   │               │  ├─────────────────────────────────────────┤ │
│   │               │  │ § 诊断与日志                            │ │
│   │               │  │  日志级别              ────── [INFO▾]    │ │
│   │               │  │  日志文件最大大小      ── [10] MB       │ │
│   │               │  │  启用性能监控          ────── [━━━○] OFF │ │
│   │               │  │  导出诊断数据          ────── [导出]     │ │
│   │               │  └─────────────────────────────────────────┘ │
├────┴───────────────┴──────────────────────────────────────────────┤
│  StatusBar  h-7  bg-card  border-t  (●已连接 | 设置已自动保存 | v0.9.0) │
└──────────────────────────────────────────────────────────────────┘
```

### 5 区域明细

| 区域 | 尺寸 | 背景 | 职责 |
|------|------|------|------|
| **TitleBar** | `h-11` (44px) | `bg-card` | App 标题 + cmd-k 搜索入口，`border-b border-border` |
| **ActivityBar** | `w-12` (48px) | `bg-card` | 8 模块图标 + 底部 Settings（active: `text-primary` + 左侧竖条），`border-r border-border` |
| **CategoryNav** | `w-56` (224px) | `bg-sidebar` | 搜索框 + 12 个分类导航项（active: `bg-sidebar-accent` + 左侧竖条），`border-r border-border` |
| **Settings Content** | `flex-1` | `bg-background` | 标题 header + 多个 section（每组带 h2 标题 + `border-b border-border`），`overflow-y-auto` |
| **StatusBar** | `h-7` (28px) | `bg-card` | 连接状态 green-dot + "设置已自动保存" + 版本号 + 配置文件路径，`border-t border-border` |

---

## 核心组件清单

### 一阶布局组件

| 组件 | Props | 视觉参照 |
|------|-------|---------|
| `SystemSettingsPage` | `children` | `flex-1 flex min-h-0 bg-background`（在 WorkbenchArea 内渲染） |
| `CategoryNav` | `categories: CategoryDef[], activeKey: string, onSelect, searchQuery, onSearchChange` | `w-56 shrink-0 flex flex-col bg-sidebar border-r border-border` |
| `SettingsContent` | `sections: SettingsSection[]` | `flex-1 min-h-0 overflow-y-auto bg-background` |

### CategoryNav 组件（含变体）

| 组件/变体 | 渲染条件 | 视觉参照 |
|-----------|---------|---------|
| `CategorySearch` | 固定渲染 | `px-3 pt-3 pb-2`，`flex items-center gap-2 px-2.5 rounded-md h-8 bg-input border border-border`，内含 `search` 图标 + `input` |
| `CategoryItem` — **active** | `activeKey === category.key` | `flex items-center gap-2 px-4 py-1.5 text-sm bg-sidebar-accent text-foreground` + 左侧 `absolute left-0 w-0.5 h-4 rounded-r bg-primary` |
| `CategoryItem` — **inactive** | `activeKey !== category.key` | `flex items-center gap-2 px-4 py-1.5 text-sm text-sidebar-foreground`，hover: `bg-[rgba(255,255,255,0.04)]` |
| `CategoryIcon` | 每个 item | `w-[15px] h-[15px]`，Lucide 图标，颜色继承父级 |

### SettingsGroup 表单控件

| 组件 | 变体 | 视觉参照 |
|------|------|---------|
| `SettingsSection` | 固定 | `px-6 py-4 border-b border-border`，内含 `h2 text-sm font-medium mb-3 text-foreground` + 设置项列表 |
| `SettingsItem` | 固定 | `flex items-center justify-between py-2.5`，左侧 label（可带 description），右侧控件 |
| `Toggle` — **ON** | `value === true` | `w-9 h-5 rounded-full relative cursor-pointer bg-primary`，白色 dot `absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-white` |
| `Toggle` — **OFF** | `value === false` | `w-9 h-5 rounded-full relative cursor-pointer bg-muted`，白色 dot `absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white` |
| `Dropdown` | 固定 | `flex items-center gap-1.5 px-2.5 h-7 rounded-md text-xs bg-input border border-border text-foreground`，右侧 `chevron-down` 图标 `text-muted-foreground` |
| `SegmentedControl` | 固定 | `flex rounded-md overflow-hidden border border-border`，每个 segment `px-3 h-7 flex items-center text-xs`，active: `bg-primary text-primary-foreground`，inactive: `bg-input text-muted-foreground` |
| `StepperInput` | 固定 | `flex items-center`，button `w-7 h-7 flex items-center justify-center rounded-l-md/r-md text-xs bg-input border border-border text-muted-foreground` + input `h-7 w-10 text-xs text-center outline-none bg-input border-t border-b border-border text-foreground font-mono` |
| `TextInput` — **base** | 固定 | `h-7 rounded-md px-2 text-xs outline-none bg-input border border-border text-foreground font-mono` |
| `TextInput` — **with unit** | 带单位后缀 | input `rounded-l-md` + span suffix `h-7 flex items-center px-2 rounded-r-md text-xs bg-muted border border-border border-l-0 text-muted-foreground` |
| `TextInput` — **with browse** | 带浏览按钮 | input `w-36 rounded-l-md` + button `h-7 px-2.5 rounded-r-md text-xs bg-muted border border-border border-l-0 text-foreground` |
| `ActionButton` | 固定 | `px-3 h-7 rounded-md text-xs border border-border text-foreground bg-transparent`，hover: `bg-[rgba(255,255,255,0.04)]` |
| `SettingsItemDescription` | 存在 description 时 | `text-[11px] mt-0.5 text-muted-foreground`，放在 label 下方 |

### Settings 页面级分类定义

| Key | 图标 | 标签 | SettingsGroup 内容 |
|-----|------|------|-------------------|
| `general` | `wrench` | 通用 | 应用程序 section（自动更新/语言/主题/自启动） |
| `appearance` | `palette` | 外观 | （归属通用 section 的主题分段控件） |
| `storage` | `hard-drive` | 存储与挂载 | 存储与挂载 section（模型目录/资产目录/扫描间隔/磁盘阈值） |
| `ai-services` | `bot` | AI 服务 | AI 服务 section（Provider/超时/并发/故障转移/Key 管理） |
| `task-queue` | `list-ordered` | 任务队列 | 任务队列 section（并行数/重试/通知/清理） |
| `plugins` | `puzzle` | 插件 | （后续扩展） |
| `models` | `blocks` | 模型管理 | （后续扩展） |
| `notifications` | `bell` | 通知 | （后续扩展） |
| `shortcuts` | `keyboard` | 快捷键 | （后续扩展） |
| `security` | `shield` | 安全与隐私 | （后续扩展） |
| `diagnostics` | `activity` | 诊断与日志 | 诊断与日志 section（日志级别/文件大小/性能监控/导出） |
| `about` | `info` | 关于 | （后续扩展） |

---

## 色彩 & 排版引用

### CSS 变量体系

```css
/* Brand */
--aigc-primary: #22C55E;
--aigc-primary-foreground: #020617;
--aigc-primary-hover: #16A34A;
--aigc-primary-muted: rgba(34, 197, 94, 0.15);

/* Surface (3-tier depth) */
--aigc-background: #0B0E14;
--aigc-card: #11151C;
--aigc-elevated: #191E28;

/* Text */
--aigc-foreground: #E2E8F0;
--aigc-muted-foreground: #7C8495;
--aigc-subtle-foreground: #A0A8B8;

/* Borders */
--aigc-border: #1E2430;
--aigc-border-subtle: #161B24;
--aigc-border-strong: #2A3040;

/* Interactive */
--aigc-accent: #1A2030;
--aigc-hover: rgba(255, 255, 255, 0.04);
--aigc-active: rgba(255, 255, 255, 0.06);
--aigc-input: #161B24;
--aigc-ring: #22C55E;

/* Sidebar */
--aigc-sidebar: #0F1218;
--aigc-sidebar-foreground: #7C8495;
--aigc-sidebar-accent: #1A2030;

/* Semantic */
--aigc-state-success: #22C55E;
--aigc-state-warning: #F59E0B;
--aigc-state-error: #EF4444;
--aigc-state-info: #3B82F6;

/* Popover / Overlay */
--aigc-popover: #191E28;
--aigc-overlay: rgba(0, 0, 0, 0.6);

/* Radius */
--aigc-radius-sm: 4px;
--aigc-radius-md: 6px;
--aigc-radius-lg: 8px;
--aigc-radius-xl: 12px;

/* Shadow */
--aigc-shadow-popover: 0 8px 30px rgba(0, 0, 0, 0.6);
```

### 排版

| 属性 | 值 |
|------|-----|
| UI 字体 | `Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` |
| 代码字体 | `'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace` |
| Section 标题 | `text-sm font-medium`（14px），颜色 `text-foreground` |
| 设置项 label | `text-sm`（14px），颜色 `text-foreground` |
| 设置项 description | `text-[11px]`，颜色 `text-muted-foreground`，`mt-0.5` |
| 控件文本 | `text-xs`（12px） |
| CategoryNav 项 | `text-sm`（14px） |
| StatusBar | `text-[11px]` |
| Stepper/Input 数值 | `font-mono text-xs` |

---

## 5 种交互状态

### 1. 默认态 (Default)

- **ActivityBar**: ⚙️ Settings 图标 active（`text-primary` + `bg-primary-muted` + 左侧 2px primary 竖条），其余 7 图标 `text-muted-foreground`
- **CategoryNav**: "通用" 分类 active（`bg-sidebar-accent` + 左侧竖条），搜索框空，其余 11 分类 `text-sidebar-foreground`
- **Settings Content**: 标题 "通用设置" + description "应用程序的基本配置"，渲染 6 个 section 默认值（见 §布局 ASCII 图）
- **StatusBar**: green-dot "已连接" + "设置已自动保存" + "v0.9.0" + "配置文件: config.yaml"

### 2. 悬停态 (Hover)

| 目标 | 行为 | 时长 |
|------|------|------|
| CategoryNav 非激活项 | `text-sidebar-foreground` → `bg-[rgba(255,255,255,0.04)]` | `duration-150` |
| Toggle 开关 | `cursor-pointer`，颜色不变（ON/OFF 仅通过 dot 位置区分） | — |
| Dropdown / SegmentedControl segment | `bg-input` → hover 略微变亮（保持原设计） | `duration-150` |
| Stepper 按钮 | `text-muted-foreground` → `text-foreground` | `duration-150` |
| ActionButton / Browse 按钮 | `bg-transparent` → `bg-[rgba(255,255,255,0.04)]` | `duration-150` |
| TextInput | `border-border` → focus ring `border-primary` | `duration-150` |

### 3. 激活态 (Active / Selected)

| 目标 | 视觉 |
|------|------|
| ActivityBar Settings 图标 | `text-primary` + `bg-primary-muted` + 左侧 `w-0.5 bg-primary` 竖条 |
| CategoryNav 当前分类 | `bg-sidebar-accent text-foreground` + 左侧 `w-0.5 h-4 rounded-r bg-primary` |
| Toggle — ON | `bg-primary`，白色 dot 右侧 |
| SegmentedControl active segment | `bg-primary text-primary-foreground` |
| Dropdown 展开态 | `bg-popover border border-border rounded-md shadow-popover`，选项列表 hover: `bg-accent` |
| TextInput focus | `border-primary` ring |

### 4. 空态 (Empty)

| 场景 | 视觉 |
|------|------|
| **CategoryNav 搜索无结果** | 分类列表为空，居中显示 `search` 图标 + `text-xs text-muted-foreground` "未找到匹配的设置项" |
| **SettingsContent 分类无配置项** | Section 标题正常显示，内容区居中 `text-xs text-muted-foreground` "此分类暂无设置项"（如插件/快捷键等后续扩展分类） |
| **API 数据未加载** | 控件显示 skeleton placeholder（`animate-pulse bg-muted rounded h-7 w-24` 替代 Toggle/Dropdown），分类列表正常渲染 |
| **Dropdown 选项为空** | Dropdown 展开显示 `text-xs text-muted-foreground px-3 py-2` "暂无可用选项" |

### 5. 错误/降级态 (Error / Degraded)

| 场景 | 视觉 |
|------|------|
| **后端不可达** | StatusBar red-dot `bg-[#EF4444]` + "离线"，SettingsContent 顶部 `bg-[rgba(239,68,68,0.1)] border border-[#EF4444] rounded-md px-4 py-3` 错误横幅 "无法连接到配置服务"，所有控件 disabled（`opacity-50 pointer-events-none`） |
| **PUT 保存失败（网络错误）** | Toggle 回弹到旧值，StatusBar 临时显示 `text-[#EF4444]` "保存失败: {msg}"，2s 后恢复 "设置已自动保存" |
| **PUT 保存失败（400 非法值）** | TextInput 边框变红 `border-[#EF4444]`，下方显示 `text-[11px] text-[#EF4444]` 错误提示 "值格式无效，请输入合法 JSON"，输入框 focus 自动选中错误文本 |
| **GET 加载超时** | 控件显示 `text-xs text-muted-foreground italic` "加载超时"，旁边 `rotate` 图标 + "重试" 文字按钮 |
| **Dropdown 选项加载失败** | Dropdown 显示当前值 + chevron，展开内容显示 `text-xs text-[#EF4444]` "加载失败" + "重试" 按钮 |
| **跨标签页同步冲突** | 若检测到 `storage` event 带来与当前编辑冲突的值 → 控件短暂闪烁黄色边框 `border-[#F59E0B]`（300ms）+ StatusBar 显示 "已在其他标签页更新" |

---

## 响应式断点

| 断点 | 宽度 | CategoryNav | Settings Content | Toggle/Dropdown |
|------|------|:-----------:|------------------|:---------------:|
| **Desktop** (`md+`) | ≥ 1024px | `w-56` 完整 12 分类 + 搜索 | 正常渲染，`px-6` | 正常尺寸 |
| **Tablet** (`sm`) | 640–1023px | `w-48` 缩小，仅图标+文字（隐藏搜索框，折叠为图标时可 hover 展开） | `px-4`，设置项 label 截断 `truncate` | 尺寸不变，间距压缩 |
| **Mobile** (`xs`) | < 640px | 隐藏（顶部 TabBar 替代分类切换） | `px-3`，设置项 `flex-col`（label 上方，控件下方） | 控件宽度 `w-full` |

> **Tauri 窗口**最小宽度 1024px → 主流程仅走 Desktop 路径。Tablet/Mobile 为 web 端兜底预留。

### 响应式 Hook 契约

```typescript
// src/shared/hooks/useResponsive.ts
function useResponsive(): {
  breakpoint: 'xs' | 'sm' | 'md+';
  isDesktop: boolean;   // ≥ 1024px
  isTablet: boolean;    // 640–1023px
  isMobile: boolean;    // < 640px
}
```

`SystemSettingsPage` 通过 `useResponsive()` 消费断点，`CategoryNav` 在 Tablet 下切换为紧凑模式，Mobile 下隐藏。

---

## 特殊交互视觉

### CategoryNav 搜索过滤

```
默认态: 12 个分类全部显示
  ↓ 输入 "agent"
过滤后: 仅显示 "AI 服务"（bot 图标）— 名称或 key 匹配
  ↓ 无匹配
空态: "未找到匹配的设置项"
```

搜索匹配规则：`category.label.includes(query) || category.key.includes(query)`（不区分大小写）。

### 设置自动保存指示器

```
StatusBar 常态:    ●已连接 | 设置已自动保存
变更保存中:         ●已连接 | 正在保存...
保存成功:           ●已连接 | 设置已自动保存  (恢复常态)
保存失败:           ●已连接 | 保存失败: 网络错误  (红色，2s 后恢复)
```

### 面板分隔纪律

- ActivityBar ↔ CategoryNav：`border-r border-border`
- CategoryNav ↔ Settings Content：`border-r border-border`
- 所有 SettingsSection 之间：`border-b border-border`
- 设置项之间：无分隔线（`py-2.5` 间距区分）

### 滚动条样式

```css
::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: --aigc-border-strong; border-radius: 4px; }
::-webkit-scrollbar-thumb:hover { background: --aigc-muted-foreground; }
```

---

## §10 验收清单（可机读）

> **生成目的**: Visual Gate vision-audit 像素/颜色/布局/状态机比对 + User Cognitive Audit
> **执行时机**: implementer 实施后 + Playwright 截图前

### 10.1 必含字段（Field Checklist）

| 元素 | 类型 | 必含 | 数据来源 | 示例 |
|------|------|:---:|---------|------|
| 分类名称 | text | ✅ | `CategoryDef.label` | "通用", "AI 服务" |
| 分类图标 | icon | ✅ | `CategoryDef.icon` | `wrench`, `bot` |
| 设置项 label | text | ✅ | `SettingsItemDef.label` | "启动时自动检查更新" |
| 设置项 description | text | ❌ | `SettingsItemDef.description` | "当 Provider 不可用时自动切换到备用" |
| Toggle 状态 | boolean | ✅ | `useAppConfigStore.get(key)` | true / false |
| Dropdown 当前值 | text | ✅ | `useAppConfigStore.get(key)` | "简体中文", "ComfyUI (本地)" |
| Stepper 数值 | number | ✅ | `useAppConfigStore.get(key)` | 3, 30 |
| TextInput 值 | text | ✅ | `useAppConfigStore.get(key)` | "D:\Models", "90" |
| 状态指示器 | chip | ✅ | StatusBar | "已连接" (green-dot), "离线" (red-dot) |
| 保存状态 | badge | ✅ | StatusBar | "设置已自动保存", "保存失败: ..." |

### 10.2 必含颜色（Color Hex）

| 元素 | Tailwind Class | Hex | 容差 |
|------|---------------|-----|:---:|
| Primary Green | `bg-primary` | `#22C55E` | 100% |
| Background | `bg-background` | `#0B0E14` | 100% |
| Card surface | `bg-card` | `#11151C` | 100% |
| Sidebar | `bg-sidebar` | `#0F1218` | 100% |
| Sidebar accent | `bg-sidebar-accent` | `#1A2030` | 100% |
| Input background | `bg-input` | `#161B24` | 100% |
| Border | `border-border` | `#1E2430` | 100% |
| Foreground text | `text-foreground` | `#E2E8F0` | 100% |
| Muted text | `text-muted-foreground` | `#7C8495` | 100% |
| Error red | `text-[#EF4444]` | `#EF4444` | 100% |

### 10.3 必含布局（Layout）

| 区域 | 描述 | 尺寸 / 约束 | 容差 |
|------|------|------------|:---:|
| CategoryNav | 左侧分类导航 | `w-56` (224px), `border-r border-border` | < 10% |
| CategoryNav 搜索框 | 分类搜索输入 | `h-8`, `px-3 pt-3 pb-2` 外边距 | < 5% |
| CategoryItem | 单个分类项 | `px-4 py-1.5`, `h-8` | < 5% |
| SettingsContent | 右侧设置区域 | `flex-1`, `overflow-y-auto` | — |
| SettingsSection | 单个设置分组 | `px-6 py-4`, `border-b border-border` | < 10% |
| SettingsItem | 单个设置项行 | `flex items-center justify-between py-2.5`, `min-h-10` | < 5% |
| Toggle | 开关控件 | `w-9 h-5`, dot `w-4 h-4` | < 2px |
| Dropdown | 下拉控件 | `h-7`, `px-2.5`, 最小宽 `w-24` | < 5% |

### 10.4 必含状态（State）

| 状态名 | 触发条件 | 线框图差异 | 数据需求 |
|--------|---------|-----------|---------|
| default | 页面初始加载完成 | 分类"通用" active，所有控件渲染默认值 | `useAppConfigStore` 全部 key 已加载 |
| hover | 鼠标悬停控件/分类项 | CategoryItem/Toggle/Button hover 背景变化 | — |
| active | 分类选中 / Toggle ON / Dropdown 展开 | CategoryItem 左侧 primary 竖条 / Toggle bg-primary / Dropdown popover | store state 正确 |
| empty-search | 分类搜索无匹配 | 分类列表为空 + "未找到匹配的设置项" | searchQuery != "" && filtered.length == 0 |
| empty-category | 分类无配置项 | Section 内容 "此分类暂无设置项" | `sections[categoryKey].items.length === 0` |
| loading | API 请求中 | 控件 skeleton pulse 占位 | `isLoading === true` |
| error-backend | 后端不可达 | StatusBar red-dot，错误横幅，控件 disabled | `connectionStatus === 'offline'` |
| error-save | PUT 返回 4xx/5xx | Toggle 回弹 / Input 红框 / StatusBar 错误文本 | API error response |
| syncing | 跨标签页 storage event | 控件短暂黄色边框闪烁 | `storage` event 触发 |

### 10.5 必含交互（Interaction）

| 元素 | 行为 | 触发条件 | 关联 spec |
|------|------|----------|-----------|
| CategoryItem | 切换激活分类 | 点击 | REQ-3 Scenario: contribution 分组渲染 |
| Toggle | PUT /api/v1/config/{key} | 点击 | REQ-1 Scenario: PUT 单条配置 |
| Dropdown option | PUT /api/v1/config/{key} | 点击选项 | REQ-1 Scenario: PUT 单条配置 |
| SegmentedControl | PUT /api/v1/config/{key} | 点击 segment | REQ-1 Scenario: PUT 单条配置 |
| Stepper button | PUT /api/v1/config/{key} | 点击 +/- | REQ-1 Scenario: PUT 单条配置 |
| TextInput | PUT /api/v1/config/{key} (on blur) | 输入后失焦 | REQ-1 Scenario: PUT 单条配置 |
| TextInput | 400 invalid_json 红框提示 | PUT 返回 400 | REQ-1 Scenario: PUT 非法 JSON value 返回 400 |
| 页面 F5 reload | GET /api/v1/config/{key} 恢复值 | 页面初始化 | REQ-4 Scenario: 设置变更后 reload 不丢 |
| 跨标签页 | storage event → react-query refetch | 另一标签页修改同 key | REQ-4 Scenario: 跨标签页同步 |
| CategorySearch | 过滤分类列表 | 输入搜索关键词 | — |

### 10.6 必不含字段（Negative Field Checklist）

| 元素 | 类型 | 必不含 | 原因 |
|------|------|:---:|------|
| 数据库主键 | `system_settings.id` | ✅ | 内部自增 ID，不暴露给前端 |
| 时间戳原始 | `created_at_epoch` | ✅ | 应格式化为友好时间 |
| API Key 明文 | `sk-xxxx...` | ✅ | 仅显示"已配置 N 个密钥"，不展示 Key 内容 |
| 后端错误堆栈 | `stack_trace` | ✅ | 应友好化为用户可读错误消息 |
| 迁移版本号 | `migration_version` | ✅ | 不属用户视图 |

### 10.7 必含响应式（Responsive）

| 视口 | CategoryNav 宽度 | Content 间距 | 断点 |
|------|-----------------|-------------|------|
| ≥ 1024px (Desktop) | `w-56` (224px) | `px-6` | `md+` |
| 640–1023px (Tablet) | `w-48` (192px)，无搜索框 | `px-4` | `sm` |
| < 640px (Mobile) | 隐藏（顶部 TabBar） | `px-3`，flex-col | `xs` |
