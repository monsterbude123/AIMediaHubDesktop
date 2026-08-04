---
layer: fact
---

# 模型管理 — 设计提示词

> 基于 `aigc-desktop-ui.design/pages/models.html` 已有视觉产出，提炼可交付设计师/实现者的设计规范。

## 引用的 HTML 文件

| 角色 | 文件 | `<title>` | 用途 |
|------|------|-----------|------|
| 主页面 | `models.html` | 模型管理 — AIGC Media Hub | 模型浏览 — 类型/家族/标签筛选 + 详情 + 批量操作 + 冷热归档 |
| 辅助 | `model-archive.html` | 模型归档 — AIGC Media Hub | 冷热归档视图 — 已归档/常用分组 + 恢复/删除操作 |
| 辅助 | `model-download.html` | 模型下载 — AIGC Media Hub | 远程模型下载 — 源/版本选择 + 进度条 + 断点续传 |
| 辅助 | `model-scanner.html` | 模型扫描 — AIGC Media Hub | 本地模型扫描 — 路径选择 + hash 校验 + 入库预览 |
| 辅助 | `recommend-panel.html` | 智能推荐 — AIGC Media Hub | RightPanel 智能推荐 — 基于当前模型家族/标签的相似推荐 |
| 辅助 | `dependency-graph.html` | 依赖关系图 — AIGC Media Hub | 模型家族关系图 — Checkpoint/LoRA/VAE/ControlNet 节点 + 依赖连线 + 搜索/筛选/拖拽 |

---

## 1. 页面描述

模型管理是 AIGC Media Hub 的核心页面，用于管理本地 AI 模型的完整生命周期——从扫描入库、浏览组织、元数据编辑、智能推荐到冷热归档与生态下载。页面采用经典三栏布局（ActivityBar + Sidebar + 中心区），支持 RightPanel 详情面板和 BottomPanel 任务监控，是一张高密度信息的工作台页面。

**核心用户任务**:
1. 快速扫描本地模型目录，自动入库
2. 按模型类型、家族、标签筛选和排序浏览
3. 查看模型详情（元数据、评分、预览图、依赖关系）
4. 批量选择和操作模型（移动、删除、更新元数据）
5. 从 CivitAI/HuggingFace 发现和下载模型
6. 管理冷热归档（SSD→HDD 移动）
7. 使用智能推荐找到合适的模型

---

## 2. 布局骨架

```
┌─────────────────────────────────────────────────────────────────────┐
│ TitleBar (h-11) · 左侧:AIGC Media Hub logo · 右侧:搜索框 ⌘K        │
├────┬──────────┬────────────────────────────────────┬────────────────┤
│    │ Sidebar   │ CenterArea (flex-1)               │ RightPanel     │
│Act │ (w-64)   │ ┌───────────────────────────────┐ │ (w-96)         │
│Bar │ 模型浏览器│ │ WorkbenchTabBar (h-9)        │ │ 模型详情       │
│(12) │          │ │ 资产管理 │ 模型管理[active]    │ │               │
│    │ ▼Checkp-│ │───────────────────────────────│ │ ┌───────────┐ │
│    │  ints 12│ │ Toolbar (h-10) · 搜索/视图/筛选 │ │ │ 大预览图   │ │
│    │  ▼SD1.5│ │───────────────────────────────│ │ │   h-48    │ │
│    │   4文件 │ │ ImportDropZone (h-10)          │ │ └───────────┘ │
│    │  ▼SDXL │ │───────────────────────────────│ │ 示例图 2×2    │
│    │   5文件 │ │ ViewModeSwitcher · 本地/CivitAI│ │ 版本dropdown  │
│    │  ▶FLUX │ │───────────────────────────────│ │ 描述          │
│    │ ▼LoRA  │ │ BatchOpsBar (条件渲染 h-8)     │ │ 触发词badge   │
│    │ ▶VAE 3  │ │───────────────────────────────│ │ 属性清单      │
│    │ ▶CN 6  │ │ 模型卡片网格 (4列)             │ │ [编辑][删除]  │
│    │ ▶Emb 4  │ │ ┌──┐┌──┐┌──┐┌──┐           │ │ TagList       │
│    │          │ │  ││  ││  ││  │  × 2 行    │ │               │
│    │          │ │ └──┘└──┘└──┘└──┘           │ │               │
│    │          │ │  CivitAI Browser (可折叠)     │ │               │
│    │          │ │  搜索 + 筛选 pills + 4列卡片  │ │               │
│    │          │ └───────────────────────────────┘ │               │
├────┴──────────┴────────────────────────────────────┴────────────────┤
│ BottomPanel (h-36) · [日志] [问题(1)] [任务队列(3)·active]           │
│  ┌─ 下载 realisticVision_v5 ████████░░░░ 67%  2.3/3.4GB 预计2分钟 ─┐│
│  └─ ✓ 扫描完成: D:\Models\LoRA · 发现15个新模型 · 10:32:15 ──────────┘│
├─────────────────────────────────────────────────────────────────────┤
│ StatusBar (h-7) · 🟢已连接 · 53个模型 128.4GB · v0.9.0 · 扫描:完成  │
└─────────────────────────────────────────────────────────────────────┘
```

