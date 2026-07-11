# 10-app-shell — Workbench App Shell / UI Framework

> **Change**: `10-app-shell`
> **阶段**: spec
> **依赖**: `00-base-prepare` ✅、`01-scaffold-foundation` ✅
> **前置阻塞**: `02-asset-management` 必须等待本 change 完成后再嵌入
> **技术栈**: React 19 + TypeScript + Tailwind CSS 4 + shadcn/ui + Zustand + React Router
> **目标**: 建立 VS Code / Trae 风格的盒型 Workbench 布局，作为所有业务模块（资产、AI 服务、任务、标签、插件）的统一容器，并向后兼容现有 `TitleBar` / `Sidebar` / `StatusBar` 的命名与职责。

> **[归档脚注 · 2026-07-10]** 本归档 spec 中提到的"index 三件套"（`.docindex.json` / `.docmap.json` / `DOCSMAP.md`，L2080）已于 2026-07-10 正式废弃；新索引走 `docs/CODEMAPS/*.md` + `docs/.docmap/docmap.db`（`doc-map-manager` 技能）。本归档 spec 完整保留原文。

> **C14 增量批次 (2026-07-07) — ADDITIVE，全量对齐 vscode DnD 体验**
> - 不修改 §1.1/§1.2/§1.3 任何字符（保护 C1-C13 完整性）
> - C11 修复版本仍是 current；C14 在 C11 基础上叠加 DropOverlay 全屏覆盖 + 25%/75% 阈值 + 边缘磁吸 + Ghost 样式优化
> - DropOverlay 是新组件，不影响现有 split logic；C5/C11 的 computeDropZone / normalizeZone 签名保持兼容（参数化扩展）

---

## 1. 变更范围与 Non-Goals

### 1.1 In-Scope（本 change 必须实现）

| # | 范围项 | 说明 |
|---|--------|------|
| 1 | ActivityBar（左侧可收起图标栏） | 48px 固定图标栏，点击展开/收起对应模块的 Sidebar 抽屉 |
| 2 | Sidebar 抽屉（左侧详情面板） | 默认 260px，可拖拽调整宽度；内部支持多 Tab（Explorer / Search / Filter） |
| 3 | WorkbenchTabBar（中间顶部 Tab 栏） | 展示当前打开的模块/页面 Tab，支持关闭、切换、右键菜单 |
| 4 | WorkbenchArea（中间功能区域） | 多模块 Tab 可同时打开，支持上下左右四向分屏 |
| 5 | RightPanel（右侧辅助抽屉，可选） | 为 Lightbox / 属性 / 标签预留扩展位，Phase 1 可先实现占位壳 |
| 6 | BottomPanel（底部可折叠面板） | 可拖拽高度，内部预留日志/终端/输出/问题/队列 Tab |
| 7 | Tab 拖拽与 nine-zone 落点 | 原生 HTML5 DnD + 几何计算，落点分中心、左、右、上、下、四角 |
| 8 | 响应式与移动端降级 | 桌面完整 Workbench；平板自动折叠 Sidebar；移动端汉堡菜单 + 全屏页面栈 |
| 9 | Zustand Store 拆分 | 新增 `layoutStore` 扩展、`workbenchStore`、`panelStore`、`moduleRegistryStore` |
| 10 | 模块注册协议 | 定义模块 manifest，供 `02-asset-management` 等模块接入 |

### 1.2 Out of Scope（本 change 明确排除）

| # | 排除项 | 原因 / 处理方 |
|---|--------|---------------|
| 1 | 具体业务模块内容（资产扫描、AI 服务、任务队列、标签树） | 由各模块 change（02/04/05/06）实现，本 change 仅提供容器与注册协议 |
| 2 | Monaco Editor / xterm.js 等重型编辑器 | 终端/日志仅预留 Panel 与占位组件，具体实现由 05-task-queue / 08-mvp-integration 决定 |
| 3 | 多窗口/多显示器支持 | Phase 2 评估，Tauri 多窗口非 MVP 需求 |
| 4 | 自定义窗口框架（Traffic Light / Windows 三键） | Tauri 默认窗口控件已够用；如后续需要，单独 change |
| 5 | 全局命令面板 / 快捷键完整映射 | 命令面板可复用现有实现；快捷键作为后续增强 |
| 6 | 插件 UI 贡献点的完整生命周期 | 插件注册表已存在（01），本 change 只消费 `ui_contributions.sidebar_menu` 和 `entry` 组件 |
| 7 | 业务数据的 SSE / API 调用 | 保持使用 `@shared/api-client` 与 `events.ts`，本 change 不涉及后端新增 API |

### 1.3 In-Scope 增量（2026-07-07 增量批次）

> **变更类型**：ADDITIVE（增量）非 BREAKING（破坏性）。原 10 项 In-Scope 全部保留不变，本节追加 3 项用于修复 4 个用户直接反馈问题。

| # | 范围项 | 关联问题 | 说明 |
|---|--------|:--------:|------|
| 11 | **Tab 拖拽 DnD 修复与高亮反馈** | 问题 1 + 问题 2 | 显式拖拽高亮反馈（DropZoneOverlay）；9 宫格几何计算 + 边界拒绝逻辑必须可见；`useDragTab` Hook 统一封装拖拽生命周期；WorkbenchTabBar.activeTabId 响应式订阅（修复 useMemo 依赖缺失） |
| 12 | **诊断模块注册 + 配置开关** | 问题 3 | `diagnostic` 模块以 A 级接入（component + sidebarTabs）；新增 `useAppConfigStore`（Zustand persist → localStorage `aigc-app-config-v1`）；配置项 `ui.diagnosticModuleEnabled`（默认 true）；ActivityBar 订阅配置，关闭时不渲染 |
| 13 | **系统设置中心** | 问题 4 | 新增 `SystemSettingsPage` 页面（左侧分类 + 右侧设置项列表 + 搜索）；ActivityBar 底部齿轮图标（Settings）入口；配置分层（`ui.*`、`workbench.*`、`editor.*`）；`ModuleConfigContribution` 协议（业务模块可贡献设置项） |

### 1.4 Out of Scope 增量（2026-07-07 增量批次）

| # | 排除项 | 原因 / 处理方 |
|---|--------|---------------|
| 8 | 键盘快捷键自定义 UI（仅预留协议，不实现键位编辑器） | 由后续 change（11-shortcuts 或 12-keybindings）实现；本批次仅预留 `KeyboardContribution` 协议槽位 |
| 9 | 云同步配置（仅本地持久化） | 私有桌面应用，无云服务依赖；后续如需同步单独 change 评估（涉及用户账号体系） |
| 10 | 设置项的导入/导出 | Phase 1 仅本地持久化，导入/导出为 Phase 2 增强；预留 settings/importExport.ts 占位接口 |
| 11 | 业务模块的设置项实现（仅定义协议） | 02-asset-management / 04-ai-services / 09-model-management 等模块后续各自接入；本批次仅定义 `ModuleConfigContribution` 类型与 1 个 mock 注册示例 |

### 1.5 In-Scope 增量（2026-07-07 第二增量批次 — C14 Tab 拖拽吸附 vscode 化）

> **变更类型**：ADDITIVE（增量）非 BREAKING（破坏性）。原 §1.1 (C1-C10) + §1.3 (C11-C13) 全部保留不变，本节追加 5 项用于对齐 vscode DnD 体验。
> **触发原因**：用户浏览器验证后反馈「Tab 拖拽吸附体验与 vscode 差距太大」。基于对 `D:\workspace\ai-github\vscode` 仓库（已 gitnexus 索引）的差距分析，确认 5 个核心差异（详见 §16.5 4 状态原型）。
> **范围决策**：用户选择「全量对齐 vscode（Recommended）」。
> **参考 vscode 关键文件**：
> - `src/vs/base/browser/dnd.ts`（DnD 基础设施）
> - `src/vs/base/browser/ui/dnd/dnd.ts`（DropOverlay / DropIndicator 类）
> - `src/vs/workbench/browser/parts/editor/editorDropOverlay.ts`（overlay 渲染）
> - `src/vs/workbench/browser/parts/editor/editorDropIndicator.ts`（视觉绘制）
> - `src/vs/workbench/contrib/dnd/browser/dnd.ts`（通用 DnD + split 逻辑）

| # | 范围项 | 关联差异 | 说明 |
|---|--------|:--------:|------|
| 14 | **DropOverlay 全屏透明覆盖层**（C14.1） | 差异 1（P0 缺失） | 新增 `<DropOverlay>` 组件：固定定位 `position: fixed; inset: 0` 覆盖整个视口（z-50）；仅在 `draggingTab !== null` 时挂载；内部承载 `<SplitPreview>` 高亮矩形 + 浮层 `cursor` 状态；参考 vscode `editorDropOverlay.ts` |
| 15 | **25%/75% 阈值重写**（C14.2） | 差异 2（P1 偏严） | `computeDropZone` 新增可选参数 `thresholds = { colLeft: 0.25, colRight: 0.75, rowTop: 0.25, rowBottom: 0.75 }`；中间 50% 区域是 center，左右各 25% 是 left/right；默认值对齐 vscode；原 33% 阈值通过 options 兼容保留 |
| 16 | **边缘磁吸行为**（C14.3） | 差异 3（P0 缺失） | 鼠标进入 DropOverlay 后立即做 `getElementFromPoint` 命中检测；命中目标 Leaf 边缘 ≤ 25% 区域 → 高亮 preview + 自动 `cursor: move`；命中中心 50% → 高亮 center + `cursor: copy`；自动吸附无延迟 |
| 17 | **SplitPreview 实时预览**（C14.4） | 差异 5（P1 缺失） | 拖到 split 区域时 DropOverlay 内部 `<SplitPreview>` 实时显示高亮矩形（蓝色背景 + 虚线边框）；矩形位置/大小 = 目标 Leaf 的 50% 区域；释放前用户能精确预知分屏结果 |
| 18 | **Ghost image 样式优化**（C14.5） | 差异 4（P2 粗糙） | 自定义 `<DragGhost>` 组件：克隆 Tab 内容为 div（不再用 cloneNode），添加边框 `border border-primary` + 圆角 `rounded-md` + 阴影 `shadow-xl` + 字体样式一致；透明度 0.85；跟手位置在 `pointermove` 中更新（原生 DnD `setDragImage` 静态限制的兜底） |

### 1.6 Out of Scope 增量（2026-07-07 第二增量批次 — C14）

> **原则**：原 §1.2 (1-7) + §1.4 (8-11) 全部保留，本节追加 4 项明确排除。

| # | 排除项 | 原因 / 处理方 |
|---|--------|---------------|
| 12 | 嵌套 split 预览（vscode 支持嵌套多层 SplitPreview 链） | 本批次先做平级 split；嵌套预览涉及 SplitNode 递归渲染性能问题，留待 C15+ 评估 |
| 13 | DropOverlay 动画过渡（vscode 有 fade in/out 200ms） | 本批次直接显隐（`display: none` / `display: block`）；动画过渡会与现有 CSS 变量主题切换产生 transition 冲突 |
| 14 | 自定义 Tab 排序（vscode 支持 tab reorder 拖拽排序） | 本批次只做 split，不做 reorder；reorder 是 C15+ 范围（与 split 不同的 UX 语义） |
| 15 | DropOverlay 主题适配（深色/浅色/Custom theme） | 本批次先用蓝色硬编码 `bg-blue-500/30 + border-blue-500`；主题适配涉及 4+ 套配色 token，单独 change 评估 |

### 1.7 In-Scope 增量（2026-07-09 第三增量批次 — C15 Workbench 布局 4 个回归 Bug 修复）

> **变更类型**：ADDITIVE（增量）非 BREAKING（破坏性）。原 §1.1 (C1-C10) + §1.3 (C11-C13) + §1.5 (C14.1-C14.5) 全部保留不变，本节追加 4 项用于修复用户浏览器验证后发现的 4 个 Workbench 布局回归问题。
> **触发原因**：用户浏览器验证（C14 复评通过后）反馈 4 个新问题（Tab 双行显示 / 拖动分屏中间线抖动 / 二次分屏变黑 / 分屏后 tab 没有 per-pane 分组）。实现已在 working tree 完成（4 个 src 文件修改 + 2 个 src 测试文件新增/扩展），本批次**仅补写文档 + Contract + 闭环 + State Card**，不动实现代码。
> **范围决策**：4 个回归 bug 一律按"最小修复 + 现有契约兼容"原则，禁止借机重构或扩展。
> **修复落地点**（仅供追踪，实现已 OK）：
> - `src/components/layout/DesktopShell.tsx` — 条件渲染顶部 global TabBar
> - `src/components/layout/TabPane.tsx` — 恢复 per-leaf WorkbenchTabBar
> - `src/components/layout/WorkbenchTabBar.tsx` — 新增 `leafScope` prop 支持 per-leaf 渲染
> - `src/components/layout/SplitRoot.tsx` — wrapper 强制 flex 容器 + SplitResizeHandle 缓存容器尺寸

| # | 范围项 | 关联 Bug | 说明 |
|---|--------|:--------:|------|
| 19 | **TabPane per-leaf TabBar 恢复**（C15-1）| Bug 1（双行显示）/ Bug 4（per-pane 分组） | `TabPane` 内部直接 `import WorkbenchTabBar` 并通过 `leafScope={{ leafId, tabs }}` 渲染该 Leaf 的 tabs；`DesktopShell` 在 `root.type === 'leaf'` 时才挂载顶部 global TabBar，split 模式下隐藏避免重复；分屏后每个 pane 顶部有独立 tab 栏（VSCode 风格分组） |
| 20 | **SplitResizeHandle 拖动无抖动**（C15-2）| Bug 2（中间线抖动） | `mousedown` 时一次性用 `e.currentTarget.parentElement` 锁定 split 容器并缓存 `clientWidth/Height` 到 `containerSizeRef`；`mousemove` 期间 RAF 直接读 ref 不读 DOM（无 reflow）；拖拽期间不归一化 sizes（避免连续 setState 触发 re-render 抖动）；`mouseup` 才统一归一化保证 total=100；找不到容器或 `size <= 0` → 放弃整个拖拽 |
| 21 | **嵌套 split wrapper 强制 flex 容器**（C15-3）| Bug 3（二次分屏黑屏） | `SplitRoot` 渲染 Split 时，每个 child 的 wrapper div 强制添加 `flex flex-col`（不只是 `overflow-hidden`）；wrapper 是 flex 容器 → TabPane 内的 `flex-1` 生效 → 嵌套分屏新面板高度填满 wrapper，不再坍缩为深色 `bg-background`（"黑屏"） |
| 22 | **mousedown 容器解析的硬编码兜底移除**（C15-2 衍生）| Bug 2 衍生 | 删除原 `ev.target.closest('.flex')?.clientWidth ?? 800` 的硬编码 fallback；`ev.target` 在 mousemove 时会切到子元素导致 closest 找错容器（引发 800/600 错误值导致 delta 转换失真）；新方案用 mousedown 时锁定的 parentElement（handle 的直接父元素即 split 容器），整个拖拽期间复用 |

### 1.8 Out of Scope 增量（2026-07-09 第三增量批次 — C15）

> **原则**：原 §1.2 (1-7) + §1.4 (8-11) + §1.6 (12-15) 全部保留，本节追加 4 项明确排除（C15 修复边界外的事不做）。

| # | 排除项 | 原因 / 处理方 |
|---|--------|---------------|
| 16 | 拖动分屏线时的实时 DropOverlay 提示（拖到 split 边界时显示比例气泡） | C15 只修"抖动"，不做"增强提示"；实时气泡是 C16+ 范围（涉及 layoutStore 新增 ephemeral 状态 + ResizeHandle 注入额外 DOM） |
| 17 | 嵌套 split（split 内嵌 split）下 TabBar 嵌套的视觉分组颜色（vscode 用深浅灰区分嵌套层级） | C15 只修"二次分屏黑屏"（让内容渲染出来），嵌套层级的视觉分组由 C16+ 处理（涉及 CSS 变量 + 主题适配） |
| 18 | 拖动分屏线时的键盘微调（← → 每次 ±1%） | C15 范围是鼠标拖动稳定性；键盘微调需 `SplitResizeHandle` 新增 `onKeyDown` 处理 + 无障碍 focus 环，是独立的可访问性增强 |
| 19 | 顶部 global TabBar 与 per-leaf TabBar 切换时的淡入淡出过渡 | C15 是"出现/消失"硬切换（条件渲染）；过渡动画涉及 `framer-motion` 或 CSS transition keyframes，与现有主题 transition 冲突，单独批次评估 |

---

## 2. 已知现状

读取仓库时的实际状态（`2026-07-06`）：

| 文件 | 当前状态 | 本 change 处理方式 |
|------|----------|------------------|
| `src/App.tsx` | 使用 `AppShell` 包裹 9 个路由页面 | 保留路由入口；`AppShell` 内部改为 Workbench 布局；建议增加路由重定向 `/assets` → `/workbench?module=assets` |
| `src/components/layout/AppShell.tsx` | 当前为合法 TSX（简单 TitleBar + Sidebar + Outlet + StatusBar） | 用户反馈曾出现 Markdown 异常；若实施前仍发现异常内容，必须先作为 **blocker** 修复后再继续 |
| `src/components/layout/Sidebar.tsx` | 左侧固定 256px 导航栏，含固定菜单 + 插件菜单 | 职责改为 **Sidebar 抽屉容器**；导航入口迁移到 ActivityBar；插件菜单通过 `moduleRegistryStore` 动态注册 |
| `src/components/layout/TitleBar.tsx` | 顶部应用标题 + 路由 Tab 导航 | 职责改为 **全局应用标题 + 全局控制（搜索、命令面板入口）+ 窗口按钮占位**；路由/模块页签迁移到 `WorkbenchTabBar` |
| `src/components/layout/StatusBar.tsx` | 底部状态栏（就绪指示 + 版本） | 复用并扩展，增加连接状态、资产计数、任务队列、模型选择等上下文信息 |
| `src/shared/stores/layoutStore.ts` | 已存在（01） | 扩展字段：Sidebar 宽度/折叠、BottomPanel 高度/展开、RightPanel 宽度、移动端断点 |

