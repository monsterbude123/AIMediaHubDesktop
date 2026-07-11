# C2: Scanner（本地扫描入库）

> **Workbench 映射**: Dialog — ModelsPage 顶栏 [扫描] 按钮触发，SSE 实时进度
> **Capability**: 本地扫描入库 + BLAKE3 优先降级 SHA256 + 增量去重 + 扫描历史
> **来源**: [design.md §6.1](../design.md#61-本地扫描入库blake3-计算--sha256-降级) + [design.md §6.7](../design.md#67-孤立记录清理) + [design.md §6.8](../design.md#68-known-models-种子消费)
> **依赖**: c1（8 张表 + tag_categories 注册）+ 01-asset-management（Storage trait + walkdir）
> **产出**: `services/model_scanner/` + `api/models/scan` + `api/models/scan/stream` (SSE)

---

## 1. Capability 范围

本 capability 包含：

1. **扩展名白名单**：`.safetensors` / `.ckpt` / `.pt` / `.gguf` / `.bin` / `.pth`
2. **三级跳过策略**：mtime 未变 → size 未变 → hash 未变
3. **BLAKE3 主 + SHA256 降级**：互斥双列写入，`hash_algorithm` 字段指明
4. **失败边界定义**：锁/IO/权限/30s 超时 → 降级；NotFound → 报错不降级；SHA256 也失败 → 跳过
5. **增量去重**：基于 `file_path UNIQUE` 约束
6. **扫描历史**：写入 `scan_history` 表
7. **孤立记录清理**：扫描完成后扫描 file_path 不存在的记录
8. **SSE 进度推送**：current / total / path / hash_algorithm
9. **扫描完成事件**：`plugin_event: model:index_changed`

**不包含**：

- 在线元数据匹配（c7 Phase 3 弱化）
- Civitai / HF / ModelScope by-hash 查询（c7）
- 元数据自动识别（c4 capabilities 由用户/known-models 写入）
- known-models.yaml 加载（应用启动时由 service loader 负责，非扫描流程）

---

## 2. 前置依赖

- **c1**: `models` / `scan_history` / `schema_version` 表已就绪
- **01-asset-management**: `Storage` trait 的 `list` / `get` / `exists` / `stat` 方法
- **.mymodelscope.env**: `HOT_PATH` / `COLD_PATH` 已配置

---

## 3. BDD Scenarios

### Scenario 1: 全量扫描新挂载点（BLAKE3 主路径）

```
Given 用户配置 hot_path="D:\AIGC\models\hot"（含 100 个模型文件）
And   100 个文件全部可正常读取
When  用户触发扫描 POST /api/v1/models/scan { paths: ["D:\\AIGC\\models\\hot"], compute_hash: true }
Then  遍历 walkdir 找出 100 个 .safetensors / .ckpt / 等文件
And   对每个文件：
  ├─ 查询 SELECT id, mtime, file_size, blake3_hash, hash_algorithm FROM models WHERE file_path=?
  │   ├─ 不存在 → INSERT INTO models (..., blake3_hash, hash_algorithm='blake3', hash_computed_at=NOW())
  │   └─ 存在 + mtime 未变 → 跳过
  │   └─ 存在 + mtime 已变 → 重新 BLAKE3
  └─ 调 progress_tx.send(ScanProgress { current, total, path, hash_algorithm: "blake3" })
And   写 scan_history (models_found=100, models_added=100, models_removed=0, models_updated=0, trigger_source='manual')
And   触发 orphan check：SELECT * FROM models WHERE storage='hot' AND file_path 不存在
And   publish plugin_event: model:index_changed
And   SSE 完成事件推送 { status: "completed", scanned: 100, added: 100 }
```

### Scenario 2: BLAKE3 失败降级 SHA256（锁/IO/权限/超时）

```
Given hot_path 含 50 个 .safetensors，其中 1 个被 ComfyUI 进程独占打开
When  触发扫描 compute_hash=true
Then  对被锁的 1 个文件：
  ├─ blake3_hash_stream 失败（io::ErrorKind::FileBusy / PermissionDenied / TimedOut）
  ├─ 记录 warning 日志（path, error）
  ├─ 调 sha256_hash_stream 成功
  └─ INSERT INTO models (..., blake3_hash=NULL, sha256_hash=?, hash_algorithm='sha256', hash_computed_at=NOW())
And   对其他 49 个文件：正常 BLAKE3
And   scan_history.models_added = 50
And   SSE 进度事件中该文件 hash_algorithm='sha256'
```

### Scenario 3: BLAKE3 失败且 SHA256 也失败（双失败跳过）

```
Given hot_path 含 1 个 .gguf，被加密锁保护（无读权限）
When  触发扫描
Then  blake3 失败（PermissionDenied）
  → 降级 sha256 也失败（同 PermissionDenied）
And   该文件不入库，记录 error 日志
And   扫描继续（不阻塞后续文件）
And   scan_history.models_added 不含该文件
And   后续触发 orphan check 时该 file_path 不在 models 表中，无动作
```

### Scenario 4: 增量扫描（mtime 未变跳过）

```
Given 上次扫描完成 hot_path 含 100 个文件
When  用户仅修改 1 个文件（mtime 变更），新增 1 个文件
And   触发扫描 compute_hash=true
Then  对 99 个 mtime 未变文件：跳过（不重新 BLAKE3）
And   对 1 个 mtime 变更文件：重新 BLAKE3 + UPDATE models SET blake3_hash=?, last_scanned_at=NOW()
And   对 1 个新增文件：INSERT INTO models
And   scan_history.models_updated = 1, models_added = 1, models_skipped = 99（自定义字段或日志）
And   扫描时间 < 全量扫描的 1/10
```

### Scenario 5: SSE 进度推送

```
Given hot_path 含 1000 个文件
When  扫描进行中
And   前端 EventSource('/api/v1/models/scan/stream')
Then  每处理一个文件推送：
  event: progress
  data: {"scan_id":"scan-xxx","current":423,"total":1000,"current_file":"/path/to/file.safetensors","hash_algorithm":"blake3","elapsed_sec":12.3}
And   扫描完成推送：
  event: complete
  data: {"scan_id":"scan-xxx","status":"completed","scanned":1000,"added":50,"updated":5,"skipped":945,"duration_sec":45.2}
And   30s 心跳（防止 SSE 连接超时断开）
```

### Scenario 6: 扫描中断

```
Given 扫描 1000 文件已处理 300
When  用户点击「停止扫描」→ POST /api/v1/models/scan/stop
Then  当前事务（每 50 文件一批）提交后停止遍历
And   已入库的 300 条记录保留
And   发射 plugin_event: model:scan_stopped
And   下次扫描从剩余 700 个文件继续（增量模式天然支持）
```

### Scenario 7: 孤立记录清理

```
Given DB models 表有 10 条记录，但 hot_path 中实际只剩 8 个文件（2 个被用户手动删除）
When  扫描完成触发 orphan check
Then  SELECT * FROM models WHERE file_path NOT IN (当前 hot_path 文件列表) → 2 条
And   列表确认（API 返回孤立记录供前端展示）
And   用户确认 → 批量 DELETE（硬删除，CASCADE 自动清理 capabilities / quality_scores / recommendations / dependencies / model_tags）
And   scan_history.models_removed = 2
```

---

## 4. Invariants

### I1: 任意 models 行的 hash 列互斥

```
任意时刻，models 表的 blake3_hash 和 sha256_hash 必须有且仅有一个非空
  - blake3_hash 非空 + hash_algorithm='blake3' + sha256_hash NULL
  - sha256_hash 非空 + hash_algorithm='sha256' + blake3_hash NULL

DB 层：CHECK ((blake3_hash IS NOT NULL) <> (sha256_hash IS NOT NULL))（由 c1 强制）
应用层：每次 INSERT/UPDATE 前断言 hash 列与 hash_algorithm 匹配
```

**为什么**: hash_algorithm 是查询时的"快速过滤器"（`WHERE hash_algorithm='blake3'` 走索引），保证字段语义一致是性能前提。

### I2: 扫描失败不破坏已入库数据

```
任意文件处理失败（IO / 权限 / BLAKE3+SHA256 双失败）：
  - 不回滚已提交的事务（每 50 文件一批）
  - 不阻塞后续文件处理
  - 记录 error/warning 日志（带 path + error）
  - scan_history.models_added 不含失败文件
```

**为什么**: 创作者的模型文件可能被推理进程临时占用；强行回滚会导致"扫一个挂一个"的灾难。

### I3: 扫描幂等（重复触发不产生重复行）

```
任意 file_path 在 models 表中 UNIQUE 约束：
  INSERT OR REPLACE / ON CONFLICT(file_path) DO UPDATE
  保证相同 file_path 不会产生多行
```

**为什么**: 用户重复点击扫描是常见情况；幂等是用户预期。

### I4: scan_history 每次扫描 1 条记录

```
任意扫描触发 → scan_history 表新增 1 行记录（即使 scanned=0）
  fields: scanned_at, models_found, models_added, models_removed, models_updated, duration_sec, trigger_source
```

**为什么**: 排查"为什么我的模型列表少了一个"必须有时间线记录。

---

## 5. E2E Scenarios

### E2E-1: 首次全量扫描 → 增量扫描（端到端）

```
1. 准备测试目录：10 个 .safetensors（含 5 Checkpoint + 3 LoRA + 2 VAE）
2. 启动 09 模块 → 09 检查 04-tag-system 已就绪 → 初始化 schema_version=1
3. POST /api/v1/models/scan { paths: ["/tmp/test-models"], compute_hash: true } → 202 Accepted { scan_id: "scan-001" }
4. 前端 EventSource 订阅 /api/v1/models/scan/stream
5. 接收 10 个 progress 事件 + 1 个 complete 事件
6. GET /api/v1/models → 10 条记录
7. GET /api/v1/scan-history → 1 条记录（models_added=10, duration_sec=2.3）
8. 新增 1 个 .safetensors 到测试目录
9. 触发增量扫描 → 11 条 progress 事件（1 个新增 + 10 个 mtime 跳过）
10. GET /api/v1/models → 11 条记录
11. GET /api/v1/scan-history → 2 条记录（第 2 条 models_added=1, models_skipped=10）
12. 全部通过 → 扫描入库功能正常
```

### E2E-2: 降级路径完整链路

```
1. 准备测试目录：1 个 .safetensors（被 ComfyUI 进程独占打开）+ 9 个正常文件
2. 触发扫描
3. 接收 10 个 progress 事件
4. 其中 1 个事件 hash_algorithm='sha256'（降级路径），其他 9 个 hash_algorithm='blake3'
5. 完成后 GET /api/v1/models?keyword=xxx → 10 条记录
6. 验证：SELECT hash_algorithm, blake3_hash, sha256_hash FROM models WHERE file_path=?
7. 期望：9 条 hash_algorithm='blake3' + blake3_hash 非空 + sha256_hash NULL
8.        1 条 hash_algorithm='sha256' + blake3_hash NULL + sha256_hash 非空
9. CHECK 约束未触发
10. 全部通过 → 降级路径正确
```

### E2E-3: 孤立记录清理链路

```
1. 初始状态：DB models 表 10 条记录 + hot_path 10 个文件
2. 用户从 hot_path 删除 2 个文件（手动 rm）
3. 触发扫描
4. 完成后 API 返回扫描结果：models_removed=0（自动检测但需确认）
5. 用户点击「清理孤立记录」 → POST /api/v1/models/orphans/cleanup
6. API 返回 200 + 确认列表
7. GET /api/v1/models → 8 条记录（2 条已删除）
8. GET /api/v1/scan-history → 1 条新记录（models_removed=2, trigger_source='orphan_cleanup'）
9. SELECT * FROM capabilities WHERE model_id IN (2 个被删 id) → 0 条（CASCADE 生效）
10. 全部通过 → 孤立记录清理功能正常
```

---

## 6. API Contract

| Method | Path | Request | Response |
|--------|------|---------|----------|
| POST | `/api/v1/models/scan` | `{ paths: string[], compute_hash: bool }` | `202 { scan_id: string }` |
| GET | `/api/v1/models/scan/stream` | — | SSE stream（progress / complete / stopped / error） |
| POST | `/api/v1/models/scan/stop` | `{ scan_id: string }` | `200 { status: "stopping" }` |
| GET | `/api/v1/scan-history` | query: `page, page_size` | `{ items: ScanHistory[], total: number }` |
| GET | `/api/v1/models/orphans` | — | `{ items: Model[] }` |
| POST | `/api/v1/models/orphans/cleanup` | `{ ids: number[] }` | `200 { deleted: number }` |

### SSE 事件格式

```
event: progress
data: {"scan_id":"scan-001","current":423,"total":1000,"current_file":"/path/xxx.safetensors","hash_algorithm":"blake3","elapsed_sec":12.3}

event: complete
data: {"scan_id":"scan-001","status":"completed","scanned":1000,"added":50,"updated":5,"skipped":945,"duration_sec":45.2,"blake3_count":48,"sha256_count":2}

event: stopped
data: {"scan_id":"scan-001","status":"stopped","scanned":300,"partial":true}

event: error
data: {"scan_id":"scan-001","error":"hot_path 不可访问","error_code":902006}

# 30s 心跳
: heartbeat
```

---

## 7. Error Codes

| 码 | 场景 |
|----|------|
| 902001 | 扫描任务已在进行中（同一 scan_id 未完成） |
| 902002 | paths 数组为空 |
| 902003 | paths 中的目录不存在或不可读 |
| 902004 | 文件锁 + IO 错误持续 30s 超时 |
| 902005 | BLAKE3 + SHA256 双失败 |
| 902006 | hot_path / cold_path 不可访问（初始校验） |
| 902007 | scan_id 不存在（stop 调用时） |

---

## 8. Out of Scope

- **元数据自动识别**（如 safetensors header 解析 → model_type 推断；Phase 2 由 c4 启发式 + 用户校准）
- **在线 by-hash 匹配**（c7 Phase 3 弱化）
- **known-models.yaml 加载**（应用启动时由 service loader 负责，不在扫描流程内）
- **元数据编辑**（c4）
- **前端 UI**（详见原型 `scanner-progress.md`）
- **定时自动扫描**（Phase 2，当前仅手动触发 + 窗口焦点增量）
- **并行挂载点同时扫描**（Phase 1 串行）
- **网络盘扫描**（DB 限制 + Storage trait 未实现 SFTP/S3）
- **断点续扫**（增量模式天然支持；中断后重新开始）

---

## 9. 与 design v1.2.0-final 的对齐

| design 章节 | 引用 | 本 spec 体现 |
|------------|------|------------|
| §6.1 扫描流程 | walkdir + 三级跳过 + BLAKE3/SHA256 | Scenario 1-3 |
| §6.1 失败边界 | 锁/IO/权限/30s 超时 → 降级；NotFound → 报错不降级 | Scenario 2-3 + I2 |
| §6.7 孤立记录清理 | SELECT file_path 不存在 → DELETE | Scenario 7 + E2E-3 |
| §6.8 known-models 消费 | 应用启动时加载（不在扫描内） | Out of Scope |
| §4.1 models 表 | hash 互斥双列 + hash_algorithm + last_scanned_at | I1 + 数据写入路径 |
| §4.7 scan_history | 7 字段 | Scenario 1 + I4 |
| §9.1 API | POST /scan + GET /scan-history + 6 端点 | API Contract |
| §11 Phase 1 | F-03 本地扫描入库 | Capability 范围 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 与 design v1.2.0-final §6.1 + §6.7 + §9.1 对齐，7 BDD + 4 Invariants + 3 E2E + 7 错误码 |
