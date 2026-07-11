# 03-default-asset-mount — Spec

> **Capability**: 默认资产目录自动挂载 + 不可删除保护
> **依赖**: 02-asset-management C1 StorageMount（✅ APPROVED）
> **产出**: migration 012 + 模型/API/启动逻辑增量 + 前端 UI 改造
> **文档索引**: is_default 0命中（全新能力），DEFAULT_ASSETS_DIR 0命中（全新配置项）

---

## BDD Scenarios

### Scenario 1: 应用启动自动创建默认挂载点

```
Given .env 配置 DEFAULT_ASSETS_DIR=/tmp/assets
And   storage_mounts 表中不存在 base_path="/tmp/assets" 的记录
When  应用启动，migration 完成后执行 init_default_mount()
Then  系统在 storage_mounts 表创建一条记录：
      - mount_type = "local"
      - base_path = "/tmp/assets"
      - name = "默认资产目录"
      - is_default = 1
      - enabled = 1
And   返回的 StorageMountDetail 中 is_default = true
And   GET /api/v1/storage-mounts 列表包含该挂载点
```

### Scenario 2: 重复启动幂等——不重复创建

```
Given 默认挂载点已存在（base_path="/tmp/assets", is_default=1）
And   .env DEFAULT_ASSETS_DIR 仍为 /tmp/assets
When  应用再次启动，执行 init_default_mount()
Then  系统检测到同名 base_path 已存在
And   不插入新记录
And   不修改已有记录的 is_default 字段
And   日志输出 info: "默认挂载点已存在，跳过创建"
```

### Scenario 3: 默认挂载点不可删除（后端）

```
Given 存在默认挂载点（id="uuid-default", is_default=1）
When  客户端发送 DELETE /api/v1/storage-mounts/uuid-default
Then  系统查询 is_default 字段
And   返回 403 Forbidden
And   response body: { "success": false, "error": { "message": "默认挂载点不可删除" } }
And   数据库记录未被删除
```

### Scenario 4: 默认挂载点不可删除（前端 UI）

```
Given 挂载点列表含一条 is_default=true 的记录
When  前端渲染 MountCard 组件
Then  卡片显示「默认」badge（如 🏠 图标 + "默认" 文字）
And   删除按钮不渲染（或 disabled + tooltip "默认挂载点不可删除"）
And   编辑/扫描/验证按钮正常渲染
```

### Scenario 5: 非默认挂载点正常删除

```
Given 存在非默认挂载点（is_default=0 或未设置）
When  客户端发送 DELETE /api/v1/storage-mounts/{id}
Then  正常返回 204 No Content
And   数据库记录被删除
And   前端删除按钮正常可用
```

### Scenario 6: DEFAULT_ASSETS_DIR 路径不存在——不阻止启动

```
Given .env 配置 DEFAULT_ASSETS_DIR=/nonexistent/path/xyz
And   该路径在文件系统中不存在
When  应用启动，执行 init_default_mount()
Then  系统检测到路径不存在
And   输出 warn 日志: "默认资产目录不存在: /nonexistent/path/xyz，跳过自动挂载"
And   应用正常启动（不 panic / 不 crash）
And   storage_mounts 表中无新记录
And   用户可正常使用应用其他功能
```

---

## Invariants

### I1: is_default 不可通过 API 修改

```
is_default 字段仅在 init_default_mount() 中设置（INSERT 时写入 1）。
所有 API 端点（create/update）不得接受或修改 is_default 字段：
- POST /api/v1/storage-mounts → 强制 is_default=0
- PUT  /api/v1/storage-mounts/:id → 不允许修改 is_default（即使请求体包含也忽略）
- GET  /api/v1/storage-mounts → 返回 is_default 字段（只读）
- GET  /api/v1/storage-mounts/:id → 返回 is_default 字段（只读）
```

### I2: is_default=1 → DELETE 必返回 403

