# Phase A.1 — scaffold-roadmap.md 事实编目

> 治理深度: B 级（按 §九 禁止写入清单）
> 编目时间: 2026-07-13
> 起始行数: 364 行（31.8KB）
> 硬上限: 350 行
> 超出: +14 行 (HIGH)
> 编目人: fullstack-doc-updater V8

---

## 1. 段级编目（17 段）

| ID | 段 | 行 | 性质 | 分类 | 目标位置 |
|----|----|---:|------|------|---------|
| S-F01 | 标题 + 同步状态 (1-6) | 6 | 元信息 | KEEP | 留（精简同步状态） |
| S-F02 | §0 依赖清单 — Cargo.toml (10-79) | 70 | 实施记录（事实源=Cargo.toml） | **MOVE** | `docs/historical/scaffold-bootstrap.md`（新建），源文档留 1 行指向链接 |
| S-F03 | §0.x React 前端依赖 (81-104) | 24 | 实施记录（事实源=package.json） | **MOVE** | 同上 |
| S-F04 | §1 新仓库初始化 (108-126) | 19 | 实施记录（已落地为脚本） | **MOVE** | `docs/historical/scaffold-bootstrap.md` |
| S-F05 | §2 阶段 0a/0b/0c 实施产出 (134-139) | 6 | 变更记录 | **MOVE** | `archive/done/00-base-prepare/`, `01-scaffold-foundation/`, `07-diagnostic-feedback/`（实际 change 目录需查证，按 §九 #2） |
| S-F06 | §2 阶段 0.1 任务表 (141-152) | 12 | per-change 任务清单 | **MOVE** | 同上 |
| S-F07 | §2 阶段 0.2 任务表 (154-161) | 8 | per-change 任务清单 | **MOVE** | 同上 |
| S-F08 | §2 阶段 0.3 任务表 (163-169) | 7 | per-change 任务清单 | **MOVE** | 同上 |
| S-F09 | §2 阶段 0.4 任务表 (171-180) | 10 | per-change 任务清单 | **MOVE** | `archive/done/07-diagnostic-feedback/` |
| S-F10 | §2 阶段 1 资产 实施产出 (184-189) | 6 | 变更记录 + 测试数 | **MOVE** | `archive/done/02-asset-management/` |
| S-F11 | §2 阶段 1 任务表 (191-203) | 13 | per-change 任务清单 + 状态 | **MOVE** | `archive/done/02-asset-management/tasks.md` |
| S-F12 | §2 阶段 1a 实施产出 (205-209) | 5 | 变更记录 + Review 评分 | **MOVE** | `archive/done/03-default-asset-mount/` |
| S-F13 | §2 阶段 1a 任务表 + 关键决策 (211-222) | 12 | per-change 任务 + 决策摘要 | **MOVE** | `archive/done/03-default-asset-mount/tasks.md` |
| S-F14 | §2 阶段 1b Workbench 实施产出 (224-231) | 8 | 变更记录 + 测试数 | **MOVE** | `archive/done/10-app-shell/.state-card.md` |
| S-F15 | §2 阶段 1b 任务表 1b.1-1b.14 (233-248) | 16 | per-change 任务 + 状态 | **MOVE** | `archive/done/10-app-shell/tasks.md` |
| S-F16 | §2 阶段 1b.13 C14 详细 (250-256) | 7 | 中间版本设计/实施细节 | **MOVE** | `archive/done/10-app-shell/`（已存在 acceptance-scorecard-C14-2026-07-07.md） |
| S-F17 | §2 阶段 1b.14 C15 详细 (258-285) | 28 | 中间版本设计/实施细节 | **MOVE** | `archive/done/10-app-shell/`（已存在 acceptance-scorecard-C15-2026-07-09.md） |
| S-F18 | §2 阶段 1b 关键决策段 (287) | 1 | 决策摘要（已 KEEP 入 MOD 5 Store 隔离） | **MOVE** | `archive/done/10-app-shell/design.md` |
| S-F19 | §2 阶段 1c Plan 产出 (289-294) | 6 | 决策摘要 + 依赖说明 | **KEEP** | 留（未实施细节保留为 KEEP） |
| S-F20 | §2 阶段 1c 任务表 (296-304) | 9 | 待实施任务 | **KEEP** | 留（未实施=状态标记保留） |
| S-F21 | §2 阶段 1c 关键决策 (306) | 1 | 决策摘要 | **KEEP** | 留 |
| S-F22 | §2 阶段 2 任务表 (308-319) | 12 | 待实施任务 | **KEEP** | 留（未实施） |
| S-F23 | §2 阶段 2 注释 (320) | 1 | 决策（仅实现 OpenAICompatibleClient） | **KEEP** | 留 |
| S-F24 | §2 阶段 3 任务表 (322-334) | 13 | 待实施任务 | **KEEP** | 留（未实施） |
| S-F25 | §2 阶段 4 任务表 (336-344) | 9 | 待实施任务 | **KEEP** | 留（未实施） |
| S-F26 | §2 阶段 5 任务表 (346-355) | 10 | 待实施任务 | **KEEP** | 留（未实施） |
| S-F27 | §3 开发环境启动 (359-381) | 23 | 实施命令 | **MOVE** | 移到 `docs/historical/scaffold-bootstrap.md` |
| S-F28 | §4.1 Rust→浏览器桥接 (385-405) | 21 | 关键技术原理 | **KEEP** | 留（跨阶段核心原理） |
| S-F29 | §4.2 插件编译加载 (407-413) | 7 | 关键技术原理 + 边界说明 | **KEEP** | 留 |
| S-F30 | §4.3 启动恢复策略 (415-427) | 13 | 关键技术原理 | **KEEP** | 留 |
| S-F31 | §4.4 api-client 统一方案 (429-433) | 5 | 关键技术原理 | **KEEP** | 留 |
| S-F32 | 变更记录 (437-457) | 21 | per-change DOC SYNC 时间戳 | **MOVE** | `docs/specs/changes/.history.md`（append-only） |

