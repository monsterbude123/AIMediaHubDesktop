---
layer: fact
---

# API Contracts — API 接口契约

> 基于 GitNexus 分析的 71 个端点，按模块聚合。
> Base URL：
> - `/api/v1/` — 资产管理、模型、AIGC、AI 服务、标签、配置
> - `/api/` — 诊断、日志、任务
> - `/api/task-platform/` — 任务平台（跨模块）
> 统一响应信封 `ApiResponse<T>`（诊断 connectivity 除外）。

---

## §1 Assets（资产管理）— 9 端点

| # | Method | Path | Description |
|---|--------|------|-------------|
| 1 | `GET` | `/api/v1/assets` | 资产列表（分页+筛选） |
| 2 | `GET` | `/api/v1/assets/:id` | 资产详情 |
| 3 | `DELETE` | `/api/v1/assets/batch` | 批量删除 |
| 4 | `POST` | `/api/v1/assets/:id/favorite` | 切换收藏 |
| 5 | `GET` | `/api/v1/assets/duplicates` | 重复组列表（去重） |
| 6 | `POST` | `/api/v1/assets/dedupe` | 执行去重 |
| 7 | `GET` | `/api/v1/assets/stream` | 扫描进度 SSE |
| 8 | `POST` | `/api/v1/assets/mounts` | 创建挂载点 |
| 9 | `GET` | `/api/v1/assets/mounts` | 挂载点列表 |

### 1.1 `GET /api/v1/assets` — 资产列表

**Query Parameters**:
| Name | Type | Default | Description |
|------|------|---------|-------------|
| `page` | int | 1 | 页码 |
| `page_size` | int | 50 | 每页条数 |
| `file_type` | string | — | `image` / `video` / `audio` / `3d_model` / `text` |
| `search` | string | — | 文件名模糊搜索 |
| `favorite_only` | boolean | false | 仅收藏 |
| `sort_by` | string | `date` | `name` / `date` / `size` / `type` |
| `sort_order` | string | `desc` | `asc` / `desc` |
| `mount_id` | string | — | 按挂载点过滤 |
| `duplicates_only` | `'1'` | — | 仅显示有重复的资产 |

**Response**:
```json
{
  "success": true,
  "data": [ AssetSummary, ... ],
  "total": 42,
  "page": 1,
  "page_size": 50,
  "request_id": "req-xxx"
}
```

**Consumer**: `useAssets` hook → `assetStore` (`src/shared/hooks/useAssets.ts`, `src/shared/stores/assetStore.ts`)

---

### 1.2 `GET /api/v1/assets/:id` — 资产详情

**Response**: `ApiResponse<AssetDetail>`

**Consumer**: `useAssetDetail` hook (`src/shared/hooks/useAssetDetail.ts`) → `AssetDetailRightPanel`

---

### 1.3 `DELETE /api/v1/assets/batch` — 批量删除

**Body**:
```json
{ "ids": [1, 2, 3] }
```

**Response**:
```json
{
  "success": true,
  "data": { "deleted": 2, "failed": [{"id": 3, "reason": "..."}] },
  "request_id": "req-xxx"
}
```

**Consumer**: `assetStore.batchDelete` → `BatchDeleteDialog`

---

### 1.4 `POST /api/v1/assets/:id/favorite` — 切换收藏

**Response**: `ApiResponse<{ is_favorite: boolean }>`

**Consumer**: `assetStore.toggleFavorite` → `FavoriteButton`

---

### 1.5 `GET /api/v1/assets/duplicates` — 重复组列表

**Response**:
```json
{
  "success": true,
  "data": {
    "groups": [ DuplicateGroup, ... ],
    "total_groups": 5,
    "total_duplicates": 12
  }
}
```

**Consumer**: `assetStore` → `DedupePreviewDialog`

---

### 1.6 `POST /api/v1/assets/dedupe` — 执行去重

**Body**:
```json
{ "strategy": "keep_newest", "file_type": "image", "preview": false }
```

**Response**: `ApiResponse<DedupeResponse>` — `deleted_ids`, `kept_ids`, `skipped`, `failed`, `freed_bytes`

