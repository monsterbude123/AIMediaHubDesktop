# 22-docs-routing-governance — Proposal（迷你版）

> 创建于 2026-07-13 | V8 简化链(用户对话即 Intake) | 直进 Spec

**Why**: 项目级文档无入口 + 状态卡 446 行承担双重职责 + 模块文档设计/实施混在一起 → agent 上下文击穿
**What**: 3 增量 — (A) `docs/INDEX.md` 入口 / (B) 状态卡瘦身 446→80 / (C) 模块文档 §0 摘要分层
**Capabilities**: C1 INDEX.md ≤10KB / C2 状态卡 ≤80 行 / C3 16 模块 §0 摘要 100% 覆盖
**Non-Goals**: N1 不做关键词检索 / N2 不做任务类型路由 / N3 不动 archive/done/(已沉淀视为项目级)
**决策**: A 治理 + 摘要分层 + 已归档视为已沉淀(2026-07-13 用户决策)
**风险**: 🟢 低(纯文档 + 范围明确 + 1 个 doc-updater 委派)
**详见**: [21-queue-platform 决策依据](changes/21-queue-platform/proposal.md)(同主题「文档体验」诉求的姊妹变更)
