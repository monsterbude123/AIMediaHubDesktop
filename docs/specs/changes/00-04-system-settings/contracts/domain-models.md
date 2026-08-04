---
layer: fact
---

# 00-04-system-settings — Domain Models

> **状态**: 🟢 approved
> **权威源**: `src-tauri/src/db/migrations/012_system_settings.sql`（已存在表）
> **生效日期**: 2026-07-24
> **所属层**: 基座层（Foundation）
> **Rust 模块**: `src-tauri/src/modules/settings/`

---

## §1 SystemSettings — 运行时 KV 配置实体

### 1.1 数据库 Schema（权威源）

```sql
-- Migration 012: system_settings 表
CREATE TABLE system_settings (
    key         TEXT PRIMARY KEY,
    value       TEXT NOT NULL,
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
```

### 1.2 Rust Domain Struct

```rust
// ponytail: 直接映射 system_settings 表，不引入额外抽象层
// | 触发条件: 若需要多版本配置/环境隔离，升级为带 namespace 的 ConfigEntry 模型
// | 添加日期: 2026-07-24

use serde::{Deserialize, Serialize};

/// system_settings 表行 → 运行时 KV 条目
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemSetting {
    /// 配置键名（主键），点分路径格式，如 "ui.theme"、"agent.default_model"
    pub key: String,

    /// 配置值，必须是合法 JSON 字符串
    /// 例: "\"dark\""（JSON 字符串）、"42"（JSON 数字）、"{\"host\":\"localhost\"}"（JSON 对象）
    pub value: String,

    /// 最后更新时间，ISO 8601 格式（SQLite datetime('now')）
    pub updated_at: String,
}
```

### 1.3 TypeScript 等价类型

```typescript
// ponytail: TS 端不定义独立 SystemSetting DTO，
// 通过 GET/PUT /api/v1/config 直接消费 key/value 对
// | 添加日期: 2026-07-24

/** 从后端返回的单条 KV 配置项 */
interface ConfigItem {
  key: string;      // 配置键（点分路径）
  value: string;    // JSON 字符串值
  updated_at: string; // ISO 8601 时间戳
}

/** bulk 写入请求体 */
interface BulkConfigRequest {
  items: {
    key: string;
    value: string;  // JSON 字符串
  }[];
}
```

### 1.4 受保护 Key 前缀映射

| Key 前缀 | 域 | 管理方式 | 读写权限 |
|----------|-----|---------|---------|
| `agent.*` | Agent LLM 默认配置 | system_settings 表 | REST API 公开读写 |
| `ui.*` | UI 主题/显示配置 | system_settings 表 | REST API 公开读写 |
| `workbench.*` | 工作台布局配置 | system_settings 表 | REST API 公开读写 |
| `plugin.*` | 插件私有配置 | 通过 ModuleConfigContribution 协议 | 仅插件自身读写 |

### 1.5 与 ModuleConfigContribution 的关系

```
system_settings 表（通用 KV 存储）
   ↓ 底层存储
ModuleConfigContribution 协议（UI 层面消费已有 KV）
   ↓ provideSettings() 产出 { moduleId, items[] }
SystemSettingsPage（按 contribution 分组渲染表单）
```

- `system_settings` 表**不感知** `ModuleConfigContribution` 协议
- `ModuleConfigContribution` 协议**不改动**，仅通过 `useAppConfigStore` 从后端读取 system_settings 值来初始化 UI state
- Agent LLM 默认项直接通过 REST API 读写 system_settings，不经过 ModuleConfigContribution

### 1.6 实体生命周期

```
创建: PUT /api/v1/config/{key}（upsert 语义）
      → INSERT OR REPLACE INTO system_settings (key, value, updated_at)
读取: GET /api/v1/config/{key}
      → SELECT key, value, updated_at FROM system_settings WHERE key = ?
更新: PUT /api/v1/config/{key}（同创建，upsert）
删除: DELETE /api/v1/config/{key}
      → DELETE FROM system_settings WHERE key = ?
批量: POST /api/v1/config/bulk（事务内 upsert）
```

---

## §2 编号与错误码映射

> 错误码使用 E_CONFIG_* 前缀，与项目现有 `E_*` 命名规范一致。

| 错误码 | HTTP 状态 | 含义 | 触发条件 |
|--------|----------|------|---------|
| `not_found` | 404 | key 不存在 | GET/DELETE 未匹配到 key |
| `invalid_json` | 400 | value 不是合法 JSON | PUT 时 JSON 解析失败 |
| `invalid_key` | 400 | key 格式非法 | key 为空、含空格、非 ASCII 罕见字符 |
| `bulk_atomic_fail` | 400 | bulk 事务失败 | 批量写入中某条 value 非法 → 全部回滚 |
| `internal` | 500 | 服务器内部错误 | DB 锁定/连接失败等非预期错误 |

---

## §3 字段约束速查

| 字段 | 类型 | 约束 |
|------|------|------|
| `key` | TEXT | PRIMARY KEY, 禁止空字符串, 禁止前导/尾随空格, 建议格式 `[a-z0-9._]+` |
| `value` | TEXT | NOT NULL, 必须是合法 JSON 字符串 |
| `updated_at` | TEXT | NOT NULL, ISO 8601, DEFAULT datetime('now') |
