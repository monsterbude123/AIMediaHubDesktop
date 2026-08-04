---
layer: fact
---

# 领域模型 — layout-revamp

> **版本**: v1.0　**日期**: 2026-07-01　**作者**: contract-writer
> **目标**: 为 Phase 1-A（Tab 类型系统 + DOM 缓存 + Store 拆分）定义完整的 TypeScript 领域模型和不变量约束。
> **关联文档**: design.md §5, tab-session-design.md §2-5, prototypes/

---

## 1. 领域概览

### 1.1 核心实体关系图

```
┌──────────────────────────────────────────────────────────────────┐
│                        layout-revamp 领域模型                     │
│                                                                  │
│  ┌──────────────┐    1:N    ┌─────────────────┐                 │
│  │  WorkspaceTab ├──────────▶    TabMeta      │                 │
│  │  (Go 后端)    │           │  (Go struct →    │                 │
│  │  + Ctrl      │           │   TS interface)  │                 │
│  │  + Session   │           │  ┌──────────────┐│                 │
│  └──────┬───────┘           │  │ TabKind       ││                 │
│         │                   │  │ "chat"|"editor"││                 │
│         │                   │  │ "viewer"      ││                 │
│         │                   │  └──────────────┘│                 │
│         │                   └────────┬────────┘                 │
│         │                            │                          │
│         ▼                            ▼                          │
│  ┌──────────────────┐    ┌────────────────────────┐            │
│  │  SessionCacheEntry│    │  useController.State   │            │
│  │  (前端 Zustand)   │    │  (前端会话运行时状态)    │            │
│  │  ┌──────────────┐│    │  ┌───────────────────┐ │            │
│  │  │ items: Item[] ││    │  │ items: Item[]     │ │            │
│  │  │ warmLayerState││    │  │ running: bool     │ │            │
│  │  │ composerDraft ││    │  │ hydrating: bool   │ │            │
│  │  │ composerProfile│    │  │ live: LiveStream  │ │            │
│  │  │ lastActiveAt  ││    │  │ ...               │ │            │
│  │  └──────────────┘│    │  └───────────────────┘ │            │
│  └──────────────────┘    └────────────────────────┘            │
│           │                          ▲                          │
│           │            ┌─────────────┴──────────┐               │
│           │            │   4 独立 Zustand Store   │               │
│           │            │  ┌───────────────────┐  │               │
│           │            │  │ layout.ts         │  │               │
│           │            │  │ sessionCache.ts   │◀─┤               │
│           │            │  │ panels.ts         │  │               │
│           │            │  │ tabs.ts           │  │               │
│           │            │  └───────────────────┘  │               │
│           │            └────────────────────────┘               │
│           ▼                                                     │
│  ┌──────────────────┐                                           │
│  │  FeatureFlag      │                                           │
│  │  useNewLayout:    │──▶ 所有新布局组件 + 所有新 Store           │
│  │  boolean          │                                           │
│  └──────────────────┘                                           │
└──────────────────────────────────────────────────────────────────┘
```

### 1.2 关系说明

| 关系 | 来自 | 去向 | 基数 | 说明 |
|------|------|------|------|------|
| TabMeta ↔ WorkspaceTab | Go `tabMeta()` | Go `TabMeta struct` | 1:1 | 后端为每个 WorkspaceTab 投影出 TabMeta 传输到前端 |
| TabMeta ↔ useController.State | 前端 `TabStates` Map | 前端 `State` | 1:1 | 每个活跃 Tab 拥有一个 State 实例（仅 chat-tab 有完整 State） |
| SessionCacheEntry ↔ TabMeta | `sessionCache.ts` | `tabId` | 1:1 | 每个 Tab 跨激活周期缓存其会话数据 |
| SessionCacheEntry → Item[] | `SessionCacheEntry.items` | `useController.State.items` | 复制 | 冷 Tab 从缓存恢复 items[] 后注入 State（不重新 hydration） |
| FeatureFlag → All New Stores | `useNewLayout` | `useSessionCacheStore` 等 | 1:4 | Feature flag 未开启时不初始化新 Store |

---

## 2. Tab 类型系统

### 2.1 TabKind 枚举（Go 后端）

```go
// desktop/tab_types.go (新文件)

type TabKind string

const (
    TabKindChat   TabKind = "chat"
    TabKindEditor TabKind = "editor"
    TabKindViewer TabKind = "viewer"
)

// ValidTabKinds 返回所有合法 Tab 类型
func ValidTabKinds() []TabKind {
    return []TabKind{TabKindChat, TabKindEditor, TabKindViewer}
}

// IsValidTabKind 验证 TabKind 是否合法
func IsValidTabKind(k TabKind) bool {
    switch k {
    case TabKindChat, TabKindEditor, TabKindViewer:
        return true
    default:
        return false
    }
}
```

### 2.2 TabKind 枚举（TypeScript 前端）

