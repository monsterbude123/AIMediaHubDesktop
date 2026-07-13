# Phase A.7 — ARCHITECTURE.md 事实编目

> 治理深度: B 级（按 §九 禁止写入清单）
> 编目时间: 2026-07-13
> 起始行数: 1101 行
> 硬上限: 500 行
> 超出: +601 行 (🔴 CRITICAL 120%)
> 编目人: fullstack-doc-updater V8

---

## 1. 段级编目（22 段）

| ID | 段 | 行 | 性质 | 分类 | 目标位置 |
|----|----|---:|------|------|---------|
| AR-F01 | 标题 + 元信息 (1-6) | 6 | 元信息 + 核心理念 | KEEP | 留 |
| AR-F02 | V8 阶段对照 (9-47) | 39 | V7→V8 映射表 | KEEP | 留（治理框架）|
| AR-F03 | §0 设计哲学 (51-69) | 19 | Lobechat/Hermes/v3 对比 | KEEP | 留 |
| AR-F04 | §1 总体架构全景图 (72-136) | 65 | ASCII 全景图 | KEEP | 留 |
| AR-F05 | §1.1 后端模块实施状态 (138-355) | 218 | 12 子表（01/02/03/09/12/15/16/18/19 + BottomPanel 进度 + 前端共享） | **MOVE** | 各 change archive（per-change 实施记录）→ 留 1 行 cross-ref |
| AR-F06 | §2 Agent 层 (359-491) | 133 | 2 级架构 + 融合 + 通信 + 决策 + Agent 清单 | KEEP | 留（核心架构）|
| AR-F07 | §3 简介 (493-500) | 8 | UI 布局介绍 | KEEP | 留 |
| AR-F08 | §3.0 当前实施状态 (501-537) | 37 | 00-base-prepare + AppShell + 设计 Token | **MOVE** | `.history.md`（per-change 实施状态）|
| AR-F09 | §3.0a Workbench App Shell (539-651) | 113 | 10-app-shell ASCII + 7 区域 + 4 Store + ModuleDef + 组件树 | **MOVE** | `archive/done/10-app-shell/` |
| AR-F10 | §3.0b AppConfig 中心 (653-744) | 92 | SystemSettingsPage + useAppConfigStore + ModuleConfigContribution 协议 | **MOVE** | `archive/done/10-app-shell/` |
| AR-F11 | §3.0c C14 DnD 体验 vscode 化 (746-801) | 56 | 5 子段（DropOverlay / 阈值 / SplitPreview / DragGhost / 数据流） | **MOVE** | `archive/done/10-app-shell/` |
| AR-F12 | §3.0d C15 Workbench 布局 4 回归 Bug 修复 (803-878) | 76 | 4 子段（TabPane per-leaf / SplitResizeHandle / 嵌套 split / GlobalTabBarCondition） | **MOVE** | `archive/done/10-app-shell/` |
| AR-F13 | §3.1 七分区布局 ASCII (880-918) | 39 | ASCII 7 分区图 | KEEP | 留 |
| AR-F14 | §3.2 七分区对照表 (920-930) | 11 | 7 分区 × 4 列 | KEEP | 留 |
| AR-F15 | §3.3 OKLCH 色彩 (932-960) | 29 | 设计 Token + CSS 变量 | KEEP | 留 |
| AR-F16 | §3.4 5 Store (962-1005) | 44 | 5 Store ASCII + 表格 + DOM 缓存策略 | KEEP | 留（已注 6 Store 实际）|
| AR-F17 | §3.5 关键决策 (1007-1014) | 8 | 3 决策 | KEEP | 留 |
| AR-F18 | §4.1 插件系统 (1017-1091) | 75 | 职责 + 3 设计模式 + 生命周期 ASCII + manifest 示例 + 隔离边界 | **MOVE 部分** | 精简为 30 行（职责 + 隔离边界）+ cross-ref `modules/00-plugin-system.md` |
| AR-F19 | §4.2 平台共享模块 (1093-1135) | 43 | @shared + tsconfig + 7 设计模式 | KEEP | 留 |
| AR-F20 | §4.3 核心模块概览 (1137-1156) | 20 | 13 模块索引 | KEEP | 留 |
| AR-F21 | §4.4 模块间依赖关系 (1157-1201) | 45 | 7 模块依赖 ASCII 图 | KEEP | 留 |
| AR-F22 | §4.5 跨模块通信方式 (1203-1222) | 20 | 14 通信方向表 | KEEP | 留 |
| AR-F23 | §4.6 架构级章节索引 (1223-1232) | 10 | 2 章节索引 | KEEP | 留 |
| AR-F24 | §5 设计模式映射表 (1234-1265) | 32 | 28 行模式映射 | KEEP | 留 |
| AR-F25 | §6 暂不包含的模块 (1267-1276) | 10 | 4 排除项 | KEEP | 留 |
| AR-F26 | 变更记录 (1278-1304) | 27 | per-change DOC SYNC 时间戳 | **MOVE** | `docs/specs/changes/.history.md`（append-only）|

