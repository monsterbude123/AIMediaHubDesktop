# Frontend Contracts: 01-scaffold-foundation

> **变更编号**: 01  
> **阶段**: contract  
> **日期**: 2026-07-06  
> **权威来源**: [spec.md](../specs/spec.md) §5 ASCII 原型 · §7 数据流图 · [ARCHITECTURE.md §4.2](../../../../ARCHITECTURE.md) · [modules/05-shared-module.md](../../../../modules/05-shared-module.md)  
> **对齐**: [domain-models.md](domain-models.md) · [api-contracts.md](api-contracts.md)

---

## 1. 契约总览

```
src/shared/                              ← 01 全部创建
├── api-client.ts                        ★ ApiClient 类
├── events.ts                            ★ EventBus
├── stores/
│   ├── layoutStore.ts                   ★ 布局几何状态
│   └── pluginStore.ts                   ★ 插件状态管理
├── hooks/
│   ├── usePlugin.ts                     ★ 插件自管理 Hook
│   └── useHealth.ts                     ★ Health check Hook
└── types/
    ├── common.ts                        ★ ApiResponse, Pagination, ApiRequestError
    ├── plugin.ts                        ★ PluginInfo, PluginDetail, PluginTagDimension
    └── index.ts                         ★ 统一导出 barrel
```

> **依赖**: 01 不新增前端 npm 依赖。所有能力基于 00 已有的 react/react-router-dom/zustand/@tanstack/react-query/lucide-react。

---

## 2. ApiClient — HTTP 客户端门面

### 2.1 类型定义

```typescript
// src/shared/api-client.ts

import type { ApiResponse, Pagination } from './types/common';

export interface ApiClientConfig {
  baseUrl: string;          // 默认 "http://127.0.0.1:18080/api/v1"
  timeout: number;          // 默认 30000 (ms)
  pluginId?: string | null; // 当前插件 ID（平台 UI 为 null）
}

export class ApiClient {
  private config: ApiClientConfig;

  constructor(config?: Partial<ApiClientConfig>);

  // === 核心方法 ===

  /** GET 请求 */
  get<T>(
    path: string,
    params?: Record<string, string | number | undefined>
  ): Promise<ApiResponse<T>>;

  /** POST 请求 */
  post<T>(
    path: string,
    body?: unknown
  ): Promise<ApiResponse<T>>;

  /** PUT 请求 */
  put<T>(
    path: string,
    body?: unknown
  ): Promise<ApiResponse<T>>;

  /** DELETE 请求 */
  delete<T>(
    path: string
  ): Promise<ApiResponse<T>>;

  /** PATCH 请求 */
  patch<T>(
    path: string,
    body?: unknown
  ): Promise<ApiResponse<T>>;

  /** 创建 SSE 连接 */
  createEventSource(path: string, params?: Record<string, string>): EventSource;

  // === 插件上下文管理 ===

  /** 设置当前插件身份 */
  setPluginContext(pluginId: string | null): void;

  /** 获取当前插件 ID */
  getPluginId(): string | null;
}
```

### 2.2 行为契约

| 行为 | 契约 |
|------|------|
| **baseUrl 拼接** | `get('/health')` → `fetch('http://127.0.0.1:18080/api/v1/health')` |
| **Query params** | `get('/plugins', { page: 1, status: 'enabled' })` → `?page=1&status=enabled` |
| **X-Plugin-ID Header** | 如果 `pluginId` 非空，所有请求自动附加 `X-Plugin-ID: {pluginId}` |
| **超时** | 默认 30s，通过 `AbortController` 实现 |
| **错误处理** | HTTP status ≥ 400 或网络错误 → 抛出 `ApiRequestError` |
| **JSON 解析** | 自动 `response.json()` → 检查 `success` 字段 |
| **request_id** | 从响应的 `request_id` 提取，注入到 `ApiRequestError` 用于日志关联 |

### 2.3 错误类型

