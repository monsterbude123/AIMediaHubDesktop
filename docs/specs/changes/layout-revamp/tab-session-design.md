---
layer: fact
---

# Tab 化会话 + 编辑器集成 — 技术设计文档

> 版本: v1.0  
> 日期: 2026-06-30  
> 状态: Draft  
> 目标: 将 Reasonix 从"单会话 Tab"升级为"多类型 Tab 化会话 + 编辑器集成"

---

## 1. 当前会话机制的详细分析

### 1.1 架构总览

```
┌─────────────────────────────────────────────────────────────────┐
│                         App (app.go:98)                         │
│  tabs: map[string]*WorkspaceTab    ← 所有打开的 Tab             │
│  tabOrder: []string                ← Tab 排列顺序               │
│  activeTabID: string               ← 当前活跃 Tab ID            │
│  detachedSessions: map[string]*WorkspaceTab ← 关闭 Tab 但保留运行时 │
├─────────────────────────────────────────────────────────────────┤
│  WorkspaceTab (tabs.go:38-92)                                   │
│  ├── Ctrl: control.SessionAPI   ← Controller 实例（Agent 驱动器）│
│  ├── sink: *tabEventSink        ← 事件路由器（注入 tabId）      │
│  ├── SessionPath: string        ← JSONL 文件路径                │
│  ├── Ready: bool                ← boot.Build 完成标志           │
│  └── model/mode/goal/...        ← 会话元数据                    │
└─────────────────────────────────────────────────────────────────┘
```

### 1.2 后端核心：WorkspaceTab — "一个 Tab = 一个 Controller"

`desktop/tabs.go:38-92` 定义的 `WorkspaceTab` 是当前 Tab 机制的基石：

```go
// desktop/tabs.go:38-92
type WorkspaceTab struct {
    ID              string             // 稳定随机 ID
    Scope           string             // "project" | "global"
    WorkspaceRoot   string             // 项目根目录
    TopicID         string             // 项目内的 Topic
    TopicTitle      string             // 显示标题
    SessionPath     string             // .jsonl 文件路径
    ReadOnly        bool               // 外部频道只读浏览
    Ctrl            control.SessionAPI // 控制器（nil 时表示未就绪或出错）
    Label           string             // 模型标签
    Ready           bool               // boot.Build 完成
    StartupErr      string             // 构建错误
    sink            *tabEventSink      // 事件路由
    // ... 元数据: model, mode, goal, effort, toolApprovalMode, tokenMode ...
}
```

**核心设计特点**：
- **Tab 与 Controller 一一绑定**：每个 `WorkspaceTab` 拥有一个独立的 `control.SessionAPI`，即独立的 Agent、Session、Tool Registry、Plugin Host
- **Controller 构建是异步的**：`buildTabControllerWithContext` 通过 `boot.Build` 创建，`Ready` 标志区分构建中和就绪态
- **运行时分离（Detach）机制**：关闭 Tab 不会立即销毁 Controller — `detachSessionRuntime`（tabs.go:233）将运行中的 Controller 转移到 `detachedSessions` 池

### 1.3 前端核心：useController 状态机

`desktop/frontend/src/lib/useController.ts` (1761 行) 是前端会话管理的核心。

**状态存储**（860-865 行）：
```typescript
// useController.ts:860-865
type TabStates = Map<string, State>;
function getOrCreateState(states: TabStates, tabId: string): State {
  if (!states.has(tabId)) states.set(tabId, { ...initialState });
  return states.get(tabId)!;
}
```

**Tab 切换流程**（1613-1651 行）：
```
switchTab(tabId)
  ├── setActiveTabId(tabId)                 // React 状态更新 → 触发重渲染
  ├── dispatchTo(tabId, backend_activation_start)
  ├── dispatchTo(tabId, hydrate_start)      // 标记 hydrating=true
  ├── app.SetActiveTab(tabId)              // 后端切换活跃 Tab
  │   └── 后端: 更新 activeTabID + 持久化 tabs.json
  └── reconcileTabRuntime + loadSessionDataForTab
      ├── Phase 1: meta + history (快速)
      └── Phase 2: context/effort/balance/checkpoints (慢)
```

**loadSessionDataForTab 两阶段 hydration**（981-1054 行）：

| 阶段 | 数据 | 是否阻塞渲染 |
|------|------|-------------|
| Phase 1 | `MetaForTab` + `HistoryForTab` | 是（transcript 需要） |
| Phase 2 | `EffortForTab` + `JobsForTab` + `CheckpointsForTab` + `ContextUsageForTab` + `BalanceForTab` | 否 |

### 1.4 事件路由机制

`tabEventSink` (tabs.go:649-698) 负责将后端事件路由到正确的 Tab：

```go
// tabs.go:657-698
func (s *tabEventSink) Emit(e event.Event) {
    // 1. 记录遥测数据（TurnStarted/Usage/TurnDone）
    // 2. 追加 tabId 到 WireEvent → emitRuntimeEvent("agent:event", wireEvent)
    // 3. 更新 Topic 状态 → emitProjectTreeChanged
    // 4. 记录 read_file 调用
    // 5. 记录 Planner 显示输出
    // 6. TurnDone 时触发 Snapshot 保存
}
```

