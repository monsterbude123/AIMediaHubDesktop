---
layer: fact
---

# 00-04-system-settings — Validation Rules

> **状态**: 🟢 approved
> **生效日期**: 2026-07-24
> **依赖**: spec.md §Invariants（INV-SET-01 ~ INV-SET-04）

---

## §1 value 字段 JSON 校验

### 1.1 合法 JSON 值示例

| 原始值 | JSON 字符串形态（PUT 请求 body） | 说明 |
|--------|-------------------------------|------|
| 字符串 `"dark"` | `"\"dark\""` | 双引号转义 |
| 数字 `42` | `"42"` | 纯数字 JSON |
| 布尔 `true` | `"true"` | 小写布尔 |
| 数组 `[1, 2, 3]` | `"[1,2,3]"` | JSON 数组 |
| 对象 `{"host":"localhost"}` | `"{\"host\":\"localhost\"}"` | JSON 对象 |

### 1.2 非法 JSON 值示例

| 输入 | 错误码 | 说明 |
|------|--------|------|
| `"dark"`（未转义） | `invalid_json` | 缺少外层转义 → 解析为 "dark" 而非 "\"dark\""（不报错但语义错误） |
| `"{invalid}"` | `invalid_json` | `{invalid}` 不是合法 JSON |
| `"undefined"` | `invalid_json` | undefined 不是 JSON 类型 |
| `"NaN"` | `invalid_json` | NaN 不是有效 JSON 数字 |
| `""` | — | 合法 JSON 空字符串，但应用层建议拒绝 |

### 1.3 校验链路

```
PUT /api/v1/config/{key} body { "value": "..." }
  │
  ├── Step 1: body 反序列化（serde Deserialize）
  │   └── 失败 → 400 invalid_request
  │
  ├── Step 2: value 字段 JSON 解析（serde_json::from_str）
  │   └── 失败 → 400 invalid_json + detail
  │
  └── Step 3: 写入 system_settings（INSERT OR REPLACE）
      └── 失败 → 500 internal
```

**Rust 伪代码**:
```rust
fn validate_config_value(raw: &str) -> Result<serde_json::Value, ConfigError> {
    serde_json::from_str::<serde_json::Value>(raw)
        .map_err(|e| ConfigError::InvalidJson {
            detail: e.to_string(),
        })
}
```

---

## §2 key 格式校验

### 2.1 合法 key 格式

| 格式要求 | 正则 | 示例 |
|---------|------|------|
| 小写字母 + 数字 + `.` + `_` | `^[a-z0-9._]+$` | `ui.theme`, `agent.default_model` |
| 至少 1 个字符 | `.` | — |
| 不允许空格 | — | `"agent. default_model"` → invalid_key |
| 不允许空字符串 | — | `""` → invalid_key |

### 2.2 推荐命名约定

```
{domain}.{sub_domain}

ai_service.model     — AI 服务模型配置
agent.default_model  — Agent 默认模型
ui.theme             — UI 主题
ui.language          — UI 语言
workbench.sidebarWidth — 工作台侧边栏宽度
```

### 2.3 key 校验链路

```
GET/PUT/DELETE /api/v1/config/{key}
  │
  ├── Step 1: key 非空检查
  │   └── 空字符串 → 400 invalid_key
  │
  ├── Step 2: key 格式检查（regex ^[a-z0-9._]+$）
  │   └── 不匹配 → 400 invalid_key + detail
  │
  └── Step 3: 执行 CRUD（key 已清洗）
```

**Rust 伪代码**:
```rust
fn validate_config_key(key: &str) -> Result<&str, ConfigError> {
    if key.is_empty() {
        return Err(ConfigError::InvalidKey {
            detail: "key must not be empty".into(),
        });
    }
    if !key.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '.' || c == '_') {
        return Err(ConfigError::InvalidKey {
            detail: "key must match [a-z0-9._]+".into(),
        });
    }
    Ok(key)
}
```

---

## §3 bulk 事务原子性

### 3.1 事务边界

```
POST /api/v1/config/bulk { "items": [...] }
  │
  ├── BEGIN TRANSACTION
  │
  ├── for each item in items:
  │   ├── Step A: validate_config_key(item.key)
  │   │   └── 失败 → ROLLBACK → 400 invalid_key（0 条写入）
  │   ├── Step B: validate_config_value(item.value)
  │   │   └── 失败 → ROLLBACK → 400 bulk_atomic_fail + item_index（0 条写入）
  │   └── Step C: INSERT OR REPLACE INTO system_settings
  │
  ├── COMMIT → 200 OK
  │
  └── (any Step A/B failure before COMMIT) → ROLLBACK → 400
```

### 3.2 事务规则

