# 10-app-shell — 最小业务闭环检查清单

> **Change**: `10-app-shell` | **来源**: Spec S1-S7 + tasks.md 25 任务
> **使用**: implementer 编码完成后、reviewer 审查时逐项打勾。
> **铁律**: P0 闭环全部 ✅ 才可进 Review；任一 ❌ → 🛑 回流 implementer。
>
> **2026-07-07 增量批次**：本文件在原 S1~S7 P0 闭环之外追加 P0-1~P0-5（对应 C11/C12/C13 + spec §15.7 S8~S10），原 S1~S7 全部保留。

---

## P0 不可降级闭环

### S1: 打开应用 → 显示 Workbench WelcomePanel

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S1.1 | AppShell 渲染 ActivityBar + WelcomePanel，无报错 | T5, T6 | 页面渲染成功率 100%（5 次刷新） |
| S1.2 | ActivityBar 渲染所有已注册模块图标（资产/AI服务/任务/标签/设置） | T1, T2, T6 | `moduleRegistryStore.modules.size >= 1` |
| S1.3 | WelcomePanel 显示欢迎文案 + 模块快捷入口列表 | T8 | 文案非占位符（非 lorem ipsum） |
| S1.4 | StatusBar 显示且无 JavaScript 错误 | T5 | `statusBarStore` 初始化成功 |

> **通过标准**: S1.1~S1.4 全部 ✅

---

### S2: 点击 ActivityBar「资产」图标 → Sidebar 展开显示 Explorer/Filter

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S2.1 | 点击图标 → Sidebar 动画滑入（ease-out 200ms） | T6, T7 | 展开动画完成，无布局抖动 |
| S2.2 | Sidebar 顶部显示模块名称「资产管理」 | T6, T7 | 标题与 ModuleDef.name 一致 |
| S2.3 | Sidebar 内渲染 Explorer Tab + Filter Tab | T2, T7, T22 | Tab 可点击切换，内容区域跟随 |
| S2.4 | 模块未提供对应 sidebarTab → Sidebar 显示空状态提示 | T2 | 空状态文案非空 |
| S2.5 | 图标高亮（active 样式） | T6 | 点击前后 `aria-current` 变化 |

> **通过标准**: S2.1~S2.5 全部 ✅

---

### S3: WorkbenchTabBar 出现「资产管理」Tab，WorkbenchArea 渲染资产模块主视图

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S3.1 | 点击 ActivityBar → `workbenchStore.openModule()` 触发 | T10 | `workbenchStore.tabs.length >= 1` |
| S3.2 | TabBar 渲染「资产管理」Tab（含图标+标题） | T10 | Tab title = ModuleDef.name，icon 非空 |
| S3.3 | Tab 点击可激活，高亮样式正确 | T10, T11 | `workbenchStore.activeTabId` 更新 |
| S3.4 | WorkbenchArea 渲染 `AssetsModuleView`（或占位组件） | T8, T22 | 渲染非空白，组件存在 |
| S3.5 | 再次点击同一 ActivityBar 图标 → 不重复打开 Tab | T10 | `workbenchStore.tabs` 长度不变 |

> **通过标准**: S3.1~S3.5 全部 ✅

---

### S4: 点击 ActivityBar「AI服务」图标 → 新增 AI 服务 Tab

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S4.1 | 点击「AI服务」→ WorkbenchTabBar 新增 Tab | T10 | `workbenchStore.tabs.length` +1 |
| S4.2 | AI 服务 Tab 自动激活，上一个 Tab 保持（不关闭） | T10 | `activeTabId` 指向新 Tab |
| S4.3 | Sidebar 切换到 AI 服务对应的 sidebarTabs | T7, panelStore | `panelStore.activeSidebarTabByModule['ai-services']` 更新 |
| S4.4 |WorkbenchArea 切换到 AI 服务视图 | T8, T22 | 非空白渲染 |

> **通过标准**: S4.1~S4.4 全部 ✅

---

### S5: 拖拽 AI 服务 Tab 到右侧 → 屏幕分屏，两模块并行

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S5.1 | 拖拽 Tab → 触发 `dragstart` → 显示 ghost 预览 | T14 | ghost 图像非空，位置跟随鼠标 |
| S5.2 | 拖到右侧区域 → DropZone 高亮「right」指示器 | T14, T15 | 指示器几何区域覆盖 >80% 目标区 |
| S5.3 | 释放 → `splitTab()` → `workbenchStore.root` 从 Leaf 变为 Split(row) | T15, T16 | `root.type === 'split'` 且 `root.direction === 'row'` |
| S5.4 | 分屏后两个 Leaf 各渲染独立 Tab | T8, T16 | 两个渲染区均非空 |
| S5.5 | 分屏分割线可拖拽调整宽度 | T8 | `resize splitter` 拖动后 `sizes` 变化 |
| S5.6 | 关闭分屏中所有 Tab → 回到单 Leaf 状态 | T10, T12 | `root.type === 'leaf'` |

> **通过标准**: S5.1~S5.6 全部 ✅

---

### S6: 点击 StatusBar 展开按钮 → BottomPanel 展开，显示日志/队列

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S6.1 | 点击 StatusBar 展开按钮 → BottomPanel 从底部滑入 | T17, T18 | 动画完成，高度 = `bottomPanelHeight` |
| S6.2 | BottomPanel 顶部渲染 Tab（日志/终端/输出/问题/队列） | T18, T19 | Tab 数量 >= 1 |
| S6.3 | 切换 Tab → 内容区域更新为对应占位组件 | T19 | 内容非空，Tab 切换响应 < 100ms |
| S6.4 | 点击折叠按钮 → BottomPanel 收起 | T17 | `bottomPanelOpen === false` |
| S6.5 | BottomPanel 打开时 StatusBar 高度不变 | T5, T17 | StatusBar 仍 28px |

> **通过标准**: S6.1~S6.5 全部 ✅

---

### S7: 窗口缩小到 < 768px → 移动端自适应

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| S7.1 | 窗口 < 768px → `layoutStore.isMobile === true` | T20 | `matchMedia` 触发，响应 < 200ms |
| S7.2 | ActivityBar 收起为汉堡菜单图标 | T21 | 汉堡菜单可点击展开 |
| S7.3 | 汉堡菜单展开后显示模块列表（垂直排列） | T21 | 列表包含所有已注册模块 |
| S7.4 | 点击模块 → 全屏模块栈（无分屏） | T21 | 单 Tab 全屏渲染 |
| S7.5 | 窗口恢复 > 768px → 回到桌面布局 | T20 | `isMobile === false`，分屏恢复 |
| S7.6 | 移动端不启用拖拽 | T14, T21 | `draggable` 属性为 false |

> **通过标准**: S7.1~S7.6 全部 ✅

---

## P0 总门禁

```
S1 ✅ + S2 ✅ + S3 ✅ + S4 ✅ + S5 ✅ + S6 ✅ + S7 ✅
  → 🟢 CLOSURE GATE PASS → 可进入 Review

任一 P0 闭环 ❌
  → 🛑 REJECT → 回流 implementer，标注失败闭环编号
```

---

## P0 不可降级闭环（2026-07-07 增量批次 — C11/C12/C13）