前端接收端（useController.ts:1150-1192）：
```typescript
const off = onEvent((e) => {
    const targetTabId = e.tabId || activeTabIdRef.current;
    // text/reasoning 事件通过 rafBatch 批量处理
    // 其他事件直接 dispatchTo(targetTabId, { type: "event", e })
    // TurnDone 时自动刷新 meta/context/balance/effort
});
```

### 1.5 Agent Session 的持久化

`internal/agent/session.go:16-26`：

```go
type Session struct {
    mu             sync.RWMutex
    Messages       []provider.Message    // 内存中的消息数组
    rewriteVersion int
    normalizedDirty bool
}
```

- **内存为主，JSONL 持久化为辅**：Session 是内存中的消息数组，通过 `Snapshot()` 读取，通过 `Save/Load` 进行 JSONL 持久化
- **每次 turn_done 触发 Snapshot**：tabEventSink 在 TurnDone 时调用 `scheduleTabSnapshot`
- **全量重写**：Save 方法将整个 Messages 数组写入 JSONL 文件

### 1.6 前端转录渲染

`Transcript.tsx` 使用 **Hot/Warm/Cold 三层渲染** 策略：

| 层 | 范围 | 渲染方式 |
|----|------|---------|
| Hot（热区） | 最近 N 个 turn | 完整渲染所有消息 |
| Warm（温区） | Hot 之前的 M 个 turn | 按页加载，展开时渲染 |
| Cold（冷区） | 更早的历史 | 只显示用户问题摘要，不渲染内容 |

`transcriptGrouping.ts` 的 `warmPagination` 控制 Warm 层的分页加载。

### 1.7 TabBar UI 组件

`TabBar.tsx` (300 行) 渲染类似浏览器的 Tab 条：
- 支持的 Tab 类型：`session`（会话 Tab）和 `file`（文件 Tab，已定义但未完全实现）
- 支持拖拽重排（`reorderTabs`）
- 显示运行状态（`running`）、Plan/Goal/Auto 模式徽章
- 右键菜单：关闭当前、关闭其他、关闭右侧

**当前限制**: TabBar 中的 `tabType` 可以是 `"file"` (已定义 icon)，但实际后端 Tab 创建流程仅支持 `session` 类型。

### 1.8 当前编辑器的缝模式

`CodeViewer.tsx` (62 行) 提供编辑器缝：

```tsx
// CodeViewer.tsx:21
const Impl = lazy(() => import("./editors/HljsCode"));
```

- 当前使用 `HljsCode`：highlight.js 只读视图
- 注释中明确说明可切换为 `MonacoCode` 或 `CodeMirrorCode`
- 接口 `EditorProps`：`{ value, language?, readOnly?, maxHeight? }`

---

## 2. Tab 化会话的架构设计

### 2.1 三层 Tab 类型系统

```
Tab 类型
├── chat-tab（Agent 对话 Tab）
│   ├── 后端: WorkspaceTab + Controller
│   ├── 前端: useController.State + Transcript 渲染
│   └── 每个 Tab 独立 Session，独立 SSE 事件流
│
├── editor-tab（代码编辑器 Tab）
│   ├── 后端: 文件路径引用 + Change 事件
│   ├── 前端: Monaco/CodeMirror 编辑器实例
│   ├── 支持修改追踪（Diff gutter）
│   └── LSP 资源按需分配
│
└── viewer-tab（只读预览 Tab）
    ├── Diff 预览：IncrementalReactor stream
    ├── Markdown 预览：渲染后的 .md 文件
    ├── Session 浏览：只读 Session 回放
    └── 不可编辑，不消耗 Agent 资源
```

### 2.2 后端架构改造

#### 2.2.1 新增 Tab 类型枚举

```go
// desktop/tab_types.go (新文件)
type TabKind string

const (
    TabKindChat   TabKind = "chat"
    TabKindEditor TabKind = "editor"
    TabKindViewer TabKind = "viewer"
)

type TabMeta struct {
    // ...既有字段...
    TabKind TabKind `json:"tabKind"` // "chat" | "editor" | "viewer"
    
    // --- editor-tab 专用 ---
    FilePath   string `json:"filePath,omitempty"`   // 绝对文件路径
    FileLang   string `json:"fileLang,omitempty"`   // 语言标识
    FileDirty  bool   `json:"fileDirty,omitempty"`  // 是否有未保存修改
    FileEditor string `json:"fileEditor,omitempty"` // "monaco" | "codemirror"
    
    // --- viewer-tab 专用 ---
    ViewerType string `json:"viewerType,omitempty"` // "diff" | "markdown" | "session"
    ViewerData  string `json:"viewerData,omitempty"` // 预览数据标识/key
}
```

#### 2.2.2 Tab 注册表扩展

