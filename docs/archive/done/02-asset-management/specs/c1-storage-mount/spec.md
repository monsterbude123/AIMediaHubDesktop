# C1: Storage Mount Management

> **Capability**: 管理存储挂载点（本地路径），提供统一的文件系统抽象层
> **依赖**: DB `storage_mounts` 表（已创建）
> **产出**: `services/storage/mod.rs` + `api/storage_mounts.rs`

---

## BDD Scenarios

### Scenario 1: 添加本地存储挂载点

```
Given 用户打开存储挂载管理界面
When  用户点击「添加挂载点」，选择类型为"本地"，填入名称 "我的图片库" 和路径 "/home/user/images"
And   提交表单
Then  系统在 storage_mounts 表创建记录（id=UUID, mount_type=local, base_path="/home/user/images"）
And   返回 201 Created + mount 详情
And   列表刷新显示新挂载点
```

### Scenario 2: 验证挂载点连接

```
Given 存在挂载点 "我的图片库"（base_path="/home/user/images"）
When  用户点击「验证连接」
Then  系统检查 base_path 是否存在且可读
And   如果可读 → 返回 { status: "ok", message: "路径可访问，发现 N 个文件" }
And   如果不可读 → 返回 { status: "error", message: "路径不可访问: 权限不足" }
```

### Scenario 3: 删除挂载点

```
Given 存在挂载点 "旧项目"（已有扫描资产关联）
When  用户点击删除，确认对话框
Then  系统删除 storage_mounts 记录
And   关联的 assets.mount_id 被 SET NULL（不删除资产）
And   返回 204 No Content
```

### Scenario 4: 重复路径检测

```
Given 已存在挂载点 base_path="/home/user/images"
When  用户尝试添加相同 base_path 的新挂载点
Then  系统返回 409 Conflict
And  错误信息: "该路径已被挂载点 '我的图片库' 使用"
```

---

## Invariants

### I1: Storage trait 六方法契约

```
list(path)   → Stream<FileEntry>  — 目录枚举，大目录流式返回
get(path)    → ReadStream         — 流式读取文件内容
put(path, data) → ()              — 写入文件
delete(path) → ()                 — 删除文件
exists(path) → bool               — 快速存在性检查
stat(path)   → FileMetadata       — 文件元数据
```

所有方法必须返回 `Result<T, AppError>`。调用方不应关心底层是 LocalStorage 还是 SftpStorage。

### I2: mount_id 外键级联

- `assets.mount_id` → `storage_mounts(id) ON DELETE SET NULL`
- 删除挂载点不删除资产记录，仅断开关联
- 后续扫描可重新关联到新挂载点

### I3: base_path 唯一性

同一 `base_path` 不能重复挂载。在应用层校验（数据库无 UNIQUE 约束因为不同 mount_type 可能同路径）。

---

## E2E Scenarios

### E2E-1: 完整挂载生命周期

```
1. POST /api/v1/storage-mounts → 201 + mount
2. GET  /api/v1/storage-mounts → 200 + [mount]
3. POST /api/v1/storage-mounts/{id}/verify → 200 { status: "ok" }
4. PUT  /api/v1/storage-mounts/{id} → 200（更新名称）
5. DELETE /api/v1/storage-mounts/{id} → 204
6. GET  /api/v1/storage-mounts → 200 + []
```

### E2E-2: 错误场景

```
1. GET  /api/v1/storage-mounts/nonexistent → 404 (101007 挂载点不存在)
2. POST /api/v1/storage-mounts（重复路径）→ 409 Conflict
3. POST /api/v1/storage-mounts/{id}/verify（路径不存在）→ 200 { status: "error" }
```

### E2E-3: Phase 1 LocalStorage 实现

```
1. LocalStorage::new("/tmp/test-mount")
2. put("test.txt", b"hello") → Ok(())
3. exists("test.txt") → Ok(true)
4. stat("test.txt") → Ok(FileMetadata { size: 5, ... })
5. get("test.txt") → ReadStream with "hello"
6. delete("test.txt") → Ok(())
7. exists("test.txt") → Ok(false)
```

---

## API Contract

| Method | Path | Request | Response |
|--------|------|---------|----------|
| GET | `/api/v1/storage-mounts` | — | `ApiResponse<Vec<StorageMount>>` |
| POST | `/api/v1/storage-mounts` | `CreateMountRequest` | `ApiResponse<StorageMount>` (201) |
| GET | `/api/v1/storage-mounts/:id` | — | `ApiResponse<StorageMount>` |
| PUT | `/api/v1/storage-mounts/:id` | `UpdateMountRequest` | `ApiResponse<StorageMount>` |
| DELETE | `/api/v1/storage-mounts/:id` | — | 204 No Content |
| POST | `/api/v1/storage-mounts/:id/verify` | — | `ApiResponse<VerifyResult>` |

### CreateMountRequest

```json
{
  "name": "我的图片库",
  "mount_type": "local",
  "base_path": "/home/user/images"
}
```

### VerifyResult

```json
{
  "status": "ok",
  "message": "路径可访问，发现 1,247 个文件",
  "file_count": 1247
}
```

---

## Out of Scope

- SFTP / S3 / WebDAV 存储后端（Phase 2 feature gate）
- 自动扫描调度（`scan_interval` 字段保留但 Phase 1 不使用）
- 挂载点加密凭证（`credentials_encrypted` 字段保留）
- 挂载点配额限制

---

## UI 规范 (v7 §7 引用)

> **权威来源**: [module-integration.md §7](../../../../../standards/module-integration.md) 响应式 + 紧凑 UI 条款

| 维度 | 规范 |
|------|------|
| 响应式断点 | xs (<640px) / sm (≥640px) / md+ (≥960px) |
| 紧凑模式触发 | 视口宽度 < `md` (960px) → 启用紧凑模式 |
| Sidebar 挂载点卡片 | 字号 12-14px，内边距 ≤ 12px，条目行高 ≤ 36px |
| 工具栏行高 | ≤ 40px |
| 状态徽章 | `text-xs`，不超 14px |
| 操作按钮 | 紧凑排列，hover/focus 状态有清晰视觉反馈 |
| 移动端降级 | md+ 为主路径；xs/sm 走 `MobileShell`（框架自动处理） |

**关联 UI 规范文档**:
- Sidebar Explorer 紧凑规范 → [prototypes/sidebar-explorer.md](../../../prototypes/sidebar-explorer.md) §6
- 挂载点对话框紧凑规范 → [prototypes/sidebar-explorer.md](../../../prototypes/sidebar-explorer.md) §3

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 4 个 BDD 场景 + 3 个 Invariants + 3 个 E2E 场景 + 6 个 API endpoints |
| 2026-07-10 | **[doc-updater ADDITIVE 修缮]**: 新增「UI 规范 (v7 §7 引用)」章节，引用 10-app-shell §7 响应式 + 紧凑 UI 条款 |