> **注意**：本 change 不删除上述组件，而是重新定义其职责，保证现有引用（`App.tsx`、`main.tsx`）在短期内仍可编译，降低重构风险。

---

## 3. 去重报告（30% 规则）

| 对比对象 | 重叠度 | 判定 |
|----------|--------|------|
| vs `00-base-prepare` | 5%（仅项目初始化与基础 CSS 变量） | 新建 |
| vs `01-scaffold-foundation` | 25%（目录结构、shadcn/ui 组件、部分 layoutStore 字段） | 新建（布局模型从「单页路由」变为「Workbench 盒型」） |
| vs `02-asset-management` | 10%（AssetsPage 将作为第一个被嵌入的模块） | 候选（正常模块边界：02 消费本 change 的容器） |
| vs `03-default-asset-mount` | 0% | 新建 |
| vs `04-ai-services` | 0% | 新建 |
| vs `05-task-queue` | 5%（BottomPanel 预留队列/日志 Tab） | 候选（05 消费 BottomPanel 占位） |
| vs `06-tag-system` | 0% | 新建 |
| vs `07-diagnostic-feedback` | 0% | 新建 |

**结论**：核心需求（VS Code 式盒型布局、ActivityBar + Sidebar + 多 Tab + 拖拽分屏 + BottomPanel）与现有 change 无实质重叠，直接新建 `10-app-shell`。与 `02`/`05` 的交叉点属于正常「容器 ↔ 模块」消费关系，通过模块注册协议解耦。

### 3.1 增量去重报告（30% 规则 — 2026-07-07 增量批次）

> **目的**：在原 §3 基础上评估 C11/C12/C13 与现有 change 的重叠度，确保 30% 规则不违反。

| 对比对象 | 与 C11 (Tab DnD 修复) 重叠度 | 与 C12 (诊断模块) 重叠度 | 与 C13 (系统设置) 重叠度 | 总体判定 |
|----------|:----------------------------:|:------------------------:|:------------------------:|----------|
| vs `00-base-prepare` | 0% | 0% | 0% | 新建（无重叠） |
| vs `01-scaffold-foundation` | 5%（仅 pluginStore 类型与注册机制） | 5%（pluginStore 类型） | 10%（localStorage 持久化模式） | 候选（与 pluginStore 体系协调） |
| vs `02-asset-management` | 0% | 0% | 0% | 新建（02 自身未实现设置项） |
| vs `04-ai-services` | 0% | 0% | 0% | 新建 |
| vs `05-task-queue` | 0% | 0% | 0% | 新建 |
| vs `06-tag-system` | 0% | 0% | 0% | 新建 |
| vs `07-diagnostic-feedback` | 0% | **15%**（diagnostic 路由 / 诊断事件总线复用） | 0% | 候选（C12 复用 07 的诊断组件 + 事件总线，但由 10 负责注册） |
| vs `09-model-management` | 0% | 0% | 0% | 新建（09 暂无设置项需求） |
| vs 自身原 §1.1（C1-C10） | **30%**（DnD 修复触及原 C5 拖拽分屏，但本批次只修复既有 bug，不扩展拖拽模型） | **5%**（A 级接入复用原 C10 模块注册协议） | **15%**（设置页 UI 复用原 C4 WorkbenchArea 作为容器） | 边界声明（见下） |

**边界声明**：

1. **C11 与 C5 的边界**：C5（拖拽分屏）已实现但存在 2 个 BUG（无高亮 / 高亮不响应）。C11 属于 **BUG 修复 + 行为契约明确**，**不扩展**新的拖拽模型、落点规则或九宫格几何算法。`computeDropZone` / `normalizeZone` 函数签名不变。
2. **C12 与 C7/C10 的边界**：C7（diagnostic-feedback）已实现 `DiagnosticTestPage` 路由（`/diagnostic-test`），但未注册为 Workbench 模块。C12 属于 **注册协议合规化**（将独立路由页面转化为 Workbench 模块），**不修改**诊断业务逻辑（仍由 07 拥有）。
3. **C13 与 C4 的边界**：C4（WorkbenchArea）提供模块容器；C13 是 **Workbench 内部的一个新模块**（`system-settings`），不是新的顶层布局。系统设置页注册为 `system-settings` 模块后，**遵循与资产/AI 服务模块相同的协议**。
4. **C13 与 layoutStore 的边界**：C13 引入 `useAppConfigStore`（**新** Store），用于应用配置（theme / 开关 / 业务模块贡献项）。`layoutStore` 仍负责 Workbench 几何状态（宽度/高度/折叠）。两者 **不重叠**：
   - `layoutStore` = 容器几何（持久化到 `amh.workbench.*`）
   - `useAppConfigStore` = 应用配置（持久化到 `aigc-app-config-v1`）

**结论**：C11/C12/C13 与原 C1-C10 不构成 70%+ 合并阈值；与 01/07 的重叠属于正常「框架 ↔ 业务模块」消费关系，通过 `ModuleConfigContribution` 协议解耦。**直接增量到 10-app-shell**（不新建 11-system-settings，与任务背景决策一致）。

---

## 4. 参考文档继承与裁剪

### 4.1 与 `AIGCMediaHubAlpah/docs/prototypes/app-layout.md` 的继承 / 裁剪

| 继承项 | 说明 |
|--------|------|
| 左侧可折叠导航栏 | 保留「可展开/收起」的左侧区域概念，但升级为 **ActivityBar + Sidebar 抽屉** 两层结构 |
| 底部 AIGC 操作栏 | 保留底部固定区域概念，但升级为 **可折叠、可拖拽高度、多 Tab 的 BottomPanel** |
| 移动端汉堡菜单 | 保留 `<768px` 隐藏导航、使用汉堡菜单的降级策略 |
| 暗色主题与工业风格 | 保留深色背景、紧凑面板、Lucide 图标 |

| 裁剪项 | 说明 |
|--------|------|
| 左侧导航仅作路由切换 | 改为 ActivityBar 触发模块级 Sidebar + 打开模块 Tab |
| 顶部「各页面自定义 TopBar」 | 改为 Workbench 统一的 `WorkbenchTabBar` + 模块内部 `Toolbar`；避免每个页面重复画标题 |
| 简单单页内容区 | 改为可多开、可分屏的 `WorkbenchArea` |
| 底部固定高度的 AIGC 栏 | 改为可折叠、可切换 Tab 的 BottomPanel，给日志/终端/队列预留空间 |

### 4.2 与 `docs/references/REASONIX/layout-revamp/design.md` 的继承 / 裁剪

| 继承项 | 说明 |
|--------|------|
| TitleBar 作为全局顶栏 | 保留 TitleBar 位于最顶部，但 AIGC Media Hub 不需要 Reasonix 的「7 种模式切换」，改为应用标题 + 全局搜索/命令面板入口 |
| 左侧 TaskPanel 概念 | 迁移为 **按模块组织的 Sidebar 抽屉**（资产模块展示 MountTree/Filter，AI 服务模块展示端点列表） |
| 中心 Editor + Tab 机制 | 迁移为 **WorkbenchArea**：每个模块是一个 Tab，支持拖拽到上下左右分屏 |
| RightPanel 右侧辅助面板 | 保留右侧 260px 辅助面板，作为 Lightbox 元数据 / 标签 / 属性的扩展位 |
| BottomPanel 可折叠底部面板 | 完整保留：日志/终端/输出/问题/队列 Tab |
| 状态管理 5 Store 拆分思想 | 保留「按职责拆 Store」原则，具体 Store 名称根据 AIGC Media Hub 场景调整 |
| DOM 缓存与 Tab 切换优化思想 | 保留后台 Tab 可 `display:none` 或 `content-visibility` 缓存，但具体实现由模块决定 |

| 裁剪项 | 说明 |
|--------|------|
| AgentChat / Builder 面板 | AIGC Media Hub 当前阶段不需要代码编辑器内的 Agent Chat，Agent 能力通过插件/任务模块接入 |
| Monaco / xterm.js 编辑器 | 明确不引入；终端/日志仅预留 Panel 与占位组件 |
| LSP / 诊断问题 / Git 集成 | 不属于 AIGC Media Hub MVP 范围，BottomPanel 的「问题」Tab 先作为占位 |
| Wails 绑定 / Go 后端 | 项目使用 Tauri v2 + Rust Axum，前端通过 HTTP/SSE 通信；本 change 为纯前端布局 |
| 会话缓存（Session Cache）与 TaskPanel 的会话树 | 替换为模块级 Tab 与分屏模型 |

---

## 5. 与 VS Code / Trae 布局的对比

| 区域 | VS Code | Trae IDE | AIGC Media Hub（本 change） |
|------|---------|----------|----------------------------|
| 左侧 | ActivityBar + Explorer/Search/SCM 等 Sidebar | 对话任务列表 + 文件 | **ActivityBar** 显示模块图标；点击展开对应模块的 **Sidebar 抽屉** |
| 中上 | 文件 Tab 栏 | 文件/对话 Tab 栏 | **WorkbenchTabBar** 显示打开的模块 Tab，支持关闭/右键/拖拽 |
| 中心 | 编辑器（主体） | Chat (左) + Editor (右) | **WorkbenchArea** 渲染模块内容；支持上下左右分屏 |
| 右侧 | 辅助面板（Outline、Copilot 等） | 文件树 / 检查器 / Skills | **RightPanel** 预留：Lightbox 元数据、标签、属性（Phase 1 可占位） |
| 底部 | Terminal / Output / Problems / Debug Console | Terminal / Output | **BottomPanel**：日志、终端、输出、问题、队列 |
| 顶部 | Title Bar + Menu Bar | Title Bar + 模式切换 | **TitleBar** 应用标题 + 全局搜索 + 命令面板入口 |
| 底部栏 | Status Bar | Status Bar | **StatusBar** 复用扩展：连接状态、资产数、任务队列、模型 |
| 核心隐喻 | 文件编辑器 | AI 编码助手 | **AIGC 创作工作台**：资产、AI 服务、任务、标签一体化 |
| AI 集成 | Copilot 扩展 | 原生 Chat | 通过任务队列 + 插件机制原生集成，Agent 能力后续由插件提供 |

---

## 6. 关键架构组件树

```
App.tsx
└── AppShell (Workbench 容器)
    ├── TitleBar                # 应用标题 + 全局搜索/命令面板 + 窗口按钮占位
    ├── WorkbenchLayout
    │   ├── ActivityBar         # 模块图标栏，48px，可点击切换 Sidebar
    │   ├── Sidebar             # 左侧详情抽屉容器
    │   │   ├── SidebarHeader   # 模块标题 + 折叠按钮
    │   │   ├── SidebarTabBar   # Explorer / Search / Filter 等内 Tab
    │   │   └── SidebarContent  # 模块注册的 Sidebar 组件（如 MountTree / TypeFilter）
    │   ├── ResizeHandle (V)    # 调整 Sidebar 宽度
    │   ├── CenterArea
    │   │   ├── WorkbenchTabBar # 中间顶部模块 Tab 栏
    │   │   ├── WorkbenchArea   # 多 Tab / 分屏区域
    │   │   │   └── SplitRoot   # 递归分屏节点：Leaf 或 Split(row/column)
    │   │   │       ├── TabPane # 单组 Tab 容器
    │   │   │       │   ├── TabItem[]
    │   │   │       │   └── ModuleViewRenderer # 根据 moduleId 渲染对应模块主视图
    │   │   │       └── ResizeHandle (H/V) # 分屏分隔线
    │   │   └── EmptyState / WelcomePanel # 无 Tab 时展示
    │   ├── RightPanel (可选)    # 右侧辅助抽屉
    │   │   ├── RightPanelTabBar
    │   │   └── RightPanelContent
    │   └── ResizeHandle (V)    # 调整 RightPanel 宽度
    ├── BottomPanel
    │   ├── BottomPanelTabBar   # 日志/终端/输出/问题/队列
    │   ├── BottomPanelContent  # 占位组件（日志/终端/输出/问题/队列）
    │   └── ResizeHandle (H)     # 调整 BottomPanel 高度
    └── StatusBar               # 连接状态、资产数、任务队列、模型、版本
```

| 组件 | 职责 | 备注 |
|------|------|------|
| `AppShell` | Workbench 顶层容器，组合所有布局分区 | 复用现有文件名，内部重写 |
| `TitleBar` | 全局应用标题、全局搜索、命令面板入口、窗口按钮占位 | 不再承担路由导航 |
| `ActivityBar` | 展示模块图标，响应点击展开/收起 Sidebar | 48px 宽，活动模块高亮 |
| `Sidebar` | 左侧详情抽屉容器，宽度可拖拽 | 复用现有文件名，职责改为容器 |
| `SidebarHeader` | 显示当前模块名称 + 关闭/折叠按钮 | — |
| `SidebarTabBar` | Sidebar 内部 Tab 切换（如 Explorer / Search / Filter） | 模块可注册自己的 Sidebar Tab |
| `WorkbenchTabBar` | 中间顶部模块 Tab 栏，支持关闭、右键、新建、切换 | 不是路由导航 |
| `WorkbenchArea` | 中心功能区域，渲染分屏后的 Tab 组 | 核心交互区 |
| `SplitRoot` | 递归分屏布局：叶子节点（Leaf）或 Split（row/column） | 支持上下左右四向分屏 |
| `TabPane` | 一组 Tab 的容器，包含 TabItem 列表和 ModuleViewRenderer | 一个 leaf 可含多个 Tab |
| `ModuleViewRenderer` | 根据 `moduleId` 从 `moduleRegistryStore` 查找并渲染模块主视图 | 模块接入点 |
| `RightPanel` | 右侧辅助抽屉，可折叠/可拖拽宽度 | Phase 1 可占位 |
| `BottomPanel` | 底部可折叠面板，多 Tab | 预留日志/终端/输出/问题/队列 |
| `ResizeHandle` | 可拖拽的分隔线（H/V） | 复用原生 mouse/touch 事件 |
| `StatusBar` | 底部状态信息 | 复用现有文件名，扩展字段 |
| `MobileShell` | 移动端布局：汉堡菜单 + 全屏页面栈 | 响应式切换 |

---

## 7. 状态管理方案（Zustand Store 拆分）

依据 ADR-020「按职责拆分 Store，避免交叉重渲染」，本 change 引入/扩展以下 Store：

### 7.1 `layoutStore`（扩展）

```typescript
interface LayoutState {
  sidebarWidth: number;        // 默认 260, min 200, max 400
  sidebarCollapsed: boolean;   // ActivityBar 是否收起 Sidebar
  rightPanelWidth: number;     // 默认 260, min 200, max 400
  rightPanelOpen: boolean;
  bottomPanelHeight: number;   // 默认 200, min 120, max 600
  bottomPanelOpen: boolean;
  isMobile: boolean;           // < 768px
  isTablet: boolean;           // 768px ~ 1024px
  setSidebarWidth: (w: number) => void;
  toggleSidebar: () => void;
  // ...
}
```

### 7.2 `workbenchStore`（新增）

```typescript
type Tab = {
  id: string;                 // 全局唯一，如 tab-assets-001
  moduleId: string;           // 对应 moduleRegistry 中的模块
  title: string;              // 模块名或自定义标题
  icon: string;               // Lucide 图标名称
  data?: unknown;             // 模块私有 payload（如 assetId）
  dirty?: boolean;            // 是否未保存（后续扩展）
};

type LeafNode = {
  type: 'leaf';
  id: string;
  tabs: Tab[];
  activeTabId: string | null;
};

type SplitNode = LeafNode | {
  type: 'split';
  id: string;
  direction: 'row' | 'column';
  children: SplitNode[];
  sizes: number[];            // 百分比，和为 100
};

interface WorkbenchState {
  root: SplitNode;
  activeLeafId: string | null;
  openModule: (moduleId: string, data?: unknown) => void;
  closeTab: (tabId: string) => void;
  closeOtherTabs: (tabId: string) => void;
  closeTabsToRight: (tabId: string) => void;
  moveTab: (tabId: string, targetLeafId: string, index?: number) => void;
  splitTab: (tabId: string, zone: DropZone) => void;
  setActiveTab: (leafId: string, tabId: string) => void;
}
```

### 7.3 `panelStore`（新增）

```typescript
interface PanelState {
  activeSidebarTabByModule: Record<string, string>; // moduleId -> sidebarTabId
  activeBottomPanelTab: 'logs' | 'terminal' | 'output' | 'problems' | 'queue';
  activeRightPanelTab: 'metadata' | 'properties' | 'tags';
  setActiveSidebarTab: (moduleId: string, tabId: string) => void;
  // ...
}
```

### 7.4 `moduleRegistryStore`（新增 / 扩展 pluginStore）

```typescript
interface SidebarTabDef {
  id: string;
  label: string;
  icon: string;
  component: React.ComponentType;
}

interface ModuleDef {
  id: string;
  name: string;
  icon: string;                               // Lucide 图标名
  order?: number;
  component: React.ComponentType;             // 主视图组件
  sidebarTabs?: SidebarTabDef[];              // 模块的 Sidebar Tab 组
  rightPanelComponent?: React.ComponentType;    // 右侧辅助面板组件
}

interface ModuleRegistryState {
  modules: Map<string, ModuleDef>;
  registerModule: (module: ModuleDef) => void;
  unregisterModule: (id: string) => void;
}
```