```go
// desktop/tabs.go — 改造

type WorkspaceTab struct {
    // ...既有字段...
    TabKind TabKind `json:"tabKind"` // 新增
    
    // --- editor-tab 专用 ---
    EditSession *editorSession `json:"-"` // 编辑器 session（可选）
}

// ChatTab 复用现有 WorkspaceTab，Ctrl != nil 即为 chat-tab
// EditorTab/ViewerTab: Ctrl == nil，不持有 Controller
```

**关键改造点**：
1. `App` 结构体的 `tabs` map 保持统一（所有类型 Tab 使用同一个 map）
2. `ListTabs()` 返回的 `TabMeta` 通过 `TabKind` 区分类型
3. 前端根据 `TabKind` 渲染不同的内容区域

#### 2.2.3 新增 EditorSession

```go
// desktop/editor_session.go (新文件)

type editorSession struct {
    path       string          // 文件绝对路径
    content    []byte          // 当前缓冲区内容
    original   []byte          // 打开时的原始内容（用于 dirty 检测）
    lang       string          // 语言标识
    watcher    *fileWatcher    // 文件系统变化监听
    mu         sync.RWMutex
}

func (es *editorSession) Read() []byte {
    es.mu.RLock()
    defer es.mu.RUnlock()
    return append([]byte(nil), es.content...)
}

func (es *editorSession) Write(data []byte) {
    es.mu.Lock()
    es.content = append([]byte(nil), data...)
    es.mu.Unlock()
}

func (es *editorSession) IsDirty() bool {
    es.mu.RLock()
    defer es.mu.RUnlock()
    return !bytes.Equal(es.content, es.original)
}
```

### 2.3 前端架构改造

#### 2.3.1 TabState 类型扩展

```typescript
// desktop/frontend/src/lib/types.ts — 扩展 TabMeta

export type TabKind = "chat" | "editor" | "viewer";

export interface TabMeta {
    // ...既有字段...
    tabKind: TabKind;      // 新增
    
    // editor-tab 专用
    filePath?: string;
    fileLang?: string;
    fileDirty?: boolean;
    fileEditor?: string;
    
    // viewer-tab 专用
    viewerType?: string;
    viewerData?: string;
}
```

#### 2.3.2 新增 EditorTabState

```typescript
// desktop/frontend/src/lib/editorState.ts (新文件)

export interface EditorState {
    content: string;
    originalContent: string;
    language: string;
    dirty: boolean;
    selections: Selection[];
    scrollPosition: { top: number; left: number };
    decorations: Decoration[];  // Agent 修改产生的 Diff 标记
}

export interface Decoration {
    lineStart: number;
    lineEnd: number;
    type: "added" | "removed" | "modified";
    content: string;
}
```

#### 2.3.3 改造 TabStates 为多类型

```typescript
// desktop/frontend/src/lib/useController.ts — 扩展

interface TabStates {
    chatStates: Map<string, State>;       // chat-tab 的状态（原 TabStates）
    editorStates: Map<string, EditorState>; // editor-tab 的状态（新增）
    viewerStates: Map<string, ViewerState>; // viewer-tab 的状态（新增）
}
```

后台 Tab 的 DOM 缓存策略（关键优化）：

```typescript
// 不卸载 React 组件，用 CSS display:none 隐藏
// 应用布局：
// ┌──────────────────────────────────────┐
// │  [chat-1] [chat-2] [editor-1] [+]   │ ← TabBar（所有 Tab）
// ├──────────────────────────────────────┤
// │  <div style={{display: activeTabId === 'chat-1' ? '' : 'none'}}>
// │    <Transcript />  ← chat-1 的 DOM 保持
// │  </div>
// │  <div style={{display: activeTabId === 'chat-2' ? '' : 'none'}}>
// │    <Transcript />  ← chat-2 的 DOM 保持
// │  </div>
// │  <div style={{display: activeTabId === 'editor-1' ? '' : 'none'}}>
// │    <Editor />      ← editor-1 的 DOM 保持
// │  </div>
// └──────────────────────────────────────┘
```

---

## 3. 数据流设计

### 3.1 事件路由（不变）

```
┌──────────────────────────────────────────────────────────┐
│ Go Backend                                               │
│                                                          │
│ Controller ──event.Event──▶ tabEventSink.Emit()          │
│                                │                         │
│                                ▼                         │
│                     toWireTab(e, tabID)                   │
│                                │                         │
│                                ▼                         │
│              asyncRuntimeEmitter.Emit(ctx, "agent:event") │
│                                │                         │
├────────────────────────────────│──────────────────────────┤
│ Wails Bridge                   │                         │
│     runtime.EventsEmit("agent:event", wireEvent)         │
│                                │                         │
├────────────────────────────────│──────────────────────────┤
│ Frontend                       ▼                         │
│     onEvent((e) => {                                      │
│         targetTabId = e.tabId || activeTabIdRef.current   │
│         dispatchTo(targetTabId, event/action)              │
│     })                                                    │
└──────────────────────────────────────────────────────────┘
```

### 3.2 Chat Tab 的完整数据流

