# 03-asset-management — Tasks

> 按能力分组，checkbox 驱动。每项完成勾选 `[x]`。
> 契约来源: docs/specs/contracts/

---

## T0 — 基础设施（前后端共通）

- [ ] T0.1 后端资产 API 9 端点（GET/POST/DELETE/PATCH）+ 挂载 API 4 端点，统一 `ApiResponse<T>` 信封
- [ ] T0.2 后端 SSE 扫描进度流 `/api/v1/assets/stream`（progress/complete/stopped/error 事件）
- [ ] T0.3 前端 Zustand Store 初始化: `assetCache` / `gallery` / `search` / `lightbox` / `scanner` / `sidebar`（store-contracts.md）
- [ ] T0.4 前端 API 层: `useAssets` / `useAssetDetail` / `useStorageMounts` / `useScanProgress` hooks
- [ ] T0.5 `useUrlSearchParams` hook: 8 参数双向同步 + 300ms debounce + pushState/popstate
- [ ] T0.6 ModuleDef 注册: `id:"assets"`, `icon:"FolderOpen"`, `order:10`, `sidebarTabs`[2], `rightPanelComponent`（module-integration.md §2）
- [ ] T0.7 全局 CSS 变量注入: 17 色彩 + 字体 + 字号 8 档 + 圆角 4 档 + 间距 + 阴影（design-prompt.md §设计体系）

---

## C1 — 画廊浏览与导航

- [ ] C1.1 TitleBar 渲染（Logo + 全局搜索框），匹配 design-prompt.md §1
- [ ] C1.2 ActivityBar 渲染（5 图标: FolderGrid/WandSparkles/ListChecks/Tags/Settings），活跃态 `border-primary` + `bg-primary-muted`
- [ ] C1.3 Sidebar — 双 Tab 切换（资源浏览器/筛选器），Tab 活跃态 `border-b-2 border-primary`
- [ ] C1.4 DirectoryTree 渲染（展开/折叠/活跃/叶子节点 + 文件计数 badge + 右键菜单: 扫描/属性/删除）
- [ ] C1.5 FilterPanel 渲染（文件类型 checkbox ×5 + 显示重复 checkbox + 评级 toggle + 日期快捷 + 标签 badge）
- [ ] C1.6 WorkbenchTabBar 渲染（活跃 Tab: `bg-background border-b-2 border-primary`）
- [ ] C1.7 AssetsToolbar 渲染（搜索框 + 视图切换 grid/list + 排序 + 筛选按钮 + 扫描 CTA）
- [ ] C1.8 AssetCardGrid 渲染（响应式: xl 5列 / lg 4列 / md 3列 / sm 2列，gap-2）
- [ ] C1.9 AssetCard 渲染（aspect-square 缩略图 + 类型底色 + AIGC 徽标 + 类型 badge + 信息区 + hover overlay 4 按钮 + 批量复选框）
- [ ] C1.10 AssetListRow 渲染（行高 ≤40px + 6 列 + hover/选中态）
- [ ] C1.11 空状态矩阵 7 种（无资产/未扫描/搜索无结果/筛选无结果/扫描中/零资产/目录为空），居中 GalleryArea
- [ ] C1.12 URL 同步: 搜索/筛选/排序/视图 写 URL → 刷新画廊
- [ ] C1.13 画廊骨架加载态（12 个骨架卡片 + skeleton animate-pulse）
- [ ] C1.14 画廊数据超时(>10s)错误态 + "重试"按钮
- [ ] C1.15 收藏乐观更新（Star 即时切换 → PATCH → 失败回滚 + toast），跨 Gallery/Lightbox 同步

---

## C2 — 资产预览与元数据

- [ ] C2.1 Lightbox 容器渲染（fixed inset-0 z-100, backdrop-blur, 入场/退出动画）
- [ ] C2.2 Lightbox 图片模式（object-contain + 滚轮缩放 0.5x-3x + 拖拽平移）
- [ ] C2.3 Lightbox 视频模式（HTML5 controls）
- [ ] C2.4 Lightbox 音频模式（波形可视化 + 播放条）
- [ ] C2.5 Lightbox 文本模式（monospace 只读）
- [ ] C2.6 MetadataSidebar 渲染（技术元数据分区 + AIGC 参数分区 + 加载骨架/空态）
- [ ] C2.7 RightPanel 渲染（预览区 + 属性列表 9 项 + 标签 chip 区 + 空资产引导文案）
- [ ] C2.8 Lightbox 键盘导航 11 快捷键（←→/Home/End/Space/F/Delete/Esc/?）
- [ ] C2.9 Lightbox 4 媒体加载失败态 + 非AIGC 资产提示 "暂无 AIGC 参数"
- [ ] C2.10 缩略图加载失败 → AssetCard 按类型占位图标