### 布局关键尺寸

| 区域 | 宽度/高度 | 约束 |
|------|----------|------|
| ActivityBar | w-12 (48px) | 固定宽度，不可调整 |
| Sidebar | w-64 (256px) | 可拖拽调整宽度，最小 200px |
| RightPanel | w-96 (384px) | 可关闭/打开，可拖拽调整宽度 |
| BottomPanel | h-36 (144px) | 可拖拽调整高度 |
| CenterArea | flex-1 | 自适应剩余空间 |
| StatusBar | h-7 (28px) | 固定高度 |

---

## 3. 核心组件清单

### 3.1 全局面板（来自 Workbench 框架）

| 组件 | 描述 |
|------|------|
| `TitleBar` | 应用级标题栏，共享组件（非模块独有） |
| `ActivityBar` | 6 图标导航栏，模型(cpu)高亮，模块标识绿色竖线 |
| `StatusBar` | 应用级状态栏，模型统计段：连接状态 + 数量 + 总大小 + 扫描/下载状态 |
| `BottomPanel` | 任务队列面板，Tab 切换（日志/问题/任务队列），模型下载/扫描任务实时进度 |
| `WorkbenchTabBar` | 模块 Tab 栏，模型管理 Tab 绿色顶部边框标识 active |

### 3.2 模块核心组件

| 组件 | 来源 | 关键行为 |
|------|------|---------|
| `SidebarExplorer` | 模型浏览器 | 按 model_type→model_family→文件名 三级树，每节点数量 badge |
| `ScanConfigPanel` | Sidebar 第二 Tab | 扫描路径列表 + 添加路径按钮 + 哈希算法选择 |
| `Toolbar` | 中心区顶部 | 搜索(300ms防抖) + 视图切换(grid/list) + 类型筛选 + 排序 + 扫描(主按钮) + 下载 + 重复检测badge |
| `ImportDropZone` | Toolbar 下方 | dashed 虚线拖拽区，支持格式提示，dragOver 变绿，不支持格式红色闪烁 |
| `ViewModeSwitcher` | 3 段控件 | 本地模型 / CivitAI浏览 / HuggingFace浏览，切换数据源 |
| `BatchOpsBar` | 条件渲染 | ≥1 模型选中时出现，批量移动/删除/更新元数据 |
| `ModelCard` | 网格/列表模式 | 4:3 缩略图 + hover overlay + StatusBadge + 标题 + 版本 + 4项元数据 |
| `CivitAICard` | CivitAI 浏览 | 正方形缩略图 + 标题 + 作者 + 下载量 + 点赞 + 评分 + 标签 chip |
| `ModelDetailPanel` | RightPanel | 预览图 + 示例图 + 版本选择 + 描述 + 触发词 + 属性清单 + 操作按钮 + 标签 |

### 3.3 模态对话框

| 对话框 | 触发方式 | 布局特点 |
|--------|---------|---------|
| `ScannerDialog` | 点击"扫描"按钮 | 多路径输入 + 哈希选项 + 进度条 + 4列统计 + 降级统计 + 实时文件名 |
| `ArchiveDialog` | BatchOpsBar "批量移动" | 4 页流程：确认→进度(7步checklist)→磁盘面板→错误 |
| `RecommendPanel` | 侧面板/模态 | 自由输入 + 能力chip多选 + Top10结果 + 依赖状态注解 |
| `DownloadDialog` | CivitAI卡片"下载" | URL自动填充 + BLAKE3校验 + 8步骤进度 + 3错误变体 + 实时速率 |
| `DependencyGraph` | 详情面板依赖区 | 列表视图(requires/compatible_with/variant_of分组) + 力导向图 |