```
用户点击 [chat-2] Tab
    │
    ▼
frontend: switchTab("chat-2")
    ├── setActiveTabId("chat-2")                     ← React 状态
    ├── dispatchTo("chat-2", hydrate_start)           ← 显示 loading
    ├── app.SetActiveTab("chat-2")                   ← Wails RPC
    │   └── backend: a.activeTabID = "chat-2"
    │       └── saveTabsLocked()                     ← 持久化到 tabs.json
    │
    ├── reconcileTabRuntime("chat-2")
    │   ├── app.ListTabs() → 获取最新 TabMeta
    │   ├── dispatchTo("chat-2", backend_status)     ← 同步 running 状态
    │   └── replayPendingPrompts()                   ← 重放审批弹窗
    │
    └── loadSessionDataForTab("chat-2", reason="switch-tab")
        ├── [Phase 1] MetaForTab + HistoryForTab     ← 并行获取
        │   ├── dispatchTo("chat-2", meta)            ← 更新元数据
        │   └── dispatchTo("chat-2", history)         ← 替换 transcript
        │       └── skipHistory if hasCachedLiveTurn   ← 优化：缓存命中跳过
        │
        ├── [Phase 2] Effort + Jobs + Checkpoints + Context + Balance
        │   └── dispatchTo(...) 各类型                ← 不阻塞渲染
        │
        └── dispatchTo("chat-2", hydrate_done)        ← 完成 hydration
```

### 3.3 Editor Tab 的数据流

```
用户打开 editor-tab（双击文件树或 Agent 代码引用）
    │
    ▼
frontend: openEditorTab(filePath, language)
    ├── 前端乐观创建 TabState
    │   ├── setEditorState(tabId, { content: "", loading: true })
    │   └── setActiveTabId(tabId)
    │
    └── app.OpenEditorTab(filePath)                  ← Wails RPC
        ├── backend: 创建 editorSession
        │   ├── 读取文件内容
        │   ├── 创建 fileWatcher（监听外部变化）
        │   └── 返回 TabMeta（tabKind="editor"）
        │
        ├── 返回 content → 前端初始化编辑器
        └── fileWatcher ──变化──▶ EventsEmit("file:changed", {path, content})
            └── frontend: 更新编辑器内容（如果未 dirty）
```

### 3.4 Agent 修改文件 → Editor Tab 实时 Diff

```
Agent (chat-tab) 执行 write_file
    │
    ▼
tool result → tabEventSink.Emit(tool_result event)
    │
    ▼
frontend: onEvent → dispatchTo(chat-tab, tool_result)
    │
    ▼
Transcript 显示 ToolCard with diff
    │
    ▼
如果文件在 editor-tab 中已打开：
    └── app.EmitFileChange(filePath, newContent)
        └── frontend onEvent("file:changed")
            └── 更新 editorState 的 decorations（Diff 标记）
```

---

## 4. Tab 生命周期状态机

### 4.1 Chat Tab 生命周期

```
                    ┌──────────────────────────────┐
                    │         UNLOADED              │
                    │  (Tab ID 已知，未加载状态)     │
                    └──────────────┬───────────────┘
                                   │ 用户点击 Tab / openTopicTab
                                   ▼
                    ┌──────────────────────────────┐
                    │         LOADING              │
                    │  hydrate_start 已触发         │
                    │  后端 boot.Build（若未就绪）   │
                    └──────────┬───────────────────┘
                               │ Ready=true + history 加载完成
                    ┌──────────┴───────────┐
                    ▼                      ▼
        ┌──────────────────┐   ┌──────────────────────┐
        │     ACTIVE        │   │    BACKGROUND         │
        │  (活跃 Tab)       │◄──│  (后台 Tab)           │
        │  - SSE 事件实时    │   │  - SSE 连接保持        │
        │  - DOM 完全渲染    │──▶│  - DOM 保持(display:n) │
        │  - Composer 可用   │   │  - 暂停 DOM 更新       │
        └──────────────────┘   └──────────────────────┘
                │                        │
                │  关闭 Tab              │ 关闭 Tab
                ▼                        ▼
        ┌──────────────────────────────────────┐
        │          CLOSING                     │
        │  - Snapshot 保存                      │
        │  - 有活跃运行时 → detachSessionRuntime │
        │  - 无活跃运行时 → Cancel + Close       │
        └──────────────────┬───────────────────┘
                           │
                           ▼
        ┌──────────────────────────────────────┐
        │           CLOSED / DETACHED          │
        │  - 从 tabs map 移除                   │
        │  - 如需保留：进入 detachedSessions 池  │
        │  - 完全关闭：释放所有资源              │
        └──────────────────────────────────────┘
```

### 4.2 Editor Tab 生命周期

