---
layer: fact
---

# 模型管理 — UI/UX 交互逻辑

> **视觉源**: [`aigc-desktop-ui.design/pages/models.html`](../../../../../aigc-desktop-ui.design/pages/models.html)（标题: 模型管理 — AIGC Media Hub）+ `model-archive.html` / `model-download.html` / `model-scanner.html` / `recommend-panel.html`
> 从 spec.md §2–§8 反向推导，描述模型管理模块的组件树、交互流、状态管理与边界处理。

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

## 1. 组件树

```
AppShell
├── TitleBar                    — 全局搜索 ⌘K + 应用标题（与全站共享）
├── ActivityBar                 — 6 图标导航栏（模型/cpu 高亮）
├── Sidebar — 模型浏览器
│   ├── SidebarHeader           — "模型管理" 标题 + 折叠
│   ├── SidebarTabs             — 模型浏览器 / 扫描配置 切换
│   ├── TypeTree                — 按 model_type 分组树
│   │   ├── Checkpoints ─ 展开 → model_family 子节点 → 文件名子叶
│   │   ├── LoRA ─ 展开 → 子分类（风格/人物/场景）→ 文件名
│   │   ├── VAE / ControlNet / Embeddings ─ 折叠
│   │   └── 每个节点: 图标 + 名称 + 数量 badge
│   └── ScanConfigPanel         — 扫描路径列表 + 添加路径 + 哈希算法选择
│
├── CenterArea
│   ├── WorkbenchTabBar          — 模块 Tab（资产管理 / 模型管理 等）
│   ├── Toolbar
│   │   ├── SearchInput          — 搜索框（300ms 防抖）
│   │   ├── ViewToggle           — 网格 / 列表 视图切换
│   │   ├── TypeFilter           — 模型类型下拉筛选
│   │   ├── SortDropdown         — 排序（名称/大小/时间/评分）
│   │   ├── ScanButton           — 扫描按钮（主按钮绿色）
│   │   ├── DownloadButton       — 下载按钮
│   │   └── DupDetectBadge       — 重复检测 badge（N duplicates）
│   │
│   ├── ImportDropZone           — 虚线拖拽区（支持格式提示）
│   ├── ViewModeSwitcher         — 3 段控件（本地 / CivitAI / HuggingFace）
│   ├── BatchOpsBar              — 多选操作栏（移动/删除/更新元数据）
│   │
│   ├── ModelGrid ─ 本地模式
│   │   └── ModelCard × N
│   │       ├── Thumbnail        — 4:3 预览图 + hover overlay
│   │       ├── StatusBadge      — ACTIVE(绿) / MISSING(琥珀) / ARCHIVED(灰)
│   │       ├── Title            — 模型文件名
│   │       ├── VersionLabel     — 版本号
│   │       └── MetaRow          — 4 项元数据（大小/类型/哈希/评分）
│   │
│   ├── ModelList ─ 列表模式
│   │   └── 表格行: 多列（缩略图/名称/类型/大小/哈希/状态/评分/操作）
│   │
│   ├── CivitAI Browser
│   │   ├── CivitAISearch        — 搜索框
│   │   ├── CategoryPills        — 类型筛选 chip
│   │   ├── SortAndPeriod        — 排序 + 时间范围
│   │   └── CivitAICard × N      — 含下载量/评分/标签
│   │
│   └── HuggingFace Browser      — 结构与 CivitAI 类似
│
├── RightPanel — 模型详情
│   ├── PanelHeader              — "模型详情" + 宽屏/关闭按钮
│   ├── PreviewImage             — 大预览图
│   ├── ExampleGallery           — 示例图 2×2 网格
│   ├── VersionSelector          — 版本 dropdown
│   ├── Description              — 描述文本
│   ├── TriggerWords             — 触发词 badge 列表 + 复制
│   ├── PropertyList             — 文件名/类型/大小/评分/来源/哈希/路径
│   ├── ActionBar                — 外部链接/编辑/删除 按钮
│   └── TagList                  — 标签 badge 列表（SDXL/写实/通用 等）
│
├── BottomPanel
│   ├── FooterTabs               — 日志 / 问题(N) / 任务队列(N)
│   └── TaskList                 — SSE 实时任务进度条
│
├── StatusBar                    — 连接状态 + 模型统计 + 版本号 + 扫描/下载状态
│
├── ScannerDialog ─ 扫描进度（模态）
│   ├── ScanPathInput            — 多路径输入 + [+添加路径]
│   ├── HashOptions              — BLAKE3/SHA256 checkbox
│   ├── ProgressBar              — scanned/total 进度条
│   ├── StatGrid                 — 4 列统计（新增/更新/跳过/失败）
│   ├── DegradedStats            — 降级统计（BLAKE3→SHA256 降级数）
│   └── CurrentFile              — 实时当前文件名
│
├── ArchiveDialog ─ 归档进度（模态）
│   ├── ConfirmPage              — 模型卡片 + 同盘/跨盘标识 + 预计耗时
│   ├── ProgressPage             — 7 步骤 checklist + 进度条
│   ├── DiskUsagePanel           — 饼图 + 条形图（4 维度统计）
│   └── ErrorPage                — ENOSPC / 权限不足 / 中断恢复
│
├── RecommendPanel ─ 智能推荐（模态/侧面板）
│   ├── FreeInput                — "我想要..." 输入（300ms 防抖）
│   ├── CapabilityChips          — 能力 chip 多选（text_to_image/inpainting 等 26 种）
│   ├── ResultList               — Top10 结果（评分星标 + 依赖 Badge）
│   └── DependencyAnnotation     — "已安装: N / 缺失: M" 状态
│
├── DownloadDialog ─ 生态下载（模态）
│   ├── URLInput                 — CivitAI/HuggingFace/ModelScope URL
│   ├── HashVerify               — BLAKE3 校验开关
│   ├── ProgressSteps            — 8 步骤进度指示
│   ├── ErrorVariant × 3         — 网络错误 / 校验失败 / 磁盘满
│   └── DownloadSpeed            — 实时速率
│
└── DependencyGraph ─ 依赖关系图
    ├── ListView                 — requires / compatible_with / variant_of 分组
    ├── ForceGraph                — 力导向图（4 种边类型）
    └── SelfLoopDetect            — 自循环检测 + 告警
```

