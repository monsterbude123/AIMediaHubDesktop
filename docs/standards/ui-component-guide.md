---
layer: fact
---

# AIGC Media Hub — 组件开发指南

> 基于 10 个 HTML 原型页面提取的开发规格。开发者可直接参照本文档实现各模块，无需打开原型文件。
> 最后更新: 2026-07-21

---

## 目录

1. [全局布局规格](#1-全局布局规格)
2. [共享组件规格](#2-共享组件规格)
3. [各模块开发指南](#3-各模块开发指南)
4. [设计 Token 迁移清单](#4-设计-token-迁移清单)
5. [图标清单](#5-图标清单)
6. [交互模式](#6-交互模式)

---

## 1. 全局布局规格

### 1.1 DesktopShell 组件树

```
DesktopShell (h-screen, flex-col)
├── TitleBar              — h-11 (44px), shrink-0
├── MainArea              — flex-1, flex-row, min-h-0
│   ├── ActivityBar       — w-12 (48px), shrink-0
│   ├── Sidebar           — w-64 (256px) 默认, shrink-0, 可折叠
│   │   └── ResizeHandle  — 水平拖拽, min=200, max=400
│   ├── CenterArea        — flex-1, flex-col, min-w-0
│   │   ├── WorkbenchTabBar — h-9 (36px), shrink-0
│   │   └── WorkbenchArea   — flex-1, overflow-hidden
│   ├── RightPanel        — w-96 (384px) 默认, shrink-0, 可折叠
│   │   └── ResizeHandle  — 水平拖拽, min=200, max=400
│   └── (各面板间有 border 分隔)
├── BottomPanel           — h-36~48 (144~192px), shrink-0, 可折叠
│   └── ResizeHandle      — 垂直拖拽, min=120, max=600
└── StatusBar             — h-7 (28px), shrink-0
```

### 1.2 面板尺寸规格

| 面板 | 默认尺寸 | 最小值 | 最大值 | 折叠行为 |
|------|---------|--------|--------|---------|
| ActivityBar | 48px (w-12) | 固定 | 固定 | 不可折叠 |
| Sidebar | 256px (w-64) | 200px | 400px | 可折叠至 0 |
| RightPanel | 384px (w-96) | 200px | 400px | 可折叠至 0 |
| BottomPanel | 144px (h-36) | 120px | 600px | 可折叠至 0 |
| TitleBar | 44px (h-11) | 固定 | 固定 | 不可折叠 |
| StatusBar | 28px (h-7) | 固定 | 固定 | 不可折叠 |

### 1.3 响应式断点

| 断点 | 宽度 | 行为 |
|------|------|------|
| Desktop | >= 768px | 完整 DesktopShell 布局 |
| 宽屏展开 | >= 1440px | RightPanel 可展开显示更多详情 |
| < 768px | 移动端 | 不在本文档范围（Tauri 桌面端专属） |

---

## 2. 共享组件规格

### 2.1 TitleBar

| 属性 | 值 |
|------|-----|
| 文件路径 | `src/components/layout/TitleBar.tsx` |
| 高度 | `h-11` (44px) |
| 背景 | `bg-card` (#11151C) |
| 底部边框 | `border-b border-border` |
| 内边距 | `px-4` |
| 内容 | Logo 图标 + "AIGC Media Hub" 标题 + 搜索框(居中) + 窗口控制按钮 |

**搜索框规格:**
- 容器: `h-7`, `rounded-md`, `bg-input`, `border border-border`, `max-w-xs`
- 图标: `lucide:search`, `w-3.5 h-3.5`, `text-muted-foreground`
- 快捷键提示: `⌘K`, `text-[10px]`, `bg-subtle`, `border border-border`

**窗口控制按钮 (Tauri 原生):**
- 最小化/最大化/关闭: `w-8 h-8` 每个按钮
- 图标: `lucide:minus` / `lucide:square` / `lucide:x`
- 颜色: `text-muted-foreground`

### 2.2 ActivityBar

| 属性 | 值 |
|------|-----|
| 文件路径 | `src/components/layout/ActivityBar.tsx` |
| 宽度 | `w-12` (48px) |
| 背景 | `bg-card` (#11151C) |
| 右边框 | `border-r border-border` |
| 内边距 | `py-2` 或 `py-3`, 居中对齐 |
| 图标尺寸 | `w-5 h-5` (20px) |
| 按钮尺寸 | `w-10 h-10` 或 `w-9 h-9`, 圆角 `rounded-md` |

**状态样式:**

| 状态 | 背景 | 图标颜色 | 指示器 |
|------|------|---------|--------|
| 默认 | transparent | `text-muted-foreground` | 无 |
| Hover | `bg-hover` (rgba(255,255,255,0.04)) | 同上 | 无 |
| Active | `bg-primary-muted` | `text-primary` | 左侧竖条 `w-0.5 h-5`, `bg-primary`, `rounded-r` |

**按钮排列 (从上到下):**
1. 资产管理 — `lucide:folder-open` / `lucide:folder-grid`
2. AI 服务 — `lucide:bot` / `lucide:wand-sparkles`
3. 任务队列 — `lucide:list-todo` / `lucide:list-checks`
4. 标签管理 — `lucide:tags`
5. 插件管理 — `lucide:puzzle`
6. 模型管理 — `lucide:cpu`
7. 诊断 — `lucide:activity` / `lucide:heart-pulse`
8. `flex-1` 弹性空间
9. 分隔线 — `w-8 h-px bg-border`
10. 系统设置 — `lucide:settings`

### 2.3 Sidebar

| 属性 | 值 |
|------|-----|
| 文件路径 | `src/components/layout/Sidebar.tsx` |
| 宽度 | `w-64` (256px) 默认 |
| 背景 | `bg-sidebar` (#0F1218) |
| 右边框 | `border-r border-border` |

**内部结构:**

```
Sidebar
├── Header (h-9, border-b)
│   ├── 标题: text-xs font-semibold uppercase tracking-wider, text-muted-foreground
│   └── 折叠按钮: lucide:chevron-down, w-3.5 h-3.5
├── Tabs (flex, border-b)
│   ├── Tab (active): text-xs font-medium, text-foreground, border-bottom 2px solid primary
│   └── Tab (inactive): text-xs, text-muted-foreground
└── Content (flex-1, overflow-y-auto)
    └── 树形列表 / 分类列表 / 搜索框等
```

**树节点规格:**
- 行高: `h-5` (20px)
- 缩进: 每级 `pl-4` (16px)
- 图标: `w-3 h-3` (展开箭头), `w-3.5 h-3.5` (文件夹/文件图标)
- 文字: `text-xs`
- 选中态: `bg-accent`, `text-foreground`
- 计数: `text-[10px]`, `text-muted-foreground`, `ml-auto`

### 2.4 WorkbenchTabBar

| 属性 | 值 |
|------|-----|
| 文件路径 | `src/components/layout/WorkbenchTabBar.tsx` |
| 高度 | `h-9` (36px) |
| 背景 | `bg-muted` (#161B24) |
| 对齐 | `flex items-end` |

**Tab 规格:**

| 状态 | 背景 | 文字颜色 | 顶部指示条 |
|------|------|---------|-----------|
| Active | `bg-background` | `text-foreground` | `border-top: 2px solid primary` |
| Inactive | transparent | `text-muted-foreground` | `border-top: 2px solid transparent` |

- Tab 内边距: `px-3`
- Tab 图标: `w-3.5 h-3.5`
- Tab 文字: `text-xs`
- 关闭按钮: `lucide:x`, `w-3 h-3`, hover 时显示
- 新建按钮: `lucide:plus`, `w-3.5 h-3.5`, 在所有 Tab 右侧

### 2.5 BottomPanel

| 属性 | 值 |
|------|-----|
| 文件路径 | `src/components/layout/BottomPanel.tsx` |
| 高度 | `h-36` ~ `h-48` (144~192px) |
| 背景 | `bg-card` (#11151C) |
| 顶部边框 | `border-t border-border` |

**内部结构:**

```
BottomPanel
├── TabBar (h-7~9, flex, border-b)
│   ├── Tab (active): text-foreground, border-bottom 2px primary
│   └── Tab (inactive): text-muted-foreground
│       — 日志 / 终端 / 输出 / 问题 / 任务队列
│       — 问题 Tab 带红色计数徽章
│       — 任务队列 Tab 带蓝色计数徽章
└── Content (flex-1, overflow-y-auto)
    └── 日志: font-mono, text-[11px], 按时间倒序
        — 时间戳: text-muted-foreground
        — 级别: INFO(text-info) / WARN(text-warning) / ERR(text-error) / OK(text-success)
        — 消息: text-subtle-foreground
```

### 2.6 StatusBar

| 属性 | 值 |
|------|-----|
| 文件路径 | `src/components/layout/StatusBar.tsx` |
| 高度 | `h-7` (28px) |
| 背景 | `bg-card` (#11151C) |
| 顶部边框 | `border-t border-border` |
| 文字 | `text-[11px]` |

**内容布局:**
- 左侧: 连接状态 (圆点 `w-2 h-2 rounded-full`) + 状态文本
- 中间: "AIGC Media Hub v0.9.0"
- 右侧: 附加信息 (GPU/编码/行列号等)

### 2.7 RightPanel

| 属性 | 值 |
|------|-----|
| 文件路径 | `src/components/layout/RightPanel.tsx` |
| 宽度 | `w-96` (384px) 默认 |
| 背景 | `bg-card` (#11151C) |
| 左边框 | `border-l border-border` |

**内部结构:**

```
RightPanel
├── Header (h-9, border-b)
│   ├── 标题: text-xs font-semibold, text-foreground
│   ├── 宽屏按钮: lucide:maximize-2, w-3.5 h-3.5
│   └── 关闭按钮: lucide:x, w-3.5 h-3.5
├── Content (flex-1, overflow-y-auto, p-3)
│   ├── 预览区 (可选): 文件预览 / 图片预览
│   ├── 属性列表: flex justify-between, text-xs
│   │   — 标签名: w-20, text-[11px], text-muted-foreground
│   │   — 值: text-xs, text-foreground
│   └── 标签区: flex flex-wrap gap-1.5
│       — 标签: px-2 py-0.5, rounded, text-xs
│       — 主色标签: bg-primary-muted, text-primary
│       — 普通标签: bg-muted, text-subtle-foreground
└── Actions (可选): px-3 py-3, flex gap-2
```

---

## 3. 各模块开发指南

### 3.1 资产管理 (assets)

| 属性 | 值 |
|------|-----|
| 模块 ID | `assets` |
| 入口组件 | `src/modules/assets/AssetsModule.tsx` |
| ActivityBar 图标 | `lucide:folder-open` / `lucide:folder-grid` |
| Sidebar 标题 | "资源浏览器" |

**组件树:**

```
AssetsModule
├── AssetsToolbar (h-10, bg-card, border-b)
│   ├── 搜索框 (w-64, h-7)
│   ├── 视图切换 (grid/list, segmented control)
│   ├── 排序按钮 (名称/日期/大小)
│   ├── 筛选按钮 (lucide:filter)
│   └── 扫描按钮 (bg-primary, text-primary-foreground)
├── GalleryGrid (flex-1, overflow-y-auto, bg-background)
│   └── AssetCard[] (grid-cols-5, gap-2)
│       ├── 缩略图 (aspect-square)
│       ├── 文件名 (text-xs, truncate)
│       └── 文件大小 (text-[10px], text-muted-foreground)
├── AssetsSidebar (Sidebar 内)
│   ├── Tab: 资源浏览器 (lucide:folder-tree)
│   ├── Tab: 筛选器 (lucide:sliders-horizontal)
│   └── 文件树 (挂载点 → 文件夹 → 子文件夹)
└── MetadataPanel (RightPanel 内)
    ├── 预览区 (h-40, bg-muted)
    ├── 属性列表 (文件名/类型/尺寸/大小/时间/路径/AIGC引擎/参数)
    └── 标签列表 (primary-muted 样式)
```

**AssetCard 规格:**

| 状态 | 边框 | 背景 | Ring |
|------|------|------|------|
| 默认 | `border-border` | `bg-card` | 无 |
| 选中 | `border-primary` | `bg-elevated` | `ring-1 ring-primary` |
| Hover | `border-border-strong` | `bg-elevated` | 无 |

- 缩略图背景色根据文件类型变化: PNG(绿), JPG(蓝), 视频(紫), 音频(橙)
- 网格: `grid-cols-5`, `gap-2` (可根据面板宽度自适应)

**数据字段:**

| 字段 | 类型 | 说明 |
|------|------|------|
| id | string | 资产 ID |
| filename | string | 文件名 |
| path | string | 完整路径 |
| type | enum | image/video/audio |
| mimeType | string | MIME 类型 |
| size | number | 文件大小 (bytes) |
| width | number | 图片/视频宽度 |
| height | number | 图片/视频高度 |
| createdAt | datetime | 创建时间 |
| modifiedAt | datetime | 修改时间 |
| aigcEngine | string? | AIGC 引擎名称 |
| aigcParams | jsonb? | AIGC 生成参数 |
| tags | Tag[] | 关联标签 |

**状态:**
- 空状态: 图标 `lucide:file-search` (w-7 h-7) + "选择一个文件开始浏览"
- 加载中: Skeleton 占位卡片
- 扫描中: 进度条 + 日志输出

**依赖 Store:** `useAssetStore`, `useLayoutStore`
**依赖 API:** `GET /api/assets`, `GET /api/assets/:id`, `POST /api/assets/scan`

---

### 3.2 AI 服务 (ai-services)

| 属性 | 值 |
|------|-----|
| 模块 ID | `ai-services` |
| 入口组件 | `src/modules/ai-services/AiServicesModule.tsx` |
| ActivityBar 图标 | `lucide:bot` / `lucide:wand-sparkles` |
| Sidebar 标题 | "AI 服务" |

**组件树:**

```
AiServicesModule
├── Sidebar
│   ├── Tab: Provider 列表
│   ├── Tab: 密钥管理
│   └── ProviderList
│       └── ProviderItem (状态圆点 + 名称 + 状态文本)
├── CenterArea
│   ├── ProviderCards (grid-cols-2, gap-3)
│   │   └── ProviderCard (p-4, bg-card, border)
│   │       ├── 图标 (w-10 h-10, rounded-lg, 渐变背景)
│   │       ├── 名称 + 描述
│   │       ├── 状态徽章 (在线/离线/未配置)
│   │       ├── 统计 (请求数/成功率/平均延迟)
│   │       └── 操作按钮 (配置/测试连接)
│   └── ProviderDetail (选中 Provider 的详情面板)
└── RightPanel
    └── Provider 配置详情
```

**ProviderCard 图标渐变色:**

| Provider | 渐变 |
|----------|------|
| ComfyUI | `linear-gradient(135deg, primary, primary-hover)` |
| OpenAI | `linear-gradient(135deg, state-info, #2563EB)` |
| Gemini | `linear-gradient(135deg, state-info, primary)` |

**Provider 状态:**

| 状态 | 圆点颜色 | 徽章样式 |
|------|---------|---------|
| 在线 | `bg-state-success` | `bg-primary-muted, text-state-success` |
| 离线 | `bg-state-error` | `bg-error/15, text-state-error` |
| 未配置 | `bg-muted-foreground opacity-50` | 无徽章 |

**数据字段:**

| 字段 | 类型 | 说明 |
|------|------|------|
| id | string | Provider ID |
| name | string | 名称 |
| type | enum | comfyui/openai/gemini/sd-api/huggingface |
| status | enum | online/offline/unconfigured |
| latency | number? | 延迟 (ms) |
| requestCount | number | 总请求数 |
| successRate | number | 成功率 (%) |
| avgLatency | number? | 平均延迟 |
| keyCount | number | 密钥数量 |

**依赖 Store:** `useAiServiceStore`
**依赖 API:** `GET /api/providers`, `POST /api/providers/:id/test`, `PUT /api/providers/:id`

---

### 3.3 任务队列 (tasks)

| 属性 | 值 |
|------|-----|
| 模块 ID | `tasks` |
| 入口组件 | `src/modules/tasks/TasksModule.tsx` |
| ActivityBar 图标 | `lucide:list-todo` / `lucide:list-checks` |
| Sidebar 标题 | "任务队列" |

**组件树:**

```
TasksModule
├── Sidebar
│   ├── Tab: 任务分类
│   ├── Tab: 筛选器
│   ├── CategoryList
│   │   ├── 进行中 (lucide:loader, 蓝色计数)
│   │   ├── 排队中 (lucide:clock)
│   │   ├── 已完成 (lucide:check-circle, 绿色)
│   │   ├── 失败 (lucide:x-circle, 红色)
│   │   ├── 已暂停 (lucide:pause-circle, 黄色)
│   │   └── 全部任务 (lucide:bar-chart-3)
│   └── TaskStats (今日完成/成功率/平均耗时 + 迷你柱状图)
├── Toolbar (h-10)
│   ├── 搜索框 (w-48)
│   ├── 类型筛选 (全部/普通/AIGC, segmented)
│   ├── 状态筛选 (pills)
│   └── 操作 (批量暂停/清空已完成)
├── TaskList (flex-1, overflow-y-auto)
│   ├── SectionHeader (sticky, 分组标题)
│   └── TaskItem[]
│       ├── 缩略图 (w-10 h-10, AIGC 任务有渐变缩略图)
│       ├── 标题 + 元信息
│       ├── 进度条 (h-1.5, rounded-full)
│       └── 操作 (日志/暂停/取消)
└── RightPanel: TaskDetail
    ├── 任务标题 + 状态
    ├── 输出预览 (h-40)
    ├── 属性列表 (ID/状态/类型/Provider/模型)
    ├── 提示词 (AIGC 任务)
    ├── 参数标签 (尺寸/Steps/CFG/采样器)
    ├── 时间信息
    ├── 圆形进度 (w-20 h-20, SVG)
    ├── 任务日志 (font-mono, text-[11px])
    └── 操作按钮 (暂停/取消/重试)
```

**TaskItem 规格:**

| 状态 | 进度条颜色 | 缩略图 |
|------|-----------|--------|
| 进行中 | `bg-primary` | 渐变色背景 + 图标 |
| 排队中 | 无进度条 | 渐变色背景 + 图标 |
| 已完成 | 100% `bg-primary` | 渐变色背景 + 图标 |
| 失败 | 无 | 灰色半透明背景 |

**进度条:** `h-1.5 rounded-full bg-muted`, 填充色根据状态变化

**数据字段:**

| 字段 | 类型 | 说明 |
|------|------|------|
| id | string | 任务 ID |
| title | string | 任务标题 |
| type | enum | image-gen/video-gen/download/batch/upscale/watermark |
| status | enum | running/queued/completed/failed/paused |
| progress | number | 进度 0-100 |
| provider | string | Provider 名称 |
| model | string? | 使用的模型 |
| prompt | string? | AIGC 提示词 |
| params | jsonb? | 生成参数 |
| startedAt | datetime? | 开始时间 |
| completedAt | datetime? | 完成时间 |
| error | string? | 错误信息 |
| output | object? | 输出文件信息 |

**依赖 Store:** `useTaskStore`
**依赖 API:** `GET /api/tasks`, `POST /api/tasks/:id/pause`, `POST /api/tasks/:id/cancel`, `POST /api/tasks/:id/retry`, SSE 进度推送

---

### 3.4 标签管理 (tags)

| 属性 | 值 |
|------|-----|
| 模块 ID | `tags` |
| 入口组件 | `src/modules/tags/TagsModule.tsx` |
| ActivityBar 图标 | `lucide:tags` |
| Sidebar 标题 | "标签管理" |

**组件树:**

```
TagsModule
├── Sidebar
│   ├── Tab: 维度树 (lucide:folder-tree)
│   ├── Tab: 自动规则 (lucide:zap)
│   └── DimensionTree
│       ├── Dimension (风格/主题/质量/来源)
│       │   └── Tag (写实/动漫/风景/人物...)
│       │       — 每个标签带颜色 + 资产计数
│       └── 折叠/展开
├── Toolbar (h-10)
│   ├── 搜索框 (flex-1, max-w-64)
│   ├── 新建标签按钮 (bg-primary)
│   ├── 批量标记按钮
│   └── 维度筛选下拉
├── TagsTable (flex-1)
│   ├── 表头 (sticky, bg-muted)
│   │   — 标签名(20%) / 维度(12%) / 关联资产(12%) / 自动规则(14%) / 创建时间(18%) / 操作(12%)
│   └── 行 (border-b, hover:bg-accent)
│       — 标签名: rounded-full, 彩色背景
│       — 选中行: bg-accent
└── RightPanel: TagDetail
```

**标签颜色系统:**

| 维度 | 颜色 | 标签背景 |
|------|------|---------|
| 风格-写实 | `#60A5FA` (蓝) | `rgba(59,130,246,0.1)` |
| 风格-动漫 | `#C084FC` (紫) | `rgba(168,85,247,0.1)` |
| 风格-油画 | `#FBBF24` (黄) | `rgba(245,158,11,0.1)` |
| 风格-水彩 | `#2DD4BF` (青) | `rgba(20,184,166,0.1)` |
| 主题-风景 | `#4ADE80` (绿) | `rgba(34,197,94,0.1)` |
| 主题-人物 | `#FB7185` (粉) | `rgba(244,63,94,0.1)` |
| 主题-建筑 | `#FB923C` (橙) | `rgba(249,115,22,0.1)` |

**数据字段:**

| 字段 | 类型 | 说明 |
|------|------|------|
| id | string | 标签 ID |
| name | string | 标签名 |
| dimensionId | string | 所属维度 |
| color | string | 标签颜色 (hex) |
| assetCount | number | 关联资产数 |
| autoRule | object? | 自动规则配置 |
| createdAt | datetime | 创建时间 |

**依赖 Store:** `useTagStore`
**依赖 API:** `GET /api/tags`, `POST /api/tags`, `PUT /api/tags/:id`, `DELETE /api/tags/:id`, `GET /api/tag-dimensions`

---

### 3.5 插件管理 (plugins)

| 属性 | 值 |
|------|-----|
| 模块 ID | `plugins` |
| 入口组件 | `src/modules/plugins/PluginsModule.tsx` |
| ActivityBar 图标 | `lucide:puzzle` |
| Sidebar 标题 | "插件管理" |

**组件树:**

```
PluginsModule
├── Sidebar
│   ├── Tab: 已安装
│   ├── Tab: 市场
│   └── PluginList
│       └── PluginItem (状态圆点 + 名称 + 版本 + 描述)
│           — 正常: bg-state-success
│           — 错误: bg-state-error
│           — 禁用: bg-muted-foreground opacity-50
├── Toolbar (h-10)
│   ├── 搜索框 (w-44)
│   ├── 筛选 Pills (全部/已启用/已禁用/有更新)
│   ├── 从文件安装按钮
│   └── 检查更新按钮
├── PluginCards (grid-cols-2, gap-3)
│   └── PluginCard (p-4, bg-card, border)
│       ├── 图标 (w-10 h-10, 渐变背景)
│       ├── 名称 + 版本徽章
│       ├── 描述 (text-xs, line-clamp-2)
│       ├── 统计 (评分/下载量/作者)
│       └── 开关 (Toggle w-8 h-4) + 操作按钮
└── RightPanel: PluginDetail
```

**PluginCard 选中态:** `border-primary`

**Toggle 开关规格:**
- ON: `bg-primary`, 白色圆点 `right-0.5`
- OFF: `bg-muted`, 白色圆点 `left-0.5`
- 尺寸: `w-8 h-4` (插件卡片内), `w-9 h-5` (设置页内)

**数据字段:**

| 字段 | 类型 | 说明 |
|------|------|------|
| id | string | 插件 ID |
| name | string | 名称 |
| version | string | 版本号 |
| description | string | 描述 |
| author | string | 作者 |
| status | enum | enabled/disabled/error |
| rating | number? | 评分 |
| downloadCount | number? | 下载量 |
| hasUpdate | boolean | 是否有更新 |

**依赖 Store:** `usePluginStore`
**依赖 API:** `GET /api/plugins`, `POST /api/plugins/:id/toggle`, `POST /api/plugins/install`, `POST /api/plugins/:id/update`

---

### 3.6 模型管理 (models)

| 属性 | 值 |
|------|-----|
| 模块 ID | `models` |
| 入口组件 | `src/modules/models/ModelsModule.tsx` |
| ActivityBar 图标 | `lucide:cpu` |
| Sidebar 标题 | "模型管理" |

**组件树:**

```
ModelsModule
├── Sidebar
│   ├── Tab: 模型浏览器
│   ├── Tab: 扫描配置
│   └── ModelTree
│       ├── Checkpoints (蓝色文件夹)
│       │   ├── SD 1.5 → 模型文件列表
│       │   ├── SDXL → 模型文件列表
│       │   └── FLUX → 模型文件列表
│       ├── LoRA (黄色文件夹)
│       │   ├── 风格 / 人物 / 场景
│       ├── VAE (绿色文件夹)
│       ├── ControlNet (蓝色文件夹)
│       └── Embeddings
├── Toolbar (h-10)
│   ├── 搜索框 (w-56)
│   ├── 视图切换 (grid/list)
│   ├── 类型筛选下拉
│   ├── 排序下拉
│   ├── 扫描按钮 (bg-primary)
│   ├── 下载按钮
│   └── 重复检测按钮 (warning 样式)
├── ImportDropZone (h-10, bg-primary-muted, border-dashed)
├── ViewModeSwitcher (本地模型/CivitAI/HuggingFace)
├── BatchOpsBar (选中时显示)
├── ModelsGrid (grid-cols-4 for CivitAI)
│   └── ModelCard
│       ├── 预览图 (aspect-square, 渐变背景占位)
│       ├── 类型标签 (右上角)
│       ├── 名称 + 作者
│       ├── 统计 (下载/点赞/星级)
│       └── 标签 (小徽章)
└── RightPanel: ModelDetail
    ├── 预览图 (h-48)
    ├── 示例图画廊 (w-12 h-12 缩略图)
    ├── 版本选择器
    ├── 描述
    ├── 触发词 (font-mono, 带复制按钮)
    ├── 属性列表
    ├── 操作按钮 (在 CivitAI 查看/编辑/删除)
    └── 标签
```

**模型类型文件夹颜色:**

| 类型 | 颜色 |
|------|------|
| Checkpoints | `text-state-info` (蓝) |
| LoRA | `text-state-warning` (黄) |
| VAE | `text-state-success` (绿) |
| ControlNet | `text-state-info` (蓝) |
| Embeddings | `text-muted-foreground` |

**ModelCard Hover 效果:** 半透明黑色覆盖层 + "查看详情" 按钮

**数据字段:**

| 字段 | 类型 | 说明 |
|------|------|------|
| id | string | 模型 ID |
| filename | string | 文件名 |
| type | enum | checkpoint/lora/vae/controlnet/embedding |
| framework | enum | sd15/sdxl/flux |
| size | number | 文件大小 |
| format | string | SafeTensor/ckpt |
| hash | string? | 文件哈希 |
| path | string | 本地路径 |
| source | enum | local/civitai/huggingface |
| rating | number? | 评分 |
| triggerWords | string[]? | 触发词 |
| versions | object[]? | 版本列表 |

**依赖 Store:** `useModelStore`
**依赖 API:** `GET /api/models`, `POST /api/models/scan`, `POST /api/models/import`, `GET /api/civitai/search`

---

### 3.7 诊断 (diagnostic)

| 属性 | 值 |
|------|-----|
| 模块 ID | `diagnostic` |
| 入口组件 | `src/modules/diagnostic/DiagnosticModule.tsx` |
| ActivityBar 图标 | `lucide:activity` / `lucide:heart-pulse` |
| Sidebar 标题 | "诊断" |

**组件树:**

```
DiagnosticModule
├── Sidebar
│   ├── Tab: 系统健康
│   ├── Tab: 数据源
│   └── HealthList
│       └── HealthItem (状态圆点 + 名称 + 描述)
│           — 正常: bg-state-success
│           — 警告: bg-state-warning
│           — 异常: bg-state-error, bg-error/6 背景
├── TabBar
│   ├── 诊断 (lucide:activity)
│   └── 日志 (lucide:scroll-text)
├── HealthGrid (grid-cols-3, gap-3)
│   └── HealthCard (border, bg-card, rounded-lg, p-4)
│       ├── 名称 + 状态圆点
│       ├── 状态文字 (正常/警告/异常)
│       └── 详细信息 (2行 text-[11px])
│           — 错误卡片: border-color 变为 rgba(239,68,68,0.3)
├── RealtimeMetrics (grid-cols-4, gap-3)
│   └── MetricCard (border, bg-card, rounded-lg, p-3)
│       ├── 指标名 + 数值
│       └── 进度条 (h-1.5, rounded-full)
└── (可选) 日志面板
```

**HealthCard 状态颜色:**

| 状态 | 标题颜色 | 圆点 | 边框 |
|------|---------|------|------|
| 正常 | `text-state-success` | `bg-state-success` | `border-border` |
| 警告 | `text-state-warning` | `bg-state-warning` | `border-border` |
| 异常 | `text-state-error` | `bg-state-error` | `border-error/30` |

**实时指标进度条颜色:**
- CPU: `bg-primary`
- 内存: `bg-state-info`
- GPU: `bg-state-warning`
- 磁盘: `bg-state-success`

**数据字段:**

| 字段 | 类型 | 说明 |
|------|------|------|
| service | string | 服务名称 |
| status | enum | healthy/warning/error |
| uptime | string? | 运行时间 |
| details | object | 详细指标 |

**依赖 Store:** `useDiagnosticStore`
**依赖 API:** `GET /api/diagnostics/health`, `GET /api/diagnostics/metrics`, SSE 实时推送

---

### 3.8 系统设置 (settings)

| 属性 | 值 |
|------|-----|
| 模块 ID | `settings` |
| 入口组件 | `src/modules/settings/SettingsModule.tsx` |
| ActivityBar 图标 | `lucide:settings` |
| Sidebar 宽度 | `w-56` (224px) — 比其他模块窄 |

**组件树:**

```
SettingsModule
├── SettingsSidebar (w-56)
│   ├── 搜索框 (h-8, bg-input)
│   └── CategoryNav
│       ├── 通用 (lucide:wrench)
│       ├── 外观 (lucide:palette)
│       ├── 存储与挂载 (lucide:hard-drive)
│       ├── AI 服务 (lucide:bot)
│       ├── 任务队列 (lucide:list-ordered)
│       ├── 插件 (lucide:puzzle)
│       ├── 模型管理 (lucide:blocks)
│       ├── 通知 (lucide:bell)
│       ├── 快捷键 (lucide:keyboard)
│       ├── 安全与隐私 (lucide:shield)
│       ├── 诊断与日志 (lucide:activity)
│       └── 关于 (lucide:info)
└── SettingsContent (flex-1, overflow-y-auto)
    ├── Header (px-6 pt-5 pb-4)
    │   ├── h1: text-lg font-semibold
    │   └── p: text-xs, text-muted-foreground
    └── Section[] (px-6 py-4, border-b)
        ├── SectionTitle: text-sm font-medium
        └── SettingRow[] (flex justify-between, py-2.5)
            ├── Label: text-sm, text-foreground
            └── Control: Toggle / Dropdown / Segmented / Input
```

**设置控件规格:**

| 控件 | 尺寸 | 样式 |
|------|------|------|
| Toggle ON | `w-9 h-5 rounded-full bg-primary` | 白色圆点 `w-4 h-4`, `right-0.5` |
| Toggle OFF | `w-9 h-5 rounded-full bg-muted` | 白色圆点 `w-4 h-4`, `left-0.5` |
| Dropdown | `h-7 px-2.5 rounded-md bg-input border` | `text-xs`, `lucide:chevron-down` |
| Segmented | `h-7 px-3 border` | Active: `bg-primary text-primary-foreground` |
| Input | `h-7 px-2.5 rounded-md bg-input border` | `text-xs` |

**注意:** 设置模块没有 BottomPanel 和 RightPanel，结构比其他模块简单。

---

## 4. 设计 Token 迁移清单

### 4.1 原型 CSS 变量 → 项目 Tailwind 语义色映射

| 原型 CSS 变量 | 值 | 项目 Tailwind 类 | 项目 index.css 变量 |
|--------------|-----|-----------------|-------------------|
| `--aigc-primary` | `#22C55E` | `text-primary` / `bg-primary` | `--color-primary: #22C55E` |
| `--aigc-primary-foreground` | `#020617` | `text-primary-foreground` | `--color-primary-foreground: #020617` |
| `--aigc-primary-hover` | `#16A34A` | (需新增) | (需新增) |
| `--aigc-primary-muted` | `rgba(34,197,94,0.15)` | (需新增) | (需新增) |
| `--aigc-background` | `#0B0E14` | `bg-background` | `--color-background: #020617` (需对齐) |
| `--aigc-foreground` | `#E2E8F0` | `text-foreground` | `--color-foreground: #F8FAFC` (需对齐) |
| `--aigc-card` | `#11151C` | `bg-card` | `--color-card: #0F172A` (需对齐) |
| `--aigc-card-foreground` | `#E2E8F0` | `text-card-foreground` | `--color-card-foreground: #F8FAFC` (需对齐) |
| `--aigc-elevated` | `#191E28` | (需新增) | (需新增) |
| `--aigc-muted` | `#161B24` | `bg-muted` | `--color-muted: #1E293B` (需对齐) |
| `--aigc-muted-foreground` | `#7C8495` | `text-muted-foreground` | `--color-muted-foreground: #94A3B8` (需对齐) |
| `--aigc-subtle` | `#1E2430` | (需新增) | (需新增) |
| `--aigc-subtle-foreground` | `#A0A8B8` | (需新增) | (需新增) |
| `--aigc-border` | `#1E2430` | `border-border` | `--color-border: #1E293B` (需对齐) |
| `--aigc-border-subtle` | `#161B24` | (需新增) | (需新增) |
| `--aigc-border-strong` | `#2A3040` | (需新增) | (需新增) |
| `--aigc-input` | `#161B24` | `bg-input` | `--color-input: #1E293B` (需对齐) |
| `--aigc-accent` | `#1A2030` | `bg-accent` | `--color-accent: #1E293B` (需对齐) |
| `--aigc-accent-foreground` | `#E2E8F0` | `text-accent-foreground` | `--color-accent-foreground: #F8FAFC` (需对齐) |
| `--aigc-popover` | `#191E28` | `bg-popover` | `--color-popover: #0F172A` (需对齐) |
| `--aigc-sidebar` | `#0F1218` | `bg-sidebar` | `--color-sidebar: #0F172A` (需对齐) |
| `--aigc-sidebar-foreground` | `#7C8495` | `text-sidebar-foreground` | `--color-sidebar-foreground: #94A3B8` (需对齐) |
| `--aigc-sidebar-accent` | `#1A2030` | `bg-sidebar-accent` | `--color-sidebar-accent: #1E293B` (需对齐) |
| `--aigc-state-success` | `#22C55E` | (需新增) | (需新增) |
| `--aigc-state-warning` | `#F59E0B` | (需新增) | (需新增) |
| `--aigc-state-error` | `#EF4444` | `text-destructive` | `--color-destructive: #EF4444` |
| `--aigc-state-info` | `#3B82F6` | (需新增) | (需新增) |
| `--aigc-hover` | `rgba(255,255,255,0.04)` | (需新增) | (需新增) |
| `--aigc-active` | `rgba(255,255,255,0.06)` | (需新增) | (需新增) |
| `--aigc-overlay` | `rgba(0,0,0,0.6)` | (需新增) | (需新增) |

### 4.2 需要新增的 CSS 变量

在 `src/index.css` 的 `@theme` 块中添加以下缺失变量:

```css
/* 新增: 语义状态色 */
--color-state-success: #22C55E;
--color-state-warning: #F59E0B;
--color-state-error: #EF4444;
--color-state-info: #3B82F6;

/* 新增: 辅助表面色 */
--color-elevated: #191E28;
--color-elevated-foreground: #E2E8F0;
--color-subtle: #1E2430;
--color-subtle-foreground: #A0A8B8;

/* 新增: 交互色 */
--color-hover: rgba(255, 255, 255, 0.04);
--color-active: rgba(255, 255, 255, 0.06);

/* 新增: Primary 变体 */
--color-primary-hover: #16A34A;
--color-primary-muted: rgba(34, 197, 94, 0.15);

/* 新增: 边框变体 */
--color-border-subtle: #161B24;
--color-border-strong: #2A3040;

/* 新增: 覆盖层 */
--color-overlay: rgba(0, 0, 0, 0.6);

/* 新增: 阴影 (仅浮动层使用) */
--shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.3);
--shadow-md: 0 4px 12px rgba(0, 0, 0, 0.4);
--shadow-lg: 0 8px 24px rgba(0, 0, 0, 0.5);
--shadow-popover: 0 8px 30px rgba(0, 0, 0, 0.6);
```

### 4.3 颜色使用规则

| 场景 | 使用 Token | 说明 |
|------|-----------|------|
| 应用最底层背景 | `bg-background` | 主内容区、WorkbenchArea |
| 面板背景 | `bg-card` | TitleBar、ActivityBar、BottomPanel、StatusBar |
| 侧边栏背景 | `bg-sidebar` | Sidebar 专属 |
| 浮层/弹出层 | `bg-popover` | Dropdown、Popover、Dialog |
| 次级表面 | `bg-muted` | TabBar 背景、Section Header |
| 选中/高亮行 | `bg-accent` | 树节点选中、表格行选中 |
| 更深层表面 | `bg-elevated` | 卡片 hover 态、选中卡片 |
| 主色按钮/指示 | `bg-primary` / `text-primary` | CTA 按钮、Active 指示器 |
| 主色淡背景 | `bg-primary-muted` | Active 按钮背景、成功徽章 |
| 主要文字 | `text-foreground` | 标题、正文 |
| 次要文字 | `text-muted-foreground` | 标签名、辅助信息 |
| 中间文字 | `text-subtle-foreground` | 属性值、日志消息 |
| 侧边栏文字 | `text-sidebar-foreground` | 侧边栏列表项 |
| 边框 | `border-border` | 默认分隔线 |
| 弱边框 | `border-border-subtle` | 次要分隔线 |
| 强边框 | `border-border-strong` | 按钮边框、输入框边框 |
| 成功状态 | `text-state-success` / `bg-state-success` | 连接正常、任务完成 |
| 警告状态 | `text-state-warning` / `bg-state-warning` | GPU 警告、排队中 |
| 错误状态 | `text-state-error` / `bg-state-error` | 连接失败、任务失败 |
| 信息状态 | `text-state-info` / `bg-state-info` | 进行中、下载中 |
| Hover 反馈 | `bg-hover` | 所有可交互元素 hover |
| Active 反馈 | `bg-active` | 按下状态 |

---

## 5. 图标清单

### 5.1 ActivityBar 图标 (w-5 h-5 = 20px)

| 模块 | 图标 | 备选图标 |
|------|------|---------|
| 资产管理 | `lucide:folder-open` | `lucide:folder-grid` |
| AI 服务 | `lucide:bot` | `lucide:wand-sparkles` |
| 任务队列 | `lucide:list-todo` | `lucide:list-checks` |
| 标签管理 | `lucide:tags` | — |
| 插件管理 | `lucide:puzzle` | — |
| 模型管理 | `lucide:cpu` | `lucide:box` |
| 诊断 | `lucide:activity` | `lucide:heart-pulse` |
| 系统设置 | `lucide:settings` | — |

### 5.2 Sidebar 图标 (w-3.5 h-3.5 = 14px, 树节点)

| 用途 | 图标 |
|------|------|
| 展开箭头 | `lucide:chevron-down` |
| 折叠箭头 | `lucide:chevron-right` |
| 文件夹(展开) | `lucide:folder-open` |
| 文件夹(折叠) | `lucide:folder` |
| 文件 | `lucide:file` |
| 硬盘 | `lucide:hard-drive` |
| 标签 | `lucide:tag` |
| 侧边栏 Tab | `lucide:folder-tree` / `lucide:sliders-horizontal` |
| 筛选器 Tab | `lucide:sliders-horizontal` / `lucide:zap` |

### 5.3 Toolbar 图标 (w-3.5 h-3.5 = 14px)

| 用途 | 图标 |
|------|------|
| 搜索 | `lucide:search` |
| 网格视图 | `lucide:grid-3x3` / `lucide:layout-grid` |
| 列表视图 | `lucide:list` |
| 筛选 | `lucide:filter` |
| 扫描 | `lucide:scan-search` / `lucide:radar` |
| 排序 | `lucide:chevron-up` / `lucide:chevron-down` |
| 下载 | `lucide:download` |
| 上传/导入 | `lucide:upload` |
| 刷新 | `lucide:refresh-cw` |
| 新建 | `lucide:plus` |
| 关闭 | `lucide:x` |
| 批量标记 | `lucide:list-checks` |
| 重复检测 | `lucide:alert-triangle` |

### 5.4 任务模块专用图标

| 用途 | 图标 | 尺寸 |
|------|------|------|
| 进行中 | `lucide:loader` | 12~14px |
| 排队中 | `lucide:clock` | 12~14px |
| 已完成 | `lucide:check-circle` / `lucide:check` | 12~14px |
| 失败 | `lucide:x-circle` | 12~14px |
| 已暂停 | `lucide:pause-circle` | 12~14px |
| 暂停按钮 | `lucide:pause` | 13px |
| 取消按钮 | `lucide:x` | 13px |
| 重试按钮 | `lucide:rotate-ccw` | 11px |
| 查看日志 | `lucide:file-text` | 11px |
| 统计 | `lucide:bar-chart-3` | 14px |

### 5.5 模型模块专用图标

| 用途 | 图标 |
|------|------|
| 模型类型 | `lucide:box` |
| 外部链接 | `lucide:external-link` |
| 复制 | `lucide:copy` |
| 删除 | `lucide:trash-2` |
| 编辑 | (文字按钮) |
| 星级评分 | `lucide:star` (fill-current) |
| 点赞 | `lucide:thumbs-up` |
| 下载量 | `lucide:download` |
| 本地模型 | `lucide:hard-drive` |
| 在线浏览 | `lucide:globe` / `lucide:cloud-download` |
| 批量移动 | `lucide:folder-input` |

### 5.6 设置模块图标

| 分类 | 图标 |
|------|------|
| 通用 | `lucide:wrench` |
| 外观 | `lucide:palette` |
| 存储 | `lucide:hard-drive` |
| AI 服务 | `lucide:bot` |
| 任务队列 | `lucide:list-ordered` |
| 插件 | `lucide:puzzle` |
| 模型管理 | `lucide:blocks` |
| 通知 | `lucide:bell` |
| 快捷键 | `lucide:keyboard` |
| 安全 | `lucide:shield` |
| 诊断 | `lucide:activity` |
| 关于 | `lucide:info` |

### 5.7 诊断模块图标

| 用途 | 图标 |
|------|------|
| 健康检查 | `lucide:heart-pulse` |
| 系统健康 | `lucide:activity` |
| 数据源 | (文字按钮) |
| 日志 | `lucide:scroll-text` |

### 5.8 通用 UI 图标

| 用途 | 图标 | 尺寸 |
|------|------|------|
| 宽屏展示 | `lucide:maximize-2` | w-3.5 h-3.5 |
| 关闭面板 | `lucide:x` | w-3.5 h-3.5 |
| 命令面板 | `lucide:search` + `⌘K` | w-3.5 h-3.5 |
| 拖拽分屏 | `lucide:move` | w-3.5 h-3.5 |
| 右键菜单 | `lucide:mouse-pointer-click` | w-3.5 h-3.5 |
| 键盘快捷键 | `lucide:keyboard` | w-3.5 h-3.5 |

---

## 6. 交互模式

### 6.1 面板折叠/展开

| 面板 | 触发方式 | 行为 |
|------|---------|------|
| Sidebar | 点击 ActivityBar 同一模块图标 / 双击分隔条 | 折叠至 0, 再次点击恢复 |
| RightPanel | 点击关闭按钮 (x) / 宽屏按钮 | 折叠至 0, 宽屏按钮展开至更大尺寸 |
| BottomPanel | 点击 TabBar 右侧折叠按钮 / `Ctrl+`` | 折叠至 0, 再次操作恢复 |

### 6.2 Tab 切换和拖拽分屏

**Tab 切换:**
- 点击 Tab 切换到对应模块
- Active Tab: `bg-background`, 顶部 `2px primary` 指示条
- 关闭按钮仅在 hover 时显示

**拖拽分屏 (VSCode 风格):**
- 拖拽 Tab 到目标区域边缘触发分屏预览
- 九宫格落点: center(合并) / left / right / up / down
- 阈值: 25% / 75% (与 VSCode 对齐)
- 分屏后: 顶部 global TabBar 隐藏, 每个 leaf 自带 per-leaf TabBar

**拖拽幽灵:**
- `opacity: 0.85`
- `offsetX: 20, offsetY: 20`
- 带边框、圆角、阴影

### 6.3 右键菜单

- 右键文件/资产 → 打开属性面板 (RightPanel)
- 右键树节点 → 上下文菜单 (新建/重命名/删除/刷新)
- 右键 Tab → 关闭其他/关闭所有/复制到右侧

### 6.4 键盘快捷键

| 快捷键 | 功能 |
|--------|------|
| `⌘K` / `Ctrl+K` | 打开命令面板 |
| `Ctrl+`` ` | 切换 BottomPanel |
| `Ctrl+B` | 切换 Sidebar |
| `Ctrl+Shift+P` | 打开命令面板 |
| `Ctrl+W` | 关闭当前 Tab |
| `Ctrl+Tab` | 切换下一个 Tab |

### 6.5 宽屏面板展开

- RightPanel 标题栏有 `lucide:maximize-2` 按钮
- 点击后 RightPanel 扩展至更大宽度 (覆盖部分 CenterArea)
- 再次点击或按 `Esc` 恢复原始宽度

### 6.6 搜索与命令面板

- TitleBar 居中搜索框 → 全局命令面板 (Popover)
- 各模块 Toolbar 搜索框 → 模块内搜索 (过滤当前列表)
- 设置模块 Sidebar 搜索框 → 过滤设置项

### 6.7 滚动区域约定

所有可滚动区域使用 `data-scroll-region` 属性标记:
- `data-scroll-region="sidebar"` — 侧边栏内容区
- `data-scroll-region="primary"` — 主内容区
- `data-scroll-region="bottom-panel"` — 底部面板内容区

**滚动条样式:**
```css
::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: var(--aigc-border-strong); border-radius: 4px; }
::-webkit-scrollbar-thumb:hover { background: var(--aigc-muted-foreground); }
```

### 6.8 视图模式切换

资产管理/模型管理支持网格/列表视图切换:
- Segmented control 样式: `border border-border`, 选中项 `bg-primary-muted text-primary`
- 切换时内容区平滑过渡

### 6.9 徽章/计数

| 类型 | 样式 | 使用场景 |
|------|------|---------|
| 红色计数 | `bg-state-error text-white text-[10px] px-1.5 py-0.5 rounded-full` | 问题数 |
| 蓝色计数 | `bg-state-info text-white text-[10px] px-1.5 py-0.5 rounded-full` | 任务队列数 |
| 主色计数 | `bg-primary-muted text-primary text-[10px]` | 选中分类数 |
| 灰色计数 | `bg-subtle text-[10px]` | 一般计数 |
| 状态圆点 | `w-2 h-2 rounded-full` | Provider/服务状态 |

---

## 附录: 字体规格

| 用途 | 字体 | 项目实际使用 |
|------|------|------------|
| 正文 | `Inter, -apple-system, sans-serif` | `Fira Sans` (已配置) |
| 等宽 | `JetBrains Mono, Fira Code, monospace` | `Fira Code` (已配置) |

**字号速查:**

| 场景 | 尺寸 | Tailwind 类 |
|------|------|------------|
| 页面标题 | 24px | `text-2xl` |
| 区域标题 | 18px | `text-lg` |
| 卡片标题/正文 | 14px | `text-sm` |
| 列表项/按钮 | 12px | `text-xs` |
| 辅助文字 | 11px | `text-[11px]` |
| 徽章/极小文字 | 10px | `text-[10px]` |
| 日志/代码 | 11~12px | `font-mono text-[11px]` |
