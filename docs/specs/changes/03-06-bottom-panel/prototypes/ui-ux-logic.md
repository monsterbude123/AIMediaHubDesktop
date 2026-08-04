---
layer: fact
---

# 底部面板 — UI/UX 交互逻辑

> **Change**: 03-06-bottom-panel | **配对**: design-prompt.md（视觉规范）
> **视觉源**: [`aigc-desktop-ui.design/pages/bottom-panel.html`](../../../../../aigc-desktop-ui.design/pages/bottom-panel.html)（标题: 底部面板 — AIGC Media Hub）

## 引用的 HTML 文件

| 角色 | 文件 | `<title>` | 用途 |
|------|------|-----------|------|
| 主页面 | `bottom-panel.html` | 底部面板 — AIGC Media Hub | BottomPanel — 日志/终端/输出/问题/任务队列多 Tab 容器，h-36 默认高度 |

## 1. 组件树（含 Tailwind Class）

```
BottomPanel                          # h-36 bg-[#11151C] border-t border-[#1E2430] flex flex-col
├── DragHandle                       # h-[3px] bg-[#1E2430] hover:bg-[#22C55E] cursor-ns-resize transition-colors duration-150
├── BottomTabBar                     # h-9 flex items-center gap-0 border-b border-[#1E2430] px-2
│   ├── Tab[logs]                    # h-full px-3 flex items-center gap-1.5 text-sm cursor-pointer
│   │   ├── TabIcon                  # w-4 h-4 (Lucide ScrollText)
│   │   └── TabLabel                 # text-sm text-foreground (active) | text-muted-foreground (inactive)
│   │                               # active: border-b-2 border-[#22C55E] -mb-[1px] (2px primary bottom border)
│   ├── Tab[terminal]                # h-full px-3 flex items-center gap-1.5 text-sm cursor-pointer text-muted-foreground
│   │   ├── TabIcon                  # w-4 h-4 (Lucide Terminal)
│   │   └── TabLabel                 # "终端"
│   ├── Tab[output]                  # h-full px-3 flex items-center gap-1.5 text-sm cursor-pointer text-muted-foreground
│   │   ├── TabIcon                  # w-4 h-4 (Lucide FileOutput)
│   │   └── TabLabel                 # "输出"
│   ├── Tab[problems]                # h-full px-3 flex items-center gap-1.5 text-sm cursor-pointer text-muted-foreground
│   │   ├── TabIcon                  # w-4 h-4 (Lucide AlertCircle)
│   │   ├── TabLabel                 # "问题"
│   │   └── TabBadge[error]          # ml-1 h-4 min-w-[18px] px-1 rounded-full bg-red-500/15 text-red-400
│   │                               # text-[10px] font-medium flex items-center justify-center
│   ├── Tab[queue]                   # h-full px-3 flex items-center gap-1.5 text-sm cursor-pointer text-muted-foreground
│   │   ├── TabIcon                  # w-4 h-4 (Lucide ListTodo)
│   │   ├── TabLabel                 # "任务队列"
│   │   └── TabBadge[info]          # ml-1 h-4 min-w-[18px] px-1 rounded-full bg-blue-500/15 text-blue-400
│   │                               # text-[10px] font-medium flex items-center justify-center
│   └── CollapseButton              # ml-auto h-7 w-7 flex items-center justify-center rounded hover:bg-[#1E2430]
│                                   # text-muted-foreground hover:text-foreground transition-colors
│                                   # icon: ▼ (expanded) / ▶ (collapsed)
│
└── ContentArea                      # flex-1 min-h-0 overflow-hidden
    │                                # 仅渲染 activeTab 对应的一个子组件（条件渲染，非 display:none）
    │
    ├── [activeTab === 'logs']
    │   └── LogsView                 # h-full flex flex-col bg-[#11151C]
    │       ├── SseReconnectBanner   # 条件渲染: sseStatus !== 'connected'
    │       │                        # 4 变体样式见 §4 SSE 状态机
    │       ├── LogFilterBar         # h-8 flex items-center gap-2 px-3 border-b border-[#1E2430]
    │       │   ├── LevelSelect      # w-28 h-7 (shadcn Select)
    │       │   │                    # 选项: 全部/INFO/DEBUG/WARN/ERROR
    │       │   │                    # chip 着色: ERROR→bg-red-500/10 border-red-500/30 text-red-400
    │       │   │                    #            WARN→bg-yellow-500/10 border-yellow-500/30 text-yellow-400
    │       │   ├── SourceMultiSelect # w-40 h-7 (shadcn Popover + Command)
    │       │   │                    # 9 源: Axum/Scanner/DB/Asset/Plugin/AIGC/HTTP/Diagnostic/SSE
    │       │   │                    # 每选中项→ Badge chip + ✕
    │       │   ├── SearchInput      # flex-1 max-w-md h-7 (shadcn Input + 200ms debounce)
    │       │   │                    # placeholder="搜索消息文本"
    │       │   │                    # 有内容时右侧 ✕ 清除按钮
    │       │   └── AutoScrollToggle # ml-auto h-7 flex items-center gap-1 text-xs text-muted-foreground cursor-pointer
    │       │                        # icon: 🔄 (on) / ⏸ (off)
    │       ├── LogList              # flex-1 min-h-0 overflow-hidden
    │       │   └── Virtuoso<LogEntry>  # react-virtuoso, totalCount=filteredLogs.length
    │       │       │                   # itemContent → LogRow
    │       │       │                   # followOutput={autoScroll ? 'smooth' : false}
    │       │       │                   # atBottomStateChange → 控制 autoScroll
    │       │       └── LogRow       # flex h-6 items-center gap-2 px-3 font-mono text-xs cursor-pointer
    │       │           │            # 默认: bg-transparent border-l-2 border-transparent
    │       │           │            # 选中: bg-accent/20 border-l-2 border-accent
    │       │           │            # hover: bg-[#1E2430]/50
    │       │           ├── Time     # w-16 text-muted-foreground flex-shrink-0 select-none
    │       │           │            # format: HH:MM:SS
    │       │           ├── Level    # w-12 font-bold flex-shrink-0 select-none
    │       │           │            # INFO:text-blue-400 DEBUG:text-muted-foreground
    │       │           │            # WARN:text-yellow-400 ERROR:text-red-400
    │       │           ├── Source   # w-16 text-muted-foreground flex-shrink-0 truncate
    │       │           └── Message  # flex-1 truncate text-foreground
    │       │
    │       └── LogToolBar           # h-8 flex items-center justify-between px-3 border-t border-[#1E2430]
    │           ├── ActionGroup      # flex items-center gap-2
    │           │   ├── ClearButton  # h-7 text-xs (shadcn Button variant=ghost size=sm)
    │           │   │                # 🗑 清空日志 → AlertDialog 确认 → DELETE /api/logs
    │           │   ├── CopyButton   # h-7 text-xs, disabled=!selectedEntry
    │           │   │                # 📋 复制选中 (N) → 复制完整 JSON to clipboard
    │           │   ├── ExportJsonBtn # h-7 text-xs (shadcn DropdownMenu)
    │           │   │                # ⬇ 导出 JSON → GET /api/logs/export?format=json
    │           │   └── ExportTextBtn # h-7 text-xs
    │           │                    # ⬇ 导出 Text → GET /api/logs/export?format=text
    │           └── CountDisplay     # text-xs text-muted-foreground select-none
    │                                # 正常: "10,000 条 | 已加载 8,432"
    │                                # 过滤: "10,000 条 | 过滤后 9"
    │                                # 离线: "10,000 条 | 离线"
    │                                # loading: "连接中..."
    │
    ├── [activeTab === 'terminal']
    │   └── PlaceholderBox           # h-full flex flex-col items-center justify-center gap-3
    │       ├── Icon                 # w-10 h-10 text-muted-foreground/40 (Lucide Terminal)
    │       └── Text                 # text-sm text-muted-foreground "终端功能即将上线"
    │
    ├── [activeTab === 'output']
    │   └── PlaceholderBox           # h-full flex flex-col items-center justify-center gap-3
    │       ├── Icon                 # w-10 h-10 text-muted-foreground/40 (Lucide FileOutput)
    │       └── Text                 # text-sm text-muted-foreground "输出面板即将上线"
    │
    ├── [activeTab === 'problems']
    │   └── ProblemsView            # h-full flex flex-col bg-[#11151C]
    │       ├── ProblemsFilter       # h-8 flex items-center gap-2 px-3 border-b border-[#1E2430]
    │       │   ├── LevelToggle      # ToggleGroup: ERROR/WARN/INFO/DEBUG
    │       │   ├── SourceFilter     # Dropdown: 按诊断来源模块
    │       │   └── ResolvedFilter   # ToggleGroup: 全部/未解决/已解决
    │       ├── ProblemsTable        # flex-1 overflow-auto
    │       │   │                    # 4 列: LevelEmoji | Description(truncate) | Source | Time(倒序)
    │       │   │                    # 行 hover: bg-[#1E2430]/50 + 右侧快捷按钮
    │       │   │                    # 行选中: bg-accent/20 border-l-2 border-accent
    │       │   └── ProblemDetail    # 条件渲染: 选中某问题后展开
    │       │       ├── 完整描述
    │       │       ├── 关联日志摘要
    │       │       └── 建议修复方案
    │       └── ProblemsToolbar      # h-8 flex items-center gap-2 px-3 border-t border-[#1E2430]
    │           ├── ClearResolvedBtn # 清除已解决
    │           ├── CopySelectedBtn  # 复制选中
    │           └── ExportZipBtn     # 导出 ZIP
    │
    └── [activeTab === 'queue']
        └── QueueView               # h-full flex flex-col bg-[#11151C] p-3 overflow-auto
            ├── QueueSummary        # flex gap-3 mb-2
            │   ├── ActiveCount     # text-sm "活跃: N"
            │   └── TypeBreakdown   # 按任务类型分布 chips
            ├── MiniTaskList        # flex-1, 最多 5 条活跃任务
            │   └── MiniTaskRow     # flex h-6 items-center gap-2 text-xs font-mono
            │       ├── StatusDot   # w-2 h-2 rounded-full (green=运行中, yellow=排队)
            │       ├── TaskType    # text-muted-foreground w-20
            │       └── TaskTitle   # flex-1 truncate
            └── QueueEmptyState     # 条件渲染: tasks.length === 0
                                    # h-full flex flex-col items-center justify-center gap-3
                                    # clock icon + "暂无活动任务"
```

