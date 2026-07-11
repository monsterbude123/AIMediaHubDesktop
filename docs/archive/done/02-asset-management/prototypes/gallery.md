# Prototype: Gallery（指针引用 — 已废弃）

> **文件状态**: 本文件原为 Gallery 资产画廊 v3 原型（已废弃）。v1/v2 的 Sidebar+TopBar 三栏设计与 `10-app-shell/module-integration.md` 不兼容。
>
> **当前请使用 v4 原型集**: [`README.md`](./README.md) — 12 个 v4 原型 + UI-INTERACTION-TREE.md 完整索引

---

## v2 → v3 关键变化（保留作历史参考）

| v2 (旧) | v3 (新) |
|---------|---------|
| 模块自带 Sidebar (220px) | Workbench 框架提供 Sidebar (260px) |
| 模块自带 TopBar (搜索+标题) | ModuleToolbar 嵌入 WorkbenchArea 顶部 |
| 颜色硬编码 `slate-*` `green-*` | 主题令牌 `bg-card` `text-primary` |
| 独立页面思维 | 嵌入 Workbench 框架思维 |
| 文件夹树 / 类型筛选 / 标签云 全塞在一个 Sidebar | 拆为「资源」/「筛选」两个 SidebarTab |

---

## 关联 Spec

- [C5 Gallery + Browse](../specs/c5-gallery/spec.md)
- [C6 Lightbox + Detail](../specs/c6-lightbox/spec.md)
- [C8 Search & Filter](../specs/c8-search-filter/spec.md)

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本（v3 原型，已废弃） |
| 2026-07-10 | **[doc-updater ADDITIVE 修缮]**: 转为指针引用文件，整合至 4 个新原型 + C5/C6/C8 spec |
| 2026-07-10 | **[v4 索引升级]**: 进一步整合，指向 [`README.md`](./README.md) 完整 v4 原型集 |
