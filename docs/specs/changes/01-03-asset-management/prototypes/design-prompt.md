---
layer: fact
---

# 资产管理 — 设计提示词

> **视觉源**: [`aigc-desktop-ui.design/pages/assets.html`](../../../../../aigc-desktop-ui.design/pages/assets.html)（标题: 资产管理 — AIGC Media Hub）+ `lightbox.html` / `mount-dialog.html` / `dedup-wizard.html` / `scan-progress.html`（同目录）
> 源: `aigc-desktop-ui.design/pages/assets.html`（视觉规范）、`docs/standards/module-integration.md`（接入标准）
> 作用域: 资产管理全页面 — AppShell 七区域布局 + Lightbox 全屏 + 扫描/去重/批量操作对话框

## 引用的 HTML 文件

| 角色 | 文件 | `<title>` | 用途 |
|------|------|-----------|------|
| 主页面 | `assets.html` | 资产管理 — AIGC Media Hub | 资产画廊 — 网格/列表/树形浏览 + 搜索/筛选/批量操作 + 详情抽屉 |
| 辅助 | `lightbox.html` | 全屏预览 — AIGC Media Hub | Lightbox 全屏查看器 — 图像/视频/3D 预览，键盘快捷键 |
| 辅助 | `mount-dialog.html` | 挂载点编辑 — AIGC Media Hub | 挂载点新增/编辑对话框 — 路径选择、标签配置、扫描策略 |
| 辅助 | `dedup-wizard.html` | 去重向导 — AIGC Media Hub | 重复检测向导 — hash 匹配组、保留策略、批量删除确认 |
| 辅助 | `scan-progress.html` | 扫描进度 — AIGC Media Hub | 扫描进度模态 — 当前文件/总数/SSE 实时进度/取消按钮 |
| 辅助 | `recommend-panel.html` | 智能推荐 — AIGC Media Hub | RightPanel 智能推荐 — 基于标签/历史的相似资产卡片 |

---

## 页面描述

- **页面名称**: 资产管理
- **页面目标**: 提供资产画廊浏览、搜索筛选、目录树导航、属性查看、Lightbox 全屏预览、批量操作、扫描入库、挂载点管理、去重等全功能资产管理界面
- **所属模块**: `01-03-asset-management`（A 级接入，见 `module-integration.md` §5）
- **ModuleDef 注册**: `id: "assets"`, `icon: "FolderOpen"`, `order: 10`
- **响应式基线**: Tauri 窗口 ≥ 1024px → 主流程走 `md+` 路径；`xs/sm` 为 web 兜底（`module-integration.md` §7.1）

---

## 布局骨架

