# API Contracts: 02-asset-management

> **Change**: 02-asset-management | **Capabilities**: C1–C10  
> **阶段**: contract | **日期**: 2026-07-06  
> **最后更新**: 2026-07-08（对齐 Workbench 框架 + 新原型 v3）  
> **Base URL**: `http://127.0.0.1:18080/api/v1`（文档示例，实际由 `AppConfig.server.host:port` 决定）  
> **权威来源**: [proposal.md](../proposal.md) · [specs/](../specs/) · [domain-models.md](domain-models.md) · [module-integration.md](../../../../standards/module-integration.md)  
> **架构决策**: ADR-002 (Axum) · ADR-004 (API 前缀) · ADR-007 (SSE)  
> **质量阈值**: 每个 endpoint 至少 1 个 happy path + 1 个 error case contract test 骨架

---

## 0. 框架槽位映射 (v3 新增)

> 资产管理模块不再拥有独立路由。所有 API 调用由嵌入 Workbench 的组件发起。

```
Workbench 框架槽位              →  对应的 API 端点
──────────────────────────────────────────────────────
Sidebar "资源" Tab             →  GET/POST /storage-mounts, POST scan/verify
Sidebar "筛选" Tab             →  GET /assets（file_type 参数）
WorkbenchArea (Gallery)        →  GET /assets（分页列表 + 搜索）
WorkbenchArea (Lightbox)       →  GET /assets/:id（详情 + aigc_meta）
WorkbenchArea (BatchToolbar)   →  POST /assets/batch
ModuleToolbar (SearchInput)    →  GET /assets?search=
ModuleToolbar (RefreshButton)  →  GET /assets（刷新）
ScanProgressBanner             →  GET /assets/stream (SSE)
```

> **API 入口唯一性**: 前端所有 API 调用必须通过 `src/shared/api-client.ts` 发起，不直接在组件中 fetch。

---

## 1. 契约总览

```
/api/v1/
├── assets/
│   ├── GET    /assets              → 资产列表（分页/筛选/排序/搜索）
│   ├── GET    /assets/:id          → 资产详情（含 aigc_meta）
│   ├── DELETE /assets/:id          → 删除资产
│   ├── PATCH  /assets/:id/favorite → 切换收藏
│   ├── GET    /assets/stream       → SSE 扫描进度
│   └── POST   /assets/batch        → 批量删除
│
├── storage-mounts/
│   ├── GET    /storage-mounts       → 挂载点列表
│   ├── POST   /storage-mounts       → 创建挂载点
│   ├── GET    /storage-mounts/:id   → 挂载点详情
│   ├── PUT    /storage-mounts/:id   → 更新挂载点
│   ├── DELETE /storage-mounts/:id   → 删除挂载点
│   ├── POST   /storage-mounts/:id/scan   → 触发扫描
│   ├── POST   /storage-mounts/:id/scan/stop → ★ v3 新增：停止扫描
│   └── POST   /storage-mounts/:id/verify → 验证连接
```

> **约定**: 所有响应统一使用 `ApiResponse<T>` 包装（见 01-scaffold-foundation domain-models.md §3）。错误响应格式见 §4。

---

## 2. 资产端点

### 2.1 `GET /api/v1/assets` — 资产列表

**用途**: 分页查询资产列表，支持类型筛选、关键词搜索、收藏过滤、排序。供 Gallery 和 Sidebar Filter Tab 使用。

| 项目 | 内容 |
|------|------|
| **Method** | GET |
| **Path** | `/api/v1/assets` |
| **Auth** | 无 |
| **Query Params** | 见下表 |

**Query Parameters**:

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `page` | `u32` | `1` | 页码（≥ 1） |
| `page_size` | `u32` | `50` | 每页条数（1–100） |
| `file_type` | `string?` | — | 逗号分隔: `"image,video,audio"`，空=全部 |
| `search` | `string?` | — | 关键词搜索（匹配 file_name + prompt） |
| `favorite_only` | `bool?` | — | 仅收藏（`true`） |
| `sort_by` | `string?` | — | 排序字段: `name` / `date` / `size` / `type` |
| `sort_order` | `string?` | `"desc"` | 排序方向: `asc` / `desc` |
| `mount_id` | `string?` | — | 按挂载点筛选 |

**成功响应** (200):

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "file_name": "gen_001.png",
      "file_path": "/home/user/images/gen_001.png",
      "file_type": "image",
      "file_size": 2410000,
      "file_hash": "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0",
      "mime_type": "image/png",
      "file_ext": ".png",
      "thumbnail_path": "/data/thumbnails/a1/a1b2c3d4e5f6.webp",
      "is_favorite": true,
      "technical_meta": {
        "width": 1024,
        "height": 1024
      },
      "mount_id": "uuid-mount-1"
    }
  ],
  "page": 1,
  "page_size": 50,
  "total": 100,
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**错误场景**:

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| 无效 page（< 1） | 400 | — | `"page 必须 ≥ 1"` |
| 无效 page_size（> 100） | 400 | — | `"page_size 必须在 1-100 之间"` |
| 无效 sort_by | 400 | — | `"sort_by 必须是 name/date/size/type 之一"` |
| 数据库查询失败 | 500 | 100001 | DB 连接断开 |

---

### 2.2 `GET /api/v1/assets/:id` — 资产详情

**用途**: 获取单个资产的完整详情（含 AIGC 元数据）。供 Lightbox + MetadataSidebar 使用。

| 项目 | 内容 |
|------|------|
| **Method** | GET |
| **Path** | `/api/v1/assets/:id` |
| **Auth** | 无 |

**路径参数**:

| 参数 | 类型 | 说明 |
|------|------|------|
| `id` | `i64` | 资产 ID |