**Consumer**: `src/shared/api/asset/dedupe.ts` → `DedupeConfirmDialog`

---

### 1.7 `GET /api/v1/assets/stream` — SSE 扫描进度

**Response**: `text/event-stream`
- `event: progress` → `ScannerProgress`
- `event: complete` → `ScanCompletedSummary`
- `event: error` → `ScanErrorSummary`

**Consumer**: `connectScanSSE()` (`src/shared/sse-bridge.ts`) → `scan:progress` / `scan:completed` / `scan:error` CustomEvent → `useScanProgress`

---

### 1.8 `POST /api/v1/assets/mounts` — 创建挂载点

**Body**: `CreateMountRequest` (`name`, `mount_type`, `base_path`)

**Response**: `ApiResponse<StorageMountDetail>`

**Consumer**: `useStorageMounts` → `MountDialog`

---

### 1.9 `GET /api/v1/assets/mounts` — 挂载点列表

**Response**: `ApiResponse<StorageMountDetail[]>`

**Consumer**: `useStorageMounts` hook (`src/shared/hooks/useStorageMounts.ts`) → `MountList`

---

## §2 Models（模型管理）— 20 端点（10 关键 + 10 附属）

| # | Method | Path | Description |
|---|--------|------|-------------|
| 10 | `GET` | `/api/v1/models` | 模型列表（分页+筛选） |
| 11 | `GET` | `/api/v1/models/:id` | 模型详情 |
| 12 | `PATCH` | `/api/v1/models/:id` | 更新模型 |
| 13 | `POST` | `/api/v1/models/scan` | 启动扫描 |
| 14 | `GET` | `/api/v1/models/scan/history` | 扫描历史 |
| 15 | `GET` | `/api/v1/models/scan/orphans` | 孤儿文件列表 |
| 16 | `GET` | `/api/v1/models/duplicates` | 重复模型 |
| 17 | `POST` | `/api/v1/models/:id/download` | 提交下载任务 |
| 18 | `GET` | `/api/v1/models/recommend` | 模型推荐 |
| 19 | `POST` | `/api/v1/models/:id/archive` | 归档模型 |
| 20 | `POST` | `/api/v1/models/:id/restore` | 恢复模型 |
| 21 | `POST` | `/api/v1/models/:id/tags` | 添加标签 |
| 22 | `DELETE` | `/api/v1/models/:id/tags/:tagId` | 移除标签 |
| 23 | `GET` | `/api/v1/models/:id/dependencies` | 依赖列表 |
| 24 | `POST` | `/api/v1/models/:id/dependencies` | 添加依赖 |
| 25 | `DELETE` | `/api/v1/models/:id/dependencies/:depId` | 删除依赖 |
| 26 | `GET` | `/api/v1/models/:id/reverse-dependencies` | 反向依赖 |
| 27 | `PATCH` | `/api/v1/models/:id/auxiliary-files` | 附属文件 |
| 28 | `GET` | `/api/v1/models/api-keys` | API Key 状态 |
| 29 | `POST` | `/api/v1/models/api-keys` | 设置 API Key |
| 30 | `DELETE` | `/api/v1/models/api-keys/:provider` | 删除 API Key |
| 31 | `POST` | `/api/v1/models/:id/sync` | 联网同步元数据 |

### 2.1 `GET /api/v1/models` — 模型列表

**Query**:
| Name | Type | Description |
|------|------|-------------|
| `model_type` | string | checkpoint/lora/vae/… |
| `lifecycle_state` | string | discovered/scanned/… |
| `storage` | string | hot/cold/external |
| `page` | int | 页码 |
| `page_size` | int | 每页 |
| `search` | string | 名称搜索 |

**Response**:
```json
{
  "success": true,
  "data": {
    "items": [ ModelView, ... ],
    "total": 150,
    "page": 1,
    "page_size": 50
  }
}
```

**Consumer**: `listModels()` (`src/modules/models/api-client.ts`) → `ModelsPage`

---

