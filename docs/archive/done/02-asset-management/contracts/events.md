# Event Contracts: 02-asset-management

> **Change**: 02-asset-management | **Capabilities**: C1–C10  
> **阶段**: contract | **日期**: 2026-07-06  
> **最后更新**: 2026-07-08（对齐 Workbench 框架事件总线 + 新原型 v3）  
> **架构决策**: ADR-007 (SSE) · 架构 §4.6 (跨模块通信)  
> **实现机制**: Rust broadcast channel → Axum SSE → 前端 EventSource + CustomEvent  
> **框架事件参考**: [10-app-shell events.md](../../10-app-shell/contracts/events.md) — `module:open`、`module:close`、`workbench:panel:toggle` 等  
> **关联**: [domain-models.md](domain-models.md) · [api-contracts.md](api-contracts.md)

---

## 1. 事件总览

```
02-asset-management 事件体系（与 Workbench 框架事件总线兼容）

═══════════════════════════════════════════════════════════════════
                    Rust Backend (broadcast::Sender)
═══════════════════════════════════════════════════════════════════

  AssetService ──→ asset:created / asset:updated / asset:deleted / asset:favorite_toggled
  ScannerService ─→ scan:started / scan:progress / scan:completed / scan:stopped / scan:error
  StorageMountService → mount:created / mount:updated / mount:deleted / mount:verified
└──────────────────────────┬──────────────────────────────────────┘
                           │
                           │ broadcast channel (tokio::sync::broadcast)
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Axum SSE Handler                              │
│                    GET /api/v1/assets/stream                     │
│                    GET /api/v1/events/plugin (已有)               │
└──────────────────────────┬──────────────────────────────────────┘
                           │
                           │ text/event-stream (EventSource)
                           ▼
═══════════════════════════════════════════════════════════════════
                    Frontend (events.ts → CustomEvent)
═══════════════════════════════════════════════════════════════════

  ┌──────────────────────────────────────────────────────────────┐
  │  框架层事件 (10-app-shell) — 模块生命周期                      │
  │  ─────────────────────────────────────────────────────────── │
  │  module:open  →  AssetsModuleView 初始化                     │
  │  module:close →  AssetsModuleView 清理（取消 SSE、释放资源）  │
  │  workbench:panel:toggle → Sidebar 展开/折叠时调整 Gallery 列数 │
  └──────────────────────────────────────────────────────────────┘

  ┌──────────────────────────────────────────────────────────────┐
  │  业务事件 (02-asset-management) — 资产/扫描/挂载              │
  │  ─────────────────────────────────────────────────────────── │
  │  asset:created  → Gallery 增量刷新                            │
  │  asset:updated  → Lightbox + MetadataSidebar 同步             │
  │  asset:deleted  → Gallery 移除卡片 / Lightbox 关闭            │
  │  asset:favorite_toggled → Gallery 星标更新 (v3 新增)          │
  │  scan:*         → ScanProgressBanner + Sidebar Explorer       │
  │  mount:*        → Sidebar Explorer 列表更新                   │
  └──────────────────────────────────────────────────────────────┘

  订阅者 (前端组件):
  ├── AssetsModuleView (module:open / module:close)
  ├── Gallery (asset:* / scan:completed)
  ├── Lightbox (asset:updated / asset:deleted)
  ├── MetadataSidebar (asset:updated)
  ├── ScanProgressBanner (scan:*)
  ├── SidebarExplorer (mount:* / scan:*)
  ├── BatchToolbar (asset:deleted)
  └── 插件 (asset:* 通过 events.ts 订阅)
```

> **架构约束**: 02 业务事件与框架层 `module:*` / `workbench:*` 事件通过 `src/shared/events.ts` EventBus 统一管理。命名空间无冲突（框架用 `module:*` / `workbench:*`，业务用 `asset:*` / `scan:*` / `mount:*`）。

---

## 2. 资产事件

### 2.1 `asset:created`

**触发时机**: 新文件扫描入库（INSERT INTO assets）

**Emitter**: `AssetService` / `ScannerService`

