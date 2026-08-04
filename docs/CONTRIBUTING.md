---
layer: fact
---

# 贡献指南 — AIGC Media Hub v3

> **版本**: v3.0.0-alpha.6 | **框架**: fullstack4traev8 V7
> **技术栈**: Rust + Tauri v2 + Axum + React + TypeScript (strict) + SQLx + SQLite

---

## 1. 项目结构简介

```
AIGCMediaDesktop/
├── src-tauri/           ← Rust 后端（Tauri + Axum 嵌入式 HTTP 服务）
│   ├── src/
│   │   ├── main.rs          ← 入口：PluginRegistry + tracing + Axum Router
│   │   ├── config.rs        ← figment 四层配置合并
│   │   ├── api/             ← REST API handler（assets / tasks / tags / plugins / ai-services）
│   │   ├── db/              ← SQLx pool + migrations（11 张核心表）
│   │   ├── models/          ← 数据结构 + DTO（与 contracts/schema.sql 对齐）
│   │   ├── services/        ← 业务逻辑（scanner / ai / storage / task-queue）
│   │   ├── middleware/      ← Tower Layer（PluginPermission / RateLimit / Trace）
│   │   └── utils/           ← error / crypto / tracing_init / events
│   └── Cargo.toml
├── src/                  ← React 前端（TypeScript strict + Vite + Tailwind）
│   ├── App.tsx
│   ├── shared/              ← 插件唯一入口（@shared/*）
│   │   ├── api-client.ts    ← HTTP 客户端（自动附加 X-Plugin-ID）
│   │   ├── events.ts        ← SSE → CustomEvent 事件总线
│   │   ├── hooks/           ← useAssets / useTasks / useTags
│   │   ├── components/      ← AssetPicker / TagSelector / TaskProgressCard
│   │   └── types/           ← 与后端 DTO 对齐的前端类型
│   └── plugins/             ← 插件目录（每个子目录 = 一个插件）
├── docs/                 ← 全部文档（DOC FIRST 原则）
│   ├── ARCHITECTURE.md      ← 架构全景
│   ├── prd.md               ← 产品需求
│   ├── adr.md               ← 17 个架构决策
│   ├── scaffold-roadmap.md  ← 6 阶段实施路线图
│   ├── contracts/           ← 公共契约（schema.sql / manifest-schema.json）
│   ├── modules/             ← 8 个模块详细设计
│   └── specs/               ← 施工变更目录 + Cockpit 驾驶舱
└── scripts/              ← 构建/检查脚本
```

> 详细架构见 [ARCHITECTURE.md](ARCHITECTURE.md)，各模块设计见 [modules/](modules/) 目录。

---

## 2. 开发环境搭建

### 2.1 必需工具