### 2.2 `GET /api/v1/models/:id` — 模型详情

**Response**: `{ data: ModelView }`

**Consumer**: `getModel()` → `useModelDetail` → `ModelDetail`

---

### 2.3 `PATCH /api/v1/models/:id` — 更新模型

**Body**: `Partial<ModelView>`（可变字段：rating, is_favorite, lifecycleLabel, tags 等）

**Response**: `{ data: ModelView }`

**Consumer**: `patchModel()` → `ModelDetailPanel`

---

### 2.4 `POST /api/v1/models/scan` — 启动扫描

**Body**: `{ "paths": ["/models/stable-diffusion"] }`

**Response**: `{ data: { scan_id, status, message } }`

**Consumer**: `startScan()` → `ScannerDialog`

---

### 2.5 `GET /api/v1/models/scan/history?limit=20` — 扫描历史

**Response**: `{ data: ScanHistoryEntry[] }`

**Consumer**: `getScanHistory()` → `ScannerDialog` completed view

---

### 2.6 `GET /api/v1/models/scan/orphans` — 孤儿文件

**Response**: `{ data: ScanOrphan[] }`

**Consumer**: `getScanOrphans()` → `ScannerDialog`

---

### 2.7 `GET /api/v1/models/duplicates` — 重复模型

**Response**: `{ data: { groups: DuplicateGroup[] } }`

**Consumer**: `listDuplicates()` → `ModelsPage` (duplicates view)

---

### 2.8 `POST /api/v1/models/:id/download` — 下载任务

**Body**:
```json
{ "mode": "url", "url": "https://...", "target_path": "/models" }
```
或
```json
{ "mode": "hash", "hash": "abc123...", "algorithm": "blake3", "target_path": "/models" }
```

**Response**: `{ data: { task_id, module_kind: "model", status, message } }`

**Consumer**: `submitDownload()` → `DownloadSubmitMini`

---

### 2.9 `GET /api/v1/models/recommend?capabilities=...` — 推荐

**Query**: `capabilities` (逗号分隔), `min_overall_score`, `limit`

**Response**: `{ data: { items: RecommendedModel[], cache_hit, total } }`

**Consumer**: `getRecommend()` → `RecommendPanel`

---

### 2.10 `POST /api/v1/models/:id/archive` / `restore` — 归档/恢复

**Body (archive)**: `{ "target_storage": "cold" }`
**Response**: `{ data: { id, storage, operation, message } }`

**Consumer**: `archiveModel()` / `restoreModel()` → `ArchiveDialog`

---

## §3 Tasks（任务队列）— 8 端点

| # | Method | Path | Description |
|---|--------|------|-------------|
| 32 | `GET` | `/api/tasks` | 任务列表 |
| 33 | `GET` | `/api/tasks/:id` | 任务详情 |
| 34 | `POST` | `/api/tasks/:id/cancel` | 取消任务 |
| 35 | `POST` | `/api/tasks/:id/retry` | 重试任务 |
| 36 | `POST` | `/api/tasks/:id/pause` | 暂停任务 |
| 37 | `POST` | `/api/tasks/batch/pause` | 批量暂停 |
| 38 | `DELETE` | `/api/tasks/completed` | 清除已完成 |
| 39 | `GET` | `/api/tasks/stream` | SSE 任务推送 |

### 3.1 `GET /api/tasks` — 任务列表

**Query**: `status` (多值, 逗号分隔), `limit` (1-200, 默认 200)

**Response**: `{ tasks: Task[], total: number, hasMore: boolean }`

**Consumer**: `queueApi.fetchTasks` (`src/api-client/queue.ts`) → `queueStore` → `BottomPanelQueueView`

---

### 3.2 `GET /api/tasks/:id` — 任务详情

**Response**: `Task`

**Consumer**: `queueApi.getTask`

---

### 3.3 `POST /api/tasks/:id/cancel` — 取消任务

**Response**: `Task`（状态变为 `cancelling`，SSE 推送最终 `cancelled`）

**Consumer**: `queueApi.cancelTask` → `useQueueActions` → `QueueRow`