### 7.5 Store 拆分原则

| Store | 职责 | 避免的问题 |
|-------|------|-----------|
| `layoutStore` | 纯几何状态（宽度/高度/折叠/响应式） | 避免拖拽 ResizeHandle 触发全树重渲染 |
| `workbenchStore` | Tab 打开/关闭/移动/分屏 | 避免面板折叠/展开影响 Tab 状态 |
| `panelStore` | 各面板当前 Tab 状态 | 避免 Sidebar 内 Tab 切换触发 WorkbenchArea 重渲染 |
| `moduleRegistryStore` | 模块注册表 | 避免模块列表变化影响布局几何状态 |

---

## 8. 模块注册与 `02-asset-management` 嵌入方式

### 8.1 模块注册协议（伪代码）

```typescript
// src/modules/asset/index.ts
import { registerModule } from '@/stores/moduleRegistryStore';
import { AssetsModuleView } from './AssetsModuleView';
import { AssetSidebarExplorer } from './AssetSidebarExplorer';
import { AssetSidebarFilter } from './AssetSidebarFilter';

registerModule({
  id: 'assets',
  name: '资产管理',
  icon: 'Package',
  order: 10,
  component: AssetsModuleView,         // 对应原 AssetsPage 中间 Gallery 区域
  sidebarTabs: [
    { id: 'explorer', label: '资源', icon: 'FolderOpen', component: AssetSidebarExplorer },
    { id: 'filter',   label: '筛选', icon: 'Filter',     component: AssetSidebarFilter },
  ],
});
```

### 8.2 与 `02-asset-management` 的协调

| 原 `02-asset-management` 元素 | 在 Workbench 中的映射 | 说明 |
|------------------------------|----------------------|------|
| `AssetsPage`（独立路由页面） | `AssetsModuleView`（Workbench 中可打开的 Tab/模块） | 不再作为独立路由页面，而是 Workbench 中的一个模块 |
| `AssetSidebar`（MountTree / TypeFilter） | Sidebar 抽屉中的 `sidebarTabs` | 点击 ActivityBar「资产」图标后，Sidebar 显示 Explorer / Filter |
| `Gallery`（资产网格/列表） | `ModuleViewRenderer` 渲染的 `AssetsModuleView` 主体 | 位于 Workbench 中心区域 |
| `Lightbox`（全屏预览） | 在 `AssetsModuleView` 内部以全屏遮罩打开 | 保持原有行为；`MetadataSidebar` 在 Lightbox 中保持右侧抽屉 |
| `AssetTopBar`（页面标题 + 搜索 + 全局操作） | 拆分为：Workbench 的 `WorkbenchTabBar`（标题） + `AssetsModuleView` 内部工具栏（搜索/扫描/上传） | 避免重复画页面标题栏 |
| `MetadataSidebar`（元数据） | **Phase 1**：在 Lightbox 中保持右侧 320px；**Phase 2**：可作为 Workbench `RightPanel` 的元数据 Tab | 不阻塞 Phase 1 |

### 8.3 实施顺序

1. **先完成 `10-app-shell`**：实现 ActivityBar、Sidebar、WorkbenchTabBar、WorkbenchArea、BottomPanel、StatusBar、拖拽框架、Store 拆分。
2. **再重构 `02-asset-management`**：将 `AssetsPage` 拆分为 `AssetsModuleView` + `AssetSidebarExplorer` / `AssetSidebarFilter`，并通过 `registerModule` 接入 Workbench。
3. **验证最小业务闭环**：`S1 → S5`（打开应用 → 添加挂载点 → 扫描 → 画廊 → Lightbox）在 Workbench 容器内完整跑通。

---

## 9. Tab 拖拽与分屏设计

### 9.1 拖拽目标（Nine-Zone）

每个 `TabPane` 作为落点容器，其可视区域按 3×3 划分为 9 个区域：

```
┌─────────┬─────────┬─────────┐
│ 左上    │   上    │  右上   │
│ 分屏    │  分屏   │  分屏   │
├─────────┼─────────┼─────────┤
│  左     │  中心   │   右    │
│  分屏   │  合并   │  分屏   │
├─────────┼─────────┼─────────┤
│ 左下    │   下    │  右下   │
│  分屏   │  分屏   │  分屏   │
└─────────┴─────────┴─────────┘
```

| 落点区域 | 行为 |
|----------|------|
| 中心（中间 3×3 中心格） | 将拖拽的 Tab 合并到目标 TabPane 的 Tab 列表末尾 |
| 上 / 下 / 左 / 右 | 在目标 TabPane 的对应方向新建分屏，拖拽 Tab 成为新 Leaf |
| 四角（左上/右上/左下/右下） | 按最近的主边分屏（如左上按「上」处理） |

### 9.2 拖拽实现方案

- **技术选型**：原生 HTML5 Drag and Drop API。
- **原因**：
  - 不需要第三方库即可完成 Tab 拖拽与几何落点计算；
  - 与 `react-dnd` / `dnd-kit` 相比，减少约 ~15KB 依赖；
  - Tauri 桌面环境对原生 DnD 支持良好。
- **限制**：原生 DnD 不提供拖拽过程中的实时坐标更新；通过 `dragover` 事件 + `throttle` 计算落点区域，并渲染高亮 overlay。
- **Ghost 方案**：使用 `setDragImage` 设置一个克隆的 Tab 元素（透明背景 + 投影），拖拽时显示半透明预览。

### 9.3 数据结构变更示例

```typescript
// 拖拽前：单 Leaf 含两个 Tab
{ type: 'leaf', id: 'L1', tabs: [T1, T2], activeTabId: T2.id }

// 将 T2 拖到右侧后：Split(row) 含两个 Leaf
{
  type: 'split',
  id: 'S1',
  direction: 'row',
  children: [
    { type: 'leaf', id: 'L1', tabs: [T1], activeTabId: T1.id },
    { type: 'leaf', id: 'L2', tabs: [T2], activeTabId: T2.id },
  ],
  sizes: [50, 50]
}
```

### 9.4 边界约束

- 最小分屏尺寸：每个 Leaf 宽度 ≥ 300px，高度 ≥ 200px；小于时禁止继续分屏。
- 单个 TabPane 内 Tab 数量无硬限制，但 DOM 缓存策略建议最多保留 3 个活跃/后台 Leaf（其余可卸载 DOM）。
- 拖拽自己的 Tab 到原容器中心：无操作。

---

## 10. 响应式与移动端降级

### 10.1 断点策略

| 断点 | 行为 |
|------|------|
| `≥ 1024px`（桌面） | 完整 Workbench：ActivityBar + Sidebar + WorkbenchArea + 可选 RightPanel + BottomPanel |
| `768px ~ 1023px`（平板） | Sidebar 自动折叠为 ActivityBar 模式；BottomPanel 可收起；RightPanel 自动关闭 |
| `< 768px`（移动端） | ActivityBar 隐藏；顶部显示汉堡菜单；模块切换为全屏页面栈；BottomPanel 收起 |

### 10.2 移动端页面栈

```
MobileShell
├── MobileTopBar（汉堡菜单 + 标题）
├── MobileMenuOverlay（从左侧滑出，覆盖全屏）
│   └── ModuleList（资产 / AI服务 / 任务 / 标签 / 插件）
└── MobilePageStack
    └── 当前打开的模块全屏页面
```

- 点击汉堡菜单 → 滑出模块列表。
- 选择模块 → 关闭菜单，将该模块以全屏形式渲染。
- 模块内部返回按钮 → 返回模块列表或关闭当前模块。
- 移动端不实现分屏与拖拽。

### 10.3 尺寸持久化

- Sidebar 宽度、BottomPanel 高度、RightPanel 宽度、折叠状态持久化到 `localStorage`（key 前缀：`amh.workbench.`）。
- 移动端状态不持久化，每次进入移动端使用默认全屏栈。

---

## 11. BDD Scenarios（≥ 5）

### Scenario 1: ActivityBar 展开/收起 Sidebar

```
Given 用户在桌面端，Workbench 已加载
And 当前没有打开任何模块
When 点击 ActivityBar 上的「资产」图标
Then Sidebar 从左侧展开，宽度 260px，显示资产模块的 Sidebar Tab 组（Explorer / Filter）
And ActivityBar 上的「资产」图标高亮
When 再次点击「资产」图标
Then Sidebar 收起，宽度变为 0（ActivityBar 保持 48px）
And 图标高亮消失
```

### Scenario 2: 打开模块为 Tab

```
Given 用户在桌面端，Workbench 已加载
And 当前没有打开的 Tab
When 点击 ActivityBar 上的「资产」图标
Then WorkbenchTabBar 出现「资产管理」Tab
And WorkbenchArea 渲染资产模块主视图（Gallery）
When 点击 ActivityBar 上的「AI服务」图标
Then WorkbenchTabBar 新增「AI服务」Tab
And 点击 Tab 可在两个模块之间切换
```

### Scenario 3: 拖拽 Tab 到右侧分屏

```
Given 用户已打开「资产」和「AI服务」两个 Tab
And 它们位于同一个 TabPane
When 拖拽「AI服务」Tab 到当前 TabPane 的右侧落点区域
Then WorkbenchArea 水平拆分为两个 TabPane
And 左侧保持「资产」Tab
And 右侧显示「AI服务」Tab
And 两个 Tab 可以独立关闭
```

### Scenario 4: 底部 Panel 展开与 Tab 切换

```
Given 用户在桌面端，BottomPanel 处于折叠状态
When 点击 StatusBar 左侧的展开按钮
Then BottomPanel 从底部展开，默认高度 200px
And 默认显示「日志」Tab
When 点击「队列」Tab
Then 面板内容切换为队列占位视图
When 点击面板右上角的折叠按钮
Then BottomPanel 收起，高度变为 0
```

### Scenario 5: 无 Tab 时的空状态

```
Given 用户刚打开应用，没有任何模块 Tab
When WorkbenchArea 渲染完成
Then 显示 WelcomePanel：
    - 标题：「欢迎来到 AIGC Media Hub」
    - 快捷入口：资产管理、AI服务、任务队列、标签
    - 最近打开（如有）
When 点击「资产管理」快捷入口
Then 打开资产模块 Tab，WelcomePanel 消失
```

### Scenario 6: 移动端降级

```
Given 视口宽度 < 768px
When Workbench 加载完成
Then ActivityBar 和 Sidebar 隐藏
And 顶部显示汉堡菜单 + 应用标题
When 点击汉堡菜单
Then 从左侧滑出模块列表
When 选择「资产」
Then 菜单关闭，全屏显示资产模块主视图
When 点击模块内返回按钮
Then 返回模块列表
```

---

## 12. Invariants（≥ 3）

### I1: Tab 唯一性

```typescript
∀ tab ∈ allTabs, tab.id 唯一
```
- 一个 Tab ID 只能出现一次；关闭后不可重复。

### I2: 每个 Leaf 有且仅有一个 Active Tab

```typescript
∀ leaf, leaf.tabs.length > 0 ⇒ leaf.activeTabId ∈ leaf.tabs.map(t => t.id)
∀ leaf, leaf.tabs.length === 0 ⇒ leaf.activeTabId === null
```
- 若 Leaf 中最后一个 Tab 被关闭，则该 Leaf 应从父 Split 中移除；若 root 变为空，则显示 WelcomePanel。

### I3: 面板尺寸受限于最小/最大边界

```typescript
sidebarWidth ∈ [200, 400]
rightPanelWidth ∈ [200, 400]
bottomPanelHeight ∈ [120, 600]
```
- ResizeHandle 拖拽时，任何计算出的尺寸必须 clamp 到边界内。

### I4: ActivityBar 高亮与当前模块一致

```typescript
ActivityBar 高亮的 moduleId = activeLeaf.activeTab.moduleId
```
- 当用户切换 Tab 时，ActivityBar 的高亮图标同步更新；若当前无 Tab，则无高亮。

### I5: 移动端禁用分屏与拖拽

```typescript
isMobile === true ⇒ splitRoot 只能是单个 Leaf，且禁用 DnD
```
- 移动端的 `workbenchStore.root` 始终为单 Leaf，拖拽事件被忽略。

---

## 13. E2E Scenarios（≥ 3）

### E2E-1: 资产模块嵌入工作区

```
1. 启动应用，Workbench 显示 WelcomePanel
2. 点击 ActivityBar「资产」图标
3. Sidebar 展开，显示 Explorer（MountTree）和 Filter（TypeFilter）
4. 点击「添加资产目录」→ 创建挂载点 → 扫描
5. 扫描完成后，WorkbenchArea 的 Gallery 显示资产卡片
6. 点击卡片 → Lightbox 打开，MetadataSidebar 显示元数据
```

### E2E-2: 多模块并行工作

```
1. 打开「资产」模块
2. 点击 ActivityBar「AI服务」→ 新增 AI 服务 Tab
3. 拖拽 AI 服务 Tab 到右侧 → 屏幕左右分屏
4. 在左侧资产模块中选中一个图片
5. 在右侧 AI 服务模块中提交一个图生图任务
6. 点击 BottomPanel 的「队列」Tab → 看到任务入队
7. 任务完成后，资产模块画廊自动刷新（通过事件总线）
```

### E2E-3: 响应式布局验证

```
1. 桌面端打开资产模块，Sidebar 宽度 260px
2. 将窗口宽度缩小到 900px
3. Sidebar 自动折叠，仅显示 ActivityBar
4. 继续缩小到 700px
5. 进入移动端模式：ActivityBar 隐藏，出现汉堡菜单
6. 点击汉堡菜单，选择「任务」→ 全屏显示任务模块
7. 将窗口恢复到 1200px
8. 回到桌面 Workbench，Sidebar 恢复为展开状态
```

---

## 14. AOP POST 自检（Schema QA）

| # | 检查项 | 状态 | 证据 |
|---|--------|:----:|------|
| 1 | 文档是否引用两个参考文档 | ✅ | §4 引用 `AIGCMediaHubAlpah/app-layout.md` 与 `REASONIX/layout-revamp/design.md` |
| 2 | 是否包含 VS Code / Trae 对比表 | ✅ | §5 对比表覆盖 9 个区域 |
| 3 | 组件树是否 ≥ 10 个组件 | ✅ | §6 列出 16 个组件及职责 |
| 4 | Zustand Store 拆分是否避免单 store 膨胀 | ✅ | §7 定义 4 个独立 Store |
| 5 | BDD Scenarios 是否 ≥ 5 | ✅ | §11 提供 6 个 BDD 场景 |
| 6 | Invariants 是否 ≥ 3 | ✅ | §12 提供 5 个 Invariants |
| 7 | E2E Scenarios 是否 ≥ 3 | ✅ | §13 提供 3 个 E2E 场景 |
| 8 | 是否明确 Out of Scope | ✅ | §1.2 列出 7 项明确排除 |
| 9 | 是否说明与 `02-asset-management` 嵌入方式 | ✅ | §8 详细说明映射关系与实施顺序 |
| 10 | 是否说明 ActivityBar / Sidebar / BottomPanel 行为 | ✅ | §1.1、§11 场景覆盖 |
| 11 | 是否支持拖拽 nine-zone 落点 | ✅ | §9 提供 3×3 落点图与行为表 |
| 12 | 是否包含响应式 / 移动端降级 | ✅ | §10 提供断点策略与移动端页面栈 |
| 13 | 是否明确不引入重型库 | ✅ | §9.2 说明原生 DnD 方案与原因 |
| 14 | 是否标注 AppShell 已知现状 | ✅ | §2 表格说明当前状态与处理 |
| 15 | prototypes 是否包含 5 段内容与 4+ 状态 | ✅ | `prototypes/workbench.md` 包含标题、价值主张、场景、线框图、交互表、状态表、移交清单 |

**自检结论**：✅ 15/15 通过。可以移交 implementer。

---

## 15. 增量批次（2026-07-07 — ADDITIVE）

> **背景**：基于 2026-07-06 评分 4.770 A 级归档（PROPOSAL/APPROVE）+ 2026-07-07 实测 4.840 A 级复评（Accept 门禁通过 + Commit 037e333），用户 2026-07-07 反馈 4 个问题要求修复。本节以 **ADDITIVE 增量** 形式补写 spec 行为契约，**不修改**原 §1.1-§14 任何内容。
>
> **与原 spec 关系**：原 10 项 In-Scope + 7 项 Out of Scope + 6 个 BDD + 5 个 Invariants + 3 个 E2E + S1~S7 最小闭环 + 6 个原型文件 **全部保留**；本节追加 3 项 In-Scope（§1.3）+ 4 项 Out of Scope（§1.4）+ 10 个 BDD + 5 个 Invariants + 3 个 E2E + S8~S10 闭环 + 3 个新原型 + ModuleConfigContribution 协议 + P0-1~P0-5 验证清单。

### 15.1 C11 — Tab 拖拽 DnD 修复与高亮反馈（修问题 1 + 问题 2）

#### 15.1.1 行为契约（不指定实现细节）