| 规则 | 描述 |
|------|------|
| **全有或全无** | 所有 items 必须全部通过校验 → 一并写入；任一失败 → 全部回滚 |
| **顺序校验** | 按 items 数组顺序校验，首个失败项在 `detail` 中报告其 `item_index` |
| **不部分写入** | 绝对不允许 3 条中成功 2 条失败 1 条（违反 INV-SET-03） |
| **空数组允许** | `"items": []` → 200，`"written": 0` |
| **重复 key 处理** | 同一次 bulk 中多个 item 有相同 key → 最后一条覆盖前面的 |

### 3.3 与 SQLite 隔离级别的关系

SQLite 默认 WAL 模式下，`BEGIN TRANSACTION` → `COMMIT` 提供原子性保证。在单个连接内执行 bulk 操作即可满足要求（项目使用 sqlx pool，需在同一个 `&mut Transaction` 上循环 upsert）。

---

## §4 更新幂等性约束

### 4.1 PUT upsert 语义

| 场景 | system_settings 表状态 | PUT 行为 | 结果 |
|------|----------------------|----------|------|
| key 不存在 | 无此行 | INSERT | 新增一行 |
| key 已存在，value 相同 | 有此行 | UPDATE（不触发实际 I/O） | updated_at 刷新 |
| key 已存在，value 不同 | 有此行 | UPDATE | value + updated_at 更新 |

### 4.2 DELETE 幂等性

```
DELETE /api/v1/config/{key} WHERE key = ?
  ├── 匹配到 1 行 → DELETE → 200 { "deleted": true }
  ├── 匹配到 0 行 → 不执行 DELETE → 200 { "deleted": true }（幂等）
  └── DB 错误 → 500 internal
```

---

## §5 输入边界测试矩阵

### 5.1 value 边界

| 测试用例 | 输入 value | 预期 |
|---------|-----------|------|
| 空 JSON 对象 | `"\"{}\""` | 200（合法 JSON） |
| 空 JSON 数组 | `"\"[]\""` | 200 |
| 纯数字 0 | `"\"0\""` | 200 |
| 纯布尔 false | `"\"false\""` | 200 |
| Unicode 字符串 | `"\"你好世界\""` | 200 |
| 超长 JSON（10KB） | `"\"...\""`（10KB 字符串） | 200（TEXT 列无硬限制） |
| 嵌套 JSON | `"\"{\\\"a\\\":{\\\"b\\\":1}}\""` | 200 |
| 纯文本（非 JSON） | `"hello world"` | 400 invalid_json |
| 单引号 JSON | `"{'key':'val'}"` | 400 invalid_json |
| trailing comma | `"{\"a\":1,}"` | 400 invalid_json |

### 5.2 key 边界

| 测试用例 | key | 预期 |
|---------|-----|------|
| 最短 key | `"a"` | 200 |
| 含数字 | `"v1.config"` | 200 |
| 含下划线 | `"my_config_key"` | 200 |
| 多层点分 | `"a.b.c.d.e"` | 200 |
| 空字符串 | `""` | 400 invalid_key |
| 含空格 | `"ui. theme"` | 400 invalid_key |
| 含大写 | `"UI.Theme"` | 400 invalid_key |
| 含连字符 | `"ui-theme"` | 400 invalid_key |
| 前导点 | `".theme"` | ⚠️ 400（regex 不匹配） |
| 尾随点 | `"theme."` | ⚠️ 400（regex 不匹配） |

### 5.3 bulk 边界

| 测试用例 | items | 预期 |
|---------|-------|------|
| 单条合法 | `[{key:"a",val:"\"1\""}]` | 200 written=1 |
| 多条全合法 | `[{...},{...},{...}]` | 200 written=3 |
| 空数组 | `[]` | 200 written=0 |
| 第 2 条非法 | `[合法, 非法, 合法]` | 400 bulk_atomic_fail item_index=1，0 条写入 |
| 重复 key | `[{key:"a",val:"\"1\""},{key:"a",val:"\"2\""}]` | 200 written=2（最后一条生效） |
| items 字段缺失 | `{}` | 400 invalid_request |
| items 为 null | `{"items":null}` | 400 invalid_request |

---

## §6 与现有校验体系的关系

| 现有校验 | 是否复用 | 说明 |
|---------|---------|------|
| `ApiClient` 层错误处理 | ✅ 复用 | PUT 返回 400/404/500 → ApiClient 自动报告诊断反馈 |
| `ApiResponse<T>` 信封 | ❌ 不经过 | Config 端点不走 ApiResponse 包装（见 api-contracts.md §5.1） |
| serde Deserialize | ✅ 复用 | Request body 反序列化由 serde 自动完成 |
| SQLite NOT NULL 约束 | ✅ 兜底 | key/value 字段 NOT NULL，DB 层二次保障 |