---

### 3.4 `POST /api/tasks/:id/retry` — 重试

**Response**: `Task`（状态变为 `pending`）

**Consumer**: `queueApi.retryTask` → `useQueueActions`

---

### 3.5 `POST /api/tasks/:id/pause` — 暂停

**Response**: `Task`（状态变为 `paused`）

**Consumer**: `queueApi.pauseTask` → `useQueueActions`

---

### 3.6 `POST /api/tasks/batch/pause` — 批量暂停

**Body**: `{ "taskIds": ["id1", "id2"] }`（最大 100）

**Response**: `{ succeeded: string[], failed: BatchPauseFailure[] }`

**Consumer**: `queueApi.batchPause` / `batchPauseWithFallback` → `BatchConfirmDialog`

---

### 3.7 `DELETE /api/tasks/completed` — 清除已完成

**Response**: `{ deleted: number }`

**Consumer**: `queueApi.deleteCompleted`

---

### 3.8 `GET /api/tasks/stream` — SSE 任务流

**Response**: `text/event-stream`
- `event: task.created` → `Task`
- `event: task.progress` → `{ id, progress, status }`
- `event: task.completed` → `Task`
- `event: task.failed` → `Task`

**Consumer**: `useQueueSse` (`src/hooks/useQueueSse.ts`) → `queueStore`

---

## §4 Diagnostic（诊断）— 5 端点

| # | Method | Path | Description |
|---|--------|------|-------------|
| 40 | `GET` | `/api/diagnostics/connectivity` | 启动联通检测 |
| 41 | `GET` | `/api/diagnostics/issues` | 问题列表 |
| 42 | `DELETE` | `/api/diagnostics/issues?resolved=true` | 清除已解决 |
| 43 | `DELETE` | `/api/diagnostics/issues/:id` | 删除单条 |
| 44 | `GET` | `/api/diagnostics/export` | 导出诊断包 |

### 4.1 `GET /api/diagnostics/connectivity` — 联通检测

**Response**（不走 ApiResponse 包装）:
```json
{
  "checked_at": "2026-07-23T...",
  "sources": {
    "axum": { "status": "healthy", "ready_ms": 12 },
    "scanner": { "status": "healthy", "ready_ms": 34 },
    "db": { "status": "healthy", "ready_ms": 5 },
    ...
  }
}
```

**Consumer**: `diagnosticsApi.getConnectivity()` (`src/shared/api-client.ts`) → `useSourceHealth`

---

### 4.2 `GET /api/diagnostics/issues` — 问题列表

**Response**: `ApiResponse<DiagnosticIssue[]>`（额外字段 `unresolved` 在 `src/types/diagnostic.ts` 中定义）

**Consumer**: `diagnosticsApi.listIssues()` → `useProblemsData` → `BottomPanelProblemsView`

---

### 4.3 `DELETE /api/diagnostics/issues?resolved=true` — 清除已解决

**Response**: `ApiResponse<{ deleted: number }>`

**Consumer**: `diagnosticsApi.clearResolvedIssues()`

---

### 4.4 `DELETE /api/diagnostics/issues/:id` — 删除单条

**Response**: `ApiResponse<{ deleted: 1 }>`

**Consumer**: `diagnosticsApi.deleteOneIssue()` → `ProblemRow`

---

### 4.5 `GET /api/diagnostics/export` — 导出诊断包

**Response**: `application/zip` blob

**Consumer**: `diagnosticsApi.exportBundle()` → Downloads API

---

## §5 Plugins（插件）— 6 端点

| # | Method | Path | Description |
|---|--------|------|-------------|
| 45 | `GET` | `/api/v1/plugins` | 插件列表 |
| 46 | `GET` | `/api/v1/plugins/:id` | 插件详情 |
| 47 | `POST` | `/api/v1/plugins/:id/toggle` | 启用/禁用 |
| 48 | `POST` | `/api/v1/plugins/install` | 安装插件 |
| 49 | `POST` | `/api/v1/plugins/:id/uninstall` | 卸载 |
| 50 | `POST` | `/api/v1/plugins/rescan` | 重新扫描 |