页面采用经典 IDE 七区域 AppShell 布局：

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ TitleBar (h-11)  ┌──────────── Logo + 全局搜索 ────────────────────────────┐│
│ bg-card          │                                                        ││
├────────┬─────────┼────────┬───────────────────────────────────┬────────────┼┤
│Activity│ Sidebar │CenterArea (flex-1)                         │RightPanel  ││
│Bar     │ (w-64)  │┌──────────────────────────────────────────┐│(w-96)      ││
│(w-12)  │         ││ WorkbenchTabBar (h-9, bg-muted)         ││bg-card     ││
│bg-card │bg-sidebar││ [资产管理▾] [AI 生成] ...               ││border-l    ││
│border-r│border-r │├──────────────────────────────────────────┤│            ││
│        │         ││ AssetsToolbar (h-10, bg-card, border-b)  ││┌────────┐  ││
│ 📁     │┌───────┐││ 🔍搜索  grid⊞list  排序  🔽  筛选  扫描 │││ 预览区  │  ││
│ ✨     ││资源浏览││├──────────────────────────────────────────┤││ 16:9    │  ││
│ 📋     ││器 Tab  │││ GalleryArea (flex-1, overflow-y-auto)   ││└────────┘  ││
│ 🏷️     ││       │││ bg-background  p-3                      ││            ││
│ ⚙️     ││目录树  │││                                          ││ 属性列表   ││
│        ││  ├D:\ │││ ┌─────┬─────┬─────┬─────┬─────┐         ││ label w-20 ││
│        ││  │项目A│││ │     │     │     │     │     │         ││ value      ││
│        ││  │ 风景│││ │  🖼️  │  🖼️  │  🖼️  │  🖼️  │  🖼️  │         ││            ││
│        ││  │ 人物│││ │      │      │      │      │      │         ││ ── 标签 ── ││
│        ││  │下载 │││ ├─────┼─────┼─────┼─────┼─────┤         ││ 风景 自然  ││
│        ││  └E:\ │││ │     │     │     │     │     │         ││ 夕阳  4K   ││
│        │├───────┤││ └─────┴─────┴─────┴─────┴─────┘         ││            ││
│        ││筛选器Tab││└──────────────────────────────────────────┘│            ││
│        ││ 类型  ││                                              │            ││
│        ││ 重复  ││                                              │            ││
│        ││ 评级  ││                                              │            ││
│        ││ 日期  ││                                              │            ││
│        ││ 标签  ││                                              │            ││
│        │└───────┘│                                              │            ││
├────────┴─────────┴───────────────────────────────────────────┴────────────┼┤
│ BottomPanel (h-36, bg-card, border-t)                                     ││
│ ┌─ 日志 ──┬── 终端 ──┬── 输出 ──┐                                        ││
│ │ 14:32 [INFO] 扫描完成 ...      │                                        ││
│ │ 14:31 [SCAN] 正在扫描 ...      │                                        ││
├────────────────────────────────────────────────────────────────────────────┤
│ StatusBar (h-7, bg-card, border-t)  ● 已连接 · 18个资产 · v0.9.0         │
└────────────────────────────────────────────────────────────────────────────┘
```

### 区域职责与尺寸

| 区域 | 尺寸 | 背景 | 职责 |
|------|------|------|------|
| **TitleBar** | h-11 (44px) | `bg-card` | 窗口拖拽区 + Logo + 全局搜索入口 |
| **ActivityBar** | w-12 (48px) | `bg-card` | 垂直图标导航，活跃项左侧 `border-l-[3px] border-primary` 绿色竖线 + `bg-primary-muted` |
| **Sidebar** | w-64 (256px) | `bg-sidebar` | 双 Tab（资源浏览器/筛选器），树状目录 + 筛选面板 |
| **CenterArea** | flex-1 | — | WorkbenchTabBar + AssetsToolbar + GalleryArea（网格/列表画廊） |
| **RightPanel** | w-96 (384px) | `bg-card` | 属性面板：预览大图 + 属性列表（9项）+ 标签 chips |
| **BottomPanel** | h-36 (144px) | `bg-card` | 可折叠底部面板，日志/终端/输出三 Tab |
| **StatusBar** | h-7 (28px) | `bg-card` | 连接指示灯 + 资产统计 + 版本号 |

---

## 核心组件清单（含变体与状态）

### 1. TitleBar

| 属性 | 值 |
|------|-----|
| 容器 | `h-11 flex items-center px-4 gap-3 border-b border-border bg-card` |
| Logo 区 | Layers 图标（`text-primary`）+ "AIGC Media Hub"（`text-sm font-semibold`） |
| 搜索框 | `bg-input` + `border border-border` + Search 图标（`text-muted-foreground`） + placeholder "搜索..." |
| 变体 | 无。始终显示 |

### 2. ActivityBar

| 属性 | 值 |
|------|-----|
| 容器 | `w-12 flex flex-col items-center py-2 gap-1 border-r border-border bg-card` |
| 活跃态 | 左侧 3px primary 竖线 + 图标容器 `bg-primary-muted` + 图标 `text-primary` |
| 非活跃态 | 图标 `text-muted-foreground`，hover `bg-accent` |
| 图标列表 | FolderGrid(资产) / WandSparkles(AI生成) / ListChecks(任务) / Tags(标签) / Settings(设置) |
| 变体 | 活跃 / 非活跃 / hover |

### 3. Sidebar

| 属性 | 值 |
|------|-----|
| 容器 | `w-64 flex flex-col border-r border-border bg-sidebar` |
| 标题行 | `h-9 flex items-center px-3 border-b border-border` + `text-xs font-semibold tracking-wide text-foreground` |
| Tab 切换 | `h-7 flex border-b border-border`，活跃 Tab `border-b-2 border-primary text-foreground`，非活跃 `text-muted-foreground` |

#### 3a. DirectoryTree（资源浏览器 Tab）

| 属性 | 值 |
|------|-----|
| 容器 | `flex-1 overflow-y-auto py-1` |
| 展开节点 | `chevron-down` + `folder-open`（`text-primary`） + 名称（`text-foreground`） |
| 折叠节点 | `chevron-right` + `folder`（`text-muted-foreground`） + 名称（`text-subtle-foreground`） |
| 活跃节点 | `bg-accent text-foreground rounded-sm mx-1` |
| 缩进层级 | 一级 `px-2`，二级 `pl-6`，三级 `px-10` |
| 文件计数 badge | `text-[10px] text-muted-foreground`，叶子节点右侧 |
| 右键菜单 | 扫描此目录 / 属性 / 删除挂载点（非默认） |
| 变体 | 展开/折叠/活跃/非活跃/空目录/挂载点失效（灰色+warning） |

#### 3b. FilterPanel（筛选器 Tab）

| 属性 | 值 |
|------|-----|
| 文件类型 | checkbox × 5（图片/视频/音频/3D/文档），每项含计数 badge |
| 显示重复 | checkbox + 分组数 `(N)` |
| 评级 | 1-5 星标 toggle |
| 日期 | 快捷选择：今天/本周/本月/今年 |
| 标签 | 彩色圆点 badge 列表，可多选 |
| 变体 | 有结果 / 无结果（checkbox disabled 或显示 0 计数） |

### 4. WorkbenchTabBar

| 属性 | 值 |
|------|-----|
| 容器 | `h-9 flex items-end border-b border-border bg-muted` |
| 活跃 Tab | `bg-background border-b-2 border-primary text-foreground -mb-px` |
| 非活跃 Tab | `text-muted-foreground`，hover `text-foreground` |
| Tab 内容 | Lucide 图标（14px）+ 文字（`text-xs`），`px-3 h-full` |
| 变体 | 活跃 / 非活跃 / hover |

### 5. AssetsToolbar

| 属性 | 值 |
|------|-----|
| 容器 | `h-10 flex items-center px-3 gap-2 border-b border-border bg-card` |
| 搜索框 | `w-64 h-7`，`bg-input border border-border rounded-md`，内含 Search 图标 + placeholder |
| 视图切换 | `flex rounded-md overflow-hidden border border-border`，grid `bg-primary-muted` + list `text-muted-foreground` |
| 排序按钮 | `h-7 px-2 rounded-md border border-border text-xs` + chevron 方向图标 |
| 筛选按钮 | `w-7 h-7 border border-border rounded-md` Filter 图标 |
| 扫描按钮 | `h-7 px-3 rounded-md bg-primary text-primary-foreground text-xs font-medium` ScanSearch 图标 + "扫描" |
| 禁用态 | 无挂载点 → 扫描 disabled + tooltip "请先添加挂载点"；扫描中 → spinner + "扫描中..." |
| 变体 | 正常 / 扫描中 / 无挂载点（扫描禁用） |

### 6. AssetCardGrid

| 属性 | 值 |
|------|-----|
| 容器 | `grid grid-cols-5 gap-2`（GalleryArea `p-3`） |
| 响应式 | xl≥1280: 5列, lg 1024-1279: 4列, md 768-1023: 3列, sm<768: 2列 |

### 7. AssetCard

| 属性 | 值 |
|------|-----|
| 容器 | `rounded-md overflow-hidden border cursor-pointer` |
| 默认态 | `border-card bg-card` |
| 选中态 | `border-primary bg-elevated ring-1 ring-primary` |
| 缩略图区 | `aspect-square flex items-center justify-center` |
| 类型底色 | image=`rgba(34,197,94,0.12)`, video=`rgba(168,85,247,0.12)`, audio=`rgba(245,158,11,0.12)`, 3D=`rgba(239,68,68,0.12)`, other=`rgba(59,130,246,0.12)` |
| 占位图标 | image=`Image`, video=`Video`, audio=`Music`, 3D=`Box`, other=`FileImage`（`w-8 h-8 text-muted-foreground`） |
| 信息区 | `px-2 py-1.5`：文件名 `text-xs truncate text-foreground` + 大小 `text-[10px] text-muted-foreground` |
| hover overlay | `absolute inset-0 bg-black/40 opacity-0 hover:opacity-100 transition-opacity`，居中排列 4 按钮（Star/Eye/Trash2/Copy），`w-8 h-8 rounded-full bg-black/60 text-white hover:bg-primary` |
| AIGC 徽标 | `absolute top-1.5 right-1.5 bg-primary/20 text-primary text-[9px] px-1.5 py-0.5 rounded-full` |
| 类型 badge | `absolute top-1.5 left-1.5` 按类型 icon（`w-4 h-4`） |
| 批量模式复选框 | `absolute top-1 left-1 w-5 h-5 rounded border-2`，选中 `bg-primary border-primary` |
| 变体 | 默认 / 选中 / hover / 批量模式 / AIGC / 非AIGC / 缩略图加载失败（显示占位图标） |

### 8. AssetListRow（列表视图）

| 属性 | 值 |
|------|-----|
| 容器 | 行高 ≤ 40px（`module-integration.md` §7.2），`border-b border-border hover:bg-accent` |
| 列 | 缩略图 40×40 / 文件名（truncate） / 类型 / 大小 / 修改日期 / 收藏 ★ / 操作 |
| 变体 | 默认 / hover / 选中（同网格选中态配色） |

### 9. Lightbox（全屏预览）

| 属性 | 值 |
|------|-----|
| 遮罩 | `fixed inset-0 z-100 bg-background/95 backdrop-blur-sm` |
| 入场动画 | `animate-in fade-in zoom-in-95 duration-200` |
| 退出动画 | `animate-out fade-out zoom-out-95 duration-150` |
| 左侧预览区 | `flex-1 flex items-center justify-center bg-black/50` |
| 关闭按钮 | `absolute top-4 right-4 w-8 h-8 rounded-full bg-black/60 hover:bg-black/80 text-white` |
| 右侧面板 | `w-80 bg-card border-l border-border` — MetadataSidebar |
| 媒体渲染 | 图片 `object-contain`+滚轮缩放(0.5x-3x)+拖拽平移 / 视频 HTML5 controls / 音频 波形+播放条 / 文本 monospace 只读 |
| 变体 | 图片/视频/音频/文本 四种媒体模式 / 加载中（spinner） / 加载失败（占位+错误提示） / 非AIGC资产（AIGC区显示"暂无AIGC参数"） |

### 10. MetadataSidebar（Lightbox 内属性面板）

| 属性 | 值 |
|------|-----|
| 分区标题 | `text-xs font-semibold text-muted-foreground uppercase tracking-wider px-4 pt-4 pb-2` |
| 属性行 | `flex px-4 py-1.5`，label `w-24 text-[11px] text-muted-foreground` + value `text-xs text-foreground` |
| SHA256 | 前12位截断 + `📋` Copy 按钮 |
| Workflow JSON | 可折叠展开，`font-mono`，`max-h-48 overflow-y-auto` |
| Prompt | 多行，`max-h-24 overflow-y-auto` |
| 参数网格 | `grid grid-cols-2 gap-2`（Steps/Sampler/CFG/Seed） |
| 分区 | 技术元数据区（文件名/尺寸/大小/格式/SHA256/修改日期/时长/编码/分辨率/FPS/采样率/比特率）+ AIGC 参数区（source/模型/Prompt/Negative/Steps/Sampler/CFG/Seed/Workflow JSON） |
| 加载态 | 骨架条（`h-4 w-24 bg-muted rounded animate-pulse`） |
| 空态（非AIGC） | "暂无 AIGC 参数" |

### 11. RightPanel（主界面属性面板）

| 属性 | 值 |
|------|-----|
| 容器 | `w-96 flex flex-col border-l border-border bg-card` |
| 标题行 | `h-9 flex items-center px-3 border-b border-border` + `text-xs font-semibold text-foreground` |
| 预览区 | `p-3`，`h-40 rounded-md bg-muted`，居中显示占位图 + 文件名 |
| 属性列表 | `divide-y divide-border overflow-y-auto` |
| 属性行 | `flex items-start px-3 py-2 gap-2`，label `w-20 text-[11px] text-muted-foreground` + value `text-xs text-foreground` |
| 标签区 | `px-3 py-3 border-t border-border`，标题 `text-[11px] font-medium text-muted-foreground`，chips `flex flex-wrap gap-1.5` |
| 标签 chip | `bg-primary-muted text-primary rounded-full text-[10px] px-1.5 py-0.5` |
| 属性项 (9) | 文件名 / 类型 / 尺寸 / 文件大小 / 创建时间 / 修改时间 / 路径 / AIGC 引擎 / 生成参数 |
| 变体 | 有选中资产 / 无选中（显示引导"选择一个资产查看详情"） / 加载中（骨架屏） |

### 12. BatchToolbar（批量操作栏）

| 属性 | 值 |
|------|-----|
| 显示条件 | `gallery.batchMode === true` |
| 容器 | `sticky bottom-0 z-50 bg-card border-t border-border h-12 px-4 flex items-center gap-3` |
| 进入动画 | `slide-in-from-bottom duration-200` |
| 内容 | "已选 N 个资产" 计数 + 全选 + 删除（disabled 当 N=0） + 取消 |
| 变体 | 有选中（删除 enabled）/ 无选中（删除 disabled） |

### 13. ScanProgressDialog（扫描进度对话框）

| 属性 | 值 |
|------|-----|
| 遮罩 | `fixed inset-0 z-50 bg-black/60` |
| 对话框 | `w-96 bg-card border border-border rounded-lg shadow-popover p-6` |
| 进度条 | `w-full h-2 bg-muted rounded-full overflow-hidden`，填充 `h-full bg-primary transition-all duration-300 ease-out` |
| 信息 | 当前文件路径（`text-xs text-muted-foreground truncate`）+ 计数行（`flex justify-between text-xs`） |
| 按钮 | 停止（取消任务） |
| 变体 | 进行中 / 完成（自动关闭） / 错误（显示错误信息不关闭） |

### 14. DedupWizard（去重向导）

| 属性 | 值 |
|------|-----|
| Step 1 Preview | 重复组展示 + 策略 radio（keep_newest/keep_oldest/keep_all）+ 实时显示删除数+释放空间 |
| Step 2 Confirm | 待删除列表（缩略图+文件名+路径），跨盘重复 `bg-red-400/10 text-red-400` badge |
| Step 3 Result | 成功数/失败数/跳过数/释放字节/警告计数 |
| 变体 | Step 1 / Step 2 / Step 3 / 无重复资产（空态） |

### 15. MountDialog（挂载点编辑对话框）

| 属性 | 值 |
|------|-----|
| 输入框 | `w-full h-9 px-3 bg-input border border-border rounded-md text-sm` |
| 校验错误 | `border-red-500 text-red-400` + 错误提示 `text-xs text-red-400 mt-1` |
| 浏览按钮 | `h-9 px-3 border border-border rounded-md text-xs hover:bg-accent` |
| 变体 | 添加模式 / 编辑模式 / 校验错误 |

### 16. ConfirmDialog（通用确认对话框）

| 属性 | 值 |
|------|-----|
| 容器 | 居中模态，`bg-card border border-border rounded-lg shadow-popover` |
| 内容 | AlertTriangle 图标 + 警告文案 + 取消/确认按钮 |
| 确认变体 | 删除确认（危险，确认按钮 `bg-red-500`）/ 去重确认 / 扫描放弃确认 |

### 17. ContextMenu（右键菜单）

| 属性 | 值 |
|------|-----|
| 容器 | `bg-popover border border-border rounded-md shadow-popover py-1 min-w-[160px]` |
| 菜单项 | `px-3 py-1.5 text-xs hover:bg-accent cursor-pointer flex items-center gap-2` |
| 分隔线 | `border-t border-border my-1` |
| 危险操作 | `text-red-400 hover:bg-red-400/10` |

### 18. StatusBar

| 属性 | 值 |
|------|-----|
| 容器 | `h-7 flex items-center px-3 gap-4 border-t border-border bg-card text-[11px]` |
| 连接灯 | `w-1.5 h-1.5 rounded-full`：绿色=已连接 / 黄色=部分连接 / 红色=断开 / 灰色=离线 |
| 信息 | "N 个资产 · 图片:X 视频:Y 音频:Z" |
| 变体 | 已连接 / 挂载点失效（连接灯红） / 网络断开（连接灯灰+所有写操作 disabled） |

### 19. BottomPanel

| 属性 | 值 |
|------|-----|
| 容器 | `h-36 flex flex-col border-t border-border bg-card` |
| Tab 行 | `h-7 flex items-end border-b border-border px-2`，活跃 `border-b-2 border-primary text-foreground`，非活跃 `text-muted-foreground` |
| 日志内容 | `flex-1 overflow-y-auto px-3 py-1.5 font-mono text-[11px] bg-background` |
| 日志格式 | 时间（`text-muted-foreground`）+ 级别（`[INFO]`=success/`[WARN]`=warning/`[ERROR]`=error/`[SCAN]`=info）+ 消息（`text-subtle-foreground`） |
| 变体 | 日志 Tab / 终端 Tab / 输出 Tab |

---

## 设计体系

### 色彩变量（全局 CSS）

| Token | 色值 | Tailwind 映射 | 用途 |
|-------|------|-------------|------|
| `--aigc-primary` | `#22C55E` | `primary` | 主色（Emerald Green），选中态、CTA、活跃指示器 |
| `--aigc-primary-hover` | `#16A34A` | — | hover 加深 |
| `--aigc-primary-muted` | `rgba(34,197,94,0.15)` | `primary-muted` | 标签 chip 底、active 图标底 |
| `--aigc-background` | `#0B0E14` | `background` | 主画布底（最深） |
| `--aigc-foreground` | `#E2E8F0` | `foreground` | 主文字 |
| `--aigc-card` | `#11151C` | `card` | 面板/卡片底（1 级抬升） |
| `--aigc-elevated` | `#191E28` | — | 选中卡片底（2 级抬升） |
| `--aigc-sidebar` | `#0F1218` | `sidebar` | 侧边栏底 |
| `--aigc-accent` | `#1A2030` | `accent` | hover/active 项背景 |
| `--aigc-muted` | `#161B24` | `muted` | 输入框底、TabBar 底 |
| `--aigc-muted-foreground` | `#7C8495` | `muted-foreground` | 次级文字 |
| `--aigc-subtle-foreground` | `#A0A8B8` | — | 三级文字 |
| `--aigc-border` | `#1E2430` | `border` | 面板分隔线 |
| `--aigc-border-subtle` | `#161B24` | — | 微分隔 |
| `--aigc-input` | `#161B24` | `input` | 输入框底 |
| `--aigc-state-success` | `#22C55E` | — | 连接灯、日志 INFO |
| `--aigc-state-warning` | `#F59E0B` | — | 日志 WARN |
| `--aigc-state-error` | `#EF4444` | — | 危险操作文字、错误态 |
| `--aigc-state-info` | `#3B82F6` | — | 日志 SCAN |

