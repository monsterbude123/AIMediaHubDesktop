# Skill → 子代理 Prompt 缺失分析报告

> 日期: 2026-07-05 | 来源: 01-scaffold-foundation review 复盘
> 目的: 供 agent 修复 fullstack4traev7 skill 及 .codebuddy/agents/*.md 定义

> **[归档脚注 · 2026-07-10]** 文中 L87 提到的 `.docmap.json` + `.docindex.json` + `DOCSMAP.md` 索引三件套已于 2026-07-10 正式废弃，新索引见 `docs/CODEMAPS/*.md` + `docs/.docmap/docmap.db`（`doc-map-manager` 技能）。本报告完整保留原文。

---

## §1 核心结论

**fullstack4traev7 skill 未向主上下文提供「委派子代理时的强制注入清单」**。
导致主代理在委派 implementer / doc-updater / reviewer 时，提示词遗漏了以下强制性门禁：

- GitNexus impact() 前置
- GitNexus detect_changes() 后置
- doc-map-manager 技能调用规范
- 前端测试强制要求
- 集成测试/契约测试骨架强制要求
- 端口可配置检查

---

## §2 按子代理逐项分析

### 2.1 implementer — 最严重的缺失

**委派时机**: Code 阶段，spec approved + contracts approved + plan confirmed

**实际给出的提示词**（简化）:
```
- 背景: 实现 01-scaffold-foundation
- 文档: spec/contract/design/tasks 路径
- 要求: TDD RED→GREEN→DRIFT CHECK
```

**缺失的强制注入项**:

| # | 缺失项 | 来源规则 | 后果 |
|---|--------|---------|------|
| 1 | `执行前: 对每个待修改符号跑 GitNexus impact({target, direction:"upstream"})，汇报风险等级` | GitNexus §1 / strict.md §1 | 零影响面分析 |
| 2 | `执行后: 跑 detect_changes() 并作为 Completion Report 附件` | GitNexus §1 / strict.md §2 | 无法验证变更范围 |
| 3 | `前端测试: 必须产出 src/shared/__tests__/ 下 ≥3 个测试文件（api-client.test.ts / events.test.ts / pluginStore.test.ts），覆盖核心契约` | strict.md Code 门禁（tests 100%） | `__tests__/` 空目录 |
| 4 | `集成测试: 必须实现 contracts/contract-test-skeleton.md 定义的测试骨架，至少 8 个场景` | strict.md Code 门禁（覆盖 > 80%） | 零集成测试 |
| 5 | `端口: 必须从 config.server.host/port 读取，禁止硬编码` | spec §6.1 | lib.rs:104 硬编码 |
| 6 | `PluginRegistry.get(): manifest_json 必须填充完整 JSON，不可返回 null` | contracts/api-contracts.md §2.3 | get() 返回 null |
| 7 | `Startup: 启动流程 9 步，逐项对照 spec §5 验收` | spec.md §5 | 未逐项对照 |
| 8 | `前端: 所有 API 调用必须通过 ApiClient 门面，禁止直接 fetch` | contracts §4.1 | 可能直接 fetch（未验证） |

**理想提示词应包含**:
```
## 强制前置步骤（不可跳过）
1. [GitNexus] 对每个待修改符号跑 impact()，汇报风险等级
2. [Contract] 逐项对照 contracts/api-contracts.md 的 28 项端点契约
3. [Contract Test] 读取 contracts/contract-test-skeleton.md，标记需实现的测试

## 强制产出（缺一不可）
4. Rust 源码 + 内联单元测试（按 TDD 🔴→🟢）
5. Rust 集成测试 ≥5 个（contract-test-skeleton 实现）
6. 前端测试 ≥8 个（__tests__/ 下）
7. [GitNexus] detect_changes() 结果 + 变更说明
8. [DRIFT CHECK] 契约 vs 实现对照表
```

---

### 2.2 doc-updater — 绕过 doc-map-manager 技能

**实际给出的提示词**:
```
- 更新 ARCHITECTURE.md / scaffold-roadmap.md / README.md / modules/
- 之后运行 python build-index.py --incremental
```

**缺失项**:

| # | 缺失项 | 来源规则 | 后果 |
|---|--------|---------|------|
| 1 | `文档索引必须通过 doc-map-manager 技能执行，禁止直接调 build-index.py` | Agent 协调协议 §2.2 + strict.md §4 | 绕过技能层校验逻辑 |
| 2 | `更新后验证: 用 doc-map-manager 搜索功能验证新增内容可被检索` | doc-map-manager 技能规范 | 未验证索引有效性 |

**理想提示词应包含**:
```
## 文档更新
1. 更新 ARCHITECTURE.md / scaffold-roadmap.md / README.md / modules/

## 索引重建（硬性约束）
2. 加载 doc-map-manager 技能
3. 通过 doc-map-manager 的增量索引功能重建 .docmap.json + .docindex.json + DOCSMAP.md
4. 验证: 用 doc-map-manager 搜索关键术语，确认新增内容可检索
```

---

### 2.3 reviewer — 缺少对 implementer 合规性的事前校验

**实际给出的提示词**:
```
- 7 维度打分
- Checklist 机械判定
- 契约漂移检测
```

**缺失项**:

| # | 缺失项 | 来源规则 | 后果 |
|---|--------|---------|------|
| 1 | `验证 implementer 是否执行了 impact() — 检查 Completion Report 是否包含影响面分析章节` | GitNexus §1 | 未回溯验证 |
| 2 | `独立跑 detect_changes() 交叉验证 implementer 声称的变更范围` | GitNexus §1 | 未验证 |
| 3 | `验证 doc-map-manager 是否被正确使用 — 检查 Completion Report 是否包含技能调用记录` | strict.md §4 | 未验证 |
| 4 | `验证 __tests__/ 目录非空 + 测试可执行` | strict.md Code 门禁 | 空目录被放过 |

**理想提示词应包含**:
```
## 前置合规审计（不可跳过）
1. 检查 implementer Completion Report 是否包含 GitNexus impact() 输出
2. 独立跑 detect_changes()，与 implementer 声称范围交叉比对
3. 检查 doc-updater Completion Report 是否引用了 doc-map-manager 技能
4. 检查 src/shared/__tests__/ 是否有实际测试文件
5. 检查 contracts/contract-test-skeleton.md 对应测试是否在代码中实现
```

---

## §3 规则链断裂图

```
fullstack4traev7 skill
  │
  ├── 定义了阶段门禁链 ✅
  ├── 定义了子代理类型 ✅
  └── 定义了委派协议 ❌ ← 断在这里
        │
        └── 缺失: 每个子代理委派时，必须注入哪些强制步骤的 injection-template
            │
            ├── implementer → 缺 GitNexus + 测试强制 + 契约对照清单
            ├── doc-updater → 缺 doc-map-manager 技能调用约束
            └── reviewer   → 缺合规性回溯验证清单
```

---

## §4 修复建议（供修复 agent 参考）

### 4.1 fullstack4traev7 skill 需新增

**§委派注入模板** 章节，为每个子代理定义强制 prompt 前置/后置块：

```markdown
## 委派注入模板

### implementer 注入块
委派 implementer 时，主上下文必须在 prompt 中注入以下不可变内容：
- [GitNexus-PRE] 对每个待修改符号跑 impact() + 汇报风险等级
- [TEST-FRONTEND] 必须产出 src/shared/__tests__/ 下测试文件（≥3）
- [TEST-INTEGRATION] 必须实现 contracts/contract-test-skeleton.md 中的 ≥8 个场景
- [CONFIG] 端口/地址必须从 config 读取，禁止硬编码
- [GitNexus-POST] 必须产出 detect_changes() 结果

### doc-updater 注入块
- [DOC-MAP] 索引重建必须通过 doc-map-manager 技能，禁止直接调 build-index.py

### reviewer 注入块
- [COMPLIANCE-CHECK] 验证 implementer Completion Report 包含: impact() 结果 / detect_changes() 结果 / 测试目录非空
```

### 4.2 .codebuddy/agents/implementer.md 需新增

在 implementer 定义中补充：
- GitNexus 前置步骤不可跳过
- 前端测试强制（非可选）
- 集成测试强制
- 端口可配置检查

### 4.3 .codebuddy/agents/reviewer.md 需新增

在 reviewer 定义中补充：
- 合规性回溯（验证 implementer 是否跑了 impact/detect_changes）
- 测试文件存在性检查（非架空目录）
- doc-map-manager 技能调用验证

---

## §5 涉及文件清单

| 文件 | 修复类型 |
|------|:---:|
| `fullstack4traev7 skill`（用户级 skill） | 新增 §委派注入模板 |
| `.codebuddy/agents/implementer.md` | 补充 GitNexus + 测试强制 |
| `.codebuddy/agents/reviewer.md` | 补充合规回溯验证 |
| `.codebuddy/agents/doc-updater.md` | 补充 doc-map-manager 约束 |