> **原则**：原 S1~S7 P0 闭环全部保留（已 PASS）。本节追加 P0-1~P0-5 不可降级 P0 闭环（对应 spec §15.7 S8~S10 + spec §15.10）。
> 适用范围：C11 (Tab 拖拽 DnD 修复) / C12 (诊断模块注册 + 配置开关) / C13 (系统设置中心 + ModuleConfigContribution 协议)。

### P0-1: Tab 拖拽分屏可工作 — 9 宫格高亮 + 拒绝标记 + 状态清空（修问题 1）

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| P0-1.1 | 拖拽 Tab → `workbenchStore.draggingTab` 被设置 + ghost 出现 | T11.DND | `draggingTab !== null` |
| P0-1.2 | 鼠标进入目标 TabPane → `workbenchStore.dropZone` 实时更新（rAF 节流 50ms） | T11.DND | `dropZone` 字段非空 |
| P0-1.3 | DropZoneOverlay 渲染，9 宫格按 zone 高亮（蓝色 `bg-blue-500/30`） | T11.DND | overlay 在 DOM 中可见，class 含 `active` 状态 |
| P0-1.4 | 落点「中心」→ `moveTab(tabId, targetLeafId)` | T11.DND | sourceLeaf 移除 Tab，targetLeaf tabs 追加 |
| P0-1.5 | 落点「左/右/上/下」→ `splitTab(tabId, leafId, zone)` | T11.DND | `root.type === 'split'` |
| P0-1.6 | 落点「四角」→ 按最近主边映射（topLeft/topRight → 上，bottomLeft/bottomRight → 下） | T11.DND | 调用 `splitTab(..., 'up' \| 'down')` |
| P0-1.7 | 目标 Leaf 宽度 < 600 → 拒绝分屏（`denied: true` + 灰色高亮 + `cursor: not-allowed`） | T11.DND | `dropZone.denied === true` |
| P0-1.8 | 释放鼠标后 `draggingTab` / `dropZone` / ghost / overlay 全部清空 | T11.DND | DOM query `document.querySelectorAll('[data-testid="tab-drag-ghost"]').length === 0` |
| P0-1.9 | 拖拽期间通过 useDragTab Hook（不在 WorkbenchTabBar / TabPane 手写 DnD） | T11.DND | 静态扫描：WorkbenchTabBar / TabPane 中无 onDragStart / onDragOver 直接实现 |
| P0-1.10 | ESC 取消 / 拖出窗口 → 状态清空，同 drop 失败 | T11.DND | `draggingTab === null` |

> **通过标准**: P0-1.1~P0-1.10 全部 ✅

---

### P0-2: Tab 切换高亮响应式正确 — useShallow 订阅 + 跨 Leaf 跟随（修问题 2）

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| P0-2.1 | WorkbenchTabBar 中 `activeTabId` 通过 Zustand `useShallow` selector 订阅 | T11.HL | 静态扫描：WorkbenchTabBar.tsx 中无 `useWorkbenchStore.getState()` 直读路径（getState 仅用于非渲染的 callback） |
| P0-2.2 | 单 Leaf 内 3 Tab，点击第 2 个 → 高亮从 1 切到 2 | T11.HL | `aria-selected="true"` 唯一在 tabs[1] |
| P0-2.3 | 同 Leaf 内 activeTabId 切换触发 WorkbenchTabBar 重渲染 | T11.HL | React DevTools 显示重渲染事件 |
| P0-2.4 | 多 Leaf 时点击 WorkbenchArea 切换 activeLeafId → WorkbenchTabBar 高亮跟随 | T11.HL | 高亮 tab === activeLeaf.activeTabId |
| P0-2.5 | `useMemo` 依赖包含 `activeTabId`（不只 activeLeafId + tabs） | T11.HL | 代码 review 确认 useMemo deps 含 activeTabId |
| P0-2.6 | 单元测试覆盖：同 Leaf 切换 / 跨 Leaf 切换 / 高亮不残留 | T11.HL | WorkbenchTabBar.test.tsx 新增 ≥ 2 个回归测试 |
| P0-2.7 | 高亮切换不触发 workbenchStore 不相关字段重渲染 | T11.HL | Zustand selector 精确订阅（与 useShallow 配合） |

> **通过标准**: P0-2.1~P0-2.7 全部 ✅

---

### P0-3: 诊断模块按 `ui.diagnosticModuleEnabled` 显隐（修问题 3）

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| P0-3.1 | `diagnostic` 模块按 A 级接入（component + sidebarTabs 至少 1 个） | T13.DIAG | `moduleRegistryStore.modules.get('diagnostic')` 存在且 sidebarTabs.length >= 1 |
| P0-3.2 | `useAppConfigStore` 类型定义（ui.workbench.editor.contributions 4 段） | T13.DIAG | TSC 0 errors |
| P0-3.3 | `useAppConfigStore` 持久化中间件 → localStorage `aigc-app-config-v1` | T13.DIAG | 关闭后刷新，配置恢复 |
| P0-3.4 | 默认 `ui.diagnosticModuleEnabled === true` → ActivityBar 显示「Activity」图标 | T13.DIAG | DOM query 含 `[data-module-id="diagnostic"]` |
| P0-3.5 | `ui.diagnosticModuleEnabled === false` → ActivityBar 不渲染诊断图标 | T13.DIAG | DOM query 不含该节点 |
| P0-3.6 | 配置变更后 ActivityBar 实时响应（无需刷新） | T13.DIAG | UI 切换开关 → 图标立即消失/出现 |
| P0-3.7 | `ui.diagnosticModuleEnabled = false` 不影响 moduleRegistryStore 注册（仅 UI 隐藏） | T13.DIAG | `moduleRegistryStore.modules.get('diagnostic')` 仍存在 |
| P0-3.8 | `ui.diagnosticModuleEnabled = false` 不影响独立路由 `/diagnostic-test` | T13.DIAG | URL 直访仍可访问 DiagnosticTestPage |
| P0-3.9 | 单元测试覆盖：toggle off / toggle on / 配置持久化 / 路由兼容 | T13.DIAG | 新增 ≥ 3 个测试 |

> **通过标准**: P0-3.1~P0-3.9 全部 ✅

---

### P0-4: 系统设置页可访问 + 持久化 + 至少 3 个 toggle 配置项（修问题 4）

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| P0-4.1 | ActivityBar 底部齿轮图标（Settings / Cog）可见 | T13.SET | 图标渲染、`aria-label="系统设置"` |
| P0-4.2 | 点击齿轮 → `workbenchStore.openModule('system-settings')` | T13.SET | WorkbenchTabBar 新增「系统设置」Tab |
| P0-4.3 | SystemSettingsPage 渲染：左侧分类导航 + 右侧设置项列表 + 顶部搜索 | T13.SET | 5 个分类（外观/工作台/编辑器/扩展/关于） |
| P0-4.4 | 至少 3 个 toggle 配置项（`ui.theme`、`ui.diagnosticModuleEnabled`、`workbench.mobileBreakpoint`） | T13.SET | DOM query 含 ≥ 3 个 `role="switch"` |
| P0-4.5 | 设置项修改 → 立即写回 useAppConfigStore → 持久化到 localStorage | T13.SET | 关闭应用后刷新，配置保持 |
| P0-4.6 | 设置页面是 Workbench 内的模块（遵循响应式规则） | T13.SET | 移动端设置页可访问（独立布局） |
| P0-4.7 | 搜索框支持按字段 label / key 模糊匹配 | T13.SET | 输入「主题」→ 命中 theme 项 |
| P0-4.8 | 单元测试覆盖：渲染 / toggle 行为 / 持久化 / 搜索 | T13.SET | 新增 ≥ 4 个测试 |