```typescript
// desktop/frontend/src/lib/types.ts — 扩展

export type TabKind = "chat" | "editor" | "viewer";

/** 所有合法 TabKind 值（用于运行时验证和遍历） */
export const VALID_TAB_KINDS: readonly TabKind[] = ["chat", "editor", "viewer"] as const;

/** 运行时验证：给定值是否是合法的 TabKind */
export function isValidTabKind(value: string): value is TabKind {
  return (VALID_TAB_KINDS as readonly string[]).includes(value);
}
```

### 2.3 TabMeta discriminated union（TypeScript 前端新增）

> **不变量**: TabMeta 通过 `tabKind` 字段区分类型。前端渲染分支基于 `tabKind` 而非字符串匹配。

```typescript
// desktop/frontend/src/lib/types.ts — 新增（扩展现有 TabMeta）

// ── 共享基础字段（所有 Tab 类型共用） ──
interface TabMetaBase {
  id: string;
  scope: string;
  workspaceRoot: string;
  workspaceName: string;
  workspacePath?: string;
  gitBranch?: string;
  topicId: string;
  topicTitle: string;
  sessionPath?: string;
  readOnly?: boolean;
  projectColor?: string;
  label: string;
  ready: boolean;
  running: boolean;
  pendingPrompt?: boolean;
  backgroundJobs?: number;
  cancelRequested?: boolean;
  cancellable?: boolean;
  mode: Mode;
  collaborationMode?: CollaborationMode;
  toolApprovalMode?: ToolApprovalMode;
  tokenMode?: TokenMode;
  goal?: string;
  goalStatus?: GoalStatus;
  startupErr?: string;
  active: boolean;
  cwd: string;
}

// ── chat-tab: 绑定 WorkspaceTab + Controller，独立 Agent 会话 ──
export interface ChatTab extends TabMetaBase {
  tabKind: "chat";
  /** @deprecated 迁移过渡字段，指向 "chat"。Phase 2 后移除 */
  tabType?: "session" | "file";
}

// ── editor-tab: 绑定 EditorSession，不绑定 Controller ──
export interface EditorTab extends TabMetaBase {
  tabKind: "editor";
  filePath: string;          // 文件绝对路径
  fileLang: string;          // 语言标识（如 "typescript"、"go"）
  fileDirty: boolean;        // 是否有未保存修改
  fileEditor?: "monaco";     // 编辑器类型（Phase 1 只读，Phase 2 Monaco）
}

// ── viewer-tab: 只读预览，不消耗 Agent 资源 ──
export interface ViewerTab extends TabMetaBase {
  tabKind: "viewer";
  viewerType: "diff" | "markdown" | "session";  // 预览类型
  viewerData: string;        // 预览数据标识/key（文件路径或 session ID）
}

// ── discriminated union ──
export type TabMeta = ChatTab | EditorTab | ViewerTab;
```

### 2.4 Go 后端 TabMeta 扩展

> **不变量**: Go TabMeta struct 新增 `TabKind` 字段，向后兼容：缺失时默认为 `"chat"`。

```go
// desktop/tabs.go — 扩展第 1053-1081 行
type TabMeta struct {
    // ... 既有字段（ID → Cwd）保持不变 ...

    // V5.2 NEW: Tab 类型区分
    TabKind TabKind `json:"tabKind"` // "chat" | "editor" | "viewer"，缺失时按 "chat" 处理

    // V5.2 NEW: editor-tab 专用字段
    FilePath   string `json:"filePath,omitempty"`
    FileLang   string `json:"fileLang,omitempty"`
    FileDirty  bool   `json:"fileDirty,omitempty"`
    FileEditor string `json:"fileEditor,omitempty"` // "monaco"

    // V5.2 NEW: viewer-tab 专用字段
    ViewerType string `json:"viewerType,omitempty"` // "diff" | "markdown" | "session"
    ViewerData string `json:"viewerData,omitempty"`
}
```

### 2.5 Tab 类型系统不变量

| # | 不变量 | 类型 | 验证方式 |
|---|--------|------|---------|
| T1 | 所有 Tab 必须具有合法的 `tabKind` 值 | MUST | 前后端 `IsValidTabKind()` 校验 |
| T2 | `chat-tab` 必须绑定 `Ctrl != nil` | MUST | Go `WorkspaceTab.Ctrl` 非空断言 |
| T3 | `editor-tab` / `viewer-tab` 不可绑定 `Ctrl` | MUST | Go 创建时 `Ctrl = nil` |
| T4 | 仅 `editor-tab` 可具有 `filePath` / `fileLang` / `fileDirty` | MUST | TypeScript discriminated union 保证 |
| T5 | 仅 `viewer-tab` 可具有 `viewerType` / `viewerData` | MUST | TypeScript discriminated union 保证 |
| T6 | 缺失 `tabKind` 的旧数据降级为 `"chat"` | MUST | 前端 `isValidTabKind()` 返回 false 时 fallback |
| T7 | `TabMeta` 的 `tabType` 字段标记为 deprecated，迁移过渡期保留 | SHALL | Phase 2 后移除 |

