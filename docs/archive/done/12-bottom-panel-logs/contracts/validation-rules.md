# Validation Rules: 12-bottom-panel-logs

> **Change**: 12-bottom-panel-logs | **阶段**: contract | **日期**: 2026-07-09
> **能力 ID**: `log-viewer`（BottomPanel「日志」Tab 完整实现）
> **关联**: [domain-models.md](domain-models.md) · [api-contracts.md](api-contracts.md) · [events.md](events.md)

---

## 0. 范围声明

> 本文件声明 Logs 端全部字段/参数/事件的校验规则，覆盖：
> 1. HTTP 端点请求参数（GET /api/logs, /api/logs/export, DELETE /api/logs, GET /api/logs/stream）
> 2. LogEntry 数据结构字段（Rust + TypeScript 镜像）
> 3. 敏感信息白名单（LogEntry.fields 不允许包含的 key）
> 4. ring buffer 容量边界
> 5. SSE 协议层校验（Accept 头 / Last-Event-ID）

**复用上游校验规则**（不重复定义）：

| 复用项 | 上游位置 |
|--------|---------|
| `ApiRequestError` 错误码体系 | 01-scaffold-foundation domain-models.md |
| `ApiResponse<T>` 包装格式 | 01-scaffold-foundation |
| `JsonRejection` handler | [07-diagnostic-feedback/contracts/domain-models.md §F](../../../../archive/done/07-diagnostic-feedback/contracts/domain-models.md) |

---

## 1. LogEntry 字段校验

### 1.1 `id` — 全局单调递增 ID

| 项目 | 规则 | 验证 |
|------|------|------|
| 类型 | `u64` (Rust) / `number` (TS) | 编译期 |
| 范围 | `[0, u64::MAX]` | 运行时 |
| 单调性 | **严格递增**（同进程内） | contract test T7.2 |
| 持久化 | ❌ 不持久化（进程重启归零） | spec §1.4 Out of Scope #1 |
| 错误码 | 不适用（系统生成） | — |

### 1.2 `timestamp` — RFC 3339 纳秒精度时间戳

| 项目 | 规则 | 验证 |
|------|------|------|
| 类型 | `DateTime<Utc>` (Rust) / `string` (TS) | 编译期 |
| 格式 | `YYYY-MM-DDTHH:MM:SS.nanosecondsZ`（RFC 3339 严格） | 序列化断言 |
| 精度 | 纳秒（9 位小数） | spec §4 I4 |
| 单调性 | **严格递增**（同进程内） | contract test T7.2 |
| 时区 | 始终 UTC（`Z` 后缀） | 序列化断言 |
| 错误码 | 不适用（系统生成） | — |

**Rust 序列化**:
```rust
entry.timestamp.to_rfc3339_opts(SecondsFormat::Nanos, true)
// "2026-07-09T10:23:00.123456789Z"
```

### 1.3 `level` — 日志级别

| 项目 | 规则 | 验证 |
|------|------|------|
| 类型 | `LogLevel` enum | 编译期 |
| 合法值 | `trace` / `debug` / `info` / `warn` / `error` | runtime + contract test T7.3 |
| 大小写 | **小写**（JSON serde 自动转换） | 序列化断言 |
| 默认值 | 无（系统生成） | — |
| 错误码 | `422001`（HTTP 参数 `?level=` 非法时） | api-contracts.md §5 |

**容错回退**: tracing event 的 level 不在枚举时 → 归类为 `Info`（避免 panic）。**不**抛错误。

### 1.4 `source` — 日志来源

| 项目 | 规则 | 验证 |
|------|------|------|
| 类型 | `LogSource` enum | 编译期 |
| 合法值 | `axum` / `scanner` / `db` / `asset` / `plugin` / `aigc` / `http` / `diagnostic` / `sse` / `workbench` | runtime + contract test |
| 大小写 | **小写**（JSON serde 自动转换） | 序列化断言 |
| 容错 | target 不在映射表时 → 归类为 `Axum`（不抛错） | domain-models.md §6.3 |
| 错误码 | `422002`（HTTP 参数 `?source=` 非法时） | api-contracts.md §5 |

**枚举扩展约束**: 新增 LogSource 值必须通过 contract-writer 提交 ADDITIVE 变更（**不**在 implementer 阶段静默新增）。

### 1.5 `target` — tracing event module path

