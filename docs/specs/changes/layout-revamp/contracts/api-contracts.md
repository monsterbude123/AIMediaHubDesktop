---
layer: fact
---

# API 契约文档 — layout-revamp Phase 1-A

> **版本**: v1.0  
> **日期**: 2026-07-01  
> **变更**: layout-revamp / Phase 1-A — Tab 类型系统 + DOM 缓存 + Store 拆分 + Feature Flag  
> **状态**: Draft  
> **依赖**: 圆桌会议 Round 1 决议 1–6  

---

## 1. 契约概览

### 1.1 接口清单

| # | 接口 / 行为 | 类型 | 变更类型 | 备注 |
|---|------------|------|---------|------|
| C1 | `TabKind` 枚举定义 | 类型契约 | **新增** | `"chat"` / `"editor"` / `"viewer"` |
| C2 | `WorkspaceTab.TabKind` 字段 | Go 结构体 | **新增** | 默认值 `"chat"`，向后兼容 |
| C3 | `TabMeta` 扩展字段 | Go → 前端序列化 | **改造** | 新增 `tabKind` + 可选字段组 |
| C4 | `TabMeta` discriminated union | TypeScript 类型 | **新增** | `ChatTabMeta \| EditorTabMeta \| ViewerTabMeta` |
| C5 | `useTabDomCache` hook | 前端组件契约 | **新增** | DOM 缓存策略 |
| C6 | 后台 SSE 事件处理 | 前端状态更新 | **改造** | dispatchTo 不区分活跃/后台；bump() 仅活跃 Tab |
| C7 | 4 Store 拆分 | 前端状态管理 | **新增** | layout / sessionCache / panels / tabs |
| C8 | `useNewLayout` Feature Flag | 前端渲染分支 | **新增** | 新旧布局互斥 |
| C9 | `app.GetTabs()` | Wails Binding | **不变** | 返回的 TabMeta 含新增字段 |
| C10 | `app.SetActiveTab()` | Wails Binding | **不变** | 行为不变 |
| C11 | `app.OpenTopic()` | Wails Binding | **不变** | 行为不变 |
| C12 | `app.CloseTab()` | Wails Binding | **不变** | detach 逻辑不变 |
| C13 | `onEvent("agent:event")` | Wails Events | **不变** | 事件结构不变 |

**Phase 1-A 无新增 Wails Binding**。所有后端 RPC 接口保持现有签名。后端仅扩展 `WorkspaceTab` 和 `TabMeta` 数据结构。

### 1.2 变更类型图例

| 标记 | 含义 |
|------|------|
| **新增** | Phase 1-A 引入的全新接口/行为 |
| **改造** | 对现有接口/行为的扩展或修改 |
| **不变** | 现有接口/行为保持不变 |

---

## 2. Tab 类型系统契约

### 2.1 TabKind 枚举

**契约 C1** — Go 端定义：

```go
// desktop/tab_types.go (新文件)
type TabKind string

const (
    TabKindChat   TabKind = "chat"   // Agent 对话 Tab（现有行为）
    TabKindEditor TabKind = "editor" // 代码编辑器 Tab（Phase 2）
    TabKindViewer TabKind = "viewer" // 只读预览 Tab（Phase 4）
)
```

**契约 C1** — TypeScript 端定义：

```typescript
// desktop/frontend/src/lib/types.ts
export type TabKind = "chat" | "editor" | "viewer";
```

**约束**:

- MUST: TabKind 枚举值 SHALL NOT 在运行时动态扩展。新增值需走 `ADDITIVE` 契约变更流程。
- MUST: `"chat"` 是默认值，所有现存的 WorkspaceTab 在加载时 TabKind 为空字符串时 SHALL 被规范化为 `"chat"`。
- SHALL: Go 端 `ListTabs()` 序列化 TabMeta 时 SHALL 始终输出 `tabKind` 字段（非 omitempty）。
- SHALL NOT: Phase 1-A 不允许创建 `"editor"` 或 `"viewer"` 类型的 Tab。枚举定义存在但创建路径仅在 Phase 2/4 实现。