### 2.6 与现有代码的关系

| 现有代码 | 改动 | 说明 |
|---------|------|------|
| `desktop/tabs.go` WorkspaceTab struct | +`TabKind` 字段 | 新增类型区分，chat-tab 复用现有 Ctrl 绑定 |
| `desktop/tabs.go` TabMeta struct | +5 字段 (`TabKind` + editor/viewer 专用) | 向后兼容：omitempty 确保旧客户端不报错 |
| `desktop/tabs.go` `tabMeta()` method | 扩展构造逻辑 | 从 WorkspaceTab 投影 TabKind + editor/viewer 字段 |
| `frontend/src/lib/types.ts` TabMeta interface | 重构为 discriminated union | 旧 `tabType` 保留但 deprecated |
| `frontend/src/components/TabBar.tsx` | 按 `tabKind` 渲染图标 | chat=💬, editor=📄, viewer=👁 |
| `frontend/src/App.tsx` activeTab 选择器 | 重构渲染分支 | 按 `tabKind` 选择 Transcript vs Editor vs Viewer |

---

## 3. SessionCache — 会话缓存

### 3.1 SessionCacheEntry 类型

```typescript
// desktop/frontend/src/store/sessionCache.ts — 新增

import type { Item, WarmLayerState, ComposerProfile } from "../lib/types";

/**
 * SessionCacheEntry — 单个 Tab 的缓存快照
 *
 * 用途：跨激活周期保留会话数据，使得 Tab 切换时不需重新 hydration。
 * 生命周期：首次 Tab 加载时创建，Tab 关闭时删除。
 */
export interface SessionCacheEntry {
  /** 对话流 Item[] — 冷 Tab 从缓存读取后注入 useController State */
  items: Item[];

  /** Warm 层状态 — 展开的 thinking、冷区页码等 */
  warmLayerState: WarmLayerState;

  /** Composer 输入草稿 — 与 Tab 绑定而非与 React state 绑定 */
  composerDraft: string;

  /** Composer 配置 — collaborationMode / toolApprovalMode / tokenMode / goal */
  composerProfile: ComposerProfile;

  /** 最后活跃时间戳 (Date.now()) — 用于 LRU 淘汰排序 */
  lastActiveAt: number;
}
```

### 3.2 SessionCacheState — Zustand Store

```typescript
// desktop/frontend/src/store/sessionCache.ts — 新增

export interface SessionCacheState {
  /** Tab ID → SessionCacheEntry 映射 */
  entries: Map<string, SessionCacheEntry>;

  /** 当前活跃 Tab ID */
  activeSessionId: string | null;

  /** DOM 缓存硬上限：最多保留 3 个 Tab 的完整 DOM（1 active + 2 background） */
  maxDomTabs: number; // 固定值 3

  /** items[] 数据缓存无硬上限（受 GC 监控兜底） */
  maxCachedTabs: number; // 默认 Infinity

  // ── Actions ──

  /** 记录 Tab 访问时间，触发 LRU 淘汰检查 */
  activateSession: (tabId: string) => void;

  /** 获取或创建 SessionCacheEntry */
  getOrCreateEntry: (tabId: string) => SessionCacheEntry;

  /** 更新 entry 中指定字段 */
  updateEntry: (tabId: string, patch: Partial<SessionCacheEntry>) => void;

  /** 移除 entry（Tab 关闭时调用） */
  removeEntry: (tabId: string) => void;

  /** 检查是否需要卸载 DOM（超出 maxDomTabs 上限） */
  evictDomIfNeeded: () => string | null; // 返回需卸载的 tabId，无则 null
}
```

### 3.3 LRU 淘汰不变量

```typescript
// 淘汰算法伪代码（实现在 sessionCache.ts 的 evictDomIfNeeded action 中）

/**
 * LRU 淘汰规则：
 *   1. 活跃 Tab (activeSessionId) 永不淘汰
 *   2. 统计 display:block + display:none 的 Tab 数（即保留完整 DOM 的 Tab）
 *   3. 超出 maxDomTabs(3) → 淘汰最久未访问的后台 Tab（lastActiveAt 最小）
 *   4. 淘汰 = 卸载 DOM（display:none div 移除），但 items[] / TabMeta / SessionCacheEntry 保留
 *
 * 触发时机：
 *   - Tab 切换时 (activateSession)
 *   - 新 Tab 打开时 (openTopicTab)
 *   - GC 压力监控阈值触发时 (>800MB)
 */

const MAX_DOM_TABS = 3;  // 1 active + 2 background
```

### 3.4 会话缓存不变量