| 行为 | 契约 | 关联 BDD |
|------|------|:--------:|
| 拖拽开始 | 抓起 Tab → ghost 跟随鼠标 + `workbenchStore.draggingTab` 被设置 + DropZoneOverlay 渲染条件就绪 | BDD-DND-01~03 |
| 拖拽中（hover 目标 TabPane） | 九宫格高亮实时跟随鼠标位置（rAF 节流 50ms） | BDD-DND-01, BDD-DND-02 |
| 落点「中心」 | 蓝色高亮 + 「合并到此处」提示；释放 → `moveTab` | BDD-DND-02 |
| 落点「左/右」 | 蓝色高亮 + 「分屏到左/右」提示；释放 → `splitTab` 水平分屏 | BDD-DND-01 |
| 落点「上/下」 | 蓝色高亮 + 「分屏到上/下」提示；释放 → `splitTab` 垂直分屏 | (同 BDD-DND-01) |
| 落点「四角」 | 按最近主边映射（topLeft/topRight → 上，bottomLeft/bottomRight → 下） | (同 BDD-DND-01) |
| 边界拒绝（Leaf 宽 < 600） | 灰色 + `cursor: not-allowed` + tooltip「当前区域宽度不足，最小 600px」 | BDD-DND-03 |
| 拖拽结束 | draggingTab/dropZone 状态清空 + ghost 移除 | INV-DND-02 |
| ESC 取消 | 同「拖拽结束」 | (通用) |
| 跨 Leaf 拖拽 | sourceLeafId ≠ targetLeafId → 移动到目标 Leaf | (通用) |
| 同 Leaf 排序 | sourceLeafId === targetLeafId + zone === 'center' → no-op；其他 zone → splitTab | (通用) |

#### 15.1.2 状态契约（workbenchStore 增量字段）

```typescript
interface WorkbenchState {
  // 已有字段保留...
  draggingTab: { tabId: string; leafId: string; moduleId: string } | null;
  dropZone: { zone: DropZone; targetLeafId: string; denied: boolean } | null;  // ← 必须存在
  setDropZone: (info: WorkbenchState['dropZone']) => void;                    // ← 必须暴露
  setActiveTab: (leafId: string, tabId: string) => void;                       // 已有，但订阅方式必须响应式
}
```

#### 15.1.3 Tab 高亮响应式订阅（修问题 2）

**症状**：`WorkbenchTabBar.tsx` 第 33-51 行 `effectiveActiveTabId` useMemo 依赖只有 `[activeLeafId, tabs]`，通过 `useWorkbenchStore.getState()` 直读 state；当 `setActiveTab` 改变 `activeTabId` 时（同 Leaf 内 tabs 数组引用不变），useMemo 不重算，导致高亮不更新。

**契约**（不指定实现细节）：

```typescript
// 必须满足：WorkbenchTabBar 高亮的 Tab ID === workbenchStore 中 activeLeaf.activeTabId
// 任何 activeTabId 变化（同 Leaf 内 / 跨 Leaf）必须触发 WorkbenchTabBar 重渲染
// 推荐实现（Zustand 5 响应式订阅）：useWorkbenchStore(useShallow(s => ({ activeLeafId: s.activeLeafId, activeTabId: s.root...activeTabId })))
```

---

### 15.2 C12 — 诊断模块注册 + 配置开关（修问题 3）

#### 15.2.1 行为契约

| 行为 | 契约 |
|------|------|
| 默认配置 | `useAppConfigStore.ui.diagnosticModuleEnabled === true` → ActivityBar 显示「Activity」图标 |
| 关闭配置 | `useAppConfigStore.ui.diagnosticModuleEnabled === false` → ActivityBar 不渲染该图标 |
| 配置切换 | 在系统设置页面关闭后 → ActivityBar 实时移除图标（无需刷新） |
| 路由兼容 | 原独立路由 `/diagnostic-test` **保留**作为 fallback（即使关闭配置仍可通过 URL 访问，但 ActivityBar 图标不可见） |

#### 15.2.2 模块注册契约（A 级接入）

```typescript
// src/shared/module-registry.tsx 新增条目
{
  id: 'diagnostic',
  name: '诊断',
  icon: 'Activity',     // Lucide 图标（已在 module-integration.md §2.2 定义）
  order: 200,           // 靠后位置
  component: React.lazy(() => import('@/pages/DiagnosticTestPage')),
  sidebarTabs: [
    {
      id: 'overview',
      label: '概览',
      icon: 'Activity',
      component: React.lazy(() => import('@/components/diagnostic/DiagnosticOverview')),
    },
  ],
}
```

#### 15.2.3 useAppConfigStore 类型契约

```typescript
// src/shared/stores/appConfigStore.ts（新增）
interface AppConfigState {
  // === UI 容器配置（10-app-shell 拥有）===
  ui: {
    theme: 'light' | 'dark' | 'system';               // 默认 'system'
    diagnosticModuleEnabled: boolean;                  // 默认 true
  };
  // === Workbench 配置（迁移自 layoutStore，仅管理配置项）===
  workbench: {
    sidebarWidth: number;                              // 默认 260，[200, 400]
    bottomPanelHeight: number;                         // 默认 200，[120, 600]
    mobileBreakpoint: number;                          // 默认 768
  };
  // === 编辑器配置（预留）===
  editor: {
    fontSize: number;                                  // 默认 14，[10, 24]
  };
  // === 业务模块贡献 ===
  contributions: ModuleConfigContribution[];           // 动态注册

  setUiTheme: (theme: 'light' | 'dark' | 'system') => void;
  setDiagnosticEnabled: (enabled: boolean) => void;
  registerContribution: (c: ModuleConfigContribution) => void;
  unregisterContribution: (moduleId: string) => void;
  // 通用更新
  update: <K extends keyof AppConfigState>(key: K, value: AppConfigState[K]) => void;
}
```

**持久化**：Zustand `persist` 中间件 → localStorage key `aigc-app-config-v1`。

---

### 15.3 C13 — 系统设置中心（修问题 4）

#### 15.3.1 行为契约

| 行为 | 契约 |
|------|------|
| 入口 | ActivityBar 底部齿轮图标（Settings / Cog）→ 点击 → `workbenchStore.openModule('system-settings')` |
| 页面结构 | 左侧分类导航（外观/工作台/编辑器/扩展/关于）+ 右侧设置项列表 + 顶部搜索框 |
| 类别 | **外观**（主题 light/dark/system） / **工作台**（Sidebar 宽度 / BottomPanel 高度 / 移动端断点 / 诊断模块开关） / **编辑器**（字号，预留） / **扩展**（ModuleConfigContribution 注入项） / **关于**（版本/链接） |
| 设置项类型 | 开关（boolean toggle） / 下拉（select enum） / 滑块（slider） / 输入（text/number） |
| 持久化 | 所有更改立即写入 `useAppConfigStore` → localStorage `aigc-app-config-v1` |
| 响应式 | 设置页面是 Workbench 内的模块，遵循 10-app-shell 全部响应式规则（无独立布局） |

#### 15.3.2 ModuleConfigContribution 协议契约

```typescript
// src/shared/types/moduleConfigContribution.ts（新增）
type ConfigControlType = 'switch' | 'select' | 'slider' | 'text' | 'number';

interface ConfigFieldDef {
  key: string;                          // 配置项 key（如 'ai.timeout'）
  label: string;                        // 显示标签
  description?: string;                 // 描述（hover tooltip）
  type: ConfigControlType;              // 控件类型
  defaultValue: unknown;                // 默认值
  options?: Array<{ value: string | number; label: string }>;  // 仅 type='select'
  min?: number;                         // 仅 type='slider' / 'number'
  max?: number;
  step?: number;
}

interface ConfigCategoryDef {
  id: string;                           // 类别 ID（'ai' / 'assets' / 'editor'）
  label: string;                        // 类别显示名
  fields: ConfigFieldDef[];
}

interface ModuleConfigContribution {
  moduleId: string;                     // 贡献方模块 ID
  moduleName: string;                   // 贡献方模块名（显示在类别下）
  order?: number;                       // 类别排序
  categories: ConfigCategoryDef[];      // 贡献的类别
}
```

**示例（mock 注册）**：

```typescript
// src/shared/module-registry.tsx 末尾
import { useAppConfigStore } from '@shared/stores/appConfigStore';

registerAllModules();
registerAllConfigContributions();

function registerAllConfigContributions() {
  const { registerContribution } = useAppConfigStore.getState();
  registerContribution({
    moduleId: 'ai-services',
    moduleName: 'AI 服务',
    order: 100,
    categories: [
      {
        id: 'ai',
        label: 'AI 服务',
        fields: [
          { key: 'ai.timeout', label: '请求超时（秒）', type: 'number', defaultValue: 60, min: 10, max: 300 },
          { key: 'ai.retryCount', label: '失败重试次数', type: 'number', defaultValue: 3, min: 0, max: 10 },
        ],
      },
    ],
  });
}
```

**注册时机**：`registerAllModules()` 之后调用一次（应用启动时）；业务模块若需 lazy 注册，可在模块 mount 时调用 `registerContribution`。

---

### 15.4 新增 BDD Scenarios（C11/C12/C13 共 10 个）

> **原则**：原 §11 的 6 个 BDD 全部保留（BDD S1~S6），本节新增 BDD-DND-01~03、BDD-HL-01~02、BDD-DIAG-01~02、BDD-SET-01~03 共 10 个。

#### BDD-DND-01: 拖拽 Tab 到目标 Leaf 右侧 1/3 → 右侧半透明高亮 + 分屏

```
Given 桌面端已打开「资产」和「AI服务」两个 Tab
And 它们位于同一个 TabPane
When 用户拖拽「AI服务」Tab 进入目标 TabPane 右侧 1/3 区域
Then DropZoneOverlay 出现，右侧格子蓝色半透明高亮（bg-blue-500/30 + 边框）
And 鼠标右移到右侧 2/3 区域 → 高亮保持右侧（不在中心）
And 释放鼠标 → root 变为 Split(row) 含 2 个 Leaf
And 左侧 Leaf 保留「资产」Tab，右侧 Leaf 含「AI服务」Tab
And 拖拽状态清空：draggingTab === null，dropZone === null
```

#### BDD-DND-02: 拖拽 Tab 到目标 Leaf 中心 1/3 → 中心高亮 + 合并

```
Given 桌面端已打开「资产」和「AI服务」两个不同 Leaf
When 用户拖拽「AI服务」Tab 进入目标 Leaf 中心 1/3 区域
Then DropZoneOverlay 出现，中心格子高亮
And 释放鼠标 → moveTab 执行，源 Leaf 移除「AI服务」Tab
And 目标 Leaf tabs 数组末尾追加「AI服务」Tab
And 目标 Leaf activeTabId 切换为新 Tab
And sourceLeaf 仍是合法 Leaf（即使只剩 1 个 Tab）
```

#### BDD-DND-03: 目标 Leaf 宽度 < 600 → 拒绝分屏（红色禁止标记）

```
Given 桌面端 Sidebar 宽度 200，目标 TabPane 宽度 < 600px
When 用户拖拽 Tab 到目标 TabPane 任意非中心区域
Then DropZoneOverlay 出现，但所有非中心格子变灰 + cursor: not-allowed
And 释放鼠标 → splitTab 被拒绝（console.warn + no-op）
And root 不变，布局保持
And 显示 tooltip「当前区域宽度不足，最小 600px」
```

#### BDD-HL-01: 单 Leaf 内有 3 个 Tab，点击第 2 个 → 高亮从第 1 切到第 2

```
Given WorkbenchTabBar 渲染「资产管理 / AI服务 / 任务队列」3 个 Tab
And activeTabId === tab-assets
When 用户点击第 2 个 Tab「AI服务」
Then activeTabId 切换为 tab-ai
And WorkbenchTabBar 重渲染
And 第 2 个 Tab 显示高亮（蓝色下划线 + bg-background）
And 第 1 个 Tab 取消高亮
And 「AI服务」模块视图渲染到 WorkbenchArea
```

#### BDD-HL-02: 2 个 Leaf 各自有 activeTab，切换 activeLeafId → 高亮跟随

```
Given 桌面端水平分屏：左 Leaf activeTab=资产，右 Leaf activeTab=AI服务
And WorkbenchTabBar 当前显示左 Leaf 的 tabs（含「资产 / 任务队列」）
When 用户在 WorkbenchArea 中点击右 Leaf（或按快捷键切到右 Leaf）
Then activeLeafId 切换为右 Leaf ID
And WorkbenchTabBar 显示右 Leaf 的 tabs（含「AI服务」）
And WorkbenchTabBar 高亮 = 右 Leaf activeTab = 「AI服务」
And WorkbenchArea 渲染 AI 服务模块（无变化，因为本来就是 AI 服务）
```

#### BDD-DIAG-01: 默认配置下 ActivityBar 显示诊断图标

```
Given 应用首次启动，useAppConfigStore.ui.diagnosticModuleEnabled === true
When ActivityBar 渲染
Then 诊断图标（Activity）显示在 ActivityBar 列表中
And 顺序为已注册模块的 order 排序（200）
And 点击图标 → 打开 DiagnosticTestPage Tab
And DiagnosticTestPage 完整渲染
```

#### BDD-DIAG-02: 配置 `ui.diagnosticModuleEnabled = false` → 诊断图标消失

```
Given 应用已启动，ActivityBar 显示诊断图标
When 用户在系统设置页面关闭「诊断模块」开关
Then useAppConfigStore.ui.diagnosticModuleEnabled 立即变为 false
And ActivityBar 订阅配置变化，诊断图标从 DOM 移除
And 不影响其他模块（资产/AI服务/任务/标签/插件/系统设置图标仍显示）
And 持久化到 localStorage 'aigc-app-config-v1'
And 刷新页面后，配置仍为 false，图标仍不显示
```

#### BDD-SET-01: 点击 ActivityBar 齿轮 → 打开系统设置页面

```
Given 桌面端 Workbench 加载完成
When 用户点击 ActivityBar 底部齿轮图标
Then system-settings 模块被打开
And WorkbenchTabBar 新增「系统设置」Tab
And WorkbenchArea 渲染 SystemSettingsPage
And 默认显示「工作台」分类
```

#### BDD-SET-02: 修改 `ui.theme = dark` 并刷新 → 配置持久化生效

```
Given 系统设置页面已打开，「外观」分类可见
When 用户选择「主题」下拉框 = 「深色」
Then useAppConfigStore.ui.theme 立即变为 'dark'
And 整个应用所有面板背景立即切换为深色（CSS 变量响应）
And 持久化到 localStorage 'aigc-app-config-v1'
When 用户按 F5 刷新页面
Then 页面重新加载，主题仍为 'dark'（持久化生效）
And 没有任何视觉闪烁
```

#### BDD-SET-03: 业务模块通过 `ModuleConfigContribution` 注册设置项 → 出现在对应分类下

```
Given AI 服务模块已注册 ModuleConfigContribution（含「请求超时」「失败重试」2 个字段）
When 用户打开系统设置页面 → 点击「扩展」分类
Then AI 服务的设置项显示在「扩展」分类下
And 字段使用对应的控件（number → number input）
And 修改字段值 → 立即写入 useAppConfigStore
And 业务模块（AI 服务）通过订阅 useAppConfigStore 获得新值
```

---

### 15.5 新增 Invariants（C11/C12/C13 共 5 个）

> **原则**：原 §12 的 5 个 Invariants 全部保留（I1-I5），本节新增 INV-DND-01~02、INV-DIAG-01、INV-SET-01~02 共 5 个。

#### INV-DND-01: 拖拽期间 DropZoneOverlay 必须实时反映鼠标位置（rAF 节流）

```
∀ dragover 事件触发时:
  距离上一次 computeDropZone 调用 < 50ms（rAF 节流）
  ⇒ 跳过本次调用
  否则:
  ⇒ computeDropZone(clientX, clientY, rect) 同步执行
  ⇒ workbenchStore.dropZone 更新为最新计算结果
  ⇒ DropZoneOverlay 重渲染（高亮跟随鼠标）
```

#### INV-DND-02: drop / dragend / ESC 后 draggingTab/dropZone 状态必须清空

```
∀ dragend 事件触发后:
  workbenchStore.draggingTab === null
  AND workbenchStore.dropZone === null
  AND DOM 中无 ghost 元素残留
  AND DOM 中无 DropZoneOverlay 残留
```

#### INV-DIAG-01: `ui.diagnosticModuleEnabled` 关闭时 diagnostic 模块对 ActivityBar 完全不可见

```
useAppConfigStore.ui.diagnosticModuleEnabled === false
⇒ ActivityBar 渲染时过滤掉 id === 'diagnostic' 的模块
⇒ DOM 中无诊断图标节点（querySelectorAll('[data-module-id="diagnostic"]') === 0）
⇒ 不影响 moduleRegistryStore 中的注册（注册保留，仅 UI 隐藏）
⇒ 不影响独立路由 /diagnostic-test（URL 仍可访问）
```

#### INV-SET-01: 设置变更后通过 `useAppConfigStore.subscribe` 触发依赖方重渲染

```
∀ useAppConfigStore.setXxx() 调用:
  持久化中间件同步写入 localStorage 'aigc-app-config-v1'
  AND 所有 useAppConfigStore 订阅者触发重渲染
  AND 持久化的字段在下一次启动时恢复
```

#### INV-SET-02: 容器配置项（ui.*、workbench.*）由 10-app-shell 拥有，业务模块只能通过 `ModuleConfigContribution` 贡献

```
∀ useAppConfigStore.ui.* / workbench.* / editor.* 字段:
  仅有 10-app-shell 代码可写
  AND 业务模块 (02/04/05/09) 不可直接调用 setUiTheme 等 setter
  AND 业务模块通过 registerContribution 贡献自定义类别
  AND 贡献的字段在 useAppConfigStore.contributions 数组中
```

---

### 15.6 新增 E2E Scenarios（C11/C12/C13 共 3 个）

> **原则**：原 §13 的 3 个 E2E 全部保留（E2E-1~E2E-3），本节新增 E2E-DND、E2E-DIAG、E2E-SET 共 3 个。

#### E2E-DND: 拖拽 AI 服务 Tab 到资产管理 Tab 右侧 → 出现左右分屏

