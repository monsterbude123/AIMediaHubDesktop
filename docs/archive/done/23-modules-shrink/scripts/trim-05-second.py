#!/usr/bin/env python3
"""23-modules-shrink 05-shared 二次精修: 382→≤300"""
import os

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

# 替换 1: §4 api-client — 合并 §4.1 + §4.2 + 简化 §4.3
old_4 = '''### 4.1 核心职责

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
```'''
new_4 = '''### 4.1 核心职责

封装 `fetch` API（base URL、错误处理、超时）+ 自动注入 `X-Plugin-ID` Header + 统一反序列化 + SSE (EventSource) 管理。

### 4.2 接口

```typescript
interface ApiResponse<T> { success: boolean; data: T; total?: number; page?: number; pageSize?: number; error?: { code: number; severity: string; message: string; }; request_id: string; }
class ApiClient {
  get/post/put/patch/delete<T>(...): Promise<T>;
  createEventSource(path: string): EventSource;
}
```

### 4.3 插件上下文注入（模块级 + React Context 双通道）

```
问题: api-client.ts 是共享模块，被多个插件 import。每个插件有不同 plugin_id。
设计: 模块级闭包变量 + React Context 双通道

  通道1 (模块级):
    let _pluginId: string | null = null;
    export function setPluginContext(id: string | null) { _pluginId = id; }
    // 工具函数、Web Worker、数据转换层可用

  通道2 (React Context):
    <PluginContext.Provider value={{ pluginId: "drama-bench" }}>
    useEffect(() => { setPluginContext(pluginId); return () => setPluginContext(null); }, [pluginId]);

为什么双通道: 纯 Context 方案非 React 代码无法获取 pluginId；模块级方案 import { apiClient } 都带身份；切换插件时 cleanup 重置。
```'''
assert old_4 in c5, 'old_4 not found'
c5 = c5.replace(old_4, new_4)
print(f'  替换 §4: {count_lines(c5)} 行')

# 替换 2: §5.1 + §5.4 SSE 端点 → 合并
old_5_1 = '''### 5.1 Rust → 前端事件桥接（SSE 端点规范）

SSE endpoint 是插件事件系统的唯一通道。此节为权威定义，编码时必须严格遵循。

```
端点: GET /api/v1/events/plugin?plugin_id={id}

路由注册 (Axum):
  routes.push(axum::routing::get(events_handler).route("/events/plugin", get(events_handler)));

事件格式 (SSE 标准):
  event: {type}\\n
  data: {json_payload}\\n
  \\n

心跳: 每 30 秒 event: heartbeat\\ndata: {}\\n\\n
重连: 前端使用 EventSource 标准重连机制（初始退避 1s，最大 30s）

过滤规则（按 plugin_id）:
  - task:* → 只推送给 task.source == plugin_id 的插件
  - asset:created/deleted → 全局广播
  - plugin:enabled/disabled → 只推送给被启用/禁用的插件
  - scan:completed → 全局广播
```'''
new_5_1 = '''### 5.1 Rust → 前端事件桥接（SSE 端点规范）

SSE endpoint 是插件事件系统的唯一通道。此节为权威定义，编码时必须严格遵循。

```
端点: GET /api/v1/events/plugin?plugin_id={id}
事件格式 (SSE): event: {type}\ndata: {json_payload}\n\n
心跳: 每 30 秒 event: heartbeat\ndata: {}\n\n
重连: EventSource 标准机制（初始退避 1s，最大 30s）

过滤规则（按 plugin_id）:
  - task:* → 只推送给 task.source == plugin_id 的插件
  - asset:created/deleted → 全局广播
  - plugin:enabled/disabled → 只推送给目标插件
  - scan:completed → 全局广播
```'''
assert old_5_1 in c5, 'old_5_1 not found'
c5 = c5.replace(old_5_1, new_5_1)
print(f'  替换 §5.1: {count_lines(c5)} 行')