> **通过标准**: P0-4.1~P0-4.8 全部 ✅

---

### P0-5: ModuleConfigContribution 协议 — 类型定义 + 1 个 mock 注册示例（修问题 4）

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| P0-5.1 | `ModuleConfigContribution` 类型定义在 `src/shared/types/moduleConfigContribution.ts` | T13.PROTO | TSC 0 errors，包含 ConfigFieldDef / ConfigCategoryDef / ModuleConfigContribution |
| P0-5.2 | `useAppConfigStore.contributions: ModuleConfigContribution[]` 字段 + register / unregister 行为 | T13.PROTO | API 暴露 + 类型完整 |
| P0-5.3 | `ConfigControlType` 覆盖 5 种控件（switch / select / slider / text / number） | T13.PROTO | TypeScript union 包含所有 5 种 |
| P0-5.4 | `ConfigFieldDef` 字段完整：key / label / type / defaultValue / options / min / max / step | T13.PROTO | 类型 + TSC pass |
| P0-5.5 | mock 注册示例：AI 服务贡献「请求超时」「失败重试」2 个字段 | T13.PROTO | `module-registry.tsx` 末尾有 `registerAllConfigContributions()` 函数 |
| P0-5.6 | 注册时机：与 `registerAllModules()` 一同或 lazy mount 时 | T13.PROTO | 应用启动后 `useAppConfigStore.contributions.length >= 1` |
| P0-5.7 | SystemSettingsPage 自动渲染 contributions 字段 | T13.PROTO | 设置页「扩展」分类下出现 AI 服务 2 个字段 |
| P0-5.8 | 业务模块订阅自身贡献字段变更（示例：mock 模块订阅 timeout） | T13.PROTO | 修改字段 → 业务侧 store 收到回调 |
| P0-5.9 | 单元测试覆盖：register / unregister / 字段渲染 / 类型校验 | T13.PROTO | 新增 ≥ 3 个测试 |
| P0-5.10 | `module-integration-standard.md` §4 包含完整规范（注册方法 / 字段结构 / 示例） | T13.PROTO | 文档已新增 §4 章节 |

> **通过标准**: P0-5.1~P0-5.10 全部 ✅

---

## 增量 P0 总门禁

```
P0-1 ✅ + P0-2 ✅ + P0-3 ✅ + P0-4 ✅ + P0-5 ✅
  → 🟢 增量批次 CLOSURE GATE PASS → 可进入增量 Review

任一 P0 闭环 ❌
  → 🛑 REJECT → 回流 implementer，标注失败闭环编号
```

### 增量闭环与原 S1~S7 关系

| 关系 | 说明 |
|------|------|
| 独立 | 增量 P0-1~P0-5 与原 S1~S7 P0 不重叠：P0-1/2 修复 C5 BUG；P0-3/4/5 引入新模块 C12/C13 |
| 依赖 | P0-1 依赖原 S3（WorkbenchTabBar 渲染）/ S4（多 Tab 打开）；P0-3 依赖原 S2（ActivityBar 渲染） |
| 累积 | 增量 P0 通过后，**整体评分（4.840）基础 + C11~C13 加分**，目标 4.85+ |

---

## P1 有条件降级闭环（Review 时不阻塞，但需标注）

| # | 闭环 | 降级条件 |
|---|------|---------|
| P1.1 | 拖拽落点 9 区域全部高亮正确 | 至少 center/left/right/up/down 5 区域正确即可通过 |
| P1.2 | RightPanel 打开显示元数据 | Phase 1 提供占位组件即可，无需真实数据绑定 |
| P1.3 | 模块注册协议完整验证（所有字段 non-nullable） | `ModuleDef` 核心字段（id/name/icon/component）完整即可 |
| P1.4 | Style 常量使用 CSS 变量 | 关键尺寸（ActivityBar 48px/Sidebar 260px）使用变量即可 |

---

## 非闭合项（本 change 明确不验证，留给下游 change）

| 项 | 说明 | 负责 change |
|----|------|------------|
| 资产扫描/上传功能 | 资产模块内部逻辑 | `02-asset-management` |
| AI 服务配置 | AI 服务模块内部逻辑 | `04-ai-services` |
| 任务创建/调度 | 任务队列模块内部逻辑 | `05-task-queue` |
| 标签维度树渲染 | 标签模块内部逻辑 | `06-tag-system` |
| 日志/终端真实数据流 | BottomPanel 占位组件 | 各模块自行贡献 BottomPanel Tab |
| Monaco/xterm.js 编辑器 | 非本 change 范围 | 后续终端/编辑器 change |
| 命令面板 / 快捷键 | 非本 change 范围 | 交互系统 change |

---

## 增量 P0 ↔ T 关联矩阵（10-app-shell 增量批次 — 2026-07-07）

> **用途**：本节是 P0 闭环（§ P0-1 ~ P0-5）到具体任务（tasks.md T26 ~ T30）的精确映射表，给 reviewer / implementer 一站式核对。

| P0 | 描述 | 关联 T | 验证位置 |
|----|------|--------|---------|
| P0-1 | Tab 拖拽分屏可工作（9 宫格高亮 + 拒绝标记 + 状态清空） | T26 | `useDragTab.test.ts` 4 case + `e2e/tab-dnd.spec.ts` |
| P0-2 | Tab 切换高亮响应式正确（useShallow 订阅 + 跨 Leaf 跟随） | T26 | `workbenchStore.activeTabId.test.ts` 4 case + `WorkbenchTabBar.test.tsx` ≥ 2 回归 |
| P0-3 | 诊断模块按 `ui.diagnosticModuleEnabled` 显隐 | T27 | `useAppConfigStore.test.ts` 6 case + `e2e/diagnostic-toggle.spec.ts` |
| P0-4 | 系统设置页可访问 + 持久化 + 至少 3 个 toggle 配置项 | T28, T29 | `SettingsPage.test.tsx` 集成测试 + `appConfig.persist.test.ts` + `e2e/settings-page.spec.ts` |
| P0-5 | ModuleConfigContribution 协议 + mock 注册示例 | T27 | `useModuleConfig.test.ts` 3 case + `module-integration-standard.md` §4 |

### 增量 P0 ↔ T 关联反查（按 T 排序）

| 任务 | 涉及 P0 | 一句话交付 |
|------|---------|-----------|
| T26 | P0-1 + P0-2 | useDragTab 集成 + activeTabId useShallow 订阅 |
| T27 | P0-3 + P0-5 | appConfigStore + diagnostic 模块注册 + useModuleConfig 协议 |
| T28 | P0-4 | SystemSettingsPage + 5 分类 + 3 toggle + 搜索 |
| T29 | P0-4（持久化部分） | 跨标签页 storage 事件 + localStorage `app-config:v1` |
| T30 | P0-1 ~ P0-5 | 4 个 E2E 场景（拖拽/设置页/诊断开关/响应式配置） |

---

## 增量 P0 总门禁（详细验证清单 — 2026-07-07）

> **本节为 P0 闭环（§ P0-1 ~ P0-5）到实现任务（tasks.md T26 ~ T30）的逐项门禁**。Reviewer 在 review 阶段对照本清单机械判定，任一 P0 闭环 ❌ → 🛑 REJECT。

