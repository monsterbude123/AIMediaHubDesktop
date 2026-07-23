# 03-asset-management — 验收清单

> 门禁: 全部 ✅ 才可进入 Review 阶段。FAIL = FAIL，无"非阻塞 P1"。

---

## GATE 1: 组件完整性（design-prompt.md §核心组件清单）

| # | 检查项 | 通过条件 |
|---|--------|---------|
| 1.1 | TitleBar | Logo + 全局搜索框正确渲染，Search icon + placeholder "搜索..." |
| 1.2 | ActivityBar | 5 图标全部渲染，活跃态 `border-l-[3px] border-primary` + `bg-primary-muted` |
| 1.3 | Sidebar | 双 Tab（资源浏览器/筛选器）切换正常，活跃态 `border-b-2 border-primary` |
| 1.4 | DirectoryTree | 展开/折叠/活跃/叶子节点 4 变体正确，文件计数 badge，右键菜单 3 项 |
| 1.5 | FilterPanel | 文件类型 checkbox ×5 + 显示重复 + 评级 toggle + 日期快捷 + 标签 badge |
| 1.6 | WorkbenchTabBar | 活跃 Tab `bg-background border-b-2 border-primary`，非活跃 `text-muted-foreground` |
| 1.7 | AssetsToolbar | 搜索框/视图切换/排序/筛选/扫描 5 区渲染，扫描按钮禁用态（无挂载点/扫描中） |
| 1.8 | AssetCardGrid | 响应式列数: xl 5 / lg 4 / md 3 / sm 2，gap-2 |
| 1.9 | AssetCard | aspect-square + 类型底色 + AIGC 徽标 + 类型 badge + hover overlay 4 按钮 |
| 1.10 | AssetListRow | 行高 ≤40px，6 列，hover/选中态，选中 `bg-elevated ring-1 ring-primary` |
| 1.11 | Lightbox | 全屏遮罩 z-100 + 4 媒体模式（图/视频/音频/文本）+ MetadataSidebar |
| 1.12 | RightPanel | 预览区 + 属性列表 9 项 + 标签 chip，空态引导"选择一个资产查看详情" |
| 1.13 | BatchToolbar | sticky bottom-0 z-50，已选计数 + 全选 + 删除(disabled when N=0) + 取消 |
| 1.14 | ScanProgressDialog | 固定模态 z-50，进度条 + 当前文件 + 计数 + 停止按钮 |
| 1.15 | DedupWizard | Step 1(Preview)+Step 2(Confirm)+Step 3(Result) 三步完整，跨盘红色 badge |
| 1.16 | MountDialog | 路径输入 + 名称输入 + 浏览按钮 + 校验错误 `border-red-500` |
| 1.17 | ContextMenu | `bg-popover shadow-popover`，危险操作 `text-red-400` |
| 1.18 | ConfirmDialog | AlertTriangle + 删除确认 `bg-red-500` 变体 |
| 1.19 | StatusBar + BottomPanel | 连接灯 4 态 + 资产统计 + 日志 Tab（时间+级别+消息） |

---

## GATE 2: 交互流完整性（ui-ux-logic.md §交互流）

| # | 交互流 | 通过条件 |
|---|--------|---------|
| 2.1 | 扫描→入库 | 点击"扫描"→ScanProgressDialog→SSE progress→完成关闭+刷新画廊→停止/错误分支 |
| 2.2 | 收藏乐观更新 | Star 即时切换→PATCH 异步→失败回滚+toast，Gallery/Lightbox 同步 |
| 2.3 | 批量删除 | 长按进入批量模式→Shift/Ctrl+A 选择→ConfirmDialog→POST→toast 结果（含部分失败） |
| 2.4 | Lightbox 全屏 | 双击/详情→遮罩+动画→媒体加载→键盘导航→Esc/X/背景关闭→退出动画 |
| 2.5 | 去重向导 | 显示重复→Step1 预览+策略→Step2 确认→Step3 结果→跨盘跳过+409 并发保护 |
| 2.6 | 挂载点管理 | MountDialog 添加→校验→提交→Sidebar 刷新；删除默认 mount 403；路径失效 StatusBar 红 |

---

## GATE 3: 状态覆盖（交互态 + 边界态）

| # | 状态 | 通过条件 |
|---|------|---------|
| 3.1 | 加载态 | 画廊 12 骨架卡片、Lightbox spinner、RightPanel 骨架条、ScanProgressDialog 进度条 |
| 3.2 | 空状态 ×9 | 无资产/未扫描/搜索无结果/筛选无结果/扫描中/零资产/目录为空/加载失败/网络断开 |
| 3.3 | 错误态 | 缩略图失败→占位图标、API 超时→"加载超时"+重试、挂载点失效→StatusBar 红+toast |
| 3.4 | 边界态 | 超长文件名 truncate+title、>10000 资产虚拟滚动+分页、debounce 300ms、极端缩略图 4-4096px |
| 3.5 | 网络断开 | StatusBar 灰灯 + 所有写操作 disabled + toast |