### 2.2 WorkspaceTab 扩展 — 向后兼容

**契约 C2** — Go 端：

```go
// desktop/tabs.go — WorkspaceTab 扩展
type WorkspaceTab struct {
    // ... 既有字段保持不变 ...
    TabKind TabKind `json:"tabKind"` // 新增：默认 "chat"
}
```

**契约 C3** — Go 端 TabMeta 扩展：

```go
// desktop/tabs.go — TabMeta 扩展
type TabMeta struct {
    // --- 既有字段（不变）---
    ID              string `json:"id"`
    Scope           string `json:"scope"`
    WorkspaceRoot   string `json:"workspaceRoot"`
    TopicID         string `json:"topicId"`
    TopicTitle      string `json:"topicTitle"`
    SessionPath     string `json:"sessionPath"`
    ReadOnly        bool   `json:"readOnly"`
    Label           string `json:"label"`
    Ready           bool   `json:"ready"`
    StartupErr      string `json:"startupErr,omitempty"`
    // ... 其他既有元数据字段 ...

    // --- Phase 1-A 新增字段 ---
    TabKind TabKind `json:"tabKind"` // "chat" | "editor" | "viewer"

    // --- editor-tab 专用（Phase 2 启用，Phase 1-A 仅定义）---
    FilePath   string `json:"filePath,omitempty"`
    FileLang   string `json:"fileLang,omitempty"`
    FileDirty  bool   `json:"fileDirty,omitempty"`
    FileEditor string `json:"fileEditor,omitempty"`

    // --- viewer-tab 专用（Phase 4 启用，Phase 1-A 仅定义）---
    ViewerType string `json:"viewerType,omitempty"`
    ViewerData string `json:"viewerData,omitempty"`
}
```

**向后兼容不变量**:

| 不变量 | 约束 |
|--------|------|
| INV-01 | 现存的 `tabs.json` 中 TabMeta 无 `tabKind` 字段 → 反序列化时 SHALL 默认为 `"chat"` |
| INV-02 | `ListTabs()` 返回的 TabMeta JSON 新增字段 SHALL NOT 导致旧版前端崩溃（`omitempty` 确保缺失字段 = 零值） |
| INV-03 | 前端未升级时收到的 `tabKind` 字段 SHALL 被忽略（额外属性不抛错） |
| INV-04 | `CloseTab()` 的 detach 逻辑 SHALL NOT 受 TabKind 影响：`"chat"` 走 `detachSessionRuntime`，`"editor"`/`"viewer"` 直接关闭 |

### 2.3 类型窄化契约（TypeScript Discriminated Union）

**契约 C4** — 前端类型定义：

```typescript
// desktop/frontend/src/lib/types.ts

/** 所有 Tab 共享的基础字段 */
interface TabMetaBase {
  id: string;
  scope: "project" | "global";
  workspaceRoot: string;
  topicId: string;
  topicTitle: string;
  sessionPath: string;
  readOnly: boolean;
  label: string;
  ready: boolean;
  startupErr?: string;
  // ... 其他共享元数据 ...
}

/** Agent 对话 Tab */
interface ChatTabMeta extends TabMetaBase {
  tabKind: "chat";
}

/** 代码编辑器 Tab（Phase 2 启用） */
interface EditorTabMeta extends TabMetaBase {
  tabKind: "editor";
  filePath: string;    // 必填（editor-tab 专用）
  fileLang: string;    // 必填
  fileDirty: boolean;  // 必填
  fileEditor?: string; // 可选
}

/** 只读预览 Tab（Phase 4 启用） */
interface ViewerTabMeta extends TabMetaBase {
  tabKind: "viewer";
  viewerType: "diff" | "markdown" | "session"; // 必填（viewer-tab 专用）
  viewerData: string;                           // 必填
}

/** Discriminated Union — 通过 tabKind 窄化类型 */
type TabMeta = ChatTabMeta | EditorTabMeta | ViewerTabMeta;
```

