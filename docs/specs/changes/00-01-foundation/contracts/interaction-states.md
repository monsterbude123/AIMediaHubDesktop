---
layer: fact
---

# Interaction States Contract — 00-01-foundation 模块

> 权威源：`src/components/00-foundation/*.tsx` + spec.md §Capabilities
> 格式：ADDED（Review） | 变更走 ADDITIVE 流程
> 项目级契约引用：参见 `../../contracts/interaction-states.md`（全局 5 态矩阵、键盘快捷键、响应式断点）

---

## §0 通用约定（继承自项目级契约）

- 5 态：`default` / `hover` / `active` / `empty` / `error`
- 设计令牌：`--aigc-hover` / `--aigc-accent` / `--aigc-sidebar-accent` / `--aigc-success` / `--aigc-warning` / `--aigc-error`
- 紧凑 UI 约束：行高 ≤ 40px，字号 11–14px，可点击元素 ≥ 32px
- 参见 `../../contracts/interaction-states.md` §1 + §5.1

---

## §1 Foundation 5 态覆盖矩阵

| 组件 | Default | Hover | Active | Empty | Error |
|------|---------|-------|--------|-------|-------|
| **ActivityBarIcon** | `text-muted-foreground` | `bg-hover` + 图标颜色 `text-foreground` | `bg-accent text-primary` + 左侧竖条 (`w-0.5 bg-primary`) | — | — |
| **NavLink** | `text-sidebar-foreground` | `bg-hover` | `bg-sidebar-accent text-foreground` | — | — |
| **QuickActionCard** | `bg-card border-border` | `border-primary/30 bg-accent` | 同 hover（click → 触发 `onClick`） | — | — |
| **RecentItem** | 图标 `text-muted-foreground` + 文字 `text-foreground` | `bg-hover` | 同 hover（click → 触发 `onClick`） | — | — |
| **WelcomeHeader** | 正常渲染标题 + 版本徽标 | — | — | 版本号不可为空 | — |
| **WelcomeContent** | 正常渲染所有子组件 | — | — | `modules.length===0` → `EmptyState` | `registryError ! == null` → `EmptyState` + `onRetry` |
| **RecentItemsList** | 正常渲染最近 5 项 | 依赖 `RecentItem` hover | 依赖 `RecentItem` active | `items.length===0` → 整块隐藏 (`return null`) | — |
| **EmptyState** | `TriangleAlert` + 文案 + 按钮 | 按钮 `bg-accent` | 同 hover（click → `onRetry`） | 自身即为空态 | — |
| **ConnectionStatus** | 绿点 "就绪" (default) | — | — | — | — |
| **QuickStartTips** | 3 条快捷键提示 | — | — | 纯静态组件 | — |
| **StatusBar** | 连接点 + 挂载数 + 版本 | — | — | 连接状态不可为空（默认 `disconnected`） | — |

---

## §2 连接状态三态定义

> Consumer: `StatusBar` + `ConnectionStatus`（`src/components/layout/StatusBar.tsx`）

| 状态 | 来源 | 圆点 | 文字 | Consumer 动作 |
|------|------|:---:|------|--------------|
| **connected**（绿） | `/api/v1/health` → `status="ok"` + `db_connected=true` | 🟢 `bg-[#22C55E]` | 就绪 | 所有操作可用 |
| **degraded**（黄） | `/api/v1/health` → `status="degraded"` 或 `db_connected=false` | 🟡 `bg-[#F59E0B]` | 降级 | toast 通知 + 写操作警告 |
| **disconnected**（红） | 10s poll 超时 / 网络不可达 | 🔴 `bg-[#EF4444]` | 离线 | toast 通知 + 写操作 disabled |

**轮询策略**：`DesktopShell` `useEffect` 中 `setInterval(10000)` → `fetch('/api/v1/health')` → 更新 `connectionStatus`。

---

## §3 边界处理

### 3.1 最近打开空态

| 场景 | 行为 |
|------|------|
| `items.length === 0` 且 `isLoading === false` | `RecentItemsList` → `return null`（整块隐藏，不留空白占位） |
| `isLoading === true` | 渲染 5 行 skeleton（`bg-muted animate-pulse h-9`） |

### 3.2 模块注册表超时

| 场景 | 行为 |
|------|------|
| `moduleRegistryStore.loading === true` > 10s | `WelcomeContent` 渲染 spinner（不自动降级为 EmptyState） |
| `moduleRegistryStore.error !== null` | → `EmptyState`（`onRetry` → `moduleRegistryStore.reload()`） |
| `modules.length === 0` 且 `!loading` 且 `!error` | → `EmptyState`（"暂无可用模块"） |

### 3.3 API 降级（健康检查不可达）

| 场景 | 行为 |
|------|------|
| `/api/v1/health` 10s 内无响应 | `connectionStatus` → `disconnected`，所有模块入口可用但 StatusBar 红点 |
| `/api/v1/health` 返回 `degraded` | `connectionStatus` → `degraded`，非关键功能降级 |
| 连续 3 次 poll 失败 | toast "服务连接丢失"（`sonner.error`），不阻塞页面 |

### 3.4 键盘导航

按 `../../contracts/interaction-states.md` §3 全局键盘快捷键（继承）：
- `⌘K` → `openCommandPalette()`（全局）
- `⌘1`–`⌘9` → `activateModule(modules[N-1].id)`（全局）

Foundation 模块专用：
- `Escape` → 关闭 `CommandPalette`（`commandPaletteOpen=false`）

### 3.5 响应式断点

> 参见 `../../contracts/interaction-states.md` §5

| 断点 | Foundation 行为 |
|------|----------------|
| **Desktop** (≥1024px) | 全功能 — ActivityBar + Sidebar + WelcomePage 正常 |
| **Tablet** (640–1023px) | ActivityBar 图标模式（w-12），Sidebar 折叠，RightPanel 隐藏 |
| **Mobile** (<640px) | 底部 TabBar 替代 ActivityBar，WelcomePage 全屏 |

> Tauri 窗口最小 1024px → 主流程仅走 Desktop 路径。Tablet/Mobile 为预留枚举值。

---

## §4 状态驱动渲染决策树（WelcomeContent 专用）

```
WelcomeContent mount
  │
  ├── registryLoading === true
  │     → 渲染 spinner（无限旋转）
  │
  ├── registryError !== null || modules.length === 0
  │     → 渲染 EmptyState(onRetry)
  │
  └── 正常（有模块、无错误）
        ├── WelcomeHeader(version)
        ├── 4× QuickActionCard（2×2 Grid）
        ├── RecentItemsList(items, isLoading, onItemClick)  // 空则隐藏
        └── QuickStartTips()
```