```
1. 启动应用，Workbench 加载完成
2. 点击 ActivityBar「资产」图标 → 资产 Tab 打开，资产 Gallery 显示
3. 点击 ActivityBar「AI服务」图标 → AI 服务 Tab 追加
4. 鼠标拖拽「AI服务」Tab 横向移动到 WorkbenchArea 右侧 1/3 区域
5. 拖拽期间：DropZoneOverlay 出现，右侧格子蓝色高亮
6. 释放鼠标：root 变为 Split(row)，左 Leaf 资产 / 右 Leaf AI服务
7. 拖动分隔线可调整左右比例
8. 高亮状态：左 Tab「资产」高亮，右 Tab「AI服务」高亮
9. 关闭分屏中 AI 服务 Tab → 右 Leaf 移除，root 回到单 Leaf（含资产 Tab）
```

#### E2E-DIAG: 设置页关闭诊断 → 重新打开应用 → 诊断图标不显示

```
1. 启动应用，ActivityBar 显示「Activity」诊断图标
2. 点击 ActivityBar 底部齿轮 → 系统设置页面打开
3. 在「工作台」分类下找到「启用诊断模块」开关
4. 关闭开关 → ActivityBar 中「Activity」图标立即消失
5. 关闭应用（Alt+F4）
6. 重新启动应用
7. 验证：ActivityBar 不显示「Activity」图标（持久化生效）
8. 打开浏览器开发者工具 → localStorage 'aigc-app-config-v1' 中 ui.diagnosticModuleEnabled === false
9. 手动开启开关 → ActivityBar 立即重新显示「Activity」图标
```

#### E2E-SET: 切换 dark/light theme → 所有面板颜色正确切换

```
1. 启动应用，默认主题 = system（跟随系统）
2. 打开系统设置 → 「外观」分类 → 主题 = light
3. 应用所有面板（TitleBar / ActivityBar / Sidebar / WorkbenchArea / BottomPanel / StatusBar）背景切换为浅色
4. Tab 高亮、活动图标、按钮 hover 颜色全部适配浅色
5. 切换主题 = dark → 所有面板立即切换为深色
6. 刷新页面 → 主题仍为 dark，无闪烁
7. 切回 system → 跟随操作系统主题
8. 关闭应用，重新打开 → 主题仍为 system 配置，跟随操作系统
```

---

### 15.7 最小业务闭环 S8~S10（C11/C12/C13）

> **原则**：原 §6 (proposal) S1~S7 全部保留为已完成状态；本节追加 S8~S10 不可降级 P0 闭环。

#### S8: 打开系统设置 → 修改 `ui.diagnosticModuleEnabled = false` → 诊断图标从 ActivityBar 消失

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S8.1 | ActivityBar 底部齿轮图标可见且可点击 | T13.SET | 图标渲染、`aria-label="系统设置"` |
| S8.2 | 点击齿轮 → `workbenchStore.openModule('system-settings')` 触发 | T13.SET | WorkbenchTabBar 新增「系统设置」Tab |
| S8.3 | SystemSettingsPage 渲染，左侧分类 + 右侧设置项 | T13.SET | 5 个分类可见、设置项渲染 |
| S8.4 | 修改「诊断模块」开关 → 立即写回 useAppConfigStore | T13.SET | localStorage 'aigc-app-config-v1' 立即更新 |
| S8.5 | ActivityBar 中「Activity」图标消失 | T13.DIAG | DOM query 不含诊断图标 |
| S8.6 | 刷新页面后配置仍为 false | T13.SET | localStorage 持久化生效 |

> **通过标准**: S8.1~S8.6 全部 ✅

---

#### S9: 拖拽 AI 服务 Tab 到目标 Leaf 右侧 → 分屏成功，draggingTab 状态清空

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S9.1 | 拖拽 Tab → ghost 出现 + `draggingTab` 被设置 | T11.DND | `workbenchStore.draggingTab !== null` |
| S9.2 | 鼠标进入目标 TabPane → DropZoneOverlay 出现 | T11.DND | overlay 在 DOM 中可见 |
| S9.3 | 鼠标在右侧 1/3 → overlay 右侧格子高亮 | T11.DND | overlay class 含 `active` 状态 |
| S9.4 | 释放鼠标 → `splitTab(tabId, leafId, 'right')` 执行 | T11.DND | `workbenchStore.root.type === 'split' && direction === 'row'` |
| S9.5 | 拖拽状态清空 | T11.DND | `draggingTab === null && dropZone === null` |
| S9.6 | 工作台布局正确 | T11.DND | 2 个 Leaf 独立渲染，sizes = [50, 50] |

> **通过标准**: S9.1~S9.6 全部 ✅

---

#### S10: 点击 WorkbenchTabBar 中第 2 个 Tab → 高亮响应式切换，无残留

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S10.1 | 3 个 Tab 渲染，第 1 个高亮 | T11.HL | activeTabId === tabs[0].id |
| S10.2 | 点击第 2 个 Tab → activeTabId 切换 | T11.HL | activeTabId === tabs[1].id |
| S10.3 | WorkbenchTabBar 重渲染，第 2 个高亮 | T11.HL | `aria-selected="true"` 在 tabs[1] |
| S10.4 | 第 1 个 Tab 取消高亮 | T11.HL | `aria-selected="false"` 在 tabs[0] |
| S10.5 | WorkbenchArea 切换到第 2 个 Tab 对应的模块 | T11.HL | ModuleViewRenderer moduleId === tabs[1].moduleId |
| S10.6 | 无残留高亮 | T11.HL | DOM 中只有 1 个 Tab `aria-selected="true"` |

> **通过标准**: S10.1~S10.6 全部 ✅

---

### 15.8 新增原型文件（3 个）

| # | 文件 | 内容 | 状态数 |
|---|------|------|:------:|
| 1 | `prototypes/system-settings.md` | 系统设置页 ASCII 线框图（左侧分类 + 右侧设置项列表 + 搜索框 + 4 状态） | 4 |
| 2 | `prototypes/tab-dnd-feedback.md` | 拖拽高亮状态（默认/拖拽中-中心/拖拽中-左/拖拽中-拒绝） | 4 |
| 3 | `prototypes/diagnostic-toggle.md` | 诊断开关状态（开启/关闭/配置变更中） | 3 |

**原 6 个原型文件**（workbench / tab-dragging / module-embedding / bottom-panel / side-effects / README）**全部保留**。

---

### 15.9 ModuleConfigContribution 协议 spec 契约

> **目的**：在 `module-integration.md` §4 中定义业务模块如何贡献设置项。本 spec 仅声明契约，具体类型与示例见 §15.3.2。

| 契约项 | 说明 |
|--------|------|
| 注册入口 | `useAppConfigStore.getState().registerContribution(contribution)` |
| 注销入口 | `useAppConfigStore.getState().unregisterContribution(moduleId)` |
| 注册时机 | 应用启动时（与 `registerAllModules()` 一同）或模块 lazy mount 时 |
| 贡献方责任 | 业务模块订阅 useAppConfigStore 自身贡献的字段变更 |
| 框架责任 | SystemSettingsPage 渲染所有 contribution 字段；提供统一的 4 种控件 |
| 隔离 | 业务模块不可直接调用 `setUiTheme` / `setDiagnosticEnabled` 等 10-app-shell 拥有的 setter |

**详细实现规范**见 `module-integration.md` §4（与本 spec 同步更新）。

---

### 15.10 P0 不可降级闭环（C11/C12/C13 — 2026-07-07 增量）

> **原则**：原 closure-checklist.md S1~S7 P0 闭环全部保留（已 PASS）。本节追加 P0-1~P0-5 不可降级 P0 闭环（详见 closure-checklist.md）。

| 闭环 ID | 描述 | 关联问题 |
|:-------:|------|:--------:|
| P0-1 | Tab 拖拽分屏可工作（9 宫格高亮 + 拒绝标记 + 状态清空） | 问题 1 |
| P0-2 | Tab 切换高亮响应式正确（useShallow 订阅 + 跨 Leaf 跟随） | 问题 2 |
| P0-3 | 诊断模块按 `ui.diagnosticModuleEnabled` 显隐 | 问题 3 |
| P0-4 | 系统设置页可访问 + 持久化 + 至少 3 个 toggle 配置项 | 问题 4 |
| P0-5 | ModuleConfigContribution 协议有 type 定义 + 1 个 mock 注册示例 | 问题 4 |

**P0 闭环全部 ✅ → 可进 Review**；任一 ❌ → 🛑 回流 implementer。

---

### 15.11 AOP POST 自检（增量批次）

| # | 检查项 | 状态 | 证据 |
|---|--------|:----:|------|
| 1 | BDD 新增 ≥ 5 | ✅ | §15.4 提供 10 个新增 BDD（BDD-DND-01~03 / BDD-HL-01~02 / BDD-DIAG-01~02 / BDD-SET-01~03） |
| 2 | Invariants 新增 ≥ 3 | ✅ | §15.5 提供 5 个新增 Invariants（INV-DND-01~02 / INV-DIAG-01 / INV-SET-01~02） |
| 3 | E2E 新增 ≥ 3 | ✅ | §15.6 提供 3 个新增 E2E（E2E-DND / E2E-DIAG / E2E-SET） |
| 4 | Out of Scope 增量 ≥ 3 | ✅ | §1.4 列出 4 项（8/9/10/11） |
| 5 | 原型增量 3 个文件 | ✅ | §15.8 新增 3 个（system-settings / tab-dnd-feedback / diagnostic-toggle） |
| 6 | 原 spec.md 10 项 In-Scope 全部保留 | ✅ | §1.1 完整保留（条目 1-10） |
| 7 | 原 spec.md 7 项 Out of Scope 全部保留 | ✅ | §1.2 完整保留（条目 1-7） |
| 8 | 原 §11 BDD S1~S6 全部保留 | ✅ | §11 完整保留 6 个 BDD 场景 |
| 9 | 原 §12 Invariants I1~I5 全部保留 | ✅ | §12 完整保留 5 个 Invariants |
| 10 | 原 §13 E2E E2E-1~E2E-3 全部保留 | ✅ | §13 完整保留 3 个 E2E 场景 |
| 11 | 原型 6 个文件全部保留 | ✅ | prototypes/ 下 workbench / tab-dragging / module-embedding / bottom-panel / side-effects / README 全部存在 |
| 12 | 去重报告新增增量部分 | ✅ | §3.1 增量去重报告（含 C11/C12/C13 × 8 对比对象 + 4 项边界声明） |
| 13 | S1~S7 最小闭环全部保留 | ✅ | proposal.md §6 完整保留；新增 S8~S10 在 §15.7 |
| 14 | ModuleConfigContribution 协议有 type 定义 + mock 示例 | ✅ | §15.3.2 完整类型契约 + mock 注册示例 |
| 15 | P0-1~P0-5 闭环清单定义 | ✅ | §15.10 列出 5 项 P0 闭环 + 关联问题 |

**自检结论**：✅ 15/15 通过。可以移交 implementer 增量批次。

---

## 16. 第二增量批次（2026-07-07 — ADDITIVE C14 Tab 拖拽吸附 vscode 化）

> **背景**：C11/C12/C13 增量批次（2026-07-07）归档后，用户浏览器验证反馈「Tab 拖拽吸附体验与 vscode 差距太大」。基于对 `D:\workspace\ai-github\vscode` 仓库（已 gitnexus 索引）的差距分析，确认 5 个核心差异（详见 §16.5 4 状态原型）。本节以 **ADDITIVE 增量** 形式补写 spec 行为契约，**不修改**原 §1.1-§15.11 任何内容。
>
> **与原 spec 关系**：原 10 项 In-Scope + 7 项 Out of Scope + 6 个 BDD + 5 个 Invariants + 3 个 E2E + S1~S7 最小闭环 + 6 个原型文件 + C11/C12/C13 增量（§1.3/§1.4/§3.1/§15）**全部保留**；本节追加 5 项 In-Scope（§1.5）+ 4 项 Out of Scope（§1.6）+ 5 个 BDD + 3 个 Invariants + 3 个 E2E + S11~S13 闭环 + 4 个新原型（drop-overlay-idle / drop-overlay-left-preview / drop-overlay-center-merge / drop-overlay-corner-preview）。
>
> **参考 vscode 关键文件**：
> - `src/vs/base/browser/dnd.ts`（DnD 基础设施）
> - `src/vs/base/browser/ui/dnd/dnd.ts`（DropOverlay / DropIndicator 类）
> - `src/vs/workbench/browser/parts/editor/editorDropOverlay.ts`（overlay 渲染）
> - `src/vs/workbench/browser/parts/editor/editorDropIndicator.ts`（视觉绘制）
> - `src/vs/workbench/contrib/dnd/browser/dnd.ts`（通用 DnD + split 逻辑）

### 16.1 C14 BDD Scenarios（5 个 Gherkin）

> **原则**：原 §11 BDD S1~S6 + §15.4 BDD-DND-01~03 全部保留（不修改），本节追加 5 个 vscode 对齐 BDD。

#### BDD-DND-VSC-01: 拖拽 Tab 到目标 Leaf 边缘 25% → DropOverlay 立即显示左侧 SplitPreview + 分屏成功

```
Given 桌面端已打开「资产」和「AI服务」两个 Tab（同 Leaf）
And computeDropZone 使用默认 thresholds (25%/75%)
When 用户拖拽「AI服务」Tab 横向进入目标 TabPane 左侧 25% 区域
Then DropOverlay 立即挂载（position: fixed; inset: 0; z-50）
And SplitPreview 在目标 Leaf 左侧 50% 位置显示高亮矩形（bg-blue-500/30 + border-dashed border-blue-500）
And 鼠标 cursor: move
When 用户释放鼠标
Then splitTab(tabId, sourceLeafId, 'left') 被调用
And root 变为 Split(row) 含 2 个 Leaf
And 左侧 Leaf（源 TabPane 左侧 50%）含「AI服务」Tab
And 右侧 Leaf（源 TabPane 右侧 50%）含「资产」Tab
And DropOverlay 立即从 DOM 卸载
And draggingTab === null，dropZone === null
```

#### BDD-DND-VSC-02: 拖拽 Tab 到目标 Leaf 中心 50% → DropOverlay 高亮中心 50% 区域 + 合并

```
Given 桌面端已打开「资产」和「AI服务」两个 Tab（不同 Leaf）
And computeDropZone 使用默认 thresholds (25%/75%)
When 用户拖拽「AI服务」Tab 横向进入目标 Leaf 中心 50% 区域
Then DropOverlay 立即挂载
And SplitPreview 在目标 Leaf 中心 50% 位置显示高亮矩形（与边缘 SplitPreview 视觉不同，用绿色以区分合并语义，bg-green-500/30 + border-green-500）
And 鼠标 cursor: copy
When 用户释放鼠标
Then moveTab(tabId, targetLeafId) 被调用
And 源 Leaf 移除「AI服务」Tab（仍保持合法 Leaf，可为空 Leaf 显示 WelcomePanel）
And 目标 Leaf tabs 数组末尾追加「AI服务」Tab
And 目标 Leaf activeTabId 切换为新 Tab
And DropOverlay 立即从 DOM 卸载
And draggingTab === null，dropZone === null
```

#### BDD-DND-VSC-03: 拖拽 Tab 离开 → DropOverlay 立即消失（无残留）

```
Given 桌面端 Workbench 已加载
And 用户开始拖拽「AI服务」Tab（draggingTab 已被设置）
And DropOverlay 已挂载（dragging 进入目标 Leaf 时）
When 用户拖拽鼠标到视口外部（clientY < 0 或 clientY > window.innerHeight）
Then DropOverlay 立即从 DOM 卸载（display: none）
And draggingTab === null
And dropZone === null
And 不再有 SetDragImage 残留元素
And 不再有 SplitPreview 残留元素
When 用户重新拖回视口内
Then 拖拽视为已结束，需重新发起（draggingTab 仍为 null）
```

#### BDD-DND-VSC-04: 拖拽 Tab 跨越 Leaf 边界 → DropOverlay 跨 Leaf 渲染 SplitPreview

```
Given 桌面端水平分屏：左 Leaf activeTab=资产（宽 50%），右 Leaf activeTab=AI服务（宽 50%）
When 用户拖拽「AI服务」Tab 从左 Leaf 横向进入右 Leaf 右侧 25% 区域
Then DropOverlay 跨整个视口挂载（fixed inset: 0）
And SplitPreview 在右 Leaf 右侧 50% 位置显示高亮矩形
And 不在左 Leaf 渲染任何 preview（targetLeaf 唯一性）
When 用户释放鼠标
Then 目标 Leaf = 右 Leaf，zone = 'right'
And splitTab 在右 Leaf 右侧创建新 Leaf（含「AI服务」Tab）
And 左 Leaf 不变
And root 变为嵌套 Split(row)
And DropOverlay 立即从 DOM 卸载
```

#### BDD-DND-VSC-05: 拖到小于 300x200 的目标 Leaf → 不允许 split（边界拒绝）

```
Given 桌面端水平分屏：左 Leaf 宽 280px（< 300），右 Leaf 宽 600px
When 用户拖拽 Tab 到左 Leaf 任意非中心区域
Then DropOverlay 挂载
And 左 Leaf 的非中心 8 个格子在 SplitPreview 中显示灰色 + 虚线边框（denied 视觉）
And 左 Leaf 中心 50% 区域仍可合并（中心不受宽度限制）
And 鼠标 cursor: not-allowed
And 浮层 tooltip 显示「当前区域宽度不足，最小 300px」
When 用户释放鼠标
Then splitTab 被拒绝（console.warn + no-op）
And root 布局保持不变
And draggingTab === null，dropZone === null
When 用户拖拽到右 Leaf 边缘 25% → 正常分屏（denied: false）
```

### 16.2 C14 Invariants（3 个）

> **原则**：原 §12 I1~I5 + §15.5 INV-DND-01~02 / INV-DIAG-01 / INV-SET-01~02 全部保留（不修改），本节追加 3 个 C14 Invariant。

#### INV-DND-VSC-01: DropOverlay 永远只在 draggingTab 非空时显示

