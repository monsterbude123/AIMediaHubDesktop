---
layer: fact
---

# Tasks — layout-revamp

> **变更**: layout-revamp (Reasonix 桌面端布局重构)
> **平台**: Wails v3 + React 19 + TypeScript + Go 1.22+
> **版本**: v1.0　**日期**: 2026-07-01　**作者**: planner
> **状态**: Draft（待 plan 阶段确认）
> **关联工件**: design.md / tab-session-design.md / contracts/* / meeting-notes/round-1.md / prototypes/*

---

## 序言

本文件按 `intake → proposal → spec → contract → plan → implement → review → commit` 流程的 **Plan 阶段** 产出。设计原则：

- **TDD 优先**: 改造类任务必须含 🔴RED（contract test 或 unit test 骨架先行）
- **不造轮子**: 所有任务引用现有代码/契约位置（contract: C1-C13 / invariant: INV-001~108 / risk: R01-R28）
- **风险绑定**: 28 项风险（🔴12 + 🟡11 + 🟢5）合并为 14 项可操作任务（T-R-NNN）
- **可独立审查**: 每任务 1-3 人天（最大 5），含明确验收条件
- **依赖闭环**: §5 任务依赖图覆盖 Phase 间 + 任务间依赖

> ⚠️ **强约束**: implementer 启动前必跑 `gitnexus_impact()` 与 `gitnexus_detect_changes()`（V5 铁律 #1 / #8）。
> ⚠️ **状态卡**: 阶段切换必更新 `.state-card.md`（V5 状态卡规则）。

---

## §1 任务概览

### 1.1 总任务数

| 类别 | 数量 | 占比 |
|------|------|------|
| Phase 1-A 任务（契约 + 骨架） | 5 | 6.5% |
| Phase 1-B 任务（实现） | 12 | 15.6% |
| Phase 1-C 任务（收尾） | 5 | 6.5% |
| Phase 2 任务（编辑器集成） | 13 | 16.9% |
| Phase 3 任务（右侧面板 + Agent↔Editor） | 10 | 13.0% |
| Phase 4 任务（底部面板 + 协作 + 键盘） | 10 | 13.0% |
| Phase 5 任务（性能 + 视觉验收） | 8 | 10.4% |
| 风险缓解任务（T-R-NNN） | 14 | 18.2% |
| **总计** | **77** | **100%** |

### 1.2 各 Phase 任务分布

```
Phase 1 (基础架构)       : 22 任务 + 6 风险缓解 = 28 任务
Phase 2 (编辑器集成)     : 13 任务 + 2 风险缓解 = 15 任务
Phase 3 (右侧 + PTY)     : 10 任务 + 1 风险缓解 = 11 任务
Phase 4 (底部 + 协作)    : 10 任务 + 2 风险缓解 = 12 任务
Phase 5 (性能 + 验收)    :  8 任务 + 3 风险缓解 = 11 任务
```

### 1.3 风险缓解任务（28 项风险 → 14 项任务）

| 任务 ID | 合并风险 | 简述 |
|---------|---------|------|
| T-R-001 | R07, R09, R16, R23 | DOM 缓存 + LRU + 内存 + 数据同步 |
| T-R-002 | R01, R15 | Store 拆分 + TabMeta union |
| T-R-003 | R02 | 设计文档一致（冲突修复） |
| T-R-004 | R03, R12, R21, R24 | Feature flag + 渐进式披露 + 7 区 + 拖拽 |
| T-R-005 | R06, R13 | 契约 + 契约测试骨架（阻塞项） |
| T-R-006 | R10 | 组件分阶段测试（35 组件 × 0 测试） |
| T-R-007 | R04, R22 | Wails Bindings 拆分 + 路径沙箱 |
| T-R-008 | R05, R14 | 旧组件迁移 + 拆分 PR |
| T-R-009 | R08 | Monaco 实例池模式 |
| T-R-010 | R11 | PTY 三层测试 |
| T-R-011 | R19, R25 | ResizableDrawer 方向 + 大项目性能 |
| T-R-012 | R20, R26 | RightPanel 命名 + 状态指示器 |
| T-R-013 | R27 | 旧测试失效标记 |
| T-R-014 | R17, R18, R28 | SSE 语义 + fsnotify + Monaco 主题 |

### 1.4 任务编号规则

| 前缀 | 含义 | 范围 |
|------|------|------|
| `T-1A-NNN` | Phase 1-A 任务 | 5 个 |
| `T-1B-NNN` | Phase 1-B 任务 | 12 个 |
| `T-1C-NNN` | Phase 1-C 任务 | 5 个 |
| `T-2-NNN` | Phase 2 任务 | 13 个 |
| `T-3-NNN` | Phase 3 任务 | 10 个 |
| `T-4-NNN` | Phase 4 任务 | 10 个 |
| `T-5-NNN` | Phase 5 任务 | 8 个 |
| `T-R-NNN` | 风险缓解任务 | 14 个 |

### 1.5 类型枚举

- **合约测试**: 创建/补全 contract test（Phase 1-A 必须）
- **改造**: 现有代码扩展或重构（含 TDD RED/GREEN）
- **新增**: 新建文件/模块
- **重构**: 拆分/重组现有结构
- **风险缓解**: 跨 Phase 的风险应对任务

### 1.6 复杂度单位

- **低**: 0.5-1 人天
- **中**: 1-2 人天
- **高**: 2-3 人天（上限 5）

---

## §2 Phase 1 任务表

> **前置门禁**: Contract Gate ✅（design.md / tab-session-design.md / domain-models.md / api-contracts.md 已 approved）
> **目标**: 基础架构 — Tab 类型系统 + Store 拆分 + DOM 缓存 + Feature flag
> **关键不变量**: INV-001~010, INV-101~108

### §2.1 Phase 1-A — 契约 + 骨架（先行）

> **关键**: R06 阻塞项 — 契约测试骨架必须先于 Phase 1-B 编码落地
> **不重复造轮子**: 复用 `desktop/frontend/src/store/setState.ts` 的 `applySetState` 模式

#### T-1A-001 创建 tests/contracts/ 目录与 5 个契约测试骨架

- **类型**: 合约测试
- **复杂度**: 中（1.5 人天）
- **依赖**: 无（Plan 阶段即可开始）
- **对应契约**: C1-C13 + INV-001~108 → api-contracts.md §8.1 五个文件
- **验收**:
  - `desktop/frontend/src/__tests__/contracts/` 目录已建
  - 5 个 `.contract.test.ts(x)` 骨架就位：tab-types / session-cache / dom-cache / store-split / sse-background
  - 每个文件含 `describe()` 占位（对应 api-contracts.md §8.2 的 32 个 `it()` 名称）
  - `npm run test -- contracts/` 通过（含失败占位）
  - 不变量 INV-001~010 / INV-101~108 在测试名称中显式提及
- **参考**: api-contracts.md §8 契约测试映射表

#### T-1A-002 后端 Go TabKind 枚举 + 验证函数

- **类型**: 新增
- **复杂度**: 低（0.5 人天）
- **依赖**: 无（先于 T-1A-001 也可）
- **对应契约**: C1（TabKind 枚举）
- **验收**:
  - `desktop/tab_types.go` 新建，含 `TabKind string` + 3 个常量 + `ValidTabKinds()` + `IsValidTabKind(k)` + `normalizeTabKind(raw)`
  - `normalizeTabKind` 对未知值 `console.warn` / Go `log.Warn` 后降级为 `TabKindChat`
  - 单元测试 `desktop/tab_types_test.go` 覆盖 3 个合法值 + 3 个非法值
  - `go test ./desktop -run TabKind` 通过
- **参考**: domain-models.md §2.1 + api-contracts.md §2.1

#### T-1A-003 前端 useNewLayout Feature Flag hook

- **类型**: 新增
- **复杂度**: 低（0.5 人天）
- **依赖**: 无
- **对应契约**: C8 + INV-009~012 + F1-F6
- **验收**:
  - `desktop/frontend/src/hooks/useNewLayout.ts` 新建，导出 `useNewLayout(): boolean` + `loadUseNewLayout()` + `saveUseNewLayout(enabled)`
  - localStorage key 固定为 `reasonix.feature.useNewLayout`
  - 优先级：URL `?newLayout=1` > localStorage > 默认 `false`
  - 任何异常路径（如 localStorage 不可用）返回 `false`（不抛错）
  - 单元测试覆盖：默认值 / localStorage=true / URL 覆盖 / 异常降级 4 个场景
- **参考**: domain-models.md §6 + api-contracts.md §6

#### T-1A-004 预定义 18 个新组件的 Props 接口

- **类型**: 新增
- **复杂度**: 中（1.5 人天）
- **依赖**: T-1A-001（仅依赖契约，不依赖实现）
- **对应契约**: 决议 6 Code Review 14 项改进 + design.md §4.3 新增组件清单
- **验收**:
  - `desktop/frontend/src/components/types.ts` 新建（仅 Props 类型，不含实现）
  - 18 个组件 Props 全部 export：TitleBar / TaskPanel / SessionList / SessionItem / AgentChat / ChatTabs / BuilderPanel / EditorArea / EditorToolbar / DiffActionBar / RightPanel / RightPanelTabs / SkillsPanel / BottomPanel / BottomPanelTabs / TerminalTab / ProblemsTab / ResizableDrawer（垂直）
  - 每个 Props 标注：来源（design.md §X.Y）+ 关联契约
  - `tsc --noEmit` 0 errors（仅类型文件，不要求实现）
  - 用于后续 implementer 编码时的接口约束
- **参考**: design.md §4.3 + 会议纪要决议 6 14 项

#### T-1A-005 Wails Bindings 拆分到 bindings/ 子目录

- **类型**: 重构
- **复杂度**: 中（1.5 人天）
- **依赖**: T-1A-002（TabKind 在 Go 端先建）
- **对应契约**: C9-C13（既有 binding 保持不变）+ R04 共识 1
- **验收**:
  - `desktop/bindings/terminal.go` 拆分出 5 个 terminal bindings（TerminalCreate/Write/Resize/Close/OnOutput）
  - `desktop/bindings/filesystem.go` 拆分出 ReadFile/WriteFile/CreateFile/CreateFolder/DeleteFileOrFolder/RenameFileOrFolder/RevealInExplorer/CopyFilePath/CopyRelativePath
  - `desktop/bindings/git.go` 拆分出 GitHistory
  - 现有 `desktop/app.go` 仅保留初始化 + 聚合导出，无 binding 实现
  - 既有 32 个前端测试（`__tests__/bridge-*.test.ts`）0 修改通过
  - `make test` + `go vet ./...` 0 错误
- **参考**: meeting-notes round-1.md 共识 1 + design.md §3.3

---

### §2.2 Phase 1-B — Tab 类型系统 + Store 拆分 + DOM 缓存实现

> **关键路径**: 6 个核心 Store/类型/缓存任务必须按顺序执行
> **TDD 红绿**: 改造类任务（T-1B-004/005/006/008）必先 🔴RED 再 🟢GREEN

#### T-1B-001 Go WorkspaceTab + TabMeta 扩展 TabKind 字段

- **类型**: 改造
- **复杂度**: 中（1 人天）
- **依赖**: T-1A-002
- **对应契约**: C2 + C3 + INV-01~04
- **验收**:
  - `desktop/tabs.go:WorkspaceTab` 新增 `TabKind TabKind` 字段（默认 `TabKindChat`）
  - `desktop/tabs.go:TabMeta` 新增 6 字段：`TabKind` + `FilePath` + `FileLang` + `FileDirty` + `FileEditor` + `ViewerType` + `ViewerData`（editor/viewer 专用字段用 `omitempty`）
  - `tabMeta()` 投影逻辑扩展：从 `WorkspaceTab.TabKind` 复制到 `TabMeta.TabKind`
  - 既有 `desktop/tabs_*_test.go` 测试 0 修改通过
  - `make test` + `make vet` 0 错误
- **参考**: domain-models.md §2.4 + api-contracts.md §2.2

#### T-1B-002 前端 TabMeta 重构为 discriminated union

- **类型**: 改造
- **复杂度**: 中（1.5 人天）
- **依赖**: T-1B-001
- **对应契约**: C4 + INV-007~008 + R15
- **验收**:
  - 🔴RED 先写 `tests/contracts/tab-types.contract.test.ts` 的 7 个 it() 失败
  - `desktop/frontend/src/lib/types.ts` 中 `TabMeta` 改为 `ChatTabMeta | EditorTabMeta | ViewerTabMeta`
  - 旧 `tabType?: "session" | "file"` 标记 `@deprecated`（T7 过渡）
  - 所有消费 `TabMeta` 的文件（useController/TabBar/App.tsx）补 `tabKind` exhaustive check
  - `tsc --noEmit` 0 errors（exhaustive 覆盖编译期验证）
  - 🟢GREEN：上述 7 个 it() 全部通过
- **参考**: domain-models.md §2.3 + api-contracts.md §2.3

#### T-1B-003 创建 store/panels.ts（面板状态独立 Store）

- **类型**: 新增
- **复杂度**: 中（1 人天）
- **依赖**: 无（独立文件，无相互 import）
- **对应契约**: Store3 + S1-S7
- **验收**:
  - 🔴RED：`tests/contracts/store-split.contract.test.ts` 的 ISO-01/03 测试先行失败
  - `desktop/frontend/src/store/panels.ts` 新建，含 `BottomPanelTab` / `RightPanelTab` / `TitleBarMode` 三个枚举 + `PanelsState` + `usePanelsStore`
  - 复用 `store/setState.ts` 的 `applySetState` 模式
  - **禁止 import** `store/layout.ts` / `store/sessionCache.ts` / `store/tabs.ts`（S1）
  - `tsc --noEmit` 0 errors
  - 🟢GREEN：ISO-01/03 通过
- **参考**: domain-models.md §4.3 + api-contracts.md §5.1 Store3

#### T-1B-004 创建 store/tabs.ts（编辑器文件管理独立 Store）

- **类型**: 新增
- **复杂度**: 中（1.5 人天）
- **依赖**: T-1B-003
- **对应契约**: Store4 + S1-S7 + INV-103
- **验收**:
  - 🔴RED：`store-split.contract.test.ts` 的 ISO-04 测试先行失败
  - `desktop/frontend/src/store/tabs.ts` 新建，含 `TabsState` + `useTabsStore`
  - Map 操作不可变模式：`new Map(prev)` 触发 Zustand 重渲染（S6）
  - `removeEditorFile` 联动清理 `editorFileContents` / `editorFileDirty` / `editorOpenFiles` / `editorActiveFile`
  - **禁止 import** 其他 3 个 Store
  - `tsc --noEmit` 0 errors
  - 🟢GREEN：ISO-04 通过
- **参考**: domain-models.md §4.4 + api-contracts.md §5.1 Store4

#### T-1B-005 创建 store/sessionCache.ts（会话缓存 LRU）

- **类型**: 新增
- **复杂度**: 高（2.5 人天）
- **依赖**: T-1B-002, T-1B-004
- **对应契约**: Store2 + C1-C7 + INV-002~004 + INV-101~102
- **验收**:
  - 🔴RED：`session-cache.contract.test.ts` 的 6 个 it() 全部失败
  - `desktop/frontend/src/store/sessionCache.ts` 新建，含 `SessionCacheEntry` + `SessionCacheState` + `useSessionCacheStore`
  - `MAX_DOM_TABS = 3` 常量导出（硬上限 1 active + 2 background）
  - `evictDomIfNeeded()` 实现 LRU 淘汰：排除 `activeSessionId`、按 `lastActiveAt` 升序淘汰
  - 淘汰仅返回 `tabId`（DOM 卸载在 hook 中处理），不删除 entry（C3）
  - `activateSession(tabId)` 更新 `lastActiveAt = Date.now()` 并触发淘汰检查
  - `getOrCreateEntry(tabId)` 首次访问创建空 entry（C6）
  - `removeEntry(tabId)` Tab 关闭时清理（C7）
  - 🟢GREEN：6 个 it() 全部通过
- **参考**: domain-models.md §3 + api-contracts.md §5.1 Store2

#### T-1B-006 创建 useTabDomCache hook（display:none 缓存）

- **类型**: 新增
- **复杂度**: 高（2.5 人天）
- **依赖**: T-1B-005
- **对应契约**: C5 + BHV-01~05 + §3.3 content-visibility
- **验收**:
  - 🔴RED：`dom-cache.contract.test.tsx` 的 9 个 it() 全部失败
  - `desktop/frontend/src/hooks/useTabDomCache.ts` 新建
  - 行为：活跃 Tab `display: block` / 后台缓存 Tab `display: none` + `aria-hidden="true"` / 冷 Tab 卸载
  - CSS `content-visibility: auto; contain: strict;` 应用到所有缓存 Tab 容器
  - 集成 `sessionCache.evictDomIfNeeded()` 在 `activateTab(tabId)` 中
  - `getCachedTabs(): string[]` / `evictTab(tabId)` 暴露给外部
  - 性能基线：热切换 < 16ms / 冷切换 < 50ms（perf.test.tsx）
  - 🟢GREEN：9 个 it() + 性能基线全部通过
- **参考**: domain-models.md §3.3 + api-contracts.md §3 + design.md §5.2

#### T-1B-007 改造 useController：dispatchTo/bump 双层分发

- **类型**: 改造
- **复杂度**: 高（2 人天）
- **依赖**: T-1B-006
- **对应契约**: C6 + INV-005~008 + INV-106
- **验收**:
  - 🔴RED：`sse-background.contract.test.tsx` 的 6 个 it() 全部失败
  - `desktop/frontend/src/lib/useController.ts` 的 `onEvent` handler 改造：
    - `dispatchTo(targetTabId, action)` 永远执行（数据不丢）
    - `if (targetTabId === activeTabIdRef.current) bump()` 守卫
  - `switchTab(tabId)` 集成 `sessionCache.activateSession(tabId)` + `useTabDomCache.activateTab(tabId)`
  - `loadSessionDataForTab` 新增缓存命中快速路径：命中 → 直接读取 `stateRef`，跳过 Phase 1 hydration
  - `replayPendingPrompts()` 切回时执行（与现有行为一致）
  - 🟢GREEN：6 个 it() 全部通过
  - 既有 `__tests__/tab-switch-hydration.test.tsx` 0 修改通过
- **参考**: tab-session-design.md §1.4 + api-contracts.md §4

#### T-1B-008 store/layout.ts 扩展 new 前缀字段

- **类型**: 改造
- **复杂度**: 低（0.5 人天）
- **依赖**: T-1B-003
- **对应契约**: Store1 + INV-104
- **验收**:
  - `desktop/frontend/src/store/layout.ts` 新增 3 字段：`newRightPanelWidth` / `newBottomPanelHeight` / `newTaskPanelWidth`
  - 3 个 setter：`setNewRightPanelWidth` / `setNewBottomPanelHeight` / `setNewTaskPanelWidth`
  - 常量导出：`NEW_RIGHT_PANEL_DEFAULT_WIDTH = 260` / `NEW_TASK_PANEL_DEFAULT_WIDTH = 260` / `NEW_BOTTOM_PANEL_DEFAULT_HEIGHT = 200`
  - 现有 18 个使用 `useLayoutStore` 的文件 0 修改通过
  - `tsc --noEmit` 0 errors
- **参考**: domain-models.md §4.2

#### T-1B-009 App.tsx Feature Flag 分支 + NewLayoutApp 骨架

- **类型**: 改造
- **复杂度**: 中（1.5 人天）
- **依赖**: T-1A-003, T-1B-001~008
- **对应契约**: C8 + INV-009~012 + F1-F6
- **验收**:
  - `desktop/frontend/src/App.tsx` 新增分支：
    - `useNewLayout() === true` → `<NewLayoutApp />` 渲染新布局（4 Store 初始化 + useTabDomCache）
    - `useNewLayout() === false` → `<LegacyApp />` 保留现有代码（不改）
  - `NewLayoutApp` 骨架：3 区 flex 布局（TaskPanel / 中心 / RightPanel），中心区域占位
  - TitleBar 静态骨架：菜单项占位 + ModelSwitcher 复用
  - 既有 50+ 个 `__tests__/*.test.tsx` 在 `useNewLayout=false` 下 0 修改通过
  - `tsc --noEmit` 0 errors
  - `npm run test:all` 0 失败
- **参考**: design.md §2.1 + api-contracts.md §6.2

#### T-1B-010 TabBar 按 tabKind 渲染图标

- **类型**: 改造
- **复杂度**: 低（1 人天）
- **依赖**: T-1B-002
- **对应契约**: T4 + design.md §4.3 TabBar 增强
- **验收**:
  - `desktop/frontend/src/components/TabBar.tsx` 按 `tabKind` 渲染图标：chat=💬 / editor=📄 / viewer=👁
  - editor-tab 显示 `●` dirty 标记（若 `fileDirty === true`）
  - 既有 `__tests__/app-chrome-tabs.test.ts` 扩展为覆盖 3 种 tabKind
  - `tsc --noEmit` 0 errors + `npm run test` 0 失败
- **参考**: tab-session-design.md §2.3.2

#### T-1B-011 TitleBar 静态骨架（菜单模式 + ModelSwitcher + 窗口控件）

- **类型**: 新增
- **复杂度**: 中（1.5 人天）
- **依赖**: T-1A-004
- **对应契约**: design.md §2.1 + prototypes/README.md
- **验收**:
  - `desktop/frontend/src/components/TitleBar.tsx` 新建
  - 7 菜单项（实时跟随/智能体/编辑器/文本编辑/文档/设置/终端）+ ModelSwitcher + 窗口控件
  - 菜单点击调用 `usePanelsStore.setTitleBarActiveMode(mode)`
  - ModelSwitcher 复用 `components/ModelSwitcher.tsx`
  - 单元测试：菜单项渲染 + 选中高亮 + Ctrl+1~7 快捷键
  - `tsc --noEmit` 0 errors
- **参考**: design.md §2.1

#### T-1B-012 ResizableDrawer 方向适配（准备垂直模式）

- **类型**: 改造
- **复杂度**: 中（1.5 人天）
- **依赖**: 无
- **对应契约**: design.md §2.6 BottomPanel + R25
- **验收**:
  - `desktop/frontend/src/components/ResizableDrawer.tsx` 新增 `direction: "vertical" | "horizontal"` prop
  - 垂直模式：拖拽改高度（默认 200px），折叠为 0
  - 水平模式：保留现有行为
  - 单元测试覆盖两种方向
  - 既有 `__tests__/resize-drag.test.ts` 0 修改通过
- **参考**: design.md §2.6 + meeting-notes R25

---

### §2.3 Phase 1-C — 收尾（测试 + 文档）

> **关键**: 状态机矩阵测试 + DOM 缓存生存性测试是 Round 1 决议 6 的高优先级项

#### T-1C-001 状态机转换矩阵测试（chat-tab 6 态 × editor-tab 7 态）

- **类型**: 合约测试
- **复杂度**: 中（1.5 人天）
- **依赖**: T-1B-007
- **对应契约**: 决议 6 状态机测试 + tab-session-design.md §4
- **验收**:
  - `desktop/frontend/src/__tests__/tab-state-machine.test.tsx` 新建
  - 覆盖 chat-tab 状态：UNLOADED → LOADING → ACTIVE ↔ BACKGROUND → CLOSING → CLOSED/DETACHED
  - 覆盖 editor-tab 状态：UNMOUNTED → MOUNTING → IDLE ↔ EDITING → SAVING → CLOSING → CLOSED
  - 每个状态转换含 1 个 it()：触发条件 + 期望动作 + 期望状态
  - 🟢GREEN：所有转换测试通过
- **参考**: tab-session-design.md §4.1-4.3

#### T-1C-002 DOM 缓存生存性测试 fixture

- **类型**: 合约测试
- **复杂度**: 中（1.5 人天）
- **依赖**: T-1B-006
- **对应契约**: 决议 6 DOM 缓存生存性测试 + R23
- **验收**:
  - `desktop/frontend/src/__tests__/fixtures/dom-cache.fixture.ts` 新建
  - fixture 模拟 6 个边界场景：流中淘汰 / 草稿提示 / 时间戳精度 / 切回中淘汰 / 多 tab 同时淘汰 / 内存权重
  - 每个场景含 `setup()` / `expect()` / `teardown()` 三段
  - 6 个 it() 引用 fixture：全部通过
- **参考**: meeting-notes 决议 6 + R23

#### T-1C-003 旧组件迁移策略文档 migration-plan.md

- **类型**: 重构（文档）
- **复杂度**: 低（1 人天）
- **依赖**: T-1B-009
- **对应契约**: R14 + 决议 6 旧组件迁移
- **验收**:
  - `docs/specs/changes/layout-revamp/migration-plan.md` 新建
  - 旧→新组件映射表：AppChrome → TitleBar（直接替换）/ workbench-dock → RightPanel（alias 后删）/ Sidebar → TaskPanel（重构）
  - 每项标注：直接替换 / alias+删除 / 并行共存
  - 既有组件废弃时间表（v2.x 何时移除旧代码）
  - 任务依赖：T-1B-009 + T-1B-010 完成后维护
- **参考**: meeting-notes R14 + 决议 6

#### T-1C-004 旧测试失效标记

- **类型**: 改造（测试）
- **复杂度**: 低（0.5 人天）
- **依赖**: T-1B-009
- **对应契约**: R27
- **验收**:
  - 扫描 `desktop/frontend/src/__tests__/*.test.ts(x)`，标记预期失效测试（在 describe 前加 `// @legacy-layout-fail` 注释）
  - 提供 `npm run test:legacy` 仅跑旧测试 + 输出 fail 报告
  - 既有 52 个测试的失败清单归档到 `migration-plan.md` 附录
- **参考**: meeting-notes R27

#### T-1C-005 Phase 1 集成测试 + 性能基准

- **类型**: 合约测试
- **复杂度**: 中（1.5 人天）
- **依赖**: T-1C-001, T-1C-002
- **对应契约**: api-contracts.md §3.2 性能基线
- **验收**:
  - `desktop/frontend/src/__tests__/integration/phase1.test.tsx` 新建
  - 端到端：5 个 Tab 打开 → 切换 4 次 → 测平均切换延迟
  - 性能基线：热切换 < 16ms / 冷切换 < 50ms（CI 阈值）
  - 内存基线：3 Tab 缓存 < 200MB（参考 Performance R07 估算）
  - `npm run test:all` 0 失败
- **参考**: api-contracts.md §3.2

---

## §3 Phase 2-5 任务表（粗粒度）

> **重点**: Phase 2-5 任务粒度较粗（1-5 人天），详细 TDD 步骤由 implementer 在开工时细化
> **依赖**: 每任务标注前置 Phase 任务

### §3.1 Phase 2 — 编辑器集成（Monaco + 文件管理）

> **关键路径**: Monaco 主题兼容性必须先验证（T-2-001），再进入 binding/编辑器实现
> **约束**: R22 路径沙箱检查必须同步开发

#### T-2-001 验证 Monaco + Vite + OKLCH 6 套主题兼容

- **类型**: 重构（PoC）
- **复杂度**: 中（1 人天）
- **依赖**: 无（Phase 1 收尾后即可）
- **对应契约**: R28（决议 6）
- **验收**:
  - 创建 `docs/specs/changes/layout-revamp/poc/monaco-theme.test.tsx` PoC
  - 验证 Monaco 在 6 套 OKLCH 主题（深色/浅色/4 套彩色）下无渲染异常
  - 输出兼容性矩阵：哪些主题需调整 Monaco theme token
  - 失败 → 阻塞 T-2-005，进入 escalate

#### T-2-002 app.ReadFile / WriteFile / CreateFile / Delete bindings + 路径沙箱

- **类型**: 改造
- **复杂度**: 中（1.5 人天）
- **依赖**: T-1A-005
- **对应契约**: C9-C13 + R22
- **验收**:
  - `desktop/bindings/filesystem.go` 新增 4 binding：ReadFile / WriteFile / CreateFile / DeleteFileOrFolder
  - 每个 binding 入口先跑 `validatePath(path)` 沙箱检查（拒绝 `..`、工作区外绝对路径、符号链接逃逸）
  - 错误码标准化：INVALID_PATH / IO_ERROR / PERMISSION_DENIED
  - 既有 `__tests__/bridge-drag-rejection.test.ts` 0 修改通过
  - `make test` 0 错误
- **参考**: meeting-notes R22 + design.md §3.3

#### T-2-003 Go editor_session.go（editor-tab 后端状态）

- **类型**: 新增
- **复杂度**: 中（1.5 人天）
- **依赖**: T-1B-001, T-2-002
- **对应契约**: tab-session-design.md §2.2.3
- **验收**:
  - `desktop/editor_session.go` 新建：editorSession struct + `Read/Write/IsDirty` 方法
  - `fileWatcher` 集成 fsnotify + debounce 100ms + 路径去重（R18）
  - 单元测试：`desktop/editor_session_test.go` 覆盖脏检测 / 并发读写 / watcher 事件
  - `make test` 0 错误

#### T-2-004 OpenEditorTab / SaveEditorTab / CloseEditorTab bindings

- **类型**: 改造
- **复杂度**: 中（1.5 人天）
- **依赖**: T-2-002, T-2-003
- **对应契约**: C14-C16 (api-contracts.md 附录 B)
- **验收**:
  - 3 个新 Wails Binding 暴露给前端
  - `OpenEditorTab(filePath)` 返回 TabMeta + content
  - `SaveEditorTab(tabId, content)` 写文件 + 清除 dirty
  - `CloseEditorTab(tabId)` 释放 editorSession + fileWatcher
  - 单元测试：3 binding 入口 + 错误路径

#### T-2-005 MonacoCode.tsx 编辑器组件

- **类型**: 新增
- **复杂度**: 中（1.5 人天）
- **依赖**: T-2-001, T-2-004
- **对应契约**: tab-session-design.md §6.2 + 决议 3
- **验收**:
  - `desktop/frontend/src/components/editors/MonacoCode.tsx` 新建
  - `loader.config({ paths: { vs: "/monaco-editor/min/vs" } })` 本地加载
  - `React.lazy()` 懒加载（首屏不加载 ~5MB bundle）
  - props 复用现有 `EditorProps` 接口
  - 单元测试：lazy 加载 / 主题切换 / 错误降级
  - `tsc --noEmit` 0 errors

#### T-2-006 editorState.ts（EditorState + reducer）

- **类型**: 新增
- **复杂度**: 中（1 人天）
- **依赖**: T-1B-002
- **对应契约**: tab-session-design.md §2.3.2
- **验收**:
  - `desktop/frontend/src/lib/editorState.ts` 新建：EditorState + Decoration 类型 + reducer
  - 内容/光标/选区/滚动位置 状态隔离
  - decorations 标记 Agent 修改（added/removed/modified）
  - `tsc --noEmit` 0 errors + 单元测试覆盖 reducer 纯函数

#### T-2-007 双击文件树 → 打开/激活 editor-tab

- **类型**: 改造
- **复杂度**: 中（1 人天）
- **依赖**: T-2-004, T-2-005
- **对应契约**: T-2 原型
- **验收**:
  - `ProjectTree.tsx` 双击事件 → `app.OpenEditorTab(filePath)` → 切到 editor-tab
  - 已打开文件 → 仅激活（不重复创建）
  - 单元测试：双击触发 / 已打开去重

#### T-2-008 Ctrl+S 保存 + dirty 指示器

- **类型**: 改造
- **复杂度**: 低（0.5 人天）
- **依赖**: T-2-004
- **对应契约**: design.md §2.4
- **验收**:
  - editor-tab 监听 Ctrl+S → `app.SaveEditorTab(tabId, content)`
  - `tabsStore.setEditorFileDirty(filePath, false)` 清除脏状态
  - TabBar 显示 `●` dirty 标记（依赖 T-1B-010）

#### T-2-009 editor-tab 单元测试 + 集成测试

- **类型**: 合约测试
- **复杂度**: 中（1.5 人天）
- **依赖**: T-2-005~008
- **对应契约**: 决议 6
- **验收**:
  - `desktop/frontend/src/__tests__/editor-tab.test.tsx` 覆盖：创建 / 编辑 / 保存 / 关闭 / 脏检测
  - `desktop/frontend/src/__tests__/integration/editor-flow.test.tsx` 端到端：双击文件树 → 编辑 → Ctrl+S → 重新打开内容已保存
  - 覆盖率 > 80%

#### T-2-010 StatusBar 会话面包屑（增强）

- **类型**: 改造
- **复杂度**: 低（0.5 人天）
- **依赖**: T-1B-009
- **对应契约**: 决议 6 UX
- **验收**:
  - `StatusBar.tsx` 新增 breadcrumb：项目名 / workspace / 活跃 Tab 标题
  - 点击面包屑 → 切换 Tab
  - 既有 `__tests__/statusbar-workspace.test.tsx` 扩展覆盖 breadcrumb
- **参考**: meeting-notes 决议 6 UX StatusBar 面包屑

#### T-2-011 RightPanel 文件树增强右键菜单

- **类型**: 改造
- **复杂度**: 中（1.5 人天）
- **依赖**: T-2-002
- **对应契约**: design.md §2.5 增强右键菜单
- **验收**:
  - `ProjectTree.tsx` 右键菜单新增项：终端打开 / 复制路径 / Git 历史 / 新建文件 / 新建文件夹 / 添加到对话
  - "终端打开" 暂作占位（PTY Phase 3 实现）
  - 单元测试：菜单渲染 + 点击触发

#### T-2-012 Monaco 实例池优化（state serialize + view destroy）

- **类型**: 改造
- **复杂度**: 中（1.5 人天）
- **依赖**: T-2-005
- **对应契约**: R08
- **验收**:
  - 3 个活跃 Monaco 实例上限（与 DOM 缓存一致）
  - 超出后：`state.serialize()` + `editor.dispose()`（保留 buffer / 释放 view）
  - 切回时：`state.deserialize()` + `editor.restoreViewState()`
  - 单元测试：序列化往返一致性

#### T-2-013 RightPanel 命名修正（"检查器" → "属性查看器"）

- **类型**: 改造
- **复杂度**: 低（0.5 人天）
- **依赖**: T-1B-009
- **对应契约**: R20
- **验收**:
  - 标签文案 "检查器" → "属性查看器"
  - 标签文案 "Skills" → "Agent 能力"
  - i18n 文件同步更新（`zh.ts` / `zh-TW.ts` / `en.ts`）

---

### §3.2 Phase 3 — 右侧面板增强 + Agent↔Editor 联动

> **关键路径**: file:changed 事件契约是 Agent 编辑器联动核心
> **PTY 沙箱**: R11 + 决议 6 安全性需贯穿本 Phase

#### T-3-001 file:changed 事件契约 + Go 端广播

- **类型**: 新增
- **复杂度**: 中（1.5 人天）
- **依赖**: T-2-003, T-2-004
- **对应契约**: C18 (api-contracts.md 附录 B)
- **验收**:
  - `desktop/tab_event_sink.go` 在 `tool_result(write_file)` 时调用 `EventsEmit("file:changed", {path, content, mtime})`
  - 事件结构契约：path / content / mtime / source: "agent" | "user" | "external"
  - 单元测试：事件触发条件 + payload 格式
  - `make test` 0 错误

#### T-3-002 editor-tab 实时响应 file:changed 事件

- **类型**: 改造
- **复杂度**: 中（1.5 人天）
- **依赖**: T-3-001, T-2-006
- **对应契约**: C19 (api-contracts.md 附录 B)
- **验收**:
  - 前端 `onEvent("file:changed")` → 找到对应 editor-tab → 更新 `editorState.content` + `decorations`
  - dirty 时不覆盖（避免丢失用户编辑）
  - 单元测试：事件分发 + dirty 守卫

#### T-3-003 Diff gutter decorations 实现

- **类型**: 新增
- **复杂度**: 中（1.5 人天）
- **依赖**: T-3-002
- **对应契约**: tab-session-design.md §6.3
- **验收**:
  - Monaco `deltaDecorations` API 渲染 added/removed/modified 行
  - 配色与现有 OKLCH 主题变量绑定
  - 单元测试：decoration 增删 + 主题切换一致性

#### T-3-004 DiffActionBar（Accept/Reject 批量操作）

- **类型**: 新增
- **复杂度**: 中（1.5 人天）
- **依赖**: T-3-003
- **对应契约**: design.md §2.4 内联 Diff
- **验收**:
  - `desktop/frontend/src/components/DiffActionBar.tsx` 新建
  - 4 按钮：Accept All / Reject All / Accept（单条）/ Reject（单条）
  - accept → `app.approve(hunkId, persist=true)` Wails RPC
  - reject → `app.approve(hunkId, persist=false)`
  - 单元测试：按钮点击 + 事件触发

#### T-3-005 SkillsPanel（新组件）

- **类型**: 新增
- **复杂度**: 中（1.5 人天）
- **依赖**: T-1B-003, T-1A-004
- **对应契约**: design.md §2.5
- **验收**:
  - `desktop/frontend/src/components/SkillsPanel.tsx` 新建
  - Skills 列表（来自 Wails `app.ListSkills()`）+ 启用/禁用开关 + 详情侧栏
  - 单元测试：列表渲染 + 切换开关

#### T-3-006 ContextPanel 嵌入 RightPanel

- **类型**: 改造
- **复杂度**: 低（0.5 人天）
- **依赖**: T-3-005
- **对应契约**: design.md §2.5
- **验收**:
  - `ContextPanel.tsx` 改造：从独立组件改为 RightPanel 的"检查器" Tab 内容
  - 既有 `__tests__/context-panel-breakdown.test.ts` 0 修改通过

#### T-3-007 PTY 终端契约

- **类型**: 合约测试
- **复杂度**: 中（1 人天）
- **依赖**: 无（可并行）
- **对应契约**: C22 (Phase 3 补充契约)
- **验收**:
  - `docs/specs/changes/layout-revamp/contracts/pty-contracts.md` 新建
  - 5 个 binding 接口契约：TerminalCreate/Write/Resize/Close + 事件契约 OnTerminalOutput
  - 错误码：PTY_CREATE_FAILED / IO_ERROR / SHELL_NOT_FOUND
  - 沙箱约束：继承现有 Seatbelt 系统（决议 6 Security）

#### T-3-008 Go PTY 后端实现（creack/pty + 子进程管理）

- **类型**: 新增
- **复杂度**: 高（2.5 人天）
- **依赖**: T-3-007
- **对应契约**: T-3-007 PTY 契约 + 决议 6 Security
- **验收**:
  - `desktop/bindings/terminal.go` 完整实现（5 binding）
  - 沙箱：工作区根目录限制 + Shell 白名单（bash/zsh/pwsh/cmd）
  - Go 单元测试：进程创建 / 写入 / 调整大小 / 关闭
  - `make test` 0 错误

#### T-3-009 TerminalTab.tsx（xterm.js 前端集成）

- **类型**: 新增
- **复杂度**: 高（2 人天）
- **依赖**: T-3-008
- **对应契约**: T-3-007 PTY 契约
- **验收**:
  - `desktop/frontend/src/components/TerminalTab.tsx` 新建
  - `@xterm/xterm` + `@xterm/addon-fit` lazy import
  - 多终端实例（Tab 内子 Tab）
  - Shell 集成：当前工作目录同步到 Editor 上下文
  - 单元测试：Mock xterm.js + 输入输出分发
- **参考**: meeting-notes R11 PTY 三层测试

#### T-3-010 PTY 沙箱隔离验证（继承 Seatbelt）

- **类型**: 改造
- **复杂度**: 中（1.5 人天）
- **依赖**: T-3-008
- **对应契约**: 决议 6 Security
- **验收**:
  - 端到端测试：尝试在 PTY 中 `cd ..` 退出工作区 → 被拒绝
  - 尝试执行 `rm -rf /` → 权限拒绝
  - 测试覆盖：路径遍历 / 危险命令 / 资源占用上限
  - 测试报告归档到 `docs/specs/changes/layout-revamp/security-audit-pty.md`

---

### §3.3 Phase 4 — 底部面板 + 协作模式 + 键盘

> **关键路径**: 7 区认知负荷 (R12) 必须在 Phase 4 收尾前解决
> **协作模式**: 与 LangGraph 集成（深链路，留给 Phase 4 末尾评估）

#### T-4-001 BottomPanel 容器 + 折叠/展开 + Tab 切换

- **类型**: 新增
- **复杂度**: 中（1.5 人天）
- **依赖**: T-1B-012
- **对应契约**: design.md §2.6 + prototypes/page-bottom-panel.md
- **验收**:
  - `desktop/frontend/src/components/BottomPanel.tsx` 新建
  - 4 Tab：输出 / 终端 / 管线 / 问题
  - 折叠/展开切换 + 高度拖拽（垂直 ResizableDrawer）
  - 状态从 `usePanelsStore` 读取
  - 单元测试：Tab 切换 + 折叠状态

#### T-4-002 OutputTab - tool_progress 日志流

- **类型**: 新增
- **复杂度**: 中（1.5 人天）
- **依赖**: T-4-001
- **对应契约**: design.md §2.6 输出 Tab
- **验收**:
  - `desktop/frontend/src/components/OutputTab.tsx` 新建
  - 订阅 `tool_progress` 事件流 → 实时追加日志
  - 时间戳/级别/工具名/参数摘要
  - 过滤输入框 + 清空按钮
  - 单元测试：事件追加 + 过滤

#### T-4-003 PipelineTab - 复用 WorkspacePanel changed 视图

- **类型**: 改造
- **复杂度**: 低（0.5 人天）
- **依赖**: T-4-001
- **对应契约**: design.md §2.6 管线 Tab
- **验收**:
  - `WorkspacePanel.tsx` 复用 changed 视图
  - 嵌入 BottomPanel "管线" Tab 内容
  - 既有 `__tests__/workspace-changes-errors.test.tsx` 0 修改通过

#### T-4-004 ProblemsTab - 编译/Lint/测试诊断列表

- **类型**: 新增
- **复杂度**: 中（1.5 人天）
- **依赖**: T-4-001
- **对应契约**: design.md §2.6 问题 Tab
- **验收**:
  - `desktop/frontend/src/components/ProblemsTab.tsx` 新建
  - 接收 LSP 诊断 + 测试结果（来源待 Phase 5 评估）
  - 错误/警告/信息 三级分组
  - 点击问题 → 跳转到 Editor 对应行
  - 单元测试：分组 + 跳转

#### T-4-005 渐进式披露（TaskPanel + AgentChat 折叠）

- **类型**: 改造
- **复杂度**: 中（1.5 人天）
- **依赖**: T-1B-009
- **对应契约**: R12 + R21 + 决议 2 渐进式披露
- **验收**:
  - 首次启动默认仅显示 Editor + StatusBar
  - 30s 内未操作 → 自动展开 AgentChat
  - 任务面板默认折叠（按 Ctrl+B 展开）
  - localStorage 持久化用户偏好
  - 单元测试：默认状态 + 快捷键 + 持久化

#### T-4-006 TitleBar 模式压缩为 3-4 个高频

- **类型**: 改造
- **复杂度**: 低（0.5 人天）
- **依赖**: T-1B-011
- **对应契约**: R12 + 决议 6
- **验收**:
  - 7 模式合并为 4：实时跟随（默认）/ 智能体 / 编辑器 / 终端
  - 移除"文本编辑""文档""设置"（移入二级菜单或保留为 alias）
  - 既有 4 个模式的使用统计 → 决定保留项

#### T-4-007 Editor → AgentChat 文件引用跳转

- **类型**: 改造
- **复杂度**: 中（1 人天）
- **依赖**: T-3-002
- **对应契约**: design.md §2.3 代码引用
- **验收**:
  - AgentChat ToolCard 中的文件引用可点击 → 激活 editor-tab + 滚动到对应行
  - 单元测试：点击触发 + 滚动定位

#### T-4-008 VS Code 键位迁移预设

- **类型**: 新增
- **复杂度**: 中（1.5 人天）
- **依赖**: T-4-005
- **对应契约**: 决议 6 UX
- **验收**:
  - 设置面板新增"键位预设"选项：默认 / VS Code / JetBrains
  - VS Code 预设覆盖 12 个高频快捷键
  - 单元测试：键位切换 + 冲突检测
  - 参考：VS Code 键位表

#### T-4-009 完整 Tab 生命周期 E2E 测试

- **类型**: 合约测试
- **复杂度**: 中（1.5 人天）
- **依赖**: T-3-002, T-4-001
- **对应契约**: tab-session-design.md §4 全部状态
- **验收**:
  - `desktop/frontend/src/__tests__/e2e/tab-lifecycle.test.tsx` 新建
  - 覆盖：chat-tab 6 态 × editor-tab 7 态 × 切换 8 种组合
  - 截图辅助（Playwright）：每个状态截 1 帧 → vision-audit 审查
  - 测试通过 + 视觉报告归档

#### T-4-010 协作模式 (LangGraph) — 评估 + 占位

- **类型**: 改造（评估）
- **复杂度**: 中（1.5 人天）
- **依赖**: 无
- **对应契约**: design.md §2 协作模式（待评估）
- **验收**:
  - 评估文档：`docs/specs/changes/layout-revamp/collab-eval.md`
  - 决定：Phase 4 是否实现 / 推迟到 v3
  - 若推迟：仅做"协作"按钮占位 UI（不可点击）
  - 若实现：走单独 proposal 流程

---

### §3.4 Phase 5 — 性能优化 + GC 监控 + 视觉验收

> **关键路径**: 性能基线 + 视觉验收是发版前最后门禁
> **约束**: 不得在本 Phase 添加新功能，仅优化既有实现

#### T-5-001 GC 压力监控（>800MB 强制淘汰）

- **类型**: 改造
- **复杂度**: 中（1.5 人天）
- **依赖**: T-1B-005
- **对应契约**: C22 (Phase 5 补充) + 决议 1 增强项
- **验收**:
  - `sessionCache.ts` 新增 `gcPressureMonitor` 定时器（30s 间隔）
  - `performance.memory.usedJSHeapSize > 800MB` → 强制淘汰最久未访问的后台 Tab DOM
  - 单元测试：mock `performance.memory` + 触发淘汰
- **参考**: meeting-notes 决议 1 + R09

#### T-5-002 内存权重 LRU（增强）

- **类型**: 改造
- **复杂度**: 高（2 人天）
- **依赖**: T-5-001
- **对应契约**: R09
- **验收**:
  - `evictDomIfNeeded` 改为按 `items.length * 估算字节数` 权重排序
  - 估算公式：`Item ≈ 1KB`，大型 chat-tab 优先淘汰
  - 单元测试：权重计算 + 排序正确性

#### T-5-003 大型项目（1000+ 文件）文件树性能测试

- **类型**: 合约测试
- **复杂度**: 中（1.5 人天）
- **依赖**: T-2-011
- **对应契约**: design.md §7 Phase 5
- **验收**:
  - `desktop/frontend/src/__tests__/perf/large-tree.test.tsx` 新建
  - fixture：1000+ 文件的项目树 JSON
  - 测量：首屏渲染 < 500ms / 展开折叠 < 50ms
  - 性能报告归档

#### T-5-004 会话切换性能测试（目标 < 50ms）

- **类型**: 合约测试
- **复杂度**: 中（1 人天）
- **依赖**: T-1C-005
- **对应契约**: api-contracts.md §3.2 性能基线
- **验收**:
  - `desktop/frontend/src/__tests__/perf/session-switch.bench.tsx` 新建
  - 测量：热切换 < 16ms / 冷切换 < 50ms（CI 阈值）
  - 性能报告 + 对比 T-1C-005 基线

#### T-5-005 视觉验收：所有 4 状态 × 7 模块通过

- **类型**: 改造（验收）
- **复杂度**: 高（2.5 人天）
- **依赖**: 全部 Phase 1-4 任务
- **对应契约**: 原型 4 状态 × 7 模块
- **验收**:
  - 对每个原型文件（4 个），跑 vision-audit 4 状态审查
  - 4 状态：默认 / 加载中 / 空数据 / 错误
  - 7 模块：TitleBar / TaskPanel / Center Area / RightPanel / BottomPanel / StatusBar / TabBar
  - 视觉验收报告归档：`docs/specs/changes/layout-revamp/visual-acceptance-report.md`
  - 任何 🔴HIGH 漂移 → 阻塞发版
- **参考**: 视觉验收.md + prototypes/*

#### T-5-006 无障碍审计

- **类型**: 改造
- **复杂度**: 中（1.5 人天）
- **依赖**: T-4-005
- **对应契约**: 决议 6 无障碍
- **验收**:
  - axe-core 自动审计：0 critical / 0 serious
  - 键盘导航覆盖：所有可交互元素 Tab 可达
  - ARIA 属性：dialog / tablist / menu 等
  - 审计报告归档

#### T-5-007 状态指示器红绿色盲适配

- **类型**: 改造
- **复杂度**: 低（0.5 人天）
- **依赖**: 无
- **对应契约**: R26
- **验收**:
  - 状态指示器 ●对话中 改为脉冲动画 + 实心圆
  - 状态指示器 ◉等待中 改为脉冲动画 + 半圆
  - 状态指示器 ○对话完成 改为静态 + 虚线边框
  - 单元测试：CSS 类应用正确
- **参考**: meeting-notes R26

#### T-5-008 后台 Tab content-visibility 全量应用

- **类型**: 改造
- **复杂度**: 低（0.5 人天）
- **依赖**: T-1B-006
- **对应契约**: R19
- **验收**:
  - 所有缓存 Tab 容器已加 `content-visibility: auto; contain: strict;`
  - DevTools Performance 录制：后台 Tab 跳过 layout/paint
  - 性能对比报告

---

## §4 风险缓解任务表（T-R-NNN）

> **目标**: 28 项风险（🔴12 + 🟡11 + 🟢5）合并为 14 项可操作任务
> **执行方式**: 每项任务横跨多个 Phase，由不同 implementer 在对应阶段认领

### T-R-001 DOM 缓存 + LRU + 内存权重 + 数据同步

- **覆盖风险**: R07 (display:none 内存峰值) / R09 (LRU 硬编码 5) / R16 (TabMeta 数据同步) / R23 (LRU 边界)
- **类型**: 风险缓解
- **复杂度**: 高（跨 Phase 1-B + 5）
- **依赖**: T-1B-005（基础 LRU）+ T-5-001（GC 监控）+ T-5-002（内存权重）
- **执行阶段**: Phase 1-B 落地基础 → Phase 5 增强
- **验收**:
  - Phase 1-B：3 Tab 上限 + LRU 淘汰 + 7 边界测试（来自 T-1C-002 fixture）
  - Phase 5：GC 监控 + 内存权重 LRU
  - 综合性能：5 Tab 打开 + 切换 4 次 → 平均切换 < 50ms
- **关联任务**: T-1B-005, T-1B-006, T-1C-002, T-5-001, T-5-002

### T-R-002 Store 拆分 + TabMeta union 类型安全

- **覆盖风险**: R01 (LayoutStore 膨胀) / R15 (TabMeta 缺 union)
- **类型**: 风险缓解
- **复杂度**: 中（Phase 1-B）
- **依赖**: T-1B-002, T-1B-003, T-1B-004
- **验收**:
  - 4 个 Store 完全独立（无 import 关系）
  - TabMeta discriminated union 编译期窄化
  - 既有多 Store 误用场景测试覆盖
- **关联任务**: T-1B-002, T-1B-003, T-1B-004

### T-R-003 设计文档一致（冲突修复）

- **覆盖风险**: R02 (设计文档冲突)
- **类型**: 风险缓解
- **复杂度**: 低（已在 Plan 阶段完成）
- **依赖**: 无
- **验收**:
  - ✅ design.md §5.2-5.3 SessionManager 描述已删除
  - ✅ tab-session-design.md §5.1 DOM 缓存策略为唯一方案
  - ✅ contracts/ 引用统一指向 DOM 缓存 + 3 Tab 上限
- **当前状态**: 已完成（圆桌会议后回流）

### T-R-004 Feature flag + 渐进式披露 + 7 区认知负荷 + 拖拽排序

- **覆盖风险**: R03 (TitleBar 取代 AppChrome 耦合) / R12 (7 区认知负荷) / R21 (TaskPanel + AgentChat 困惑) / R24 (拖拽排序触发懒加载)
- **类型**: 风险缓解
- **复杂度**: 高（跨 Phase 1-B + 4）
- **依赖**: T-1A-003（feature flag）+ T-4-005（渐进式披露）+ T-4-006（TitleBar 压缩）
- **验收**:
  - Phase 1-B：useNewLayout hook + 分支渲染
  - Phase 4：渐进式披露 + 模式压缩
  - 拖拽排序期间冻结 `activateSession`（避免触发懒加载）
- **关联任务**: T-1A-003, T-1B-009, T-4-005, T-4-006

### T-R-005 契约 + 契约测试骨架（阻塞项）

- **覆盖风险**: R06 (15 binding 零契约) / R13 (binding 错误码缺失)
- **类型**: 风险缓解（关键路径）
- **复杂度**: 中（Phase 1-A）
- **依赖**: T-1A-001
- **验收**:
  - 5 个 contract test 文件 + 32 个 it() 骨架
  - contracts/api-contracts.md / domain-models.md 持续完善
  - Phase 2/3 的 binding 实现必须先扩展契约 + 测试
- **关联任务**: T-1A-001
- **注意**: R06 是当前唯一阻塞项，必须 Phase 1-A 完成

### T-R-006 35 组件分阶段测试

- **覆盖风险**: R10 (35 组件 × 0 测试)
- **类型**: 风险缓解（持续）
- **复杂度**: 高（跨 Phase 1-5）
- **依赖**: 每个组件任务的实现
- **验收**:
  - 每组件任务必须含单元测试（覆盖率 > 80%）
  - Phase 1 状态机矩阵 + Phase 4 生命周期 E2E 兜底
  - 测试覆盖率周报
- **关联任务**: T-1C-001, T-1C-005, T-4-009, T-5-003, T-5-004

### T-R-007 Wails Bindings 拆分 + 路径沙箱 + 文件 I/O 契约

- **覆盖风险**: R04 (binding 上帝对象) / R22 (文件操作缺沙箱)
- **类型**: 风险缓解
- **复杂度**: 中（Phase 1-A + 2）
- **依赖**: T-1A-005（拆分）+ T-2-002（沙箱）
- **验收**:
  - 3 个 bindings/ 子目录 + 路径沙箱检查
  - 所有文件 binding 入口 `validatePath` 守卫
  - 错误码标准化（INVALID_PATH / IO_ERROR / PERMISSION_DENIED）
- **关联任务**: T-1A-005, T-2-002, T-3-007

### T-R-008 旧组件迁移 + Phase 2 拆分 PR

- **覆盖风险**: R05 (35 文件单 PR 过大) / R14 (旧→新命名迁移)
- **类型**: 风险缓解
- **复杂度**: 中（Phase 1-C + 2）
- **依赖**: T-1C-003（迁移文档）+ Phase 2 子 PR 拆分
- **验收**:
  - migration-plan.md 含每组件迁移策略
  - Phase 2 任务按 3-4 个子 PR 提交：editor tab / monaco 集成 / 文件 binding / dirty 指示
  - 旧组件废弃时间表
- **关联任务**: T-1C-003, T-1C-004

### T-R-009 Monaco 实例池模式优化

- **覆盖风险**: R08 (Monaco 池 "3 上限超出释放" 语义模糊)
- **类型**: 风险缓解
- **复杂度**: 中（Phase 2）
- **依赖**: T-2-012
- **验收**:
  - "state serialize + view destroy" 模式替代"实例池"
  - 序列化往返一致性测试
  - 释放语义明确：保留 buffer（不丢编辑） / 释放 view（释放内存）

### T-R-010 PTY 三层测试方案

- **覆盖风险**: R11 (PTY 跨进程 vitest 无法测试)
- **类型**: 风险缓解
- **复杂度**: 高（Phase 3）
- **依赖**: T-3-008, T-3-009
- **验收**:
  - 第一层：Go PTY 单元测试（不依赖前端）
  - 第二层：Mock xterm.js 单元测试（前端）
  - 第三层：E2E 集成测试（Playwright + 真实 PTY）
  - 测试报告归档
- **关联任务**: T-3-008, T-3-009, T-3-010

### T-R-011 ResizableDrawer 方向改造 + 大项目性能

- **覆盖风险**: R19 (7 分区全渲染) / R25 (ResizableDrawer 水平→垂直)
- **类型**: 风险缓解
- **复杂度**: 中（Phase 1-B + 5）
- **依赖**: T-1B-012 + T-5-008
- **验收**:
  - ResizableDrawer 支持 `direction: "vertical" | "horizontal"`
  - content-visibility 全量应用
  - 大项目性能基线达标
- **关联任务**: T-1B-012, T-5-008

### T-R-012 RightPanel 命名 + 状态指示器

- **覆盖风险**: R20 (RightPanel 命名歧义) / R26 (状态指示器色盲)
- **类型**: 风险缓解
- **复杂度**: 低（Phase 2 + 5）
- **依赖**: T-2-013 + T-5-007
- **验收**:
  - "检查器" → "属性查看器" / "Skills" → "Agent 能力"
  - 状态指示器 颜色之外增加形态区分

### T-R-013 旧测试失效标记

- **覆盖风险**: R27 (52 个测试依赖旧布局)
- **类型**: 风险缓解
- **复杂度**: 低（Phase 1-C + 持续）
- **依赖**: T-1C-004
- **验收**:
  - 旧测试 `// @legacy-layout-fail` 标记
  - `npm run test:legacy` 报告
  - 失败清单归档到 migration-plan.md
- **关联任务**: T-1C-004

### T-R-014 SSE 语义澄清 + fsnotify 优化 + Monaco 主题兼容

- **覆盖风险**: R17 (后台 Controller "暂停" 语义) / R18 (fsnotify debounce 风暴) / R28 (Monaco + OKLCH)
- **类型**: 风险缓解
- **复杂度**: 中（跨 Phase 1-B + 2 + 3）
- **依赖**: T-1B-007（SSE 语义澄清）+ T-2-001（Monaco 主题）+ T-2-003（fsnotify）
- **验收**:
  - SSE 语义明确：跳过 bump() 不触发 UI / goroutine 继续运行
  - fsnotify：路径去重 + 批量合并 + 窗口聚合
  - Monaco + OKLCH 6 套主题兼容性矩阵
- **关联任务**: T-1B-007, T-2-001, T-2-003

---

## §5 任务依赖图

### 5.1 Phase 间依赖（高层）

```
                    ┌─────────────┐
                    │   Intake    │ ✅
                    └──────┬──────┘
                           ▼
                    ┌─────────────┐
                    │  Proposal   │ ✅
                    └──────┬──────┘
                           ▼
                    ┌─────────────┐
                    │    Spec     │ ✅
                    └──────┬──────┘
                           ▼
                    ┌─────────────┐
                    │  Contract   │ ✅
                    └──────┬──────┘
                           ▼
                    ┌─────────────┐
                    │    Plan     │ ⏳ 当前
                    └──────┬──────┘
                           ▼
       ┌───────────────────┼───────────────────┐
       ▼                   ▼                   ▼
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│  Phase 1-A   │    │  Phase 1-B   │    │  Phase 1-C   │
│  契约+骨架    │───▶│  Tab+Store+  │───▶│  收尾+测试    │
│  (5 任务)    │    │  DOM缓存(12)  │    │  (5 任务)    │
└──────────────┘    └──────┬───────┘    └──────┬───────┘
                           │                   │
                           └─────────┬─────────┘
                                     ▼
       ┌───────────────────┬────────────────┬───────────────────┐
       ▼                   ▼                ▼                   ▼
┌──────────────┐    ┌──────────────┐  ┌──────────────┐   ┌──────────────┐
│   Phase 2    │    │   Phase 3    │  │   Phase 4    │   │   Phase 5    │
│  Monaco+文件 │───▶│ 右侧+Agent↔  │─▶│ 底部+协作+   │──▶│ 性能+GC+     │
│  (13 任务)   │    │ Editor(10)   │  │ 键盘(10)     │   │ 视觉验收(8)  │
└──────────────┘    └──────────────┘  └──────────────┘   └──────────────┘
       │                   │                │                   │
       └───────────────────┴────────────────┴───────────────────┘
                                     ▼
                            ┌──────────────┐
                            │    Review    │ 7 维度打分卡 ≥ 4.0
                            └──────┬───────┘
                                   ▼
                            ┌──────────────┐
                            │   Commit     │ detect_changes + ponytail
                            └──────────────┘
```

### 5.2 Phase 1 任务依赖（细粒度）

```
T-1A-001 (contract skeleton)
    ├──▶ T-1A-002 (Go TabKind)  ───┐
    ├──▶ T-1A-003 (useNewLayout)  │
    └──▶ T-1A-004 (Props)         │
                                   ▼
                            T-1A-005 (bindings 拆分)
                                   │
        ┌──────────────────────────┼──────────────────────────┐
        ▼                          ▼                          ▼
T-1B-001 (Go TabKind)      T-1B-008 (layout 扩展)    T-1B-012 (ResizableDrawer 方向)
        │                          │                          │
        ▼                          ▼                          ▼
T-1B-002 (TS TabMeta union) T-1B-003 (panels store)         │
        │                          │                          │
        ▼                          ▼                          │
T-1B-005 (sessionCache)     T-1B-004 (tabs store)          │
        │                          │                          │
        └──────────┬───────────────┘                          │
                   ▼                                          │
            T-1B-006 (useTabDomCache)  ◀─────────────────────┘
                   │
                   ▼
            T-1B-007 (useController 改造)
                   │
                   ▼
            T-1B-009 (App.tsx 分支)
                   │
                   ├──▶ T-1B-010 (TabBar 图标)
                   └──▶ T-1B-011 (TitleBar 骨架)
                           
        ┌──────────────────────────────────────────────────────┐
        ▼                                                      ▼
T-1C-001 (状态机矩阵)                              T-1C-003 (migration 文档)
T-1C-002 (DOM 缓存生存性)                          T-1C-004 (旧测试标记)
        └──────────────────────┬───────────────────────────────┘
                               ▼
                        T-1C-005 (Phase 1 集成测试)
```

### 5.3 关键路径

> **关键路径**: T-1A-001 → T-1A-002 → T-1B-001 → T-1B-002 → T-1B-005 → T-1B-006 → T-1B-007 → T-1B-009 → T-1C-005
>
> **依赖数量**: 8 个连续任务，2 人串行 = 约 11.5 人天（2 周）

```
关键路径上的任务（不可并行）：
  T-1A-001 (1.5d) → T-1A-002 (0.5d) → T-1B-001 (1d) → T-1B-002 (1.5d)
  → T-1B-005 (2.5d) → T-1B-006 (2.5d) → T-1B-007 (2d) → T-1B-009 (1.5d)
  → T-1C-005 (1.5d)
  
  串行小计：14.5d（单人）
  实际工期（2 人并行 + 路径错开）：约 9-10 工作日（2 周）
```

### 5.4 任务间依赖矩阵（节选）

| 任务 | 前置任务 | 后置任务 |
|------|---------|---------|
| T-1A-001 | 无 | T-1A-004, T-1B-002, T-1B-005, T-1B-006, T-1B-007 |
| T-1A-002 | 无 | T-1A-005, T-1B-001 |
| T-1A-003 | 无 | T-1B-009, T-4-005 |
| T-1A-004 | T-1A-001 | T-1B-009, T-1B-011, T-3-005 |
| T-1A-005 | T-1A-002 | T-2-002, T-2-004 |
| T-1B-001 | T-1A-002 | T-1B-002, T-2-003 |
| T-1B-002 | T-1B-001, T-1A-001 | T-1B-005, T-1B-010, T-2-006 |
| T-1B-005 | T-1B-002, T-1B-004 | T-1B-006, T-5-001 |
| T-1B-006 | T-1B-005 | T-1B-007, T-1C-002, T-5-008 |
| T-1B-007 | T-1B-006 | T-1C-001, T-1C-005, T-3-002 |
| T-1B-009 | T-1A-003, T-1B-001~008 | T-1C-003, T-1C-004, T-2-010, T-2-013, T-4-005 |
| T-2-001 | T-1B-009 | T-2-005 |
| T-2-005 | T-2-001, T-2-004 | T-2-009, T-2-012 |
| T-3-008 | T-3-007 | T-3-009, T-3-010 |
| T-5-005 | 全部 Phase 1-4 | 发版门禁 |

---

## §6 验收检查表

> **目的**: 每个 Phase 完成时必过项 — 含契约测试 + 集成测试 + 性能基准
> **铁律**: 任何 🔴 失败项阻塞下一阶段启动

### §6.1 Phase 1-A 验收

```
[ ] T-1A-001: 5 个 contract test 文件就位 + 32 个 it() 骨架
[ ] T-1A-002: tab_types.go + tab_types_test.go 通过
[ ] T-1A-003: useNewLayout hook + 4 场景单测通过
[ ] T-1A-004: 18 个组件 Props 接口导出 + tsc 0 errors
[ ] T-1A-005: bindings/ 3 子目录拆分 + 既有 32 测试 0 修改通过
[ ] 门禁: tsc --noEmit 0 errors
[ ] 门禁: go test ./desktop -run TabKind 0 失败
[ ] 门禁: npm run test 既有 52 个 0 失败
[ ] DRIFT CHECK: contracts/ vs 设计文档一致
```

### §6.2 Phase 1-B 验收

```
[ ] T-1B-001: Go TabKind 扩展 + 既有 tabs_*_test.go 0 修改通过
[ ] T-1B-002: TS TabMeta union + 7 个 RED→GREEN
[ ] T-1B-003: panels store + ISO-01/03 测试通过
[ ] T-1B-004: tabs store + ISO-04 测试通过
[ ] T-1B-005: sessionCache store + 6 个 RED→GREEN
[ ] T-1B-006: useTabDomCache hook + 9 个 RED→GREEN
[ ] T-1B-007: useController 改造 + 6 个 RED→GREEN
[ ] T-1B-008: layout store 扩展 + 既有测试 0 修改
[ ] T-1B-009: App.tsx 分支 + 既有 50+ 测试 0 修改
[ ] T-1B-010: TabBar tabKind 图标 + 3 类型测试
[ ] T-1B-011: TitleBar 骨架 + 单元测试
[ ] T-1B-012: ResizableDrawer 垂直 + 既有 resize-drag.test.ts 0 修改
[ ] 门禁: tsc --noEmit 0 errors
[ ] 门禁: 32 个 contract test 全部通过
[ ] 门禁: 既有 52 个测试 0 失败
[ ] 门禁: 性能基线：热切换 < 16ms / 冷切换 < 50ms
[ ] DRIFT CHECK: 4 Store 无相互 import
[ ] 量化自评: 4 维度（代码质量 / 测试覆盖 / 契约一致 / 影响面）
```

### §6.3 Phase 1-C 验收

```
[ ] T-1C-001: chat-tab 6 态 + editor-tab 7 态转换矩阵全过
[ ] T-1C-002: 6 个 LRU 边界场景全过
[ ] T-1C-003: migration-plan.md 完整（旧→新映射 + 废弃时间表）
[ ] T-1C-004: 旧测试 @legacy-layout-fail 标记 + npm run test:legacy 报告
[ ] T-1C-005: 端到端 5 Tab 切换 + 性能基线达标
[ ] 门禁: tsc --noEmit 0 errors
[ ] 门禁: 38 个 contract test（5+32+1）全部通过
[ ] 门禁: 状态机矩阵无 🔴 失败
[ ] 门禁: DOM 缓存生存性 6 场景无 🔴 失败
[ ] DRIFT CHECK: 设计文档 vs 代码 vs 契约 三方一致
[ ] 阶段状态卡更新: .state-card.md "Plan ✅" → "Code ⏳"
```

### §6.4 Phase 2 验收

```
[ ] T-2-001: Monaco + 6 OKLCH 主题兼容性矩阵（无 🔴 失败）
[ ] T-2-002: 4 filesystem binding + 沙箱 + 既有 bridge 测试 0 修改
[ ] T-2-003: editor_session.go + fsnotify 优化
[ ] T-2-004: 3 editor binding + 单元测试
[ ] T-2-005: MonacoCode.tsx + lazy 加载 + 单元测试
[ ] T-2-006: editorState.ts + reducer 测试
[ ] T-2-007: 双击文件树触发测试
[ ] T-2-008: Ctrl+S 保存 + dirty 指示器
[ ] T-2-009: editor-tab 单元 + 集成测试（覆盖率 > 80%）
[ ] T-2-010: StatusBar 面包屑
[ ] T-2-011: 文件树增强右键菜单
[ ] T-2-012: Monaco 实例池模式（state serialize + view destroy）
[ ] T-2-013: RightPanel 命名修正 + i18n
[ ] 门禁: tsc --noEmit 0 errors
[ ] 门禁: editor-tab 端到端（双击 → 编辑 → 保存）通过
[ ] 门禁: 文件沙箱测试无 🔴 失败
[ ] DRIFT CHECK: TabMeta editor-tab 字段 vs 契约 INV-007
[ ] PR 拆分: Phase 2 任务按 3-4 个子 PR 提交
```

### §6.5 Phase 3 验收

```
[ ] T-3-001: file:changed 事件契约 + Go 广播
[ ] T-3-002: editor-tab 实时响应（dirty 守卫）
[ ] T-3-003: Diff gutter decorations
[ ] T-3-004: DiffActionBar + Accept/Reject
[ ] T-3-005: SkillsPanel + 单元测试
[ ] T-3-006: ContextPanel 嵌入 RightPanel
[ ] T-3-007: PTY 契约
[ ] T-3-008: Go PTY 后端 + 沙箱 + 单元测试
[ ] T-3-009: TerminalTab + xterm.js
[ ] T-3-010: PTY 沙箱隔离（路径遍历/危险命令/资源占用）
[ ] 门禁: tsc --noEmit 0 errors
[ ] 门禁: Agent↔Editor 端到端（Agent 写文件 → editor 实时更新）
[ ] 门禁: PTY 三层测试全过
[ ] 门禁: 沙箱测试无 🔴 失败
[ ] DRIFT CHECK: file:changed 事件结构 vs 契约 C18
```

### §6.6 Phase 4 验收

```
[ ] T-4-001: BottomPanel 容器 + 4 Tab + 折叠
[ ] T-4-002: OutputTab - tool_progress 流
[ ] T-4-003: PipelineTab 复用 WorkspacePanel
[ ] T-4-004: ProblemsTab - 诊断列表
[ ] T-4-005: 渐进式披露 + localStorage 持久化
[ ] T-4-006: TitleBar 模式压缩为 4 个
[ ] T-4-007: Editor → AgentChat 文件引用跳转
[ ] T-4-008: VS Code 键位迁移预设
[ ] T-4-009: 完整 Tab 生命周期 E2E + 视觉报告
[ ] T-4-010: 协作模式评估（实现 / 推迟决策）
[ ] 门禁: tsc --noEmit 0 errors
[ ] 门禁: 完整 Tab 生命周期 E2E 通过
[ ] 门禁: 7 区认知负荷（首启简洁度评估）
[ ] DRIFT CHECK: 视觉原型 vs 实现一致性
```

### §6.7 Phase 5 验收（发版前）

```
[ ] T-5-001: GC 压力监控（>800MB 强制淘汰）
[ ] T-5-002: 内存权重 LRU
[ ] T-5-003: 大型项目（1000+ 文件）性能基线达标
[ ] T-5-004: 会话切换 < 50ms CI 阈值
[ ] T-5-005: 视觉验收 4 状态 × 4 模块 = 16 审查通过
[ ] T-5-006: 无障碍审计（axe-core 0 critical / 0 serious）
[ ] T-5-007: 状态指示器形态区分
[ ] T-5-008: content-visibility 全量
[ ] 门禁: tsc --noEmit 0 errors
[ ] 门禁: 性能基线 5 项全部达标
[ ] 门禁: 视觉验收 0 🔴HIGH 漂移
[ ] 门禁: 无障碍 0 critical / 0 serious
[ ] 门禁: 7 维度量化打分卡 ≥ 4.0（Reviewer 独立验证）
[ ] 门禁: 契约漂移检测 0 严重漂移
[ ] 门禁: 目标对齐 ≥ 90%（vs proposal.md）
[ ] 门禁: gitnexus detect_changes 变更范围符合预期
[ ] 门禁: ponytail 检查无过度工程
[ ] 门禁: 安全扫描无 HIGH（无密钥泄露 / 无 console.log）
[ ] DRIFT CHECK: 视觉原型 vs 实现 vs 契约 三方一致
[ ] 打分卡归档: acceptance-scorecard-20260701.md
```

### §6.8 总体发版门禁

```
[ ] Phase 1-5 全部任务通过
[ ] 7 维度打分卡 ≥ 4.0（单一维度 ≥ 3.0，安全 ≥ 4.0）
[ ] 契约测试 100% 通过（5 个文件 / 32+ 个 it()）
[ ] 性能基线全部达标
[ ] 视觉验收 0 HIGH 漂移
[ ] 无障碍审计通过
[ ] 安全审计通过（路径沙箱 + PTY 沙箱 + 无密钥泄露）
[ ] 目标对齐 ≥ 90%
[ ] gitnexus detect_changes 影响面符合预期
[ ] ponytail 检查：无可删除代码 / 无过度抽象
[ ] 状态卡更新: .state-card.md "Review ✅" → "Commit ⏳"
[ ] 旧测试替换：@legacy-layout-fail 全部清除或显式接受遗留
[ ] 文档同步: docs/modules/ 新增模块文档（如有）
[ ] 用户最终验收签字
```

---

## 附录 A: 与 contracts/ 的引用对照

| Contract ID | 任务 | 验证方式 |
|-------------|------|---------|
| C1 (TabKind enum) | T-1A-002 | tab_types_test.go |
| C2 (WorkspaceTab.TabKind) | T-1B-001 | tabs_*_test.go |
| C3 (TabMeta 扩展) | T-1B-001 | tabs_*_test.go |
| C4 (TabMeta union) | T-1B-002 | tab-types.contract.test.ts |
| C5 (useTabDomCache) | T-1B-006 | dom-cache.contract.test.tsx |
| C6 (SSE 分发) | T-1B-007 | sse-background.contract.test.tsx |
| C7 (4 Store 拆分) | T-1B-003, T-1B-004, T-1B-005, T-1B-008 | store-split.contract.test.ts |
| C8 (useNewLayout) | T-1A-003 | useNewLayout 单元测试 |
| C9-C13 (既有 Wails Binding) | T-1A-005 | 既有 32 个 bridge-* 测试 |
| C14 (OpenEditorTab) | T-2-004 | editorSession_test.go |
| C15 (SaveEditorTab) | T-2-004 | editorSession_test.go |
| C16 (CloseEditorTab) | T-2-004 | editorSession_test.go |
| C17 (file:changed) | T-3-001 | tab_event_sink_test.go |
| C18 (Diff decorations) | T-3-002, T-3-003 | 集成测试 |
| C19 (OpenViewerTab) | T-3-005 | viewer-tab 测试 |
| C20 (PTY 契约) | T-3-007 | pty-contracts.md + 单元测试 |
| C21 (PTY 实现) | T-3-008, T-3-009 | 三层测试 |
| C22 (GC 监控) | T-5-001 | gc-monitor 单元测试 |

## 附录 B: 不变量验证任务

| Invariant ID | 验证任务 | 备注 |
|--------------|---------|------|
| INV-001 (TabKind 合法) | T-1B-002 | 编译期 + 运行时 |
| INV-002 (DOM ≤ 3) | T-1B-006 | dom-cache.contract.test.tsx |
| INV-003 (淘汰仅卸载 DOM) | T-1B-005 | session-cache.contract.test.ts |
| INV-004 (同步 stateRef) | T-1B-007 | sse-background.contract.test.tsx |
| INV-005~008 (SSE) | T-1B-007 | sse-background.contract.test.tsx |
| INV-009~012 (Feature flag) | T-1A-003, T-1B-009 | 集成测试 |
| INV-101~108 (禁止行为) | T-1B-002, T-1B-005, T-1B-007 | 编译期 + 单元测试 |

## 附录 C: 任务时间估算

| Phase | 任务数 | 总人天 | 串行工期 (1 人) | 并行工期 (2 人) |
|-------|--------|--------|----------------|----------------|
| 1-A | 5 | 5.5 | 1.1 周 | 0.6 周 |
| 1-B | 12 | 17.5 | 3.5 周 | 2 周 |
| 1-C | 5 | 6 | 1.2 周 | 0.6 周 |
| 2 | 13 | 16.5 | 3.3 周 | 1.8 周 |
| 3 | 10 | 15 | 3 周 | 1.5 周 |
| 4 | 10 | 12 | 2.4 周 | 1.2 周 |
| 5 | 8 | 11.5 | 2.3 周 | 1.2 周 |
| 风险缓解 | 14 | 0 (跨 Phase) | — | — |
| **总计** | **77** | **84** | **16.8 周** | **~9 周** |

> **估算说明**: 风险缓解任务（T-R-NNN）已并入各 Phase，不重复计算。
> **关键路径**: 约 11.5 人天（Phase 1-A/B/C 关键路径），决定 MVP 最早可发版时间。

## 附录 D: 任务命名空间隔离

> 防止多 implementer 并行开发时的命名冲突

- **Store 文件**: `desktop/frontend/src/store/{layout,panels,tabs,sessionCache}.ts` — 各自独立文件
- **Hook 文件**: `desktop/frontend/src/hooks/{useTabDomCache,useNewLayout}.ts`
- **Wails Bindings**: `desktop/bindings/{terminal,filesystem,git}.go` — 各自独立文件
- **测试文件**: `desktop/frontend/src/__tests__/contracts/*.contract.test.ts(x)` — 5 个文件命名固定
- **集成测试**: `desktop/frontend/src/__tests__/integration/{phase1,editor-flow}.test.tsx`

---

## 附录 E: 与 .state-card.md 的衔接

本 tasks.md 完成后，更新 `.state-card.md`：

```markdown
## 当前状态卡
- 当前阶段: Plan ✅ → Code ⏳
- 工件进度:
  - design.md ✅
  - tab-session-design.md ✅
  - contracts/* ✅
  - meeting-notes/round-1.md ✅
  - prototypes/* ✅
  - tasks.md ✅ (本文件)
  - 契约测试骨架 ⏳ (T-1A-001 进行中)
- 健康度: 🟢 设计就绪 / 🟡 编码未启动
- 下一步: 启动 T-1A-001 → T-1A-005（Phase 1-A）
- 阻塞: 无
```

---

> **下一步**: 本 tasks.md 经用户批准后，进入 Code 阶段。Implementer 启动前必跑 `gitnexus_impact()` 与契约一致性检查（V5 铁律 #1 / #7）。
