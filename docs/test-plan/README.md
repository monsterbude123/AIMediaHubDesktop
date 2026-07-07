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

## 三、各层详细说明

### G0: 协议稳定性守卫

> 借鉴 REASONIX F0 "缓存守卫"的思想，验证关键协议的字节级稳定性。

**目的**: 防止无意间的协议变更破坏上下游集成。一次不经意的字段重命名或枚举值修改可能导致 SSE 客户端解析失败、插件加载失败、或数据库迁移断裂。

**测试范围**:

| 守卫项 | 验证方式 | 失败影响 |
|--------|----------|----------|
| SSE 事件格式 | JSON Schema 快照对比 | 前端/插件 SSE 解析失败 |
| 插件 manifest schema | JSON Schema 校验 + 版本兼容性矩阵 | 插件加载失败 |
| SQLite migration 往返 | `up()` → `down()` → `up()` 往返测试 | 数据库损坏/迁移卡死 |
| Tauri IPC 命令签名 | 命令名 + 参数类型快照 | 前端 invoke 调用失败 |

**工具**: Rust `#[test]` + `serde_json` 快照对比 + 自定义 migration test harness

**运行命令**:
```bash
# Rust 侧 — 协议守卫测试
cargo test --package aigc-media-core --test protocol_guard

# 前端侧 — manifest schema 校验
pnpm test:contract
```

**覆盖目标**: 每个公开协议至少 1 个正向快照 + 1 个非法输入拒绝测试。

---

### G1: Rust 单元测试

**目的**: 验证每个纯函数的正常路径、边界条件和异常路径。

**工具**: `cargo test` + `mockall` / `mockito` + `rstest` (fixture 支持)

**运行命令**:
```bash
# 全量单元测试（排除集成测试）
cargo test --lib

# 指定包
cargo test --package aigc-media-core

# 带输出
cargo test -- --nocapture

# 覆盖率
cargo llvm-cov --lib --html
```

**覆盖目标**:

| 模块类型 | 覆盖率目标 | 说明 |
|----------|-----------|------|
| 纯逻辑函数（工具函数、验证器） | 100% 行覆盖 | 每个分支、边界值 |
| 数据库 CRUD | 100% 行覆盖 | 使用内存 SQLite test mode |
| AI 服务路由 | 100% 行覆盖 | Mock HTTP layer |
| 文件扫描/IO | 90% 行覆盖 | tempfile + fixture 目录 |
| 插件系统 | 95% 行覆盖 | Mock 插件上下文 |

**关键约定**:

1. **内存 SQLite test mode**: 所有数据库测试使用 `:memory:` 连接，每次测试独立 migration
   ```rust
   // 每个测试获取独立的 in-memory DB
   fn test_db() -> SqlitePool {
       let pool = SqlitePool::connect("sqlite::memory:").unwrap();
       sqlx::migrate!("./migrations").run(&pool).unwrap();
       pool
   }
   ```

2. **Mock HTTP**: AI Provider 调用不访问网络，使用 `mockito` 或 `wiremock`
   ```rust
   // 示例：Mock OpenAI-compatible endpoint
   let mut server = mockito::Server::new();
   let mock = server.mock("POST", "/v1/chat/completions")
       .with_status(200)
       .with_body(r#"{"choices":[{"delta":{"content":"test"}}]}"#)
       .create();
   ```

3. **test fixture 目录**: 测试用文件统一放在 `tests/fixtures/` 下，用 `tempfile` 管理临时副本
   ```rust
   use tempfile::TempDir;
   let dir = TempDir::new().unwrap();
   std::fs::copy("tests/fixtures/sample.png", dir.path().join("sample.png")).unwrap();
   ```

4. **禁止真实外部调用**: 单元测试中不允许访问文件系统（除 temp dir）、网络、环境变量（除显式 mock）

---

### G2: Rust 集成测试

**目的**: 验证模块间协作——真实栈，零网络。

**工具**: `cargo test --test '*'` + Mock AI Provider + 真实 SQLite（测试文件）

