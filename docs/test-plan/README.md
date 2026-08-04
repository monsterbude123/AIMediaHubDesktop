---
layer: fact
---

# 测试分层策略总纲

> **文档类型**: 测试工程规范  
> **版本**: v3.0.0-alpha.5  
> **日期**: 2026-07-05  
> **前置阅读**: [quality-gating.md](./quality-gating.md)（质量门禁体系）  
> **定位**: 本文档讲"**怎么测**"，quality-gating.md 讲"**什么标准才过**"

---

## 一、文档关系说明

```
quality-gating.md              ← "什么标准才过" — L1-L4 门禁阈值、DOD、债务红线
        ↓ 回答 "达到什么标准"
README.md (本文档)              ← "怎么测" — 分层架构、工具链、命名约定、Mock 模式
        ↓ 回答 "具体怎么写/跑"
pitfalls.md                    ← "哪些坑别踩" — Rust/TS/E2E/契约测试反模式
```

- **quality-gating.md** 是"裁判"——定义每个门禁的检查项和通过标准
- **本文档**是"教练"——告诉开发者每一层测试怎么写、用什么工具、覆盖到什么程度
- **pitfalls.md** 是"警示牌"——汇总常见错误和反模式

---

## 二、测试架构总览（8 层金字塔）

```
┌──────────────────────────────────────────────────────────────────┐
│                    AIGCMediaDesktop 测试金字塔                      │
│                                                                    │
│  G7: 本地预检查   ┌──────────┐                                     │
│  pre-push.ps1     │  pre-push │  ← 提交前本地门禁，拦截 80% CI 失败   │
│                   ├──────────┤                                     │
│  G6: 静态分析    ┌┤ fmt+lint  │  ← cargo fmt/clippy + tsc + eslint  │
│                 │├──────────┤                                     │
│  G5: 契约测试   ┌┤│ contract  │  ← Rust *_contract_test + TS *.contract.test │
│                 ││├──────────┤                                     │
│  G4: E2E 测试   ┌┤││  E2E    │  ← Playwright + vision-audit        │
│                 │││├──────────┤                                     │
│  G3: 前端组件   ┌┤│││  Vitest │  ← Vitest + jsdom + testing-library│
│                 ││││├──────────┤                                     │
│  G2: Rust 集成  ┌┤││││ 集成   │  ← cargo test --test '*' + Mock AI │
│                 │││││├──────────┤                                     │
│  G1: Rust 单元  ┌┤│││││ 单元   │  ← cargo test + #[cfg(test)]      │
│                 ││││││├──────────┤                                     │
│  G0: 协议守卫   ┌┤││││││ 协议   │  ← SSE/Manifest/Schema/IPC 稳定性  │
│                 │││││││├──────────┤                                     │
│                 ▼▼▼▼▼▼▼          │                                     │
│              频率: 每次保存 → 每次提交 → 每次 PR → 每次发布              │
└──────────────────────────────────────────────────────────────────┘
```

### 各层与 quality-gating.md 门禁对应

| 测试层 | 对应门禁 | 触发时机 |
|--------|----------|----------|
| G0-G1 | L2 代码门 | 每次提交 |
| G2-G3 | L2/L3 代码门/集成门 | 每次 PR |
| G4-G5 | L3 集成门 | 模块完成 / PR target=main |
| G6 | L1 编译门 | 每次保存 / pre-commit |
| G7 | L1 编译门（本地模拟） | 手动运行，push 前 |

---

## 四、测试命名约定

### Rust

| 测试类型 | 文件位置 | 命名规范 | 示例 |
|----------|----------|----------|------|
| 单元测试 | `src/{module}.rs` 内 `#[cfg(test)] mod tests` | `fn test_{function}_{scenario}` | `fn test_parse_prompt_empty_input()` |
| 集成测试 | `tests/integration/{name}_e2e_test.rs` | `fn test_{flow}_{scenario}` | `fn test_task_submit_to_complete()` |
| 契约测试 | `tests/contracts/{module}_contract_test.rs` | `fn test_contract_{module}_{method}_{scenario}` | `fn test_contract_task_submit_happy_path()` |
| 协议守卫 | `tests/protocol/{guard}_guard_test.rs` | `fn test_guard_{protocol}_{scenario}` | `fn test_guard_sse_event_format()` |

### TypeScript

| 测试类型 | 文件位置 | 命名规范 | 示例 |
|----------|----------|----------|------|
| 组件测试 | `src/__tests__/{ComponentName}.test.tsx` | `describe("{ComponentName}", ...)` | `describe("AssetPanel", ...)` |
| Hook 测试 | `src/__tests__/{hookName}.test.ts` | `describe("{hookName}", ...)` | `describe("useTaskStream", ...)` |
| Store 测试 | `src/__tests__/stores/{storeName}.test.ts` | `describe("{storeName}", ...)` | `describe("useAssetStore", ...)` |
| 工具函数测试 | `src/__tests__/{module}.test.ts` | `describe("{functionName}", ...)` | `describe("formatFileSize", ...)` |
| 契约测试 | `src/__tests__/contracts/{module}.contract.test.ts` | `describe("Contract: {module}", ...)` | `describe("Contract: task-api", ...)` |

