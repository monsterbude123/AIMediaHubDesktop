---
layer: fact
---

# 队列平台 — 设计提示词

## 引用的 HTML 文件

| 角色 | 文件 | `<title>` | 用途 |
|------|------|-----------|------|
| 主页面 | `queue-platform.html` | 队列平台 — AIGC Media Hub | 跨模块任务总览（task/model/asset/diagnostic），3 视图模式切换 |

## 页面描述

通用队列平台页，统一展示 4 个模块（task / model / asset / diagnostic）的任务。用户通过 ActivityBar 进入，左侧 Sidebar 按状态分类导航，中央 TabBar 可打开多个模块视图。支持 3 种视图模式（grouped/switcher/mixed）在单一界面内切换。核心操作：查看任务进度、批量管理、单击查看详情（右侧面板）。

## 布局骨架

```
┌──────────────────────────────────────────────────────────────┐
│ TitleBar: Logo | "AIGC Media Hub" | 全局搜索框                 │
├──────┬─────────┬──────────────────────────────────┬──────────┤
│Act-  │ Sidebar │ TabBar: 打开的任务标签页             │          │
│ivity │ (w-64)  ├──────────────────────────────────┤  Right   │
│Bar   │ 任务分类 │ Toolbar: 搜索 + 类型分段控件 +        │  Panel   │
│(w-12)│ 进行中 3 │ 状态过滤 Pills + 批量操作按钮          │  (w-96)  │
│      │ 排队中 5 ├──────────────────────────────────┤ 任务详情 │
│      │ 已完成127│ TaskList (flex-1, scroll):        │ 预览图   │
│      │ 失败 2  │ ┌─ [sticky] 进行中 (3) ─┐        │ 属性     │
│      │ 已暂停 1 │ │ ▼ TaskCard ×3(缩略图+进度条)│     │ Prompt   │
│      │ ─────── │ ├─ [sticky] 排队中 (5) ─┐        │ 参数Tags │
│      │ 全部138 │ │ ▼ TaskCard ×5(序号badge)│       │ 时间     │
│      │ 统计+  │ ├─ [sticky] 已完成 (12) ─┐       │ SVG环形  │
│      │ 迷你柱  │ │ ▼ TaskCard ×4(绿色对勾)  │       │ 进度图   │
│      │         │ ├─ [sticky] 失败 (2) ──┐        │ 任务日志 │
│      │         │ │ ▼ TaskCard ×2(重试按钮)   │       │          │
│      │         │ └──────────────────────┘        │          │
├──────┴─────────┴──────────────────────────────────┴──────────┤
│ StatusBar: "GPU 78% · VRAM 2.3GB/8GB" · 视图切换器            │
└──────────────────────────────────────────────────────────────┘
```

## 核心组件清单

| 组件 | 职责 | 关键特征 |
|------|------|---------|
| `ActivityBar` | 全局导航，6 图标 | list-checks 激活态：左侧绿色竖线 + 绿色背景 + 蓝色计数 badge "3" |
| `QueueSidebar` | 状态分类 + 统计 | 5 分类（进行中/排队中/已完成/失败/已暂停），每项含计数 badge；底部 7 天迷你柱状图 + 今日完成/成功率/平均耗时 |
| `TabBar` | 多模块标签页 | 支持同时打开 task/model/asset/diagnostic 标签，激活态顶部绿色横线 |
| `QueueToolbar` | 过滤与控制 | 搜索框 + 类型分段控件（全部/普通任务/AIGC任务）+ 状态过滤 Pills + 批量暂停 + 清空已完成 |
| `StickySectionHeader` | 分区标题 | 粘性定位，含展开/折叠箭头 + 计数 badge；颜色按状态：运行蓝/排队灰/已完成绿/失败红 |
| `TaskCard` | 单任务行 | 4 变体：运行中（缩略图+进度条+取消/暂停）、排队中（序号badge 1~5，简化版）、已完成（绿色对勾）、失败（红色错误描述+重试按钮） |
| `RightPanel` | 任务详情 | 预览图区 + 6 属性行 + Prompt 原文 + 参数 Tags + 时间线 + SVG 环形进度图 + 任务日志 6 行 |
| `StatusBar` | 底部状态 | GPU/VRAM 信息 + 视图模式切换器（grouped/switcher/mixed） |
| `ModuleViewSwitcher` | 3 视图切换 | grouped（按module分组）/ switcher（单module切换器）/ mixed（全量平铺+module tag列） |
| `ModuleTag` | module 标识 | 📋 task 蓝 / 📦 model 紫 / 📁 asset 绿 / 🔍 diagnostic 橙 |

