---
layer: fact
---

# Validation Rules — 00-03-diagnostic 字段校验

> **模块**: 00-03-diagnostic（诊断与健康监控）
> **权威源**:
>   - 后端: `src-tauri/src/api/diagnostic.rs` + `src-tauri/src/models/diagnostic.rs` (`DiagnosticLevel::parse` / `DiagnosticSource::parse` / `limit` 边界)
>   - 前端: `src/shared/stores/diagnosticStore.ts` (`validateShConfig`) + `src/support/feedback.ts` (敏感字段白名单 + 环形缓冲 + 去重)
> **项目级契约引用**: `docs/specs/contracts/validation-rules.md`
> **变更类型**: ADDITIVE（独立 change 级契约文件）

---

## §1 DiagnosticLevel 严重级别校验

| 接受值 | 拒绝值 | 校验位置 | 拒绝行为 |
|--------|--------|----------|----------|
| `"error"` | `"fatal"` / `"critical"` / `"warn"` / `"err"` / `""` / 大小写变体 | `models/diagnostic.rs:31-38` `DiagnosticLevel::parse` | `GET /issues?level=X` → `400` + `"非法 level: X（仅支持 error\|warning\|info）"` |
| `"warning"` | — | 同上 | 同上 |
| `"info"` | — | 同上 | 同上 |

**DDL 双重防护**: 即使 API 层漏校验，DB 层 `CHECK (level IN ('error','warning','info'))` 也会拒绝写入。

**降级到 info 的处理**: 业务模块若调用 `emit_diagnostic_issue(level=Warning, source=Api, ...)` 但 description 暗示严重错误 — 仍按 Warning 级别记录。**不自动升级** level（用户决策优先）。

**大小写敏感性**: 严格区分大小写。`Error` (PascalCase) → 拒绝；`error` (lowercase) → 接受。`serde(rename_all = "lowercase")` 保证序列化输出一致小写。

---

## §2 DiagnosticSource 来源校验

| 接受值（6 个） | 校验位置 | 拒绝行为 |
|----------------|----------|----------|
| `"api"` | `models/diagnostic.rs:66-76` `DiagnosticSource::parse` | `GET /issues?source=X` → `400` + `"非法 source: X（仅支持 api\|react\|scanner\|plugin\|manual\|unhandledrejection）"` |
| `"react"` | 同上 | 同上 |
| `"scanner"` | 同上 | 同上 |
| `"plugin"` | 同上 | 同上 |
| `"manual"` | 同上 | 同上 |
| `"unhandledrejection"` | 同上 | 同上 |

**DDL 双重防护**: `CHECK (source IN ('api','react','scanner','plugin','manual','unhandledrejection'))`。

**新增 source 流程**:
1. DDL 迁移新增 CHECK 值
2. `DiagnosticSource` Rust 枚举新增变体 + `as_str` + `parse` 分支
3. 前端 `LogSource` 类型联合新增字面量
4. **必须同时更新**: schema.sql + diagnostic.rs + diagnostic.ts + sourceHealth.ts + spec.md INV-CR-01

---

## §3 IssuesListQuery 字段校验

### 3.1 `limit` 边界

| 范围 | 接受 | 拒绝 |
|------|------|------|
| `1..=1000` | ✅ 透传 | — |
| `0` | — | `400` + `"limit 必须在 [1, 1000] 范围内，收到 0"` |
| `> 1000` | — | `400` + `"limit 必须在 [1, 1000] 范围内，收到 N"` |
| 无参数 | ✅ 默认 100 | — |
| 非数字 | — | axum Query 反序列化失败 → `400 Bad Request`（自动） |

**实现位置**: `api/diagnostic.rs:75-85` — 显式边界检查返回 400。

### 3.2 `resolved` 字符串解析

| 输入值 | 解析结果 | 行为 |
|--------|---------|------|
| `"true"` | `Some(true)` | SQL 绑定 `resolved = 1` |
| `"false"` | `Some(false)` | SQL 绑定 `resolved = 0` |
| 无参数 | `None` | 不过滤 resolved |
| `"TRUE"` / `"True"` | `None` | 不过滤（**大小写敏感**，仅小写接受） |
| `"1"` / `"0"` | `None` | 不过滤（**不接受数字**） |