---

## 4. 视觉风格

### 4.1 色彩体系

| 用途 | 色值 | CSS 变量 |
|------|------|----------|
| **主色** | `#22C55E` (Emerald Green) | `--aigc-primary` |
| 主色 hover | `#16A34A` | `--aigc-primary-hover` |
| 主色 muted bg | `rgba(34,197,94,0.15)` | `--aigc-primary-muted` |
| **最深背景** | `#0B0E14` | `--aigc-background` |
| **卡片背景** | `#11151C` | `--aigc-card` |
| 浮层/对话框 | `#191E28` | `--aigc-elevated` / `--aigc-popover` |
| **Sidebar** | `#0F1218` | `--aigc-sidebar` |
| muted 背景 | `#161B24` | `--aigc-muted` |
| **边框** | `#1E2430` | `--aigc-border` |
| 边框次要 | `#161B24` | `--aigc-border-subtle` |
| 输入框背景 | `#161B24` | `--aigc-input` |
| **前景文字** | `#E2E8F0` | `--aigc-foreground` |
| 次要文字 | `#7C8495` | `--aigc-muted-foreground` |
| 辅助文字 | `#A0A8B8` | `--aigc-subtle-foreground` |
| **Semantic** | | |
| success | `#22C55E` | `--aigc-state-success` |
| warning | `#F59E0B` | `--aigc-state-warning` |
| error | `#EF4444` | `--aigc-state-error` |
| info | `#3B82F6` | `--aigc-state-info` |

### 4.2 圆角体系

| 尺寸 | 值 | 用途 |
|------|-----|------|
| `sm` | 4px | badge / chip / 标签 |
| `md` | 6px | 按钮 / 输入框 / 下拉菜单 |
| `lg` | 8px | 卡片 / 对话框 |
| `xl` | 12px | 大型容器 |

### 4.3 阴影（仅浮动层）

| 级别 | 值 | 用途 |
|------|-----|------|
| `sm` | `0 1px 2px rgba(0,0,0,0.3)` | 下拉菜单 |
| `md` | `0 4px 12px rgba(0,0,0,0.4)` | 卡片 hover |
| `lg` | `0 8px 24px rgba(0,0,0,0.5)` | 对话框 |
| `popover` | `0 8px 30px rgba(0,0,0,0.6)` | Popover |

### 4.4 字体

| 用途 | 字体栈 |
|------|--------|
| UI 正文 | `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` |
| 代码/哈希/路径 | `'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace` |

### 4.5 模型专用色彩语义

| 元素 | 颜色 | 说明 |
|------|------|------|
| Checkpoint 文件夹图标 | `#3B82F6` (info/blue) | Sidebar 树中用于 Checkpoint 类型 |
| LoRA 文件夹图标 | `#F59E0B` (warning/amber) | Sidebar 树中用于 LoRA 类型 |
| VAE 文件夹图标 | `#22C55E` (success/green) | Sidebar 树中用于 VAE 类型 |
| StatusBadge ACTIVE | `#22C55E` (green) | 模型状态正常 |
| StatusBadge MISSING | `#F59E0B` (amber) | 模型文件不存在 |
| 评分星标 | `#22C55E` (primary) | 评分星标填充色 |
| 重复检测 badge | `#F59E0B` (amber) | 告警色 |
| 批量删除按钮 | `#EF4444` (error/red) | 危险操作 |
| CivitAI 评分星标 | `#F59E0B` (amber-400) | CivitAI 卡片评级星标 |

### 4.6 卡片缩略图占位风格

模型卡片在无真实预览图时使用**渐变色占位**，每种模型家族有不同渐变方向：
- SD 1.5: `linear-gradient(135deg, #2a3a1a, #1a2a0f, #3a2a1a, #1f1a0f)`
- SDXL: `linear-gradient(135deg, #1a3a6e, #0d253f, #4a1a6e, #2d1b4e)`
- FLUX: `linear-gradient(135deg, #1a1a3e, #0f0f2e, #3e1a2a, #2e0f1a)`