---

## 2. 交互流

### 2.1 扫描入库流

```
用户点击"扫描" → ScannerDialog 打开
  → 用户输入/确认扫描路径（多个）
  → 用户选择哈希算法（BLAKE3 默认，可选 SHA256）
  → 提交扫描请求 [POST /api/models/scan]
  → SSE 实时推送进度 → ProgressBar 更新 + CurrentFile 滚动 + StatGrid 实时刷新
  → 哈希降级发生时 → DegradedStats +1，当前文件标注降级原因
  → 扫描完成 → Toast "扫描完成: 发现 N 个新模型"
  → ScannerDialog 关闭 → ModelGrid 增量更新
  → 后台 async enrich（cm-info.json 关联 + known-models 匹配）→ 卡片元数据渐进填充
```

### 2.2 生态下载流

```
用户切换到 CivitAI 浏览 → 搜索/筛选 → 点击模型卡片
  → RightPanel 显示 CivitAI 详情（预览图 + 版本 + 描述 + 触发词 + 下载量）
  → 用户选择版本 → 点击"下载" → DownloadDialog 打开
  → 自动填充 URL + 版本信息
  → 用户确认 → [POST /api/tasks ModelDownload] → 委托 00-05-task-queue
  → BottomPanel 任务队列新增条目 → 实时进度条 + 预计时间
  → BLAKE3 流式校验（下载完即校验）→ 校验失败 → 重试（最多 3 次，exponential backoff）
  → 下载成功 → INSERT models 表 → Toast "下载完成"
  → ModelGrid 新增卡片（lifecycle_state=scanned）
```

### 2.3 冷热归档流