**运行命令**:
```bash
# 所有集成测试
cargo test --test '*'

# 特定集成测试
cargo test --test integration

# 排除集成测试（仅单元测试）
cargo test --lib
```

**覆盖目标**: 核心业务流程 100% 覆盖。

**核心模式: ScriptedProvider**

借鉴 REASONIX 的 `scriptedProvider` 模式，构建完全确定性的 AI 响应：

```rust
// src-tauri/src/ai/testing.rs
use std::sync::Mutex;
use futures::stream;
use crate::ai::{AiProvider, AiRequest, AiResponse, AiChunk};

/// 完全确定性的 AI Provider，用于集成测试
pub struct ScriptedProvider {
    pub name: String,
    /// 每次调用的预设响应序列
    pub response_sequences: Vec<Vec<AiChunk>>,
    call_count: Mutex<usize>,
}

impl ScriptedProvider {
    pub fn new(name: &str, sequences: Vec<Vec<AiChunk>>) -> Self {
        Self {
            name: name.to_string(),
            response_sequences: sequences,
            call_count: Mutex::new(0),
        }
    }
}

impl AiProvider for ScriptedProvider {
    async fn stream_completion(
        &self,
        _request: AiRequest,
    ) -> Result<impl Stream<Item = Result<AiChunk, AiError>>, AiError> {
        let mut count = self.call_count.lock().unwrap();
        let idx = (*count).min(self.response_sequences.len() - 1);
        *count += 1;

        let chunks = self.response_sequences[idx].clone();
        Ok(stream::iter(chunks.into_iter().map(Ok)))
    }

    async fn health_check(&self) -> Result<bool, AiError> {
        Ok(true)
    }
}
```

**集成测试示例结构**:
```rust
// tests/integration/task_pipeline.rs
use aigc_media_core::ai::testing::ScriptedProvider;
use aigc_media_core::task::TaskQueue;
use aigc_media_db::test_utils::test_db;

#[tokio::test]
async fn test_submit_to_complete_pipeline() {
    // 1. 搭建测试栈
    let db = test_db().await;
    let provider = ScriptedProvider::new("test-model", vec![
        vec![AiChunk::text("generated image url: test.png")],
    ]);
    let queue = TaskQueue::new(db.clone(), provider);

    // 2. 提交任务
    let task_id = queue.submit(TaskRequest {
        prompt: "a cat".into(),
        ..Default::default()
    }).await.unwrap();

    // 3. 轮询直到完成
    let result = queue.wait_for_completion(task_id, Duration::from_secs(5))
        .await
        .unwrap();

    // 4. 验证结果
    assert_eq!(result.status, TaskStatus::Completed);
    assert!(result.output_asset_id.is_some());
}
```

**集成测试的"零网络"原则**:
- ✅ 使用真实 SQLite（文件或内存）
- ✅ 使用真实 Tauri 状态管理
- ✅ 使用 ScriptedProvider 替代 AI 调用
- ✅ 使用 tempfile 构建测试文件系统
- ❌ 不访问任何外部网络
- ❌ 不依赖真实 AI API Key
- ❌ 不依赖外部文件系统（仅 temp dir）

---

### G3: 前端组件测试

**目的**: 验证 React 组件的渲染、交互和状态管理。

**工具**: Vitest + jsdom + `@testing-library/react` + `@testing-library/user-event`

**运行命令**:
```bash
# 全量前端测试
pnpm test

# Watch 模式
pnpm test --watch

# 覆盖率
pnpm test --coverage

# 指定文件
pnpm test -- AssetPanel
```

**覆盖目标**:

| 组件/模块 | 覆盖目标 | 关键场景 |
|-----------|----------|----------|
| AssetPanel | 90% 行覆盖 | 树形展开/折叠、多选、拖拽排序 |
| PreviewPanel | 85% 行覆盖 | 图片加载态/错误态/空态、视频首帧 |
| AgentChat | 90% 行覆盖 | @asset 引用、/skill 命令、SSE 流式更新 |
| DetailPanel | 90% 行覆盖 | 三 Tab 切换、标签编辑、元数据展示 |
| BottomPanel | 85% 行覆盖 | 任务列表、进度条实时更新、取消操作 |
| Zustand Stores | 95% 行覆盖 | 状态变更、selector 缓存、跨 store 联动 |
| Hooks | 95% 行覆盖 | useTauriEvent、useAssetQuery、useTaskStream |