```
∀ mount ∈ storage_mounts: mount.is_default == 1 ⇒ DELETE /api/v1/storage-mounts/{mount.id} → 403
该保护在后端 handler 中实现，先于任何业务逻辑执行。
403 是硬约束，不可通过任何 query param 或 header 绕过。
```

### I3: base_path 唯一性约束对默认挂载点同样生效

```
init_default_mount() 使用 INSERT OR IGNORE 或先 SELECT 后 INSERT，
确保不会创建与已有挂载点 base_path 重复的默认挂载点。
如果用户已手动创建了相同 base_path 的挂载点，默认挂载点不会覆盖它。
```

---

## E2E Scenarios

### E2E-1: 默认挂载点完整生命周期

```
1. 配置 .env: DEFAULT_ASSETS_DIR=/tmp/test-default
2. 启动应用
3. GET /api/v1/storage-mounts → 200 + 列表含 is_default=true 的挂载点
4. POST /api/v1/storage-mounts/{id}/verify → 200 { status: "ok" }（路径存在）
5. PUT /api/v1/storage-mounts/{id} { "name": "我的默认目录" } → 200（允许编辑）
6. DELETE /api/v1/storage-mounts/{id} → 403（禁止删除）
7. 重启应用 → GET /api/v1/storage-mounts → 默认挂载点仍存在（幂等）
```

### E2E-2: 默认挂载点 + 用户手动挂载点共存

```
1. 配置 .env: DEFAULT_ASSETS_DIR=/tmp/default
2. 启动应用 → 默认挂载点自动创建
3. POST /api/v1/storage-mounts { "name": "我的图片", "mount_type": "local", "base_path": "/home/user/images" } → 201
4. GET /api/v1/storage-mounts → 列表含 2 条：is_default=true（默认）+ is_default=false（用户）
5. DELETE /api/v1/storage-mounts/{用户挂载点id} → 204（正常删除）
6. DELETE /api/v1/storage-mounts/{默认挂载点id} → 403（保护生效）
7. GET /api/v1/storage-mounts → 仅剩默认挂载点
```

### E2E-3: 路径冲突——用户先创建了同名路径

```
1. 应用启动（无 DEFAULT_ASSETS_DIR 配置或为空）
2. POST /api/v1/storage-mounts { "name": "手动挂载", "mount_type": "local", "base_path": "/tmp/assets" } → 201
3. 修改 .env: DEFAULT_ASSETS_DIR=/tmp/assets
4. 重启应用
5. init_default_mount() 检测到 base_path="/tmp/assets" 已存在
6. 不创建重复记录，不修改已有记录的 is_default
7. GET /api/v1/storage-mounts → 仅 1 条记录，is_default=false（保持原样）
```

### E2E-4: 前后端双重保护一致性

```
Given 默认挂载点（is_default=true）
When  前端渲染 MountCard
Then  MountCard 不渲染删除按钮（前端保护）
And   如果攻击者绕过前端直接调用 DELETE API → 后端返回 403（后端保护）
And   默认挂载点始终存在
```

---

## API Contract（增量变更）

### 修改：GET /api/v1/storage-mounts（列表）

响应 data 中每个元素新增 `is_default` 字段：

```json
{
  "success": true,
  "data": [
    {
      "id": "uuid-default-1",
      "name": "默认资产目录",
      "mount_type": "local",
      "base_path": "/tmp/assets",
      "enabled": true,
      "scan_interval": 0,
      "last_scanned_at": null,
      "asset_count": 0,
      "is_default": true
    }
  ]
}
```

### 修改：DELETE /api/v1/storage-mounts/:id

新增错误场景：

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| 尝试删除默认挂载点 | 403 | — | `"默认挂载点不可删除"` |

响应示例：
```json
{
  "success": false,
  "error": {
    "message": "默认挂载点不可删除"
  }
}
```

### 不变：POST /api/v1/storage-mounts（创建）

请求体不接受 `is_default`。后端强制 `is_default=0`。如果请求体包含 `is_default: true`，忽略该字段。

### 不变：PUT /api/v1/storage-mounts/:id（更新）

不接受/不修改 `is_default` 字段。如果请求体包含 `is_default`，忽略。