### 字体

| Token | 字体栈 | Tailwind 映射 |
|-------|--------|-------------|
| `--aigc-font-sans` | `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` | `font-sans` |
| `--aigc-font-mono` | `'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace` | `font-mono` |

### 字号规范

| 用途 | 字号 | Tailwind |
|------|------|----------|
| 面板标题 | 12px | `text-xs` |
| 卡片文件名 | 12px | `text-xs` |
| 属性 label | 11px | `text-[11px]` |
| 属性 value | 12px | `text-xs` |
| 卡片元数据 | 10px | `text-[10px]` |
| 日志 | 11px | `text-[11px]` |
| AIGC 徽标 | 9px | `text-[9px]` |
| 标签 chip | 10px | `text-[10px]` |
| StatusBar | 11px | `text-[11px]` |

### 圆角

| Token | 值 | 用途 |
|-------|-----|------|
| `--aigc-radius-sm` | 4px | 复选框、状态灯 |
| `--aigc-radius-md` | 6px | 按钮、输入框、卡片 |
| `--aigc-radius-lg` | 8px | 对话框 |
| `--aigc-radius-xl` | 12px | — |

### 间距（8px 基础网格）

| 场景 | 值 | Tailwind |
|------|-----|----------|
| 卡片间距 | 8px | `gap-2` |
| 画廊 padding | 12px | `p-3` |
| 工具栏按钮 | 32×32px | `w-8 h-8` / `h-7` 行 |
| 工具栏间距 | 4px | `gap-1` |
| 属性行 padding | 8px 12px | `py-2 px-3` |
| Sidebar 节点 | 4px 8px | `py-1 px-2` |