| 项目 | 规则 | 验证 |
|------|------|------|
| 类型 | `string` (Optional) | 编译期 |
| 范围 | 任意非空字符串（tracing event.metadata().target()） | runtime |
| 默认值 | `None`（不序列化） | serde skip_serializing_if |
| 长度 | 无硬限制（实际由 tracing 框架控制，通常 ≤ 256 字符） | — |
| 错误码 | 不适用 | — |

### 1.6 `message` — 日志消息正文

| 项目 | 规则 | 验证 |
|------|------|------|
| 类型 | `string` | 编译期 |
| 必填 | ✅ | runtime |
| 空值 | ❌ **禁止**（emit `tracing::info!("")` → 拒绝并 emit warn） | contract test T7 |
| 长度 | **≤ 8KB (8192 bytes)** | contract test T7.1 |
| 截断 | 超长截断至 8KB char boundary + 追加 `…[truncated]` | LogsLayer::on_event 实现 |
| 字符集 | 任意 UTF-8 字符（包括 \n / emoji / CJK） | 序列化断言 |
| 错误码 | 不适用（自动截断，不抛错） | — |

**消息截断示例**:
```rust
// 输入: 9000 字节字符串
// 输出: "前 8190 字节内容…[truncated]"（UTF-8 char boundary 对齐）
```

### 1.7 `fields` — 结构化字段

| 项目 | 规则 | 验证 |
|------|------|------|
| 类型 | `serde_json::Value` (Optional) | 编译期 |
| 默认值 | `None`（无 fields 时不序列化） | serde skip_serializing_if |
| 嵌套深度 | ≤ 3 层（避免巨型 JSON 撑爆 ring buffer） | runtime |
| Key 白名单 | **见 §3 敏感信息过滤白名单** | runtime + contract test |
| Value 类型 | `string` / `number` / `bool` / `null` / `object` / `array` | runtime |
| 总大小 | ≤ 4KB（单条 LogEntry 的 fields 部分） | runtime |
| 错误码 | 不适用（fields 非法时字段被丢弃 + emit warn） | — |

---

## 2. HTTP 端点参数校验

### 2.1 `?level=` — 级别过滤

| 项目 | 规则 |
|------|------|
| 类型 | `string` |
| 可选 | ✅ |
| 合法值 | `trace` / `debug` / `info` / `warn` / `error` |
| 大小写 | **小写**（自动 lowercase 后验证） |
| 错误码 | `422001` |
| 错误消息 | `"level 必须是 trace/debug/info/warn/error 之一"` |

**验证函数**:
```rust
fn validate_level(s: &str) -> Result<LogLevel, AppError> {
    match s.to_lowercase().as_str() {
        "trace" => Ok(LogLevel::Trace),
        "debug" => Ok(LogLevel::Debug),
        "info" => Ok(LogLevel::Info),
        "warn" => Ok(LogLevel::Warn),
        "error" => Ok(LogLevel::Error),
        _ => Err(AppError::ValidationError(422001, "level 必须是 trace/debug/info/warn/error 之一".to_string())),
    }
}
```

### 2.2 `?source=` — 来源过滤

| 项目 | 规则 |
|------|------|
| 类型 | `string` (CSV 格式，逗号分隔) |
| 可选 | ✅ |
| 合法值 | `axum` / `scanner` / `db` / `asset` / `plugin` / `aigc` / `http` / `diagnostic` / `sse` / `workbench`（CSV 中每个元素独立验证） |
| 元素数 | `[1, 10]`（不允许空字符串 `,,`） |
| 大小写 | **小写**（自动 lowercase 后验证） |
| 错误码 | `422002` |
| 错误消息 | `"source 必须为逗号分隔的合法 LogSource 枚举值（最多 10 个）"` |

