# Validation Rules Patch: 03-default-asset-mount

> **Change**: 03-default-asset-mount | **类型**: [ADDITIVE] 增量 — 对 02-asset-management 的补充  
> **父契约**: [02-asset-management/contracts/validation.md](../../02-asset-management/contracts/validation.md)  
> **阶段**: contract | **日期**: 2026-07-06

---

## [ADDITIVE] §2.3 删除挂载点 — 新增验证规则

> 父契约: `02-asset-management/contracts/validation.md` §2.3  
> 在已有 V-MD1/V-MD2/V-MD3 基础上追加规则：

| # | 规则 | 说明 | 验证层 |
|----|------|------|--------|
| V-MD4 | `is_default == 1` → 禁止删除，返回 403 | `"默认挂载点不可删除"` | L2 |
| V-MD5 | V-MD4 检查先于 V-MD1（先检查 is_default，再检查是否存在） | 性能优化：减少一次不必要的 DB 查询 | L2 |

### 执行顺序（更新后）

```
delete_mount handler:
  1. SELECT id, is_default FROM storage_mounts WHERE id = ?  [ADDITIVE: 加 is_default 列]
  2. [ADDITIVE] if row.is_default == 1 → 403 "默认挂载点不可删除"
  3. if row is None → 404 (101007) "Storage mount not found: {id}"
  4. DELETE FROM storage_mounts WHERE id = ?  (FK ON DELETE SET NULL → assets.mount_id)
  5. emit mount:deleted event
  6. → 204
```

---

## [ADDITIVE] §2.1 CreateMountRequest — 新增验证规则

> 父契约: `02-asset-management/contracts/validation.md` §2.1  

| # | 字段 | 规则 | 错误消息 | 验证层 |
|----|------|------|----------|--------|
| V-M10 | `is_default` | 请求体中若包含 `is_default` → **忽略**（不报错，不采纳） | — | L2 |

> **设计决策**: 选择「忽略」而非「报错」，避免对前端兼容性造成破坏。前端即使发送了 `is_default` 字段，后端静默忽略并始终写入 0。

---

## [ADDITIVE] §2.2 UpdateMountRequest — 新增验证规则

> 父契约: `02-asset-management/contracts/validation.md` §2.2  

| # | 字段 | 规则 | 错误消息 | 验证层 |
|----|------|------|----------|--------|
| V-MU5 | `is_default` | 请求体中若包含 `is_default` → **忽略** | — | L2 |

> `is_default` 仅在 `init_default_mount()` 中写入（INSERT 时设为 1），不可通过任何 API 端点修改。

---

## [ADDITIVE] §12.1 数据库级约束 — 新增

> 父契约: `02-asset-management/contracts/validation.md` §10  

| 表 | 约束 | 类型 |
|----|------|------|
| `storage_mounts` | `is_default INTEGER NOT NULL DEFAULT 0` | SQLite DEFAULT |
| `storage_mounts` | `is_default` 值域: 0 或 1（应用层保证，无 CHECK 约束） | 应用层 |

> 不添加 `CHECK (is_default IN (0,1))` 约束，因为 SQLite INTEGER 列天然接受 0/1，且应用层已保证仅写入 0 或 1。

---

## [ADDITIVE] 前端验证规则

| # | 规则 | 说明 |
|----|------|------|
| V-FE1 | MountCard: `is_default === true` → 删除按钮不渲染 | UI 层防护 |
| V-FE2 | MountCard: `is_default === true` → 显示「默认」badge | 视觉标识 |
| V-FE3 | MountCard: `is_default === false` → 删除按钮正常渲染 | 保持原有行为 |
| V-FE4 | MountList: 不排序/不特殊处理 is_default 记录 | 挂载点列表按原有排序逻辑展示 |
| V-FE5 | CreateMountForm: 不暴露 is_default 选项 | 用户不可手动创建默认挂载点 |

---

## [ADDITIVE] init_default_mount 验证规则

| # | 规则 | 错误处理 |
|----|------|----------|
| V-IM1 | `DEFAULT_ASSETS_DIR` 为空字符串 → 视为未设置 | 跳过，不创建 |
| V-IM2 | `DEFAULT_ASSETS_DIR` 路径在文件系统中不存在 | `warn!` 日志 → 跳过 |
| V-IM3 | `DEFAULT_ASSETS_DIR` 路径不是目录（是文件） | `warn!` 日志 → 跳过 |
| V-IM4 | base_path 重复检测（与已有挂载点 base_path 相同） | `info!` 日志 "默认挂载点已存在，跳过创建" |
| V-IM5 | 数据库写入失败 | `error!` 日志 → 不阻止启动 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | [ADDITIVE] 初始版本 — 删除保护 V-MD4/V-MD5 + is_default 不可修改 V-M10/V-MU5 + 前端验证 V-FE1~V-FE5 + init 验证 V-IM1~V-IM5 |