### 阴影（仅浮动层使用）

| Token | 用途 |
|-------|------|
| `--aigc-shadow-sm` | — |
| `--aigc-shadow-md` | Lightbox 遮罩、对话框 |
| `--aigc-shadow-lg` | — |
| `--aigc-shadow-popover` | 右键菜单、下拉面板 |

> 卡片/面板不使用阴影，通过边框 `border-border` 区分层级。

---

## 交互状态覆盖

### 加载态

| 场景 | 表现 |
|------|------|
| 画廊首次加载 | 12 个骨架卡片（`aspect-square animate-pulse` + 底部 `h-3 w-20 bg-muted rounded` 模拟标题） |
| Lightbox 加载 | 左侧预览区居中 Spinner（`animate-spin`） + "加载中..." |
| RightPanel 加载 | 属性列表每行骨架条（`h-4 w-24 bg-muted rounded animate-pulse`） |
| 扫描进行中 | 进度对话框（进度条 + 实时文件路径 + 已入库/跳过/错误计数） |

### 空状态（9 种全覆盖）

| # | 场景 | 图标 | 文案 | CTA |
|---|------|------|------|-----|
| 1 | 首次使用（无挂载点） | `FolderOpen` 64px | "暂无资产，请先添加存储目录" | "添加挂载点" primary 按钮 |
| 2 | 有挂载点未扫描 | `ScanSearch` 64px | "目录已添加，点击扫描开始索引资产" | "扫描" primary 按钮 |
| 3 | 搜索无结果 | `SearchX` 64px | "未找到与'{keyword}'匹配的资产" | "清除搜索" 链接 |
| 4 | 筛选无结果 | `FilterX` 64px | "当前筛选条件下无匹配资产" | "清除筛选" 链接 |
| 5 | 扫描中 | Spinner | "正在扫描目录..." | 进度对话框 |
| 6 | 扫描完成零资产 | `Inbox` 64px | "扫描完成，目录中未发现支持的媒体文件" | "更改目录" 链接 |
| 7 | 目录为空 | `FolderOpen` 64px | "'{dirName}'中没有文件" | "扫描其他目录" 链接 |