---

## 5. 五状态设计要求

以下 5 种状态必须在每个数据驱动组件中完整覆盖：

### 5.1 加载中 (Loading)

| 组件 | 表现 |
|------|------|
| ModelGrid | 8 个 Skeleton 卡片（4 列 × 2 行），脉冲动画（animate-pulse），灰色 placeholder 块 |
| CivitAI Grid | 8 个 Skeleton 卡片，结构与本地模型一致 |
| RightPanel | 属性列表每行显示灰色骨架条，预览图为渐变色闪动 placeholder |
| ScannerDialog | ProgressBar indeterminate（无具体百分比时），"正在计算文件数量..." |
| RecommendPanel | 结果区 5 个 Skeleton 行，chip 区不可点击 |
| Sidebar 树 | 节点右侧数量 badge 显示为灰色圆点（加载中） |

### 5.2 空数据 (Empty)

| 组件 | 表现 |
|------|------|
| ModelGrid | 居中空态插图 + "暂无模型" 标题 + "点击扫描或拖拽文件导入" 副标题 + 扫描按钮（CTA） |
| CivitAI Grid | "未找到匹配的模型" + 调整筛选建议 |
| RightPanel | 未选择模型时: "选择一个模型查看详情" + 虚线边框占位 |
| BottomPanel 任务队列 | "暂无进行中的任务" |
| ScannerDialog | "未发现新模型，所选目录无匹配文件" |
| RecommendPanel | "输入关键词或选择能力开始推荐" + 输入框自动聚焦 |

### 5.3 正常态 (Normal)

按照 §3 和 §4 中描述的标准视觉呈现。

### 5.4 错误态 (Error)

| 组件 | 表现 |
|------|------|
| ModelGrid | 错误 banner (红色边框 + error icon + 错误信息 + 重试按钮) + 保留上次成功数据（stale-while-revalidate） |
| CivitAI Grid | API 限流: 黄色 banner "API 限流，请稍后重试" + 手动刷新按钮 |
| ScannerDialog | 进度条变红 + error 图标 + 具体错误信息 + 重试/关闭按钮 |
| DownloadDialog | 3 种错误变体: (1)网络错误—重试按钮 (2)校验失败—重新下载按钮 (3)磁盘满—打开目录按钮 |
| ArchiveDialog ErrorPage | 红色错误页 + ENOSPC/权限不足/中断 原因 + 回滚提示 |
| RightPanel | 详情加载失败: 属性区显示 "加载失败" + 重试按钮 |
| ImportDropZone | 不支持格式: 红色边框闪烁 500ms + Toast "不支持的文件格式: {ext}" |

### 5.5 边界态 (Boundary)

| 场景 | 表现 |
|------|------|
| 模型数量 > 1000 | 启用虚拟滚动（仅渲染可视区域 + 上下各 5 行 buffer），搜索/筛选触发服务端分页 |
| 文件名超长 | Card 标题 1 行 truncate + tooltip 显示完整文件名；列表模式同样 1 行截断 |
| 路径超长 | 最后一级路径 truncate，前面用 ... 省略，hover tooltip 显示完整绝对路径 |
| 预览图加载失败 | <img> onError → 渐变色占位 + image icon（与无预览图一致） |
| 示例图不足 4 张 | 剩余位置显示灰色占位方块 |
| 哈希值显示 | 始终显示前 8 字符 + "..."（如 `a3f2...8b91`），hover tooltip 完整 64 字符 |
| 文件大小 | 自动格式化: < 1KB→B, < 1MB→KB, < 1GB→MB, ≥1GB→GB（保留 2 位小数） |
| 并发操作 | 扫描 + 下载同时进行时，BottomPanel 任务队列按类型分段，互不干扰 |
| 对话框关闭时任务进行中 | 弹出二次确认 "任务进行中，确定关闭？"，确认后后台继续 |

---

## 6. 响应式断点

本应用为桌面端优先（Tauri v2），但需支持窗口缩放。