---

## C3 — 存储挂载管理

- [ ] C3.1 MountDialog 渲染（路径+名称输入 + 浏览按钮 + 实时校验: 非空/无重复 base_path）
- [ ] C3.2 挂载点列表展示（name/type/path/enabled + 默认 badge 蓝色 pill + is_default 置顶排序）
- [ ] C3.3 默认挂载点 DELETE 403 保护 + is_default 不可通过 API 修改
- [ ] C3.4 挂载点路径失效检测（StatusBar 连接灯红 + toast + 资产卡片灰色+Warning）
- [ ] C3.5 Sidebar 目录树挂载点节点右键菜单（扫描此目录/属性/删除时区分默认挂载点 403 提示）

---

## C4 — 扫描与进度

- [ ] C4.1 ScanProgressDialog 渲染（固定位置模态 + 进度条 + 当前文件 + 计数行 + 停止按钮）
- [ ] C4.2 SSE 扫描进度消费（progress→更新进度条/文件/计数，complete→关闭+刷新，error→展示错误+不关闭）
- [ ] C4.3 SSE 断连重连 3 次（1s/2s/4s 指数退避），全失败 toast "扫描进度连接丢失"
- [ ] C4.4 扫描按钮禁用态（无挂载点 → disabled + tooltip；扫描中 → spinner + "扫描中..."）
- [ ] C4.5 扫描中关闭页面 → `beforeunload` 弹确认
- [ ] C4.6 扫描完成自动刷新画廊 `GET /api/v1/assets?sort_by=date&sort_order=desc`
- [ ] C4.7 扫描中 toast "已有扫描任务进行中"（409 并发保护）

---

## C5 — 批量与去重

- [ ] C5.1 BatchToolbar 渲染（slide-in-from-bottom + 已选计数 + 全选 + 删除 + 取消）
- [ ] C5.2 批量模式进入（长按 ≥800ms / 工具栏"多选"按钮）+ 退出（取消/操作完成）
- [ ] C5.3 Shift+Click 范围选择 + Ctrl+A 全选 + 卡片复选框
- [ ] C5.4 批量删除 ConfirmDialog → POST `/api/v1/assets/batch-delete` → toast 结果（含部分失败详情）
- [ ] C5.5 DedupWizard Step 1 Preview（重复组展示 + 策略 radio: keep_newest/keep_oldest/keep_all + 实时删除数/释放空间）
- [ ] C5.6 DedupWizard Step 2 Confirm（待删除列表: 缩略图+文件名+路径 + 跨盘红色 badge）
- [ ] C5.7 DedupWizard Step 3 Result（成功/失败/跳过/释放字节/警告 + 失败详情）
- [ ] C5.8 去重并发保护: 扫描中 → 409 toast "扫描进行中，请稍后重试"
- [ ] C5.9 "显示重复(N)" Sidebar 复选框 → URL `?duplicates=1` 双向同步

---

## T9 — 诊断与健壮性

- [ ] T9.1 StatusBar 渲染（连接灯 4 态 + 资产统计 N/图片:X/视频:Y/音频:Z + 版本号）
- [ ] T9.2 BottomPanel 渲染（日志 Tab: LogLine 时间+级别+消息，3 种级别配色）
- [ ] T9.3 网络断开检测（StatusBar 灰灯 + 所有写操作 disabled + toast）
- [ ] T9.4 缩略图加载失败 → 按类型占位图标，不破坏布局
- [ ] T9.5 资产数 >10000 虚拟滚动 + 后端分页 100 条/页
- [ ] T9.6 超长文件名 truncate + title + 属性面板 break-all
- [ ] T9.7 响应式 4 断点布局验证（xl/lg/md/sm），Tauri 窗口 ≥1024px 主流程
- [ ] T9.8 ContextMenu 通用组件（bg-popover + shadow-popover + 危险操作 text-red-400）
- [ ] T9.9 ConfirmDialog 通用组件（AlertTriangle + 删除确认 bg-red-500 变体）