---

## 2. 交互状态表

### 2.1 BottomPanel 全局状态

| 状态 | 触发条件 | 过滤栏 | 内容区 | 工具栏 | StatusBar | SSE 连接 |
|------|---------|--------|--------|--------|-----------|---------|
| **折叠** | 用户点击 ▼ → 面板关闭 | — | 不渲染 | — | 折叠按钮 ▶ | 关闭 |
| **展开+日志 Tab** | activeTab='logs' + 展开 | 可用 | LogStream | 可用 | 🟢 已连接 | 建立 |
| **展开+非日志 Tab** | activeTab≠'logs' + 展开 | — | 对应内容 | — | 🟢 已连接 | 关闭 |
| **拖拽中** | mousedown DragHandle | — | 实时跟随鼠标 | — | — | 保持当前态 |
| **高度<150px** | 拖拽到 <150px | 折叠为图标菜单 | 压缩 | 折叠为图标 | — | 保持当前态 |

### 2.2 日志 Tab — 5 态完整合订

| 状态 | sseStatus | 过滤栏 | 列表区 | 工具栏 | 计数 | StatusBar |
|------|-----------|--------|--------|--------|------|-----------|
| **Loading** | `connecting` | ✅ 渲染但无效 | 骨架占位 + "⏳ 正在连接..." | 全部 disabled | "连接中..." | 🟢 已连接 |
| **Empty** | `connected` | ✅ 可用 | "📋 暂无日志记录" 居中占位 | 全部 disabled | "0 条 \| 已加载 0" | 🟢 已连接（0 问题） |
| **Normal** | `connected` | ✅ 可用 | react-virtuoso 虚拟滚动 | 全部可用 | "N 条 \| 已加载 M" | 🟢 已连接（N 问题） |
| **SSE Disconnected** | `disconnected` / `reconnecting` | ✅ 可用 | 历史日志保留（新日志冻结） | 复制/导出可用 | "N 条 \| 离线" | 🔴 离线 |
| **Error (5xx)** | `error` | ✅ 渲染但无效 | "⚠️ 无法加载日志" + 重试/复制诊断 | 全部 disabled | "错误 503" | 🟢 已连接（— 问题） |