**类型窄化约束**:

- MUST: 所有消费 `TabMeta` 的代码 SHALL 通过 `tabKind` 进行 exhaustive check（`switch` 或 `if/else` 覆盖全部 3 种）。
- MUST: TypeScript `tsc --noEmit` SHALL 通过，无 `any` 类型绕过。
- MUST: 访问 `filePath` 前 SHALL 先窄化为 `EditorTabMeta`；访问 `viewerType` 前 SHALL 先窄化为 `ViewerTabMeta`。
- SHALL: 新增 TabKind 枚举值时 TypeScript compiler SHALL 在未覆盖分支报错（`never` 类型 exhausted check）。

---

## 3. DOM 缓存契约

### 3.1 display:none 行为

**契约 C5** — `useTabDomCache` hook：

```typescript
// desktop/frontend/src/hooks/useTabDomCache.ts (新文件)

interface DomCacheState {
  /** 当前活跃 Tab 的 ID */
  activeTabId: string;
  /** 保留完整 DOM 的 Tab ID 列表（最多 3 个） */
  cachedTabIds: string[];
  /** 所有打开 Tab 的 items[] 数据（不限制数量） */
  allTabItems: Map<string, Item[]>;
}
```

**核心行为契约**:

| 行为 | 约束 |
|------|------|
| BHV-01 | Tab 切换时 SHALL NOT 卸载非活跃 Tab 的 React 子树。改为 `display: none`。 |
| BHV-02 | 活跃 Tab 容器 SHALL 为 `display: block`（或 undefined，继承默认值）。 |
| BHV-03 | 后台缓存 Tab 容器 SHALL 为 `display: none` + `aria-hidden="true"`。 |
| BHV-04 | 冷 Tab（超出 3 个上限）SHALL 卸载 React 子树，仅保留 `allTabItems` 中的 `items[]` 数据。 |
| BHV-05 | 冷 Tab 切回时 SHALL 从 `allTabItems` 重建 DOM，约 50ms 内完成。 |

### 3.2 3 Tab 硬上限

**决议 1 产出**：

| 层级 | 数量 | DOM 状态 | 数据状态 | 切换延迟 |
|------|------|---------|---------|---------|
| **活跃 Tab** | 1 | display:block，完整 React 子树 | stateRef 实时更新 + bump() | — |
| **后台缓存 Tab** | 最多 2 | display:none，完整 React 子树 | stateRef 实时更新，不 bump() | ~16ms |
| **冷 Tab** | 无限 | DOM 已卸载 | items[] + TabMeta 保留 | ~50ms |

**淘汰规则**:

- MUST: 当缓存 Tab 数量达到 3 且新 Tab 需要缓存时，SHALL 淘汰最久未访问的 Tab。
- MUST: 活跃 Tab SHALL NOT 被淘汰。
- MUST: 淘汰 Tab 的 `items[]` 数据 SHALL 保留在 `allTabItems` Map 中。
- MUST: 淘汰 Tab 的 `WarmLayerState`（展开状态、滚动位置）SHALL 序列化保留在 `sessionCacheStore`。
- SHALL: 淘汰时 SHALL NOT 触发后端 `CloseTab()` — Tab 在后端仍然打开。
- SHALL: 通过 `useTabDomCache` 的 `getCachedTabs()` 获取当前缓存列表；通过 `evictTab(tabId)` 手动淘汰。

### 3.3 content-visibility 兜底

**契约**:

- MUST: 后台缓存 Tab 的容器元素 SHALL 附加 CSS `content-visibility: auto; contain: strict;`。
- MUST: `content-visibility: auto` SHALL 使浏览器跳过不可见子树的 style/layout/paint 计算。
- SHALL: 该 CSS 属性不改变任何功能行为，仅作为性能兜底（浏览器可能忽略此 hint）。
- SHALL NOT: 依赖 `content-visibility` 实现功能逻辑（如事件处理）。所有功能逻辑 SHALL 通过 `display: none` + React state 控制。

---

## 4. 后台 SSE 事件契约

### 4.1 dispatchTo 总是更新 stateRef

**契约 C6** — 前端事件处理（改造现有 `useController.ts` 逻辑）：

```typescript
// 伪代码 — 改造后的事件处理
onEvent((e) => {
    const targetTabId = e.tabId || activeTabIdRef.current;

    // 步骤 1: 总是更新 stateRef（所有 Tab，含后台）
    dispatchTo(targetTabId, actionFromEvent(e));

    // 步骤 2: 仅活跃 Tab 触发 React 重渲染
    if (targetTabId === activeTabIdRef.current) {
        bump(); // 触发 React setState → 重渲染
    }
    // 后台 Tab: stateRef 已更新，切回时从 stateRef 读取最新数据
});
```

**核心不变量**:

| 不变量 | 约束 |
|--------|------|
| INV-05 | `dispatchTo(targetTabId, action)` SHALL 总是更新 `statesRef` Map 中对应 Tab 的 State。 |
| INV-06 | `bump()` SHALL 仅在 `targetTabId === activeTabIdRef.current` 时调用。 |
| INV-07 | 后台 Tab 的 `statesRef` 数据 SHALL 始终与活跃 Tab 保持同步（延迟 = 事件到达时间）。 |
| INV-08 | 后台 Tab SHALL NOT 丢失任何 SSE 事件。`dispatchTo` 对所有 Tab 一视同仁。 |

### 4.2 切回数据一致性

**切换回后台 Tab 时的行为**:

- MUST: 切回时 SHALL 从 `statesRef.get(tabId)` 读取最新 State，无需重新 hydration。
- MUST: `replayPendingPrompts()` SHALL 在切回时执行（与现有行为一致）。
- MUST: 切回后 SHALL 调用一次 `bump()` 触发 React 重渲染，将 `statesRef` 最新数据同步到 UI。
- SHALL: 切回后首帧 SHALL 在 16ms 内完成（单帧 display 切换 + 一次 bump 渲染）。
- SHALL NOT: 切回时 SHALL NOT 触发 `loadSessionDataForTab` 完整 hydration（除非 Tab 是冷 Tab，从 items[] 重建）。

---

## 5. Store 拆分契约

### 5.1 4 Store 职责

**决议 2 & 5 产出**。

#### Store 1: `layout.ts`（保持现状）

```typescript
// desktop/frontend/src/store/layout.ts
// 职责: 纯几何状态 — 各面板宽度/高度，不持有业务数据

interface LayoutState {
  sidebarWidth: number;       // 左侧面板宽度
  rightPanelWidth: number;    // 右侧面板宽度
  bottomPanelHeight: number;  // 底部面板高度
  // ... 现有其他几何字段 ...
}
```

#### Store 2: `sessionCache.ts`（新增）

```typescript
// desktop/frontend/src/store/sessionCache.ts (新文件)
// 职责: 会话缓存 LRU — items[] 大数据 + 暖层状态 + 草稿

interface SessionCacheEntry {
  items: Item[];                    // 完整 transcript 数据
  warmLayerState: WarmLayerState;   // 暖层展开状态
  composerDraft: string;            // Composer 草稿文本
  composerProfile: ComposerProfile; // Goal/Token/Mode 等 Composer 状态
  lastActiveAt: number;             // 上次活跃时间戳（LRU 淘汰用）
}

interface SessionCacheState {
  entries: Map<string, SessionCacheEntry>;
  maxDomTabs: number;    // 硬上限: 3（1 active + 2 background）
  maxCachedTabs: number; // 数据缓存上限: 无硬限制（受 GC 监控兜底）
}
```

