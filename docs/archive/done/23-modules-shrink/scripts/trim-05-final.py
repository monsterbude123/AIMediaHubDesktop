#!/usr/bin/env python3
"""23-modules-shrink 05-shared 三次精修: 直接重写整个文件（≤300）"""
import os

BASE = r'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules'
TARGET = 300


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

# 直接重写整个 05 文件（最严格修剪版）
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

**做什么**: 封装所有平台 HTTP API 的调用 + 提供类型安全的 React Hooks + 提供可复用的 UI 组件（AssetPicker、TagSelector 等）+ 提供事件总线（CustomEvent）+ 自动附加 `X-Plugin-ID` Header

**不做什么**: 不包含业务逻辑（只做 API 封装和 UI 组件） + 不在浏览器外运行（依赖浏览器 API） + 不作为 npm 包发布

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
├── hooks/                # useAssets / useTasks / useTags / usePlugin
├── components/           # AssetPicker / TagSelector / TaskProgressCard
└── types/                # asset.ts / task.ts / tag.ts / plugin.ts
```

## 4. api-client.ts 设计

**核心职责**: 封装 `fetch`（base URL + 错误处理 + 超时）+ 自动注入 `X-Plugin-ID` Header + 统一反序列化 + SSE (EventSource) 管理。

**接口**:
```typescript
interface ApiResponse<T> { success: boolean; data: T; total?: number; page?: number; pageSize?: number; error?: { code: number; severity: string; message: string; }; request_id: string; }
class ApiClient {
  get/post/put/patch/delete<T>(...): Promise<T>;
  createEventSource(path: string): EventSource;
}
```

**插件上下文注入（模块级 + React Context 双通道）**:
```
问题: api-client.ts 是共享模块，被多个插件 import。每个插件有不同 plugin_id。
设计: 模块级闭包 + React Context 双通道
  通道1 (模块级): let _pluginId: string | null = null;
    export function setPluginContext(id: string | null) { _pluginId = id; }
    // 工具函数、Web Worker、数据转换层可用
  通道2 (React Context): <PluginContext.Provider value={{ pluginId }}>
    useEffect(() => { setPluginContext(pluginId); return () => setPluginContext(null); }, [pluginId]);
为什么双通道: 纯 Context 方案非 React 代码无法获取 pluginId；模块级方案 import { apiClient } 都带身份；切换插件时 cleanup 重置。
```

## 5. events.ts 设计

### 5.1 Rust → 前端事件桥接（SSE 端点规范）

SSE endpoint 是插件事件系统的唯一通道。**权威定义**，编码时必须严格遵循。

```
端点: GET /api/v1/events/plugin?plugin_id={id}
事件格式 (SSE): event: {type}\\ndata: {json_payload}\\n\\n
心跳: 每 30 秒 event: heartbeat\\ndata: {}\\n\\n
重连: EventSource 标准机制（初始退避 1s，最大 30s）
过滤规则（按 plugin_id）:
  - task:* → 只推送给 task.source == plugin_id 的插件
  - asset:created/deleted → 全局广播
  - plugin:enabled/disabled → 只推送给目标插件
  - scan:completed → 全局广播