```
        ┌──────────────────┐
        │    UNMOUNTED     │  ← 尚未创建
        └────────┬─────────┘
                 │ openEditorTab(filePath)
                 ▼
        ┌──────────────────┐
        │    MOUNTING      │  ← 创建 editorSession, 读取文件
        └────────┬─────────┘
                 │
                 ▼
        ┌──────────────────┐
        │      IDLE        │  ← 编辑器已渲染，等待用户输入
        └──┬───────────┬───┘
           │           │ 用户开始编辑
           │           ▼
           │  ┌──────────────────┐
           │  │     EDITING      │  ← dirty=true
           │  └────────┬─────────┘
           │           │ Ctrl+S / 自动保存
           │           ▼
           │  ┌──────────────────┐
           │  │     SAVING       │
           │  └────────┬─────────┘
           │           │
           ├───────────┘
           │ 关闭 Tab（dirty=false）
           ▼
        ┌──────────────────┐
        │     CLOSING       │
        │  - dirty=true → 提示保存  │
        │  - dirty=false → 直接关闭 │
        └────────┬─────────┘
                 │
                 ▼
        ┌──────────────────┐
        │     CLOSED        │  ← 释放 editorSession + fileWatcher
        └──────────────────┘
```

### 4.3 Tab 切换规则矩阵

| 当前状态 | 目标状态 | 前端动作 | 后端动作 |
|---------|---------|---------|---------|
| ACTIVE → | BACKGROUND | `display:none` 隐藏 DOM；暂停 `requestAnimationFrame` 更新 | SSE 连接保持；goroutine 继续运行 |
| BACKGROUND → | ACTIVE | 移除 `display:none`；恢复 DOM 更新；`replayPendingPrompts` | `SetActiveTab` 切换活跃 ID |
| UNLOADED → | ACTIVE | 触发 `loadSessionDataForTab` 完整 hydration | 若未 Ready → `boot.Build` |
| LOADING → | ACTIVE | `hydrate_done` → 完整渲染 | `Ready=true` |
| any → | CLOSED | 移除对应 `display:none` 容器；若为活跃 → 切到下一个 Tab | `CloseTab` → detach 或 Cancel |

---

## 5. 性能优化策略

### 5.1 DOM 缓存策略（核心优化）

**当前问题**：
- 切换 Tab 会触发 `hydrate_start → loadSessionDataForTab → historyMessagesToItems → React 重渲染`
- 即使 `skipHistory` 优化（`hasCachedLiveTurn`），仍需重建 DOM

**优化方案：`display:none` 保留 DOM**

```tsx
// 不卸载 Tab 的内容面板，只切换可见性
function TabContentPanel({ tab, isActive }: { tab: TabMeta; isActive: boolean }) {
    return (
        <div
            className="tab-content-panel"
            style={{ display: isActive ? undefined : "none" }}
            aria-hidden={!isActive}
        >
            {tab.tabKind === "chat" && <TranscriptPanel tabId={tab.id} />}
            {tab.tabKind === "editor" && <EditorPanel tabId={tab.id} />}
            {tab.tabKind === "viewer" && <ViewerPanel tabId={tab.id} />}
        </div>
    );
}

// Tab 关闭时才真正卸载 DOM
// Tab 切换只是 display 切换
```

**优化效果**：
- Tab 切换从 ~200-500ms（含 HTTP/JSONL 解析 + React 渲染）降至 ~16ms（单帧 display 切换）
- 活跃 streaming Tab 切换到后台时，live token 仍然接收但不更新 DOM（减少 ~60fps 的渲染开销）
- 切回时立即展示最新内容（从 `statesRef` 读取最新 state，无需重新 hydration）

### 5.2 后台 Tab 的 SSE 事件处理

```
后台 Tab 的事件处理策略：

┌─────────────────────────────────────────────────────┐
│ onEvent(e) {                                        │
│     targetTabId = e.tabId;                          │
│                                                      │
│     // 永远更新 stateRef（数据不丢失）                │
│     dispatchTo(targetTabId, action);                 │
│                                                      │
│     // 仅活跃 Tab 触发重渲染                          │
│     if (targetTabId === activeTabIdRef.current) {    │
│         bump();  // 触发 React 重渲染                 │
│     }                                                │
│     // 后台 Tab: stateRef 已更新，切回时从 ref 读取    │
│ }                                                    │
└─────────────────────────────────────────────────────┘
```

**关键**：`dispatchTo` 总是更新 `statesRef`（Map），但只有活跃 Tab 才触发 `bump()`（React 重渲染）。后台 Tab 的 state 在内存中保持最新。

### 5.3 Transcript 层级渲染扩展

利用现有的 Hot/Warm/Cold 三层架构，为后台 Tab 优化：

| Tab 状态 | Hot 层 | Warm 层 | Cold 层 |
|----------|--------|---------|---------|
| ACTIVE | 完整渲染 | 完整渲染（分页） | 摘要折叠 |
| BACKGROUND | 不渲染（display:none） | 不渲染 | 不渲染 |
| UNLOADED | N/A | N/A | N/A |

- 后台 Tab 的 Transcript 组件保持挂载，但由于 `display:none`，浏览器跳过布局/绘制
- 切回 ACTIVE 时，Warm 层从 `statesRef` 读取数据，无需重新 hydration

### 5.4 惰性加载策略