#### Store 3: `panels.ts`（新增）

```typescript
// desktop/frontend/src/store/panels.ts (新文件)
// 职责: 面板展开/折叠/Tab 切换 — 高频变更的 UI 状态

interface PanelsState {
  bottomPanelOpen: boolean;
  bottomPanelActiveTab: "output" | "terminal" | "pipeline" | "problems";
  rightPanelActiveTab: "files" | "inspector" | "skills";
  titleBarActiveMode: "follow" | "agent" | "editor" | "text" | "docs" | "settings" | "terminal";
}
```

#### Store 4: `tabs.ts`（新增）

```typescript
// desktop/frontend/src/store/tabs.ts (新文件)
// 职责: 编辑器文件管理 — 与聊天会话完全解耦

interface TabsState {
  editorOpenFiles: string[];              // 打开的文件路径列表
  editorActiveFile: string | null;        // 当前活跃文件路径
  editorFileContents: Map<string, string>;// 文件内容缓存（key = filePath）
  editorFileSelections: Map<string, Selection[]>; // 光标/选区状态
}
```

### 5.2 订阅隔离

**契约约束**:

| 约束 | 内容 |
|------|------|
| ISO-01 | 每个 Store SHALL 使用独立的 Zustand `create()`，不共享 state 对象。 |
| ISO-02 | 组件 SHALL 使用 selector 精确订阅所需字段（如 `useLayoutStore(s => s.sidebarWidth)`），禁止全量订阅。 |
| ISO-03 | `sessionCache` 的 `entries` Map 更新 SHALL NOT 触发订阅 `layout` 几何字段的组件重渲染。 |
| ISO-04 | `panels` 的 Tab 切换 SHALL NOT 触发订阅 `tabs` 文件内容的组件重渲染。 |
| ISO-05 | 跨 Store 通信 SHALL 通过事件总线或回调，禁止 Store A 直接 import Store B 的 `setState`。 |

### 5.3 跨 Store 通信规则

| 场景 | 通信方式 | 约束 |
|------|---------|------|
| Tab 关闭 → 清理 sessionCache | `useTabDomCache` hook 内调用 `sessionCacheStore.clearEntry(tabId)` | 通过 hook 封装，组件不直接操作多个 Store |
| Tab 切换 → 更新 panels 活跃模式 | `useController.switchTab()` 内调用 `panelsStore.setActiveTabId()` | 通过 useController 统一入口 |
| 编辑器文件变更 → 更新 tabs | Wails event `file:changed` → `tabsStore.updateContent()` | 事件直接写入对应 Store（单向） |
| 面板折叠 → 更新 layout 几何 | `panelsStore.toggle()` → `layoutStore.resize()` | panels 发起，layout 响应 |

**禁止的通信模式**:

- SHALL NOT: Store A 的 `subscribe` 回调中直接调用 Store B 的 `setState`（循环依赖风险）。
- SHALL NOT: 组件同时订阅两个 Store 并在 `useEffect` 中同步数据（应交由 useController 处理）。
- SHALL NOT: 在 Store 的 `create` 函数中 import 其他 Store。

---

## 6. Feature Flag 契约

### 6.1 useNewLayout 开关

**契约 C8** — Feature Flag：

```typescript
// desktop/frontend/src/hooks/useNewLayout.ts (新文件)

/**
 * Feature Flag: 新布局开关
 *
 * Phase 1-A: 默认 false（走旧布局），手动开启走新布局
 * Phase 2+: 逐步打开
 *
 * 控制范围:
 *   - App.tsx 渲染分支切换
 *   - useController 事件处理模式切换（后台 SSE bump 抑制）
 *   - TabBar 类型图标显示
 */
export function useNewLayout(): boolean {
  // 实现: 读取 localStorage + URL query param 覆盖
  // 优先级: URL ?newLayout=1 > localStorage > 默认 false
}
```