### 2.3 过滤栏交互

| 元素 | 触发 | 反馈 | 数据流 | 关联 |
|------|------|------|--------|------|
| LevelSelect 单选 | 点击选级别 | chip 着色（ERROR=红/WARN=黄等）；列表即时过滤（前端） | `logFilter.level` → `filteredLogs` | E3, S4 |
| SourceMultiSelect 多选 | 点 ▼ → Popover → 勾选复选框 | Badge chip 出现，带 ✕；可逐项移除 | `logFilter.sources: Set<string>` → `filteredLogs` | E3, S4 |
| SearchInput 关键字 | 输入文本 | 200ms debounce → 列表过滤（case-insensitive substring） | `logFilter.keyword` → `filteredLogs` | E3, S4 |
| SearchInput 清除 | 点击 ✕ | 文本清空，列表恢复（保留其他过滤） | `logFilter.keyword = ''` | S4 |
| AutoScrollToggle | 点击切换 | 🔄 ↔ ⏸ 图标切换；关闭时新日志在顶部插入 | `autoScroll: boolean` | S3 |
| 过滤后无匹配 | 过滤结果 0 条 | 列表区显示 "(无匹配日志)" | — | S4 |

---

## 3. 数据流

### 3.1 日志流数据管线

```
后端 ring buffer (SQLite, 10,000 条上限, broadcast cap 1024)
  │
  ├── GET /api/logs/stream (SSE) ──▶ EventSource
  │     │                            │
  │     │  onmessage ────────────────┤ parse JSON → LogEntry
  │     │                            │
  │     │  onerror ─────────────────┤ sseStatus 状态机变更（见 §4）
  │     │                            │
  │     ▼                            ▼
  │  JSON {"level":"INFO","source":"Axum","message":"...","timestamp":"..."}
  │                                   │
  │                                   ▼
  │                              logs: LogEntry[] (zustand store, ring buffer)
  │                                   │
  │                                   ├── filterLevels (单选: '' | 'INFO'|'DEBUG'|'WARN'|'ERROR')
  │                                   ├── filterSources (多选: Set<string>)
  │                                   ├── filterKeyword (substring, case-insensitive)
  │                                   └── autoScroll (boolean)
  │                                   │
  │                                   ▼
  │                              filteredLogs: LogEntry[] (useMemo, < 16ms for 10,000)
  │                                   │
  │                                   ▼
  │                              react-virtuoso Virtuoso (followOutput 受 autoScroll 控制)
  │
  ├── GET /api/logs ────────────────▶ 初始加载（SSE 断线恢复时批量补全）
  ├── DELETE /api/logs ─────────────▶ 清空 ring buffer (前端同步清空 logs[])
  └── GET /api/logs/export?format=json|text ──▶ browser download
```

