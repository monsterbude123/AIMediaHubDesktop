# Phase A.3 — modules/01-asset-management.md 事实编目

> 治理深度: B 级（按 §九 禁止写入清单）
> 编目时间: 2026-07-13
> 起始行数: 402 行
> 硬上限: 300 行
> 超出: +102 行 (HIGH 34%)
> 编目人: fullstack-doc-updater V8

---

## 1. 段级编目（13 段）

| ID | 段 | 行 | 性质 | 分类 | 目标位置 |
|----|----|---:|------|------|---------|
| A-F01 | 标题 + 元信息 (1-19) | 19 | 元信息 + DOC SYNC 摘要 | KEEP | 留 |
| A-F02 | §1 职责边界 (22-37) | 16 | 模块职责 | KEEP | 留 |
| A-F03 | §2 设计模式 (41-48) | 8 | 模式表 | KEEP | 留 |
| A-F04 | §3.1 核心表 (56-84) | 29 | 3 张核心表字段 | KEEP | 留（接口契约）|
| A-F05 | §3.2 Rust 领域模型 (86-142) | 57 | AssetRow/AssetDetail/AigcMetaSummary/StorageMountRow/ScanEvent 字段 | **MOVE** | `archive/done/02-asset-management/`（§九 #4 实现细节：具体字段表）|
| A-F06 | §4 Storage Trait (146-188) | 43 | Storage trait + 实现清单 | KEEP | 留（接口契约）|
| A-F07 | §5.1-5.2 元数据提取器 (192-218) | 27 | 注册表 + 提取器矩阵 | KEEP | 留 |
| A-F08 | §5.3 PNG AIGC 元数据提取逻辑 (220-230) | 11 | PNG chunk 解析算法 | **MOVE** | `archive/done/02-asset-management/`（§九 #4 实现细节）|
| A-F09 | §6 API 设计 (234-272) | 39 | 11 个端点表 | KEEP | 留（接口契约）|
| A-F10 | §7.1 扫描流程 (276-301) | 26 | 9 步扫描流程 | KEEP | 留 |
| A-F11 | §7.2 缩略图生成与清理 (303-317) | 15 | 缩略图生成算法 + 清理策略 | **MOVE** | `archive/done/02-asset-management/`（§九 #4 实现细节）|
| A-F12 | §8 错误处理 (321-333) | 13 | 9 个错误码 | KEEP | 留（接口契约）|
| A-F13 | §9 交互事件 (337-345) | 9 | ScanEvent 变体 + SSE event 名 | KEEP | 留（接口契约）|
| A-F14 | §10 前端组件与状态管理 (349-383) | 35 | 18 组件 + 6 共享模块 | **MOVE** | `archive/done/02-asset-management/`（§九 #1 per-change 实施清单）|
| A-F15 | v4.1 增量 UI/UX 修复 (387-417) | 31 | 6 修复 + 6 文件 + 测试覆盖 | **MOVE** | `archive/done/02-asset-management/`（§九 #1 #2 实施记录）|
| A-F16 | §11 Phase 范围 (421-435) | 15 | 11 功能 × Phase | KEEP | 留 |
| A-F17 | §12 原型与嵌入标准 (439-501) | 63 | 嵌入位置 + 框架约束 + 原型清单 + 关联 spec + 响应式 | KEEP | 留（架构级）|
| A-F18 | 变更记录 (505-514) | 10 | per-change DOC SYNC 时间戳 | **MOVE** | `docs/specs/changes/.history.md`（append-only）|

---

## 2. 统计

| 分类 | 段数 | 行数 |
|------|---:|---:|
| KEEP | 11 段 | ~265 行 |
| MOVE | 7 段 | ~169 行 |
| **合计** | **18 段** | **~434 行**（含段间空行/分隔） |

实际文件行数 402；修剪后预计 **~233 行** + ~6 行（6 段 cross-ref）= **~239 行** ≤ 300 ✅

---

## 3. 目标位置清单

### 3.1 archive/done/ 引用
- `archive/done/02-asset-management/` 接收：
  - §3.2 Rust 领域模型字段（57 行）
  - §5.3 PNG AIGC 解析算法（11 行）
  - §7.2 缩略图生成与清理（15 行）
  - §10 前端组件清单（35 行）
  - v4.1 增量修复（31 行）
- 02-asset-management 归档目录已存在（验收卡 + tasks.md + design.md），符合 §十二 append-only

### 3.2 .history.md append-only
- `docs/specs/changes/.history.md` — 变更记录 (505-514) 摘要（≤ 50 行）
- 严格用 Add-Content

---

## 4. 已知风险

| 风险 | 编号 | 影响 | 缓解 |
|------|:---:|------|------|
| §3.2 Rust 领域模型代码结构外移 | R-V10-A1 | 跨模块引用断裂 | KEEP §3.1 核心表字段 + cross-ref "完整 DTO 见 archive/done/02-asset-management/specs/c*/spec.md §X" |
| §7.1 扫描流程与 §7.2 缩略图分离 | R-V10-A2 | 流程不连贯 | §7.1 内部加 1 行 "缩略图算法见 archive/done/02-asset-management/specs/c4-thumbnail/spec.md" |
| §5.3 PNG 解析算法外移 | R-V10-A3 | 提取器矩阵引用不完整 | §5.2 矩阵保留；§5.3 整段外移 |

---

## 5. 总结

01-asset-management.md 内容密集、价值高；
- **KEEP** 数据模型核心表 + API + 关键流程 + 错误码 + 交互事件 + 嵌入标准（接口契约）
- **MOVE** Rust 领域模型字段细节 + PNG 解析算法 + 缩略图生成细节 + 前端组件清单 + 增量实施记录 + 变更记录（实现细节）
修剪后预计 239 行 < 300 上限 ✅。