```
用户选中 ≥1 模型 → BatchOpsBar 出现 → 点击"批量移动"
  → ArchiveDialog 打开 → ConfirmPage 展示选中模型 + 同盘/跨盘标识
  → 用户选择目标 storage（cold/external）→ 确认
  → ProgressPage: 每模型 7 步骤 checklist + 进度条
    Step 1. 验证源文件存在
    Step 2. 检查目标空间
    Step 3. 同盘: rename | 跨盘: copy+tempfile
    Step 4. 验证目标文件完整性（哈希校验）
    Step 5. 更新 DB storage 字段
    Step 6. 删除源文件（跨盘场景）
    Step 7. SSE 推送完成事件
  → 部分失败不阻塞 → 成功的保留 storage 变更，失败的返回错误列表
  → 完成 → DiskUsagePanel 刷新
```

### 2.4 智能推荐流

```
用户打开 RecommendPanel → 自由输入"我想要..."中文/英文关键词
  → 用户选择能力 chip（26 种枚举多选，OR 语义）
  → 300ms 防抖后触发推荐查询 [4 步 JOIN SQL]
  → 结果 Top10 展示：模型名 + 评分星标 + 依赖 Badge（已安装:N / 缺失:M）
  → 用户点击结果 → 切换到模型详情（本地模型跳转详情，未安装模型展示 CivitAI 链接）
  → LRU 缓存（100 条, 1s TTL）→ 重复查询秒回
  → 元数据变更 → 缓存自动清空
```

### 2.5 详情查看流

```
用户在 ModelGrid 点击卡片 → RightPanel 展示模型详情
  → 5 个信息区依次渲染:
    1. 基础信息: name/model_type/family/framework/size/path/哈希/storage
    2. 评分: ⭐ 1-5 可交互评分
    3. 预览图 + 示例图: 关联 preview_image_path 渲染，onError → fallback 图标
    4. 能力标签 + 质量评分: 26 种 capability badge + 7 维度评分雷达图
    5. 推荐用途 + 依赖关系: 描述 + 优先级 + requires/compatible_with 列表
  → 用户可编辑能力标签/质量评分/推荐用途 → 双源写入（scope=user 不覆盖 auto）
```

---

## 3. 状态管理

### 3.1 模型列表查询状态

| 状态 | 触发条件 | UI 表现 |
|------|---------|--------|
| `idle` | 页面初始加载，无查询进行中 | 显示上次缓存结果或空态引导 |
| `loading` | 查询请求发出，等待响应 | 卡片骨架占位（Skeleton），4 列网格显示 8 个脉冲卡片 |
| `loaded` | 查询返回，有数据 | 正常渲染卡片网格/列表 |
| `empty` | 查询返回，0 条记录 | 空态插图 + "暂无模型，点击扫描或拖拽文件导入" |
| `error` | 查询失败（DB 锁/网络/权限） | Toast 错误 + 保留上次结果（stale-while-revalidate） |

### 3.2 lifecycle_state → UI 映射

| lifecycle_state | 默认列表 | 可操作 | 卡片样式 |
|-----------------|---------|--------|---------|
| `unknown` | 显示 | 识别 / 编辑 | StatusBadge: 灰色 |
| `scanned` | 显示 | 全功能 | StatusBadge: 蓝色 info |
| `identified` | 显示 | 全功能 | StatusBadge: 蓝色 info |
| `validated` | 显示 | 全功能 | StatusBadge: 绿色 success |
| `confirmed` | 显示 | 全功能 | StatusBadge: 绿色 success |
| `error` | 显示 | 编辑 / 重新扫描 | StatusBadge: 红色 error + error icon |
| `broken` | 显示 | 编辑 / 重新扫描 | StatusBadge: 红色 error + broken icon |
| `manual` | 显示 | 编辑 / 重新扫描 | StatusBadge: 黄色 warning |
| `deprecated` | 可选显示（默认隐藏） | 仅查看 | 半透明 + 删除线标题 |
| `archived` | 隐藏 | 恢复 | 不显示在默认列表 |
| `unreachable` | 隐藏 | 清理 | 不显示在默认列表 |

### 3.3 扫描对话框状态机