| # | 不变量 | 类型 | 验证方式 |
|---|--------|------|---------|
| C1 | 任意时刻完整 DOM 的 Tab 数 ≤ `maxDomTabs`(3) | MUST | activateSession 后触发 evictDomIfNeeded |
| C2 | `activeSessionId` 指向的 Tab 永不淘汰 DOM | MUST | LRU 淘汰排序排除 activeSessionId |
| C3 | 淘汰仅卸载 DOM，不可删除 `SessionCacheEntry` | MUST | evictDomIfNeeded 返回 tabId 后仅移除 React 节点 |
| C4 | `SessionCacheEntry.items[]` 与 `useController.State.items` 在 Tab 挂载期间保持同步 | MUST | 后台 SSE dispatchTo 更新 stateRef 后 → 同步到 entry |
| C5 | `composerDraft` 写入 SessionCacheEntry，不可写入 React state | MUST | Composer onChange → updateEntry(tabId, { composerDraft }) |
| C6 | 新 Tab 首次访问时 `getOrCreateEntry` 创建空 entry（items=[]） | MUST | 首次加载后 hydration 填充 items[] |
| C7 | Tab 关闭时 `removeEntry` 删除缓存，释放内存 | MUST | 前端 CloseTab handler 调用 removeEntry |

### 3.5 与现有代码的关系

| 现有代码 | 改动 | 说明 |
|---------|------|------|
| `useController.ts` `switchTab()` | 新增 `sessionCache.activateSession(tabId)` 调用 | Tab 切换时更新 LRU 时间戳 + 触发淘汰 |
| `useController.ts` `loadSessionDataForTab()` | 新增从 cache 读取 items[] 快速路径 | 命中缓存的 Tab 跳过 Phase 1 hydration |
| `useController.ts` `bump()` | 不变 | 后台 Tab dispatchTo 更新 stateRef 但不触发 bump() |
| `App.tsx` TabContentPanel | 改造 `display:none` 方案 | 最多 3 个 Tab 保留 DOM，其余卸载 |
| `Composer.tsx` onChange | 改为写入 sessionCache | 草稿持久化到 SessionCacheEntry |

---

## 4. Store 拆分 — 4 个独立 Zustand Store

### 4.1 架构总览

```
┌─────────────────────────────────────────────────────────────────┐
│                     Zustand Store 拆分图                          │
│                                                                 │
│  ┌──────────────────┐  ┌──────────────────┐                    │
│  │ layout.ts (保持)  │  │ sessionCache.ts  │                    │
│  │ ──────────────────│  │ (新增)            │                    │
│  │ sidebarWidth      │  │ entries: Map     │                    │
│  │ rightPanelWidth   │  │ activeSessionId  │                    │
│  │ bottomPanelHeight │  │ maxDomTabs: 3    │                    │
│  │ sidebarCollapsed  │  │ LRU 淘汰逻辑      │                    │
│  └──────────────────┘  └──────────────────┘                    │
│                                                                 │
│  ┌──────────────────┐  ┌──────────────────┐                    │
│  │ panels.ts (新增)   │  │ tabs.ts (新增)    │                    │
│  │ ──────────────────│  │ ──────────────────│                    │
│  │ bottomPanelOpen   │  │ editorOpenFiles   │                    │
│  │ bottomPanelActiveTab│ │ editorActiveFile  │                    │
│  │ rightPanelActiveTab│  │ editorFileContents│                    │
│  │ titleBarActiveMode │  │                    │                    │
│  └──────────────────┘  └──────────────────┘                    │
│                                                                 │
│  🚫 订阅隔离: 各 Store 的 selector 只用各自 state 的 slice       │
│  🚫 循环依赖: 四个 Store 之间无相互引用                           │
│  ✅ Feature flag: useNewLayout === false → 不初始化新 Store      │
└─────────────────────────────────────────────────────────────────┘
```

### 4.2 store/layout.ts — 纯几何状态（保持现状）

```typescript
// desktop/frontend/src/store/layout.ts — 保持不变，仅扩展字段

export type LayoutState = {
  // ── 现有字段（不变） ──
  sidebarCollapsed: boolean;
  sidebarWidth: number;
  rightDockTreeWidth: number;
  rightDockPreviewWidth: number;
  workspacePanelOpen: boolean;
  workspacePanelMaximized: boolean;
  workspacePreviewActive: boolean;
  rightDockMode: RightDockMode;

  // ── V5.2 NEW: 新布局几何字段 ──
  /** 右侧面板宽度 (px)。新增布局中默认 260，旧布局不使用。 */
  newRightPanelWidth: number;
  /** 底部面板高度 (px)。0 表示折叠。新增布局中使用，旧布局不使用。 */
  newBottomPanelHeight: number;
  /** TaskPanel 宽度 (px)。新增布局中默认 260，旧布局中使用 sidebarWidth。 */
  newTaskPanelWidth: number;

  // ── Setters（现有风格） ──
  setSidebarCollapsed: (collapsed: boolean) => void;
  setSidebarWidth: (width: number) => void;
  setRightDockTreeWidth: (width: number) => void;
  setRightDockPreviewWidth: (width: number) => void;
  setWorkspacePanelOpen: Dispatch<SetStateAction<boolean>>;
  setWorkspacePanelMaximized: Dispatch<SetStateAction<boolean>>;
  setWorkspacePreviewActive: Dispatch<SetStateAction<boolean>>;
  setRightDockMode: Dispatch<SetStateAction<RightDockMode>>;
  // V5.2 NEW setters
  setNewRightPanelWidth: (width: number) => void;
  setNewBottomPanelHeight: (height: number) => void;
  setNewTaskPanelWidth: (width: number) => void;
};

/** 默认宽度常量（新布局） */
export const NEW_RIGHT_PANEL_DEFAULT_WIDTH = 260;
export const NEW_TASK_PANEL_DEFAULT_WIDTH = 260;
export const NEW_BOTTOM_PANEL_DEFAULT_HEIGHT = 200;
```