---

## 2. 统计

| 分类 | 段数 | 行数 |
|------|---:|---:|
| KEEP | 13 段 | ~96 行 |
| MOVE | 19 段 | ~268 行 |
| **合计** | **32 段** | **~364 行** |

修剪后预计: ~96 行 + ~10 行（5 段 cross-ref）+ 元信息 = **~110 行** ≤ 350 ✅

---

## 3. 目标位置清单（待 Phase B 执行）

### 3.1 archive/done/ 引用（按段归属）
- `archive/done/00-base-prepare/` — §0a 实施产出
- `archive/done/01-scaffold-foundation/` — §0b 实施产出
- `archive/done/07-diagnostic-feedback/` — §0c + §0.4 实施产出
- `archive/done/02-asset-management/` — §1 实施产出 + 任务表
- `archive/done/03-default-asset-mount/` — §1a 实施产出 + 任务表
- `archive/done/10-app-shell/` — §1b 实施产出 + 任务表 + C14/C15 细节
- `archive/done/10-app-shell/design.md` — §1b 关键决策（5 Store 隔离）

### 3.2 docs/historical/ 引用
- `docs/historical/scaffold-bootstrap.md`（**待新建**）— 收集 §0 依赖 + §1 init + §3 启动命令
  - 注: 本任务**不创建新文件**，仅在 scaffold-roadmap.md 留 cross-ref 指向
  - **R-V10-S1 finding**: scaffold-bootstrap.md 实际不存在 → cross-ref 留 placeholder，等主上下文后续治理

### 3.3 .history.md append-only（§十二）
- `docs/specs/changes/.history.md` — 变更记录 (437-457) 摘要（≤ 50 行/段）
- 用 Add-Content，不读全文（31KB 击穿风险）

---

## 4. 已知风险

| 风险 | 编号 | 影响 | 缓解 |
|------|:---:|------|------|
| scaffold-bootstrap.md 不存在 | R-V10-S1 | cross-ref 死链 | 在编目表标注；Phase B 暂不新建文件，留 placeholder |
| archive/done/ 目录部分需校验 | R-V10-S2 | cross-ref 路径可能不准 | Phase B 执行前先验证存在性 |
| .history.md append-only | R-V10-S3 | 31KB 大文件 | 严格用 Add-Content，禁止读全文 |

---

## 5. 总结

KEEP 段以**未实施任务**（阶段 1c/2/3/4/5）和**关键技术原理**（§4.1-§4.4）为主；
MOVE 段以**已实施变更记录**（阶段 0/1/1a/1b）和**实施命令**（§0/§1/§3）为主。
符合 §九 B 级治理要求。