### 5.1 `GET /api/v1/plugins` — 插件列表

**Response**: `ApiResponse<PluginInfo[]>`

**Consumer**: `usePlugin` (`src/shared/hooks/usePlugin.ts`) → `pluginStore` → `PluginsPage`

---

### 5.2 `GET /api/v1/plugins/:id` — 插件详情

**Response**: `ApiResponse<PluginDetail>`（含 `manifest_json`）

**Consumer**: `usePlugin` → `PluginDetailPanel`

---

### 5.3 `POST /api/v1/plugins/:id/toggle` — 切换启用

**Response**: `ApiResponse<PluginInfo>`（含 `enabled: true/false`）

**Consumer**: `pluginStore.togglePlugin`

---

### 5.4 `POST /api/v1/plugins/install` — 安装

**Body**: `{ "path"?: string, "url"?: string }`

**Response**: `ApiResponse<PluginInfo>`

**Consumer**: `PluginManager`

---

### 5.5 `POST /api/v1/plugins/:id/uninstall` — 卸载

**Response**: `ApiResponse<{ deleted: true }>`

**Consumer**: `pluginStore`

---

### 5.6 `POST /api/v1/plugins/rescan` — 重新扫描

**Response**: `ApiResponse<RescanResult>` (`scanned, new, updated, unchanged, failed`)

**Consumer**: `usePlugin`

---

## §6 Storage Mounts（存储挂载）— 4 端点

| # | Method | Path | Description |
|---|--------|------|-------------|
| 51 | `GET` | `/api/v1/assets/mounts` | 挂载点列表（同 §1.9） |
| 52 | `POST` | `/api/v1/assets/mounts` | 创建挂载点（同 §1.8） |
| 53 | `PUT` | `/api/v1/assets/mounts/:id` | 更新挂载点 |
| 54 | `DELETE` | `/api/v1/assets/mounts/:id` | 删除挂载点 |

### 6.1 `PUT /api/v1/assets/mounts/:id` — 更新

**Body**: `UpdateMountRequest` (`name?`, `base_path?`, `enabled?`, `scan_interval?`)

**Response**: `ApiResponse<StorageMountDetail>`

### 6.2 `DELETE /api/v1/assets/mounts/:id` — 删除

**Response**: `ApiResponse<{ deleted: true }>`

**Consumer**: `useStorageMounts`

---

## §7 Task Platform（跨模块任务平台）— 8 端点

| # | Method | Path | Description |
|---|--------|------|-------------|
| 55 | `GET` | `/api/task-platform/tasks` | 跨模块任务列表 |
| 56 | `POST` | `/api/task-platform/tasks/:id/cancel?module=:kind` | 取消 |
| 57 | `POST` | `/api/task-platform/tasks/:id/retry?module=:kind` | 重试 |
| 58 | `POST` | `/api/task-platform/tasks/:id/pause?module=:kind` | 暂停 |
| 59 | `POST` | `/api/task-platform/tasks/batch/cancel` | 批量取消 |
| 60 | `POST` | `/api/task-platform/tasks/batch/pause` | 批量暂停 |
| 61 | `GET` | `/api/task-platform/tasks/export` | 导出报告 |
| 62 | `DELETE` | `/api/task-platform/tasks` | 清除模块任务 |

### 7.1 `GET /api/task-platform/tasks` — 列表

**Query**: `moduleKind` (task/model/asset/diagnostic), `status` (多值), `limit`

**Response**: `{ tasks: GenericTask[], total: number, hasMore: boolean }`

**Consumer**: `taskPlatformApi.fetchTasks` (`src/api-client/taskPlatform.ts`) → `taskPlatformStore` → `TaskPlatformView`

---

### 7.2-7.4 单任务操作

**Response**: `GenericTask`

**Consumer**: `taskPlatformApi.cancelTask / retryTask / pauseTask` → `useQueueActions`

---

### 7.5-7.6 批量操作

**Body**: `{ "moduleKind": "task", "taskIds"?: string[] }`

