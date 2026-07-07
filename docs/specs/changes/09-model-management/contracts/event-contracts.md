# 09-model-management — Event Contracts

> **版本**: v1.0 | **日期**: 2026-07-06
> **传输层**: `src/shared/events.ts` — EventBus（SSE → CustomEvent 分发）
> **来源**: 7 个 capability spec + proposal.md §3

---

## 1. 事件全景

| # | 事件名 | 触发者 | 消费者 | 类型 |
|---|--------|--------|--------|------|
| 1 | `model:index_changed` | c2/c6/c7 | 前端列表刷新 / 插件 | CustomEvent |
| 2 | `model:metadata_updated` | c4 | 前端详情刷新 / c5 缓存失效 | CustomEvent |
| 3 | `model:scan_progress` | c2 (SSE) | 前端扫描进度条 | CustomEvent |
| 4 | `model:scan_completed` | c2 (SSE) | 前端扫描结果面板 | CustomEvent |
| 5 | `model:scan_stopped` | c2 | 前端扫描 UI 关闭 | CustomEvent |
| 6 | `model:archive_progress` | c6 (SSE) | 前端归档进度条 | CustomEvent |
| 7 | `model:archive_completed` | c6 | 前端列表刷新 | CustomEvent |
| 8 | `model:download_progress` | c7 (复用 03 SSE) | 前端下载进度条 | CustomEvent |
| 9 | `model:download_completed` | c7 | 前端跳转详情 | CustomEvent |
| 10 | `model:download_failed` | c7 | 前端错误提示 | CustomEvent |
| 11 | `model:orphans_detected` | c2 | 前端告警通知 | CustomEvent |
| 12 | `model:recommend_cache_invalidated` | c5 | c5 推荐缓存 | 内部事件 |

---

## 2. 事件详细定义

### 2.1 `model:index_changed`

**触发时机**: 扫描完成 / 归档恢复 / 下载完成 / 删除确认后

```typescript
interface ModelIndexChangedEvent {
  event: "model:index_changed";
  payload: {
    action: "scan_completed" | "archive" | "restore" | "download" | "delete";
    model_id?: number;
    affected_count?: number;
    timestamp: string; // ISO 8601
  };
}
```

**示例**:
```json
{
  "event": "model:index_changed",
  "payload": {
    "action": "scan_completed",
    "affected_count": 100,
    "timestamp": "2026-07-06T10:23:00Z"
  }
}
```

### 2.2 `model:metadata_updated`

**触发时机**: PATCH 模型 / 子表 CRUD（capabilities/quality_scores/recommendations/dependencies/tags）

```typescript
interface ModelMetadataUpdatedEvent {
  event: "model:metadata_updated";
  payload: {
    model_id: number;
    field: "name" | "description" | "rating" | "capabilities" | "quality_scores" | "recommendations" | "dependencies" | "tags" | "storage";
    timestamp: string;
  };
}
```

### 2.3 `model:scan_progress` — SSE 桥接

**SSE 源**: `GET /api/v1/models/scan/stream` → `event: progress`

```typescript
interface ModelScanProgressEvent {
  event: "model:scan_progress";
  payload: {
    scan_id: string;
    current: number;
    total: number;
    current_file: string;
    hash_algorithm: "blake3" | "sha256";
    elapsed_sec: number;
  };
}
```

### 2.4 `model:scan_completed` — SSE 桥接

**SSE 源**: `GET /api/v1/models/scan/stream` → `event: complete`

```typescript
interface ModelScanCompletedEvent {
  event: "model:scan_completed";
  payload: {
    scan_id: string;
    status: "completed";
    scanned: number;
    added: number;
    updated: number;
    skipped: number;
    duration_sec: number;
    blake3_count: number;
    sha256_count: number;
  };
}
```

### 2.5 `model:scan_stopped`

```typescript
interface ModelScanStoppedEvent {
  event: "model:scan_stopped";
  payload: {
    scan_id: string;
    scanned: number;
    partial: true;
  };
}
```

### 2.6 `model:archive_progress` — SSE 桥接

**SSE 源**: `GET /api/v1/events/archive`

```typescript
interface ModelArchiveProgressEvent {
  event: "model:archive_progress";
  payload: {
    model_id: number;
    bytes_copied: number;
    total_bytes: number;
    percent: number; // 0.0 - 100.0
  };
}
```

### 2.7 `model:archive_completed`

```typescript
interface ModelArchiveCompletedEvent {
  event: "model:archive_completed";
  payload: {
    model_id: number;
    status: "completed";
    target_path: string;
    cross_disk: boolean;
  };
}
```

### 2.8 `model:download_progress` — 复用 03 SSE