**行为契约**:

| 不变量 | 约束 |
|--------|------|
| INV-09 | `useNewLayout() === false` 时 SHALL 走旧布局代码路径，行为与 Phase 1-A 前完全一致。 |
| INV-10 | `useNewLayout() === true` 时 SHALL 走新布局代码路径，启用所有 Phase 1-A 新行为。 |
| INV-11 | Feature Flag 变更 SHALL NOT 导致页面刷新。切换后 SHALL 立即生效（响应式）。 |
| INV-12 | 旧布局 SHALL NOT 受新 Store 初始化影响。`sessionCache`/`panels`/`tabs` Store 在 `useNewLayout() === false` 时 SHALL 不初始化。 |

### 6.2 新旧分支互斥

**渲染分支**:

```typescript
// App.tsx 伪代码
function App() {
  const isNewLayout = useNewLayout();

  if (isNewLayout) {
    return <NewLayoutApp />;  // Phase 1-A 新布局
  }
  return <LegacyApp />;       // 现有布局（保持不变）
}
```

**约束**:

- MUST: 新旧渲染分支 SHALL 完全独立，不共享 React 子树。
- MUST: `LegacyApp` SHALL 是现有 `App.tsx` 的完整代码（不做任何修改）。
- MUST: `NewLayoutApp` SHALL 是新的入口组件，引入 4 个新 Store + `useTabDomCache`。
- SHALL: 旧布局现有的所有测试 SHALL 在 `useNewLayout() === false` 下继续通过。
- SHALL NOT: 新布局代码 SHALL NOT 修改旧布局的现有文件（除类型定义文件外）。

### 6.3 灰度策略

**Phase 1-A 默认关闭**:

- MUST: `useNewLayout()` 默认返回 `false`。
- MUST: 仅当 `localStorage.setItem("reasonix.layout", "v2")` 或 URL `?newLayout=1` 时返回 `true`。
- SHALL: Phase 1-A 期间通过 URL param 供开发/测试使用。
- SHALL: Phase 2 完成 Editor Tab 基础功能后考虑默认打开。
- SHALL: 后续阶段通过 `localStorage` 持久化用户偏好。

---

## 7. 错误处理契约

### 7.1 未知 TabKind 降级

**契约**:

- MUST: 当 `TabMeta.tabKind` 的值不在 `["chat", "editor", "viewer"]` 中时，SHALL 降级为 `"chat"`。
- MUST: 降级时 SHALL 输出 `console.warn("Unknown TabKind: {value}, falling back to chat")`。
- MUST: 降级后的 Tab SHALL 按 chat-tab 行为处理（包括 detach 逻辑、SSE 事件处理等）。
- SHALL NOT: 未知 TabKind SHALL NOT 导致白屏或运行时异常。

**Go 端实现**:

```go
func normalizeTabKind(raw string) TabKind {
    switch TabKind(raw) {
    case TabKindChat, TabKindEditor, TabKindViewer:
        return TabKind(raw)
    default:
        log.Warn("unknown TabKind, fallback to chat", "raw", raw)
        return TabKindChat
    }
}
```

**TypeScript 端实现**:

```typescript
function normalizeTabKind(raw: string): TabKind {
  const valid: TabKind[] = ["chat", "editor", "viewer"];
  if (valid.includes(raw as TabKind)) {
    return raw as TabKind;
  }
  console.warn(`Unknown TabKind: "${raw}", falling back to "chat"`);
  return "chat";
}
```

### 7.2 DOM 缓存异常处理

| 场景 | 处理 |
|------|------|
| 缓存 Tab 数量超过 3 | 触发 LRU 淘汰，最久未访问 Tab 卸载 DOM。不抛异常。 |
| 淘汰 Tab 恰为活跃 Tab | SHALL NOT 发生（活跃 Tab 不参与淘汰）。若逻辑错误导致，跳过淘汰并 warn。 |
| `content-visibility: auto` 浏览器不支持 | 静默降级，不影响功能。 |
| `display:none` 容器中 React Error | `ErrorBoundary` SHALL 捕获，显示占位 UI，不崩溃整个应用。 |

