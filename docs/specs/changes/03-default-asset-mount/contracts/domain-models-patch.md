# Domain Models Patch: 03-default-asset-mount

> **⚠️ 本文件已重构为指针引用（2026-07-10 doc-updater ADDITIVE 修缮）**
>
> 03-default-asset-mount 的 `is_default` 字段 + `DEFAULT_ASSETS_DIR` 配置项已**全部整合**到 02-asset-management 的主契约文档中。本文件仅保留指针引用以确保历史索引可追溯。

---

## 指针引用

| 03 增量内容 | 已整合至 | 章节 |
|------------|----------|------|
| StorageMount `is_default` 字段定义 | [02/contracts/domain-models.md](../../02-asset-management/contracts/domain-models.md) | §4.1 字段定义表 + §4.2 Rust 类型 + §4.3 前端类型 |
| `StorageMountRow` / `StorageMountDetail` 追加 is_default | [02/contracts/domain-models.md](../../02-asset-management/contracts/domain-models.md) | §4.2 Rust 类型定义 |
| `CreateMountRequest` / `UpdateMountRequest` 标注 is_default 不可 API 修改 | [02/contracts/domain-models.md](../../02-asset-management/contracts/domain-models.md) | §4.2 Rust 类型定义 + §4.3 前端类型 |
| `DEFAULT_ASSETS_DIR` 配置项 | [02/contracts/domain-models.md](../../02-asset-management/contracts/domain-models.md) | §4.5 DEFAULT_ASSETS_DIR 配置项 |
| §11 约束速查 is_default / DEFAULT_ASSETS_DIR 4 条 | [02/contracts/domain-models.md](../../02-asset-management/contracts/domain-models.md) | §11 约束速查表 |

---

## 治理说明

**原状态**（2026-07-06 初始版本）：
- 本文件与 02-asset-management/contracts/domain-models.md 存在字段定义重复
- 02 主契约缺少 `is_default` 字段与 DEFAULT_ASSETS_DIR 配置
- 03 与 02 阅读时需交叉对照，文档冗余度高

**ADDITIVE 修缮后**（2026-07-10）：
- ✅ 02 主契约已包含全部 03 增量内容
- ✅ 本文件仅保留指针引用
- ✅ 字段定义不再重复，文档冗余消除
- ✅ 02 主契约为唯一权威来源，03 引用 02

---

## 历史变更记录（保留）

| 日期 | 变更 |
|------|------|
| 2026-07-06 | [ADDITIVE] 初始版本 — StorageMount 模型 is_default 字段 + DEFAULT_ASSETS_DIR 配置项 |
| 2026-07-10 | **[doc-updater ADDITIVE 修缮]**: 内容已整合至 02 主契约；本文件重构为指针引用 |
