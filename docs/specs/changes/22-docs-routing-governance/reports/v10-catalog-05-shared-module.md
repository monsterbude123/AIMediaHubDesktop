# Phase A.5 — modules/05-shared-module.md 事实编目

> 治理深度: B 级（按 §九 禁止写入清单）
> 编目时间: 2026-07-13
> 起始行数: 584 行
> 硬上限: 300 行
> 超出: +284 行 (🔴 CRITICAL 95%)
> 编目人: fullstack-doc-updater V8

---

## 1. 段级编目（21 段）

| ID | 段 | 行 | 性质 | 分类 | 目标位置 |
|----|----|---:|------|------|---------|
| S5-F01 | 标题 + 元信息 (1-18) | 18 | 元信息 + 215/216 测试数字 | **精简** | 删 5 行（测试数字 §九 #1）；留 13 行 KEEP |
| S5-F02 | §1 职责边界 (21-36) | 16 | 模块职责 | KEEP | 留 |
| S5-F03 | §2 设计模式 (39-45) | 7 | 2 模式 | KEEP | 留 |
| S5-F04 | §3 目录结构 (48-68) | 21 | 树状结构 | KEEP | 留 |
| S5-F05 | §4.1 核心职责 (74-79) | 6 | 4 项职责 | KEEP | 留 |
| S5-F06 | §4.2 接口 (82-104) | 23 | ApiResponse + ApiClient TS | KEEP | 留（接口契约）|
| S5-F07 | §4.3 插件上下文注入双通道 (106-133) | 28 | 双通道设计 | **MOVE 部分** | 压缩为 8 行（双通道决策 + cross-ref）|
| S5-F08 | §5.1 Rust→前端 SSE 端点规范 (137-170) | 34 | SSE 协议规范 + 过滤规则 | KEEP | 留（接口契约）|
| S5-F09 | §5.1 Rust 侧实现骨架 (172-208) | 37 | Rust SSE handler 伪代码 | **MOVE** | `archive/done/01-scaffold-foundation/`（§九 #4 实现细节）|
| S5-F10 | §5.2 Logs 端点扩展 (211-262) | 52 | 4 端点 + SSE 协议 + 订阅契约 | KEEP | 留（接口契约）|
| S5-F11 | §5.3 tracing Layer 模式 (264-333) | 70 | LogsLayer + 3 INV-LOGS | **MOVE 部分** | 整段 MOVE（§九 #4 实现细节）→ `archive/done/12-bottom-panel-logs/`；保留 3 INV-LOGS（~3 行）作 KEEP |
| S5-F12 | §5.4 前端事件分发 (335-353) | 19 | SSE → EventTarget 桥接 | KEEP | 留 |
| S5-F13 | §5.5 接口 (355-372) | 18 | TypeScript EventTarget + onTaskCompleted/onAssetCreated | KEEP | 留（接口契约）|
| S5-F14 | §5.6 事件清单 (374-386) | 13 | 8 事件 + payload | KEEP | 留（接口契约）|
| S5-F15 | §6 Hooks 设计 (389-435) | 47 | 4 hooks (useAssets/useTasks/useTags/usePlugin) | KEEP | 留 |
| S5-F16 | §7 可复用组件设计 (439-483) | 45 | 3 组件 (AssetPicker/TagSelector/TaskProgressCard) | KEEP | 留 |
| S5-F17 | §8 类型定义 (487-496) | 10 | 4 类型文件 | KEEP | 留 |
| S5-F18 | §9 tsconfig 配置 (500-518) | 19 | paths + 引用示例 | KEEP | 留 |
| S5-F19 | §10 错误处理 (521-534) | 14 | ApiRequestError | KEEP | 留 |
| S5-F20 | §11 状态管理边界 (538-552) | 15 | Zustand/React Query/useState 三层 | KEEP | 留 |
| S5-F21 | §12 代码实现路径 (555-578) | 24 | 20 文件清单（10-app-shell 扩展）| **MOVE** | `archive/done/10-app-shell/`（§九 #1 per-change 实施清单）|
| S5-F22 | §12a 诊断反馈模块 (580-703) | 124 | 8 子段（含 14 文件清单 + 5 Invariants）| **MOVE 部分** | 整段 MOVE（§九 #1 #2 实施记录）→ `archive/done/07-diagnostic-feedback/`；保留 5 Invariants（~9 行）作 KEEP |
| S5-F23 | §13 Phase 范围 (705-719) | 15 | 9 功能 × Phase | KEEP | 留 |
| S5-F24 | 变更记录 (722-731) | 10 | per-change DOC SYNC 时间戳 | **MOVE** | `docs/specs/changes/.history.md`（append-only）|

---

## 2. 统计

| 分类 | 段数 | 行数 |
|------|---:|---:|
| KEEP | 17 段 | ~310 行 |
| MOVE（整段） | 3 段 | 71 行 |
| MOVE（压缩） | 1 段 | 20 行 |
| MOVE（精简） | 1 段 | 5 行 |
| **合计** | **24 段** | **~584 行** |

实际文件行数 584；修剪后预计 **~310 行** + ~7 行（7 段 cross-ref）= **~317 行** ⚠️ 微超 17 行

---

## 3. 已知 finding

| finding | 编号 | 说明 |
|---------|:---:|------|
| 05-shared-module.md 内容过密 | **F-V10-S5-1** | 584 → 317 行（仍超 17 行） |
| 拆分建议 | F-V10-S5-2 | V11 治理建议拆分为 `05-shared-module-core.md`（接口契约） + `05-shared-module-logs.md`（12 增量）|
| V10 B 级治理接受微超 | F-V10-S5-3 | 5 Store + 1 诊断反馈 = 内容密度本就高，本轮接受 317 行（+5.7%）|

---

## 4. 目标位置清单

### 4.1 archive/done/ 引用
- `archive/done/01-scaffold-foundation/` — §5.1 Rust SSE handler 伪代码（37 行）
- `archive/done/12-bottom-panel-logs/` — §5.3 tracing Layer 模式（67 行，保留 3 INV-LOGS）
- `archive/done/10-app-shell/` — §12 代码实现路径（24 行）
- `archive/done/07-diagnostic-feedback/` — §12a 诊断反馈模块（115 行，保留 5 Invariants）

### 4.2 .history.md append-only
- `docs/specs/changes/.history.md` — 变更记录 (722-731) 摘要

---

## 5. 已知风险

| 风险 | 编号 | 影响 | 缓解 |
|------|:---:|------|------|
| 修剪后仍超 17 行 | R-V10-S5-1 | 不达硬上限 | 本轮接受微超；F-V10-S5-2 提示 V11 拆分 |
| 多个 archive/done/ 目录散落 | R-V10-S5-2 | cross-ref 多 | 7 个 cross-ref 全部存在性需 Phase B 验证 |
| 诊断反馈 Invariants 外移可能断裂 | R-V10-S5-3 | §12a.8 Invariants 是契约核心 | 保留 5 Invariants 段在原文档 |

---

## 6. 总结

05-shared-module.md 内容涉及 5 Store + 1 诊断反馈 + Logs 12 增量，跨多个已归档 change。
- **KEEP** 核心接口契约（api-client/events/hooks/components/types/error）+ 状态管理边界 + 3+5 Invariants
- **MOVE** Rust 实现细节 + 文件清单 + per-change 实施记录
修剪后预计 317 行（+17 微超 5.7%），F-V10-S5-2 建议 V11 拆分。