| 状态 | 触发条件 | UI 表现 |
|------|---------|--------|
| `default` | 对话框打开 | 路径输入 + BLAKE3/SHA256 选项，扫描按钮可点击 |
| `scanning` | 扫描已提交，SSE 连接中 | 进度条 + 实时文件滚动 + 4 列统计 + 取消按钮 |
| `completed` | SSE model:scan_completed | 进度条 100% + 统计定格 + 绿色 ✓ 图标 + "发现 N 个新模型" |
| `empty` | 扫描完成但 0 新模型 | 进度条 100% + "未发现新模型，所选目录无匹配文件" |
| `error` | SSE model:scan_failed | 进度条红色 + error 信息 + 重试/关闭按钮 |

### 3.4 归档对话框状态机

| 状态 | 触发条件 | UI 表现 |
|------|---------|--------|
| `confirm` | 对话框打开 | 模型卡片列表 + 同盘/跨盘标识 + 预计耗时 |
| `in_progress` | 用户确认归档 | 7 步骤 checklist（逐项 ✓）+ 进度条 + current/total |
| `completed` | 所有模型归档完成 | 7 步全 ✓ + "归档完成 N 个模型" + DiskUsagePanel 刷新 |
| `partial` | 部分成功部分失败 | 成功项 ✓ + 失败项 ✗ + 错误原因列表 |
| `error` | ENOSPC / 权限不足 / 中断 | 红色错误页 + 具体原因 + 回滚提示 |

### 3.5 视图模式状态

| 模式 | 值 | 说明 |
|------|-----|------|
| `view` | `local` / `civitai` / `huggingface` | 3 段 ViewModeSwitcher 控制数据源 |
| `layout` | `grid` / `list` | 卡片网格 vs 表格式列表 |
| `filter` | `all` / `checkpoint` / `lora` / `vae` / `controlnet` / `upscaler` / `embedding` | 类型筛选 |
| `sort` | `name` / `size` / `created` / `rating` + `asc`/`desc` | 排序 |
| `search` | string (300ms 防抖) | 搜索关键词 |

---

## 4. 组件行为规格

### 4.1 ModelCard

- **缩略图**: 4:3 比例，`preview_image_path` 渲染，onError → 渐变色占位 + image icon
- **Hover Overlay**: 半透明黑色 bg(0,0,0,0.5) + "查看详情" 主色按钮，点击→打开详情
- **StatusBadge**: lifecycle_state 映射（§3.2），位置: 卡片左上角
- **MetaRow**: 文件大小(自动格式化 KB/MB/GB) + 哈希前缀(8 chars...) + 评分星标 + model_type 标签
- **Checkbox**: 多选模式，点击卡片其他区域=打开详情，点击 checkbox=选中

### 4.2 ImportDropZone

- 默认态: dashed border-2(border-primary/30) + upload icon + "拖拽模型文件到此处导入"
- DragOver 态: border-primary + bg-primary-muted + 放大 animation
- 支持格式提示: ".safetensors / .ckpt / .pt / .pth / .onnx"（大小写不敏感）
- 文件落地 → 触发扫描（单文件快速扫描，不走 ScannerDialog）
- 不支持格式 → 红色边框闪烁 + Toast 提示

### 4.3 RightPanel 详情

- PreviewImage: 大尺寸，onError → gradient placeholder
- ExampleGallery: 4 张缩略图 2×2 网格，点击 → Lightbox 全屏
- VersionSelector: dropdown，切换版本 → 详情全部刷新
- PropertyList: 键值对列表，路径过长 → truncate + tooltip 显示完整路径
- Rating: 可交互 ⭐ 1-5，hover 预览，click 提交

### 4.4 BottomPanel 任务队列

- 每行: 状态 icon + 任务名称(truncate) + 进度条 + 文件大小 + 预计时间
- 状态 icon: loader(进行中) / check-circle(完成) / x-circle(失败) / clock(排队)
- SSE 实时更新 → 进度条动画
- 已完成任务: 3s 后自动淡出

### 4.5 BatchOpsBar