### 3.2 store 结构

```typescript
// usePanelStore (zustand)
interface PanelState {
  bottomPanelOpen: boolean;           // 折叠/展开
  bottomPanelHeight: number;          // px, 持久化 localStorage key: "bottom-panel-height"
  activeBottomTab: 'logs' | 'terminal' | 'output' | 'problems' | 'queue';
  isDragging: boolean;                // 拖拽中
}

// useLogStream (zustand)
interface LogStreamState {
  logs: LogEntry[];                   // 环形缓冲区，max 10,000
  sseStatus: 'connecting' | 'connected' | 'disconnected' | 'reconnecting' | 'error';
  reconnectAttempts: number;          // ≥ 3 停止自动重试
  filterLevel: '' | 'INFO' | 'DEBUG' | 'WARN' | 'ERROR';
  filterSources: Set<string>;         // 9 源: Axum/Scanner/DB/Asset/Plugin/AIGC/HTTP/Diagnostic/SSE
  filterKeyword: string;
  autoScroll: boolean;                // 默认 true
  selectedEntry: LogEntry | null;     // 单击选中
  // computed
  filteredLogs: LogEntry[];           // useMemo: AND 过滤
}

// useProblemsStore (zustand)
interface ProblemsState {
  problems: Problem[];
  selectedProblemIds: Set<string>;
  exportStatus: 'idle' | 'collecting' | 'zipping' | 'done' | 'error';
}
```

### 3.3 SSE 生命周期与 Tab 切换

```
activeTab === 'logs' + panelOpen === true
  → useEffect: new EventSource('/api/logs/stream')
  → sseStatus = 'connecting'

activeTab !== 'logs' OR panelOpen === false
  → useEffect cleanup: eventSource.close()
  → sseStatus 不变（保留状态用于下次恢复）

快速切换 (logs→problems→logs, < 200ms)
  → debounce: 不建立/关闭连接，防竞态
```