**SSE 源**: `GET /api/v1/aigc/stream/:task_id`（03-task-queue）

```typescript
interface ModelDownloadProgressEvent {
  event: "model:download_progress";
  payload: {
    task_id: string;
    percent: number;
    downloaded_bytes: number;
    total_bytes: number;
    message: string;
  };
}
```

### 2.9 `model:download_completed`

```typescript
interface ModelDownloadCompletedEvent {
  event: "model:download_completed";
  payload: {
    task_id: string;
    model_id: number;
    blake3_actual: string;
    size_bytes: number;
    preview_downloaded: number;
    duration_sec: number;
  };
}
```

### 2.10 `model:download_failed`

```typescript
interface ModelDownloadFailedEvent {
  event: "model:download_failed";
  payload: {
    task_id: string;
    error: string;
    error_code: number;
    retry_count: number;
  };
}
```

### 2.11 `model:orphans_detected`

```typescript
interface ModelOrphansDetectedEvent {
  event: "model:orphans_detected";
  payload: {
    count: number;
    model_ids: number[];
  };
}
```

### 2.12 `model:recommend_cache_invalidated`

```typescript
interface ModelRecommendCacheInvalidatedEvent {
  event: "model:recommend_cache_invalidated";
  payload: {
    reason: "metadata_updated" | "manual_clear";
    timestamp: string;
  };
}
```

---

## 3. events.ts 集成规范

### 3.1 注册清单

```typescript
// src/shared/events.ts — 09 模块事件注册

export const MODEL_EVENTS = {
  INDEX_CHANGED: "model:index_changed",
  METADATA_UPDATED: "model:metadata_updated",
  SCAN_PROGRESS: "model:scan_progress",
  SCAN_COMPLETED: "model:scan_completed",
  SCAN_STOPPED: "model:scan_stopped",
  ARCHIVE_PROGRESS: "model:archive_progress",
  ARCHIVE_COMPLETED: "model:archive_completed",
  DOWNLOAD_PROGRESS: "model:download_progress",
  DOWNLOAD_COMPLETED: "model:download_completed",
  DOWNLOAD_FAILED: "model:download_failed",
  ORPHANS_DETECTED: "model:orphans_detected",
  RECOMMEND_CACHE_INVALIDATED: "model:recommend_cache_invalidated",
} as const;

export type ModelEventType = (typeof MODEL_EVENTS)[keyof typeof MODEL_EVENTS];
```

### 3.2 发布示例

```typescript
// Rust 后端 publish
publish_event("model:index_changed", json!({
  "action": "scan_completed",
  "affected_count": 100,
  "timestamp": chrono::Utc::now().to_rfc3339()
})).await;
```

### 3.3 订阅示例

```typescript
// React 前端订阅
import { useEventBus } from "@shared/events";

function useModelIndexChanged(onChange: (payload: ModelIndexChangedPayload) => void) {
  useEventBus("model:index_changed", (e: CustomEvent) => {
    onChange(e.detail);
  });
}
```

---

## 4. SSE 桥接协议

### 4.1 桥接流程

```
Rust SSE Stream ──→ sse-bridge.ts ──→ CustomEvent dispatch ──→ React hooks
```

### 4.2 SSE 端点 → CustomEvent 映射

| SSE 端点 | event 类型 | CustomEvent 名 | 断连行为 |
|----------|-----------|---------------|---------|
| `/models/scan/stream` | progress | `model:scan_progress` | 自动重连（3s 间隔） |
| `/models/scan/stream` | complete | `model:scan_completed` | 断开 SSE |
| `/models/scan/stream` | error | `model:scan_progress` (error) | 断开 SSE |
| `/events/archive` | archive_progress | `model:archive_progress` | 自动重连 |
| `/events/archive` | archive_completed | `model:archive_completed` | 断开 SSE |
| `/aigc/stream/:id` (复用 03) | task_progress | `model:download_progress` | 自动重连 |
| `/aigc/stream/:id` (复用 03) | task_completed | `model:download_completed` | 断开 SSE |

### 4.3 心跳机制

所有 SSE 连接每 30s 发送 `: heartbeat` 注释行防止断连。

---

## 5. 跨模块事件消费

| 消费者模块 | 消费事件 | 用途 |
|-----------|---------|------|
| 07-comfyui-integration | `model:index_changed` | 刷新可用模型列表 |
| 06-aigc-capabilities | `model:index_changed` | 刷新能力可用性 |
| modelscope-assistant skill | `model:metadata_updated` | 同步元数据到 known-models |
| 00-plugin-system | `model:index_changed` | 广播给插件（`plugin_event: model:index_changed`） |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 12 事件全覆盖 + SSE 桥接协议 + events.ts 集成规范 + 跨模块消费表 |