**解析函数**:
```rust
fn parse_sources(s: &str) -> Result<Vec<LogSource>, AppError> {
    let items: Vec<&str> = s.split(',').map(str::trim).filter(|s| !s.is_empty()).collect();
    if items.is_empty() || items.len() > 10 {
        return Err(AppError::ValidationError(422002, "source 必须为逗号分隔的合法 LogSource 枚举值（最多 10 个）".to_string()));
    }
    items.into_iter().map(|s| match s.to_lowercase().as_str() {
        "axum" => Ok(LogSource::Axum),
        "scanner" => Ok(LogSource::Scanner),
        "db" => Ok(LogSource::Db),
        "asset" => Ok(LogSource::Asset),
        "plugin" => Ok(LogSource::Plugin),
        "aigc" => Ok(LogSource::Aigc),
        "http" => Ok(LogSource::Http),
        "diagnostic" => Ok(LogSource::Diagnostic),
        "sse" => Ok(LogSource::Sse),
        "workbench" => Ok(LogSource::Workbench),
        _ => Err(AppError::ValidationError(422002, format!("source 非法值: {}", s))),
    }).collect()
}
```

### 2.3 `?from=` / `?to=` — 时间窗口

| 项目 | 规则 |
|------|------|
| 类型 | `string` (RFC 3339) |
| 可选 | ✅ |
| 格式 | `YYYY-MM-DDTHH:MM:SS[.frac][Z\|+HH:MM]` |
| 时区 | 接受任意时区；服务端统一转 UTC 比较 |
| 顺序 | 若 `from` 和 `to` 同时存在，`to` 必须 ≥ `from` |
| 错误码 | `422003`（格式错误）/ `422004`（`to < from`） |
| 错误消息 | `"时间格式必须为 RFC 3339（如 2026-07-09T10:00:00Z）"` / `"to 必须 ≥ from"` |

**解析函数**:
```rust
fn parse_rfc3339(s: &str) -> Result<DateTime<Utc>, AppError> {
    DateTime::parse_from_rfc3339(s)
        .map(|dt| dt.with_timezone(&Utc))
        .map_err(|_| AppError::ValidationError(422003, "时间格式必须为 RFC 3339（如 2026-07-09T10:00:00Z）".to_string()))
}
```

### 2.4 `?limit=` — 返回条数

| 项目 | 规则 |
|------|------|
| 类型 | `u32` (整数) |
| 可选 | ✅（默认 200） |
| 合法值 | `[1, 10_000]` |
| 错误码 | `422005` |
| 错误消息 | `"limit 必须在 1-10000 之间"` |

**验证函数**:
```rust
fn validate_limit(s: Option<u32>) -> Result<u32, AppError> {
    let n = s.unwrap_or(200);
    if n < 1 || n > 10_000 {
        return Err(AppError::ValidationError(422005, "limit 必须在 1-10000 之间".to_string()));
    }
    Ok(n)
}
```

### 2.5 `?format=` — 导出格式

| 项目 | 规则 |
|------|------|
| 类型 | `string` |
| 可选 | ✅（默认 `json`） |
| 合法值 | `json` / `text` |
| 大小写 | **小写** |
| 错误码 | `422006` |
| 错误消息 | `"format 必须是 json 或 text"` |

### 2.6 SSE 端点 `Accept` 头

| 项目 | 规则 |
|------|------|
| 必填 | ✅ |
| 合法值 | `text/event-stream`（或包含 `text/event-stream` 的复合 Accept） |
| 错误码 | HTTP 406（Not Acceptable） |
| 错误消息 | `"Accept 头必须为 text/event-stream"` |

**验证函数**:
```rust
fn validate_sse_accept(headers: &HeaderMap) -> Result<(), AppError> {
    let accept = headers.get("accept")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| AppError::ValidationError(406, "Accept 头必须为 text/event-stream".to_string()))?;
    if !accept.contains("text/event-stream") {
        return Err(AppError::ValidationError(406, "Accept 头必须为 text/event-stream".to_string()));
    }
    Ok(())
}
```

---

## 3. 敏感信息过滤白名单

> 复用 [07-diagnostic-feedback/contracts/domain-models.md §I3](../../../../archive/done/07-diagnostic-feedback/contracts/domain-models.md) 敏感信息白名单约束。

### 3.1 禁止出现在 `LogEntry.fields` 的 key（不区分大小写）

| Key | 类别 | 处理方式 |
|-----|------|----------|
| `password` | 凭据 | ❌ 字段被丢弃 + emit warn |
| `token` | 凭据 | ❌ 同上 |
| `access_token` | 凭据 | ❌ 同上 |
| `refresh_token` | 凭据 | ❌ 同上 |
| `api_key` | 凭据 | ❌ 同上 |
| `secret` | 凭据 | ❌ 同上 |
| `authorization` | HTTP 头 | ❌ 同上 |
| `cookie` | HTTP 头 | ❌ 同上 |
| `set-cookie` | HTTP 头 | ❌ 同上 |
| `credentials` | 凭据 | ❌ 同上 |
| `private_key` | 凭据 | ❌ 同上 |
| `session_id` | 会话 | ❌ 同上 |
| `credit_card` | PII | ❌ 同上 |
| `ssn` | PII | ❌ 同上 |