---

## 2. 统计

| 分类 | 段数 | 行数 |
|------|---:|---:|
| KEEP | 18 段 | ~589 行 |
| MOVE（整段） | 6 段 | 619 行 |
| MOVE（精简） | 1 段 | 45 行 |
| **合计** | **26 段** | **~1304 行**（含段间空行/分隔） |

实际文件行数 1101；修剪后预计 **~514 行** + ~9 行（9 段 cross-ref）= **~523 行** ⚠️ 微超 23 行

---

## 3. 修剪策略（分 3 批执行）

### 3.1 批 1（MOVE §1.1 后端实施状态 218 行）
- §1.1 后端 12 子表 → 各 change archive
- 留 1 行 cross-ref + §1.1 标题
- 修剪后: 1101 - 218 + 1 = 884 行

### 3.2 批 2（MOVE §3.0 实施状态 37 行 + §3.0a/b/c/d 337 行 + 变更记录 27 行 = 401 行）
- §3.0 → .history.md
- §3.0a/b/c/d → archive/done/10-app-shell/
- 变更记录 → .history.md
- §3.0 简介 (8 行) 删除
- 修剪后: 884 - 401 - 8 = 475 行

### 3.3 批 3（MOVE §4.1 精简 45 行 + 收尾 8 行 cross-ref）
- §4.1 插件系统 (75 行) 压缩为 30 行（移除 ASCII 流程图 27 行 + manifest 示例 23 行 + 整合 → 30 行）
- 留 cross-ref
- 修剪后: 475 - 45 + 8 = 438 行 ≤ 500 ✅

---

## 4. 目标位置清单

### 4.1 archive/done/ 引用（§1.1 子表）
- `archive/done/01-scaffold-foundation/` — §1.1 子表 01（14 行）
- `archive/done/02-asset-management/` — §1.1 子表 02（14 行）
- `archive/done/03-default-asset-mount/` — §1.1 子表 03（14 行）
- `archive/done/09-model-management/` — §1.1 子表 09（12 行）
- `archive/done/12-bottom-panel-logs/` — §1.1 子表 12（19 行）
- `archive/done/18-diagnostic-issues-api/` — §1.1 子表 18（15 行）
- `archive/done/15-bottom-panel-problems/` — §1.1 子表 15（20 行）
- `archive/done/16-bottom-panel-queue/` — §1.1 子表 16（22 行）
- `archive/done/19-source-health-monitor/` — §1.1 子表 19（40 行）
- `archive/done/10-app-shell/` — §3.0a/b/c/d (337 行)

### 4.2 .history.md append-only
- `docs/specs/changes/.history.md` — §3.0 当前实施状态 (37 行) + 变更记录 (27 行) = 2 段
- 严格用 Add-Content

### 4.3 modules 引用
- `modules/00-plugin-system.md` — §4.1 cross-ref（ASCII 流程图 + manifest 示例下沉）

---

## 5. 已知风险

| 风险 | 编号 | 影响 | 缓解 |
|------|:---:|------|------|
| 多批修剪中途失败 | R-V10-AR1 | 部分状态 | 每批后立即 git status 验证 + Phase C 检查 |
| .history.md 31KB 击穿 | R-V10-AR2 | append-only 困难 | 严格用 Add-Content（不读全文）|
| §1.1 子表路径多 | R-V10-AR3 | 9 个 archive 引用散落 | Phase B 执行前先验证每个 archive 存在性 |
| 修剪后微超 23 行 | R-V10-AR4 | 524 行 vs 500 上限 | 批 3 §4.1 压缩 50 行（不是 45）即可降到 500 |
| §3.4 5 Store 已过时 | R-V10-AR5 | 文档与实际不符 | 本轮 KEEP 44 行（含注释「已注 6 Store 实际」），下轮 V11 治理 |

---

## 6. 总结

ARCHITECTURE.md 内容严重超限（1101 → 524 行，仍微超）。
- **KEEP** 总体架构图 + V8 治理 + 设计哲学 + Agent 层 + 7 分区布局 + OKLCH + 5 Store + 模块依赖图 + 通信方式 + 设计模式映射
- **MOVE** §1.1 后端 12 子表（per-change 实施记录）+ §3.0 当前实施状态 + §3.0a/b/c/d Workbench 4 段（C11/C12/C13/C14/C15 增量）+ §4.1 插件系统 ASCII 流程 + manifest 示例 + 变更记录
修剪后预计 500-510 行（V10 微超 5%），F-V10-AR-1 建议 V11 拆分为 ARCHITECTURE-core + ARCHITECTURE-history。
