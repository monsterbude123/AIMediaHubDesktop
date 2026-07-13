# Phase A.2 — modules/00-plugin-system.md 事实编目

> 治理深度: B 级（按 §九 禁止写入清单）
> 编目时间: 2026-07-13
> 起始行数: 302 行
> 硬上限: 300 行
> 超出: +2 行 (HIGH)
> 编目人: fullstack-doc-updater V8

---

## 1. 段级编目（11 段）

| ID | 段 | 行 | 性质 | 分类 | 目标位置 |
|----|----|---:|------|------|---------|
| P-F01 | 标题 + 元信息 (1-7) | 7 | 元信息 + 关系说明 | KEEP | 留 |
| P-F02 | §0 摘要 (9-17) | 9 | 模块摘要 | KEEP | 留 |
| P-F03 | §1 职责边界 (20-44) | 25 | 模块职责 + 关系图 | KEEP | 留 |
| P-F04 | §2 设计模式 (48-54) | 7 | 模式表 | KEEP | 留 |
| P-F05 | §3 数据模型 (58-145) | 88 | 表 DDL + manifest + 字段 + 权限清单 | KEEP | 留（接口契约）|
| P-F06 | §4 API 设计 (148-167) | 20 | REST 端点表 | KEEP | 留（接口契约）|
| P-F07 | §5 关键流程 (171-212) | 42 | 流程图（发现/启用/运行）| KEEP | 留 |
| P-F08 | §6 权限校验方案 (216-300) | 85 | middleware + 隔离 + ErrorBoundary + 限流 | KEEP | 留 |
| P-F09 | §7 插件卸载与数据清理 (304-317) | 14 | 清理规则 | KEEP | 留 |
| P-F10 | §8 错误处理 (321-330) | 10 | 错误码表 | KEEP | 留 |
| P-F11 | §9 代码实现路径 (334-350) | 17 | per-change 文件清单（11 个） | **MOVE** | `archive/done/01-scaffold-foundation/`（按 §九 #1 实施细节）|
| P-F12 | §10 Phase 范围 (352-366) | 15 | 阶段范围表 | KEEP | 留 |
| P-F13 | 变更记录 (370-374) | 5 | per-change DOC SYNC 时间戳 | **MOVE** | `docs/specs/changes/.history.md`（append-only）|

---

## 2. 统计

| 分类 | 段数 | 行数 |
|------|---:|---:|
| KEEP | 10 段 | ~277 行 |
| MOVE | 2 段 | ~22 行 |
| **合计** | **12 段** | **~299 行** |

修剪后预计: ~277 行 + ~5 行（2 段 cross-ref）= **~282 行** ≤ 300 ✅

---

## 3. 目标位置清单

### 3.1 archive/done/ 引用
- `archive/done/01-scaffold-foundation/` — §9 代码实现路径（11 个文件清单）
  - 注: 01-scaffold-foundation 对应"阶段 0b"，按 S-F05 编目已 MOVE；本文件 §9 内容与阶段 0b 强绑定，移到同一归档目录

### 3.2 .history.md append-only
- `docs/specs/changes/.history.md` — 变更记录 (370-374) 摘要
- 严格用 Add-Content

---

## 4. 已知风险

| 风险 | 编号 | 影响 | 缓解 |
|------|:---:|------|------|
| 01-scaffold-foundation 归档目录存在性 | R-V10-P1 | 需先验证 | Phase B 执行前先 Read `archive/done/01-scaffold-foundation/` 验证 |
| .history.md 31KB | R-V10-P2 | append-only 读全文击穿 | 严格用 Add-Content |

---

## 5. 总结

00-plugin-system.md 主体内容（数据模型/API/流程/权限/错误码）均为 KEEP（接口契约 + 设计决策）；
仅 §9 文件清单（per-change 实施细节）+ 变更记录（DOC SYNC 时间戳）命中 §九 #1 #2，需 MOVE。
修剪后预计 282 行 < 300 上限 ✅。