**成功响应** (200):

```json
{
  "success": true,
  "data": {
    "id": 1,
    "file_name": "gen_001.png",
    "file_path": "/home/user/images/gen_001.png",
    "file_type": "image",
    "file_size": 2410000,
    "file_hash": "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0",
    "mime_type": "image/png",
    "file_ext": ".png",
    "thumbnail_path": "/data/thumbnails/a1/a1b2c3d4e5f6.webp",
    "is_favorite": true,
    "technical_meta": { "width": 1024, "height": 1024 },
    "mount_id": "uuid-mount-1",
    "aigc_meta": {
      "source_tool": "comfyui",
      "model_name": "sd_xl_base_1.0",
      "prompt": "a beautiful sunset over mountains",
      "negative_prompt": "blurry, low quality",
      "steps": 20,
      "sampler": "euler",
      "cfg_scale": 7.0,
      "seed": 1234567890,
      "width": 1024,
      "height": 1024,
      "workflow_json": "{\"nodes\":[...]}",
      "raw_parameters": null,
      "extracted_at": "2026-07-06T14:30:00"
    },
    "parent_path": "/home/user/images",
    "created_time": "2026-07-05T10:00:00",
    "modified_time": "2026-07-05T10:05:00",
    "last_scanned": "2026-07-06T14:30:00",
    "created_at": "2026-07-06T14:30:00",
    "updated_at": "2026-07-06T14:30:00"
  },
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**错误场景**:

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| 资产不存在 | 404 | 101001 | `"Asset not found: {id}"` |
| 无效 ID 格式 | 400 | — | `"无效的资产 ID"` |
| 数据库查询失败 | 500 | 100001 | — |

---

### 2.3 `DELETE /api/v1/assets/:id` — 删除资产

**用途**: 删除资产记录（不删除源文件）。CASCADE 删除关联的 aigc_meta 和缩略图文件。

| 项目 | 内容 |
|------|------|
| **Method** | DELETE |
| **Path** | `/api/v1/assets/:id` |
| **Auth** | 无 |

**路径参数**:

| 参数 | 类型 | 说明 |
|------|------|------|
| `id` | `i64` | 资产 ID |

**成功响应** (204): 无 body。

**错误场景**:

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| 资产不存在 | 404 | 101001 | `"Asset not found: {id}"` |
| 文件系统错误（缩略图删除失败） | 200 | — | Warning 级：资产记录已删除，缩略图清理失败（不阻塞） |

---

### 2.4 `PATCH /api/v1/assets/:id/favorite` — 切换收藏

**用途**: 切换单个资产的收藏状态。供 Gallery 卡片星标和 Lightbox 快捷键 `F` 使用。

| 项目 | 内容 |
|------|------|
| **Method** | PATCH |
| **Path** | `/api/v1/assets/:id/favorite` |
| **Auth** | 无 |
| **Content-Type** | `application/json` |

**路径参数**:

| 参数 | 类型 | 说明 |
|------|------|------|
| `id` | `i64` | 资产 ID |

**Request Body**:

```json
{
  "is_favorite": true
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `is_favorite` | `boolean` | ✅ | `true` = 收藏，`false` = 取消收藏 |

**成功响应** (200):

```json
{
  "success": true,
  "data": {
    "id": 1,
    "file_name": "gen_001.png",
    "file_path": "/home/user/images/gen_001.png",
    "file_type": "image",
    "file_size": 2410000,
    "file_hash": "a1b2c3d4...",
    "mime_type": "image/png",
    "file_ext": ".png",
    "thumbnail_path": "/data/thumbnails/a1/a1b2c3d4e5f6.webp",
    "is_favorite": true,
    "technical_meta": { "width": 1024, "height": 1024 },
    "mount_id": "uuid-mount-1"
  },
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**错误场景**:

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| 资产不存在 | 404 | 101001 | `"Asset not found: {id}"` |
| 缺少 `is_favorite` 字段 | 422 | — | JSON 校验失败 |

---

### 2.5 `GET /api/v1/assets/stream` — SSE 扫描进度

**用途**: Server-Sent Events 端点，实时推送扫描进度。供 ScanProgressBanner（WorkbenchArea 内）消费。

| 项目 | 内容 |
|------|------|
| **Method** | GET |
| **Path** | `/api/v1/assets/stream` |
| **Content-Type** | `text/event-stream` |
| **Auth** | 无 |

**SSE 事件类型**:

| event 类型 | data 结构 | 触发时机 |
|------------|-----------|----------|
| `progress` | `ScannerProgress` | 每处理一个文件 |
| `complete` | `ScanCompletedSummary` | 扫描完成 |
| `stopped` | `{ scan_id, status: "stopped", scanned }` | ★ v3 新增：用户停止扫描 |
| `error` | `ScanErrorSummary` | 扫描出错 |

**`progress` 事件示例**:

```
event: progress
data: {"scan_id":"scan-uuid-1","current_file":"/home/user/images/photo.png","scanned":423,"total":1000,"status":"progress"}
```

**`complete` 事件示例**:

```
event: complete
data: {"scan_id":"scan-uuid-1","status":"completed","scanned":1000,"new":50,"updated":5,"skipped":945}
```

**`stopped` 事件示例** (v3 新增):

```
event: stopped
data: {"scan_id":"scan-uuid-1","status":"stopped","scanned":423}
```

**`error` 事件示例**:

```
event: error
data: {"scan_id":"scan-uuid-1","error":"挂载点不可访问","error_code":101006}
```

---

### 2.6 `POST /api/v1/assets/batch` — 批量删除

**用途**: 批量删除资产记录。采用「尽力而为」策略，逐个删除，收集失败项。供 BatchToolbar 使用。

| 项目 | 内容 |
|------|------|
| **Method** | POST |
| **Path** | `/api/v1/assets/batch` |
| **Auth** | 无 |
| **Content-Type** | `application/json` |

**Request Body**:

```json
{
  "ids": [1, 2, 3, 4, 5]
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `ids` | `number[]` | ✅ | 资产 ID 列表，非空 |

**成功响应** (200):

```json
{
  "success": true,
  "data": {
    "deleted": 4,
    "failed": [
      { "id": 3, "reason": "资产不存在" }
    ]
  },
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**错误场景**:

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| `ids` 为空数组 | 400 | — | `"ids 不能为空"` |
| 全部 ID 不存在 | 200 | — | `deleted: 0, failed: [...]`（所有项失败） |

---

## 3. 存储挂载端点

### 3.1 `POST /api/v1/storage-mounts` — 创建挂载点

**用途**: 创建新的存储挂载点（Phase 1 仅 local）。供 Sidebar Explorer Tab 的「添加资产目录」对话框使用。

| 项目 | 内容 |
|------|------|
| **Method** | POST |
| **Path** | `/api/v1/storage-mounts` |
| **Auth** | 无 |
| **Content-Type** | `application/json` |

**Request Body**:

```json
{
  "name": "我的图片库",
  "mount_type": "local",
  "base_path": "/home/user/images"
}
```

| 字段 | 类型 | 必填 | 约束 |
|------|------|------|------|
| `name` | `string` | ✅ | 非空，≤ 255 字符 |
| `mount_type` | `string` | ✅ | `"local"`（Phase 1） |
| `base_path` | `string` | ✅ | 非空，绝对路径 |

**成功响应** (201):

```json
{
  "success": true,
  "data": {
    "id": "uuid-v4",
    "name": "我的图片库",
    "mount_type": "local",
    "base_path": "/home/user/images",
    "enabled": true,
    "scan_interval": 0,
    "last_scanned_at": null,
    "asset_count": 0
  },
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**错误场景**:

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| `name` 为空 | 422 | — | `"name 不能为空"` |
| `name` > 255 字符 | 422 | — | `"name 不能超过 255 字符"` |
| `mount_type` 无效 | 422 | — | `"mount_type 必须是 local/sftp/s3/webdav 之一"` |
| `base_path` 为空 | 422 | — | `"base_path 不能为空"` |
| 重复 base_path | 409 | — | `"该路径已被挂载点 '{name}' 使用"` |
| `mount_type` 非 local（Phase 1） | 400 | — | `"Phase 1 仅支持 local 挂载类型"` |

---

### 3.2 `GET /api/v1/storage-mounts` — 挂载点列表

**用途**: 获取所有存储挂载点。供 Sidebar Explorer Tab 使用。

| 项目 | 内容 |
|------|------|
| **Method** | GET |
| **Path** | `/api/v1/storage-mounts` |
| **Auth** | 无 |

**成功响应** (200):

```json
{
  "success": true,
  "data": [
    {
      "id": "uuid-v4-1",
      "name": "我的图片库",
      "mount_type": "local",
      "base_path": "/home/user/images",
      "enabled": true,
      "scan_interval": 0,
      "last_scanned_at": "2026-07-06T14:30:00",
      "asset_count": 1247
    }
  ],
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

---

### 3.3 `GET /api/v1/storage-mounts/:id` — 挂载点详情

**用途**: 获取单个挂载点详情。

| 项目 | 内容 |
|------|------|
| **Method** | GET |
| **Path** | `/api/v1/storage-mounts/:id` |
| **Auth** | 无 |

**路径参数**:

| 参数 | 类型 | 说明 |
|------|------|------|
| `id` | `string` | 挂载点 ID (UUID) |

**成功响应** (200): 同 3.2 列表项结构。

**错误场景**:

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| 挂载点不存在 | 404 | 101007 | `"Storage mount not found: {id}"` |

---

### 3.4 `PUT /api/v1/storage-mounts/:id` — 更新挂载点

**用途**: 更新挂载点配置（名称、路径、启用状态、扫描间隔）。供 Sidebar Explorer Tab 右键菜单「编辑」使用。

| 项目 | 内容 |
|------|------|
| **Method** | PUT |
| **Path** | `/api/v1/storage-mounts/:id` |
| **Auth** | 无 |
| **Content-Type** | `application/json` |

**Request Body**:

```json
{
  "name": "重命名的图片库",
  "enabled": false
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `name` | `string?` | — | 新名称（≤ 255 字符） |
| `base_path` | `string?` | — | 新路径 |
| `enabled` | `bool?` | — | 启用/禁用 |
| `scan_interval` | `i32?` | — | 扫描间隔（0=手动） |

**成功响应** (200):

```json
{
  "success": true,
  "data": {
    "id": "uuid-v4-1",
    "name": "重命名的图片库",
    "mount_type": "local",
    "base_path": "/home/user/images",
    "enabled": false,
    "scan_interval": 0,
    "last_scanned_at": "2026-07-06T14:30:00",
    "asset_count": 1247
  },
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**错误场景**:

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| 挂载点不存在 | 404 | 101007 | `"Storage mount not found: {id}"` |
| base_path 重复 | 409 | — | `"该路径已被挂载点 '{name}' 使用"` |

---

### 3.5 `DELETE /api/v1/storage-mounts/:id` — 删除挂载点

**用途**: 删除挂载点。关联的 assets.mount_id 被 SET NULL（不删除资产）。供 Sidebar Explorer Tab 右键菜单「移除挂载」使用。

| 项目 | 内容 |
|------|------|
| **Method** | DELETE |
| **Path** | `/api/v1/storage-mounts/:id` |
| **Auth** | 无 |

**路径参数**:

| 参数 | 类型 | 说明 |
|------|------|------|
| `id` | `string` | 挂载点 ID |

**处理流程**:

```
1. SELECT id FROM storage_mounts WHERE id = ?
2. if row is None → 404 (101007) "Storage mount not found: {id}"
3. DELETE FROM storage_mounts WHERE id = ?  (FK ON DELETE SET NULL → assets.mount_id)
4. emit mount:deleted event
5. → 204
```

**成功响应** (204): 无 body。

**错误场景**:

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| 挂载点不存在 | 404 | 101007 | `"Storage mount not found: {id}"` |

---

### 3.6 `POST /api/v1/storage-mounts/:id/scan` — 触发扫描

**用途**: 触发指定挂载点的文件扫描。供 Sidebar Explorer Tab 的「开始扫描」/「重新扫描」按钮使用。

| 项目 | 内容 |
|------|------|
| **Method** | POST |
| **Path** | `/api/v1/storage-mounts/:id/scan` |
| **Auth** | 无 |

**路径参数**:

| 参数 | 类型 | 说明 |
|------|------|------|
| `id` | `string` | 挂载点 ID |

**成功响应** (202):

```json
{
  "success": true,
  "data": {
    "scan_id": "scan-uuid-1",
    "message": "扫描已启动"
  },
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**错误场景**:

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| 挂载点不存在 | 404 | 101007 | `"Storage mount not found: {id}"` |
| 挂载点未启用 | 400 | — | `"挂载点未启用"` |
| 扫描已在进行中 | 409 | 101005 | `"扫描任务已在进行中"` |
| 挂载点连接失败 | 502 | 101006 | `"挂载点不可访问"` |

---

### 3.7 `POST /api/v1/storage-mounts/:id/scan/stop` — 停止扫描 (v3 新增)

**用途**: 停止正在进行的扫描任务。供 Sidebar Explorer Tab 的「暂停」按钮使用。

| 项目 | 内容 |
|------|------|
| **Method** | POST |
| **Path** | `/api/v1/storage-mounts/:id/scan/stop` |
| **Auth** | 无 |

**路径参数**:

| 参数 | 类型 | 说明 |
|------|------|------|
| `id` | `string` | 挂载点 ID |

**成功响应** (200):

```json
{
  "success": true,
  "data": {
    "scan_id": "scan-uuid-1",
    "status": "stopped",
    "scanned": 423
  },
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**错误场景**:

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| 挂载点不存在 | 404 | 101007 | `"Storage mount not found: {id}"` |
| 无进行中的扫描 | 400 | — | `"没有进行中的扫描任务"` |

---

### 3.8 `POST /api/v1/storage-mounts/:id/verify` — 验证连接

**用途**: 验证挂载点路径是否可访问。

| 项目 | 内容 |
|------|------|
| **Method** | POST |
| **Path** | `/api/v1/storage-mounts/:id/verify` |
| **Auth** | 无 |

**路径参数**:

| 参数 | 类型 | 说明 |
|------|------|------|
| `id` | `string` | 挂载点 ID |

**成功响应** (200) — 路径可访问:

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "message": "路径可访问，发现 1,247 个文件",
    "file_count": 1247
  },
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**成功响应** (200) — 路径不可访问（仍为 200，通过 status 字段区分）:

```json
{
  "success": true,
  "data": {
    "status": "error",
    "message": "路径不可访问: 权限不足",
    "file_count": null
  },
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**错误场景**:

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| 挂载点不存在 | 404 | 101007 | `"Storage mount not found: {id}"` |

---

## 4. 通用 HTTP 约定

### 4.1 错误响应格式

所有错误统一使用 `ApiResponse<T>` 包装，`success=false`：

```json
{
  "success": false,
  "error": {
    "code": 101001,
    "severity": "error",
    "message": "Asset not found: 999"
  },
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

### 4.2 02 涉及的错误码速查

| code | HTTP | message 模板 |
|------|------|-------------|
| 100001 | 500 | `Database connection failed: {reason}` |
| 101001 | 404 | `Asset not found: {id}` |
| 101002 | 500 | `File not readable: {path}` |
| 101003 | 200 | `Metadata extraction failed: {path}` (Warning) |
| 101004 | 200 | `Thumbnail generation failed: {path}` (Warning) |
| 101005 | 409 | `Scan already in progress` |
| 101006 | 502 | `Mount point connection failed: {reason}` |
| 101007 | 404 | `Storage mount not found: {id}` |

### 4.3 分页约定

- 默认 `page=1`, `page_size=50`
- `page_size` 最大 `100`
- 响应含 `page`, `page_size`, `total` 三个字段

### 4.4 Axum Router 构建伪代码

```rust
// src-tauri/src/api/mod.rs — 增量添加

pub fn build_router(state: AppState) -> Router {
    Router::new()
        // ... 已有路由 (health, plugins, events) ...
        // Assets
        .route("/api/v1/assets", get(assets::list_assets))
        .route("/api/v1/assets/stream", get(assets::scan_stream))
        .route("/api/v1/assets/batch", post(assets::batch_delete))
        .route("/api/v1/assets/{id}", get(assets::get_asset).delete(assets::delete_asset))
        .route("/api/v1/assets/{id}/favorite", patch(assets::toggle_favorite))
        // Storage Mounts
        .route("/api/v1/storage-mounts", get(storage_mounts::list_mounts).post(storage_mounts::create_mount))
        .route("/api/v1/storage-mounts/{id}",
            get(storage_mounts::get_mount)
            .put(storage_mounts::update_mount)
            .delete(storage_mounts::delete_mount))
        .route("/api/v1/storage-mounts/{id}/scan", post(storage_mounts::trigger_scan))
        .route("/api/v1/storage-mounts/{id}/scan/stop", post(storage_mounts::stop_scan))  // ★ v3 新增
        .route("/api/v1/storage-mounts/{id}/verify", post(storage_mounts::verify_mount))
        // Middleware layers
        .layer(tower_http::cors::CorsLayer::permissive())
        .layer(tower_http::trace::TraceLayer::new_for_http())
        .layer(tower_http::timeout::TimeoutLayer::new(std::time::Duration::from_secs(30)))
        .with_state(state)
}
```

---

## 5. Contract Test 骨架

> **质量阈值**: 每个 endpoint 至少 1 个 happy path + 1 个 error case。
> 使用 Rust 伪代码（`#[tokio::test]`），未实现的功能用 `#[ignore]` 标记。

### 5.1 文件位置

```
src-tauri/tests/
├── health_contract_test.rs        ← 已有（01）
├── plugin_api_contract_test.rs    ← 已有（01）
├── migration_contract_test.rs     ← 已有（01）
├── error_contract_test.rs         ← 已有（01）
├── pool_contract_test.rs          ← 已有（01）
├── asset_api_contract_test.rs     ★ 新增
└── storage_mount_api_contract_test.rs ★ 新增
```

---

### 5.2 Asset API Contract Tests

```rust
// src-tauri/tests/asset_api_contract_test.rs

use axum::http::StatusCode;
use serde_json::{json, Value};

mod test_helpers; // 共享的 test App 启动工具

/// ─── GET /api/v1/assets ─────────────────────────────────

/// 契约: GET /api/v1/assets → 200 + 分页资产列表
#[tokio::test]
#[ignore = "待实现: AssetService + list handler"]
async fn list_assets_returns_paginated_results() {
    let app = test_helpers::spawn_test_app().await;

    let response = app
        .get("/api/v1/assets")
        .query(&[("page", "1"), ("page_size", "20")])
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::OK);
    let body: Value = response.json().await;
    assert_eq!(body["success"], true);
    assert!(body["data"].is_array());
    assert_eq!(body["page"], 1);
    assert_eq!(body["page_size"], 20);
    assert!(body["total"].is_number());
}

/// 契约: GET /api/v1/assets?sort_by=invalid → 400
#[tokio::test]
#[ignore = "待实现: 查询参数校验"]
async fn list_assets_rejects_invalid_sort_by() {
    let app = test_helpers::spawn_test_app().await;

    let response = app
        .get("/api/v1/assets")
        .query(&[("sort_by", "invalid_field")])
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let body: Value = response.json().await;
    assert_eq!(body["success"], false);
    assert!(body["error"]["message"].as_str().unwrap().contains("sort_by"));
}

/// 契约: GET /api/v1/assets?page=0 → 400
#[tokio::test]
#[ignore = "待实现: page 校验"]
async fn list_assets_rejects_page_less_than_1() {
    let app = test_helpers::spawn_test_app().await;

    let response = app
        .get("/api/v1/assets")
        .query(&[("page", "0")])
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

/// ─── GET /api/v1/assets/:id ─────────────────────────────

/// 契约: GET /api/v1/assets/1 → 200 + 资产详情（含 aigc_meta）
#[tokio::test]
#[ignore = "待实现: get_asset handler"]
async fn get_asset_returns_detail_with_aigc_meta() {
    let app = test_helpers::spawn_test_app().await;
    // Given: 预置一条含 aigc_meta 的资产
    let asset_id = test_helpers::seed_asset_with_aigc_meta(&app).await;

    let response = app
        .get(&format!("/api/v1/assets/{}", asset_id))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::OK);
    let body: Value = response.json().await;
    assert_eq!(body["success"], true);
    assert_eq!(body["data"]["id"], asset_id);
    assert!(body["data"]["aigc_meta"].is_object());
    assert!(body["data"]["aigc_meta"]["prompt"].is_string());
}

/// 契约: GET /api/v1/assets/99999 → 404 (101001)
#[tokio::test]
#[ignore = "待实现: get_asset 不存在"]
async fn get_asset_returns_404_for_nonexistent() {
    let app = test_helpers::spawn_test_app().await;

    let response = app.get("/api/v1/assets/99999").send().await;

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
    let body: Value = response.json().await;
    assert_eq!(body["success"], false);
    assert_eq!(body["error"]["code"], 101001);
}

/// ─── DELETE /api/v1/assets/:id ──────────────────────────

/// 契约: DELETE /api/v1/assets/1 → 204
#[tokio::test]
#[ignore = "待实现: delete_asset handler"]
async fn delete_asset_returns_204() {
    let app = test_helpers::spawn_test_app().await;
    let asset_id = test_helpers::seed_asset(&app).await;

    let response = app
        .delete(&format!("/api/v1/assets/{}", asset_id))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::NO_CONTENT);

    // 验证已删除
    let get_resp = app
        .get(&format!("/api/v1/assets/{}", asset_id))
        .send()
        .await;
    assert_eq!(get_resp.status(), StatusCode::NOT_FOUND);
}

/// 契约: DELETE /api/v1/assets/99999 → 404
#[tokio::test]
#[ignore = "待实现: delete_asset 不存在"]
async fn delete_asset_returns_404_for_nonexistent() {
    let app = test_helpers::spawn_test_app().await;

    let response = app.delete("/api/v1/assets/99999").send().await;

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
    let body: Value = response.json().await;
    assert_eq!(body["error"]["code"], 101001);
}

/// ─── PATCH /api/v1/assets/:id/favorite ──────────────────

/// 契约: PATCH /api/v1/assets/1/favorite { is_favorite: true } → 200
#[tokio::test]
#[ignore = "待实现: toggle_favorite handler"]
async fn toggle_favorite_sets_to_true() {
    let app = test_helpers::spawn_test_app().await;
    let asset_id = test_helpers::seed_asset(&app).await;

    let response = app
        .patch(&format!("/api/v1/assets/{}/favorite", asset_id))
        .json(&json!({ "is_favorite": true }))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::OK);
    let body: Value = response.json().await;
    assert_eq!(body["data"]["is_favorite"], true);
}

/// 契约: PATCH /api/v1/assets/1/favorite { is_favorite: false } → 200
#[tokio::test]
#[ignore = "待实现: toggle_favorite handler"]
async fn toggle_favorite_unsets_to_false() {
    let app = test_helpers::spawn_test_app().await;
    let asset_id = test_helpers::seed_asset_favorited(&app).await;

    let response = app
        .patch(&format!("/api/v1/assets/{}/favorite", asset_id))
        .json(&json!({ "is_favorite": false }))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::OK);
    let body: Value = response.json().await;
    assert_eq!(body["data"]["is_favorite"], false);
}

/// 契约: PATCH /api/v1/assets/99999/favorite → 404
#[tokio::test]
#[ignore = "待实现: toggle_favorite 不存在"]
async fn toggle_favorite_returns_404_for_nonexistent() {
    let app = test_helpers::spawn_test_app().await;

    let response = app
        .patch("/api/v1/assets/99999/favorite")
        .json(&json!({ "is_favorite": true }))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

/// ─── POST /api/v1/assets/batch ──────────────────────────

/// 契约: POST /api/v1/assets/batch { ids: [1,2] } → 200 + deleted:2
#[tokio::test]
#[ignore = "待实现: batch_delete handler"]
async fn batch_delete_removes_multiple_assets() {
    let app = test_helpers::spawn_test_app().await;
    let id1 = test_helpers::seed_asset(&app).await;
    let id2 = test_helpers::seed_asset(&app).await;

    let response = app
        .post("/api/v1/assets/batch")
        .json(&json!({ "ids": [id1, id2] }))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::OK);
    let body: Value = response.json().await;
    assert_eq!(body["data"]["deleted"], 2);
    assert!(body["data"]["failed"].as_array().unwrap().is_empty());
}

/// 契约: POST /api/v1/assets/batch { ids: [] } → 400
#[tokio::test]
#[ignore = "待实现: batch_delete 空 ids"]
async fn batch_delete_rejects_empty_ids() {
    let app = test_helpers::spawn_test_app().await;

    let response = app
        .post("/api/v1/assets/batch")
        .json(&json!({ "ids": [] }))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

/// 契约: POST /api/v1/assets/batch 部分失败 → 200 + 部分结果
#[tokio::test]
#[ignore = "待实现: batch_delete 部分失败"]
async fn batch_delete_returns_partial_results() {
    let app = test_helpers::spawn_test_app().await;
    let id1 = test_helpers::seed_asset(&app).await;
    let nonexistent_id = 99999;

    let response = app
        .post("/api/v1/assets/batch")
        .json(&json!({ "ids": [id1, nonexistent_id] }))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::OK);
    let body: Value = response.json().await;
    assert_eq!(body["data"]["deleted"], 1);
    assert_eq!(body["data"]["failed"].as_array().unwrap().len(), 1);
    assert_eq!(body["data"]["failed"][0]["id"], nonexistent_id);
}
```

---

### 5.3 Storage Mount API Contract Tests

```rust
// src-tauri/tests/storage_mount_api_contract_test.rs

use axum::http::StatusCode;
use serde_json::{json, Value};

mod test_helpers;

/// ─── POST /api/v1/storage-mounts ────────────────────────

/// 契约: POST /api/v1/storage-mounts → 201 + mount
#[tokio::test]
#[ignore = "待实现: create_mount handler"]
async fn create_mount_returns_201() {
    let app = test_helpers::spawn_test_app().await;

    let response = app
        .post("/api/v1/storage-mounts")
        .json(&json!({
            "name": "测试挂载点",
            "mount_type": "local",
            "base_path": "/tmp/test-mount-001"
        }))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::CREATED);
    let body: Value = response.json().await;
    assert_eq!(body["success"], true);
    assert_eq!(body["data"]["name"], "测试挂载点");
    assert_eq!(body["data"]["mount_type"], "local");
    assert!(body["data"]["id"].is_string());
    assert!(body["data"]["enabled"].as_bool().unwrap());
}

/// 契约: POST /api/v1/storage-mounts 空 name → 422
#[tokio::test]
#[ignore = "待实现: create_mount 校验"]
async fn create_mount_rejects_empty_name() {
    let app = test_helpers::spawn_test_app().await;

    let response = app
        .post("/api/v1/storage-mounts")
        .json(&json!({
            "name": "",
            "mount_type": "local",
            "base_path": "/tmp/test"
        }))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::UNPROCESSABLE_ENTITY);
}

/// 契约: POST /api/v1/storage-mounts 重复 base_path → 409
#[tokio::test]
#[ignore = "待实现: create_mount 重复检测"]
async fn create_mount_rejects_duplicate_path() {
    let app = test_helpers::spawn_test_app().await;
    // Given: 已存在挂载点
    app.post("/api/v1/storage-mounts")
        .json(&json!({"name": "第一", "mount_type": "local", "base_path": "/tmp/dup"}))
        .send()
        .await;

    let response = app
        .post("/api/v1/storage-mounts")
        .json(&json!({"name": "第二", "mount_type": "local", "base_path": "/tmp/dup"}))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::CONFLICT);
}

/// ─── GET /api/v1/storage-mounts ─────────────────────────

/// 契约: GET /api/v1/storage-mounts → 200 + 列表
#[tokio::test]
#[ignore = "待实现: list_mounts handler"]
async fn list_mounts_returns_all() {
    let app = test_helpers::spawn_test_app().await;
    // Given: 预置 2 个挂载点
    test_helpers::seed_mount(&app, "挂载A", "/tmp/a").await;
    test_helpers::seed_mount(&app, "挂载B", "/tmp/b").await;

    let response = app.get("/api/v1/storage-mounts").send().await;

    assert_eq!(response.status(), StatusCode::OK);
    let body: Value = response.json().await;
    assert!(body["data"].as_array().unwrap().len() >= 2);
}

/// ─── GET /api/v1/storage-mounts/:id ─────────────────────

/// 契约: GET /api/v1/storage-mounts/{id} → 200
#[tokio::test]
#[ignore = "待实现: get_mount handler"]
async fn get_mount_returns_detail() {
    let app = test_helpers::spawn_test_app().await;
    let mount_id = test_helpers::seed_mount(&app, "详情测试", "/tmp/detail").await;

    let response = app
        .get(&format!("/api/v1/storage-mounts/{}", mount_id))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::OK);
    let body: Value = response.json().await;
    assert_eq!(body["data"]["id"], mount_id);
}

/// 契约: GET /api/v1/storage-mounts/nonexistent → 404
#[tokio::test]
#[ignore = "待实现: get_mount 不存在"]
async fn get_mount_returns_404_for_nonexistent() {
    let app = test_helpers::spawn_test_app().await;

    let response = app
        .get("/api/v1/storage-mounts/nonexistent-id")
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
    let body: Value = response.json().await;
    assert_eq!(body["error"]["code"], 101007);
}

/// ─── PUT /api/v1/storage-mounts/:id ─────────────────────

/// 契约: PUT /api/v1/storage-mounts/{id} → 200 + 更新后数据
#[tokio::test]
#[ignore = "待实现: update_mount handler"]
async fn update_mount_changes_name() {
    let app = test_helpers::spawn_test_app().await;
    let mount_id = test_helpers::seed_mount(&app, "旧名称", "/tmp/update").await;

    let response = app
        .put(&format!("/api/v1/storage-mounts/{}", mount_id))
        .json(&json!({ "name": "新名称" }))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::OK);
    let body: Value = response.json().await;
    assert_eq!(body["data"]["name"], "新名称");
}

/// 契约: PUT /api/v1/storage-mounts/nonexistent → 404
#[tokio::test]
#[ignore = "待实现: update_mount 不存在"]
async fn update_mount_returns_404_for_nonexistent() {
    let app = test_helpers::spawn_test_app().await;

    let response = app
        .put("/api/v1/storage-mounts/nonexistent-id")
        .json(&json!({ "name": "新名称" }))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

/// ─── DELETE /api/v1/storage-mounts/:id ──────────────────

/// 契约: DELETE /api/v1/storage-mounts/{id} → 204
#[tokio::test]
#[ignore = "待实现: delete_mount handler"]
async fn delete_mount_returns_204() {
    let app = test_helpers::spawn_test_app().await;
    let mount_id = test_helpers::seed_mount(&app, "待删除", "/tmp/delete-me").await;

    let response = app
        .delete(&format!("/api/v1/storage-mounts/{}", mount_id))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::NO_CONTENT);

    // 验证已删除
    let get_resp = app
        .get(&format!("/api/v1/storage-mounts/{}", mount_id))
        .send()
        .await;
    assert_eq!(get_resp.status(), StatusCode::NOT_FOUND);
}

/// 契约: DELETE /api/v1/storage-mounts/nonexistent → 404
#[tokio::test]
#[ignore = "待实现: delete_mount 不存在"]
async fn delete_mount_returns_404_for_nonexistent() {
    let app = test_helpers::spawn_test_app().await;

    let response = app
        .delete("/api/v1/storage-mounts/nonexistent-id")
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

/// ─── POST /api/v1/storage-mounts/:id/scan ───────────────

/// 契约: POST /api/v1/storage-mounts/{id}/scan → 202
#[tokio::test]
#[ignore = "待实现: trigger_scan handler"]
async fn trigger_scan_returns_202() {
    let app = test_helpers::spawn_test_app().await;
    let mount_id = test_helpers::seed_mount_enabled(&app, "扫描测试", "/tmp/scan-test").await;

    let response = app
        .post(&format!("/api/v1/storage-mounts/{}/scan", mount_id))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::ACCEPTED);
    let body: Value = response.json().await;
    assert!(body["data"]["scan_id"].is_string());
}

/// 契约: POST /api/v1/storage-mounts/{id}/scan 未启用 → 400
#[tokio::test]
#[ignore = "待实现: trigger_scan 未启用"]
async fn trigger_scan_rejects_disabled_mount() {
    let app = test_helpers::spawn_test_app().await;
    let mount_id = test_helpers::seed_mount_disabled(&app, "禁用挂载", "/tmp/disabled").await;

    let response = app
        .post(&format!("/api/v1/storage-mounts/{}/scan", mount_id))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

/// 契约: POST /api/v1/storage-mounts/{id}/scan 已在扫描 → 409 (101005)
#[tokio::test]
#[ignore = "待实现: trigger_scan 重复扫描"]
async fn trigger_scan_rejects_concurrent_scan() {
    let app = test_helpers::spawn_test_app().await;
    let mount_id = test_helpers::seed_mount_enabled(&app, "并发测试", "/tmp/concurrent").await;

    // 第一次扫描
    app.post(&format!("/api/v1/storage-mounts/{}/scan", mount_id))
        .send()
        .await;

    // 第二次扫描（并发）
    let response = app
        .post(&format!("/api/v1/storage-mounts/{}/scan", mount_id))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::CONFLICT);
    let body: Value = response.json().await;
    assert_eq!(body["error"]["code"], 101005);
}

/// ─── POST /api/v1/storage-mounts/:id/scan/stop ────────── ★ v3 新增

/// 契约: POST /api/v1/storage-mounts/{id}/scan/stop → 200 { status: "stopped" }
#[tokio::test]
#[ignore = "待实现: stop_scan handler"]
async fn stop_scan_returns_stopped_status() {
    let app = test_helpers::spawn_test_app().await;
    let mount_id = test_helpers::seed_mount_enabled(&app, "停止测试", "/tmp/stop-test").await;

    // 先触发扫描
    app.post(&format!("/api/v1/storage-mounts/{}/scan", mount_id))
        .send()
        .await;

    // 停止扫描
    let response = app
        .post(&format!("/api/v1/storage-mounts/{}/scan/stop", mount_id))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::OK);
    let body: Value = response.json().await;
    assert_eq!(body["data"]["status"], "stopped");
}

/// 契约: POST /api/v1/storage-mounts/{id}/scan/stop 无扫描任务 → 400
#[tokio::test]
#[ignore = "待实现: stop_scan 无任务"]
async fn stop_scan_rejects_when_no_active_scan() {
    let app = test_helpers::spawn_test_app().await;
    let mount_id = test_helpers::seed_mount_enabled(&app, "无扫描", "/tmp/no-scan").await;

    let response = app
        .post(&format!("/api/v1/storage-mounts/{}/scan/stop", mount_id))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

/// ─── POST /api/v1/storage-mounts/:id/verify ─────────────

/// 契约: POST /api/v1/storage-mounts/{id}/verify → 200 { status: "ok" }
#[tokio::test]
#[ignore = "待实现: verify_mount handler"]
async fn verify_mount_returns_ok_for_accessible_path() {
    let app = test_helpers::spawn_test_app().await;
    let mount_id = test_helpers::seed_mount(&app, "验证测试", "/tmp").await; // /tmp 通常存在

    let response = app
        .post(&format!("/api/v1/storage-mounts/{}/verify", mount_id))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::OK);
    let body: Value = response.json().await;
    assert_eq!(body["data"]["status"], "ok");
    assert!(body["data"]["file_count"].is_number());
}

/// 契约: POST /api/v1/storage-mounts/{id}/verify 不可访问 → 200 { status: "error" }
#[tokio::test]
#[ignore = "待实现: verify_mount 路径不存在"]
async fn verify_mount_returns_error_for_inaccessible_path() {
    let app = test_helpers::spawn_test_app().await;
    let mount_id = test_helpers::seed_mount(&app, "无效路径", "/nonexistent/path/xyz").await;

    let response = app
        .post(&format!("/api/v1/storage-mounts/{}/verify", mount_id))
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::OK);
    let body: Value = response.json().await;
    assert_eq!(body["data"]["status"], "error");
}

/// 契约: POST /api/v1/storage-mounts/nonexistent/verify → 404
#[tokio::test]
#[ignore = "待实现: verify_mount 不存在"]
async fn verify_mount_returns_404_for_nonexistent() {
    let app = test_helpers::spawn_test_app().await;

    let response = app
        .post("/api/v1/storage-mounts/nonexistent-id/verify")
        .send()
        .await;

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

---

## 6. 与 spec 的覆盖验证

| BDD 场景 | 覆盖端点 |
|----------|----------|
| C1-S1: 添加本地存储挂载点 | `POST /api/v1/storage-mounts` |
| C1-S2: 验证挂载点连接 | `POST /api/v1/storage-mounts/:id/verify` |
| C1-S3: 删除挂载点 | `DELETE /api/v1/storage-mounts/:id` |
| C1-S4: 重复路径检测 | `POST /api/v1/storage-mounts` (409) |
| C2-S1: 全量扫描 | `POST /api/v1/storage-mounts/:id/scan` + `GET /api/v1/assets/stream` |
| C2-S2: 暂停/停止扫描 (v3) | `POST /api/v1/storage-mounts/:id/scan/stop` |
| C2-S3: SSE 扫描进度 | `GET /api/v1/assets/stream` |
| C8-S1: 关键词搜索 | `GET /api/v1/assets?search=` |
| C8-S2: 类型筛选 | `GET /api/v1/assets?file_type=` |
| C8-S3: 排序切换 | `GET /api/v1/assets?sort_by=&sort_order=` |
| C9-S1: 切换收藏状态 | `PATCH /api/v1/assets/:id/favorite` |
| C10-S3: 批量删除 | `POST /api/v1/assets/batch` |

| E2E | 覆盖端点 |
|-----|----------|
| C1-E2E-1: 完整挂载生命周期 | POST → GET → PUT → DELETE /storage-mounts |
| C1-E2E-2: 错误场景 | GET 404 + POST 409 + verify error |
| C2-E2E-1: 首次扫描→增量 | POST scan + GET /assets |
| C2-E2E-2: 文件删除同步 | POST scan → GET /assets (记录减少) |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 13 个 endpoint 完整定义 + contract test 骨架 |
| 2026-07-08 | **v3 对齐**: 新增 §0 框架槽位映射表；新增 `POST /scan/stop` 端点 (§3.7)；SSE 增加 `stopped` 事件类型 (§2.5)；更新 Axum router 伪代码 (§4.4)；新增 `stop_scan` contract test 骨架 (§5.3)；更新 spec 覆盖表增加 C2-S2 |
| 2026-07-10 | **[doc-updater 修缮]**: 删除 §3.9 `init_default_mount()`（03 独占行为）、相关 [ADDITIVE 03] contract tests（5 条）、§6 spec 覆盖表 5 行 —— 03 行为唯一记录于 03-default-asset-mount patch 文档 |
