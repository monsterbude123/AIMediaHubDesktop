# AGENTS.md — AIGCMediaDesktop 多 IDE 入口

> 当前加载的 fullstack 版本: **V10.6**（子代理规则感知 + 文档分层 + evidence 抽检 + 应付性汇报治理）
> 完整规则: `D:\workspace\my-trae-helper\.trae\rules\`（软链同步）
> 权威源版本: V10.6 — rules 软链自动同步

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
- 详见 技能目录 `fullstack4TraeV10/references/acceptance-gates-v10.md`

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

### V10.6 子代理委派纪律

- 委派任何子代理前，必须查 fullstack4TraeV10 SKILL.md §1.5 获取注入模板
- 注入项必须含 `[DOC_WHITELIST]`（子代理允许读的文件白名单）
- 子代理通用铁律引用: `references/sub-agent-rules.md`（不内联全文，引用路径）
- 禁止委派未注入白名单的子代理 = 🛑 阻断委派

## 文档分层管理（V10.6）

| layer | 定义 | 任务执行时 | 示例 |
|-------|------|----------|------|
| `fact` | 事实文档 — 系统是什么 | ✅ 必读 | contracts/、spec.md、ARCHITECTURE.md |
| `process` | 过程文档 — 我们怎么修的 | 🛑 禁读 | docs/bugs/、diagnose、修复记录 |
| `log` | 操作日志 — 发生了什么 | 🛑 禁读 | changelog、commit log、review 报告 |

- 无 `layer` 字段的文档默认为 `process`（保守策略）
- 子代理读取 `layer=process/log` 文档 = 🛑 REJECT
- spec 领域文档（spec.md/define.md/tasks.md/contracts/）禁止混入 process/log 内容

## 关联文件

- CLAUDE.md: GitNexus 自动注入块（顶部有跳转本文件）
- .trae/rules/: 软链到 my-trae-helper 权威源
- .trae/agents/README.md: fullstack 版本集中声明
- docs/specs/.state-card.md: 四维满分仪表盘