### 7.3 Store 初始化异常

| 场景 | 处理 |
|------|------|
| `sessionCache` 的 `entries` Map 读取失败 | 初始化为空 Map，不阻塞渲染。 |
| `localStorage` 读取 panels 状态失败（JSON 解析错误） | 使用默认值，清空损坏的 localStorage key。 |
| `tabs` Store 的 `editorOpenFiles` 指向不存在的文件 | 从列表中移除，warn 提示。 |

### 7.4 Feature Flag 异常

- MUST: `useNewLayout()` SHALL 永远不抛出异常。所有异常路径 SHALL 返回 `false`（走旧布局）。
- MUST: `localStorage` 读取失败时 SHALL 静默降级为 `false`。

---

## 8. 契约测试映射表

### 8.1 测试文件 → 契约覆盖

| 测试文件 | 覆盖契约 | 测试内容 |
|---------|---------|---------|
| `tests/contracts/tab-types.contract.test.ts` | C1, C2, C3, C4 | TabKind 枚举完整性 + 向后兼容序列化 + Discriminated Union 窄化 |
| `tests/contracts/session-cache.contract.test.ts` | INV-01~04, Store2 | SessionCache LRU 淘汰验证 + 草稿持久化 + WarmLayerState 序列化 |
| `tests/contracts/dom-cache.contract.test.tsx` | C5, BHV-01~05 | display:none 行为 + 3 Tab 上限淘汰 + content-visibility 兜底 |
| `tests/contracts/store-split.contract.test.ts` | ISO-01~05 | 4 Store 订阅隔离 + 跨 Store 通信规则 |
| `tests/contracts/sse-background.contract.test.tsx` | C6, INV-05~08 | 后台 SSE 静默更新 + bump() 仅活跃 Tab + 切回数据一致性 |

### 8.2 每契约的测试方法详表

#### 8.2.1 `tab-types.contract.test.ts`

| 测试方法 | 契约 | 验证内容 |
|---------|------|---------|
| `should default tabKind to "chat" when field is missing` | C2, INV-01 | tabs.json 无 tabKind → 规范化为 "chat" |
| `should not crash when unknown tabKind received` | §7.1 | 未知 TabKind → "chat" 降级 + console.warn |
| `should narrow to ChatTabMeta when tabKind is "chat"` | C4 | TypeScript 类型窄化编译期验证 |
| `should narrow to EditorTabMeta when tabKind is "editor"` | C4 | 访问 filePath 前先窄化 |
| `should narrow to ViewerTabMeta when tabKind is "viewer"` | C4 | 访问 viewerType 前先窄化 |
| `should error at compile time when accessing filePath on ChatTabMeta` | C4 | 编译期类型检查（通过 tsc --noEmit 期望报错行注释） |
| `should serialize TabMeta with tabKind field always present` | C3 | JSON 输出含 `"tabKind"` 键 |

#### 8.2.2 `session-cache.contract.test.ts`

| 测试方法 | 契约 | 验证内容 |
|---------|------|---------|
| `should store and retrieve session cache entry` | Store2 | 基本读写 |
| `should evict least recently used entry when exceeding maxDomTabs` | Store2 | LRU 淘汰正确 |
| `should never evict active tab entry` | Store2 | 活跃 Tab 锁定 |
| `should persist composer draft per tab` | Store2 | composerDraft 隔离 |
| `should persist warmLayerState per tab` | Store2 | WarmLayerState 序列化/恢复 |
| `should retain items[] data after DOM eviction` | Store2 | 冷 Tab 数据不丢 |

#### 8.2.3 `dom-cache.contract.test.tsx`