---

## 4. SSE 重连状态机

### 4.1 状态图

```
                        EventSource.open
        ┌──────────────────────────────────┐
        │                                  │
        ▼                                  │
  ┌───────────┐  onerror         ┌─────────────────┐
  │ connected │─────────────────▶│   disconnected  │
  │  (正常)    │                  │ (黄色横幅, 倒计时)│
  └───────────┘                  └───────┬─────────┘
        ▲                               │
        │                  ┌────────────┼────────────┐
        │                  │ 手动点重连  │ 倒计时归零 │
        │                  ▼            ▼            │
        │          ┌──────────────────────────────┐  │
        │          │       reconnecting           │◀─┘
        │          │ (蓝色横幅, spinner, backoff) │
        │          └──────────────┬───────────────┘
        │                         │
        │              ┌──────────┴──────────┐
        │              │ 成功                  │ 失败 + attempts < 3
        │              ▼                      ▼
        │    ┌──────────────┐    ┌──────────────────────────┐
        │    │  connected   │    │     reconnecting          │
        │    │(绿横幅 2s消失)│    │ (再次尝试, backoff递增)  │
        └────┴──────────────┘    └──────────┬───────────────┘
                                            │ 失败 + attempts ≥ 3
                                            ▼
                                  ┌──────────────────┐
                                  │      error       │
                                  │ (红色横幅, 仅手动)│
                                  │ [手动重试][停止]  │
                                  └──────┬───────────┘
                                         │ 手动点重试 → reconnecting
                                         │ 点停止 → EventSource.close()
```

### 4.2 状态转换表

| 当前状态 | 事件 | 下一状态 | 横幅 | 自动动作 |
|---------|------|---------|------|---------|
| `connecting` | SSE open | `connected` | 无 | 开始接收日志 |
| `connecting` | SSE error | `disconnected` | 变体 A（黄色） | 启动 backoff 定时器 |
| `connected` | SSE error | `disconnected` | 变体 A（黄色） | 启动 backoff 定时器 |
| `disconnected` | 定时器到期 | `reconnecting` | 变体 B（蓝色+spinner） | new EventSource() |
| `disconnected` | 用户点 "重连" | `reconnecting` | 变体 B（蓝色+spinner） | 清除定时器, new EventSource() |
| `reconnecting` | SSE open | `connected` | 变体 C（绿色 2s→消失） | 批量补全错过的日志 |
| `reconnecting` | SSE error + attempts < 3 | `disconnected` | 变体 A（黄色, N+1/3） | backoff: 1s→2s→4s |
| `reconnecting` | SSE error + attempts ≥ 3 | `error` | 变体 D（红色） | 停止自动重连 |
| `error` | 用户点 "手动重试" | `reconnecting` | 变体 B（蓝色+spinner） | reset attempts=0, new EventSource() |
| `error` | 用户点 "停止重连" | `error` (terminal) | 移除横幅 | EventSource.close() |

### 4.3 Backoff 策略

```
attempt 1 → 1s 后重连
attempt 2 → 2s 后重连
attempt 3 → 4s 后重连
attempt ≥ 3 → 停止自动重连，切到 error 态（仅手动重试）
```

### 4.4 4 变体渲染

```typescript
type SseBannerVariant = 'disconnected' | 'reconnecting' | 'success' | 'error';

const bannerConfig: Record<SseBannerVariant, {
  bg: string; icon: string; text: string; actions: string[];
}> = {
  disconnected: {
    bg: 'bg-yellow-500/10 text-yellow-400',
    icon: '⚠️',
    text: `SSE 连接断开，正在重连 (attempt ${attempts}/3) ...`,
    actions: ['✕ 隐藏'],
  },
  reconnecting: {
    bg: 'bg-blue-500/10 text-blue-400',
    icon: '🔄',
    text: '正在重连...',
    actions: [],
  },
  success: {
    bg: 'bg-green-500/10 text-green-400',
    icon: '✓',
    text: `SSE 已重新连接（错过 ${missedCount} 条日志）`,
    actions: ['✕ 关闭'],  // 2s auto-dismiss
  },
  error: {
    bg: 'bg-red-500/10 text-red-400',
    icon: '❌',
    text: 'SSE 重连失败 (3/3)',
    actions: ['🔄 手动重试', '⏸ 停止重连', '✕ 隐藏'],
  },
};
```