# 替换 3: §5.4 SSE bridge 简化为单段
old_5_4 = '''### 5.4 前端事件分发（SSE → EventTarget）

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
```'''
new_5_4 = '''### 5.4 前端事件分发（SSE → EventTarget）

```
SSE 连接层 (api-client.ts 内部):
  - 全局共享 EventSource 连接到 /api/v1/events/plugin?plugin_id={current}
  - 插件切换时断开旧连接，建新连接；EventSource 内建自动重连

events.ts 分发层:
  - 基于 window EventTarget 的本地事件总线
  - SSE 事件 → 解析 JSON → eventBus.dispatchEvent(CustomEvent)
  - 插件通过 addEventListener('task:completed', handler) 订阅

桥梁流程: Rust broadcast → /api/v1/events/plugin → EventSource.onmessage → eventBus.dispatchEvent
```'''
assert old_5_4 in c5, 'old_5_4 not found'
c5 = c5.replace(old_5_4, new_5_4)
print(f'  替换 §5.4: {count_lines(c5)} 行')

# 替换 4: §12 代码实现路径表 → 紧凑
old_12 = '''## 12. 代码实现路径

| 文件 | 职责 | 状态 |
|------|------|:--:|
| `src/shared/api-client.ts` | ApiClient 门面 (fetch + EventSource + 超时 + 错误处理) | ✅ |
| `src/shared/events.ts` | EventBus (SSE 连接管理 + CustomEvent 分发) | ✅ |
| `src/shared/types/common.ts` | ApiResponse\\<T\\> 泛型接口 | ✅ |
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

> **注**: 设计文档中的 `useAssets`/`useTasks`/`useTags` hooks 和 `AssetPicker`/`TagSelector`/`TaskProgressCard` 组件依赖后续阶段的后端 API，将在对应阶段实施。'''
new_12 = '''## 12. 代码实现路径

**types/** (7 文件): `common.ts` (ApiResponse\<T\>) + `plugin.ts` (PluginInfo/Manifest/ToggleRequest) + `index.ts` (导出) + `workbench.ts` (ModuleDef/Tab/SplitNode/DropZone) + `workbench-events.ts` (CustomEvent) + 后续资产/任务/标签类型

**stores/** (5 文件, Zustand 5): `layoutStore` (布局几何 + 响应式断点) + `pluginStore` (列表/菜单/actions) + `workbenchStore` (Tab/分屏树/DnD) + `panelStore` (面板内 Tab) + `moduleRegistryStore` (Map-based)

**hooks/** (6 文件): `useHealth` (轮询) + `usePlugin` (列表/详情/toggle/rescan) + `useResponsive` (matchMedia) + `useDragTab` (拖拽) + `useWorkbenchShortcuts` (快捷键) + 后续 `useAssets/useTasks/useTags`

**核心**: `api-client.ts` (ApiClient 门面: fetch + EventSource + 超时 + 错误处理) + `events.ts` (EventBus: SSE 连接管理 + CustomEvent 分发) + `utils/dropZone.ts` (computeDropZone + normalizeZone)

**components/** (3): `AssetPicker` + `TagSelector` + `TaskProgressCard`（依赖后续阶段后端 API）

> **注**: hooks/components 依赖后续阶段后端 API，将在对应阶段实施。'''
assert old_12 in c5, 'old_12 not found'
c5 = c5.replace(old_12, new_12)
print(f'  替换 §12: {count_lines(c5)} 行')

# 替换 5: §13 Phase 范围 → 单行汇总
old_13 = '''## 13. Phase 范围

| 功能 | Phase 1 ✅ | Phase 2 |
|------|-----------|---------|
| api-client 核心 / events 总线 / 类型定义 | ✅ | — |
| useAssets / useTasks / useTags / usePlugin | ✅ | — |
| AssetPicker / TagSelector / TaskProgressCard | ✅ | — |
| 更多 UI 组件 (TaskForm, ModelSelector, ProviderConfigForm) | — | Phase 2 |
| SDK 文档生成 (TypeDoc) | — | Phase 2 |'''
new_13 = '''## 13. Phase 范围

**Phase 1 ✅**: api-client 核心 + events 总线 + 类型定义 + 4 hooks (useHealth/usePlugin/useResponsive/useDragTab/useWorkbenchShortcuts) + 5 Zustand stores + 3 共享组件 (AssetPicker/TagSelector/TaskProgressCard)

**Phase 2**: 扩展 UI 组件 (TaskForm/ModelSelector/ProviderConfigForm) + SDK 文档生成 (TypeDoc)'''
assert old_13 in c5, 'old_13 not found'
c5 = c5.replace(old_13, new_13)
print(f'  替换 §13: {count_lines(c5)} 行')