**职责边界**:
- 仅负责像素级几何状态（宽高 + 折叠标记）
- 不负责面板内激活 Tab 的语义状态 → 移入 `panels.ts`
- 不负责会话数据 → 移入 `sessionCache.ts`
- 现有 setter 风格保持不变（直接值 setter + `Dispatch<SetStateAction<T>>`）
- 新字段以 `new` 前缀命名以区分新旧布局

### 4.3 store/panels.ts — 面板展开/折叠/Tab 切换（新增）

```typescript
// desktop/frontend/src/store/panels.ts — 新增

import type { Dispatch, SetStateAction } from "react";
import { create } from "zustand";
import { applySetState } from "./setState";

// ── Panel Tab 枚举 ──

export type BottomPanelTab = "output" | "terminal" | "pipeline" | "problems";

export type RightPanelTab = "files" | "inspector" | "skills";

export type TitleBarMode =
  | "follow"    // 实时跟随（默认）
  | "agent"     // 智能体管理
  | "editor"    // 纯编辑器模式
  | "text"      // 纯文本编辑
  | "docs"      // 文档浏览器
  | "settings"  // 设置面板
  | "terminal"; // 内置终端

// ── State ──

export type PanelsState = {
  /** 底部面板是否展开 */
  bottomPanelOpen: boolean;

  /** 底部面板当前激活的 Tab */
  bottomPanelActiveTab: BottomPanelTab;

  /** 右侧面板当前激活的 Tab */
  rightPanelActiveTab: RightPanelTab;

  /** TitleBar 当前激活的模式 */
  titleBarActiveMode: TitleBarMode;

  // ── Setters ──
  setBottomPanelOpen: Dispatch<SetStateAction<boolean>>;
  setBottomPanelActiveTab: (tab: BottomPanelTab) => void;
  setRightPanelActiveTab: (tab: RightPanelTab) => void;
  setTitleBarActiveMode: (mode: TitleBarMode) => void;
};

export const usePanelsStore = create<PanelsState>((set) => ({
  bottomPanelOpen: false,
  bottomPanelActiveTab: "output",
  rightPanelActiveTab: "files",
  titleBarActiveMode: "follow",
  setBottomPanelOpen: (update) =>
    set((s) => ({ bottomPanelOpen: applySetState(s.bottomPanelOpen, update) })),
  setBottomPanelActiveTab: (tab) => set({ bottomPanelActiveTab: tab }),
  setRightPanelActiveTab: (tab) => set({ rightPanelActiveTab: tab }),
  setTitleBarActiveMode: (mode) => set({ titleBarActiveMode: mode }),
}));
```

**职责边界**:
- 仅负责面板可见性 + Tab 选择状态
- 不负责面板内部数据（如文件列表 → 现有 ProjectTree 组件自行管理）
- `titleBarActiveMode` 决定中心区域渲染哪个主视图
- `bottomPanelOpen === false` 时底部面板高度为 0（折叠状态持久化到 localStorage）

### 4.4 store/tabs.ts — 编辑器文件管理（新增）