| 工具 | 版本要求 | 用途 | 安装方式 |
|------|----------|------|----------|
| Rust | 1.80+ | 后端编译 | `rustup default stable` |
| Node.js | 20 LTS | 前端构建 | [nodejs.org](https://nodejs.org) |
| pnpm | 9+ | 前端包管理 | `npm i -g pnpm` |
| Tauri CLI | 2.x | 桌面应用开发 | `cargo install tauri-cli --version "^2"` |
| WebView2 | 系统自带 (Win11) / 手动安装 (Win10) | Windows 渲染 | [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) |

### 2.2 可选工具

| 工具 | 用途 | 安装方式 |
|------|------|----------|
| `cargo-llvm-cov` | Rust 代码覆盖率 | `cargo install cargo-llvm-cov` |
| `cargo-udeps` | 检测未使用依赖 | `cargo install cargo-udeps` |
| `cargo-deny` | 依赖安全审计 | `cargo install cargo-deny` |
| `cargo-insta` | 快照测试 | `cargo install cargo-insta` |
| `just` | 命令运行器 | `cargo install just` |

### 2.3 一键启动

```bash
# 1. 克隆仓库
git clone <repo-url>
cd AIGCMediaDesktop

# 2. 安装前端依赖
pnpm install

# 3. 启动开发模式（Rust 后端 + React 前端 + HMR）
cargo tauri dev

# 4. 单独测试后端
cargo test

# 5. 运行数据库 migration
cargo run --bin migrate
```

> **Windows 注意**: 确保安装了 Visual Studio Build Tools（含 C++ 桌面开发工作负载）或 `rustup default stable-msvc`。

---

## 3. 开发工作流

### 3.1 分支策略

```
main          ← 受保护分支，只接受 PR 合入
  └─ feat/<name>    ← 功能分支，从 main 切出
  └─ fix/<name>     ← 修复分支
  └─ docs/<name>    ← 文档分支
```

- **分支命名**: kebab-case，如 `feat/plugin-permission-layer`、`fix/task-recovery-race`
- **生命周期**: feature branch → 开发 → PR → Code Review → squash merge → 删除分支

### 3.2 提交规范 — Conventional Commits

```
<type>(<scope>): <简短描述>

[详细 body（可选）]

[关联 issue（可选）]
```

| type | 用途 | 示例 |
|------|------|------|
| `feat` | 新功能 | `feat(assets): add incremental scan for mounted storage` |
| `fix` | 缺陷修复 | `fix(task): resolve race condition on SSE disconnect` |
| `test` | 测试 | `test(plugin): add permission middleware contract test` |
| `docs` | 文档 | `docs(adr): record decision on API Key encryption` |
| `ci` | CI/CD | `ci: add cargo-deny to pre-push pipeline` |
| `refactor` | 重构（无功能变更） | `refactor(storage): extract Storage trait from LocalStorage` |
| `chore` | 杂务 | `chore(deps): bump sqlx to 0.8.3` |

**scope 建议**: `assets` / `tasks` / `tags` / `plugins` / `ai-services` / `shared` / `config` / `db`

### 3.3 PR 规矩

1. **Minimal diff** — PR 只含相关文件。一个 PR 做一件事。如果顺手修了别的东西，拆成两个 PR。
2. **One force-push per review round** — 审查反馈通过 `git commit --amend` + `git push --force` 更新，不新增 "fix review" commit。保持 commit 历史干净。
3. **PR 标题 = Conventional Commit 格式**，合并时 squash 为单条 commit。
4. **PR 描述模板**:

```markdown
## 变更内容
- [简述做了什么]

## 验证方式
- [ ] `cargo test` 全部通过
- [ ] `cargo clippy -- -D warnings` 无警告
- [ ] `tsc --noEmit` 无错误
- [ ] 新增测试覆盖主要路径

## 关联
- Closes #xxx
```

---

## 4. 代码风格

### 4.1 Rust

```bash
# 格式化（必须通过）
cargo fmt --check

# Lint（必须 0 warning）
cargo clippy -- -D warnings
```

**硬性规则**:

| 规则 | 配置 | 说明 |
|------|------|------|
| 禁止 `unwrap()` | `Cargo.toml: lints.clippy.unwrap_used = "deny"` | 生产代码必须用 `?` 或显式 match |
| 禁止 `expect()` | `Cargo.toml: lints.clippy.expect_used = "deny"` | 同上 |
| 禁止空匹配分支 | `Cargo.toml: lints.clippy.wildcard_enum_match_arm = "deny"` | 枚举变更时编译器强制检查 |
| 文件行数上限 | 400 行 | 超过则拆分模块 |
| 模块组织 | `api/` `db/` `models/` `services/` `middleware/` `utils/` | 严格按职责分目录 |

**模块拆分原则**: 当单个文件超过 400 行，按子功能拆为 `mod.rs` + 子模块。例如 `services/scanner/` 拆为 `mod.rs` + `metadata/` + `thumbnail.rs`。

### 4.2 TypeScript

```bash
# 类型检查（必须 0 error）
tsc --noEmit

# Lint（必须 0 error）
pnpm lint
```

**硬性规则**:

| 规则 | 配置 | 说明 |
|------|------|------|
| strict mode | `tsconfig.json: "strict": true` | 全局严格模式 |
| 禁止 `any` | ESLint: `@typescript-eslint/no-explicit-any: "error"` | 零容忍 |
| 禁止空 catch | ESLint: `no-empty: ["error", { allowEmptyCatch: false }]` | 错误必须处理 |
| 禁止 `.js` 文件 | — | 全部为 `.ts` / `.tsx` |
| 未使用变量 | `tsconfig: noUnusedLocals + noUnusedParameters` | 编译报错 |
| 文件行数上限 | 400 行 | 超过则拆分组件/hook |

---

## 5. 测试要求

### 5.1 测试分层

```
G0  协议守卫    ← 编码前：契约测试骨架必须存在（可 t.Skip）
G1  Rust 单测  ← cargo test（每个纯函数的正常/边界/异常路径）
G2  Rust 集成  ← cargo test --test integration（模块间协作 + DB 读写）
G3  前端组件    ← vitest + @testing-library/react（组件/hook 渲染测试）
G4  E2E        ← Playwright（核心用户旅程，发布前触发）
G5  契约测试    ← reqwest + assert_json（API 请求/响应格式验证）
```

### 5.2 Mock Provider 模式 — AI 测试零网络

所有 AI 服务调用测试必须使用 Mock Provider，**严禁测试中访问真实外部 API**：

```rust
// 使用 mockall 创建 AI Provider trait 的 mock
#[cfg(test)]
use mockall::predicate::*;

#[tokio::test]
async fn test_task_execution_with_mock_provider() {
    let mut mock = MockAiProvider::new();
    mock.expect_chat_completion()
        .returning(|_| Ok(ChatResponse { content: "mock response".into() }));
    // ... 验证任务状态变更、结果入库
}
```

### 5.3 TDD 三阶

```
🔴 RED    → 先写失败测试（验证测试能捕获错误）
🟢 GREEN  → 最小实现让测试通过
🔍 DRIFT CHECK → 对照 spec 检查实现是否偏离设计意图
```

### 5.4 覆盖率目标

| 层级 | 目标 | 工具 |
|------|------|------|
| Rust 单元测试 | >80% 行覆盖 | `cargo llvm-cov` |
| 前端组件测试 | >80% 行覆盖 | `vitest --coverage` |
| 集成测试 | 核心路径全覆盖 | `cargo test --test integration` |
| 契约测试 | 全部 API 端点 | `cargo test --test contracts` |

---

## 6. Pre-push 本地预检

推送前运行本地预检脚本：

```powershell
# Windows PowerShell
.\scripts\pre-push.ps1
```

等价于手动执行：

```bash
# Rust 侧
cargo fmt --check
cargo clippy -- -D warnings
cargo test

# 前端侧
tsc --noEmit
pnpm lint
pnpm vitest run
```

> 如果预检失败，修复后重新运行，全部通过再 push。

---

## 7. Ponytail 决策链

在引入任何新依赖前，按以下顺序依次评估：

```
1. 能不写就不写    → 这个功能真的需要吗？YAGNI
2. 标准库          → Rust std / 浏览器 Web API 能否实现？
3. 复用            → 项目中已有的 crate / 工具函数？
4. 简单实现        → 手写 20 行 vs 引入一个 crate 的取舍
5. 才引入依赖      → 评估：维护活跃度、许可证兼容、体积影响、安全审计
```

**依赖引入前检查清单**:
- [ ] 标准库能否实现？
- [ ] 已有依赖中是否有等价功能？
- [ ] 新依赖的维护状态（最近 3 个月有更新？）
- [ ] 许可证是否兼容（MIT / Apache 2.0 / BSD）？
- [ ] `cargo tree` 体积增量可接受？
- [ ] `cargo audit` / `cargo deny` 无已知漏洞？

---

## 8. 阻塞协议

当遇到技术障碍时，按以下协议升级：

```
┌──────────────────────────────────────────────┐
│          同一障碍 → 最多尝试 3 次              │
│                                              │
│  第 1 次：换参数                              │
│    → 调整输入、切换配置、修改超时               │
│    → 记录尝试方案和结果                        │
│                                              │
│  第 2 次：换策略                              │
│    → 换算法、换架构方案、换第三方库              │
│    → 记录为什么原方案不可行                     │
│                                              │
│  第 3 次：输出阻塞报告                         │
│    → 填写 docs/specs/.blockers/{date}-{name}.md │
│    → 包含：问题描述、尝试的方案、为什么都失败     │
│    → 标记对应 change .state-card.md 为 BLOCKED  │
│    → 请求技术决策会议                          │
└──────────────────────────────────────────────┘
```

**阻塞报告模板**:

```markdown
# 阻塞报告: [简述]

- **日期**: YYYY-MM-DD
- **影响 Change**: #NN
- **阻塞级别**: P0 完全阻塞 / P1 有迂回方案

## 问题描述
[清晰描述障碍]

## 尝试方案
| # | 方案 | 结果 | 失败原因 |
|---|------|------|----------|
| 1 | [方案A] | ❌ | [原因] |
| 2 | [方案B] | ❌ | [原因] |

## 建议
[对下一步的建议]
```

---

## 变更记录

| 日期 | 版本 | 变更 |
|------|------|------|
| 2026-07-06 | v3.0.0-alpha.6 | 初始版本：开发环境、分支策略、提交规范、代码风格、测试分层、Ponytail 决策链、阻塞协议 |
