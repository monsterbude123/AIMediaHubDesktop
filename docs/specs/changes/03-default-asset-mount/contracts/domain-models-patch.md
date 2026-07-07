# Domain Models Patch: 03-default-asset-mount

> **Change**: 03-default-asset-mount | **类型**: [ADDITIVE] 增量 — 对 02-asset-management 的补充  
> **父契约**: [02-asset-management/contracts/domain-models.md](../../02-asset-management/contracts/domain-models.md)  
> **阶段**: contract | **日期**: 2026-07-06  
> **权威来源**: [spec.md](../spec.md) · [schema.sql](../../../../contracts/schema.sql)  
> **文档索引**: `is_default` 0 命中（全新字段） · `DEFAULT_ASSETS_DIR` 0 命中（全新配置项）

---

## [ADDITIVE] §4.1 StorageMount 字段新增

> 父契约: `02-asset-management/contracts/domain-models.md` §4.1  
> 增量: 在已有 StorageMount 字段表中**追加一行** `is_default`

### 追加字段

| 字段 | Rust 类型 | SQL 列 | 约束 | 说明 |
|------|-----------|--------|------|------|
| `is_default` | `bool` | `is_default` | INTEGER NOT NULL DEFAULT 0 | 是否默认挂载点（仅启动时由 `init_default_mount()` 写入 1，API 不可修改） |

> 父契约中已有的 8 个字段（id/name/mount_type/connection_string/credentials_encrypted/base_path/enabled/scan_interval/last_scanned_at）**不变**。

---

## [ADDITIVE] §4.2 Rust 类型定义 — 增量修改

> 父契约: `02-asset-management/contracts/domain-models.md` §4.2  

### StorageMountRow — 追加字段

```rust
// [ADDITIVE] 在已有 StorageMountRow 中追加:
pub struct StorageMountRow {
    // ... 已有字段不变 ...
    pub is_default: bool,         // [ADDITIVE] 新增
}
```

### StorageMountDetail — 追加字段

```rust
// [ADDITIVE] 在已有 StorageMountDetail 中追加:
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StorageMountDetail {
    pub id: String,
    pub name: String,
    pub mount_type: String,
    pub base_path: String,
    pub enabled: bool,
    pub scan_interval: i32,
    pub last_scanned_at: Option<String>,
    pub asset_count: Option<i64>,
    pub is_default: bool,         // [ADDITIVE] 新增 — 只读，API 不可修改
}
```

### CreateMountRequest / UpdateMountRequest — **不变**

`is_default` 不可通过 API 设置或修改。请求体若包含 `is_default`，后端应忽略该字段。

```rust
// CreateMountRequest: 不变，不接受 is_default
// UpdateMountRequest: 不变，不接受 is_default
```

---

## [ADDITIVE] §4.3 前端类型对齐 — 增量修改

> 父契约: `02-asset-management/contracts/domain-models.md` §4.3  

```typescript
// [ADDITIVE] StorageMountDetail 追加 is_default 字段
export interface StorageMountDetail {
  id: string;
  name: string;
  mount_type: MountType;
  base_path: string;
  enabled: boolean;
  scan_interval: number;
  last_scanned_at?: string;
  asset_count?: number;
  is_default: boolean;   // [ADDITIVE] 新增 — 只读
}

// CreateMountRequest / UpdateMountRequest: 不变
```

---

## [ADDITIVE] 新增概念：DEFAULT_ASSETS_DIR 配置项

| 项目 | 内容 |
|------|------|
| 键名 | `DEFAULT_ASSETS_DIR` |
| 来源 | `.env` 文件，通过 `std::env::var("DEFAULT_ASSETS_DIR")` 读取 |
| 类型 | `Option<String>` |
| 前缀 | 无 `APP_` 前缀，不参与 figment 四层合并 |
| 读取时机 | 应用启动时，migration 完成后 |
| 空值/未设置 | `None` → 不创建默认挂载点 |
| 路径不存在 | `warn!` 日志 → 不阻止启动 → 不创建挂载点 |

---

## 约束速查（增量）

| 实体 | 约束 | 来源 |
|------|------|------|
| `StorageMount.is_default` | DEFAULT 0，仅 `init_default_mount()` 写入 1 | spec I1 |
| `StorageMount.is_default` | 不可通过 POST/PUT API 修改 | spec I1 |
| `StorageMount` | is_default=1 → DELETE 返回 403 | spec I2 |
| `DEFAULT_ASSETS_DIR` | 路径不存在 → warn 日志 + 跳过创建 | spec Scenario 6 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | [ADDITIVE] 初始版本 — StorageMount 模型 is_default 字段 + DEFAULT_ASSETS_DIR 配置项 |