| 测试方法 | 契约 | 验证内容 |
|---------|------|---------|
| `should apply display:none to inactive cached tabs` | BHV-01, BHV-03 | CSS display 属性 |
| `should apply display:block to active tab` | BHV-02 | 活跃 Tab 可见 |
| `should set aria-hidden on inactive cached tabs` | BHV-03 | 无障碍属性 |
| `should evict oldest cached tab when limit exceeded` | BHV-04 | 硬上限 3 |
| `should unmount React subtree for evicted tab` | BHV-04 | 冷 Tab DOM 卸载 |
| `should rebuild DOM from items[] when evicted tab becomes active` | BHV-05 | 冷启动重建 |
| `should apply content-visibility:auto on cached tab containers` | §3.3 | CSS 兜底 |
| `should complete hot tab switch within 16ms` | — | 性能基准（活跃↔后台） |
| `should complete cold tab switch within 50ms` | — | 性能基准（冷 Tab 重建） |

#### 8.2.4 `store-split.contract.test.ts`

| 测试方法 | 契约 | 验证内容 |
|---------|------|---------|
| `should not re-render layout subscriber when sessionCache updates` | ISO-03 | 订阅隔离 |
| `should not re-render tabs subscriber when panels toggle` | ISO-04 | 订阅隔离 |
| `should use independent Zustand create() for each store` | ISO-01 | Store 独立性 |
| `should not allow direct cross-store setState` | ISO-05 | 禁止直接跨 Store 操作 |
| `should clear sessionCache entry on tab close` | §5.3 | 跨 Store 通信（hook 封装） |

#### 8.2.5 `sse-background.contract.test.tsx`

| 测试方法 | 契约 | 验证内容 |
|---------|------|---------|
| `should always update stateRef for background tab on SSE event` | INV-05 | dispatchTo 无条件更新 |
| `should not call bump() for background tab SSE event` | INV-06 | 抑制后台渲染 |
| `should call bump() for active tab SSE event` | INV-06 | 活跃 Tab 正常渲染 |
| `should read latest data from stateRef when switching back` | INV-08 | 切回无 hydration |
| `should not lose any SSE events for background tab` | INV-08 | 事件完整性 |
| `should render first frame within 16ms on switch back` | — | 性能基准 |

---

## 附录 A: 契约变更流程

本契约文档中的接口遵循以下变更流程：

| 变更类型 | 流程 | 示例 |
|---------|------|------|
| **ADDITIVE** | 新增字段/枚举值 → 更新本文件 + 补充契约测试，无需 breaking change review | 新增 `TabKind = "terminal"` |
| **BREAKING** | 修改/删除现有字段 → 需 proposal 审批 + 迁移计划 + 版本号递增 | 删除 `TabKind = "viewer"` |

**当前契约版本**: v1.0（Phase 1-A Draft）

---

## 附录 B: 与后续 Phase 的契约衔接

| 后续 Phase | 新增契约 | 关联当前契约 |
|-----------|---------|-------------|
| Phase 2 (Editor Tab) | C14: `OpenEditorTab(filePath)` Wails Binding<br>C15: `SaveEditorTab(tabId, content)`<br>C16: `CloseEditorTab(tabId)`<br>C17: `file:changed` 事件契约 | 依赖 C1-C4 TabKind 枚举 + C4 discriminated union |
| Phase 3 (Agent↔Editor) | C18: `file:changed` 事件广播契约<br>C19: Diff decorations 契约 | 依赖 C6 SSE 事件处理模式 |
| Phase 4 (Viewer Tab) | C20: `OpenViewerTab(viewerType, data)` Binding<br>C21: Diff/Markdown 预览契约 | 依赖 C1-C4 TabKind 枚举 |
| Phase 5 (性能优化) | C22: GC 压力监控契约（>800MB 强制淘汰） | 依赖 C5 DOM 缓存 + Store2 sessionCache |