```typescript
// src/shared/types/common.ts

export class ApiRequestError extends Error {
  /** 后端错误码（如 501001） */
  readonly code: number;
  /** 错误级别 */
  readonly severity: 'critical' | 'error' | 'warning' | 'info';
  /** HTTP 状态码 */
  readonly status: number;
  /** 请求 ID（用于日志关联） */
  readonly requestId: string;

  constructor(params: {
    code: number;
    severity: string;
    message: string;
    status: number;
    requestId: string;
  });
}
```

### 2.4 模块级单例

```typescript
// 平台 UI 使用的默认实例（pluginId = null）
export const apiClient = new ApiClient();

// 插件模块中:
// import { apiClient } from '@shared/api-client';
// apiClient.setPluginContext('drama-bench');
// const res = await apiClient.get<PluginInfo[]>('/plugins');
```

---

## 3. EventBus — 事件总线

### 3.1 类型定义

```typescript
// src/shared/events.ts

export type EventPayloads = {
  'plugin:enabled':  { plugin_id: string };
  'plugin:disabled': { plugin_id: string };
  // 后续 change 扩展:
  // 'task:started':    { taskId: string };
  // 'task:progress':   { taskId: string; progress: number; message: string };
  // 'task:completed':  { taskId: string; result: unknown };
  // 'task:failed':     { taskId: string; error: string };
  // 'asset:created':   Asset;
  // 'scan:completed':  { mountId: string; totalFiles: number; newFiles: number };
};

export type EventName = keyof EventPayloads;

export class EventBus {
  private target: EventTarget;

  constructor();

  /** 订阅事件 */
  on<E extends EventName>(
    event: E,
    handler: (payload: EventPayloads[E]) => void
  ): () => void;

  /** 取消订阅（便捷方法，等价 on() 返回的 cleanup 函数） */
  off<E extends EventName>(
    event: E,
    handler: (payload: EventPayloads[E]) => void
  ): void;

  /** 发送事件（由 SSE 桥接层调用，插件不应直接 emit） */
  emit<E extends EventName>(event: E, payload: EventPayloads[E]): void;
}

/** 全局单例 */
export const eventBus = new EventBus();
```

### 3.2 行为契约

| 行为 | 契约 |
|------|------|
| **订阅** | `const unsub = eventBus.on('plugin:enabled', (p) => { ... })` → 返回取消函数 |
| **取消订阅** | 调用返回的 `unsub()` 或 `eventBus.off('plugin:enabled', handler)` |
| **多次订阅** | 同一 handler 多次订阅 → 触发多次（与 DOM addEventListener 行为一致） |
| **错误隔离** | 单个 handler 抛异常不阻塞其他 handler |
| **底层实现** | 基于 `window.EventTarget` + `CustomEvent` |

### 3.3 使用示例

```typescript
// 在插件组件中:
import { eventBus } from '@shared/events';

function MyPlugin() {
  useEffect(() => {
    const unsub = eventBus.on('plugin:enabled', ({ plugin_id }) => {
      if (plugin_id === 'my-plugin') {
        console.log('我被启用了！');
      }
    });
    return unsub;
  }, []);
}
```

---

## 4. Zustand Stores

### 4.1 layoutStore — 布局几何状态

```typescript
// src/shared/stores/layoutStore.ts
import { create } from 'zustand';

interface LayoutState {
  /** 侧边栏折叠状态 */
  sidebarCollapsed: boolean;
  /** 底部面板打开状态 */
  bottomPanelOpen: boolean;
  /** 底部面板当前 Tab */
  bottomPanelTab: 'tasks' | 'progress' | 'logs' | 'output';
  /** 详情面板当前 Tab */
  detailPanelTab: 'properties' | 'tags' | 'ai_meta';

  // Actions
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleBottomPanel: () => void;
  setBottomPanelTab: (tab: LayoutState['bottomPanelTab']) => void;
  setDetailPanelTab: (tab: LayoutState['detailPanelTab']) => void;
}

export const useLayoutStore = create<LayoutState>((set) => ({
  sidebarCollapsed: false,
  bottomPanelOpen: true,
  bottomPanelTab: 'tasks',
  detailPanelTab: 'properties',

  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  toggleBottomPanel: () => set((s) => ({ bottomPanelOpen: !s.bottomPanelOpen })),
  setBottomPanelTab: (tab) => set({ bottomPanelTab: tab }),
  setDetailPanelTab: (tab) => set({ detailPanelTab: tab }),
}));
```