# 替换 6: §12a 诊断反馈 → 压缩
old_12a = '''## 12a. 诊断反馈模块 (`src/support/`)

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

> **完整文件清单 + 5 项 Invariants + ErrorBoundary 契约**: 见 07-diagnostic-feedback 变更的 `patch.md` / `specs/diagnostic-feedback.md` / `contracts/api-contracts.md`。'''
new_12a = '''## 12a. 诊断反馈模块 (`src/support/`)

平台级异常诊断与反馈机制，三层分离：`feedback.ts`（数据层：环形缓冲 20 + 去重 Map 3000ms）/ `feedbackNotifier.ts`（行为层：normalizeApiError + report*Error + 全局捕获 + sonner toast）/ `ErrorBoundary.tsx`（视图层：路由级 + 全局兜底双层 + CopyDiagnosticButton）。

**错误归一化管道**: 触发源（ApiClient catch / ErrorBoundary / window.onerror / unhandledrejection / manual）→ 归一化（status=0+timeout→warning; +network-error→error; 4xx→warning; 5xx→error）→ 通知（去重 3000ms + sonner toast + "复制诊断"）→ 诊断（buildFeedbackBundle → serialize → clipboard）。

**ApiClient 回调注入（解耦）**: `ApiClientConfig.onApiError` 在 `request()` catch throw 前调用，零循环依赖（不 import feedback 模块）。

**ErrorBoundary 双层**: 路由级隔离 + 全局兜底。

> **完整文件清单 + 5 项 Invariants**: 见 07-diagnostic-feedback 变更的 `patch.md` / `specs/diagnostic-feedback.md` / `contracts/api-contracts.md`。'''
assert old_12a in c5, 'old_12a not found'
c5 = c5.replace(old_12a, new_12a)
print(f'  替换 §12a: {count_lines(c5)} 行')

# 替换 7: §5.2 + §5.3 进一步压缩
old_5_2_3 = '''### 5.2 Logs 端点扩展

Logs Tab 通过 4 端点消费服务端日志（GET 分页 / GET stream SSE / DELETE 清空 / GET 导出）。完整规范见 12-bottom-panel-logs 变更的 `contracts/api-contracts.md`。

> **INV-LOGS-01/02/03**: ring buffer 10K FIFO、broadcast 1024、事件必含 `target`+`level`。

### 5.3 tracing Layer 模式

自定义 `LogsLayer` 拦截所有 `tracing` 事件，零侵入写入 ring buffer + broadcast 通道。业务模块继续用 `tracing::info!/warn!/error!` 宏。

关键约束: Layer 不能在 async 上下文持有 Mutex（防跨 await 锁），用 `tokio::task::block_in_place` + `parking_lot::Mutex`。LogSource 从 `tracing::Metadata::target()` 推断。'''
new_5_2_3 = '''### 5.2 Logs 端点扩展

Logs Tab 通过 4 端点消费服务端日志（GET 分页 / GET stream SSE / DELETE 清空 / GET 导出）。完整规范见 12-bottom-panel-logs 变更的 `contracts/api-contracts.md`。**INV-LOGS-01/02/03**: ring buffer 10K FIFO、broadcast 1024、事件必含 `target`+`level`。

### 5.3 tracing Layer 模式

自定义 `LogsLayer` 拦截所有 `tracing` 事件，零侵入写入 ring buffer + broadcast 通道（业务模块继续用 `tracing::info!/warn!/error!`）。关键约束: Layer 不能在 async 上下文持有 Mutex，用 `tokio::task::block_in_place` + `parking_lot::Mutex`；LogSource 从 `tracing::Metadata::target()` 推断。'''
assert old_5_2_3 in c5, 'old_5_2_3 not found'
c5 = c5.replace(old_5_2_3, new_5_2_3)
print(f'  替换 §5.2+§5.3: {count_lines(c5)} 行')

safe_write(f5, c5)
verify_no_bom(f5)
final_lines = count_lines(c5)
print(f'05 最终行数: {final_lines}')
assert final_lines <= TARGET, f'05-shared: {final_lines} > {TARGET}'
print('✅ 05-shared 二次精修完成')