| 断点 | 宽度 | 布局调整 |
|------|------|---------|
| **Full** | ≥ 1400px | 完整三栏 + RightPanel + BottomPanel，ModelGrid 4 列 |
| **Compact** | 1024–1399px | ModelGrid 3 列，RightPanel 可折叠（默认隐藏，点击卡片侧滑打开） |
| **Narrow** | 800–1023px | ModelGrid 2 列，Sidebar 折叠为图标模式 (w-12)，RightPanel 覆盖模式 |
| **Minimum** | < 800px | 不推荐，显示 "窗口宽度不足，请调整窗口大小" 提示 |

---

## 7. 特殊交互视觉

### 7.1 ImportDropZone 拖放反馈

```
默认态: border-dashed border-2 (border-primary/30) + text-primary
DragOver: border-solid border-2 (border-primary) + bg-primary-muted + scale(1.02) 150ms ease-out
DragLeave: 还原到默认态 150ms ease-in
Drop(成功): bg-primary-muted → 绿色脉冲 (500ms) → 还原默认
Drop(格式不支持): border-error + 红色脉冲 (500ms) → 还原默认 + Toast
```

### 7.2 ModelCard Hover Overlay

```
hover 进入:
  overlay opacity 0→1, 300ms ease-out
  overlay bg: rgba(0,0,0,0.5)
  按钮: translateY(4px→0), opacity 0→1, 200ms ease-out (延迟 50ms)
hover 离开:
  overlay opacity 1→0, 200ms ease-in
  按钮: 同步消失

Overlay 内容:
  - "查看详情" 按钮（bg-primary, fg-primary-foreground, rounded-md, px-3 h-7）
  - 模型版本号（右上角，text-xs, 白色, bg-black/60 rounded）
  - 3 行关键元数据（底部，text-xs, 白色半透明）
```

### 7.3 StatusBadge 动画

| 状态变化 | 动画 |
|---------|------|
| scanned → identified | badge 颜色从 blue→green 渐变 500ms + 脉冲 |
| identified/validated → error | badge 颜色变为 red + 抖动 (shake) 200ms |
| any → archived | 卡片整体 opacity 降低 300ms + shrink 后从列表消失 |

### 7.4 BottomPanel 任务进度

```
进度条: bg-muted 灰色底 + bg-primary 绿色填充 + 平滑过渡 (transition-width 300ms)
状态 icon 动画:
  loader: 持续旋转 (animate-spin)
  check-circle: 出现时 scale(0→1) 弹入 + 绿色闪光 200ms
队列排序: 进行中 → 排队中 → 已完成（按状态分组）
已完成任务: 3s 后 opacity 1→0 淡出 500ms + translateY(-4px) + height→0 collapse
```

### 7.5 多选交互

```
点击 checkbox: 卡片边框变为 primary 色 (1px→2px) + 轻微 float shadow
BatchOpsBar: 从底部滑入 translateY(100%→0) 200ms ease-out
取消全选: BatchOpsBar 滑出 → 卡片边框还原 → checkbox 取消勾选
```

### 7.6 CivitAI Card 交互

```
hover: 缩略图 scale(1.05) 300ms + 卡片 elevation shadow-md
点击: 若本地已有 → 跳转 RightPanel 详情；若未安装 → DownloadDialog 打开
已安装标识: 卡片左上角绿色小圆点 + "已安装" chip
```

### 7.7 对话框进场动画

```
模态对话框:
  overlay: opacity 0→1 200ms
  dialog panel: scale(0.95→1) + opacity 0→1 250ms ease-out

侧面板 (RecommendPanel):
  从右侧 slide-in translateX(100%→0) 300ms ease-out
  overlay: opacity 0→1 200ms (略淡于模态)
```

### 7.8 依赖关系图

```
节点: 圆形，颜色按 model_type 区分 (Checkpoint=blue, LoRA=amber, VAE=green)
边:
  requires: 实线 + 箭头 + #EF4444 红色
  compatible_with: 虚线 + #22C55E 绿色
  variant_of: 点线 + #7C8495 灰色
  recommended_for: 虚线 + 箭头 + #3B82F6 蓝色
自循环检测: 节点外围红色脉冲圆环 + 告警 tooltip
布局: d3-force 力导向，节点可拖拽，hover 高亮该节点和相邻边
```