---

### 设计思想

AI 调用的测试面临两个核心挑战：
1. **网络依赖**: 真实 API 调用慢、贵、不稳定
2. **非确定性**: 同样的 prompt 可能返回不同结果

**解决方案**: ScriptedProvider — 完全确定性的 AI Provider 替代。

```
┌─────────────────────────────────────────────────────────┐
│                    ScriptedProvider                       │
│                                                           │
│  response_sequences: Vec<Vec<AiChunk>>                   │
│  ┌─────────────────────────────────────────┐             │
│  │ call 0 → [Chunk("thinking..."),          │             │
│  │           Chunk(r#"{"tool":"bash"}"#),   │             │
│  │           Chunk("done")]                 │             │
│  │ call 1 → [Chunk("simple response")]      │             │
│  │ call 2 → [Chunk("error: rate limit")]    │             │
│  └─────────────────────────────────────────┘             │
│                                                           │
│  call_count: Mutex<usize>  ← 线程安全调用计数              │
│                                                           │
│  行为:                                                     │
│   第 N 次调用 → 返回 response_sequences[N]                │
│   超出序列 → 返回最后一个序列（循环复用）                    │
│   空序列 → panic（测试设计错误）                            │
└─────────────────────────────────────────────────────────┘
```

### Rust 实现要点

```rust
// 关键设计决策:
// 1. 使用 Mutex<usize> 而非 AtomicUsize —
//    需要在读取后递增，两步操作必须是原子的
// 2. response_sequences 按调用次数索引 —
//    测试可以精确控制每次调用的响应
// 3. 序列耗尽时复用最后一个 —
//    避免测试因意外多次调用而 panic
// 4. AiProvider trait 实现与真实 Provider 完全相同 —
//    集成测试代码无需修改
```

### 使用场景

| 场景 | response_sequences 设计 |
|------|------------------------|
| 单次调用成功 | `[vec![AiChunk::text("ok")]]` |
| 多轮对话 | `[vec![...round1], vec![...round2]]` |
| 失败后重试 | `[vec![AiChunk::error("503")], vec![AiChunk::text("ok")]]` |
| 超时模拟 | `[vec![]]`（空流 = 连接成功但无响应） |
| 流式响应 | `[vec![Chunk("H"), Chunk("el"), Chunk("lo")]]` |

---

## 六、覆盖率目标总表

| 范围 | 目标 | 测量工具 | 阻断级别 |
|------|------|----------|----------|
| 核心路径（任务队列、资产扫描、AI 路由、插件加载） | **100%** | `cargo llvm-cov` / `vitest --coverage` | 🔴 阻断 |
| 整体后端 | **> 80%** | `cargo llvm-cov` | 🔴 阻断 |
| 整体前端 | **> 80%** | `vitest --coverage` | 🔴 阻断 |
| 契约接口 | **100%** (每个接口 1+happy + 1+error) | 人工 + CI 计数 | 🔴 阻断 |
| E2E 核心旅程 | **100%** (5 条旅程) | Playwright | 🔴 阻断（发布前） |

**覆盖率不达标的处理**: 见 quality-gating.md §5（债务管理策略）— 覆盖率不足属于 P1 高优先级债务，当前 Sprint 内修复。

---

## 九、工具链速查

| 类别 | Rust 侧 | TypeScript 侧 |
|------|---------|---------------|
| 编译检查 | `cargo check` | `tsc --noEmit` |
| Lint | `cargo clippy` | `eslint` |
| 格式化 | `cargo fmt` | `prettier` |
| 单元测试 | `cargo test --lib` | `vitest` |
| 集成测试 | `cargo test --test '*'` | — |
| 契约测试 | `cargo test --test contracts` | `vitest -- contracts` |
| E2E 测试 | — | `playwright` |
| 覆盖率 | `cargo llvm-cov` | `vitest --coverage` |
| 基准测试 | `criterion` | — |
| 依赖审计 | `cargo audit` | `npm audit` |
| 未使用依赖 | `cargo udeps` | `knip` |
| 循环依赖 | `cargo tree --invert` | `madge` |
| 本地预检 | `scripts/pre-push.ps1` | `pnpm pre-push` |

---

> **核心原则**: 测试分层不是为了"凑覆盖率数字"，而是为了"在正确的层级发现正确的问题"。单元测试发现逻辑错误，集成测试发现协作错误，E2E 发现用户体验断裂，契约测试防止接口漂移。每一层各司其职，不越界不缺失。