- 出现条件: ≥1 模型被选中
- 显示: "已选择 N 个模型" + 全选/取消选择 + 批量操作按钮
- 批量移动: 打开 ArchiveDialog
- 批量删除: 二次确认弹窗（显示模型列表）
- 批量更新元数据: 打开批量编辑面板（capabilities/tags/quality_scores 批量设置）
- 部分失败处理: 成功的保留，失败的返回错误列表 + Toast

---

## 5. 错误与边界处理

### 5.1 扫描失败

| 场景 | 处理 |
|------|------|
| 目录不存在 | Toast "目录不存在: {path}"，不阻塞其余路径 |
| 目录无权限 | 跳过该目录，StatGrid.failed +1，DegradedStats 记录 |
| 目录无匹配文件 | ScannerDialog 显示 "empty" 态 |
| 单文件 BLAKE3 失败 → SHA256 降级 | DegradedStats +1，标注降级原因（IO Error / Timeout / Permission） |
| 单文件 BLAKE3 失败 + SHA256 也失败 | 跳过该文件，StatGrid.failed +1，日志记录 |
| 数据库写入失败 | 扫描中断，error 态展示 SQLITE_BUSY/FULL 错误 |

### 5.2 下载失败

| 场景 | 处理 |
|------|------|
| URL 无效/非 CivitAI 格式 | Input 下方红色提示 "请输入有效的 CivitAI 模型 URL" |
| 网络中断 | 自动重试（max_retries=3, exponential backoff），失败 → 任务标记 failed |
| 磁盘空间不足(ENOSPC) | 下载中断 → 清理临时文件 → Toast "磁盘空间不足，请清理后重试" |
| BLAKE3 校验失败 | 删除已下载文件 → 重试（最多 3 次），3 次均失败 → 任务 failed + "哈希校验不匹配" |
| 并发限制(max_concurrent=2) | 新任务进入排队，BottomPanel 显示 "排队中 — 等待前序任务" |

### 5.3 归档失败

| 场景 | 处理 |
|------|------|
| 目标路径不存在 | 确认页显示 "目标路径无效"，禁用确认按钮 |
| 跨盘空间不足(ENOSPC) | ErrorPage 显示 "目标磁盘空间不足，需要 {所需空间}，可用 {可用空间}" |
| 源文件被其他进程锁定(Windows) | 跳过该模型，返回 "文件被占用" 错误，不阻塞其余模型 |
| 跨盘 copy 中断 | 删除 tempfile，原文件不受影响（原子回滚） |
| 目标路径与源路径相同 | 确认页提示 "同盘移动（瞬间完成）"，不执行 copy |

### 5.4 边界情况

| 场景 | 处理 |
|------|------|
| 模型列表为空（首次使用） | 空态引导：扫描按钮 + ImportDropZone 居中放大展示 |
| 模型数量 > 1000 | 虚拟滚动（仅渲染可视区域 + buffer），搜索/筛选服务端分页 |
| 文件名含特殊字符(emoji/unicode) | 正常渲染，搜索时 NFC 归一化 |
| 并发扫描 + 下载 | 两个独立 SSE 连接，BottomPanel 任务队列分组展示 |
| CivitAI API 限流(429) | 卡片区显示 "API 限流，请稍后重试" + 手动刷新按钮 |
| 哈希碰撞（极罕见） | DB UNIQUE(file_path) 保证不重复，哈希仅用于去重辅助 |
| 模型文件在扫描后被外部删除 | 下次扫描 / 手动触发孤儿检测 → lifecycle_state → unreachable |

### 5.5 资源清理

| 场景 | 处理 |
|------|------|
| 组件卸载 | 关闭所有 SSE 连接（EventSource.close()），取消进行中的 fetch（AbortController） |
| 对话框关闭时扫描进行中 | 弹出确认 "扫描进行中，确定关闭？已扫描的文件将保留" |
| 窗口最小化 | 继续后台扫描/下载（桌面应用特性），BottomPanel 任务照常更新 |
| 应用退出时任务进行中 | 确认退出弹窗，DB 持久化任务状态（00-05-task-queue），下次启动恢复 |