**Response**: `BatchOperationResult` / `BatchPauseAllResult`

**Consumer**: `taskPlatformApi.batchCancelByModule / pauseAllByModule`

---

### 7.7 `GET /api/task-platform/tasks/export` — 导出

**Query**: `module`, `format` (json/csv)

**Response**: text/csv 或 application/json

### 7.8 `DELETE /api/task-platform/tasks?moduleKind=:kind` — 清除

**Response**: `{ deleted: number }`

---

## §8 Logs（日志子系统）— 5 端点

| # | Method | Path | Description |
|---|--------|------|-------------|
| 63 | `GET` | `/api/logs` | 历史日志查询 |
| 64 | `DELETE` | `/api/logs` | 清空 ring buffer |
| 65 | `GET` | `/api/logs/export` | 导出日志 |
| 66 | `GET` | `/api/logs/stream` | SSE 日志流 |

### 8.1 `GET /api/logs` — 历史日志

**Query**: `level`, `source` (多值逗号分隔), `from`, `to`, `limit`

**Response**: `{ success, data: LogEntry[], count, buffer_size, buffer_capacity, request_id }`

**Consumer**: `logsApi.get` / `logsApi.getWithMeta` (`src/shared/api-client.ts`) → `useLogStream` → `LogsView`

---

### 8.2 `DELETE /api/logs` — 清空

**Response**: `{ success, data: { cleared: number }, request_id }`

**Consumer**: `logsApi.delete`

---

### 8.3 `GET /api/logs/export?format=json|text` — 导出

**Response**: application/json 或 text/plain

**Consumer**: `logsApi.export`

---

### 8.4 `GET /api/logs/stream` — SSE 日志流

**Response**: `text/event-stream`
- `event: log` → `LogEntry`
- `event: clear` → `LogClearEvent`
- `event: error` → `LogErrorEvent`（慢消费者）
- `:heartbeat` 每 30s

**Consumer**: `connectLogsSSE()` (`src/shared/sse-bridge.ts`) → `logs:log` / `logs:clear` / `logs:error` / `logs:status` CustomEvent → `useLogStream`

---

## §9 AI Services / Config / AIGC — 其他端点

| # | Method | Path | Description |
|---|--------|------|-------------|
| 67 | `GET` | `/api/v1/aigc/providers` | AI Provider 列表 |
| 68 | `POST` | `/api/v1/aigc/providers` | 添加 Provider |
| 69 | `PUT` | `/api/v1/aigc/providers/:id` | 更新 Provider |
| 70 | `DELETE` | `/api/v1/aigc/providers/:id` | 删除 Provider |
| 71 | `GET` | `/api/v1/config` | 系统配置 |

### 9.1 AIGC Providers CRUD

**Consumer**: `aiServiceStore` (`src/shared/stores/aiServiceStore.ts`) → `AiServicesModule`

### 9.2 `GET /api/v1/config` — 系统配置

**Response**: `ApiResponse<AppConfig>`

**Consumer**: `appConfigStore` (`src/shared/stores/appConfigStore.ts`)

---

## 附录 B：SSE 端点汇总

| URL | 事件名 | Payload | Consumer |
|-----|--------|---------|----------|
| `/api/v1/assets/stream` | `progress`, `complete`, `error` | `ScannerProgress` / `ScanCompletedSummary` / `ScanErrorSummary` | `connectScanSSE` |
| `/api/v1/events/model` | `model.*` (9 种) | `ModelSseEnvelope<T>` | `useModelScanSse` |
| `/api/tasks/stream` | `task.*` | `Task` / `GenericTask` | `useQueueSse` / `useTaskPlatformSse` |
| `/api/task-platform/tasks/stream` | `task.*` | `GenericTask` | `useTaskPlatformSse` |
| `/api/logs/stream` | `log`, `clear`, `error` | `LogEntry` / `LogClearEvent` / `LogErrorEvent` | `connectLogsSSE` |
| `/api/v1/aigc/stream` | `aigc:*` | AIGC 任务进度 | `useAigcTaskStream` |