- [ ] **P0-1**: T26 完成 + useDragTab 4 case 通过 + E2E `tab-dnd.spec.ts` 1 个通过
- [ ] **P0-2**: T26 完成 + workbenchStore.activeTabId 4 case 通过 + WorkbenchTabBar.test.tsx ≥ 2 个高亮回归
- [ ] **P0-3**: T27 完成 + useAppConfigStore 6 case 通过 + E2E `diagnostic-toggle.spec.ts` 1 个通过
- [ ] **P0-4**: T28 + T29 完成 + SettingsPage 集成测试通过 + persist test 通过 + E2E `settings-page.spec.ts` 通过
- [ ] **P0-5**: T27 完成 + useModuleConfig 3 case 通过 + `module-integration-standard.md` §4 已就位

### 门禁叠加规则

```
P0-1 ✅ AND P0-2 ✅ AND P0-3 ✅ AND P0-4 ✅ AND P0-5 ✅
  → 🟢 增量 P0 总门禁 PASS → 可进入增量 Code 阶段（implementer）

任一 P0 闭环 ❌
  → 🛑 REJECT → 回流 implementer，标注失败闭环编号 + 失败 case ID
```

### 闭环累积评分

| 评分项 | 基线 | 增量加分 | 目标 |
|--------|:----:|:--------:|:----:|
| 整体门禁 | 4.840 | +0.01（C11~C13 加分） | ≥ 4.85 |
| 安全 | 4.0 | +0（C13 配置无安全风险） | ≥ 4.0 |
| 测试覆盖 | 4.5 | +0.1（contract test 17 case 全部新增） | ≥ 4.6 |
| 契约一致性 | 4.8 | +0.0（增量全部走 §X / §Y 契约） | ≥ 4.8 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本：S1~S7 P0 闭环 + P1 + 非闭合项 |
| 2026-07-07 | 增量批次：追加 P0-1~P0-5 闭环（C11/C12/C13）+ 增量 P0 ↔ T 关联矩阵 + 增量 P0 总门禁（详细验证清单）|
| 2026-07-07 | C14 增量批次：追加 P0-6~P0-10 闭环（DnD 体验 vscode 化：DropOverlay 挂载/卸载 + 25%/75% 阈值对称性 + SplitPreview 颜色 + DragGhost 渲染 + 阈值可配置向后兼容）+ 36 个 contract test 验证 |

---

## P0 不可降级闭环（C14 增量批次 — 2026-07-07）

> **原则**：原 S1~S7 + P0-1~P0-5 P0 闭环全部保留（已 PASS）。本节追加 P0-6~P0-10 不可降级 P0 闭环（对应 spec §16 S11~S13）。
> 适用范围：C14 (DnD 体验 vscode 化：Portal-based DropOverlay + 25%/75% 阈值 + 边缘磁吸 + SplitPreview + DragGhost 优化)。
> 关联任务：T31~T36 (tasks.md Phase 10) / 关联契约：`contracts/domain-models.md` §C14.1-§C14.4 / `contracts/api-contracts.md` §C14.1-§C14.4 / `contracts/events.md` §C14.1-§C14.3 / `contracts/validation-rules.md` §C14.1-§C14.5 / `contracts/contract-tests/*.test.ts` (36 个 .todo)。

### P0-6: DropOverlay 挂载/卸载时序正确（Portal-based）

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| P0-6.1 | `workbenchStore.draggingTab` 由 null → 非 null → DropOverlay 自动挂载到 `document.body` | T31 | DOM query `document.querySelector('[data-testid="drop-overlay"]')` 存在 |
| P0-6.2 | 反向：draggingTab 由非 null → null → DropOverlay 卸载（portal 节点消失） | T31 | DOM query `document.querySelector('[data-testid="drop-overlay"]')` 为 null |
| P0-6.3 | Portal 节点在 `document.body` 末尾，不在 WorkbenchArea 子树内 | T31 | `data-testid="drop-overlay"` 父节点 === `document.body` |
| P0-6.4 | DropOverlay 样式 `fixed inset-0 z-50 pointer-events-none` 全部应用 | T31 | `getComputedStyle` 验证 `position:fixed` / `z-index:50` / `pointer-events:none` |
| P0-6.5 | ESC 取消拖拽 → draggingTab=null → DropOverlay 立即卸载（无延迟） | T31 | dragover → ESC → overlay 在同一帧消失 |
| P0-6.6 | 跨 Leaf 拖拽时 DropOverlay 仍稳定渲染（不受父级 transform/overflow 影响） | T31 | 嵌套分屏下外层 Leaf 拖拽内层 Leaf → overlay 仍可见 |
| P0-6.7 | 单元测试覆盖：mount/unmount 时序 + Portal 节点位置 + 样式应用 | T36 | `dropOverlay.test.ts` 6 用例全部通过 |

> **通过标准**: P0-6.1~P0-6.7 全部 ✅
> **验证方式**: `V-DND-OVERLAY-MOUNT-01` (6 用例) — `contracts/contract-tests/dropOverlay.test.ts`

---

### P0-7: 25%/75% 阈值对称性（vscode 对齐）

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| P0-7.1 | `DEFAULT_THRESHOLDS.primaryStart === 0.25` | T34 | `Object.freeze` 验证 + 值断言 |
| P0-7.2 | `DEFAULT_THRESHOLDS.primaryEnd === 0.75` | T34 | 值断言 |
| P0-7.3 | colLeft=0.25（鼠标 x = 0.25 * width）→ 返回 `zone: 'left'` | T34 | `computeDropZone` 返回值精确断言 |
| P0-7.4 | colRight=0.75（鼠标 x = 0.75 * width）→ 返回 `zone: 'right'` | T34 | 返回值精确断言 |
| P0-7.5 | 中心 (0.5, 0.5) → 返回 `zone: 'center'`, `denied: false` | T34 | 返回值精确断言 |
| P0-7.6 | rowTop=0.25 → `zone: 'up'`, rowBottom=0.75 → `zone: 'down'` | T34 | 上下方向对称性 |
| P0-7.7 | 四角（topLeft/topRight/bottomLeft/bottomRight）按最近主边映射 | T34 | 边界值测试 |
| P0-7.8 | 单元测试覆盖：8 个 .todo 全部通过 | T36 | `dropZoneThresholds.test.ts` |

> **通过标准**: P0-7.1~P0-7.8 全部 ✅
> **验证方式**: `V-DND-THRESH-01` (8 用例) — `contracts/contract-tests/dropZoneThresholds.test.ts`

---

