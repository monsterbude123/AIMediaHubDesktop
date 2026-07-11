# Validation Rules Patch: 03-default-asset-mount

> **⚠️ 本文件已重构为指针引用（2026-07-10 doc-updater ADDITIVE 修缮）**
>
> 03-default-asset-mount 的所有验证规则（V-M10 / V-MU5 / V-MD4-V-MD5 / V-FE1-V-FE5 / V-IM1-V-IM5 / is_default 列约束）已**全部整合**到 02-asset-management 的主契约文档中。本文件仅保留指针引用以确保历史索引可追溯。

---

## 指针引用

| 03 增量内容 | 已整合至 | 章节 |
|------------|----------|------|
| V-M10: CreateMountRequest 忽略请求体 is_default | [02/contracts/validation.md](../../02-asset-management/contracts/validation.md) | §2.1 CreateMountRequest |
| V-MU5: UpdateMountRequest 忽略请求体 is_default | [02/contracts/validation.md](../../02-asset-management/contracts/validation.md) | §2.2 UpdateMountRequest |
| V-MD4: 删除挂载点 is_default 403 保护 | [02/contracts/validation.md](../../02-asset-management/contracts/validation.md) | §2.3 删除挂载点 |
| V-MD5: V-MD4 检查先于 V-MD1（性能优化） | [02/contracts/validation.md](../../02-asset-management/contracts/validation.md) | §2.3 删除挂载点 |
| 删除流程伪代码（执行顺序） | [02/contracts/validation.md](../../02-asset-management/contracts/validation.md) | §2.3 删除挂载点 流程图 |
| `storage_mounts.is_default INTEGER NOT NULL DEFAULT 0` | [02/contracts/validation.md](../../02-asset-management/contracts/validation.md) | §10 数据库级约束 |
| V-FE1~V-FE5: 前端验证规则（MountCard 隐藏删除按钮 / badge） | [02/contracts/validation.md](../../02-asset-management/contracts/validation.md) | §10.1 [ADDITIVE 03] 前端验证规则 |
| V-IM1~V-IM5: init_default_mount 验证规则 | [02/contracts/validation.md](../../02-asset-management/contracts/validation.md) | §10.2 [ADDITIVE 03] init_default_mount 验证规则 |

---

## 治理说明

**原状态**（2026-07-06 初始版本）：
- 本文件与 02-asset-management/contracts/validation.md 存在验证规则重复
- 02 主契约缺少 is_default 相关验证规则
- 03 与 02 阅读时需交叉对照，文档冗余度高

**ADDITIVE 修缮后**（2026-07-10）：
- ✅ 02 主契约已包含全部 03 增量内容（V-M10 / V-MU5 / V-MD4-V-MD5 / V-FE1-V-FE5 / V-IM1-V-IM5 / is_default 列约束）
- ✅ 本文件仅保留指针引用
- ✅ 验证规则定义不再重复，文档冗余消除
- ✅ 02 主契约为唯一权威来源，03 引用 02

---

## 历史变更记录（保留）

| 日期 | 变更 |
|------|------|
| 2026-07-06 | [ADDITIVE] 初始版本 — 删除保护 V-MD4/V-MD5 + is_default 不可修改 V-M10/V-MU5 + 前端验证 V-FE1~V-FE5 + init 验证 V-IM1~V-IM5 |
| 2026-07-10 | **[doc-updater ADDITIVE 修缮]**: 内容已整合至 02 主契约；本文件重构为指针引用 |