**测试模式**:

```typescript
// 模式 1: 组件渲染测试
// AssetPanel.test.tsx
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AssetPanel } from "@/components/AssetPanel";

describe("AssetPanel", () => {
  it("should render tree with root folders", async () => {
    render(<AssetPanel />);
    await waitFor(() => {
      expect(screen.getByText("assets")).toBeInTheDocument();
    });
  });

  it("should toggle folder on click", async () => {
    const user = userEvent.setup();
    render(<AssetPanel />);
    const folder = await screen.findByText("images");
    await user.click(folder);
    expect(screen.getByText("photo1.png")).toBeInTheDocument();
  });
});

// 模式 2: Zustand Store 测试
// useAssetStore.test.ts
import { renderHook, act } from "@testing-library/react";
import { useAssetStore } from "@/stores/useAssetStore";

describe("useAssetStore", () => {
  beforeEach(() => {
    // 每个测试前重置 store 状态，防止泄漏
    useAssetStore.setState(useAssetStore.getInitialState());
  });

  it("should add asset to selection", () => {
    const { result } = renderHook(() => useAssetStore());
    act(() => {
      result.current.selectAsset("asset-1");
    });
    expect(result.current.selectedIds).toContain("asset-1");
  });
});

// 模式 3: Mock Tauri invoke
// useTaskStream.test.ts
import { mockIPC } from "@tauri-apps/api/mocks";

beforeAll(() => {
  mockIPC((cmd, args) => {
    if (cmd === "plugin:task|submit") {
      return { task_id: "task-001", status: "pending" };
    }
    if (cmd === "plugin:task|query") {
      return { status: "completed", output_asset_id: "asset-001" };
    }
    throw new Error(`Unhandled IPC command: ${cmd}`);
  });
});

afterAll(() => {
  // 清除 mock
  mockIPC(() => { throw new Error("unmocked"); });
});
```

**Mock Tauri invoke 约定**:
- 使用 `@tauri-apps/api/mocks` 的 `mockIPC`
- 在 `beforeAll` 中注册，`afterAll` 中清除
- 每个 IPC 命令必须有明确的返回值或错误
- 未 mock 的命令应该抛出明确错误，避免静默失败

---

### G4: E2E 测试

**目的**: 验证完整的用户旅程，从 UI 操作到后端处理再回到 UI 反馈。

**工具**: Playwright + vision-audit（截图对比）

**运行命令**:
```bash
# 启动后端（test mode）
cargo run -- --test-mode &

# 运行 E2E
pnpm e2e

# 指定文件
pnpm e2e -- tests/e2e/asset-scan.spec.ts

# 带 UI 调试
pnpm e2e -- --ui

# 截图更新
pnpm e2e -- --update-snapshots
```

**覆盖目标**: 5 条核心用户旅程 100% 覆盖（见 quality-gating.md §L4）。

**核心旅程清单**:

```
旅程1: 首次使用
  启动 → 挂载文件夹 → 扫描资产 → 资产列表 → 资产详情

旅程2: AI 服务配置
  导航到AI设置 → 添加端点 → 连接验证 → 模型列表

旅程3: AIGC 生成
  文生图任务 → 队列状态 → 完成 → 自动入库 → 查看结果

旅程4: 标签管理
  查看资产 → 添加标签 → 按标签筛选 → 确认结果

旅程5: 插件集成
  启动 → 自动发现插件 → 启用 → 侧边栏菜单 → @shared 查询资产
  → 提交任务 → 事件通知 → 产出入库
```

