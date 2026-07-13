#!/usr/bin/env python3
"""23-modules-shrink: 05-shared 729→≤300 单独执行"""
import os
import sys

BASE = r'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules'
TARGET = 300


def safe_read(path):
    with open(path, 'r', encoding='utf-8') as f:
        return f.read()


def safe_write(path, content):
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write(content)


def verify_no_bom(path):
    with open(path, 'rb') as f:
        head = f.read(3)
    if head == b'\xef\xbb\xbf':
        raise RuntimeError(f'BOM detected in {path}')
    return head


def count_lines(text):
    if not text:
        return 0
    return text.count('\n') + (0 if text.endswith('\n') else 1)


f5 = os.path.join(BASE, '05-shared-module.md')
c5 = safe_read(f5)
print(f'05 起始行数: {count_lines(c5)}')

new_content_5 = """# 模块 5: 平台共享模块

> **版本**: v3.0.0-alpha.23
> **依赖**: 所有后端模块（通过 HTTP API）
> **被依赖**: 所有插件、Workbench App Shell（10-app-shell）

## §0 摘要

- **功能**: 平台共享 API 客户端 + React Hooks + UI 组件 + 类型定义 + Zustand stores
- **职责**: 插件唯一入口（仅 src/shared 暴露给插件）；封装后端通信；可复用 UI
- **DoD**: src/shared/{api-client,hooks,components,types,stores}/* 完整 + 5 端点命名空间

> **何时读**: 写前端 API 调用 / 写共享组件 / 接入 SSE 事件 / 写 Zustand store
> **不读**: 写后端逻辑（不应依赖 src/shared 内部实现）| [返回 INDEX](../INDEX.md)

## 1. 职责边界

共享模块 (`src/shared/`) 是插件与平台通信的**唯一入口**。它是项目内部的共享代码目录，通过 TypeScript path alias (`@shared/*`) 引用，不是外部发布的包。

**做什么**:
- 封装所有平台 HTTP API 的调用
- 提供类型安全的 React Hooks
- 提供可复用的 UI 组件（AssetPicker、TagSelector 等）
- 提供事件总线（CustomEvent），用于平台→插件的通知
- 自动附加 `X-Plugin-ID` Header

**不做什么**:
- 不包含业务逻辑（只做 API 封装和 UI 组件）
- 不在浏览器外运行（依赖浏览器 API）
- 不作为 npm 包发布

## 2. 设计模式

| 模式 | 场景 | 实现 |
|------|------|------|
| **门面模式** | api-client.ts 封装所有 HTTP 请求 | 统一的 fetch wrapper |
| **观察者模式** | events.ts 事件总线 | 浏览器 CustomEvent + EventTarget |

## 3. 目录结构

```
src/shared/
├── api-client.ts        # HTTP 客户端核心
├── events.ts             # 事件总线
├── hooks/
│   ├── useAssets.ts      # 资产查询、筛选
│   ├── useTasks.ts       # 任务提交、进度订阅
│   ├── useTags.ts        # 标签查询、维度管理
│   └── usePlugin.ts      # 插件自管理（配置读写）
├── components/
│   ├── AssetPicker.tsx        # 资产选择弹窗
│   ├── TagSelector.tsx        # 标签选择器
│   └── TaskProgressCard.tsx   # 任务进度卡片
└── types/
    ├── asset.ts          # Asset, AigcMeta, AssetFilter, ...
    ├── task.ts           # AigcTask, CreateTaskRequest, TaskEvent, ...
    ├── tag.ts            # Tag, TagCategory, ...
    └── plugin.ts         # PluginManifest, PluginInfo, ...
```

## 4. api-client.ts 设计

### 4.1 核心职责

- 封装 `fetch` API，添加统一的 base URL、错误处理、超时
- 自动注入当前插件身份（`X-Plugin-ID` Header）
- 统一反序列化 API 响应
- 创建和管理 SSE 连接 (EventSource)

### 4.2 接口

```typescript
interface ApiResponse<T> {
  success: boolean; data: T;
  total?: number; page?: number; pageSize?: number;
  error?: { code: number; severity: string; message: string; };
  request_id: string;
}

class ApiClient {
  get<T>(path: string, params?: Record<string, string>): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  put<T>(path: string, body?: unknown): Promise<T>;
  patch<T>(path: string, body?: unknown): Promise<T>;
  delete<T>(path: string): Promise<T>;
  createEventSource(path: string): EventSource;
}
```

### 4.3 插件上下文注入（模块级 + React Context 双通道）

```
问题: api-client.ts 是共享模块，被多个插件 import。
      每个插件有不同 plugin_id，api-client 怎么知道当前是谁在调用？

设计: 模块级闭包变量 + React Context 双通道

  通道1 — 模块级 (api-client.ts 内部):
    let _pluginId: string | null = null;
    export function setPluginContext(pluginId: string | null) { _pluginId = pluginId; }
    // 所有方法内部直接读取 _pluginId
    // 不依赖 React，可在工具函数、Web Worker、数据转换层中使用

  通道2 — React Context (App.tsx 中):
    <PluginContext.Provider value={{ pluginId: "drama-bench" }}>
      <DramaBenchApp />
    </PluginContext.Provider>
    // Context 作为便捷入口，在 useEffect 中同步到模块级:
    useEffect(() => { setPluginContext(pluginId); return () => setPluginContext(null); }, [pluginId]);

为什么需要双通道:
  - 纯 Context 方案: 非 React 代码（工具函数、数据处理层）无法获取 pluginId
  - 模块级方案: 任何地方 import { apiClient } 都能正确带身份
  - 切换插件时 _pluginId 被正确重置 → PluginOutlet 的 useEffect cleanup 负责
```

## 5. events.ts 设计

### 5.1 Rust → 前端事件桥接（SSE 端点规范）

SSE endpoint 是插件事件系统的唯一通道。此节为权威定义，编码时必须严格遵循。

```
端点: GET /api/v1/events/plugin?plugin_id={id}

路由注册 (Axum):
  routes.push(axum::routing::get(events_handler).route("/events/plugin", get(events_handler)));

事件格式 (SSE 标准):
  event: {type}\n
  data: {json_payload}\n
  \n

心跳: 每 30 秒 event: heartbeat\ndata: {}\n\n
重连: 前端使用 EventSource 标准重连机制（初始退避 1s，最大 30s）

过滤规则（按 plugin_id）:
  - task:* → 只推送给 task.source == plugin_id 的插件
  - asset:created/deleted → 全局广播
  - plugin:enabled/disabled → 只推送给被启用/禁用的插件
  - scan:completed → 全局广播
```

### 5.2 Logs 端点扩展

Logs Tab 通过 4 端点消费服务端日志（GET 分页 / GET stream SSE / DELETE 清空 / GET 导出）。完整规范见 12-bottom-panel-logs 变更的 `contracts/api-contracts.md`。

> **INV-LOGS-01/02/03**: ring buffer 10K FIFO、broadcast 1024、事件必含 `target`+`level`。

### 5.3 tracing Layer 模式

自定义 `LogsLayer` 拦截所有 `tracing` 事件，零侵入写入 ring buffer + broadcast 通道。业务模块继续用 `tracing::info!/warn!/error!` 宏。

关键约束: Layer 不能在 async 上下文持有 Mutex（防跨 await 锁），用 `tokio::task::block_in_place` + `parking_lot::Mutex`。LogSource 从 `tracing::Metadata::target()` 推断。

### 5.4 前端事件分发（SSE → EventTarget）

```
SSE 连接层 (api-client.ts 内部):
  - 全局共享一个 EventSource 连接到 /api/v1/events/plugin?plugin_id={current}
  - 插件切换时断开旧连接，创建新连接
  - 连接失败 → EventSource 内建自动重连

events.ts 分发层:
  - 基于 window EventTarget 的本地事件总线
  - SSE 收到事件 → 解析 JSON payload → dispatch 给本地 eventBus
  - 插件通过 addEventListener('task:completed', handler) 订阅

桥梁流程:
  Rust broadcast → /api/v1/events/plugin SSE endpoint
    → EventSource.onmessage → 解析 event → eventBus.dispatchEvent(CustomEvent)
```

### 5.5 接口

```typescript
const eventBus = new EventTarget();

function onTaskCompleted(callback: (taskId: string, result: TaskResult) => void): () => void {
  const handler = (e: CustomEvent) => callback(e.detail.taskId, e.detail.result);
  eventBus.addEventListener('task:completed', handler);
  return () => eventBus.removeEventListener('task:completed', handler);
}

function onAssetCreated(callback: (asset: Asset) => void): () => void {
  const handler = (e: CustomEvent) => callback(e.detail);
  eventBus.addEventListener('asset:created', handler);
  return () => eventBus.removeEventListener('asset:created', handler);
}
```

### 5.6 事件清单

| 事件名 | 触发时机 | payload |
|--------|----------|---------|
| `task:started` | 任务开始执行 | `{ taskId }` |
| `task:progress` | 任务进度更新 | `{ taskId, progress, message }` |
| `task:completed` | 任务完成 | `{ taskId, result }` |
| `task:failed` | 任务失败 | `{ taskId, error }` |
| `asset:created` | 新资产入库 | `Asset` 对象 |
| `scan:completed` | 扫描完成 | `{ mountId, totalFiles, newFiles }` |
| `log:new` | 新日志条目 | `LogEntry` 对象（来自 SSE 广播） |
| `log:cleared` | 日志清空 | `{ clearedAt, previousCount }` |

## 6. Hooks 设计

### 6.1 useAssets

```typescript
function useAssets(filter: AssetFilter): {
  assets: Asset[]; total: number; loading: boolean;
  error: Error | null; refetch: () => void; loadMore: () => void;
}
```

### 6.2 useTasks

```typescript
function useTasks(pluginId?: string): {
  tasks: AigcTask[]; submit: (req: CreateTaskRequest) => Promise<string>;
  cancel: (taskId: string) => Promise<void>;
  subscribe: (taskId: string, onProgress: (p: TaskProgress) => void) => () => void;
}
```

### 6.3 useTags

```typescript
function useTags(categoryKey?: string): {
  categories: TagCategory[]; tags: Tag[];
  addTagToAsset: (assetId: number, tagId: number) => Promise<void>;
  removeTagFromAsset: (assetId: number, tagId: number) => Promise<void>;
}
```

### 6.4 usePlugin

```typescript
function usePlugin(): {
  config: Record<string, unknown>;
  updateConfig: (partial: Record<string, unknown>) => Promise<void>;
  id: string; enabled: boolean;
}
```

## 7. 可复用组件设计

### 7.1 AssetPicker

```
Props: multiple, filter, onSelect(assets), onClose
行为: 弹窗模式，展示资产网格，支持搜索/筛选/分页
用于: 剧本创作台选择角色图、视频编辑器选择素材
```

### 7.2 TagSelector

```
Props: categories, selected, onChange, scope
行为: 多维度标签筛选面板，左侧维度列表 + 右侧该维度下的标签值
用于: 资产浏览页的筛选栏、插件内部的资产筛选
```

### 7.3 TaskProgressCard

```
Props: taskId, compact?
行为: 订阅指定 taskId 的 SSE 事件，进度条 + 状态文案 + 失败重试
```

## 8. 类型定义（types/）

类型文件与 Rust 后端的 DTO 保持 1:1 对齐，编译时通过 serde 生成的 JSON Schema 校验一致性。

```
asset.ts:   Asset, AigcMeta, AssetFilter, AssetType, ScanProgress
task.ts:    AigcTask, CreateTaskRequest, TaskResult, TaskProgress, TaskEvent
tag.ts:     Tag, TagCategory, AssetTag
plugin.ts:  PluginManifest, PluginInfo, PluginPermission
```

## 9. tsconfig 配置

```json
{ "compilerOptions": { "paths": { "@shared/*": ["./src/shared/*"] } } }
```

插件中引用：
```typescript
import { useAssets } from '@shared/hooks/useAssets';
import { AssetPicker } from '@shared/components/AssetPicker';
import type { Asset, AigcTask } from '@shared/types';
```

## 10. 错误处理

```typescript
class ApiRequestError extends Error {
  code: number;       // 错误码（如 301002）
  severity: string;   // 错误级别（critical/error/warning/info）
  status: number;     // HTTP 状态码
  requestId: string;  // 请求 ID（用于日志关联）
}
```

插件捕获后可以选择展示 Toast、日志记录、或忽略（根据 severity）。

## 11. 状态管理边界（Zustand / React Query / Hook）

| 层级 | 工具 | 存储内容 | 示例 |
|------|------|----------|------|
| **全局 UI 状态** | Zustand | 跨组件共享 UI 状态 | 侧边栏折叠、主题、语言 |
| **服务端数据缓存** | React Query | 后端 API 数据，自动缓存/失效 | 资产列表、标签维度树、任务列表 |
| **组件临时状态** | `useState` / `useReducer` | 单个组件小范围状态 | 表单输入值、弹窗开关 |

**原则**: 不要用 Zustand 存服务端数据；不要用 React Query 存 UI 状态；Hook 内部状态不要暴露给不相关组件。

## 12. 代码实现路径

| 文件 | 职责 | 状态 |
|------|------|:--:|
| `src/shared/api-client.ts` | ApiClient 门面 (fetch + EventSource + 超时 + 错误处理) | ✅ |
| `src/shared/events.ts` | EventBus (SSE 连接管理 + CustomEvent 分发) | ✅ |
| `src/shared/types/common.ts` | ApiResponse\<T\> 泛型接口 | ✅ |
| `src/shared/types/plugin.ts` | PluginInfo / PluginManifest / ToggleRequest | ✅ |
| `src/shared/types/index.ts` | 类型统一导出 | ✅ |
| `src/shared/types/workbench.ts` | Workbench 领域模型 (ModuleDef, Tab, SplitNode, DropZone) | ✅ |
| `src/shared/types/workbench-events.ts` | Workbench CustomEvent 类型 | ✅ |
| `src/shared/stores/layoutStore.ts` | Zustand 5 — 布局几何状态 + 响应式断点 | ✅ |
| `src/shared/stores/pluginStore.ts` | Zustand 5 — 插件列表 + 菜单项 + actions | ✅ |
| `src/shared/stores/workbenchStore.ts` | Zustand 5 — Tab/分屏树/DnD 状态 | ✅ |
| `src/shared/stores/panelStore.ts` | Zustand 5 — 面板内 Tab 切换 | ✅ |
| `src/shared/stores/moduleRegistryStore.ts` | Zustand 5 — 模块注册表 (Map-based) | ✅ |
| `src/shared/hooks/useHealth.ts` | React Hook — GET /api/v1/health 轮询 | ✅ |
| `src/shared/hooks/usePlugin.ts` | React Hook — 插件列表/详情/toggle/rescan | ✅ |
| `src/shared/hooks/useResponsive.ts` | React Hook — matchMedia 响应式断点 | ✅ |
| `src/shared/hooks/useDragTab.ts` | React Hook — Tab 拖拽逻辑 | ✅ |
| `src/shared/hooks/useWorkbenchShortcuts.ts` | React Hook — Workbench 快捷键 | ✅ |
| `src/shared/utils/dropZone.ts` | 九宫格落点计算 (computeDropZone + normalizeZone) | ✅ |

> **注**: 设计文档中的 `useAssets`/`useTasks`/`useTags` hooks 和 `AssetPicker`/`TagSelector`/`TaskProgressCard` 组件依赖后续阶段的后端 API，将在对应阶段实施。

## 12a. 诊断反馈模块 (`src/support/`)

平台级异常诊断与反馈机制，三层分离：

```
src/support/feedback.ts           — 数据层：FeedbackIncident / FeedbackBundle + 环形缓冲(20 条) + 去重 Map(3000ms)
src/support/feedbackNotifier.ts   — 行为层：normalizeApiError + report*Error + installGlobalErrorCapture + sonner toast
src/components/ErrorBoundary.tsx  — 视图层：路由级 + 全局兜底双层 ErrorBoundary + CopyDiagnosticButton
```

**错误归一化管道**:

```
触发源: ApiClient catch / React ErrorBoundary / window.onerror / unhandledrejection / manual
归一化: status=0+timeout → warning; status=0+network-error → error; 4xx → warning; 5xx → error
通知: 去重检查 (3000ms) → sonner toast + "复制诊断" action
诊断: buildFeedbackBundle() → serializeBundleToText() → navigator.clipboard.writeText()
```

**ApiClient 回调注入（解耦）**: `ApiClientConfig.onApiError` 在 `request()` catch 块 throw 之前调用，零循环依赖（不 import feedback 模块）。

**ErrorBoundary 双层**: 路由级隔离单路由崩溃 + 全局兜底捕获 Layout 错误。

> **完整文件清单 + 5 项 Invariants + ErrorBoundary 契约**: 见 07-diagnostic-feedback 变更的 `patch.md` / `specs/diagnostic-feedback.md` / `contracts/api-contracts.md`。

## 13. Phase 范围

| 功能 | Phase 1 ✅ | Phase 2 |
|------|-----------|---------|
| api-client 核心 / events 总线 / 类型定义 | ✅ | — |
| useAssets / useTasks / useTags / usePlugin | ✅ | — |
| AssetPicker / TagSelector / TaskProgressCard | ✅ | — |
| 更多 UI 组件 (TaskForm, ModelSelector, ProviderConfigForm) | — | Phase 2 |
| SDK 文档生成 (TypeDoc) | — | Phase 2 |
"""

c5_new = new_content_5
new_lines_count_5 = count_lines(c5_new)
print(f'05 结束行数: {new_lines_count_5}')

safe_write(f5, c5_new)
verify_no_bom(f5)
assert new_lines_count_5 <= TARGET, f'05-shared: {new_lines_count_5} > {TARGET}'
print(f'✅ 05-shared 修剪完成: {new_lines_count_5} 行')