### 3.2 Value 长度限制

| Key 模式 | 限制 | 理由 |
|---------|------|------|
| `password` / `token` / `api_key` 等敏感 key | 完全禁止（值无论长短都丢弃） | 安全第一 |
| `url` / `path` / `endpoint` | ≤ 2KB | 避免巨型 URL 撑爆 ring buffer |
| `body` / `payload` | ≤ 4KB | 完整 body 通常较大；只记摘要 |
| `stack` | ≤ 8KB | 错误堆栈可能很长 |
| 其他 key | ≤ 1KB | 单字段保护 |

### 3.3 过滤实现

```rust
// src-tauri/src/services/logs/sensitive.rs

const SENSITIVE_KEYS: &[&str] = &[
    "password", "token", "access_token", "refresh_token",
    "api_key", "secret", "authorization", "cookie", "set-cookie",
    "credentials", "private_key", "session_id", "credit_card", "ssn",
];

pub fn sanitize_fields(fields: &mut serde_json::Map<String, serde_json::Value>) {
    fields.retain(|k, v| {
        let key_lower = k.to_lowercase();
        if SENSITIVE_KEYS.iter().any(|s| key_lower == *s) {
            tracing::warn!(target: "logs", "LogEntry.fields 丢弃敏感字段: {}", k);
            return false;
        }
        // 值长度限制
        if let Some(s) = v.as_str() {
            if s.len() > 4096 {
                *v = serde_json::Value::String(format!("{}…[truncated]", &s[..s.char_indices().nth(2000).map(|(i,_)|i).unwrap_or(s.len())]));
            }
        }
        true
    });
}
```

---

## 4. ring buffer 容量边界

### 4.1 容量配置

| 项目 | 规则 | 验证 |
|------|------|------|
| 容量范围 | `[1_000, 100_000]`（默认 10,000） | startup validation |
| 环境变量 | `LOG_BUFFER_SIZE` | `LogsBufferConfig::from_env()` |
| 越界 | clamp 到合法范围（不报错） | contract test T6.3 |
| 启动校验 | `capacity = 0` → panic（启动期 fail-fast） | contract test T6.2 |
| 错误码 | 不适用（启动期 panic 直接退出） | — |

### 4.2 淘汰策略

| 项目 | 规则 | 验证 |
|------|------|------|
| 策略 | **FIFO**（最旧条目先淘汰） | contract test T6.1 |
| 时机 | push 时若 `len() >= capacity` → `pop_front()` | LogsBufferState::push |
| 单调性 | `next_id` 不受淘汰影响，持续递增 | domain-models.md §3.2 |
| 错误码 | 不适用 | — |

### 4.3 容量与性能

| 指标 | 阈值 | 验证 |
|------|------|------|
| push 1000 条 | < 10ms | criterion benchmark |
| query 10K 条（O(n)） | < 5ms | contract test |
| broadcast 1024 容量 | 慢消费者立即 BROADCAST_LAGGED | domain-models.md §3.4 |

---

## 5. 错误码全表

| 错误码 | 场景 | 端点 | HTTP |
|--------|------|------|:----:|
| 422001 | `level` 非法 | GET /api/logs, /api/logs/export | 400 |
| 422002 | `source` 非法 | GET /api/logs, /api/logs/export | 400 |
| 422003 | `from` / `to` RFC 3339 解析失败 | GET /api/logs, /api/logs/export | 400 |
| 422004 | `to < from` | GET /api/logs, /api/logs/export | 400 |
| 422005 | `limit` 越界（[1, 10000]） | GET /api/logs, /api/logs/export | 400 |
| 422006 | `format` 非法 | GET /api/logs/export | 400 |
| 422007 | `?from=` 与 `?to=` 时间跨度 > 7 天（防 DoS） | GET /api/logs, /api/logs/export | 400 |
| 100001 | DB 连接断开（理论上不发生，logs 走内存） | GET /api/logs | 500 |
| 100002 | ring buffer Mutex 锁竞争失败 | DELETE /api/logs | 500 |
| 100003 | broadcast channel 关闭 | GET /api/logs/stream | 500 |
| 406 | Accept 头缺失（非 text/event-stream） | GET /api/logs/stream | 406 |
| 405 | HTTP 方法不允许 | 全端点 | 405 |