### 4.2 pluginStore — 插件状态管理

```typescript
// src/shared/stores/pluginStore.ts
import { create } from 'zustand';
import type { PluginInfo } from '../types/plugin';

interface PluginState {
  /** 所有已发现的插件 */
  plugins: PluginInfo[];
  /** 已启用的插件（从 plugins 派生） */
  enabledPlugins: PluginInfo[];
  /** 加载状态 */
  loading: boolean;
  /** 错误信息 */
  error: string | null;

  // Actions
  setPlugins: (plugins: PluginInfo[]) => void;
  updatePlugin: (id: string, updates: Partial<PluginInfo>) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;

  // 派生
  getPluginById: (id: string) => PluginInfo | undefined;
}

export const usePluginStore = create<PluginState>((set, get) => ({
  plugins: [],
  get enabledPlugins() {
    // Zustand 中不直接支持 getter，在 selector 中派生:
    return get().plugins.filter((p) => p.enabled && p.status === 'enabled');
  },
  loading: false,
  error: null,

  setPlugins: (plugins) =>
    set({
      plugins,
      // 同步更新 enabledPlugins
      ...({} as any),
    }),

  updatePlugin: (id, updates) =>
    set((state) => ({
      plugins: state.plugins.map((p) =>
        p.id === id ? { ...p, ...updates } : p
      ),
    })),

  setLoading: (loading) => set({ loading }),
  setError: (error) => set({ error }),

  getPluginById: (id) => get().plugins.find((p) => p.id === id),
}));

// === Selectors（精确订阅，避免交叉重渲染） ===

/** 获取已启用的插件（用于侧边栏菜单渲染） */
export const selectEnabledPlugins = (state: PluginState): PluginInfo[] =>
  state.plugins.filter((p) => p.enabled && p.status === 'enabled');

/** 获取侧边栏菜单项（按 order 排序） */
export const selectSidebarMenuItems = (state: PluginState) =>
  state.plugins
    .filter((p) => p.enabled && p.status === 'enabled')
    .map((p) => ({
      id: p.id,
      label: p.ui_contributions?.sidebar_menu?.label ?? p.name,
      icon: p.ui_contributions?.sidebar_menu?.icon ?? 'box',
      order: p.ui_contributions?.sidebar_menu?.order ?? 999,
      route: `/plugins/${p.id}`,
    }))
    .sort((a, b) => a.order - b.order);
```

### 4.3 Store 使用约定

| 约定 | 说明 |
|------|------|
| **精确订阅** | 使用 `usePluginStore(selectEnabledPlugins)` 而非 `usePluginStore()` 全量订阅 |
| **不存服务端数据** | pluginStore 存的是"当前已知的插件快照"，实际数据源是 `GET /api/v1/plugins` |
| **更新时机** | 插件启用/禁用后调用 `updatePlugin()` + 重新 fetch `GET /api/v1/plugins` |
| **React Query** | 后续 change 中，`GET /api/v1/plugins` 改用 `@tanstack/react-query` 管理缓存 |

---

## 5. Hooks

### 5.1 useHealth

```typescript
// src/shared/hooks/useHealth.ts
import { useState, useEffect } from 'react';
import { apiClient } from '../api-client';
import type { HealthCheckResponse } from '../types/common';

interface UseHealthReturn {
  /** 健康检查结果 */
  health: HealthCheckResponse | null;
  /** 是否正在加载 */
  loading: boolean;
  /** 错误信息 */
  error: string | null;
  /** 手动刷新 */
  refetch: () => Promise<void>;
}

/**
 * Health check Hook
 * - 组件挂载时自动 fetch 一次
 * - 每 30 秒自动轮询
 */
export function useHealth(): UseHealthReturn {
  const [health, setHealth] = useState<HealthCheckResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchHealth = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiClient.get<HealthCheckResponse>('/health');
      if (res.success && res.data) {
        setHealth(res.data);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHealth();
    const interval = setInterval(fetchHealth, 30_000);
    return () => clearInterval(interval);
  }, []);

  return { health, loading, error, refetch: fetchHealth };
}
```