```typescript
// desktop/frontend/src/store/tabs.ts — 新增

import type { Dispatch, SetStateAction } from "react";
import { create } from "zustand";
import { applySetState } from "./setState";

export type TabsState = {
  /** 编辑器已打开文件路径列表（按 Tab 顺序） */
  editorOpenFiles: string[];

  /** 编辑器当前激活的文件路径 */
  editorActiveFile: string | null;

  /** 文件内容缓存: filePath → content */
  editorFileContents: Map<string, string>;

  /** 文件未保存标记: filePath → dirty */
  editorFileDirty: Map<string, boolean>;

  // ── Setters ──
  setEditorOpenFiles: Dispatch<SetStateAction<string[]>>;
  setEditorActiveFile: Dispatch<SetStateAction<string | null>>;
  setEditorFileContent: (filePath: string, content: string) => void;
  setEditorFileDirty: (filePath: string, dirty: boolean) => void;
  removeEditorFile: (filePath: string) => void;
};

export const useTabsStore = create<TabsState>((set) => ({
  editorOpenFiles: [],
  editorActiveFile: null,
  editorFileContents: new Map(),
  editorFileDirty: new Map(),
  setEditorOpenFiles: (update) =>
    set((s) => ({ editorOpenFiles: applySetState(s.editorOpenFiles, update) })),
  setEditorActiveFile: (update) =>
    set((s) => ({ editorActiveFile: applySetState(s.editorActiveFile, update) })),
  setEditorFileContent: (filePath, content) =>
    set((s) => {
      const contents = new Map(s.editorFileContents);
      contents.set(filePath, content);
      return { editorFileContents: contents };
    }),
  setEditorFileDirty: (filePath, dirty) =>
    set((s) => {
      const dirt = new Map(s.editorFileDirty);
      dirt.set(filePath, dirty);
      return { editorFileDirty: dirt };
    }),
  removeEditorFile: (filePath) =>
    set((s) => {
      const contents = new Map(s.editorFileContents);
      contents.delete(filePath);
      const dirt = new Map(s.editorFileDirty);
      dirt.delete(filePath);
      const files = s.editorOpenFiles.filter((f) => f !== filePath);
      const active =
        s.editorActiveFile === filePath
          ? files.length > 0
            ? files[files.length - 1]
            : null
          : s.editorActiveFile;
      return {
        editorOpenFiles: files,
        editorActiveFile: active,
        editorFileContents: contents,
        editorFileDirty: dirt,
      };
    }),
}));
```

**职责边界**:
- 仅负责编辑器文件管理（打开/关闭/内容/脏状态）
- 不负责 chat-tab 的会话状态 → `useController` 管理
- 不负责 viewer-tab 的预览内容 → ViewerPanel 组件内 useState
- `editorFileContents` 与后端 `app.ReadFile(path)` 通过 Wails bridge 同步
- 关闭文件时自动释放内容缓存

### 4.5 Store 订阅隔离不变量

| # | 不变量 | 类型 | 验证方式 |
|---|--------|------|---------|
| S1 | 四个 Store 之间无相互引用（无循环依赖） | MUST | import 检查：各 store 文件不 import 其他 store |
| S2 | 组件仅订阅所需 Store（精确选择器），不可全量订阅 | MUST | `useLayoutStore(s => s.sidebarWidth)` 而非 `useLayoutStore()` |
| S3 | `layout.ts` 几何状态变更不可触发 `sessionCache.ts` 订阅者重渲染 | MUST | 两个独立的 Zustand store 实例 |
| S4 | `tabs.ts` 编辑器文件变更不可触发 `panels.ts` 订阅者重渲染 | MUST | 两个独立的 Zustand store 实例 |
| S5 | 新布局 Store 仅在 `useNewLayout === true` 时初始化和写入 | MUST | Feature flag 检查在 store 创建时 + setter 调用前 |
| S6 | `sessionCache.ts` 的 Map 操作必须不可变（创建新 Map 实例触发 Zustand 重渲染） | MUST | `new Map(prev)` 模式（同 `tabs.ts` 中 `editorFileContents` 做法） |
| S7 | 旧布局路径不创建新 Store 实例，避免内存浪费 | MUST | lazy initialization：首次 `useNewLayout === true` 时创建 |

---

## 5. 后台 SSE 事件处理模型 — dispatchTo / bump 双层分发

### 5.1 事件分发架构

```
┌──────────────────────────────────────────────────────────────────────┐
│                    Go Backend → Wails Bridge                          │
│                                                                      │
│  tabEventSink.Emit(e)                                                │
│    └→ toWireTab(e, tabID)                                            │
│       └→ EventsEmit("agent:event", wireEvent)                        │
│                                                                      │
├──────────────────────────────────────────────────────────────────────┤
│                    Frontend onEvent handler                           │
│                                                                      │
│  onEvent((e) => {                                                     │
│      const targetTabId = e.tabId || activeTabIdRef.current;          │
│                                                                      │
│      // 第 1 层：dispatchTo — 总是更新 stateRef（数据不丢失）          │
│      dispatchTo(targetTabId, action);  // 写入 statesRef Map          │
│                                                                      │
│      // 第 2 层：bump — 仅活跃 Tab 触发 React 重渲染                  │
│      if (targetTabId === activeTabIdRef.current) {                   │
│          bump();  // 触发 React setState → 重渲染 Transcript         │
│      }                                                                │
│      // 后台 Tab: stateRef 已更新，切回时从 ref 读取                   │
│  })                                                                   │
└──────────────────────────────────────────────────────────────────────┘
```

### 5.2 三层 Tab DOM 状态下的 SSE 处理

| Tab 状态 | DOM | dispatchTo | bump() | 数据路径 |
|----------|-----|------------|--------|---------|
| **活跃 (1个)** | display:block | ✅ 写入 stateRef | ✅ 触发 React 重渲染 | stateRef → bump() → Transcript 实时更新 |
| **后台 (最多2个)** | display:none | ✅ 写入 stateRef | ❌ 不触发 | stateRef → 切回时从 Map 读取 → 一次性重渲染 |
| **冷 (其余)** | DOM 已卸载 | ✅ 写入 stateRef | ❌ 不触发 | stateRef → 切回时 items[] 从缓存重建 DOM |

