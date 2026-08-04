---
layer: fact
---

# 项目级标准索引（Project Standards Index）

> **生效**: 2026-07-17 起所有 change 应用
> **维护者**: 主上下文 + doc-updater
> **关联**: 项目驾驶舱 [docs/specs/.state-card.md](../specs/.state-card.md)

---

## 1. 模块接入标准（核心）

| 文档 | 路径 | 内容 |
|------|------|------|
| **模块接入标准 v1.2** | [module-integration.md](module-integration.md) | 业务模块接入 Workbench 的 A/B/C 三级标准、ModuleDef 注册规范、**ModuleConfigContribution 协议**（v1.2 — 增量 C13 2026-07-07 增补 + C15 2026-07-09 响应式 + 紧凑 UI 条款）|
| **模块配置贡献接入标准** | [module-config-contribution.md](module-config-contribution.md) | 业务模块向「系统设置」中心贡献设置项的完整协议 — 4 件套协议矩阵 / key 命名规范 / 5 步接入流程（资产扫描并发示例）/ Category 归属规则 / 3 条 agent 信号 / 4 类反例 / 3 件套测试覆盖 / 已实现 contribution 清单（477 行 / 10 段必含 / 2026-07-29） |
| **队列平台集成标准** | [queue-integration.md](queue-integration.md) | 03-05-queue-platform 项目级标准（5 段必含：GenericTask 联合类型 + 32 SSE 事件命名空间 + 3 视图模式 + 持久化迁移 + 跨模块订阅示例；947 行 + 9 段 + 5 段必含） |

---

## 2. fullstack4TraeV8 项目内增强层（V4 评审沉淀）

> **触发**: Bug Report [bug-report-uiux-validation-gap-fullstack4traev8.md](../reports/bug-report-uiux-validation-gap-fullstack4traev8.md)
> **日期**: 2026-07-17
> **范围**: 本项目内 03-02-model-management 优先应用；其他 UI change（00-02/00-03/00-05/01-03/03-02/03-03/03-04/03-05/03-06）按需采纳
> **依据**: fullstack4TraeV8 §0 铁律 6 DELTA ONLY — 项目级通用协议写到 docs/standards/，引用技能名不修改技能文件

### 2.1 5 文档覆盖层

| # | 文档 | 解决的问题 | V4 03-02-model-management 落地 |
|---|------|-----------|------------------------------|
| 1 | [fullstack4traev8-enhancement/01-dimension-8-uiux-consistency.md](fullstack4traev8-enhancement/01-dimension-8-uiux-consistency.md) | Review 7 维度无 UI/UX | ✅ V4 第 8 维度（UI/UX 一致性，权重 20%，< 3.0 一票否决）— 评分 4.90 |
| 2 | [fullstack4traev8-enhancement/02-visual-gate-executable-protocol.md](fullstack4traev8-enhancement/02-visual-gate-executable-protocol.md) | Visual Gate 软评估 | ✅ 硬门禁：8 prototype × 6 状态 = 48 PNG + vision-audit 像素/颜色比对（23 PNG + 32/32 通过） |
| 3 | [fullstack4traev8-enhancement/03-refactor-level-5-uiux.md](fullstack4traev8-enhancement/03-refactor-level-5-uiux.md) | 返工回流缺 L5 | ✅ L5 触发 4/4 修复（颜色/布局/字段/状态） |
| 4 | [fullstack4traev8-enhancement/04-prototype-checklist-template.md](fullstack4traev8-enhancement/04-prototype-checklist-template.md) | prototype 无验收清单 | ✅ 8 prototype §10 12/12 验收清单 |
| 5 | [fullstack4traev8-enhancement/05-implementation-09-rescue.md](fullstack4traev8-enhancement/05-implementation-09-rescue.md) | 09 UI 严重偏离 prototype | ✅ 09 紧急救援方案 + 跑完 Phase 7.5 → 7.6 → 8 → 9（V3 4.71 → L5 → V4 4.78） |

### 2.2 优先级

- **P0 立即应用**: 01 + 02 + 04 → 03-02-model-management V4 评审前置条件（已完成）
- **P1 下个 change 应用**: 03 + 05 → 返工路径与救援方案沉淀（已完成）
- **P2 体系升级**: 当 fullstack4TraeV8 V9 发布时把这 5 文档提炼到技能主文件

### 2.3 引用技能（不修改）

- `fullstack4TraeV8` (主技能) — `c:\Users\septe\.trae-cn\skills\fullstack4TraeV8\`
- `acceptance-discipline` (硬依赖) — V8 §-1 Step B
- `vision-audit` (UI/UX 验证) — 用于 Visual Gate 自动化比对
- `ui-ux-pro-max` (UI/UX 设计智能) — 用于 prototype 验收清单校对

---

## 3. 治理记录

| 日期 | 变更 |
|------|------|
| 2026-07-17 | **enhancement 5 文档沉淀** — V4 评审触发，5 文档覆盖层创建完成（[fullstack4traev8-enhancement/](fullstack4traev8-enhancement/)） |
| 2026-07-17 | **项目级标准索引 README** — 新建本文件，作为 docs/standards/ 入口（module-integration + queue-integration + enhancement 5 文档） |