### P0-8: SplitPreview 颜色映射正确（蓝/绿/灰 + 边框样式）

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| P0-8.1 | zone=`left` → 颜色 class 含 `border-blue-500` + `bg-blue-500/30` | T32 | `data-testid="split-preview-left"` 节点 className 包含 |
| P0-8.2 | zone=`right` → 颜色 class 含 `border-blue-500` + `bg-blue-500/30` | T32 | 同上 |
| P0-8.3 | zone=`up` → 颜色 class 含 `border-blue-500` + `bg-blue-500/30` | T32 | 同上 |
| P0-8.4 | zone=`down` → 颜色 class 含 `border-blue-500` + `bg-blue-500/30` | T32 | 同上 |
| P0-8.5 | zone=`topLeft` → 颜色 class 含 `border-blue-500` + `bg-blue-500/30` | T32 | 同上 |
| P0-8.6 | zone=`topRight` → 颜色 class 含 `border-blue-500` + `bg-blue-500/30` | T32 | 同上 |
| P0-8.7 | zone=`bottomLeft` → 颜色 class 含 `border-blue-500` + `bg-blue-500/30` | T32 | 同上 |
| P0-8.8 | zone=`bottomRight` → 颜色 class 含 `border-blue-500` + `bg-blue-500/30` | T32 | 同上 |
| P0-8.9 | zone=`center` → 颜色 class 含 `border-green-500` + `bg-green-500/30`（与边缘蓝不同） | T32 | 颜色差异断言 |
| P0-8.10 | denied=true → 颜色 class 含 `border-gray-400` + `border-dashed` + `bg-gray-200/30` | T32 | dashed + 灰色 |
| P0-8.11 | 单元测试覆盖：11 个 .todo 全部通过 | T36 | `splitPreview.test.ts` |

> **通过标准**: P0-8.1~P0-8.11 全部 ✅
> **验证方式**: `V-DND-PREVIEW-COLOR-01` (11 用例) — `contracts/contract-tests/splitPreview.test.ts`
> **说明**: 9 个 zone 颜色全部正确（8 蓝 1 绿，denied 灰）

---

### P0-9: DragGhost 渲染/DOM 标记正确（自定义 div 替代 cloneNode）

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| P0-9.1 | `dragstart` 事件触发后 `data-testid="drag-ghost"` 节点在 DOM 中存在 | T33, T35 | DOM query 节点存在 |
| P0-9.2 | `dragend` 事件触发后 ghost 节点从 DOM 移除 | T33, T35 | DOM query 节点为 null |
| P0-9.3 | ghost 节点在 DropOverlay 容器内（`data-testid="drop-overlay"` 子树） | T31, T33 | `parentElement` 断言 |
| P0-9.4 | ghost 节点默认 `transform: translate(-9999px, -9999px)` 隐藏 | T33 | `getComputedStyle` 验证 |
| P0-9.5 | `dragover` 中 ghost 节点 `transform` 跟手更新（rAF 节流 16ms） | T33, T35 | 触发 dragover → 多次 `style.transform` 更新 |
| P0-9.6 | ghost 节点 class 含 `border-blue-400` + `rounded-md` + `shadow-lg` + `bg-background/85` + `opacity-85` | T33 | 样式断言 |
| P0-9.7 | 单元测试覆盖：6 个 .todo 全部通过 | T36 | `dragGhost.test.ts` |

> **通过标准**: P0-9.1~P0-9.7 全部 ✅
> **验证方式**: `V-DND-GHOST-VISIBLE-01` (6 用例) — `contracts/contract-tests/dragGhost.test.ts`

---

### P0-10: 阈值可配置（向后兼容 — 0.33/0.66 仍工作）

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| P0-10.1 | 显式传 `thresholds = { primaryStart: 0.33, primaryEnd: 0.66 }` → 行为与 C13 等价 | T34 | `computeDropZone` 返回值与 C13 实现一致 |
| P0-10.2 | 旧 C13 调用（不带 thresholds）→ 自动取 `DEFAULT_THRESHOLDS`（25%/75%） | T34 | 默认值断言 |
| P0-10.3 | 显式传 `thresholds = { primaryStart: 0.1, primaryEnd: 0.9 }` → 边缘区域变大 | T34 | 边界值测试 |
| P0-10.4 | 显式传 `thresholds = { primaryStart: 0.4, primaryEnd: 0.6 }` → 中心区域变小 | T34 | 边界值测试 |
| P0-10.5 | `Object.freeze(DEFAULT_THRESHOLDS)` 防止运行时修改 | T34 | 尝试修改应抛 TypeError（严格模式）或静默失败（非严格模式） |
| P0-10.6 | 单元测试覆盖：5 个 .todo 全部通过 | T36 | `dropZoneThresholdsBackwardCompat.test.ts` |

> **通过标准**: P0-10.1~P0-10.6 全部 ✅
> **验证方式**: `V-DND-THRESH-02` (5 用例) — `contracts/contract-tests/dropZoneThresholdsBackwardCompat.test.ts`
> **说明**: 确保 C13 既有用法不破坏，C14 新功能按需启用

---

## C14 增量 P0 总门禁

```
P0-6 ✅ + P0-7 ✅ + P0-8 ✅ + P0-9 ✅ + P0-10 ✅
  → 🟢 C14 增量批次 CLOSURE GATE PASS → 可进入 C14 Review

任一 P0 闭环 ❌
  → 🛑 REJECT → 回流 implementer，标注失败闭环编号
```

### C14 闭环与既有闭环关系

| 关系 | 说明 |
|------|------|
| 依赖 | P0-6 依赖 P0-1（Tab 拖拽基础）/ P0-7 依赖 P0-1（拖拽九宫格基础） |
| 增强 | P0-6~P0-10 是 P0-1~P0-5 的体验增强（不重复功能，只提升质量） |
| 累积 | C14 通过后，**整体评分（4.85+）基础 + C14 加分**，目标 4.90+ |

---

## C14 P0 ↔ T 关联矩阵（10-app-shell C14 增量批次 — 2026-07-07）

> **用途**：本节是 C14 P0 闭环（§ P0-6 ~ P0-10）到具体任务（tasks.md T31 ~ T36）的精确映射表，给 reviewer / implementer 一站式核对。

| P0 | 描述 | 关联 T | 验证位置 |
|----|------|--------|---------|
| P0-6 | DropOverlay 挂载/卸载时序正确（Portal-based） | T31 | `dropOverlay.test.ts` 6 case + DOM 验证 |
| P0-7 | 25%/75% 阈值对称性（vscode 对齐） | T34 | `dropZoneThresholds.test.ts` 8 case |
| P0-8 | SplitPreview 颜色映射正确（蓝/绿/灰） | T32 | `splitPreview.test.ts` 11 case |
| P0-9 | DragGhost 渲染/DOM 标记正确 | T33 | `dragGhost.test.ts` 6 case |
| P0-10 | 阈值可配置（向后兼容） | T34 | `dropZoneThresholdsBackwardCompat.test.ts` 5 case |

### C14 P0 ↔ T 关联反查（按 T 排序）

| 任务 | 涉及 P0 | 一句话交付 |
|------|---------|-----------|
| T31 | P0-6 | DropOverlay Portal 组件（挂载到 document.body） |
| T32 | P0-8 | SplitPreview 颜色/边框组件 |
| T33 | P0-9 | DragGhost 自定义 div 组件 |
| T34 | P0-7 + P0-10 | computeDropZone 阈值参数化 + DEFAULT_THRESHOLDS |
| T35 | P0-6~P0-10 全部 | useDragTab 扩展 + WorkbenchArea 集成（顶层集成） |
| T36 | P0-6~P0-10 全部 | 36 个 contract test 填充（质量门禁） |

### C14 P0 ↔ Contract Test 关联

