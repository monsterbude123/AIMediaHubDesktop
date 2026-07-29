# AGENTS.md — AIGCMediaDesktop 多 IDE 入口

> 当前加载的 fullstack 版本: **v10**（满分硬门禁）
> 完整规则: `D:\workspace\my-trae-helper\.trae\rules\`（软链同步）

## 各 IDE 入口映射

| IDE | 入口文件 | 行为 |
|-----|---------|------|
| Trae | 本文件（AGENTS.md） | 自动加载 fullstack4TraeV10 流水线 |
| Cursor | AGENTS.md + .cursor/rules | 完整支持 |
| Claude Code | CLAUDE.md（顶部跳转） | 跳转本文件 |

## 流水线触发条件

任何涉及 `docs/specs/changes/` 的变更，必须走 5 阶段流水线：

```
Phase 0: Plan        (用户确认: 必)
Phase 1: Spec        (用户确认: 必)
Phase 2: Contract    (用户确认: 自动)
Phase 3: Implement   (用户确认: 必)
Phase 4: Review      (用户确认: 自动 — 客观判定)
```

## 满分硬门禁

- 4 维验收全部满分 = ✅ PASS
- 任一非满分 = 🛑 REJECT 整个 change
- 详见 `skill-markets/fullstack4TraeV10/references/acceptance-gates-v10.md`

## spec-purge 触发关键词白名单

命中以下任一关键词自动触发 `spec-purge.py`：
- "重构" / "重写" / "推翻" / "从头来" / "重新设计"
- "优化 XX" + feature 名（如 "优化 00-05"）

## 子代理委派

| 阶段 | Agent | subagent_type |
|------|-------|:---:|
| Plan | planner | general_purpose_task |
| Spec | spec-enhancer | general_purpose_task |
| Contract | contract-writer | general_purpose_task |
| Implement | implementer | general_purpose_task |
| Review | reviewer | general_purpose_task |

## 关联文件

- CLAUDE.md: GitNexus 自动注入块（顶部有跳转本文件）
- .trae/rules/: 软链到 my-trae-helper 权威源
- .trae/agents/README.md: fullstack 版本集中声明
- docs/specs/.state-card.md: 四维满分仪表盘