### 5.3 dispatchTo / bump 类型定义

```typescript
// desktop/frontend/src/lib/useController.ts — 现有代码（不变）

/**
 * dispatchTo — 将 action 写入指定 Tab 的 statesRef Map
 * - 总是执行，无论 Tab 是否活跃
 * - 保证所有后台 Tab 的数据在内存中保持最新
 */
type DispatchTo = (tabId: string, action: Action) => void;

/**
 * bump — 触发 React setState 强制重渲染当前活跃 Tab
 * - 仅在 targetTabId === activeTabId 时调用
 * - 实现：seq++ → setState({ seq }) → 触发 Transcript 重渲染
 */
type Bump = () => void;
```

### 5.4 后台 SSE 事件处理不变量

| # | 不变量 | 类型 | 验证方式 |
|---|--------|------|---------|
| E1 | `dispatchTo` 必须总是执行，无论 Tab 是否活跃 | MUST | 在 `onEvent` 中 `dispatchTo` 在 `bump()` 之前调用 |
| E2 | `bump()` 仅在 `targetTabId === activeTabIdRef.current` 时调用 | MUST | `if` 分支守卫 |
| E3 | 后台 Tab 的 `stateRef` 在 `activeTabIdRef` 切换后保持最新 | MUST | 切回时直接读取 statesRef.get(tabId) 不触发 hydrate |
| E4 | 冷 Tab 的 `stateRef` 同样保持最新（即使 DOM 已卸载） | MUST | 冷 Tab 仅卸载 DOM 不删除 statesRef entry |
| E5 | `dispatchTo` 写入的 action 必须幂等 — 重复写入不应导致数据错误 | MUST | Action reducer 设计为纯函数 |
| E6 | 关闭 Tab 时 `statesRef.delete(tabId)` 释放内存 | MUST | CloseTab handler 调用清理 |

---

## 6. Feature Flag — useNewLayout

### 6.1 类型定义

```typescript
// desktop/frontend/src/store/layout.ts — 或独立 featureFlags.ts

/**
 * useNewLayout — 隔离新旧布局代码路径
 *
 * - false（默认）：走现有 App.tsx 布局 → 现有 Store 不变
 * - true：走新布局组件树 → 启用新 Store (sessionCache / panels / tabs)
 *
 * 切换方式：开发阶段通过 localStorage 或 URL query param 控制
 * 正式发布：通过设置面板 → 写 localStorage → 重启生效
 */

const FEATURE_FLAG_KEY = "reasonix.feature.useNewLayout";

export function loadUseNewLayout(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(FEATURE_FLAG_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveUseNewLayout(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FEATURE_FLAG_KEY, enabled ? "1" : "0");
  } catch {
    /* ignore */
  }
}
```

### 6.2 渲染分支不变量

```typescript
// 伪代码：App.tsx 中的使用方式

function App() {
  const useNewLayout = loadUseNewLayout();

  if (useNewLayout) {
    // 新布局：初始化 sessionCache / panels / tabs store
    return <NewLayoutApp />;
  } else {
    // 旧布局：保持现有代码路径不变
    return <LegacyLayoutApp />;
  }
}
```

### 6.3 Feature Flag 不变量

| # | 不变量 | 类型 | 验证方式 |
|---|--------|------|---------|
| F1 | `useNewLayout === false` 时零开销 — 不创建新 Store、不渲染新组件 | MUST | lazy 导入 + 条件渲染 |
| F2 | `useNewLayout === true` 时不渲染旧布局组件 | MUST | 条件渲染分支互斥 |
| F3 | Feature flag 切换需重启（不允许运行时动态切换） | MUST | 应用启动时读取一次，不监听变化 |
| F4 | Feature flag 值持久化到 localStorage | MUST | `saveUseNewLayout()` 写入 |
| F5 | 新旧布局共享相同的 Wails bridge API + useController 实例 | MUST | 两边都使用相同的 `app.*` 绑定 |
| F6 | 新旧布局的 `TabMeta` 序列化格式一致（后端不变） | MUST | Go `TabMeta` struct 向后兼容 |

---

## 7. 不变量汇总

### 7.1 MUST（强制不变量）