```
∀ 时刻 t:
  workbenchStore.draggingTab === null
  ⇒ DOM 中 querySelectorAll('[data-component="drop-overlay"]').length === 0
  ⇒ DOM 中 querySelectorAll('[data-component="split-preview"]').length === 0
  ⇒ DOM 中 querySelectorAll('[data-component="drag-ghost"]').length === 0
  ⇒ 不依赖 unmount cleanup（effect 清理 + zustand selector 双重保险）
```

#### INV-DND-VSC-02: 25%/75% 阈值在任何 rect 尺寸下保持比例

```
∀ rect: DOMRect, ∀ clientX/Y: number:
  computeDropZone(clientX, clientY, rect, undefined, 300, 200, { colLeft: 0.25, colRight: 0.75, rowTop: 0.25, rowBottom: 0.75 })
  ⇒ zone 计算使用 25%/75% 阈值（不再是 33%）
  ⇒ center 区域在 rect 中是 50% 宽度 × 50% 高度
  ⇒ left/right 区域各是 25% 宽度 × 100% 高度
  ⇒ up/down 区域各是 100% 宽度 × 25% 高度
  ⇒ 四角区域是 25% × 25% 矩形
  ⇒ thresholds 参数默认值与 hardcoded 25%/75% 一致
```

#### INV-DND-VSC-03: SplitPreview 颜色与 split 方向一一对应（边缘 = 蓝、中心 = 绿）

```
∀ dropZone.denied === false:
  dropZone.zone === 'center' ⇒ SplitPreview style 含 bg-green-500/30 + border-green-500（合并语义）
  dropZone.zone ∈ {'left','right','up','down','topLeft','topRight','bottomLeft','bottomRight'} ⇒ SplitPreview style 含 bg-blue-500/30 + border-blue-500（分屏语义）

∀ dropZone.denied === true:
  SplitPreview style 含 bg-gray-500/10 + border-dashed border-gray-400（拒绝语义）
 中心 50% 区域在 denied=true 时仍保持绿色可合并视觉
```

### 16.3 C14 E2E Scenarios（3 个）

> **原则**：原 §13 E2E-1~E2E-3 + §15.6 E2E-DND / E2E-DIAG / E2E-SET 全部保留（不修改），本节追加 3 个 vscode 对齐 E2E。

#### E2E-DND-VSC-01: 浏览器手动拖拽 split → 验证分屏成功

```
1. 启动应用，Workbench 加载完成
2. 点击 ActivityBar「资产」图标 → 资产 Tab 打开
3. 点击 ActivityBar「AI服务」图标 → AI 服务 Tab 追加到同 Leaf
4. 鼠标按下「AI服务」Tab 横向拖动，进入目标 TabPane 左侧 25% 区域
5. 拖拽期间：DropOverlay 立即出现，SplitPreview 在目标 Leaf 左侧 50% 显示蓝色高亮矩形
6. 继续拖到中心 50% → SplitPreview 切换为绿色高亮
7. 拖到右侧 25% → SplitPreview 切换回蓝色高亮（右侧位置）
8. 释放鼠标在右侧 25%：root 变为 Split(row)，左 Leaf 资产 / 右 Leaf AI服务
9. 验证：分屏线可拖动调整比例；两个 Tab 独立渲染；关闭右侧 AI 服务 Tab 后 root 回到单 Leaf
```

#### E2E-DND-VSC-02: 浏览器手动拖拽 center → 验证合并

```
1. 启动应用，水平分屏：左 Leaf 资产 / 右 Leaf AI服务
2. 鼠标拖拽「资产」Tab 从左 Leaf 横向进入右 Leaf 中心 50% 区域
3. 拖拽期间：DropOverlay 出现，SplitPreview 在右 Leaf 中心显示绿色高亮
4. 释放鼠标：moveTab 执行，源左 Leaf 移除「资产」Tab（left Leaf 变空 → 显示 WelcomePanel）
5. 右 Leaf tabs 数组追加「资产」Tab，activeTabId 切换为「资产」
6. 验证：root 回到单 Leaf（split row 退化为单 Leaf）
7. 验证：分屏结构正确退化，无残留 splitNode
```

#### E2E-DND-VSC-03: 浏览器移动端触控拖拽 split → 验证触屏支持

```
1. 启动应用，模拟 iPad 视口（768x1024）
2. 点击 ActivityBar「资产」图标 → 资产 Tab 打开
3. 点击 ActivityBar「AI服务」图标 → AI 服务 Tab 追加
4. 模拟 touchstart 在「AI服务」Tab → 触屏拖拽开始
5. touchmove 移动到目标 TabPane 右侧 25% 区域
6. 拖拽期间：DropOverlay 出现（与桌面端行为一致）
7. SplitPreview 在目标 Leaf 右侧 50% 显示蓝色高亮
8. touchend 释放 → splitTab 执行，水平分屏
9. 验证：触屏端 DnD 体验与桌面端一致；无 touch 事件兼容性问题
```

### 16.4 C14 Test Skeleton

> **原则**：原 C5/C11 测试文件（dropZone.test.ts / useDragTab.test.ts / DropZoneOverlay.test.tsx）全部保留；本节追加 3 类新测试。

#### 16.4.1 `src/shared/utils/dropZone.test.ts` 增量测试（25%/75% 阈值）

**新增用例（≥ 5）**：

```typescript
describe('computeDropZone — C14 25%/75% 阈值', () => {
  const rect = (w: number, h: number) => ({ left: 0, top: 0, right: w, bottom: h, width: w, height: h, x: 0, y: 0, toJSON: () => ({}) });
  const thresholds = { colLeft: 0.25, colRight: 0.75, rowTop: 0.25, rowBottom: 0.75 };

  it('25% 位置 → left', () => {
    const r = rect(1000, 800);
    const result = computeDropZone(250, 400, r, undefined, 300, 200, thresholds);
    expect(result.zone).toBe('left');
    expect(result.denied).toBe(false);
  });

  it('50% 位置 → center（不是 33% 边界）', () => {
    const r = rect(1000, 800);
    const result = computeDropZone(500, 400, r, undefined, 300, 200, thresholds);
    expect(result.zone).toBe('center');
  });

  it('75% 位置 → right（不是 66% 边界）', () => {
    const r = rect(1000, 800);
    const result = computeDropZone(750, 400, r, undefined, 300, 200, thresholds);
    expect(result.zone).toBe('right');
  });

  it('24.99% 位置 → left', () => {
    const r = rect(1000, 800);
    const result = computeDropZone(249.9, 400, r, undefined, 300, 200, thresholds);
    expect(result.zone).toBe('left');
  });

  it('75.01% 位置 → right（不是 center）', () => {
    const r = rect(1000, 800);
    const result = computeDropZone(750.1, 400, r, undefined, 300, 200, thresholds);
    expect(result.zone).toBe('right');
  });

  it('小目标 (300x200) + 25% 位置 → left 不被 denied（feasibilityRect=父容器）', () => {
    const r = rect(300, 200);
    const feas = rect(800, 600);
    const result = computeDropZone(75, 100, r, feas, 300, 200, thresholds);
    expect(result.zone).toBe('left');
    expect(result.denied).toBe(false);
  });

  it('未传 thresholds → 默认值与 25%/75% 一致（向后兼容）', () => {
    const r = rect(1000, 800);
    const resultDefault = computeDropZone(250, 400, r);
    const resultExplicit = computeDropZone(250, 400, r, undefined, 300, 200, { colLeft: 0.25, colRight: 0.75, rowTop: 0.25, rowBottom: 0.75 });
    expect(resultDefault.zone).toBe(resultExplicit.zone);
  });
});
```

**向后兼容**：原 33% 阈值测试用例保留（在 describe 块中传入 `{ colLeft: 0.33, colRight: 0.66, rowTop: 0.33, rowBottom: 0.66 }` 显式触发）。

#### 16.4.2 `src/components/layout/DropOverlay.test.tsx` 新增测试（5 状态）

**测试文件路径**：`src/components/layout/__tests__/DropOverlay.test.tsx`（新增）

**测试状态（5 个）**：

| # | 状态 | 断言 |
|---|------|------|
| 1 | draggingTab === null → DropOverlay 不挂载 | `querySelector('[data-component="drop-overlay"]')` 返回 null |
| 2 | draggingTab 非空 + dropZone = null → DropOverlay 挂载但无 preview | overlay 在 DOM 中，querySelector('[data-component="split-preview"]') 返回 null |
| 3 | draggingTab 非空 + dropZone.zone = 'left' + denied = false → 左 SplitPreview 蓝色 | overlay 在 DOM 中，preview style 含 `bg-blue-500/30` + `border-blue-500` + position 正确 |
| 4 | draggingTab 非空 + dropZone.zone = 'center' + denied = false → 中心 SplitPreview 绿色 | overlay 在 DOM 中，preview style 含 `bg-green-500/30` + `border-green-500` |
| 5 | draggingTab 非空 + dropZone.denied = true → 灰色 + dashed 边框 | overlay 在 DOM 中，preview style 含 `bg-gray-500/10` + `border-dashed` + cursor not-allowed |

**辅助 mock**：
```typescript
import { renderWithStores } from '@/test-utils/render-with-stores';
import { setDraggingTab, setDropZone } from '@/stores/workbenchStore';

beforeEach(() => {
  useWorkbenchStore.setState({ draggingTab: null, dropZone: null });
});
```

#### 16.4.3 `e2e/dnd-vscode.spec.ts` 新增 Puppeteer E2E

**测试文件路径**：`e2e/dnd-vscode.spec.ts`（新增）

**3 个 E2E 用例**：

```typescript
import { test, expect, Page } from '@playwright/test';

test.describe('C14 DropOverlay vscode 对齐', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('http://localhost:1420');
    await page.waitForSelector('[data-testid="activity-bar"]');
  });

  test('拖拽 split → 出现左右分屏', async ({ page }) => {
    // 1. 打开资产 Tab
    await page.click('[data-testid="activity-assets"]');
    await page.waitForSelector('[data-testid="tab-assets"]');
    // 2. 打开 AI 服务 Tab
    await page.click('[data-testid="activity-ai"]');
    await page.waitForSelector('[data-testid="tab-ai"]');
    // 3. 拖拽 AI 服务 Tab 到目标 Leaf 右侧 25%
    const tab = await page.locator('[data-testid="tab-ai"]').first();
    const target = await page.locator('[data-testid="tab-pane-content"]').first();
    const targetBox = await target.boundingBox();
    await tab.dragTo(target, { targetPosition: { x: targetBox!.width * 0.85, y: targetBox!.height * 0.5 } });
    // 4. 验证：DropOverlay 在拖拽期间出现（使用 evaluate 探测）
    // 5. 验证：分屏后 root 含 2 个 Leaf
    const leafCount = await page.locator('[data-testid="split-leaf"]').count();
    expect(leafCount).toBeGreaterThanOrEqual(2);
  });

  test('拖拽 center → 合并到目标 Leaf', async ({ page }) => {
    // 类似逻辑，drop 在中心 50% 区域
    // 验证：split 结构退化为单 Leaf
  });

  test('触屏拖拽 split → 验证触屏支持', async ({ page }) => {
    // 模拟 touch 事件（dispatchTouchEvent）
    // 验证：触屏 DnD 体验与桌面端一致
  });
});
```

### 16.5 C14 4 状态原型（ASCII wireframe — 详见独立原型文件）

> **原则**：原 6 个原型 + C11/C12/C13 新增 3 个原型（system-settings / tab-dnd-feedback / diagnostic-toggle）全部保留；本节追加 4 个新原型（drop-overlay-idle / drop-overlay-left-preview / drop-overlay-center-merge / drop-overlay-corner-preview）。

#### 16.5.1 原型文件清单

| # | 文件 | 内容 | 状态数 |
|---|------|------|:------:|
| 1 | `prototypes/drop-overlay-idle.md` | 无拖拽（baseline）：DropOverlay 不挂载，Workbench 正常显示 | 1 |
| 2 | `prototypes/drop-overlay-left-preview.md` | 拖到左边缘 25% → DropOverlay 挂载 + 左侧蓝色 SplitPreview | 1 |
| 3 | `prototypes/drop-overlay-center-merge.md` | 拖到中心 50% → DropOverlay 挂载 + 中心绿色 SplitPreview | 1 |
| 4 | `prototypes/drop-overlay-corner-preview.md` | 拖到左上角 → DropOverlay 挂载 + 左上角蓝色 SplitPreview（按 up 处理） | 1 |

> **4 文件合计覆盖 4 状态**（idle / 左侧预览 / 中心合并 / 四角预览），对应 C14.1-C14.5 行为契约。

#### 16.5.2 与 vscode 关键差异对照

| # | vscode 行为 | 本 change (C14) 行为 | 关联原型 |
|---|------------|---------------------|:--------:|
| 1 | 全屏透明 overlay + 高亮 split 预览区 | `<DropOverlay>` 全屏 fixed 覆盖 + `<SplitPreview>` 实时高亮 | drop-overlay-left-preview / drop-overlay-corner-preview |
| 2 | 25%/75% 阈值（中间 50% 是 center） | `computeDropZone` thresholds 参数化，默认 25%/75% | drop-overlay-left-preview（边界 25% 精确触发） |
| 3 | 边缘自动吸附 + 强指示 | `getElementFromPoint` 命中检测 + 边缘 ≤ 25% 高亮 + cursor move | drop-overlay-left-preview |
| 4 | 自定义 div + 边框 + 圆角 + 阴影 | `<DragGhost>` 自定义 div + border + rounded + shadow-xl | drop-overlay-idle（ghost 样式说明） |
| 5 | 边缘自动分屏预览 | `<SplitPreview>` 实时显示高亮矩形（50% 区域） | drop-overlay-left-preview / drop-overlay-corner-preview |

### 16.6 C14 最小业务闭环 S11~S13

> **原则**：原 S1~S7 (proposal) + S8~S10 (C11/C12/C13) 全部保留为已完成状态；本节追加 S11~S13 不可降级 P0 闭环。

#### S11: 拖拽 Tab 到目标 Leaf 边缘 25% → DropOverlay 立即高亮 split preview → 释放 → split 成功

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S11.1 | 拖拽 Tab → `<DropOverlay>` 立即挂载（fixed inset:0 z-50） | T14.OVL | DOM query 含 `[data-component="drop-overlay"]` |
| S11.2 | 鼠标进入目标 Leaf 边缘 25% → `<SplitPreview>` 立即显示高亮矩形 | T14.OVL | preview style 含 `bg-blue-500/30` + position 正确（50% 区域） |
| S11.3 | 25% 边界精确触发：25% 处 → left, 24.99% → left, 75% → right, 75.01% → right | T14.THR | 4 个边界用例全通过（dropZone.test.ts） |
| S11.4 | 释放鼠标 → splitTab(tabId, sourceLeafId, 'left') 执行 | T14.SPL | root.type === 'split' && direction === 'row' |
| S11.5 | 拖拽状态清空 | T14.OVL | draggingTab === null && dropZone === null && overlay 卸载 |
| S11.6 | DropOverlay 消失 | T14.OVL | DOM query `[data-component="drop-overlay"]` 返回 null |

> **通过标准**: S11.1~S11.6 全部 ✅

---

#### S12: 拖拽 Tab 到目标 Leaf 中心 50% → DropOverlay 高亮 center 区域 → 释放 → 合并

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S12.1 | 拖拽 Tab → DropOverlay 挂载 | T14.OVL | overlay 在 DOM 中 |
| S12.2 | 鼠标进入中心 50% → SplitPreview 高亮 + 颜色为绿（bg-green-500/30） | T14.SPL | preview style 含 `bg-green-500/30` + `border-green-500` |
| S12.3 | 释放鼠标 → moveTab(tabId, targetLeafId) 执行 | T14.SPL | sourceLeaf.tabs 不含 tabId，targetLeaf.tabs 末尾追加 |
| S12.4 | 源 Leaf 保持合法（即使为空，显示 WelcomePanel） | T14.SPL | root 结构不退化为异常 |
| S12.5 | 拖拽状态清空 | T14.OVL | draggingTab === null && dropZone === null |
| S12.6 | 合并语义视觉区分（绿色 vs 蓝色） | T14.SPL | INV-DND-VSC-03 验证：center 颜色 = green，非 center 颜色 = blue |

> **通过标准**: S12.1~S12.6 全部 ✅

---

#### S13: 拖拽 Tab 离开任意目标 → DropOverlay 立即消失（无残留）

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S13.1 | 拖拽期间 DropOverlay 已挂载 | T14.OVL | overlay 在 DOM 中 |
| S13.2 | 鼠标拖出视口边界（clientY < 0 或 > window.innerHeight） | T14.OVL | 浏览器原生 dragleave 事件触发 |
| S13.3 | DropOverlay 立即从 DOM 卸载 | T14.OVL | DOM query `[data-component="drop-overlay"]` 返回 null |
| S13.4 | draggingTab 立即清空 | T14.OVL | workbenchStore.draggingTab === null |
| S13.5 | dropZone 立即清空 | T14.OVL | workbenchStore.dropZone === null |
| S13.6 | 无 ghost 残留、无 preview 残留 | T14.OVL | DOM query `[data-component="drag-ghost"]` 和 `[data-component="split-preview"]` 均返回 null |
| S13.7 | INV-DND-VSC-01 验证 | T14.OVL | 全时序内 overlay 挂载/卸载与 draggingTab 状态严格同步 |

> **通过标准**: S13.1~S13.7 全部 ✅

---

## 17. AOP POST 自检（C14 增量批次 — 2026-07-07）