```
Tab 打开优先级：

1. 当前活跃 Tab → 立即完整加载
2. 最近活跃过的后台 Tab → 保留完整状态
3. 从未激活过的 Tab（启动恢复）→ 惰性加载
   ├── 仅加载 TabMeta（名称、类型、路径）
   ├── 不加载 history/transcript
   └── 点击时按需 hydration

Tab 关闭清理策略：

┌────────────────────────────────┐
│ LRU 淘汰（默认保留最近 5 个 Tab）│
├────────────────────────────────┤
│ 1. 有活跃运行时 → detach        │
│ 2. 排序靠后的 Tab → 优先淘汰     │
│ 3. chat-tab 优先于 editor/viewer │
└────────────────────────────────┘
```

### 5.5 编辑器 Tab 性能

- **Monaco Editor**: lazy import (`React.lazy`)，首屏不加载 ~5MB bundle
- **Editor 实例池化**: 最多保持 3 个活跃编辑器实例，超出部分释放（保留 content 在 EditorState 中）
- **文件监听优化**: Go 端 `fileWatcher` 使用 fsnotify，批量合并变化事件（debounce 100ms）

---

## 6. 编辑器集成方案

### 6.1 技术选型对比

| 维度 | Monaco Editor | CodeMirror 6 | 当前 HljsCode |
|------|--------------|-------------|---------------|
| Bundle 大小 | ~5MB (lazy) | ~500KB (tree-shake) | ~50KB |
| 编辑能力 | ✅ 完整 | ✅ 完整 | ❌ 只读 |
| LSP 支持 | ✅ 内置 | ✅ 插件 | ❌ |
| Diff 渲染 | ✅ Line/Inline | ✅ Merge 插件 | ❌ |
| 主题定制 | ✅ | ✅ | ✅ |
| React 集成 | @monaco-editor/react | @uiw/react-codemirror | 自研 |
| 适用场景 | 重量级 IDE 体验 | 轻量级编辑器 | 代码展示 |

**选定方案：Monaco Editor**

> **圆桌会议决议 3**: 桌面端（Wails/Go）场景下 bundle 大小不是瓶颈（本地加载）。Monaco 的 LSP 内置支持、Diff 渲染成熟度、与 VS Code 一致的编辑体验，在 IDE 类产品中不可替代。

理由：
1. LSP 内置支持 — 无需额外插件体系，15 种语言的语法高亮/补全/诊断开箱即用
2. Diff 渲染成熟 — Line/Inline Diff 原生支持，`createDiffEditor()` API 与 Editor Tab 的内联 Diff Accept/Reject 需求高度匹配
3. VS Code 一致体验 — IDE 类产品的用户心智模型期望"和 VS Code 一样"，Monaco 是同一代码库
4. 桌面端无网络瓶颈 — 5MB 本地加载 < 100ms，不阻塞首屏

### 6.2 接入方案

```tsx
// desktop/frontend/src/components/editors/MonacoCode.tsx (新文件)

import Editor, { loader } from "@monaco-editor/react";

// 本地加载，不从 CDN
loader.config({ paths: { vs: "/monaco-editor/min/vs" } });

export function MonacoCode({ value, language, readOnly, maxHeight }: EditorProps) {
    return (
        <Editor
            value={value}
            language={language}
            options={{
                readOnly,
                minimap: { enabled: false },
                lineNumbers: "on",
                scrollBeyondLastLine: false,
                automaticLayout: true,
            }}
            height={maxHeight}
            theme={isDark ? "vs-dark" : "vs"}
            onChange={onChange}
        />
    );
}
```

**懒加载策略**: `<MonacoCode>` 通过 `React.lazy()` 动态导入，首屏不加载 Monaco bundle。仅在用户打开第一个 editor-tab 时触发下载（~5MB，本地 < 100ms）。

### 6.3 编辑器 Tab 的 Diff 展示

Agent 修改文件后，在 Editor Tab 中实时展示 Diff：

```typescript
// 方案 A: 编辑器内 Diff Gutter（CodeMirror gutter 扩展）
// ┌─────────────────────────────────────┐
// │  file.ts                   [已修改] │
// ├─────────────────────────────────────┤
// │  1 │ import { foo } from "bar";      │
// │  + │ import { baz } from "qux";     │ ← 绿色新增行
// │  2 │                                │
// │  - │ const x = oldValue;           │ ← 红色删除行
// │  + │ const x = newValue;            │ ← 绿色新增行
// │  3 │                                │
// └─────────────────────────────────────┘

// 方案 B: 并排 Diff 视图（用于 Viewer Tab）
// 使用 @codemirror/merge 的 MergeView
```

### 6.4 文件变更传播机制

```
Agent write_file(filePath, content)
    │
    ├──▶ chat-tab Transcript: 显示 ToolCard with diff summary
    │
    ├──▶ 检查 filePath 是否在 editor-tab 中打开
    │     ├── 是 → 发送 "file:changed" 事件到 editor-tab
    │     │       └── 更新 editorState.content + decorations
    │     └── 否 → 不处理
    │
    └──▶ 检查 filePath 是否在 viewer-tab 中打开
          ├── 是 → 更新 DiffView
          └── 否 → 不处理
```

