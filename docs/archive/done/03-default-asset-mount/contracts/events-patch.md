# Event Contracts Patch: 03-default-asset-mount

> **⚠️ 本文件已重构为指针引用（2026-07-10 doc-updater ADDITIVE 修缮）**
>
> 03-default-asset-mount 的事件复用说明（init_default_mount 复用 mount:created/mount:updated + 前端消费示例）已**全部整合**到 02-asset-management 的主契约文档中。本文件仅保留指针引用以确保历史索引可追溯。

---

## 指针引用

| 03 增量内容 | 已整合至 | 章节 |
|------------|----------|------|
| `mount:created` payload 追加 `is_default` 字段 | [02/contracts/events.md](../../02-asset-management/contracts/events.md) | §4.1 `mount:created` |
| `init_default_mount()` 创建默认挂载点复用 `mount:created` | [02/contracts/events.md](../../02-asset-management/contracts/events.md) | §9 [ADDITIVE 03] 03-default-asset-mount 事件复用说明 |
| 默认挂载点编辑复用 `mount:updated` | [02/contracts/events.md](../../02-asset-management/contracts/events.md) | §9 [ADDITIVE 03] 03-default-asset-mount 事件复用说明 |
| 403 阻止删除无事件 | [02/contracts/events.md](../../02-asset-management/contracts/events.md) | §9 [ADDITIVE 03] 03-default-asset-mount 事件复用说明 |
| 前端 MountCard 消费 is_default → 渲染 badge + 隐藏删除按钮 | [02/contracts/events.md](../../02-asset-management/contracts/events.md) | §4.1 Subscribers + §9 前端事件消费说明 |
| SSE 端点不变说明 | [02/contracts/events.md](../../02-asset-management/contracts/events.md) | §9 SSE 事件 |

---

## 治理说明

**原状态**（2026-07-06 初始版本）：
- 本文件与 02-asset-management/contracts/events.md 存在事件复用声明重复
- 02 主契约缺少 is_default 在 mount:created payload 中的具体说明
- 03 与 02 阅读时需交叉对照，文档冗余度高

**ADDITIVE 修缮后**（2026-07-10）：
- ✅ 02 主契约已包含全部 03 增量内容（§4.1 is_default 字段 + §9 事件复用说明）
- ✅ 本文件仅保留指针引用
- ✅ 事件定义不再重复，文档冗余消除
- ✅ 02 主契约为唯一权威来源，03 引用 02

---

## 历史变更记录（保留）

| 日期 | 变更 |
|------|------|
| 2026-07-06 | [ADDITIVE] 初始版本 — 声明无新事件类型，复用 mount:created/mount:updated |
| 2026-07-10 | **[doc-updater ADDITIVE 修缮]**: 内容已整合至 02 主契约；本文件重构为指针引用 |