> 所有空状态居中显示于 GalleryArea，图标 `w-12 h-12 text-muted-foreground`，文案 `text-sm text-muted-foreground mt-2`

### 错误态

| 场景 | 表现 |
|------|------|
| 数据加载失败 | GalleryArea `AlertTriangle` 64px + "加载失败：{错误信息}" + "重试" 按钮 |
| 缩略图加载失败 | 资产卡片显示按类型区分的占位图标（Image/Video/Music/Box 等） |
| 挂载点路径失效 | StatusBar 连接灯变红 + toast "挂载点'{name}'不可访问"，卡片灰色+Warning 图标 |
| 网络断开 | StatusBar 连接灯变灰 + 所有写操作按钮 disabled + toast |

### 边界态

| 场景 | 表现 |
|------|------|
| 超长文件名（>100 字符） | 卡片内 `truncate` + `title` 属性；属性面板 `break-all` 换行 |
| 资产数 > 10000 | 虚拟滚动 + 后端分页 100 条/页 |
| 极端缩略图（1×1 或 10000×10000） | 服务端限制 4-4096px 等比缩放 |
| 搜索 debounce | 300ms，快速输入不触发多次请求 |
| 批量选择 500+ | 全选走后端批量查询，非前端遍历 |

### 键盘快捷键（全局）