| ID | 不变量 | 违规后果 |
|----|--------|---------|
| INV-001 | Tab 类型系统：所有 Tab 必须有合法 `tabKind`，缺失降级为 `"chat"` | 渲染错误，TabBar 图标异常 |
| INV-002 | SessionCache：完整 DOM Tab 数 ≤ 3（1 active + 2 background） | 内存泄漏，切换延迟增加 |
| INV-003 | SessionCache：淘汰仅卸载 DOM，不可删除 `SessionCacheEntry` | 冷 Tab 数据丢失，切回时必须重新 hydration |
| INV-004 | SSE 分发：`dispatchTo` 总是执行，`bump()` 仅活跃 Tab | 后台 Tab 数据丢失或过度渲染 |
| INV-005 | Store 隔离：4 个 Store 无相互引用，无循环依赖 | 订阅者意外重渲染 |
| INV-006 | Feature flag：`false` 时不初始化新 Store | 内存浪费，旧布局性能下降 |
| INV-007 | 编辑器 Tab：仅 `editor-tab` 有 `filePath`/`fileLang`/`fileDirty` | TypeScript 类型安全检查保证 |
| INV-008 | 预览器 Tab：仅 `viewer-tab` 有 `viewerType`/`viewerData` | TypeScript 类型安全检查保证 |
| INV-009 | LRU 淘汰：`activeSessionId` 指向的 Tab 永不淘汰 | 用户可以一直使用活跃 Tab |
| INV-010 | 冷 Tab 恢复：从 `SessionCacheEntry.items[]` 重建 DOM，约 ~50ms | 冷 Tab 切换延迟可接受 |

### 7.2 SHALL NOT（禁止行为）

| ID | 禁止行为 | 原因 |
|----|---------|------|
| INV-101 | 不得在 `useNewLayout === false` 时访问 `useSessionCacheStore` | 避免 undefined store 错误 |
| INV-102 | `sessionCache.ts` 不可直接修改 `useController` 的 statesRef | 数据流单向：useController → dispatchTo → stateRef → sessionCache.updateEntry |
| INV-103 | `tabs.ts` 不可存储 chat-tab 或 viewer-tab 的数据 | 职责边界清晰：tabs.ts 只管编辑器 |
| INV-104 | `panels.ts` 不可存储几何尺寸（宽高） | 几何状态属于 `layout.ts` |
| INV-105 | 不得跨 Store 订阅（如 panels 组件订阅 tabs state） | 破坏订阅隔离 |
| INV-106 | 不得在后台 Tab 的 SSE handler 中调用 `bump()` | 浪费后台 Tab 的 React 渲染 |
| INV-107 | 不得在冷 Tab 上保留 DOM（display:none 也不行） | 超出 maxDomTabs 上限 → 内存压力 |
| INV-108 | 不得在 `display:none` 的 Tab 中使用 `requestAnimationFrame` 动画循环 | 后台 Tab 零渲染开销 |

---

## 附录 A: 类型依赖图

```
TabMeta (discriminated union)
  ├── ChatTab
  │     └── tabKind: "chat"
  ├── EditorTab
  │     ├── tabKind: "editor"
  │     └── 与 store/tabs.ts 的 EditorState 关联
  └── ViewerTab
        ├── tabKind: "viewer"
        └── 与 ViewerPanel 组件内 useState 关联

SessionCacheEntry
  ├── items: Item[]                     ← 来自 useController.State.items
  ├── warmLayerState: WarmLayerState    ← 来自 transcriptGrouping.ts
  ├── composerDraft: string             ← 来自 Composer.tsx
  ├── composerProfile: ComposerProfile  ← 来自 composerProfile.ts
  └── lastActiveAt: number              ← 内部分配

PanelsState
  ├── bottomPanelOpen: boolean          ← 与 layout.ts newBottomPanelHeight 配合
  ├── bottomPanelActiveTab: BottomPanelTab
  ├── rightPanelActiveTab: RightPanelTab
  └── titleBarActiveMode: TitleBarMode

TabsState
  ├── editorOpenFiles: string[]         ← 文件 Tab 排序
  ├── editorActiveFile: string | null   ← 当前聚焦
  ├── editorFileContents: Map<string,string>  ← 内容缓存
  └── editorFileDirty: Map<string,boolean>    ← 未保存标记
```

## 附录 B: 关键文件路径索引

| 文件 | 状态 | 说明 |
|------|------|------|
| `desktop/tabs.go` `TabMeta struct` | 扩展 | 新增 `TabKind` + editor/viewer 专用字段 |
| `desktop/tab_types.go` | **新建** | Go TabKind 枚举 + 验证函数 |
| `desktop/editor_session.go` | **新建** | editorSession 结构体（Phase 2） |
| `frontend/src/lib/types.ts` `TabMeta` | 重构 | discriminated union：ChatTab \| EditorTab \| ViewerTab |
| `frontend/src/store/layout.ts` | 扩展 | 新增 `newRightPanelWidth` / `newBottomPanelHeight` / `newTaskPanelWidth` |
| `frontend/src/store/sessionCache.ts` | **新建** | SessionCacheState + SessionCacheEntry + LRU 淘汰 |
| `frontend/src/store/panels.ts` | **新建** | PanelsState：面板展开/折叠/Tab 切换 |
| `frontend/src/store/tabs.ts` | **新建** | TabsState：编辑器文件管理 |
| `frontend/src/lib/useController.ts` | 轻度修改 | 后台 SSE 不触发 bump()；新增 sessionCache 集成 |
| `frontend/src/App.tsx` | 中度修改 | Feature flag 渲染分支；display:none Tab 缓存 |