---

## 5. 键盘快捷键

| 快捷键 | 作用域 | 行为 |
|--------|--------|------|
| `Ctrl+J` | 全局 | 切换面板折叠/展开 |
| `Ctrl+Shift+L` | 全局 | 展开面板 + 切到日志 Tab |
| `Ctrl+Shift+P` | 全局 | 展开面板 + 切到问题 Tab |
| `↑` / `↓` | LogList 聚焦时 | 移动选中行（上下一条日志） |
| `Enter` | LogList 选中行时 | 复制选中行到剪贴板 |
| `Esc` | LogList 选中行时 | 取消选中 |
| `Ctrl+K` | LogList 聚焦时 | 聚焦关键字搜索框 |
| `Ctrl+A` | LogList 聚焦时 | 全选（切换到 Problems 批量选择模式） |

---

## 6. 响应式行为

### 6.1 断点行为矩阵

| 行为 | Desktop (≥1280px) | Compact (1024–1279px) | Narrow (800–1023px) | Mobile (<800px) |
|------|------------------|----------------------|---------------------|-----------------|
| Tab 显示 | 图标+文字+badge | 仅图标+badge | 仅图标+badge | 仅图标 |
| TabBadge | 显示数字 | 显示数字 | 显示数字 | 显示数字 |
| FilterBar | 完整内联 | 折叠为弹出菜单 | 折叠为弹出菜单 | 折叠为弹出菜单 |
| 日志行列 | 时间+级别+源+消息 | 时间+级别+消息 | 时间+级别+消息 | 时间+消息 |
| 工具栏 | 完整 4 按钮+计数 | 完整 | 精简:仅清空+计数 | 精简:仅计数 |
| 面板定位 | 底部 dock | 底部 dock | 底部 dock | 全屏 Sheet (60vh) |

### 6.2 日志行列精简规则

```
Desktop: [HH:MM:SS] [LEVEL] [SOURCE] [message........]
Compact: [HH:MM:SS] [LEVEL] [message.................]
Narrow:  [HH:MM:SS] [LEVEL] [message.................]
Mobile:  [HH:MM] [message...........................]  (不显示秒)
```

### 6.3 面板高度边界

```
最小值: 120px (clamp 下限)
默认值: 144px (h-36)
最大值: 600px (clamp 上限)
特殊:   诊断页 (problems Tab 激活) 建议 160px (h-40)

触发高度 < 150px:
  → TabBar: 隐藏文字，仅图标+badge
  → FilterBar/ToolBar: icon-only 模式
  → LogRow: 仅时间+级别，隐藏 Source+Message
```

### 6.4 窗口 resize 联动

```
window.resize → 若 panelHeight > viewport * 0.5 → 自动调整 = viewport * 0.4
面板折叠时 resize → 无影响（面板不可见）
面板打开时 resize → 仅在超限时触发调整，否则保持用户设定高度
```

---

## 7. 错误与边界

### 7.1 SSE 竞态

| 场景 | 处理 |
|------|------|
| 快速切 Tab (logs→problems→logs <200ms) | debounce 200ms，不建立/关闭连接 |
| 旧 EventSource 未 close 时新连接建立 | useEffect cleanup 确保旧连接 close |
| 断线期间切 Tab → 切回 | 重新建立连接，重连计数重置 |

### 7.2 日志缓冲区

| 场景 | 处理 |
|------|------|
| buffer 满 (10000 条) | shift 最旧条目，virtuoso 基于 index 不受影响 |
| 用户在旧日志区域 + buffer 溢出 | 不强制跳转，保持当前视口 |
| 过滤 + buffer 溢出 | 过滤后再展示，溢出不可见 |

### 7.3 面板高度异常

| 场景 | 处理 |
|------|------|
| localStorage 值超出 120–600 | clamp 到边界 |
| 窗口 resize 导致 >50% 视口 | 自动调整为 40% |
| 拖拽中窗口失焦 | 终止拖拽，使用当前位置 |

### 7.4 数据同步

| 场景 | 处理 |
|------|------|
| 问题被外部删除 | Toast "该问题已被移除"，关闭详情 |
| 批量操作中数据变更 | 操作完成后刷新列表 |
| 导出超时 (>30s) | Toast "导出超时，请重试" |
| ZIP > 100MB | 提示 "文件较大，建议分批导出" |