**E2E 测试结构**:
```typescript
// tests/e2e/asset-scan.spec.ts
import { test, expect } from "@playwright/test";
import { setupTestEnvironment } from "./helpers/setup";

test.describe("Asset Scan Journey", () => {
  test.beforeEach(async () => {
    await setupTestEnvironment({
      fixtureDir: "e2e-fixtures/sample-assets",
    });
  });

  test("should scan assets and display in tree", async ({ page }) => {
    await page.goto("/");
    // 挂载文件夹
    await page.click('[data-testid="mount-folder-btn"]');
    // ... 后续验证
  });
});
```

**截图对比注意事项**:
- 仅在 CI Linux runner 上执行截图对比，避免跨平台差异
- 使用 `vision-audit` 库设置容差阈值（默认 1% 像素差异容忍）
- 截图基准文件放在 `tests/e2e/screenshots/` 下，纳入版本控制

---

### G5: 契约测试

**目的**: 验证对外接口（API、IPC 命令、插件协议）的契约稳定性。

**工具**: Rust `*_contract_test.rs` + TypeScript `*.contract.test.ts`

**运行命令**:
```bash
# Rust 契约测试
cargo test --test contracts

# TypeScript 契约测试
pnpm test:contract
```

**覆盖目标**: 每个公开接口至少 1 个 happy-path + 1 个 error-case。

**命名约定**:
- Rust: `tests/contracts/{module}_contract_test.rs`
- TypeScript: `src/__tests__/contracts/{module}.contract.test.ts`
- 测试函数: `TestContract_{Module}_{Method}_{Scenario}`

**前置门禁（核心纪律）**:
```
编码前：契约测试骨架必须存在（可为 t.Skip 标记）
→ 契约测试不是"等实现完了再补"
→ 契约测试是"写实现的导航仪"
```

**Rust 契约测试示例**:
```rust
// tests/contracts/task_api_contract_test.rs

#[tokio::test]
async fn test_contract_task_submit_happy_path() {
    // 验证 TaskSubmit 的请求/响应格式
    let req = serde_json::json!({
        "prompt": "a beautiful sunset",
        "model": "stable-diffusion-xl",
        "params": { "width": 1024, "height": 1024 }
    });

    let response = test_app()
        .post("/api/tasks")
        .json(&req)
        .send()
        .await;

    assert_eq!(response.status(), 202);
    let body: serde_json::Value = response.json().await;
    assert!(body.get("task_id").is_some());
    assert_eq!(body["status"], "pending");
}

#[tokio::test]
async fn test_contract_task_submit_missing_prompt() {
    let req = serde_json::json!({
        "model": "stable-diffusion-xl"
    });

    let response = test_app()
        .post("/api/tasks")
        .json(&req)
        .send()
        .await;

    assert_eq!(response.status(), 422);
    let body: serde_json::Value = response.json().await;
    assert!(body["error"].as_str().unwrap().contains("prompt"));
}
```

**契约测试骨架约定**:
```rust
// 编码前：骨架必须存在
#[tokio::test]
#[ignore = "CONTRACT SKELETON: implement after task API is built"]
async fn test_contract_task_cancel_in_progress() {
    // TODO: 验证取消进行中任务的契约
    todo!("implement when task cancel API is ready");
}
```

---

### G6: 静态分析

**目的**: 在编译前拦截代码风格、类型错误和潜在 bug。

**工具**: cargo fmt + cargo clippy + tsc + eslint

**运行命令**:
```bash
# Rust
cargo fmt --check
cargo clippy -- -D warnings
cargo audit

# TypeScript
pnpm typecheck        # tsc --noEmit
pnpm lint             # eslint
pnpm lint --fix       # 自动修复
npm audit             # 依赖漏洞扫描
```

**通过标准**: 见 quality-gating.md §L1（0 errors, 0 warnings）。

**关键配置**（与 quality-gating.md 一致）:
- Rust: `unwrap_used = "deny"`, `expect_used = "deny"`, `wildcard_enum_match_arm = "deny"`
- TypeScript: `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `exactOptionalPropertyTypes: true`
- ESLint: `no-explicit-any: error`, `no-empty: error`

---

### G7: 本地预检查

**目的**: 在 push 前本地运行快速门禁，拦截约 80% 的 CI 失败。

**工具**: `scripts/pre-push.ps1`

**运行命令**:
```powershell
# Windows (PowerShell)
powershell -File scripts/pre-push.ps1