| 快捷键 | 作用域 | 行为 |
|--------|--------|------|
| `Ctrl+K` | 全局 | 聚焦搜索框 |
| `Ctrl+A` | 批量模式 | 全选 |
| `Escape` | 批量模式 | 退出批量选择 |
| `Tab` | 画廊 | 卡片间移动焦点 |
| `Enter` | 画廊 | 打开 Lightbox |
| `Space` | 批量模式 | 切换选中 |
| `←` `→` | Lightbox | 上一张/下一张 |
| `Home` `End` | Lightbox | 第一张/最后一张 |
| `Space` | Lightbox | 视频/音频播放暂停 |
| `F` | Lightbox | 收藏切换 |
| `Delete` | Lightbox | 删除（需确认） |
| `Esc` | Lightbox | 关闭 |

### 响应式断点

| 断点 | 宽度 | 布局变化 |
|------|------|---------|
| **xl** | ≥1280px | 全布局：ActivityBar + Sidebar(w-64) + Center(grid-cols-5) + RightPanel(w-96) |
| **lg** | 1024-1279px | Sidebar 保留 + Center(grid-cols-4) + RightPanel(w-80) |
| **md** | 768-1023px | Sidebar 折叠为图标（hover 展开）+ Center(grid-cols-3)，RightPanel 折叠 |
| **sm** | <768px | Center(grid-cols-2 或列表视图)，所有面板通过 BottomSheet 访问 |

> Tauri 窗口最小宽度 1024px → 主流程走 `lg/xl` 路径。`md/sm` 为 web 端兜底（`module-integration.md` §7.1）。

---

## 遵守标准

- `docs/standards/module-integration.md` §2：`id: "assets"`, `icon: "FolderOpen"`, `order: 10`，A 级接入
- `docs/standards/module-integration.md` §7：紧凑 UI 基线（工具栏图标优先、列表行高 ≤ 40px、字号 12-14px）、响应式三档断点
