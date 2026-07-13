# Phase A.6 — modules/09-model-management.md 事实编目

> 治理深度: B 级（按 §九 禁止写入清单）
> 编目时间: 2026-07-13
> 起始行数: 314 行
> 硬上限: 300 行
> 超出: +14 行 (HIGH 5%)
> 编目人: fullstack-doc-updater V8

---

## 1. 段级编目（12 段）

| ID | 段 | 行 | 性质 | 分类 | 目标位置 |
|----|----|---:|------|------|---------|
| M9-F01 | 标题 + 元信息 (1-18) | 18 | 元信息 + Workbench 接入 | KEEP | 留 |
| M9-F02 | §1 职责边界 (21-44) | 24 | 做什么 + 不做什么 | KEEP | 留 |
| M9-F03 | §2 设计模式 (47-59) | 13 | 8 模式 | KEEP | 留 |
| M9-F04 | §3.1 核心表 (66-131) | 66 | 8 张表 DDL 概要 | KEEP | 留（接口契约）|
| M9-F05 | §3.2 复用表 (133-138) | 6 | 3 张复用表 | KEEP | 留（接口契约）|
| M9-F06 | §4.1 模型 CRUD (147-154) | 8 | 5 端点 | KEEP | 留（接口契约）|
| M9-F07 | §4.2 扫描 (157-162) | 6 | 3 端点 | KEEP | 留（接口契约）|
| M9-F08 | §4.3 子资源 CRUD (165-174) | 10 | 6 端点 | KEEP | 留（接口契约）|
| M9-F09 | §4.4 推荐 (177-182) | 6 | 3 端点 | KEEP | 留（接口契约）|
| M9-F10 | §4.5 归档 (185-192) | 8 | 5 端点 | KEEP | 留（接口契约）|
| M9-F11 | §4.6 生态下载 (195-200) | 6 | 3 端点 | KEEP | 留（接口契约）|
| M9-F12 | §5.1 Rust 后端目录 (206-255) | 50 | 8 struct + 10 service + 13 handler + 1 migration + 1 test | **MOVE** | `archive/done/09-model-management/`（§九 #1 per-change 实施清单）|
| M9-F13 | §5.2 React 前端目录 (257-294) | 38 | 12 UI + 7 hook + 1 store + 2 shared 修改 | **MOVE** | 同上 |
| M9-F14 | §6 Capabilities 概览 (298-309) | 12 | 7 capability × 35 task | KEEP | 留 |
| M9-F15 | §7 架构决策 (313-324) | 12 | 8 决策 + Ponytail | KEEP | 留（设计决策）|
| M9-F16 | §8 模块间依赖关系 (328-353) | 26 | 6 模块依赖图 | KEEP | 留（架构关系）|
| M9-F17 | §9 变更目录 (357-367) | 11 | 6 个 change 工件链接 | KEEP | 留 |
| M9-F18 | 变更记录 (371-373) | 3 | per-change DOC SYNC 时间戳 | **MOVE** | `docs/specs/changes/.history.md`（append-only）|

---

## 2. 统计

| 分类 | 段数 | 行数 |
|------|---:|---:|
| KEEP | 14 段 | ~223 行 |
| MOVE | 3 段 | ~91 行 |
| **合计** | **17 段** | **~314 行** |

实际文件行数 314；修剪后预计 **~223 行** + ~2 行（2 段 cross-ref）= **~225 行** ≤ 300 ✅

---

## 3. 目标位置清单

### 3.1 archive/done/ 引用
- `archive/done/09-model-management/` — §5.1 Rust 后端目录（50 行）+ §5.2 React 前端目录（38 行）
  - 09-model-management change 目录在 `docs/specs/changes/09-model-management/`，**archive/done/ 版本待 Implement 完成后落地**
  - **R-V10-M1 finding**: 09 archive/done/ 尚未建 → cross-ref 留 placeholder，等主上下文后续治理

### 3.2 .history.md append-only
- `docs/specs/changes/.history.md` — 变更记录 (371-373) 摘要
- 严格用 Add-Content

---

## 4. 已知风险

| 风险 | 编号 | 影响 | 缓解 |
|------|:---:|------|------|
| 09 archive/done/ 不存在 | R-V10-M1 | cross-ref 死链 | 留 placeholder；本轮不外移文件清单，改为精简保留路径说明 |

---

## 5. 总结

09-model-management.md 主体内容（数据模型 8 表 + API 18 端点 + Capabilities 7 维度 + 8 架构决策 + 6 模块依赖图）均为 KEEP（接口契约 + 设计决策）；
仅 §5 目录结构（88 行 per-change 实施清单）+ 变更记录（3 行）命中 §九 #1 #2，需 MOVE。
修剪后预计 225 行 < 300 上限 ✅。