**Payload**:

```json
{
  "event": "asset:created",
  "asset_id": 1,
  "file_name": "gen_001.png",
  "file_path": "/home/user/images/gen_001.png",
  "file_type": "image",
  "mount_id": "uuid-mount-1",
  "has_aigc_meta": true,
  "timestamp": "2026-07-06T14:30:00"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | `string` | 固定 `"asset:created"` |
| `asset_id` | `i64` | 新创建的资产 ID |
| `file_name` | `string` | 文件名 |
| `file_path` | `string` | 文件完整路径 |
| `file_type` | `string` | 资产类型 |
| `mount_id` | `string` | 所属挂载点 ID |
| `has_aigc_meta` | `bool` | 是否含 AIGC 元数据 |
| `timestamp` | `string` | ISO 8601 时间戳 |

**Subscribers**:

| 订阅者 | 行为 |
|--------|------|
| 前端 Gallery | 增量添加到列表（或标记需刷新） |
| 前端 ScanProgressBanner | 更新进度统计（new_count +1） |
| C7 Auto-Register | 检查是否有 source_tool 参数 → 自动关联 |
| 插件 | 通过 `events.ts` 订阅，自定义处理 |
| 标签系统（04） | Phase 2：自动打标 |

---

### 2.2 `asset:updated`

**触发时机**: 文件内容变更后重新扫描（UPDATE assets + aigc_meta）

**Emitter**: `ScannerService`

**Payload**:

```json
{
  "event": "asset:updated",
  "asset_id": 1,
  "file_name": "gen_001.png",
  "file_path": "/home/user/images/gen_001.png",
  "changed_fields": ["file_hash", "file_size", "aigc_meta"],
  "timestamp": "2026-07-06T14:30:05"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | `string` | 固定 `"asset:updated"` |
| `asset_id` | `i64` | 更新的资产 ID |
| `file_name` | `string` | 文件名 |
| `file_path` | `string` | 文件路径 |
| `changed_fields` | `string[]` | 变更的字段列表 |
| `timestamp` | `string` | ISO 8601 |

**Subscribers**:

| 订阅者 | 行为 |
|--------|------|
| 前端 Gallery | 更新对应卡片数据 |
| 前端 Lightbox | 如果当前正在查看此资产 → 刷新显示 |
| 前端 MetadataSidebar | 同步更新元数据 |

---

### 2.3 `asset:deleted`

**触发时机**: 资产记录被删除（DELETE FROM assets）

**Emitter**: `AssetService`

**Payload**:

```json
{
  "event": "asset:deleted",
  "asset_id": 1,
  "file_name": "gen_001.png",
  "deleted_by": "manual",
  "timestamp": "2026-07-06T14:30:10"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | `string` | 固定 `"asset:deleted"` |
| `asset_id` | `i64` | 删除的资产 ID |
| `file_name` | `string` | 文件名 |
| `deleted_by` | `string` | `"manual"` / `"scan:orphan"` / `"batch"` |
| `timestamp` | `string` | ISO 8601 |

**Subscribers**:

| 订阅者 | 行为 |
|--------|------|
| 前端 Gallery | 从列表中移除该卡片 |
| 前端 Lightbox | 如果正在查看此资产 → 关闭并跳转到下一个 |
| 前端 BatchToolbar | 更新选中计数 |
| 插件 | 清理相关引用 |

---

### 2.4 `asset:favorite_toggled` (v3 新增)

**触发时机**: 用户切换收藏状态（PATCH /favorite 成功），包括 Gallery 卡片星标和 Lightbox 快捷键 `F`

**Emitter**: `AssetService`

**Payload**:

```json
{
  "event": "asset:favorite_toggled",
  "asset_id": 1,
  "is_favorite": true,
  "timestamp": "2026-07-06T14:30:15"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | `string` | 固定 `"asset:favorite_toggled"` |
| `asset_id` | `i64` | 资产 ID |
| `is_favorite` | `bool` | 新的收藏状态 |
| `timestamp` | `string` | ISO 8601 |

**Subscribers**:

| 订阅者 | 行为 |
|--------|------|
| 前端 Gallery | 更新卡片星标图标（空心 ↔ 实心） |
| 前端 Lightbox | 更新顶部工具栏星标状态 |
| 插件 | 同步收藏状态 |

---

## 3. 扫描事件

### 3.1 `scan:started`

**触发时机**: 扫描任务启动（POST /scan 成功响应后）

**Emitter**: `ScannerService`

**Payload**:

```json
{
  "event": "scan:started",
  "scan_id": "scan-uuid-1",
  "mount_id": "uuid-mount-1",
  "mount_name": "我的图片库",
  "timestamp": "2026-07-06T14:30:00"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | `string` | 固定 `"scan:started"` |
| `scan_id` | `string` | 扫描任务 UUID |
| `mount_id` | `string` | 挂载点 ID |
| `mount_name` | `string` | 挂载点名称 |
| `timestamp` | `string` | ISO 8601 |

**Subscribers**:

| 订阅者 | 行为 |
|--------|------|
| 前端 ScanProgressBanner | 显示扫描中状态 + 进度条 |
| 前端 SidebarExplorer | 更新对应挂载点状态为「扫描中 🔄」 |
| 前端 StatusBar | 显示"扫描中..." |

---

### 3.2 `scan:progress`

**触发时机**: 每处理一个文件（通过 SSE broadcast）

**Emitter**: `ScannerService`

**Payload**:

```json
{
  "event": "scan:progress",
  "scan_id": "scan-uuid-1",
  "current_file": "/home/user/images/photo.png",
  "scanned": 423,
  "total": 1000,
  "status": "progress",
  "timestamp": "2026-07-06T14:30:05"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | `string` | 固定 `"scan:progress"` |
| `scan_id` | `string` | 扫描任务 UUID |
| `current_file` | `string?` | 当前正在处理的文件路径 |
| `scanned` | `u32` | 已处理文件数 |
| `total` | `u32` | 总文件数 |
| `status` | `string` | `"progress"` |
| `timestamp` | `string` | ISO 8601 |

**Subscribers**:

| 订阅者 | 行为 |
|--------|------|
| 前端 ScanProgressBanner | 更新进度条 + 当前文件名 + ETA |
| 前端 SidebarExplorer | 更新挂载点进度百分比 |
| 前端 StatusBar | 更新进度百分比 |

---

### 3.3 `scan:completed`

**触发时机**: 扫描完成（含孤立记录清理）

**Emitter**: `ScannerService`

**Payload**:

```json
{
  "event": "scan:completed",
  "scan_id": "scan-uuid-1",
  "mount_id": "uuid-mount-1",
  "scanned": 1000,
  "new": 50,
  "updated": 5,
  "skipped": 945,
  "orphans_cleaned": 3,
  "duration_ms": 4500,
  "timestamp": "2026-07-06T14:30:10"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | `string` | 固定 `"scan:completed"` |
| `scan_id` | `string` | 扫描任务 UUID |
| `mount_id` | `string` | 挂载点 ID |
| `scanned` | `u32` | 扫描文件总数 |
| `new` | `u32` | 新入库资产数 |
| `updated` | `u32` | 更新资产数 |
| `skipped` | `u32` | 跳过（未变更）数 |
| `orphans_cleaned` | `u32` | 清理的孤立记录数 |
| `duration_ms` | `u64` | 扫描耗时（毫秒） |
| `timestamp` | `string` | ISO 8601 |

**Subscribers**:

| 订阅者 | 行为 |
|--------|------|
| 前端 Gallery | 刷新资产列表 |
| 前端 ScanProgressBanner | 隐藏进度条，显示完成摘要 |
| 前端 SidebarExplorer | 更新挂载点状态为「已扫描」+ 资产计数 |
| 前端 StatusBar | 恢复"就绪"状态 |
| C7 Auto-Register | 检查新资产 → 自动关联 |
| 插件 | 接收通知，处理新资产 |

---

### 3.4 `scan:stopped` (v3 新增)

**触发时机**: 用户手动停止扫描（POST /scan/stop 或点击暂停按钮）

**Emitter**: `ScannerService`

**Payload**:

```json
{
  "event": "scan:stopped",
  "scan_id": "scan-uuid-1",
  "mount_id": "uuid-mount-1",
  "scanned": 423,
  "timestamp": "2026-07-06T14:30:05"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | `string` | 固定 `"scan:stopped"` |
| `scan_id` | `string` | 扫描任务 UUID |
| `mount_id` | `string` | 挂载点 ID |
| `scanned` | `u32` | 已处理文件数 |
| `timestamp` | `string` | ISO 8601 |

**Subscribers**:

| 订阅者 | 行为 |
|--------|------|
| 前端 ScanProgressBanner | 隐藏进度条 |
| 前端 SidebarExplorer | 更新挂载点状态为「已暂停」，显示「恢复」按钮 |
| 前端 StatusBar | 恢复"就绪"状态 |

---

### 3.5 `scan:error`

**触发时机**: 扫描过程中发生致命错误（挂载点不可访问等）

**Emitter**: `ScannerService`

**Payload**:

```json
{
  "event": "scan:error",
  "scan_id": "scan-uuid-1",
  "mount_id": "uuid-mount-1",
  "error": "挂载点不可访问: 权限不足",
  "error_code": 101006,
  "scanned": 300,
  "timestamp": "2026-07-06T14:30:05"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | `string` | 固定 `"scan:error"` |
| `scan_id` | `string` | 扫描任务 UUID |
| `mount_id` | `string` | 挂载点 ID |
| `error` | `string` | 错误描述 |
| `error_code` | `u32` | 错误码 |
| `scanned` | `u32` | 出错前已处理数 |
| `timestamp` | `string` | ISO 8601 |

**Subscribers**:

| 订阅者 | 行为 |
|--------|------|
| 前端 ScanProgressBanner | 显示错误状态 + 重试按钮 |
| 前端 SidebarExplorer | 更新挂载点状态为「扫描失败 ⚠️」 |
| 前端 Toast | 弹出错误通知 |
| 诊断反馈 (07) | 记录事故（reportApiError） |

---

## 4. 挂载点事件

### 4.1 `mount:created`

**触发时机**: 创建新挂载点（POST /storage-mounts 201）

**Emitter**: `StorageMountService`

**Payload**:

```json
{
  "event": "mount:created",
  "mount_id": "uuid-v4-1",
  "name": "我的图片库",
  "mount_type": "local",
  "base_path": "/home/user/images",
  "timestamp": "2026-07-06T14:30:00"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | `string` | 固定 `"mount:created"` |
| `mount_id` | `string` | 挂载点 ID |
| `name` | `string` | 挂载点名称 |
| `mount_type` | `string` | 存储类型 |
| `base_path` | `string` | 根路径 |
| `timestamp` | `string` | ISO 8601 |

**Subscribers**:

| 订阅者 | 行为 |
|--------|------|
| 前端 SidebarExplorer | 添加到挂载点列表 |
| 前端 Toast | "挂载点创建成功" |

---

### 4.2 `mount:updated`

**触发时机**: 更新挂载点配置（PUT /storage-mounts/:id 200）

**Emitter**: `StorageMountService`

**Payload**:

```json
{
  "event": "mount:updated",
  "mount_id": "uuid-v4-1",
  "name": "重命名的图片库",
  "changed_fields": ["name"],
  "timestamp": "2026-07-06T14:30:05"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | `string` | 固定 `"mount:updated"` |
| `mount_id` | `string` | 挂载点 ID |
| `name` | `string` | 当前名称 |
| `changed_fields` | `string[]` | 变更字段列表 |
| `timestamp` | `string` | ISO 8601 |

---

### 4.3 `mount:deleted`

**触发时机**: 删除挂载点（DELETE /storage-mounts/:id 204）

**Emitter**: `StorageMountService`

**Payload**:

```json
{
  "event": "mount:deleted",
  "mount_id": "uuid-v4-1",
  "name": "旧项目",
  "timestamp": "2026-07-06T14:30:10"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | `string` | 固定 `"mount:deleted"` |
| `mount_id` | `string` | 挂载点 ID |
| `name` | `string` | 挂载点名称 |
| `timestamp` | `string` | ISO 8601 |

---

### 4.4 `mount:verified`

**触发时机**: 连接验证完成（POST /verify 返回结果）

**Emitter**: `StorageMountService`

**Payload**:

```json
{
  "event": "mount:verified",
  "mount_id": "uuid-v4-1",
  "status": "ok",
  "message": "路径可访问，发现 1,247 个文件",
  "file_count": 1247,
  "timestamp": "2026-07-06T14:30:00"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | `string` | 固定 `"mount:verified"` |
| `mount_id` | `string` | 挂载点 ID |
| `status` | `string` | `"ok"` / `"error"` |
| `message` | `string` | 验证结果消息 |
| `file_count` | `u32?` | 发现文件数（仅 status=ok） |
| `timestamp` | `string` | ISO 8601 |

---

## 5. 框架生命周期事件交互 (v3 新增)

> 资产管理模块需要响应 Workbench 框架层的 `module:*` 事件。这些事件由 10-app-shell 定义并 dispatch，02 模块作为订阅者。

### 5.1 `module:open` → 模块初始化

| 订阅者 | 行为 |
|--------|------|
| **AssetsModuleView** | 首次渲染：建立 SSE 连接（`GET /api/v1/assets/stream`），发起初始 `GET /api/v1/assets` |
| **SidebarExplorer** | 懒加载：首次切换到「资源」Tab 时，发起 `GET /api/v1/storage-mounts` |
| **SidebarFilter** | 懒加载：首次切换到「筛选」Tab 时，读取类型计数 |

### 5.2 `module:close` → 模块清理

| 订阅者 | 行为 |
|--------|------|
| **AssetsModuleView** | 关闭 SSE EventSource 连接，取消进行中的 fetch 请求（AbortController） |
| **Lightbox** | 如果打开中 → 自动关闭 |
| **BatchToolbar** | 退出批量选择模式 |

### 5.3 `workbench:panel:toggle` → 布局调整

| 订阅者 | 行为 |
|--------|------|
| **Gallery** | Sidebar 折叠/展开时重新计算网格列数（`sidebarCollapsed` → 增加列数） |

---

## 6. 前端事件订阅模式

### 6.1 SSE → CustomEvent 桥接

```typescript
// src/shared/events.ts — 扩展

// SSE EventSource 连接
const scanEventSource = new EventSource(`${baseUrl}/api/v1/assets/stream`);

scanEventSource.addEventListener('progress', (e) => {
  const data: ScannerProgress = JSON.parse(e.data);
  window.dispatchEvent(new CustomEvent('scan:progress', { detail: data }));
});

scanEventSource.addEventListener('complete', (e) => {
  const data: ScanCompletedSummary = JSON.parse(e.data);
  window.dispatchEvent(new CustomEvent('scan:completed', { detail: data }));
});

scanEventSource.addEventListener('stopped', (e) => {
  const data = JSON.parse(e.data);
  window.dispatchEvent(new CustomEvent('scan:stopped', { detail: data }));
});

scanEventSource.addEventListener('error', (e) => {
  const data: ScanErrorSummary = JSON.parse(e.data);
  window.dispatchEvent(new CustomEvent('scan:error', { detail: data }));
});
```

### 6.2 框架事件订阅示例

```typescript
// src/modules/assets/AssetsModuleView.tsx
import { onWorkbenchEvent } from '@shared/types/workbench-events';

useEffect(() => {
  // 监听框架 module:open — 模块激活时初始化
  const unsubOpen = onWorkbenchEvent('module:open', (e) => {
    if (e.detail.moduleId === 'assets') {
      // 建立 SSE 连接，发起初始数据加载
      connectSSE();
      fetchAssets({ page: 1 });
    }
  });

  // 监听框架 module:close — 模块关闭时清理
  const unsubClose = onWorkbenchEvent('module:close', (e) => {
    if (e.detail.moduleId === 'assets' && !e.detail.hasOtherTabs) {
      disconnectSSE();
      abortController.abort();
    }
  });

  return () => { unsubOpen(); unsubClose(); };
}, []);
```

### 6.3 插件订阅示例

```typescript
// 插件内订阅资产事件
import { onAssetEvent } from '@shared/events';

// 订阅资产创建
const unsubscribe = onAssetEvent('asset:created', (event) => {
  console.log(`新资产: ${event.file_name}`);
  // 插件自定义处理
});

// 组件卸载时取消订阅
onUnmounted(() => unsubscribe());
```

### 6.4 前端 Hooks

```typescript
// src/shared/hooks/useScanEvents.ts
export function useScanProgress(mountId?: string) {
  const [progress, setProgress] = useState<ScannerProgress | null>(null);

  useEffect(() => {
    const handler = (e: CustomEvent<ScannerProgress>) => {
      if (!mountId || e.detail.mount_id === mountId) {
        setProgress(e.detail);
      }
    };
    window.addEventListener('scan:progress', handler as EventListener);
    return () => window.removeEventListener('scan:progress', handler as EventListener);
  }, [mountId]);

  return progress;
}
```

---

## 7. 事件可靠性保证

| 机制 | 说明 |
|------|------|
| **SSE 自动重连** | EventSource 内置重连（3 秒间隔），断线后自动恢复 |
| **事件去重** | 基于 `scan_id` + `asset_id` 组合去重，避免重复处理 |
| **心跳保活** | SSE 每 30 秒发送 `heartbeat` 事件，防止代理断开 |
| **幂等处理** | 订阅者实现幂等：同一 `asset:created` 事件重复收到 → 检查 asset_id 是否已在本地状态 |
| **事件丢失兜底** | 扫描完成后 Gallery 刷新列表（GET /assets），覆盖事件丢失场景 |
| **broadcast 容量** | tokio::sync::broadcast channel 容量 256，慢消费者不会阻塞生产者 |
| **框架事件隔离** | 单个 handler 抛异常不阻塞其他 handler（EventBus try/catch 包裹） |

---

## 8. 事件命名空间约定

| 前缀 | 范围 | 示例 |
|------|------|------|
| `module:*` | 框架层：模块生命周期 | `module:open`、`module:close` |
| `workbench:*` | 框架层：Workbench 操作 | `workbench:panel:toggle`、`workbench:layout:resize` |
| `asset:*` | 02 业务：资产事件 | `asset:created`、`asset:favorite_toggled` |
| `scan:*` | 02 业务：扫描事件 | `scan:started`、`scan:stopped` |
| `mount:*` | 02 业务：挂载事件 | `mount:created`、`mount:verified` |
| `task:*` | 03 业务：任务事件 | `task:completed` |
| `plugin:*` | 00 业务：插件事件 | `plugin:installed` |

> **冲突检查**: 所有命名空间无冲突。框架层事件通过 `module:*` / `workbench:*` 前缀隔离，业务层事件通过 `asset:*` / `scan:*` / `mount:*` 前缀隔离。

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 11 个事件完整定义：asset(3) + scan(4) + mount(4) |
| 2026-07-08 | **v3 对齐**: 新增 `asset:favorite_toggled` 事件 (§2.4)；新增 `scan:stopped` 事件 (§3.4)；新增 §5 框架生命周期事件交互（module:open / module:close / workbench:panel:toggle）；新增 §6.2 框架事件订阅示例；更新事件总览图增加框架层事件；Subscribers 表更新为对齐新原型组件名称 |
| 2026-07-10 | **[doc-updater 修缮]**: 删除 [ADDITIVE 03] 03 痕迹（`mount:created` payload 中 is_default 字段、§9 [ADDITIVE 03] 事件复用说明）—— 03 行为唯一记录于 03-default-asset-mount patch 文档 |