**实现**: `IssuesListQuery::resolved_bool()` (models/diagnostic.rs:154-163)。

### 3.3 `from` / `to` 时间范围

| 字段 | 格式 | 解析 |
|------|------|------|
| `from` | ISO 8601 字符串 | 直接 bind SQL `created_at >= ?`（**DB 层按字符串字典序比较**，不解析为时间戳） |
| `to` | ISO 8601 字符串 | SQL `created_at <= ?`（同上） |

**风险**: SQLite 默认 `created_at` 格式为 `datetime('now')` 输出 `'YYYY-MM-DD HH:MM:SS'`（含空格分隔），**非 RFC 3339**。客户端发送 `2026-07-26T23:59:59Z`（T 分隔）格式下，字符串字典序比较会得到错误结果。

**当前决策**: **不解析时间格式**，依赖 SQLite 默认输出 `YYYY-MM-DD HH:MM:SS` 格式。客户端需在 spec 中明确此约束。**已知限制**，P3 待办。

### 3.4 任意非法字段

| 场景 | 行为 |
|------|------|
| URL 包含未知 query 参数 | axum 自动忽略（Serde 默认行为） |
| 多个相同 query 参数 | axum 取最后一个（last-wins） |

---

## §4 ClearResolvedQuery 必填校验

| `resolved` 值 | 行为 |
|---------------|------|
| `Some("true")` | ✅ 执行 `DELETE FROM diagnostic_issues WHERE resolved = 1` |
| `Some("false")` | 🛑 `400` + `"DELETE /api/diagnostic/issues 必须带 ?resolved=true"` |
| `None`（无参数） | 🛑 `400`（同上） |
| `Some("TRUE")` | 🛑 `400`（大小写敏感） |

**安全保护**: 必填校验防误删全部 — 即使有人忘记带 query 参数，DB 中已解决 + 未解决问题都不会被误删（只删 resolved=1）。**设计意图**: 把"删什么"显式化，调用方必须明确意图。

**实现**: `api/diagnostic.rs:223-233`。

---

## §5 ExportMeta 字段生成

| 字段 | 类型 | 来源 | 校验 |
|------|------|------|------|
| `app` | `String` | **硬编码** `"AIGC Media Hub"` | 无（编译期常量） |
| `version` | `String` | `env!("CARGO_PKG_VERSION")` | 无（编译期常量） |
| `generated_at` | `String` | `Utc::now().to_rfc3339()` | 无（ISO 8601 格式） |
| `issue_count` | `usize` | `rows.len()` | 无（实际 issue 数） |

**实现**: `api/diagnostic.rs:284-296` + `models/diagnostic.rs:177-182`。

---

## §6 SH-CONFIG 字段约束（C5）

### 6.1 SH-CONFIG-001 — 3 字段交叉约束

| 规则 | 公式 | 违反时错误码 |
|------|------|------------|
| 扫描周期 < 活跃度阈值 | `checkIntervalMs < thresholdMs` | SH-CONFIG-001 |
| 诊断防抖 >= 活跃度阈值 | `diagCooldownMs >= thresholdMs` | SH-CONFIG-001 |
| 倍数比 >= 2 | `thresholdMs / checkIntervalMs >= 2` | SH-CONFIG-001 |

**设计意图**: 避免在 1 个沉寂周期内做 < 2 次扫描（保证及时性）；诊断防抖必须 >= 阈值防止"刚触发告警就因阈值回弹再次触发"的抖动风暴。

**实现位置**: `diagnosticStore.ts:28-46` `validateShConfig`。

### 6.2 SH-CONFIG-002 — 单字段边界

| 字段 | 范围 | 单位 |
|------|------|------|
| `sourceHealthThresholdMs` | `[5000, 300000]` | 毫秒（5s-300s） |
| `sourceHealthCheckIntervalMs` | `[1000, 30000]` | 毫秒（1s-30s） |
| `sourceHealthDiagCooldownMs` | `[10000, 600000]` | 毫秒（10s-600s） |

**类型校验**: `!Number.isFinite(n) || n <= 0` → 拒绝（覆盖 NaN / Infinity / 负数 / 0）。

**违反行为**: 抛 `Error` 含所有违反规则的拼接消息。**不静默写入**非法值（INV-STORE-01）。