| # | 检查项 | 状态 | 证据 |
|---|--------|:----:|------|
| 1 | BDD 新增 ≥ 3 | ✅ | §16.1 提供 5 个新增 BDD（BDD-DND-VSC-01~05） |
| 2 | Invariants 新增 ≥ 2 | ✅ | §16.2 提供 3 个新增 Invariants（INV-DND-VSC-01~03） |
| 3 | E2E 新增 ≥ 3 | ✅ | §16.3 提供 3 个新增 E2E（E2E-DND-VSC-01~03） |
| 4 | Out of Scope 增量 ≥ 3 | ✅ | §1.6 列出 4 项（12/13/14/15） |
| 5 | 原型增量 4 个文件 | ✅ | §16.5 新增 4 个（drop-overlay-idle / drop-overlay-left-preview / drop-overlay-center-merge / drop-overlay-corner-preview） |
| 6 | 原 spec.md §1.1 10 项 In-Scope 全部保留 | ✅ | §1.1 完整保留（条目 1-10） |
| 7 | 原 spec.md §1.2 7 项 Out of Scope 全部保留 | ✅ | §1.2 完整保留（条目 1-7） |
| 8 | 原 §1.3 C11/C12/C13 增量保留 | ✅ | §1.3 完整保留（条目 11/12/13） |
| 9 | 原 §1.4 C11/C12/C13 Out of Scope 增量保留 | ✅ | §1.4 完整保留（条目 8/9/10/11） |
| 10 | 原 §11 BDD S1~S6 全部保留 | ✅ | §11 完整保留 6 个 BDD 场景 |
| 11 | 原 §12 Invariants I1~I5 全部保留 | ✅ | §12 完整保留 5 个 Invariants |
| 12 | 原 §13 E2E E2E-1~E2E-3 全部保留 | ✅ | §13 完整保留 3 个 E2E 场景 |
| 13 | 原 §15.4 BDD-DND/HL/DIAG/SET 全部保留 | ✅ | §15.4 完整保留 10 个 BDD |
| 14 | 原 §15.5 INV-DND/DIAG/SET 全部保留 | ✅ | §15.5 完整保留 5 个 Invariants |
| 15 | 原 §15.6 E2E-DND/DIAG/SET 全部保留 | ✅ | §15.6 完整保留 3 个 E2E 场景 |
| 16 | 原型 9 个文件全部保留 | ✅ | prototypes/ 下 6 个原文件 + 3 个 C11/C12/C13 新增 全部存在 |
| 17 | S1~S10 最小闭环全部保留 | ✅ | proposal.md §6 + §15.7 完整保留；新增 S11~S13 在 §16.6 |
| 18 | Test Skeleton ≥ 3 文件 | ✅ | §16.4 列出 3 个测试文件（dropZone.test.ts / DropOverlay.test.tsx / dnd-vscode.spec.ts） |
| 19 | 兼容性声明 | ✅ | spec.md 顶部声明 C14 是 ADDITIVE，不修改 §1.1/§1.2/§1.3 任何字符 |
| 20 | vscode 5 个差异全覆盖 | ✅ | §1.5 列出 5 项 In-Scope (C14.1~C14.5) 与 vscode 5 个差异一一对应 |

**自检结论**：✅ 20/20 通过。可以移交 contract-writer 增量批次。

---

## 18. 第三增量批次（2026-07-09 — ADDITIVE C15 Workbench 布局 4 个回归 Bug 修复）

> **变更类型**：ADDITIVE（增量）非 BREAKING（破坏性）。原 §1.1~§1.6 + §11~§17 全部保留，本节追加 C15 4 个回归修复的 BDD/Invariant/E2E/Test Skeleton/最小业务闭环。
> **范围声明**：本批次**仅补写文档**，实现代码已在 working tree 完成（4 个 src 文件修改 + 2 个 src 测试文件新增/扩展），未经主上下文/用户 commit。
> **参考实现标注**：本节所有 BDD/Invariant/E2E 的"质量阈值"列描述的是**已修复后**的可验证行为，不是规范要求。修复前的错误行为在 BDD `When/Then` 中作为反向用例显式列出（带 "修复前" 标签）。

### 18.1 C15 BDD Scenarios（5 个 Gherkin）

> **原则**：原 §11 (S1~S6) + §15.4 (10 个 BDD-DND/HL/DIAG/SET) + §16.1 (5 个 BDD-DND-VSC-01~05) 全部保留（不修改），本节追加 5 个 C15 回归 BDD。

#### BDD-WB-LAYOUT-01: 拖动水平分屏线向右 80px → sizes 变化无视觉抖动（C15-2）

```
Given Workbench 处于水平分屏：左 Leaf 资产 / 右 Leaf AI服务，sizes = [50, 50]
And split 容器 clientWidth = 800px（已缓存到 containerSizeRef）
When 用户 mousedown 分屏线（clientX=100）
And mousemove 到 clientX=180（delta=+80px，delta%=+10%）
And mouseup 在 clientX=180
Then 拖拽期间 mousedown 一次性锁定的 parentElement 不再被 closest('.flex') 重新解析
And 拖拽期间 RAF 只读 containerSizeRef.current（=800），不调 clientWidth（无 DOM reflow）
And 拖拽期间 setSplitSizes 写入的 sizes[0] 单调上升，不归一化（避免反复 re-render）
And mouseup 归一化后 sizes = [60, 40]，total = 100
And 视觉上分屏线从左到右平滑移动，无跳变
And 修复前: 拖动期间每隔 1 帧重新读 clientWidth，触发 reflow，视觉抖动 ~2px
```

#### BDD-WB-LAYOUT-02: 二次分屏嵌套 → 新面板正常渲染，无黑屏（C15-3）

```
Given Workbench 已水平分屏 [L1(资产) | L2(AI服务)]，sizes = [50, 50]
And L2 内部再分屏 [L2a(资产#2) | L2b(AI服务#2)]，sizes = [50, 50]（嵌套 split）
When 用户浏览工作台
Then L2 内的 wrapper div 包含 class "flex flex-col overflow-hidden"（强 flex 容器）
And L2a / L2b 内部 TabPane 的最外层 div 包含 class "flex flex-col flex-1 overflow-hidden"
And L2a / L2b 的内容区有可见高度（不为 0）
And 背景色为 split 容器的正常背景（非纯黑 #020617 = bg-background 空坍缩）
And 修复前: wrapper 只含 overflow-hidden（无 flex），TabPane 的 flex-1 失效 → 高度坍缩为 0 → 显示 bg-background 深色 → "二次分屏黑屏"
```

#### BDD-WB-LAYOUT-03: 单 Leaf 模式 → 顶部显示 global TabBar，TabPane 不渲染 per-leaf bar（C15-1 修复后）

```
Given workbenchStore.root.type === 'leaf'
And root 含 tabs: [t1(资产), t2(AI服务)]
When DesktopShell 渲染
Then 顶部 global WorkbenchTabBar 挂载（位于 WorkbenchArea 上方）
And global TabBar 渲染所有 leaf 的 tabs（本场景即 leaf.tabs 的全部）
And WorkbenchArea 内 TabPane 不渲染 per-leaf WorkbenchTabBar（修复后：避免双行重复）
And 视觉上：仅顶部 global bar 一行，TabPane 顶部无第二个 tab 栏
And 修复前: 顶部 global bar + TabPane per-leaf bar 重复显示（双行 bug）
And 修复前(C15-1 误修): TabPane 不渲染 per-leaf bar + DesktopShell 渲染 global bar = 单行；某次 commit 误删 TabPane 的 per-leaf bar + DesktopShell 仍渲染 global bar = 实际无 bar（被该 commit 修复；C15-1 修复后 TabPane 仅在 split 模式渲染 per-leaf bar）
```

#### BDD-WB-LAYOUT-04: 分屏模式 → 顶部 global TabBar 隐藏，每个 pane 自带 per-leaf bar（C15-1 + C15-4）

```
Given workbenchStore.root.type === 'split'
And root 是水平 Split: [L1(资产) | L2(AI服务)]
When DesktopShell 渲染
Then 顶部 global WorkbenchTabBar 不挂载（rootType === 'leaf' 条件为 false）
And L1 内部 TabPane 渲染自己的 per-leaf WorkbenchTabBar（含 L1 的 tabs）
And L2 内部 TabPane 渲染自己的 per-leaf WorkbenchTabBar（含 L2 的 tabs）
And 视觉上：分屏后两个 pane 各自顶部有独立的 tab 栏（VSCode 风格分组）
And 总 tab 元素数量（role="tab"）= L1.tabs.length + L2.tabs.length
And 修复前: 顶部 global bar 跨 leaf 渲染所有 tabs（错误语义：分屏后顶部仍有所有 tab）+ TabPane 无 per-leaf bar = 用户看不到"分屏后 tab 分组"
```

#### BDD-WB-LAYOUT-05: mousedown 找不到容器或 size <= 0 → 放弃拖拽，不调 setSplitSizes（C15-2 衍生）

```
Given Workbench 已水平分屏，SplitResizeHandle 已渲染
When 用户 mousedown handle，但 handle.parentElement === null（DOM 异常）
Or container.clientWidth <= 0（容器尚未布局）
Then 整个拖拽流程不启动（draggingRef = false）
And mousemove 事件被短路（不调 setSplitSizes）
And mouseup 事件被短路（不归一化）
And 视觉上：handle 状态无变化，分屏线不移动
And 修复前: parentElement 为 null 时 fallback 到硬编码 800/600，delta 转换失真，sizes 异常
```

### 18.2 C15 Invariants（4 个）

> **原则**：原 §12 I1~I5 + §15.5 (5 个 INV-DND/DIAG/SET) + §16.2 (3 个 INV-DND-VSC-01~03) 全部保留（不修改），本节追加 4 个 C15 Invariant。

#### INV-LAYOUT-01: SplitRoot 渲染 Split 时所有 child wrapper div 必须是 flex 容器

```
∀ SplitRoot 渲染的 SplitBranch node:
  ∀ child ∈ node.children:
    渲染后的 child wrapper div 必须含 class "flex"
    AND 渲染后的 child wrapper div 必须含 class "flex-col" 或 "flex-row"（方向与父 split 一致）
    ⇒ TabPane 内的 flex-1 必然生效，嵌套分屏新面板必然填满 wrapper
    ⇒ 反之（wrapper 不含 flex）→ Bug 3 复发（二次分屏黑屏）
```

#### INV-LAYOUT-02: SplitResizeHandle mousedown 必须缓存 split 容器尺寸，mousemove 期间不读 DOM

```
∀ SplitResizeHandle.handleMouseDown(e):
  1. container = e.currentTarget.parentElement  // mousedown 时锁定
  2. containerSizeRef.current = isHorizontal ? container.clientWidth : container.clientHeight
  3. draggingRef.current = (container && containerSize > 0) ? true : false

∀ mousemove 事件触发 RAF:
  必须使用 containerSizeRef.current 计算 delta%
  AND 禁止调用 container.clientWidth / container.clientHeight（避免 reflow 抖动）
  AND 禁止 ev.target.closest(...) 重新解析容器（ev.target 在 mousemove 时可能切到子元素）

⇒ 拖拽期间零 DOM reflow，视觉零抖动
⇒ 反之（mousemove 期间读 DOM）→ Bug 2 复发（中间线抖动）
```

#### INV-LAYOUT-03: TabPane 仅在 root.type === 'split' 时渲染 per-leaf WorkbenchTabBar（C15-1 修复后）

```
∀ TabPane 渲染:
  当 workbenchStore.root.type === 'split':
    TabPane 必须渲染 <WorkbenchTabBar leafScope={{ leafId: leaf.id, tabs: leaf.tabs }} />
    AND leafScope 模式: drop target 固定为 leafScope.leafId（不切换）
  当 workbenchStore.root.type === 'leaf':
    TabPane 必须不渲染 per-leaf WorkbenchTabBar
    AND 仅依赖 DesktopShell 顶部 global <WorkbenchTabBar /> 提供 tab UI

⇒ split 模式每个 pane 仍有独立 tab 栏（VSCode 风格）
⇒ leaf 模式不出现顶部 global + per-leaf 双行重复
⇒ 反之（TabPane 在 leaf 模式仍渲染 per-leaf bar）→ 单 leaf 模式双行重复
⇒ 反之（TabPane 在 split 模式不渲染 per-leaf bar）→ Bug 4 复发（分屏后 tab 没有 per-pane 分组）
```

#### INV-LAYOUT-04: DesktopShell 顶部 global TabBar 只在 root.type === 'leaf' 时挂载

```
∀ DesktopShell 渲染:
  当 workbenchStore.root.type === 'leaf':
    顶部 <WorkbenchTabBar />（无 leafScope）必须挂载
  当 workbenchStore.root.type === 'split':
    顶部 <WorkbenchTabBar /> 必须不挂载
    AND 依赖每个 TabPane 自带的 per-leaf TabBar 提供 tab UI

⇒ split 模式无重复 tab bar，leaf 模式有顶部 global bar
⇒ 反之（split 模式仍挂 global bar）→ 顶部跨 leaf 渲染所有 tabs（语义错误）
⇒ 反之（leaf 模式不挂 global bar）→ 单 leaf 无 tab UI（功能缺失）
```

### 18.3 C15 E2E Scenarios（3 个）

> **原则**：原 §13 E2E-1~E2E-3 + §15.6 (E2E-DND/DIAG/SET) + §16.3 (E2E-DND-VSC-01~03) 全部保留（不修改），本节追加 3 个 C15 回归 E2E。

#### E2E-LAYOUT-01: 浏览器拖动水平分屏线 → 视觉稳定无抖动

```
1. 启动应用，水平分屏：左 Leaf 资产 / 右 Leaf AI服务，sizes = [50, 50]
2. 鼠标按下分屏线（mousedown）→ 视觉无变化（开始拖拽）
3. 鼠标缓慢向右移动 80px（耗时 1 秒）→ 视觉上分屏线平滑跟随，无跳变、无 ~2px 抖动
4. 持续移动 200ms 期间，每 16ms 一帧采样 DOM 位置 → 位置单调右移，无来回振荡
5. 释放鼠标（mouseup）→ 分屏线停止在拖动终点，sizes = [60, 40]（mouseup 归一化后）
6. 验证：拖动期间未触发 layout thrashing（Chrome DevTools Performance 面板无 Layout 警告）
7. 验证：拖动期间 setSplitSizes 调用次数 ≤ 5 次（RAF 限频），无连续 re-render
```

#### E2E-LAYOUT-02: 浏览器二次分屏嵌套 → 新面板正常渲染无黑屏

```
1. 启动应用，打开资产 Tab → 单 Leaf 渲染资产模块
2. 拖动资产 Tab 到右侧 → 水平分屏 [资产 | AI服务]
3. 进入右 Leaf (AI服务)，拖动 AI服务 Tab 向下 → 右 Leaf 内部垂直分屏 [AI服务 | 资产#2]
4. 验证：右 Leaf 的 wrapper div 含 `flex flex-col`（DevTools Elements 面板）
5. 验证：内部分屏的两个子 pane 都有可见高度（不为 0）
6. 验证：背景色 = 主题 surface 色，非纯黑 #020617
7. 验证：两个子 pane 的 ModuleViewRenderer 都正常渲染（"AI服务内容"和"资产#2内容"可见）
8. 修复前: 拖到第 3 步后右 Leaf 内部新分屏显示深色背景（黑屏），内容不可见
```

#### E2E-LAYOUT-03: 浏览器分屏后每个 pane 独立 TabBar

```
1. 启动应用，打开资产 Tab → 单 Leaf
2. 验证：顶部 global TabBar 渲染（root.type === 'leaf'）
3. 拖动资产 Tab 到右侧 → 水平分屏
4. 验证：顶部 global TabBar **消失**（root.type 变为 'split'，条件渲染关闭）
5. 验证：左 pane 顶部有 1 个 per-leaf TabBar（"资产管理"）
6. 验证：右 pane 顶部有 1 个 per-leaf TabBar（"资产管理 #2"，因为 Step 3 是把资产 Tab 拖到右侧新建的）
7. 验证：总 role="tab" 元素数量 = 左 pane tabs.length + 右 pane tabs.length
8. 验证：点击左 pane 的 TabBar 中的 Tab → 激活左 pane 内的对应模块（不切换右 pane）
9. 验证：VSCode 风格分屏 tab 分组体验达成
```

### 18.4 C15 Test Skeleton

> **原则**：原 C5/C11/C14 测试文件全部保留；本节追加 2 类新测试（增量补全 + 新增文件）。5 个 contract-tests 目录下的 DnD 阈值/预览色等测试**不需要修改**（C15 不改 DnD 契约）。

#### 18.4.1 `src/components/layout/__tests__/SplitRoot.test.tsx` 增量测试（C15-2 + C15-3）

**新增用例（≥ 5，修复前已存在测试保留）**：