---

## GATE 4: 键盘快捷键（11 个）

| # | 快捷键 | 作用域 | 通过条件 |
|---|--------|--------|---------|
| 4.1 | `Ctrl+K` | 全局 | 聚焦搜索框 |
| 4.2 | `Ctrl+A` | 批量模式 | 全选 |
| 4.3 | `Escape` | 批量模式/Lightbox | 退出批量/关闭 Lightbox |
| 4.4 | `Tab` | 画廊 | 卡片间移动焦点 |
| 4.5 | `Enter` | 画廊 | 打开 Lightbox |
| 4.6 | `Space` | 批量/Lightbox | 切换选中 / 播放暂停 |
| 4.7 | `←` `→` | Lightbox | 上一张/下一张 |
| 4.8 | `Home` `End` | Lightbox | 第一张/最后一张 |
| 4.9 | `F` | Lightbox | 收藏切换 |
| 4.10 | `Delete` | Lightbox | 删除(需确认) |
| 4.11 | `?` | Lightbox | 快捷键帮助面板 |

---

## GATE 5: API 端点（13 端点）

| # | 端点 | 通过条件 |
|---|------|---------|
| 5.1 | `GET /api/v1/assets` | 分页+筛选+排序+duplicates_only 参数正确 |
| 5.2 | `GET /api/v1/assets/:id` | 返回 AssetDetail（含 aigc_meta） |
| 5.3 | `DELETE /api/v1/assets/batch` | 批量删除 + 返回 deleted/failed 明细 |
| 5.4 | `POST /api/v1/assets/:id/favorite` | 切换收藏 + 返回 is_favorite |
| 5.5 | `GET /api/v1/assets/duplicates` | 重复组列表（groups + total_groups + total_duplicates） |
| 5.6 | `POST /api/v1/assets/dedupe` | 执行去重 + 返回 deleted_ids/kept_ids/skipped/failed/freed_bytes |
| 5.7 | `GET /api/v1/assets/stream` | SSE: progress/complete/error 事件 |
| 5.8 | `GET /api/v1/assets/mounts` | 挂载点列表（含 is_default + asset_count） |
| 5.9 | `POST /api/v1/assets/mounts` | 创建挂载点 + 路径可达性验证 |
| 5.10 | `PUT /api/v1/assets/mounts/:id` | 更新挂载点（is_default 不可修改） |
| 5.11 | `DELETE /api/v1/assets/mounts/:id` | 删除挂载点（默认 403） |
| 5.12 | `POST /api/v1/scanner/scan` | 启动扫描 + 返回 task_id |
| 5.13 | `POST /api/v1/scanner/stop` | 停止扫描 + SSE stopped 事件 |

---

## GATE 6: 状态管理（6 Store）

| # | Store | 通过条件 |
|---|-------|---------|
| 6.1 | `gallery` | assets/view/selectedIds/batchMode 四项 + 正确驱动 GalleryArea/BatchToolbar |
| 6.2 | `search` | query/fileType/favoriteOnly/sortBy/sortOrder/duplicatesOnly 6 项 + URL 双向同步 |
| 6.3 | `sidebar` | mountId 驱动目录树选中 + 画廊过滤 |
| 6.4 | `lightbox` | currentId 驱动 Lightbox 显隐 + 媒体加载 |
| 6.5 | `scanner` | taskId/progress 驱动 ScanProgressDialog 显隐 + SSE 事件更新 |
| 6.6 | `assetCache` | Map<id, Asset> 收藏乐观更新 + Gallery/Lightbox/RightPanel 一致性 |

---

## GATE 7: 设计一致性（design-prompt.md §设计体系）

| # | 检查项 | 通过条件 |
|---|--------|---------|
| 7.1 | 色彩 | 17 个 CSS 变量与 design-prompt.md 一致，primary=#22C55E |
| 7.2 | 字体 | Inter + JetBrains Mono，8 种字号分配正确（9px-14px） |
| 7.3 | 圆角 | sm 4px / md 6px / lg 8px / xl 12px |
| 7.4 | 间距 | 8px 基础网格，gap-2/p-3/h-7/w-8 等 Tailwind class 正确 |
| 7.5 | 阴影 | 仅浮动层使用，卡片/面板用 border-border 区分层级 |

---

## GATE 8: 响应式（4 断点）

| # | 断点 | 通过条件 |
|---|------|---------|
| 8.1 | xl (≥1280px) | ActivityBar w-12 + Sidebar w-64 + Gallery grid-cols-5 + RightPanel w-96 |
| 8.2 | lg (1024-1279px) | Sidebar w-64 + grid-cols-4 + RightPanel w-80 |
| 8.3 | md (768-1023px) | Sidebar 图标(hover 展开) + grid-cols-3 + RightPanel 折叠 |
| 8.4 | sm (<768px) | grid-cols-2/列表 + 面板 BottomSheet 访问 |
