# Phase A.4 — modules/03-task-queue.md 事实编目

> 治理深度: B 级（按 §九 禁止写入清单）
> 编目时间: 2026-07-13
> 起始行数: 319 行
> 硬上限: 300 行
> 超出: +19 行 (HIGH 6%)
> 编目人: fullstack-doc-updater V8

---

## 1. 段级编目（15 段）

| ID | 段 | 行 | 性质 | 分类 | 目标位置 |
|----|----|---:|------|------|---------|
| T-F01 | 标题 + 元信息 (1-17) | 17 | 元信息 + 实施状态 | KEEP | 留 |
| T-F02 | §1 职责边界 (20-37) | 18 | 模块职责 | KEEP | 留 |
| T-F03 | §2 设计模式 (40-48) | 9 | 4 模式 | KEEP | 留 |
| T-F04 | §3 状态机 (51-83) | 33 | 5 态 + 合法转换表 | KEEP | 留（接口契约）|
| T-F05 | §4.1 aigc_tasks 表 (91-118) | 28 | DDL + 索引 | KEEP | 留（接口契约）|
| T-F06 | §4.1.1 Capability 枚举 (120-172) | 53 | Rust enum + from_str/as_str/endpoint_path | **MOVE 部分** | 保留 enum 定义 + endpoint_path 表（精简后 ~12 行）；from_str/as_str 实现样板（~40 行）→ `archive/done/05-task-queue/`（待 05 change 归档时落地）|
| T-F07 | §4.2 pool_configs 表 (176-187) | 12 | DDL | KEEP | 留 |
| T-F08 | §4.3 默认池配置 (189-196) | 8 | 3 池配置 | KEEP | 留 |
| T-F09 | §5 调度算法 (199-219) | 21 | 9 步调度循环 | KEEP | 留（核心逻辑）|
| T-F10 | §6 Worker 执行流程 (223-247) | 25 | 7 步执行 | KEEP | 留（核心逻辑）|
| T-F11 | §7 API 设计 + Body + SSE 事件 (251-292) | 42 | 9 端点 + 提交 Body + 4 SSE 事件 | KEEP | 留（接口契约）|
| T-F12 | §8 启动恢复 (296-316) | 21 | 启动时 + 关闭时 | KEEP | 留（核心逻辑）|
| T-F13 | §9 任务重试策略 (320-340) | 21 | RetryConfig + 可重试/不可重试错误 | KEEP | 留 |
| T-F14 | §10 队列防饥饿 (344-355) | 12 | aging 机制 | KEEP | 留 |
| T-F15 | §11 错误处理 (359-368) | 10 | 5 错误码 | KEEP | 留（接口契约）|
| T-F16 | §12 Phase 范围 (372-382) | 11 | 8 功能 × Phase | KEEP | 留 |
| T-F17 | 变更记录 (386-389) | 4 | per-change DOC SYNC 时间戳 | **MOVE** | `docs/specs/changes/.history.md`（append-only）|

---

## 2. 统计

| 分类 | 段数 | 行数 |
|------|---:|---:|
| KEEP | 15 段 | ~270 行 |
| MOVE（部分） | 1 段 | ~40 行 |
| MOVE（整段） | 1 段 | ~4 行 |
| **合计** | **17 段** | **~314 行** |

实际文件行数 319；修剪后预计 **~275 行** + 2 行（2 段 cross-ref）= **~277 行** ≤ 300 ✅

---

## 3. 修剪策略

### 3.1 §4.1.1 Capability 枚举精简
- **保留**（KEEP）:
  - enum 定义（7 个变体）= ~10 行
  - endpoint_path 方法 = ~9 行（capability → OpenAI endpoint 映射表）
  - 末尾注释（ComfyUI 不走此 enum）= ~1 行
- **外移**（MOVE）:
  - from_str 实现 = ~10 行（样板代码）
  - as_str 实现 = ~10 行（样板代码）
  - 函数体样板 = ~13 行

### 3.2 变更记录
- 移到 `docs/specs/changes/.history.md`（append-only）

---

## 4. 目标位置清单

### 3.1 archive/done/ 引用
- `archive/done/05-task-queue/`（**待新建 05 change 时落地**）— §4.1.1 Capability 枚举实现样板
  - **R-V10-T1 finding**: 05-task-queue change 尚未建 → cross-ref 留 placeholder；本期不外移实现代码，改为"压缩为简化版保留 enum 名 + endpoint_path 表"策略

### 3.2 .history.md append-only
- `docs/specs/changes/.history.md` — 变更记录 (386-389) 摘要
- 严格用 Add-Content

---

## 5. 已知风险

| 风险 | 编号 | 影响 | 缓解 |
|------|:---:|------|------|
| 05-task-queue 归档目录不存在 | R-V10-T1 | cross-ref 死链 | 精简保留 enum 定义 + endpoint_path 表，不外移实现 |
| Capability enum 样板删除 | R-V10-T2 | 未来 05 实现时需重新写 | 留下简化版核心（enum 名 + 路径映射），样板按需补 |

---

## 6. 总结

03-task-queue.md 主体内容（状态机/数据模型/调度/Worker/API/恢复/重试/防饥饿/错误码）均为 KEEP（核心逻辑 + 接口契约）；
仅 §4.1.1 Capability enum 实现样板（§九 #4 实现细节）+ 变更记录（§九 #2 DOC SYNC 时间戳）需精简/MOVE。
修剪后预计 277 行 < 300 上限 ✅。