### 5.2 usePlugin

```typescript
// src/shared/hooks/usePlugin.ts
import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '../api-client';
import { usePluginStore, selectEnabledPlugins } from '../stores/pluginStore';
import type { PluginInfo, PluginDetail } from '../types/plugin';

interface UsePluginReturn {
  /** 当前插件信息 */
  plugin: PluginDetail | null;
  /** 所有已启用插件 */
  enabledPlugins: PluginInfo[];
  /** 加载状态 */
  loading: boolean;
  /** 错误信息 */
  error: string | null;
  /** 启用/禁用切换 */
  toggle: (enabled: boolean) => Promise<void>;
  /** 重新扫描 */
  rescan: () => Promise<void>;
}

/**
 * 插件自管理 Hook
 * @param pluginId - 当前插件 ID（从 React Router params 获取）
 */
export function usePlugin(pluginId?: string): UsePluginReturn {
  const [plugin, setPlugin] = useState<PluginDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enabledPlugins = usePluginStore(selectEnabledPlugins);
  const updatePlugin = usePluginStore((s) => s.updatePlugin);

  // 获取插件详情
  const fetchPlugin = useCallback(async () => {
    if (!pluginId) return;
    try {
      setLoading(true);
      setError(null);
      const res = await apiClient.get<PluginDetail>(`/plugins/${pluginId}`);
      if (res.success && res.data) {
        setPlugin(res.data);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, [pluginId]);

  useEffect(() => {
    fetchPlugin();
  }, [fetchPlugin]);

  // 切换启用/禁用
  const toggle = useCallback(async (enabled: boolean) => {
    if (!pluginId) return;
    const res = await apiClient.post<PluginInfo>(`/plugins/${pluginId}/toggle`, { enabled });
    if (res.success && res.data) {
      setPlugin((prev) => prev ? { ...prev, ...res.data! } : null);
      updatePlugin(pluginId, { enabled, status: res.data!.status });
    }
  }, [pluginId, updatePlugin]);

  // 重新扫描
  const rescan = useCallback(async () => {
    await apiClient.post('/plugins/rescan');
    await fetchPlugin();
  }, [fetchPlugin]);

  return { plugin, enabledPlugins, loading, error, toggle, rescan };
}
```

---

## 6. 类型定义（types/）

### 6.1 common.ts

```typescript
// src/shared/types/common.ts
// 与 Rust ApiResponse<T> 1:1 对齐

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: ApiErrorDetail;
  warning?: ApiWarningDetail;
  request_id: string;
  page?: number;
  page_size?: number;
  total?: number;
}

export interface ApiErrorDetail {
  code: number;
  severity: 'critical' | 'error';
  message: string;
}

export interface ApiWarningDetail {
  code: number;
  message: string;
}

export interface HealthCheckResponse {
  status: 'ok' | 'degraded';
  version: string;
  db_connected: boolean;
  uptime_seconds?: number;
}

export interface Pagination {
  page: number;
  page_size: number;
}
```

### 6.2 plugin.ts

```typescript
// src/shared/types/plugin.ts
// 与 Rust PluginInfo / PluginDetail / PluginTagDimension 1:1 对齐

export interface PluginInfo {
  id: string;
  name: string;
  version: string;
  enabled: boolean;
  status: 'enabled' | 'disabled' | 'incompatible' | 'error';
  description?: string;
  permissions: PluginPermission[];
  tag_dimensions: PluginTagDimension[];
  ui_contributions?: PluginUIContributions;
  installed_at: string;
  updated_at: string;
}

export interface PluginDetail extends PluginInfo {
  manifest_json: Record<string, unknown>;
  data_dir?: string;
}

export interface PluginTagDimension {
  key: string;
  name: string;
  parent: string | null;
  preset_values: string[];
}

export interface PluginUIContributions {
  sidebar_menu?: {
    label: string;
    icon: string;
    order: number;
  };
  routes?: string[];
}

export type PluginPermission =
  | 'assets:read'
  | 'assets:write'
  | 'tasks:create'
  | 'tasks:read'
  | 'tasks:cancel'
  | 'tags:read'
  | 'tags:write'
  | 'config:read'
  | 'config:write';

export interface RescanResult {
  scanned: number;
  new: number;
  updated: number;
  unchanged: number;
  failed: number;
}
```

