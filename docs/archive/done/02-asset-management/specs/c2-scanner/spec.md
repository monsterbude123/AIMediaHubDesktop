# C2: Directory Scanner

> **Capability**: 递归扫描挂载点目录，发现新/变更文件并入库
> **依赖**: C1 (Storage trait) + `assets` / `aigc_meta` 表
> **产出**: `services/scanner/mod.rs` + SSE endpoint

---

## BDD Scenarios

### Scenario 1: 全量扫描新挂载点

```
Given 新创建的本地挂载点 base_path="/test-images"（含 100 个文件）
When  用户触发扫描 POST /api/v1/assets/scan { mount_id }
Then  系统通过 walkdir 递归遍历所有文件
And   对每个文件：计算 file_hash → INSERT INTO assets
And   对图片文件：提取元数据 → INSERT INTO aigc_meta（如有）
And   对图片/视频：生成缩略图 → 更新 thumbnail_path
And   每 100 个文件提交一次事务
And   扫描完成后清理孤立记录（DB 有但文件系统已删除）
And   发射 scan:completed 事件
```

### Scenario 2: 增量扫描（mtime 未变则跳过）

```
Given 上次扫描完成后，用户只新增 1 张图片、修改 1 张图片
When  触发增量扫描（窗口焦点或手动）
Then  对 100 个已存在文件：mtime 未变 → 跳过（不重新 hash）
And   对 1 个新增文件：mtime 不存在 → 完整入库
And   对 1 个 mtime 变更文件：重新 hash + 重新提取元数据 + 重新生成缩略图
And   扫描时间显著短于全量扫描（仅处理 2/100）
```

### Scenario 3: SSE 扫描进度

```
Given 挂载点含 1000 个文件
When  用户触发扫描
And   前端通过 EventSource 连接 GET /api/v1/assets/scan/status
Then  SSE 每处理一个文件推送进度事件：
     data: {"current_file":"/path/to/file.png","scanned":423,"total":1000}
And   扫描完成推送：
     data: {"status":"completed","scanned":1000,"new":50,"updated":5,"skipped":945}
```

### Scenario 4: 扫描中断

```
Given 扫描正在进行中（已处理 300/1000）
When  用户点击「停止扫描」→ POST /api/v1/assets/scan/stop
Then  当前事务提交后停止遍历
And  已入库的 300 条记录保留
And   发射 scan:stopped 事件
And   下次扫描从剩余 700 个文件继续（增量模式）
```

---

## Invariants

### I1: 三级跳过策略

```
Level 1: mtime 未变 → 直接跳过（最快，无需 IO）
Level 2: mtime 变更 + size 未变 → 重新计算 SHA256 比对
Level 3: mtime 变更 + size 变更 → 必定重新入库
```

只有 Level 2/3 才触发 SHA256 计算和元数据提取，避免不必要的 CPU 消耗。

### I2: 事务原子性（assets + aigc_meta 同事务）

```rust
let txn = pool.begin().await?;
txn.execute("INSERT INTO assets (...) VALUES (...)", ...).await?;
if has_aigc_meta {
    txn.execute("INSERT INTO aigc_meta (...) VALUES (...)", ...).await?;
}
txn.commit().await?;
```

保证不会出现"资产入库但 AIGC 元数据丢失"的半一致状态。

### I3: 孤立记录清理

扫描完成后，查询 `assets` 表中 `mount_id` 匹配但 `file_path` 在文件系统中不存在的记录，执行 DELETE（CASCADE 自动删除 aigc_meta 和缩略图）。

---

## E2E Scenarios

### E2E-1: 首次扫描→再次扫描（增量）

```
1. 准备测试目录：10 个文件（5 图片 + 3 视频 + 2 文本）
2. POST /api/v1/assets/scan { mount_id } → 全量扫描
3. GET /api/v1/assets → 10 条记录
4. 新增 2 个文件到测试目录
5. POST /api/v1/assets/scan { mount_id } → 增量扫描
6. GET /api/v1/assets → 12 条记录（10 旧 + 2 新）
```

### E2E-2: 文件删除同步

```
1. 初始：DB 有 10 条 assets 记录
2. 从文件系统删除 2 个文件
3. POST /api/v1/assets/scan { mount_id }
4. GET /api/v1/assets → 8 条记录（孤立记录已清理）
```

### E2E-3: 大文件扫描不超时

```
1. 准备 500 个文件（含大图片 50MB+）
2. POST /api/v1/assets/scan { mount_id }
3. SSE 持续推送进度，不超时断开
4. 扫描完成时间 < 10s
5. 所有文件正确入库，hash 校验通过
```

---

## API Contract

| Method | Path | Request | Response |
|--------|------|---------|----------|
| POST | `/api/v1/assets/scan` | `{ mount_id: string }` | `{ scan_id: string }` (202) |
| GET | `/api/v1/assets/scan/status` | — | SSE stream |
| POST | `/api/v1/assets/scan/stop` | — | `{ status: "stopping" }` (200) |

### SSE 事件格式

```
event: progress
data: {"scan_id":"...","current_file":"/path/to/file.png","scanned":423,"total":1000}

event: complete
data: {"scan_id":"...","status":"completed","scanned":1000,"new":50,"updated":5,"skipped":945}

event: stopped
data: {"scan_id":"...","status":"stopped","scanned":300}

event: error
data: {"scan_id":"...","error":"挂载点不可访问","error_code":101006}
```

---

## Error Codes

| 码 | 场景 |
|----|------|
| 101005 | 扫描任务已在进行中 |
| 101006 | 挂载点连接失败 |
| 101002 | 文件不可读（权限问题，跳过该文件继续扫描） |

---

## Out of Scope

- 文件系统实时监听（`notify` crate → Phase 2）
- 定时自动扫描（`scan_interval` 字段保留）
- 并行挂载点同时扫描（Phase 1 串行）
- 断点续扫（中断后重新开始）
- 网络存储扫描（SFTP/S3）

---

## UI 规范 (v7 §7 引用)

> **权威来源**: [module-integration.md §7](../../../../../standards/module-integration.md) 响应式 + 紧凑 UI 条款

| 维度 | 规范 |
|------|------|
| ScanProgressBanner 行高 | ≤ 40px，紧凑模式字号 12-14px |
| 进度条高度 | `h-1` (4px) 或 `h-1.5` (6px) |
| 当前文件名截断 | `text-ellipsis truncate`，单行 |
| 状态徽章 | `text-xs`，颜色按状态（scanning/completed/error/stopped） |
| 取消按钮 | 紧凑尺寸 `size="sm"`，右侧贴齐 |

**关联 UI 规范文档**: [prototypes/sidebar-explorer.md §2.2](../../../prototypes/sidebar-explorer.md) 挂载点状态与操作

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 扫描 BDD/Invariants/E2E 场景 |
| 2026-07-10 | **[doc-updater ADDITIVE 修缮]**: 新增「UI 规范 (v7 §7 引用)」章节 |