**UI 反馈**: 滑块变红 + 保存按钮 disabled + tooltip 约束说明（DiagnosticSettings.test.tsx 验证）。

### 6.3 默认值（DEFAULT_SOURCE_HEALTH_CONFIG）

| 字段 | 默认 | 落在 SH-CONFIG-001 校验？ |
|------|------|--------------------------|
| `sourceHealthThresholdMs` | `30000` (30s) | — |
| `sourceHealthCheckIntervalMs` | `5000` (5s) | `5000 < 30000` ✅ |
| `sourceHealthDiagCooldownMs` | `60000` (60s) | `60000 >= 30000` ✅ |
| 倍数比 | `30000 / 5000 = 6` | `>= 2` ✅ |

**默认组合通过 SH-CONFIG-001 校验**。

---

## §7 反馈环形缓冲 + 去重

### 7.1 环形缓冲区上限 20（FIFO）

| 字段 | 值 |
|------|-----|
| 容量 | `RING_BUFFER_CAPACITY = 20` |
| 行为 | 超过时移除最旧记录（`recentIncidents.shift()`）追加新记录 |
| 不可动态扩容 | ✅ INV-DIAG-01 |

**实现**: `src/support/feedback.ts` 模块级 `recentIncidents: FeedbackIncident[]`。

### 7.2 去重窗口 3 秒

| 字段 | 值 |
|------|-----|
| 窗口 | `DEDUP_WINDOW_MS = 3000` |
| 键 | `method:url:status`（如 `GET:/api/tasks:500`） |
| 行为 | 同键在 3s 内不重复记录（`shouldSkipNotification(key)` 返回 true） |

### 7.3 去重 Map 上限 50

| 字段 | 值 |
|------|-----|
| 容量 | `DEDUP_MAP_MAX = 50` |
| 行为 | 超过时移除最旧条目（防内存泄漏） |
| INV | INV-DIAG-02 + INV-FEEDBACK-02 |

### 7.4 敏感信息白名单（剥离字段名）

| 禁止采集字段（精确匹配 + 子属性扫描） |
|--------------------------------------|
| `token` |
| `password` |
| `key` |
| `secret` |
| `authorization` |
| `cookie` |

**实现**: `feedback.ts:157` `recordIncident` 处理 context 时递归剥离上述字段名（含大小写不敏感匹配 `(?i)`）。

**白名单不覆盖**: 字段值部分 token 字符串（无法穷举模式）。**仅按字段名剥离**。

---

## §8 SQLite CHECK 约束（DB 防御层）

即使应用层校验漏过，DB 层 CHECK 也会拦截：

```sql
-- src-tauri/src/db/migrations/015_diagnostic_issues.sql
CREATE TABLE diagnostic_issues (
    id           TEXT PRIMARY KEY,
    level        TEXT NOT NULL CHECK (level IN ('error','warning','info')),
    source       TEXT NOT NULL CHECK (source IN ('api','react','scanner','plugin','manual','unhandledrejection')),
    description  TEXT NOT NULL,
    context_json TEXT NOT NULL DEFAULT '{}',
    code         INTEGER,
    resolved     INTEGER NOT NULL DEFAULT 0,
    created_at   TEXT NOT NULL DEFAULT (datetime('now')),
    resolved_at  TEXT
);
```

| 约束 | 违反时行为 |
|------|----------|
| `level` 不在 3 值集合 | SQLite `SQLITE_CONSTRAINT_CHECK` 异常 → 业务层 `AppError::Critical` |
| `source` 不在 6 值集合 | 同上 |
| `description` 为 NULL | 同上 |
| `context_json` 为 NULL（无 DEFAULT） | 同上 |
| `resolved` 非 0/1（INTEGER 接受 0/1） | 应用层需保证（DB 不强制 CHECK） |

**双层防御价值**: 即使 `DiagnosticLevel::parse` 漏更新，`emit_diagnostic_issue` 也会因 DB CHECK 失败而报错（不静默写入非法数据）。

---

## §9 emit 函数入参校验

```rust
pub fn emit_diagnostic_issue(
    pool: &SqlitePool,
    level: DiagnosticLevel,    // 编译期枚举，无非法值
    source: DiagnosticSource,  // 编译期枚举，无非法值
    description: &str,         // 任意字符串，DB 接受
    context: Value,            // 任意 JSON，序列化失败降级 "{}"
    code: Option<i32>,         // 可空
) -> Result<(), AppError>
```