# 或使用快捷 npm script
pnpm pre-push
```

**pre-push.ps1 应包含**:
```powershell
# scripts/pre-push.ps1
$ErrorActionPreference = "Stop"

Write-Host "=== L1: Format Check ===" -ForegroundColor Cyan
cargo fmt --check
if ($LASTEXITCODE -ne 0) { throw "cargo fmt failed" }

Write-Host "=== L1: Clippy ===" -ForegroundColor Cyan
cargo clippy -- -D warnings
if ($LASTEXITCODE -ne 0) { throw "cargo clippy failed" }

Write-Host "=== L1: TypeScript ===" -ForegroundColor Cyan
pnpm typecheck
if ($LASTEXITCODE -ne 0) { throw "tsc failed" }

Write-Host "=== L2: Core Unit Tests ===" -ForegroundColor Cyan
cargo test --package aigc-media-core --package aigc-media-db
if ($LASTEXITCODE -ne 0) { throw "core tests failed" }

Write-Host "=== L2: Frontend Tests ===" -ForegroundColor Cyan
pnpm test --run
if ($LASTEXITCODE -ne 0) { throw "frontend tests failed" }

Write-Host "`nAll pre-push checks passed!" -ForegroundColor Green
```

**设计思想**（借鉴 REASONIX）: CI 反馈太慢（3-8 分钟），通过本地预检把 80% 的问题拦截在提交前。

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

## 五、Mock Provider 模式详解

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

## 七、7 维度验收打分表

> 每个 change 完成时使用此表打分，总分 ≥ 4.0 方可通过验收。

| 维度 | 权重 | 底线 | 评分依据 |
|------|------|------|----------|
| **Spec 对齐** | 20% | ≥ 3.0 | 实现是否完全覆盖 spec.md 中的需求，无遗漏无超出 |
| **契约一致** | 20% | ≥ 3.0 | 契约测试全部通过，接口签名与 contracts/ 一致 |
| **测试质量** | 15% | ≥ 3.0 | 覆盖率达标，测试用例覆盖 happy/error/edge，无 flaky test |
| **代码质量** | 15% | ≥ 3.0 | L1 门禁通过，Code Review 检查清单全部打勾 |
| **文档一致** | 10% | ≥ 3.0 | 代码变更在对应模块文档中有记录，交叉引用有效 |
| **安全** | 10% | **≥ 4.0（一票否决）** | 无已知漏洞，插件隔离有效，API Key 不硬编码 |
| **影响面** | 10% | ≥ 3.0 | 变更未破坏已有功能，回归测试通过 |
| **总分** | **100%** | **≥ 4.0** | 加权平均 |

**安全一票否决**: 安全维度 < 4.0 → 直接不批准，无论其他维度得分如何。

---

## 八、与 quality-gating.md 的配合

```
quality-gating.md                      README.md (本文档)
─────────────────                      ─────────────────
定义"什么标准才过":                      定义"怎么测":

L1 编译门:                              G6 静态分析 + G7 本地预检查
  cargo check / tsc 0 errors           → 工具配置、运行命令、IDE 集成

L2 代码门:                              G0 协议守卫 + G1 Rust 单元 + G3 前端组件
  cargo test / vitest 全部通过          → 命名约定、Mock 模式、fixture 管理
  覆盖率 >80%                           → 覆盖率目标细分

L3 集成门:                              G2 Rust 集成 + G5 契约测试
  集成测试 + API 合约测试通过            → ScriptedProvider 模式、契约测试骨架
  模块 DOD                              → 集成测试编写规范

L4 发布门:                              G4 E2E 测试
  E2E + 打包 + 安全扫描                  → Playwright 配置、核心旅程定义
```

**简单来说**: quality-gating.md 告诉你"门在哪儿、门槛多高"，本文档告诉你"怎么跨过去"。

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