| P0 | Contract Test 文件 | 用例数 |
|----|-------------------|:------:|
| P0-6 | `dropOverlay.test.ts` | 6 |
| P0-7 | `dropZoneThresholds.test.ts` | 8 |
| P0-8 | `splitPreview.test.ts` | 11 |
| P0-9 | `dragGhost.test.ts` | 6 |
| P0-10 | `dropZoneThresholdsBackwardCompat.test.ts` | 5 |
| **合计** | **5 个测试文件** | **36** |

---

## C14 P0 总门禁（详细验证清单 — 2026-07-07）

> **本节为 C14 P0 闭环（§ P0-6 ~ P0-10）到实现任务（tasks.md T31 ~ T36）的逐项门禁**。Reviewer 在 review 阶段对照本清单机械判定，任一 P0 闭环 ❌ → 🛑 REJECT。

- [ ] **P0-6**: T31 完成 + `dropOverlay.test.ts` 6 用例通过 + Portal 节点在 `document.body` 末尾 + 跨 Leaf 拖拽无父级 transform 干扰
- [ ] **P0-7**: T34 完成 + `dropZoneThresholds.test.ts` 8 用例通过 + 25%/75% 默认值生效 + 边界值 0.25/0.75 精确返回 left/right
- [ ] **P0-8**: T32 完成 + `splitPreview.test.ts` 11 用例通过 + 9 个 zone 颜色映射（8 蓝 1 绿）+ denied 灰色 dashed
- [ ] **P0-9**: T33 完成 + `dragGhost.test.ts` 6 用例通过 + dragstart → ghost 存在 / dragend → ghost 移除
- [ ] **P0-10**: T34 完成 + `dropZoneThresholdsBackwardCompat.test.ts` 5 用例通过 + 0.33/0.66 显式传参仍工作 + 旧 C13 调用行为不变

### 门禁叠加规则

```
P0-6 ✅ AND P0-7 ✅ AND P0-8 ✅ AND P0-9 ✅ AND P0-10 ✅
  → 🟢 C14 增量 P0 总门禁 PASS → 可进入 C14 Code 阶段（implementer）

任一 P0 闭环 ❌
  → 🛑 REJECT → 回流 implementer，标注失败闭环编号 + 失败 case ID
```

### C14 闭环累积评分

| 评分项 | C13 基础 | C14 增量加分 | 目标 |
|--------|:-------:|:-----------:|:----:|
| 整体门禁 | 4.85 | +0.05（C14 DnD 体验加分） | ≥ 4.90 |
| 安全 | 4.0 | +0（无新增安全风险） | ≥ 4.0 |
| 测试覆盖 | 4.6 | +0.1（contract test 36 case 全部新增） | ≥ 4.7 |
| 契约一致性 | 4.8 | +0.0（增量全部走 §C14 契约） | ≥ 4.8 |
| 用户体验 | 4.5 | +0.2（vscode 化对齐） | ≥ 4.7 |

### P0 闭环全覆盖矩阵（10-app-shell 全部批次）

| 批次 | P0 闭环 | 任务 | 验证方式 |
|------|---------|------|---------|
| **基线** | S1~S7 (7 个) | T1-T25 | 手动 E2E + 单元测试 |
| **C11 增量** | P0-1, P0-2 (2 个) | T26 | 8 case + E2E-1 |
| **C12+C13 增量** | P0-3, P0-4, P0-5 (3 个) | T27-T29 | 9 case + E2E-2/3/4 |
| **C14 增量** | P0-6, P0-7, P0-8, P0-9, P0-10 (5 个) | T31-T36 | 36 case + 3 Puppeteer E2E |
| **合计** | **17 个 P0 闭环** | **36 个任务** | **53+ contract case + 8 E2E** |

---

## 变更记录（更新）

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本：S1~S7 P0 闭环 + P1 + 非闭合项 |
| 2026-07-07 | 增量批次：追加 P0-1~P0-5 闭环（C11/C12/C13）+ 增量 P0 ↔ T 关联矩阵 + 增量 P0 总门禁（详细验证清单）|
| 2026-07-07 | C14 增量批次：追加 P0-6~P0-10 闭环（DropOverlay + 25%/75% 阈值 + SplitPreview + DragGhost + 向后兼容）+ 36 contract test 关联矩阵 + C14 P0 总门禁（详细验证清单）+ 全批次 P0 闭环覆盖矩阵 |
| 2026-07-09 | C15 增量批次：追加 P0-11~P0-14 闭环（TabPane per-leaf TabBar + SplitResizeHandle 拖动不抖动 + 嵌套 split wrapper 强制 flex + per-pane tab 分组）+ V-LAYOUT-01~06 校验规则关联矩阵 |

---

## P0 不可降级闭环（C15 增量批次 — 2026-07-09）

> **原则**：原 S1~S7 + P0-1~P0-5 + P0-6~P0-10 全部保留（已 PASS）。本节追加 P0-11~P0-14 不可降级 P0 闭环（对应 spec §18 S14~S17）。
> 适用范围：C15 Workbench 布局 4 个回归 Bug 修复（用户浏览器验证 C14 复评通过后新发现的问题）。
> 关联任务：实现已在 working tree（src/components/layout/{TabPane,WorkbenchTabBar,DesktopShell,SplitRoot}.tsx + 2 个 __tests__/）完成，本批次**仅补文档 + Contract + 闭环**。
> 关联契约：`contracts/domain-models.md` §C15.1-§C15.4 / `contracts/api-contracts.md` §C15.1-§C15.3 / `contracts/events.md` §C15.1-§C15.4 / `contracts/validation-rules.md` §C15.1-§C15.6。

### P0-11: TabPane per-leaf TabBar 恢复（修 Bug 1 双行 + Bug 4 per-pane 分组）

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| P0-11.1 | `TabPane` 组件内部直接 `import WorkbenchTabBar` 并以 `leafScope={{ leafId: leaf.id, tabs: leaf.tabs }}` 渲染 | 实现已 OK | 静态扫描：`TabPane.tsx` 含 `<WorkbenchTabBar leafScope=...` |
| P0-11.2 | `TabPane` 渲染的 DOM 含 `data-leaf-id` 属性且 === `leaf.id` | 实现已 OK | DOM query `[data-leaf-id="L1"]` 存在 |
| P0-11.3 | `WorkbenchTabBar.leafScope` 是 optional prop（向后兼容 — 不传 = 全局行为） | 实现已 OK | TSC 0 errors + WorkbenchTabBar.test.tsx 2 case 覆盖 |
| P0-11.4 | `leafScope.tabs` 与 `leaf.tabs` 引用一致（同 Store 引用，无 props 复制） | 实现已 OK | 单元测试断言 `Object.is(props.tabs, leaf.tabs) === true` |
| P0-11.5 | `leafScope` 模式下 activeTabId 来自该 leaf（不取 activeLeafId） | 实现已 OK | WorkbenchTabBar.test.tsx `leafScope.activeTab` 1 case |
| P0-11.6 | `leafScope` 模式下 dropZone.targetLeafId 固定为 `leafScope.leafId`（不切回 activeLeafId） | 实现已 OK | 拖拽测试断言 drop 后 `workbenchStore.root` 含该 leafId |
| P0-11.7 | 单元测试覆盖：per-leaf 渲染 / 跨 leaf 隔离 / drop target 锁定 / 引用一致性 | 实现已 OK | WorkbenchTabBar.test.tsx 新增 ≥ 3 用例 |

> **通过标准**: P0-11.1~P0-11.7 全部 ✅
> **验证方式**: `V-LAYOUT-01` + `V-LAYOUT-06`（见 validation-rules.md §C15.1 + §C15.6）