---

## 7. 改动影响面分析

### 7.1 后端文件 (Go)

| 文件 | 改动类型 | 改动说明 |
|------|---------|---------|
| `desktop/tabs.go` | **重度修改** | WorkspaceTab 新增 TabKind；新增 EditorTab/ViewerTab 创建/关闭逻辑 |
| `desktop/app.go` | **中度修改** | App 新增 OpenEditorTab/CloseEditorTab/OpenViewerTab 等方法 |
| `desktop/tab_types.go` | **新建** | TabKind 枚举、扩展 TabMeta 结构 |
| `desktop/editor_session.go` | **新建** | editorSession 结构体 + fileWatcher |
| `desktop/wire.go` | **轻度修改** | TabMeta 序列化新增字段 |
| `desktop/tab_event_sink_test.go` | **轻度修改** | 新增 TabKind 相关测试 |
| `internal/control/controller.go` | **不需改** | Controller 已有完整 API |
| `internal/agent/session.go` | **不需改** | Session 机制保持不变 |

### 7.2 前端文件 (TypeScript/TSX)

| 文件 | 改动类型 | 改动说明 |
|------|---------|---------|
| `frontend/src/lib/types.ts` | **轻度修改** | TabMeta 新增 tabKind/filePath/fileLang 等字段 |
| `frontend/src/lib/useController.ts` | **重度修改** | 扩展 TabStates 为多类型；新增 editor/viewer state 管理 |
| `frontend/src/lib/editorState.ts` | **新建** | EditorState/ViewerState 类型和 reducer |
| `frontend/src/components/TabBar.tsx` | **中度修改** | 支持 TabKind 图标区分（chat/editor/viewer 不同 icon） |
| `frontend/src/components/AppChrome.tsx` | **中度修改** | 根据 TabKind 切换内容区域 |
| `frontend/src/App.tsx` | **中度修改** | 新增 editor-tab/viewer-tab 渲染分支 |
| `frontend/src/components/CodeViewer.tsx` | **轻度修改** | 切换到读/写编辑器组件 |
| `frontend/src/components/editors/CodeMirrorCode.tsx` | **新建** | CodeMirror 编辑器组件 |
| `frontend/src/components/Transcript.tsx` | **轻度修改** | 适配 `display:none` 缓存 |
| `frontend/src/store/layout.ts` | **轻度修改** | 新增 editorTabStates 管理 |
| `frontend/package.json` | **轻度修改** | 新增 `@uiw/react-codemirror` 依赖 |

### 7.3 测试文件

| 文件 | 改动类型 | 改动说明 |
|------|---------|---------|
| `__tests__/tab-switch-hydration.test.tsx` | **重度修改** | 扩展测试覆盖 editor-tab/viewer-tab |
| `__tests__/app-chrome-tabs.test.ts` | **中度修改** | 新增 TabKind 图标的测试 |
| `__tests__/use-controller-*.test.tsx` | **中度修改** | 扩展 multi-tab 场景测试 |
| `desktop/tabs_*_test.go` | **中度修改** | 新增 editor-tab 测试用例 |

---

## 8. 分阶段实施计划

### Phase 1：Tab 类型系统 + DOM 缓存（4-6 天）

**目标**：建立多类型 Tab 基础设施，实现切换零延迟

**任务清单**：

- [ ] **后端**: 在 `WorkspaceTab` 新增 `TabKind` 字段
- [ ] **后端**: 扩展 `TabMeta` 结构体（向后兼容现有字段）
- [ ] **后端**: 创建 `tab_types.go`（TabKind 枚举 + 验证函数）
- [ ] **前端**: 扩展 `TabMeta` 类型定义
- [ ] **前端**: 改造 `App.tsx` 的 Tab 内容区域为 `display:none` 缓存模式
- [ ] **前端**: 改造 `useController` 的 `bump()` 为仅活跃 Tab 触发
- [ ] **测试**: 验证 Tab 切换不在重建 DOM（performance 基准测试）
- [ ] **验收**: `npm run test -- tab-switch-hydration` 通过

### Phase 2：Editor Tab 基础能力（5-7 天）

**目标**：实现文件编辑器 Tab 的创建、编辑、保存

**任务清单**：

- [ ] **前端**: 安装 `@uiw/react-codemirror` + `@codemirror/lang-*`
- [ ] **前端**: 创建 `CodeMirrorCode.tsx` 编辑器组件
- [ ] **前端**: 创建 `editorState.ts`（EditorState + reducer）
- [ ] **后端**: 创建 `editor_session.go`（文件读写 + 脏状态管理）
- [ ] **后端**: 新增 `OpenEditorTab(filePath)` / `CloseEditorTab(tabId)` 方法
- [ ] **后端**: 新增 `SaveEditorTab(tabId, content)` 方法
- [ ] **前端**: 双击文件树节点 → 打开/激活 editor-tab
- [ ] **前端**: Ctrl+S 快捷键保存 + dirty 指示器
- [ ] **测试**: editor-tab 创建/编辑/保存 单元测试
- [ ] **验收**: 编辑并保存文件，确认磁盘内容更新