```

### 5.2 Logs 端点扩展

Logs Tab 通过 4 端点消费服务端日志（GET 分页 / GET stream SSE / DELETE 清空 / GET 导出）。完整规范见 12-bottom-panel-logs 变更的 `contracts/api-contracts.md`。**INV-LOGS-01/02/03**: ring buffer 10K FIFO、broadcast 1024、事件必含 `target`+`level`。

### 5.3 tracing Layer 模式

自定义 `LogsLayer` 拦截所有 `tracing` 事件，零侵入写入 ring buffer + broadcast 通道（业务模块继续用 `tracing::info!/warn!/error!` 宏）。关键约束: Layer 不能在 async 上下文持有 Mutex，用 `tokio::task::block_in_place` + `parking_lot::Mutex`；LogSource 从 `tracing::Metadata::target()` 推断。

### 5.4 前端事件分发（SSE → EventTarget）

```
SSE 连接层 (api-client.ts 内部): 全局共享 EventSource 连接 + 插件切换断/建 + EventSource 内建自动重连
events.ts 分发层: window EventTarget 本地总线 + SSE 事件→解析 JSON→dispatchEvent(CustomEvent) + addEventListener 订阅
桥梁流程: Rust broadcast → /api/v1/events/plugin → EventSource.onmessage → eventBus.dispatchEvent
```

### 5.5 接口

```typescript
const eventBus = new EventTarget();
function onTaskCompleted(cb: (taskId: string, result: TaskResult) => void): () => void {
  const h = (e: CustomEvent) => cb(e.detail.taskId, e.detail.result);
  eventBus.addEventListener('task:completed', h);
  return () => eventBus.removeEventListener('task:completed', h);
}
function onAssetCreated(cb: (asset: Asset) => void): () => void {
  const h = (e: CustomEvent) => cb(e.detail);
  eventBus.addEventListener('asset:created', h);
  return () => eventBus.removeEventListener('asset:created', h);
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
| `log:new` | 新日志条目 | `LogEntry` 对象 |
| `log:cleared` | 日志清空 | `{ clearedAt, previousCount }` |

## 6. Hooks 设计

```typescript
// useAssets
function useAssets(filter: AssetFilter): { assets: Asset[]; total: number; loading: boolean; error: Error | null; refetch: () => void; loadMore: () => void; }
// useTasks
function useTasks(pluginId?: string): { tasks: AigcTask[]; submit: (req: CreateTaskRequest) => Promise<string>; cancel: (taskId: string) => Promise<void>; subscribe: (taskId: string, onProgress: (p: TaskProgress) => void) => () => void; }
// useTags
function useTags(categoryKey?: string): { categories: TagCategory[]; tags: Tag[]; addTagToAsset: (assetId: number, tagId: number) => Promise<void>; removeTagFromAsset: (assetId: number, tagId: number) => Promise<void>; }
// usePlugin
function usePlugin(): { config: Record<string, unknown>; updateConfig: (partial: Record<string, unknown>) => Promise<void>; id: string; enabled: boolean; }
```

## 7. 可复用组件设计

```
AssetPicker: 多选/筛选/分页弹窗，展示资产网格 → 触发 onSelect(选中的资产列表)
TagSelector: 多维度标签筛选面板（categories + selected + onChange + scope）
TaskProgressCard: 订阅 taskId 的 SSE 事件，进度条 + 状态文案 + 失败重试（compact? 紧凑模式）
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

## 11. 状态管理边界（Zustand / React Query / Hook）

| 层级 | 工具 | 存储内容 | 示例 |
|------|------|----------|------|
| **全局 UI 状态** | Zustand | 跨组件共享 UI 状态 | 侧边栏折叠、主题、语言 |
| **服务端数据缓存** | React Query | 后端 API 数据 | 资产列表、标签维度树、任务列表 |
| **组件临时状态** | `useState` / `useReducer` | 单个组件小范围状态 | 表单输入值、弹窗开关 |

**原则**: 不要用 Zustand 存服务端数据；不要用 React Query 存 UI 状态；Hook 内部状态不要暴露给不相关组件。

## 12. 代码实现路径

**types/** (7 文件): `common.ts` (ApiResponse) + `plugin.ts` (PluginInfo/Manifest/ToggleRequest) + `index.ts` (导出) + `workbench.ts` (ModuleDef/Tab/SplitNode/DropZone) + `workbench-events.ts` + 后续资产/任务/标签类型

**stores/** (5 文件, Zustand 5): `layoutStore` (布局几何 + 响应式断点) + `pluginStore` (列表/菜单/actions) + `workbenchStore` (Tab/分屏树/DnD) + `panelStore` (面板内 Tab) + `moduleRegistryStore` (Map-based)

**hooks/** (6 文件): `useHealth` (轮询) + `usePlugin` (列表/详情/toggle/rescan) + `useResponsive` (matchMedia) + `useDragTab` (拖拽) + `useWorkbenchShortcuts` (快捷键) + 后续 `useAssets/useTasks/useTags`

**核心**: `api-client.ts` (ApiClient 门面: fetch + EventSource + 超时 + 错误处理) + `events.ts` (EventBus) + `utils/dropZone.ts` (九宫格落点)

**components/** (3): `AssetPicker` + `TagSelector` + `TaskProgressCard`（依赖后续阶段后端 API）

> **注**: hooks/components 依赖后续阶段后端 API。

## 12a. 诊断反馈模块 (`src/support/`)

平台级异常诊断与反馈机制，三层分离：`feedback.ts`（数据层：环形缓冲 20 + 去重 Map 3000ms）/ `feedbackNotifier.ts`（行为层：normalizeApiError + report*Error + 全局捕获 + sonner toast）/ `ErrorBoundary.tsx`（视图层：路由级 + 全局兜底双层 + CopyDiagnosticButton）。

**错误归一化管道**: 触发源（ApiClient catch / ErrorBoundary / window.onerror / unhandledrejection / manual）→ 归一化（status=0+timeout→warning; +network-error→error; 4xx→warning; 5xx→error）→ 通知（去重 3000ms + sonner toast + "复制诊断"）→ 诊断（buildFeedbackBundle → serialize → clipboard）。

**ApiClient 回调注入（解耦）**: `ApiClientConfig.onApiError` 在 `request()` catch throw 前调用，零循环依赖。

**ErrorBoundary 双层**: 路由级隔离 + 全局兜底。

> **完整文件清单 + 5 项 Invariants**: 见 07-diagnostic-feedback 变更的 `patch.md` / `specs/diagnostic-feedback.md` / `contracts/api-contracts.md`。

## 13. Phase 范围

**Phase 1 ✅**: api-client 核心 + events 总线 + 类型定义 + 4 hooks + 5 Zustand stores + 3 共享组件 (AssetPicker/TagSelector/TaskProgressCard)

**Phase 2**: 扩展 UI 组件 (TaskForm/ModelSelector/ProviderConfigForm) + SDK 文档生成 (TypeDoc)
"""

c5_new = new_content_5
new_lines = count_lines(c5_new)
print(f'05 重写行数: {new_lines}')

safe_write(f5, c5_new)
verify_no_bom(f5)
assert new_lines <= TARGET, f'05-shared: {new_lines} > {TARGET}'
print(f'✅ 05-shared 三次精修完成: {new_lines} 行')