### 6.3 index.ts

```typescript
// src/shared/types/index.ts — 统一导出 barrel
export type {
  ApiResponse,
  ApiErrorDetail,
  ApiWarningDetail,
  HealthCheckResponse,
  Pagination,
} from './common';

export type {
  PluginInfo,
  PluginDetail,
  PluginTagDimension,
  PluginUIContributions,
  PluginPermission,
  RescanResult,
} from './plugin';

export { ApiRequestError } from './common';
```

---

## 7. 前端组件契约

### 7.1 Sidebar — 扩展支持插件动态菜单

```typescript
// src/components/layout/Sidebar.tsx (01 扩展 00 的已有组件)

/**
 * 侧边栏菜单结构:
 *
 * [固定菜单]
 *   🏠 资产浏览    → /
 *   🤖 AI 服务     → /ai-services
 *   📋 任务队列    → /tasks
 *   🏷 标签管理    → /tags
 *   🔌 插件管理    → /plugins
 * ─────────────────  ← 分隔线
 * [动态插件菜单] (从 pluginStore 渲染)
 *   📦 Demo 插件   → /plugins/demo-plugin
 *   📦 视频编辑器  → /plugins/video-editor
 * ─────────────────
 *   ⚙ 设置        → /settings
 */
```

**数据流**:

```
pluginStore.selectSidebarMenuItems()
  → 返回 { id, label, icon, order, route }[]
  → Sidebar 按 order 排序渲染
  → 插件启用/禁用 → pluginStore 更新 → Sidebar 自动重渲染
```

### 7.2 PluginManager — 插件管理页面

```typescript
// src/components/plugins/PluginManager.tsx

/**
 * Props: 无（自包含组件，从 pluginStore + API 获取数据）
 *
 * 功能:
 * - 搜索框: 前端模糊过滤 id/name
 * - 插件列表: 表格展示（名称/版本/状态/权限/操作）
 * - 启用/禁用开关: POST /api/v1/plugins/:id/toggle
 * - 详情面板: 点击展开，显示 manifest 完整信息
 * - 重新扫描按钮: POST /api/v1/plugins/rescan
 *
 * 状态栏: 🟢 已连接 | 插件 N | 已启用 M | 已禁用 K | 错误 E
 */
```

### 7.3 PluginOutlet — 插件路由出口

```typescript
// src/components/plugins/PluginOutlet.tsx

/**
 * 插件路由出口组件，包含:
 * - React.Suspense: 懒加载插件入口组件时的 Loading 状态
 * - ErrorBoundary: 插件崩溃不影响整个应用
 *
 * 使用方式 (App.tsx):
 * <Route path="/plugins/:pluginId/*" element={<PluginOutlet />} />
 */
```

---

## 8. 与后端契约的对齐验证

| 前端类型/接口 | 后端对应 | 对齐状态 |
|--------------|----------|----------|
| `ApiResponse<T>` | `models::common::ApiResponse<T>` | ✅ 字段 1:1 |
| `PluginInfo` | `models::PluginInfo` (impl Serialize) | ✅ 字段 1:1 |
| `PluginDetail` | `models::PluginDetail` | ✅ 字段 1:1 |
| `PluginTagDimension` | `models::PluginTagDimension` | ✅ 字段 1:1 |
| `HealthCheckResponse` | `models::HealthCheckResponse` | ✅ 字段 1:1 |
| `RescanResult` | API 响应 `data` 字段 | ✅ 字段 1:1 |
| `ApiRequestError` | `AppError::into_response()` | ✅ code/severity/message/request_id 对齐 |
| `ApiClient.get('/health')` | `GET /api/v1/health` | ✅ |
| `ApiClient.get('/plugins')` | `GET /api/v1/plugins` | ✅ |
| `ApiClient.post('/plugins/:id/toggle')` | `POST /api/v1/plugins/:id/toggle` | ✅ |
| `eventBus.on('plugin:enabled')` | broadcast `PluginEnabled` → SSE | ✅ 事件名对齐 |