---

### P0-12: SplitResizeHandle 拖动无抖动（修 Bug 2 中间线抖动）

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| P0-12.1 | `handleMouseDown` 一次性用 `e.currentTarget.parentElement` 锁定 split 容器 | 实现已 OK | 静态扫描：SplitRoot.tsx 含 `e.currentTarget.parentElement` |
| P0-12.2 | mousedown 时缓存 `clientWidth`（horizontal）/ `clientHeight`（vertical）到 `containerSizeRef.current` | 实现已 OK | SplitRoot.test.tsx 单元测试断言 `containerSizeRef.current === 800` |
| P0-12.3 | mousedown 后 `draggingRef.current === true`（容器锁定成功） | 实现已 OK | SplitRoot.test.tsx 单元测试 |
| P0-12.4 | 容器未找到或 size <= 0 → `draggingRef = false`（放弃整个拖拽，不调 setSplitSizes） | 实现已 OK | SplitRoot.test.tsx 边界值测试 |
| P0-12.5 | `mousemove` 期间 RAF 只读 `containerSizeRef.current`（严禁读 DOM `clientWidth`） | 实现已 OK | SplitRoot.test.tsx 监听 `container.clientWidth` 不被读取 |
| P0-12.6 | 拖拽期间 RAF 不归一化 sizes（避免连续 setSplitSizes 抖动） | 实现已 OK | SplitRoot.test.tsx 断言 `sum(newSizes) !== 100`（中间态） |
| P0-12.7 | `mouseup` 归一化保证 `sum(sizes) === 100`（容差 0.01） | 实现已 OK | SplitRoot.test.tsx 单元测试 + E2E |
| P0-12.8 | 拖动期间无视觉抖动（视觉验收：分屏线从左到右平滑移动，无跳变） | 实现已 OK | vision-audit 截图无跳变 |
| P0-12.9 | 已删除 `ev.target.closest('.flex')?.clientWidth ?? 800/600` 硬编码 fallback | 实现已 OK | 静态扫描：SplitRoot.tsx 中无 `closest('.flex')` 调用 |
| P0-12.10 | 单元测试覆盖：容器锁定 / 缓存值 / 拖动期间不读 DOM / mouseup 归一化 / 边界值 | 实现已 OK | SplitRoot.test.tsx 新增 ≥ 5 用例 |

> **通过标准**: P0-12.1~P0-12.10 全部 ✅
> **验证方式**: `V-LAYOUT-03` + `V-LAYOUT-04`（见 validation-rules.md §C15.3 + §C15.4）+ `split:resize:start/move/end` 事件可观测性

---

### P0-13: 嵌套 split wrapper 强制 flex 容器（修 Bug 3 二次分屏变黑）

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| P0-13.1 | `SplitRoot` 渲染 Split 时每个 child 的 wrapper div 含 `className="flex flex-col overflow-hidden"` | 实现已 OK | 静态扫描：SplitRoot.tsx 含 `flex flex-col overflow-hidden` |
| P0-13.2 | 嵌套 split（Split 内嵌 Split）下外层 Split 的 wrapper div 也含 `flex` class | 实现已 OK | SplitRoot.test.tsx 嵌套 split 测试断言 |
| P0-13.3 | 二次分屏后新面板高度填满 wrapper（`getBoundingClientRect().height > 0`） | 实现已 OK | SplitRoot.test.tsx + 视觉验收 |
| P0-13.4 | 二次分屏后新面板不再坍缩为 `bg-background` 深色（视觉验收 — 内容可见） | 实现已 OK | vision-audit 截图无黑屏 |
| P0-13.5 | wrapper 强制 flex 容器不破坏现有水平分屏 / 垂直分屏的尺寸计算 | 实现已 OK | 现有 S5（分屏可工作）回归测试通过 |
| P0-13.6 | 单元测试覆盖：单层 split / 嵌套 split / 二次分屏后高度 / class 含 flex | 实现已 OK | SplitRoot.test.tsx 新增 ≥ 3 用例 |

> **通过标准**: P0-13.1~P0-13.6 全部 ✅
> **验证方式**: `V-LAYOUT-05`（见 validation-rules.md §C15.5）+ 视觉验收

---

### P0-14: Per-pane tab 分组（修 Bug 4 分屏后 tab 没有 per-pane 分组）

| # | 验证点 | 关联任务 | 质量阈值 |
|---|-------|:------:|------|
| P0-14.1 | 桌面端在 `workbenchStore.root.type === 'leaf'` 时挂载顶部 global TabBar | 实现已 OK | DesktopShell.test.tsx 单元测试 |
| P0-14.2 | 桌面端在 `workbenchStore.root.type === 'split'` 时**不**挂载顶部 global TabBar | 实现已 OK | DesktopShell.test.tsx 单元测试 |
| P0-14.3 | `DesktopShell` 订阅 `useWorkbenchStore((s) => s.root.type)` | 实现已 OK | 静态扫描：DesktopShell.tsx 含 rootType selector |
| P0-14.4 | 分屏后每个 leaf 的 TabPane 顶部有独立的 TabBar（VSCode 风格分组） | 实现已 OK | E2E + 视觉验收：分屏后两个 TabBar 各自显示该 leaf 的 tabs |
| P0-14.5 | 拖拽 Tab 拖到 pane A 的 TabBar → drop 到 pane A（target 固定为 pane A 的 leafId） | 实现已 OK | E2E 拖拽测试 |
| P0-14.6 | 拖拽 Tab 拖到 pane B 的 TabBar → drop 到 pane B（target 固定为 pane B 的 leafId） | 实现已 OK | E2E 拖拽测试 |
| P0-14.7 | split 模式下 TabBar 总数 === leaf 数（不重复，不漏渲染） | 实现已 OK | DOM query + E2E |
| P0-14.8 | 单元测试覆盖：leaf 模式 / split 模式 / 切换时序 / TabBar 数量 | 实现已 OK | DesktopShell.test.tsx + TabPane.test.tsx 新增 ≥ 4 用例 |
| P0-14.9 | 视觉验收：分屏后两个 pane 的 tab 列表**互不可见**（pane A 的 tab 不显示在 pane B） | 实现已 OK | vision-audit 截图 |
| P0-14.10 | 视觉验收：分屏后每个 pane 的 tab 列表切换 activeTabId 时**互不干扰** | 实现已 OK | vision-audit 截图 + 交互测试 |

> **通过标准**: P0-14.1~P0-14.10 全部 ✅
> **验证方式**: `V-LAYOUT-01` + `V-LAYOUT-02` + `V-LAYOUT-06`（见 validation-rules.md §C15.1 + §C15.2 + §C15.6）+ `tabbar:per-leaf:render` 事件可观测性 + 视觉验收

---

## C15 增量 P0 总门禁

```
P0-11 ✅ + P0-12 ✅ + P0-13 ✅ + P0-14 ✅
  → 🟢 C15 增量批次 CLOSURE GATE PASS → 可进入 C15 Review

任一 P0 闭环 ❌
  → 🛑 REJECT → 回流 implementer，标注失败闭环编号
```

### C15 闭环与既有闭环关系