| 参数 | 校验位置 | 失败行为 |
|------|----------|----------|
| `level` / `source` | 编译期类型系统 | 非法变体无法构造 |
| `description` | **无校验**（任意字符串） | DB 接受，写入成功 |
| `context` 序列化 | `serde_json::to_string` | 失败时 `unwrap_or_else(\|_\| "{}".to_string())` 降级（**不阻断**） |
| `code` | `Option<i32>` 类型 | DB 列 INTEGER，可空 |
| `pool` | 调用方保证 | DB 故障 → `AppError::Critical { code: 100001 }` |

**设计取舍**: `description` 不做长度限制（业务上下文各异）。若需 200 字符上限，在调用方 wrapper 层处理。

---

## §10 ConnectivityReport 完整性校验（INV-CR-01）

```rust
// models/connectivity.rs (推断)
impl ConnectivityReport {
    pub fn validate(&self) -> Result<(), String> {
        const REQUIRED: &[&str] = &[
            "axum", "scanner", "db", "asset", "plugin",
            "aigc", "http", "diagnostic", "sse", "workbench"
        ];
        for s in REQUIRED {
            if !self.sources.contains_key(*s) {
                return Err(format!("missing source: {s}"));
            }
        }
        Ok(())
    }
}
```

| 校验项 | 失败时 |
|--------|--------|
| 10 source 全部存在 | 缺一 → `AppError::Critical { code: 130001, message: "ConnectivityReport 校验失败: missing source: ..." }` → 响应 `500` |
| `checked_at` 是 ISO 8601 | 无显式校验（依赖 serde 反序列化） |
| 每 source `status` 是 `healthy` / `idle` / `unhealthy` | 同上 |

**实现**: `api/diagnostic.rs:54-61`。

---

## §11 错误码映射（SH- 前缀 130000+）

| 错误码 | 触发场景 | HTTP 状态 |
|--------|---------|----------|
| `SH-CONNECTIVITY-001` | ConnectivityReport 校验失败 | 500 |
| `SH-CONNECTIVITY-002` | readiness_report 计算超时 | 500 |
| `SH-CONNECTIVITY-003` | 重试后仍全部不可达 | 500 |
| `SH-CONNECTIVITY-004` | service_registry 未初始化 | 500 |
| `SH-LEGACY-301` | 旧路径 → 301 重定向 | 301 |
| `SH-LEGACY-410` | 已移除的旧端点 | 410 |
| `SH-CONFIG-001` | 配置字段约束越界（3 字段交叉） | 客户端 throw |
| `SH-CONFIG-002` | 配置值 NaN / 负数 / 越界 | 客户端 throw |
| `SH-EMIT-001` | `emit_diagnostic_issue` 写入失败 | 客户端决定 warn 或静默 |

**冲突注意**: `SH-EMIT-001` 当前实现用 `AppError::Critical { code: 100001 }` 而非 130xxx 区间。**已知不一致**，P3 待办（统一错误码空间）。

---

## §12 不变式（Invariants）

| ID | 描述 |
|----|------|
| **INV-VR-01** | 严重级别严格 3 值（`error` / `warning` / `info`）— 不接受扩展（fatal / critical / debug） |
| **INV-VR-02** | 来源严格 6 值 — 新增 source 必须同步 4 处（DDL + Rust enum + TS type + spec） |
| **INV-VR-03** | `limit` 严格 [1, 1000] — 0 和 > 1000 均拒绝 |
| **INV-VR-04** | 批量清除强制 `?resolved=true` — `?resolved=false` / 无参数均拒绝 |
| **INV-VR-05** | 敏感字段白名单覆盖 6 个字段名（token/password/key/secret/authorization/cookie）— 大小写不敏感 |
| **INV-VR-06** | DDL CHECK 约束作为最后一道防线 — 即便应用层漏校验，DB 也拒绝非法值 |
| **INV-VR-07** | 环形缓冲不可动态扩容 — 容量恒为 20 |
| **INV-VR-08** | 去重窗口严格 3s + Map 上限 50 — 超限自动驱逐最旧条目 |