> **新增约束**: 422007（time range DoS 防护）— 不在原 spec 范围内，但作为安全加固由 contract-writer 追加。

---

## 6. 前端校验

### 6.1 logFilterStore 校验

| 字段 | 校验 | 失败行为 |
|------|------|----------|
| `level` | 字面量联合类型（`LogLevel \| 'all'`） | TypeScript 编译期 |
| `sources` | `LogSource[]`（元素 ∈ 枚举） | TypeScript 编译期 + runtime 检查 |
| `text` | 任意 string | 无校验（用户输入） |
| `autoScroll` | boolean | 无 |

### 6.2 useLogStream 输入校验

| 参数 | 校验 | 失败行为 |
|------|------|----------|
| `options.initialEntries` | `LogEntry[]?` | TypeScript 编译期 |
| `options.maxReconnectAttempts` | `number?`（默认 3） | runtime clamp `[1, 10]` |
| 传入 `LogEntry` 的 `id` 唯一性 | in-memory dedup by id | 重复 id 跳过 |

### 6.3 ApiClient 错误处理

| HTTP 状态 | 行为 |
|-----------|------|
| 200 | 解析响应体 |
| 400 | 抛 `ApiRequestError(code, message)` |
| 405 / 406 | 抛 `ApiRequestError(code, message)` |
| 500 | 抛 `ApiRequestError(code, message)` |
| Network error | 抛 `ApiRequestError(code='NETWORK_ERROR')` |
| Timeout | 抛 `ApiRequestError(code='TIMEOUT')` |

---

## 7. Contract Test 引用

| 校验项 | 测试用例 | 文件 |
|--------|---------|------|
| level 非法 → 422001 | T1.1 error case | [contract-tests/rust-integration.test.rs](contract-tests/rust-integration.test.rs) |
| source 非法 → 422002 | T1.1 error case | [contract-tests/rust-integration.test.rs](contract-tests/rust-integration.test.rs) |
| from/to RFC 3339 解析 | T1.1 happy + error | [contract-tests/rust-integration.test.rs](contract-tests/rust-integration.test.rs) |
| limit 越界 → 422005 | T1.1 error case | [contract-tests/rust-integration.test.rs](contract-tests/rust-integration.test.rs) |
| format 非法 → 422006 | T4.1 error case | [contract-tests/rust-integration.test.rs](contract-tests/rust-integration.test.rs) |
| Accept 头缺失 → 406 | T2.1 error case | [contract-tests/rust-integration.test.rs](contract-tests/rust-integration.test.rs) |
| ring buffer 10001 推 → FIFO 淘汰 | T6.1 happy | [contract-tests/rust-integration.test.rs](contract-tests/rust-integration.test.rs) |
| capacity=0 启动 → panic | T6.2 error | [contract-tests/rust-integration.test.rs](contract-tests/rust-integration.test.rs) |
| capacity 越界 → clamp | T6.3 error | [contract-tests/rust-integration.test.rs](contract-tests/rust-integration.test.rs) |
| message 9KB → 截断 | T7.1 happy | [contract-tests/rust-integration.test.rs](contract-tests/rust-integration.test.rs) |
| id/timestamp 严格递增 | T7.2 happy | [contract-tests/rust-integration.test.rs](contract-tests/rust-integration.test.rs) |
| 敏感字段过滤 | T7.4 happy | [contract-tests/rust-integration.test.rs](contract-tests/rust-integration.test.rs) |
| 前端 422 错误抛 ApiRequestError | T1.2 / T4.2 error | [contract-tests/react-component.test.tsx](contract-tests/react-component.test.tsx) |

---

## 8. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-09 | 初始版本 — LogEntry 字段校验（id/timestamp/level/source/target/message/fields）+ HTTP 端点参数校验（6 项）+ 敏感信息过滤白名单（14 键）+ ring buffer 容量边界 + 错误码全表（12 码）+ frontend 校验 + 复用 07 I3 白名单 + 新增 422007 DoS 防护 |