## 视觉风格

- **主题**：暗色主题（Dark Mode）
- **主色**：#22C55E（Emerald Green）
- **背景层级**：background #0B0E14 → card #11151C → elevated #191E28
- **字体**：Inter（UI）、JetBrains Mono（等宽/时间/日志）
- **圆角**：sm 4px / md 6px / lg 8px / xl 12px
- **状态色**：info #3B82F6 / success #22C55E / warning #F59E0B / error #EF4444
- **进度条**：高 6px，圆角，非AIGC任务用 #3B82F6，AIGC任务用 #22C55E
- **卡片间距**：border-bottom 1px subtle，行高约 56-64px
- **sticky header**：z-10，背景 #161B24

## 5 状态要求

### 1. 加载中（Loading）
- SSE 连接建立中，列表区域显示 Skeleton 骨架屏（4-6 行卡片占位，含缩略图方框 + 文本行 + 进度条骨架）
- Toolbar 按钮 disabled，搜索框 placeholder 闪烁

### 2. 空数据（Empty）
- 无任何任务时：中央空态插图（inbox 图标）+ "暂无任务" 文案 + "创建第一个任务" 引导按钮
- 某状态分类为空时：sticky header 正常显示（计数 0），下方显示 "此分类暂无任务" 提示行
- 搜索/过滤无结果时："未找到匹配任务" + "清除筛选" 链接

### 3. 正常态（Default — 虚拟滚动）
- 大量任务（100+ 条）时启用 react-virtuoso 虚拟滚动，≥ 55 FPS
- Sticky section header 在滚动时固定到顶部，下一个 header 推走前一个
- 批量操作时列表项进入 loading 态（半透明 + spinner）

### 4. 错误态（Error）
- SSE 断连：顶部显示 SseReconnectBanner（warn 黄色背景），含倒计时 + 手动重连按钮
- 单任务操作失败：卡片行短暂闪烁红色，Toast 提示 "操作失败：{reason}"
- 批量操作部分失败：Toast 列出失败项 + "重试失败项" 按钮
- 后端 5xx：列表区域显示错误插图 + "服务暂时不可用" + "重试"按钮

### 5. 边界态（Boundary）
- 任务列表高度不足一屏时无虚拟滚动，普通渲染
- 单任务标题超长时 truncate（max-width + ellipsis）
- RightPanel 内容溢出时独立滚动，不撑开页面
- 同时打开 10+ 任务详情 → 不崩溃，右侧面板保持单任务展示
- 模块下载任务：卡片额外显示速度 + ETA 列
- 诊断任务：卡片额外显示 Level + Source 列

## 响应式断点

| 断点 | 宽度 | 布局变化 |
|------|------|---------|
| Desktop (默认) | ≥ 1280px | 完整三栏：ActivityBar(48px) + Sidebar(256px) + Content + RightPanel(384px) |
| Compact | 1024-1279px | RightPanel 折叠为抽屉（点击任务卡片滑出），Content 占满剩余空间 |
| Narrow | 800-1023px | Sidebar 折叠为图标栏（仅显示分类图标+计数），hover 展开浮层 |
| Mobile | < 800px | 单栏，列表全宽，Sidebar/RightPanel 均为底部 Sheet 弹出 |

## 特殊交互视觉

- **选中任务卡片**：左侧 2px 绿色边框 + 浅绿背景（primary-muted），同时 RightPanel 更新详情
- **任务状态实时更新**：SSE 推送后，卡片行平滑过渡（进度条动画 300ms ease，状态 icon transition）
- **进度环形图**：SVG stroke-dashoffset 动画（500ms ease-out），中心数字随进度变化
- **批量操作确认**：清除已完成 → 弹出 confirm dialog（"确认清除 127 条已完成任务？此操作不可撤销"）
- **任务拖拽排序**（future）：排队中卡片可拖拽调整优先级，视觉反馈为半透明拖拽镜像 + 插入位置指示线
- **module tag 视觉**：📋 task 蓝底白字 / 📦 model 紫底白字 / 📁 asset 绿底白字 / 🔍 diagnostic 橙底白字，圆角 pill
- **AIGC 任务蓝色计数 badge**：类型分段控件中 AIGC 选项右上角显示计数（如 "3"），与 ActivityBar badge 呼应