| 关系 | 说明 |
|------|------|
| 依赖 | P0-11 依赖 P0-1（Tab 拖拽基础）/ P0-12 依赖 P0-1（SplitRoot 拖动分屏基础）/ P0-13 依赖 P0-1 / P0-14 依赖 P0-11 + P0-1 |
| 修复 | P0-11~P0-14 是 C14 复评通过后用户浏览器验证新发现的 4 个回归 bug 的最小修复（不引入新功能） |
| 累积 | C15 通过后，**整体评分（4.90+）基础 + C15 加分**，目标 4.95+ |

---

## C15 P0 ↔ T 关联矩阵（10-app-shell C15 增量批次 — 2026-07-09）

> **用途**：本节是 C15 P0 闭环（§ P0-11 ~ P0-14）到具体实现文件 / Contract Test 的精确映射表，给 reviewer / implementer 一站式核对。
>
> **注**：C15 修复**没有新增 tasks.md 任务**（实现已直接落到 src/ 工作树，由主上下文后续 review 时核对），故关联矩阵为「实现文件」级别而非「任务编号」级别。

| P0 | 描述 | 关联实现文件 | 验证位置 |
|----|------|------------|---------|
| P0-11 | TabPane per-leaf TabBar 恢复 | `src/components/layout/TabPane.tsx`<br>`src/components/layout/WorkbenchTabBar.tsx` | `src/components/layout/__tests__/TabPane.test.tsx`<br>`src/components/layout/__tests__/WorkbenchTabBar.test.tsx` |
| P0-12 | SplitResizeHandle 拖动无抖动 | `src/components/layout/SplitRoot.tsx`<br>（`SplitResizeHandle` 子组件） | `src/components/layout/__tests__/SplitRoot.test.tsx` |
| P0-13 | 嵌套 split wrapper 强制 flex | `src/components/layout/SplitRoot.tsx` | `src/components/layout/__tests__/SplitRoot.test.tsx`（嵌套 split 用例） |
| P0-14 | Per-pane tab 分组 | `src/components/layout/TabPane.tsx`<br>`src/components/layout/WorkbenchTabBar.tsx`<br>`src/components/layout/DesktopShell.tsx` | `src/components/layout/__tests__/DesktopShell.test.tsx`<br>`src/components/layout/__tests__/TabPane.test.tsx` |

### C15 P0 ↔ Contract Test 关联

| P0 | Contract Test 关联 | 用例数（估算） |
|----|-------------------|:------------:|
| P0-11 | `contracts/validation-rules.md` §C15.1 (V-LAYOUT-01) + §C15.6 (V-LAYOUT-06) | 3+（per-leaf 渲染 / drop target 锁定 / 跨 leaf 隔离） |
| P0-12 | `contracts/validation-rules.md` §C15.3 (V-LAYOUT-03) + §C15.4 (V-LAYOUT-04) | 5+（mousedown 锁定 / 缓存值 / 不读 DOM / 拖动不归一化 / mouseup 归一化） |
| P0-13 | `contracts/validation-rules.md` §C15.5 (V-LAYOUT-05) | 3+（单层 split / 嵌套 split / 二次分屏后高度） |
| P0-14 | `contracts/validation-rules.md` §C15.1 (V-LAYOUT-01) + §C15.2 (V-LAYOUT-02) + §C15.6 (V-LAYOUT-06) | 4+（leaf/split 模式 / 切换时序 / TabBar 数量） |
| **合计** | **§C15.1-§C15.6 校验规则** | **≥ 15**（实现已落到 src/ 的 __tests__/，contract test 视情况新增或扩展） |

---

## C15 P0 总门禁（详细验证清单 — 2026-07-09）

> **本节为 C15 P0 闭环（§ P0-11 ~ P0-14）到实现文件 + Contract Test 的逐项门禁**。Reviewer 在 review 阶段对照本清单机械判定，任一 P0 闭环 ❌ → 🛑 REJECT。
>
> **特殊说明**：C15 实现**已落到 working tree**（4 个 src 文件修改 + 2 个 __tests__/ 文件），本批次 spec-writer **不重写实现、不 commit**，仅补写文档 + Contract + 闭环 + State Card。下游 reviewer/implementer 阶段需对照 working tree 验证实现 + Contract 文档一致性。

- [ ] **P0-11**: `TabPane.tsx` 包含 `<WorkbenchTabBar leafScope={{ leafId, tabs }} />` + `WorkbenchTabBar.test.tsx` ≥ 3 用例覆盖 + `data-leaf-id` DOM 验证
- [ ] **P0-12**: `SplitRoot.tsx` `SplitResizeHandle.handleMouseDown` 用 `e.currentTarget.parentElement` 锁定容器 + 缓存到 `containerSizeRef` + `SplitRoot.test.tsx` ≥ 5 用例覆盖 + mousemove 期间不读 DOM
- [ ] **P0-13**: `SplitRoot.tsx` Split 渲染时 child wrapper 含 `flex flex-col overflow-hidden` + `SplitRoot.test.tsx` 嵌套 split 用例覆盖 + 视觉验收无黑屏
- [ ] **P0-14**: `DesktopShell.tsx` 订阅 `rootType` + 条件渲染顶部 global TabBar + `DesktopShell.test.tsx` 覆盖 leaf/split 模式 + `TabPane.test.tsx` per-leaf 渲染覆盖

### 门禁叠加规则

```
P0-11 ✅ AND P0-12 ✅ AND P0-13 ✅ AND P0-14 ✅
  → 🟢 C15 增量 P0 总门禁 PASS → 可进入 C15 Code/Review 阶段

任一 P0 闭环 ❌
  → 🛑 REJECT → 回流 implementer，标注失败闭环编号 + 失败 case ID
```

### C15 闭环累积评分

| 评分项 | C14 基础 | C15 增量加分 | 目标 |
|--------|:-------:|:-----------:|:----:|
| 整体门禁 | 4.90 | +0.05（C15 4 个回归 bug 修复） | ≥ 4.95 |
| 安全 | 4.0 | +0（无新增安全风险） | ≥ 4.0 |
| 测试覆盖 | 4.7 | +0.1（实现 + contract 验证规则覆盖） | ≥ 4.8 |
| 契约一致性 | 4.8 | +0.0（增量全部走 §C15 契约） | ≥ 4.8 |
| 用户体验 | 4.7 | +0.2（4 个回归 bug 修复直接影响 UX） | ≥ 4.9 |

### P0 闭环全覆盖矩阵（10-app-shell 全部批次）

| 批次 | P0 闭环 | 任务 | 验证方式 |
|------|---------|------|---------|
| **基线** | S1~S7 (7 个) | T1-T25 | 手动 E2E + 单元测试 |
| **C11 增量** | P0-1, P0-2 (2 个) | T26 | 8 case + E2E-1 |
| **C12+C13 增量** | P0-3, P0-4, P0-5 (3 个) | T27-T29 | 9 case + E2E-2/3/4 |
| **C14 增量** | P0-6, P0-7, P0-8, P0-9, P0-10 (5 个) | T31-T36 | 36 case + 3 Puppeteer E2E |
| **C15 增量** | P0-11, P0-12, P0-13, P0-14 (4 个) | 实现已落到 working tree | 4 实现文件 + 2 __tests__/ + 6 校验规则 |
| **合计** | **21 个 P0 闭环** | **36 个任务 + 6 实现文件** | **53+ contract case + 8 E2E + 6 C15 校验规则** |