### Phase 3：Agent 修改 ↔ Editor Tab 联动（3-4 天）

**目标**：Agent 修改文件时 editor-tab 实时展示变更

**任务清单**：

- [ ] **后端**: `tabEventSink.Emit()` 在 tool_result(write_file) 时广播 `file:changed`
- [ ] **后端**: 新增 `EmitFileChangeEvent(filePath)` 辅助方法
- [ ] **前端**: `onEvent("file:changed")` → 更新对应 editor-tab 的内容
- [ ] **前端**: 实现 Diff gutter decorations（新增/删除行标记）
- [ ] **前端**: editor-tab 标题显示 `●` dirty 标记（文件被外部修改）
- [ ] **测试**: Agent write_file → editor-tab 实时更新 测试
- [ ] **验收**: 完整流程（Agent 写文件 → editor-tab 更新）通过

### Phase 4：Viewer Tab + 收尾（3-4 天）

**目标**：实现 Diff/Markdown 预览 Tab，完善边界处理

**任务清单**：

- [ ] **前端**: 创建 `DiffViewerTab` 组件（使用 `@codemirror/merge`）
- [ ] **前端**: 创建 `MarkdownViewerTab` 组件
- [ ] **后端**: 新增 `OpenViewerTab(viewerType, data)` 方法
- [ ] **前端**: ToolCard 的 "View Diff" 按钮 → 打开 viewer-tab
- [ ] **全局**: session 恢复时正确恢复 editor/viewer Tab（tabs.json 持久化）
- [ ] **全局**: 关闭编辑器 Tab 时的 dirty 保存提示
- [ ] **全局**: 快捷键体系（Ctrl+Tab 切换 Tab，Ctrl+W 关闭 Tab）
- [ ] **测试**: 完整 Tab 生命周期 E2E 测试
- [ ] **验收**: 全部 Tab 场景通过

---

## 9. 风险与缓解

| 风险 | 等级 | 缓解措施 |
|------|------|---------|
| `display:none` 保留 DOM 导致内存膨胀 | 🟡 MEDIUM | LRU 淘汰策略（最多保留 10 个 Tab 内容）；后台 Tab 超过 5 分钟后释放 Transcript DOM |
| 多 Controller 并发导致 CPU 过载 | 🟡 MEDIUM | 非活跃 Controller 的 goroutine 暂停处理工具调用；活跃 Controller 优先级更高 |
| CodeMirror 与现有 HljsCode 模式冲突 | 🟢 LOW | 通过现有 EditorProps 接口隔离；CodeViewer seam 已为此设计 |
| Tab 持久化 schema 变更导致启动失败 | 🟡 MEDIUM | 向后兼容处理：未知 TabKind 降级为 "chat"；tabs.json 版本号管理 |
| 编辑器 Tab LSP 资源泄漏 | 🟢 LOW | 后台编辑器 Tab 暂停 LSP；关闭时正确释放 |

---

## 10. 附录：关键代码引用索引

| 组件 | 文件 | 行号 | 说明 |
|------|------|------|------|
| WorkspaceTab 结构体 | `desktop/tabs.go` | 38-92 | Tab 的核心数据结构 |
| App 结构体 | `desktop/app.go` | 98-148 | tabs map + order + activeID |
| SetActiveTab | `desktop/tabs.go` | 1721-1738 | 后端 Tab 切换 |
| CloseTab | `desktop/tabs.go` | 1769-1838 | Tab 关闭 + detach 逻辑 |
| tabEventSink | `desktop/tabs.go` | 649-698 | 事件路由（tabId 注入） |
| detachSessionRuntime | `desktop/tabs.go` | 233-249 | 运行时分离到 detachedSessions |
| tabMeta | `desktop/tabs.go` | 1099-1138 | TabMeta 构造（Go→前端） |
| Controller | `internal/control/controller.go` | 67+ | Agent 驱动器 |
| Session | `internal/agent/session.go` | 16-26 | 内存消息数组 + JSONL 持久化 |
| useController | `frontend/src/lib/useController.ts` | 1-1761 | 前端状态机 |
| switchTab | `frontend/src/lib/useController.ts` | 1613-1651 | 前端 Tab 切换 |
| loadSessionDataForTab | `frontend/src/lib/useController.ts` | 981-1054 | 两阶段 hydration |
| TabStates | `frontend/src/lib/useController.ts` | 860-865 | 多 Tab 状态 Map |
| TabBar | `frontend/src/components/TabBar.tsx` | 1-300 | Tab 条 UI |
| CodeViewer | `frontend/src/components/CodeViewer.tsx` | 1-62 | 编辑器缝模式 |
| TabMeta (前端) | `frontend/src/lib/types.ts` | 183-213 | 前端 Tab 元数据类型 |
| warmPagination | `frontend/src/lib/transcriptGrouping.ts` | 124-143 | Warm/Cold 层分页 |
| bridge APIs | `frontend/src/lib/bridge.ts` | 124-322 | Wails RPC 接口定义 |