```typescript
// C15-2: SplitResizeHandle 拖动无抖动
describe('SplitResizeHandle — 拖动行为 (C15-2 抖动修复)', () => {
  it('mousedown 缓存 clientWidth=800，mousemove 期间不重读 DOM', async () => {
    // 验证：setup.ts 把 RAF 改成 queueMicrotask 后，mousemove 期间
    //   setSplitSizes 写入的 sizes[0] = 50 + (180-100)/800*100 = 60
    //   即 delta% 计算使用的是 mousedown 缓存的 800（不是后续 mousemove 期间 DOM 读取的值）
  });

  it('拖动期间不归一化（连续 mousemove 不触发额外的 setSplitSizes 抖动）', async () => {
    // 验证：连续 3 次 mousemove → setSplitSizes 调用次数 ≤ 5
    //   修复前: 每次 RAF 都归一化 + setSplitSizes → 30+ 次调用 + 视觉抖动
  });

  it('mousedown 找不到容器（parentElement=null）时放弃', () => {
    // 验证: 不调 setSplitSizes, 不修改 sizes
  });

  it('mousedown 时容器 clientWidth=0 放弃（避免 fallback 800/600 错误值）', () => {
    // 验证: 不调 setSplitSizes
    //   修复前: fallback 800/600, 错误值导致 delta 转换失真
  });

  it('mouseup 归一化：即使 delta 让一侧超过 100%，最终 total 仍为 100', async () => {
    // 验证: 大幅移动 1000px (远超容器 800 宽度, delta%=125%) → mouseup 归一化
  });
});

// C15-3: 嵌套 split wrapper 强制 flex 容器
describe('SplitRoot — 嵌套 split (C15-3 黑屏修复)', () => {
  it('split wrapper divs 是 flex 容器（保证嵌套 split 的 TabPane flex-1 生效）', () => {
    // 验证: outerContainer children 中所有 role!='separator' 的 div 都含 class "flex"
    //   修复前: wrapper 只含 overflow-hidden (无 flex), TabPane flex-1 失效
  });

  it('嵌套 split 树（split 内嵌 split）所有 leaf 内容正确渲染', () => {
    // 验证: 嵌套结构 outer[row] → inner[column] 包含 3 个 leaf
    //   所有 leaf 的 ModuleViewRenderer 都能渲染
  });
});
```

#### 18.4.2 `src/components/layout/__tests__/TabPane.test.tsx` 增量测试（C15-1 + C15-4）

**新增用例（≥ 3，修复前已存在测试保留）**：

```typescript
// C15-1 + C15-4: TabPane 仅在 split 模式渲染 per-leaf WorkbenchTabBar（修复后）
describe('TabPane — per-leaf TabBar (C15-1 修复后)', () => {
  it('单 leaf 模式: TabPane 不渲染 per-leaf bar（修复后，避免双行重复）', () => {
    // 验证: root.type === 'leaf' → [data-leaf-id] .h-9.border-b 数量 = 0
    //   修复前: TabPane 总是渲染 per-leaf bar → 双行重复
  });

  it('split 模式: TabPane 渲染 per-leaf bar，传入正确的 leafScope.leafId', () => {
    // 验证: root.type === 'split' → [data-leaf-id="L1"] .h-9.border-b 非空
    //   [data-leaf-id="L1"] [role="tab"] 数量 = 2 (L1.tabs.length)
  });

  it('split 模式 + 多 leaf: 每个 TabPane 只渲染自己 leaf 的 tabs（不串）', () => {
    // 验证: L1 内部 2 个 tab, L2 内部 1 个 tab, 总 3 个 role="tab"
    //   修复前: 顶部 global bar 跨 leaf 渲染所有 tabs（语义错误）
  });

  it('从 leaf 切换到 split: TabPane 立即挂载 per-leaf bar（响应式订阅）', () => {
    // 验证: setState 切到 split 后, 立即重新渲染并挂载 per-leaf bar
    //   验证 useWorkbenchStore((s) => s.root.type) 响应式订阅正确
  });
});
```

#### 18.4.3 `src/components/layout/__tests__/DesktopShell.test.tsx` 新增测试（C15-1 条件渲染）

**测试文件路径**：`src/components/layout/__tests__/DesktopShell.test.tsx`（新增）

**测试用例（≥ 3）**：

| # | 用例 | 断言 |
|---|------|------|
| 1 | `root.type === 'leaf'` → 顶部 global WorkbenchTabBar 挂载 | DOM query `[data-testid="global-tab-bar"]` 返回非 null |
| 2 | `root.type === 'split'` → 顶部 global TabBar 不挂载 | DOM query `[data-testid="global-tab-bar"]` 返回 null |
| 3 | `root.type` 从 `'leaf'` 切到 `'split'` → 顶部 global TabBar 卸载 | 初始 query 非 null；setState 切到 split 后 query null |

**辅助 mock**：
```typescript
import { render, screen, act } from '@testing-library/react';
import DesktopShell from '../DesktopShell';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';

beforeEach(() => {
  useWorkbenchStore.setState({
    root: { type: 'leaf', id: 'initial', tabs: [], activeTabId: null },
    activeLeafId: null,
  });
});
```

### 18.5 C15 最小业务闭环 S14~S17

> **原则**：原 S1~S7 (proposal) + S8~S10 (C11/C12/C13) + S11~S13 (C14) 全部保留为已完成状态；本节追加 S14~S17 不可降级 P0 闭环（对应 4 个回归 bug）。

---

#### S14: 单 Leaf 模式 → 顶部显示 global TabBar（C15-1 修复后）

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S14.1 | 启动应用，root.type === 'leaf' | T15.COND | workbenchStore.getState().root.type === 'leaf' |
| S14.2 | DesktopShell 顶部挂载 global `<WorkbenchTabBar />` | T15.COND | DOM query `[data-testid="global-tab-bar"]` 非 null |
| S14.3 | 顶部 global bar 渲染所有 leaf.tabs | T15.COND | 顶部 role="tab" 数量 = leaf.tabs.length |
| S14.4 | WorkbenchArea 内 TabPane 不渲染 per-leaf bar（修复后）| T15.PER | `[data-leaf-id] [role="tab"]` 数量 = 0 |
| S14.5 | 单元测试覆盖：3 个 .todo 全部通过 | T15.TEST | `TabPane.test.tsx` ≥ 3 case（单 leaf 不渲染 / split 渲染 / 多 leaf 隔离） |

> **通过标准**: S14.1~S14.5 全部 ✅
>
> **修复说明（C15-1 修订）**: S14.4 之前要求 "WorkbenchArea 内 TabPane 渲染 per-leaf bar"，但浏览器验证发现单 leaf 模式顶部 global bar + per-leaf bar 双行重复。C15-1 修复后，TabPane 仅在 split 模式渲染 per-leaf bar，单 leaf 模式完全不渲染（避免双行重复）。

---

#### S15: 二次分屏嵌套 → 新面板正常渲染，无黑屏（C15-3）

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S15.1 | 水平分屏后，右 Leaf 内部再分屏（嵌套 split） | T15.NEST | root.children 中存在 type === 'split' 的节点 |
| S15.2 | 嵌套 split 的 wrapper div 含 class "flex flex-col" | T15.NEST | DOM query 验证 wrapper className |
| S15.3 | 嵌套 split 的子 pane 高度 > 0 | T15.NEST | DOM query 验证 `clientHeight > 0` |
| S15.4 | 嵌套 split 的 ModuleViewRenderer 渲染内容 | T15.NEST | DOM query 含模块视图的 textContent |
| S15.5 | 背景色 = 主题 surface，非纯黑 #020617 | T15.NEST | `getComputedStyle().backgroundColor !== 'rgb(2, 6, 23)'` |
| S15.6 | 单元测试覆盖：2 个 .todo 全部通过 | T15.TEST | `SplitRoot.test.tsx` 嵌套 split describe ≥ 2 case |

> **通过标准**: S15.1~S15.6 全部 ✅

---

#### S16: 拖动分屏线 → 视觉稳定无抖动（C15-2）

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S16.1 | mousedown handle 一次性缓存 clientWidth | T15.JIT | 单元测试 spy 验证 `containerSizeRef.current` 在 mousedown 后被设置 |
| S16.2 | mousemove 期间 RAF 只读 containerSizeRef | T15.JIT | 单元测试 spy 验证 RAF 期间不调 `container.clientWidth`（不读 DOM） |
| S16.3 | 拖动期间不归一化 | T15.JIT | 单元测试 spy 验证连续 3 次 mousemove → setSplitSizes 调用次数 ≤ 5 |
| S16.4 | mouseup 归一化保证 total = 100 | T15.JIT | 大幅拖动（delta% > 100）后 sizes 总和 = 100 |
| S16.5 | 找不到容器或 size <= 0 → 放弃拖拽 | T15.JIT | 单元测试 spy 验证 `setSplitSizes` 不被调用 |
| S16.6 | 单元测试覆盖：5 个 .todo 全部通过 | T15.TEST | `SplitRoot.test.tsx` SplitResizeHandle describe ≥ 5 case |

> **通过标准**: S16.1~S16.6 全部 ✅

---

#### S17: 分屏后每个 pane 独立 TabBar（C15-4）

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S17.1 | 水平分屏后 root.type === 'split' | T15.PER | workbenchStore.getState().root.type === 'split' |
| S17.2 | 顶部 global TabBar 不挂载 | T15.PER | DOM query `[data-testid="global-tab-bar"]` 返回 null |
| S17.3 | 左 pane 内 TabPane 渲染 per-leaf bar | T15.PER | 左 pane 内部 role="tab" 数量 = 左 leaf.tabs.length |
| S17.4 | 右 pane 内 TabPane 渲染 per-leaf bar | T15.PER | 右 pane 内部 role="tab" 数量 = 右 leaf.tabs.length |
| S17.5 | 总 role="tab" 数量 = Σ 所有 leaf.tabs.length | T15.PER | DOM queryAll('[role="tab"]').length === Σ |
| S17.6 | 单元测试覆盖：3 个 .todo 全部通过 | T15.TEST | `TabPane.test.tsx` 分屏 describe ≥ 3 case |

> **通过标准**: S17.1~S17.6 全部 ✅

---

## 18.6 C15 关键术语交叉引用（doc-sync 增量 — 2026-07-09）

> **本节目的**：在 spec.md 中显式引用 C15 引入的 4 个核心术语名称，避免仅在 contracts/ 中定义而 spec.md 中以描述性文字绕开。本节**不修改** §18.1~§18.5 任何字符，仅在 §18.5 之后追加术语索引。

### 18.6.1 4 个核心术语对照表

| 术语 | 类别 | 定义位置 | spec 行为引用 | 实现位置 |
|------|------|----------|----------------|----------|
| **`WorkbenchTabBar.leafScope`** | API prop | [contracts/api-contracts.md §C15.1](./contracts/api-contracts.md) | §18.2 INV-LAYOUT-03 + §18.4.2 TabPane 增量 | `src/components/layout/WorkbenchTabBar.tsx` |
| **`SplitResizeHandle.containerSizeRef` (container cache)** | 内部 ref | [contracts/domain-models.md §C15.2](./contracts/domain-models.md) | §18.1 BDD-WB-LAYOUT-01/05 + §18.2 INV-LAYOUT-02 | `src/components/layout/SplitRoot.tsx` L97-157 |
| **`FlexContainerHint`** (FlexContainerClassName) | 类型别名 | [contracts/domain-models.md §C15.3](./contracts/domain-models.md) | §18.2 INV-LAYOUT-01 + §18.1 BDD-WB-LAYOUT-02 | `src/components/layout/SplitRoot.tsx` SplitBranch render |
| **`GlobalTabBarCondition`** (GlobalTabBarMountCondition) | 类型别名 | [contracts/domain-models.md §C15.4](./contracts/domain-models.md) | §18.2 INV-LAYOUT-04 + §18.1 BDD-WB-LAYOUT-03/04 | `src/components/layout/DesktopShell.tsx` L65-69 |

### 18.6.2 术语使用规范

- **spec.md**（本文档）使用术语名直接引用，**不重新定义**契约字段 → 单一真相源 = `contracts/`
- **contracts/** 是术语唯一定义点（type signature + invariant + constraint）
- **src/** 引用术语时必须在代码注释中 `@see` 指向 `contracts/domain-models.md §C15.x`
- **validation-rules.md** 在 `V-LAYOUT-*` 规则中必须引用对应术语（已在 §C15.5/§C15.6 完成）
- **index 三件套**（.docindex.json / .docmap.json / DOCSMAP.md）必须收录 4 个术语（doc-updater 验证）

### 18.6.3 引用矩阵验证（doc-updater 报告）

| 术语 | spec.md | domain-models.md | api-contracts.md | validation-rules.md | design.md | state-card.md |
|------|:---:|:---:|:---:|:---:|:---:|:---:|
| `WorkbenchTabBar.leafScope` | ✅ §18.6.1 + §18.2 INV-LAYOUT-03 | ✅ §C15.1 | ✅ §C15.1 | ✅ §C15.1 | ✅ §C14 + §C15 | ✅ |
| `SplitResizeHandle` + container cache | ✅ §18.6.1 + §18.2 INV-LAYOUT-02 | ✅ §C15.2 | ✅ §C15.2 | ✅ §C15.3/§C15.4 | ✅ §C15.1 | ✅ |
| `FlexContainerHint` | ✅ §18.6.1 + §18.2 INV-LAYOUT-01 | ✅ §C15.3 | ✅ §C15 | ✅ §C15.5（待追加） | ✅ §C15.3 | ✅ |
| `GlobalTabBarCondition` | ✅ §18.6.1 + §18.2 INV-LAYOUT-04 | ✅ §C15.4 | ✅ §C15.4 | ✅ §C15.2 | ✅ §C15.4 | ✅ |

> 注：术语使用规范与 contracts/ 的 type signature 严格一致；doc-updater 必须保证 4 个术语在索引中存在。

---

## 19. AOP POST 自检（C15 增量批次 — 2026-07-09）

| # | 检查项 | 状态 | 证据 |
|---|--------|:----:|------|
| 1 | BDD 新增 ≥ 3 | ✅ | §18.1 提供 5 个新增 BDD（BDD-WB-LAYOUT-01~05） |
| 2 | Invariants 新增 ≥ 2 | ✅ | §18.2 提供 4 个新增 Invariants（INV-LAYOUT-01~04） |
| 3 | E2E 新增 ≥ 3 | ✅ | §18.3 提供 3 个新增 E2E（E2E-LAYOUT-01~03） |
| 4 | Out of Scope 增量 ≥ 3 | ✅ | §1.8 列出 4 项（16/17/18/19） |
| 5 | In-Scope 增量 ≥ 3 | ✅ | §1.7 列出 4 项（19/20/21/22） |
| 6 | Test Skeleton ≥ 2 文件 | ✅ | §18.4 列出 2 个增量测试文件（SplitRoot.test.tsx 增量 + TabPane.test.tsx 增量）+ 1 个新增测试文件（DesktopShell.test.tsx） |
| 7 | 原 spec.md §1.1 10 项 In-Scope 全部保留 | ✅ | 未修改 §1.1 任何字符 |
| 8 | 原 spec.md §1.2 7 项 Out of Scope 全部保留 | ✅ | 未修改 §1.2 任何字符 |
| 9 | 原 §1.3 C11/C12/C13 增量 In-Scope 全部保留 | ✅ | §1.3 完整保留（条目 11/12/13） |
| 10 | 原 §1.4 C11/C12/C13 增量 Out of Scope 全部保留 | ✅ | §1.4 完整保留（条目 8/9/10/11） |
| 11 | 原 §1.5 C14 In-Scope 全部保留 | ✅ | §1.5 完整保留（条目 14/15/16/17/18） |
| 12 | 原 §1.6 C14 Out of Scope 全部保留 | ✅ | §1.6 完整保留（条目 12/13/14/15） |
| 13 | 原 §11 BDD S1~S6 全部保留 | ✅ | §11 完整保留 6 个 BDD 场景 |
| 14 | 原 §12 Invariants I1~I5 全部保留 | ✅ | §12 完整保留 5 个 Invariants |
| 15 | 原 §13 E2E E2E-1~E2E-3 全部保留 | ✅ | §13 完整保留 3 个 E2E 场景 |
| 16 | 原 §15.4 BDD-DND/HL/DIAG/SET 全部保留 | ✅ | §15.4 完整保留 10 个 BDD |
| 17 | 原 §15.5 INV-DND/DIAG/SET 全部保留 | ✅ | §15.5 完整保留 5 个 Invariants |
| 18 | 原 §15.6 E2E-DND/DIAG/SET 全部保留 | ✅ | §15.6 完整保留 3 个 E2E 场景 |
| 19 | 原 §16.1 BDD-DND-VSC-01~05 全部保留 | ✅ | §16.1 完整保留 5 个 BDD |
| 20 | 原 §16.2 INV-DND-VSC-01~03 全部保留 | ✅ | §16.2 完整保留 3 个 Invariants |
| 21 | 原 §16.3 E2E-DND-VSC-01~03 全部保留 | ✅ | §16.3 完整保留 3 个 E2E 场景 |
| 22 | 原 S1~S13 最小闭环全部保留 | ✅ | proposal.md §6 + §15.7 + §16.6 完整保留；新增 S14~S17 在 §18.5 |
| 23 | 兼容性声明 | ✅ | spec.md §18 顶部声明 C15 是 ADDITIVE，不修改 §1.1~§1.6 任何字符，不修改 §11~§17 任何字符 |
| 24 | 4 个 bug 一一对应 C15-1/2/3/4 | ✅ | §1.7 行 19/20/21 + §1.7 行 22（衍生） + §18.1 BDD-01/02/03/04/05 一一对应 |
| 25 | 不动实现代码 | ✅ | C15 实现已在 working tree，本批次仅补写文档；委派 implementer 不需要执行 |

**自检结论**：✅ 25/25 通过。可以移交 contract-writer 增量批次。

---

## 变更记录（增量批次）

| 日期 | 变更 | 作者 |
|------|------|------|
| 2026-07-06 | 初始 spec（§1-§14）| spec-writer (起草) + general_purpose_task (落盘) |
| 2026-07-07 | 第一增量批次 §1.3/§1.4/§3.1/§15 + 3 个新原型 + 1 个新协议 | spec-writer (增量补写) |
| 2026-07-07 | 第二增量批次 §1.5/§1.6/§16/§17 + 4 个新原型（drop-overlay-*）+ C14 兼容性声明 | spec-writer (C14 增量补写) |
| 2026-07-09 | 第三增量批次 §1.7/§1.8/§18/§19 + 4 个 bug 修复回归文档（C15-1~C15-4）+ 25 项 AOP 自检 | spec-writer (C15 增量补写) |
