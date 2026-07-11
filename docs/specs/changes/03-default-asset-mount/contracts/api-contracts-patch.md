# API Contracts Patch: 03-default-asset-mount

> **⚠️ 本文件已重构为指针引用（2026-07-10 doc-updater ADDITIVE 修缮）**
>
> 03-default-asset-mount 的 is_default API 行为（403 保护、init_default_mount 行为契约、contract test 骨架）已**全部整合**到 02-asset-management 的主契约文档中。本文件仅保留指针引用以确保历史索引可追溯。

---

## 指针引用

| 03 增量内容 | 已整合至 | 章节 |
|------------|----------|------|
| §3.1 POST 创建响应追加 `is_default: false` 字段 + 错误场景忽略 | [02/contracts/api-contracts.md](../../02-asset-management/contracts/api-contracts.md) | §3.1 POST /api/v1/storage-mounts |
| §3.2 GET 列表响应追加 is_default 字段（含默认挂载点示例） | [02/contracts/api-contracts.md](../../02-asset-management/contracts/api-contracts.md) | §3.2 GET /api/v1/storage-mounts |
| §3.3 GET 详情响应追加 is_default 字段 | [02/contracts/api-contracts.md](../../02-asset-management/contracts/api-contracts.md) | §3.3 GET /api/v1/storage-mounts/:id |
| §3.4 PUT 忽略请求体 is_default + 响应追加 is_default + 默认挂载点允许编辑 | [02/contracts/api-contracts.md](../../02-asset-management/contracts/api-contracts.md) | §3.4 PUT /api/v1/storage-mounts/:id |
| §3.5 DELETE 403 保护（is_default=1 禁止删除） | [02/contracts/api-contracts.md](../../02-asset-management/contracts/api-contracts.md) | §3.5 DELETE /api/v1/storage-mounts/:id |
| §3.9 init_default_mount() 行为契约 + 决策表 + 幂等保证 | [02/contracts/api-contracts.md](../../02-asset-management/contracts/api-contracts.md) | §3.9 init_default_mount() 内部行为 |
| 6 个 contract test 骨架（is_default 相关） | [02/contracts/api-contracts.md](../../02-asset-management/contracts/api-contracts.md) | §5.3 Storage Mount API Contract Tests 末尾 |
| §6 spec 覆盖表 5 条 ADDITIVE 03 BDD 场景 | [02/contracts/api-contracts.md](../../02-asset-management/contracts/api-contracts.md) | §6 与 spec 的覆盖验证 |

---

## 治理说明

**原状态**（2026-07-06 初始版本）：
- 本文件与 02-asset-management/contracts/api-contracts.md 存在 endpoint 行为重复
- 02 主契约缺少 is_default 在 POST/GET/PUT/DELETE 各端点的具体行为说明
- 03 与 02 阅读时需交叉对照，文档冗余度高

**ADDITIVE 修缮后**（2026-07-10）：
- ✅ 02 主契约已包含全部 03 增量内容（§3.1-§3.5, §3.9, §5.3 contract tests, §6 BDD 覆盖）
- ✅ 本文件仅保留指针引用
- ✅ 端点行为定义不再重复，文档冗余消除
- ✅ 02 主契约为唯一权威来源，03 引用 02

---

## 历史变更记录（保留）

| 日期 | 变更 |
|------|------|
| 2026-07-06 | [ADDITIVE] 初始版本 — StorageMountDetail 追加 is_default + DELETE 403 保护 + init_default_mount 行为契约 + 10 个 contract test 骨架 |
| 2026-07-10 | **[doc-updater ADDITIVE 修缮]**: 内容已整合至 02 主契约；本文件重构为指针引用 |