---

## 数据库变更

### Migration 012: `012_default_mount.sql`

```sql
-- Add is_default column to storage_mounts
ALTER TABLE storage_mounts ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0;
```

**回滚风险**: 零。仅 ADD COLUMN with DEFAULT，SQLite 兼容。

---

## 组件行为规范

### MountCard 改造

| prop/状态 | is_default=true | is_default=false |
|-----------|----------------|------------------|
| 默认 badge | 🏠 "默认" badge（蓝色/灰色 pill） | 无 |
| 删除按钮 | **不渲染** | 正常渲染 |
| 编辑按钮 | 正常渲染 | 正常渲染 |
| 扫描按钮 | 正常渲染 | 正常渲染 |
| 验证按钮 | 正常渲染 | 正常渲染 |

### MountList 改造

无需结构性变更。MountCard 自行处理 badge 和按钮显隐，MountList 透传 `is_default` 即可。

---

## 配置约定

`.env` 文件：
```env
DEFAULT_ASSETS_DIR=/tmp/assets
```

- 键名: `DEFAULT_ASSETS_DIR`（不具备 `APP_` 前缀）
- 读取方式: `std::env::var("DEFAULT_ASSETS_DIR")` → `Option<String>`
- 空值/未设置 → `None` → 不创建默认挂载点
- 读取时机: `lib.rs` setup hook 中，migration 完成后

---

## Out of Scope

> 以下为本阶段明确排除的检查项，供后续阶段 reviewer 做 N/A 预声明验证。

| # | 排除项 | 原因 |
|---|--------|------|
| OS1 | **无新 UI 页面/路由** — 仅改造已有 MountCard/MountList 组件 | 功能范围限于已有 UI 的增量改造 |
| OS2 | **跳过原型阶段** — 不涉及新页面布局/交互流程，仅 badge + 按钮显隐 | 改造粒度不满足 prototype-design 的「新页面/新交互」触发条件 |
| OS3 | **不处理多默认挂载点** — `.env` 仅支持单个 `DEFAULT_ASSETS_DIR` | 需求明确为单目录 |
| OS4 | **不处理 .env 热重载** — 仅启动时读取一次 | 热重载属 Phase 2 系统配置管理 |
| OS5 | **不创建"设为默认"前端交互** — is_default 不可由用户手动设置 | 设计决策 D1：is_default 是数据库字段，仅启动时由后端写入 |
| OS6 | **不修改 Storage trait 或扫描调度** | 默认挂载点扫描行为与普通挂载点完全一致 |
| OS7 | **不引入新错误码** — 403 复用标准 HTTP 状态码 | 遵循 REST 语义 |
| OS8 | **不处理 SFTP/S3/WebDAV 默认挂载** — 仅 local 类型 | Phase 1 仅 local |
| OS9 | **不修改 assets 表或 asset API** | 变更仅限 storage_mounts 域 |
| OS10 | **不修改 schema.sql 中的 scan.default_mount_id** — 那是 UI 偏好设置，与本变更无关 | 不同概念，见文档索引查询结果 |

---

## 与已有 spec 的关系

本 spec 是对 `02-asset-management/specs/c1-storage-mount/spec.md` 的 **ADDITIVE 增量**：

| C1 原有内容 | 03 增量 |
|-------------|---------|
| Scenario 1: 添加挂载点 | 不受影响 |
| Scenario 2: 验证挂载点 | 不受影响 |
| Scenario 3: 删除挂载点 | **新增约束**：is_default=1 → 403 |
| Scenario 4: 重复路径检测 | **新增约束**：默认挂载点也参与去重 |
| I3: base_path 唯一性 | **扩展**：init_default_mount 也遵守 |
| E2E-1: 完整挂载生命周期 | **扩展**：DELETE 步骤对默认挂载点返回 403 |
| API Contract | **新增**：is_default 字段（GET 响应）+ 403 错误场景（DELETE） |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始 spec — 6 BDD + 3 Invariants + 4 E2E + 10 Out of Scope |
