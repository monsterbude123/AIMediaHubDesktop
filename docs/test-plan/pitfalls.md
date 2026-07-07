# 测试避坑手册

> **文档类型**: 实战指南  
> **版本**: v3.0.0-alpha.5  
> **日期**: 2026-07-05  
> **前置阅读**: [README.md](./README.md)（测试分层策略）、[quality-gating.md](./quality-gating.md)（质量门禁）  
> **定位**: 汇总 Rust + TypeScript 双语言测试中已知的陷阱和反模式

---

## 一、文档目的

本手册记录 AIGCMediaDesktop 项目在测试实践中反复出现的问题模式。每条记录包含：

- **症状**: 出了什么问题（怎么发现的）
- **根因**: 为什么会发生
- **正确做法**: 应该怎么写
- **检测方法**: CI 或本地如何提前发现

> **重要**: 如果你在 Code Review 中发现本手册未覆盖的陷阱，请在对应的 change 目录下记录，由 doc-updater 汇总到本文档。

---

## 二、Rust 测试陷阱

### 2.1 `#[tokio::test]` 的正确用法

**症状**: 异步测试编译通过但运行时 panic "there is no reactor running"，或者多个异步测试串行执行导致超时。

**根因**:
- 未加 `#[tokio::test]` 的测试函数中调用了 `.await`
- 使用了默认的单线程 tokio runtime，多个测试共享同一个运行时

**正确做法**:

```rust
// ✅ 正确: 每个异步测试独立 runtime
#[tokio::test]
async fn test_task_submit() {
    let db = test_db().await;
    let result = submit_task(&db, "prompt").await;
    assert!(result.is_ok());
}

// ✅ 正确: 需要多线程 runtime 时显式指定
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn test_concurrent_submit() {
    // 并发测试场景
}

// ❌ 错误: 在非异步测试中使用 .await
#[test]
fn test_something() {
    let result = async_fn().await; // 编译错误!
}

// ❌ 错误: 在同步测试中 block_on
#[test]
fn test_something() {
    let rt = tokio::runtime::Runtime::new().unwrap();
    rt.block_on(async_fn()); // 可以工作，但不应这样做
}
```

**检测方法**: `cargo check` 会在非 async fn 中调用 `.await` 时报编译错误。对于 `block_on` 误用，在 Code Review 中检查。

---

### 2.2 Mock 库选择与常见陷阱

**症状**: mock 对象行为不符合预期，或者测试编译失败（trait 不满足 object safety）。

**根因与选择指南**:

| 场景 | 推荐工具 | 原因 |
|------|----------|------|
| Mock trait（有 mock 实现） | `mockall` | 自动生成 mock，编译时检查 |
| Mock HTTP 服务 | `mockito` 或 `wiremock` | 启动本地 HTTP server，更接近真实场景 |
| 简单 fake 替代 | 手写 struct | 如果只有 1-2 个方法，手写更清晰 |

**mockall 常见陷阱**:

```rust
// ❌ 陷阱 1: 忘记 .returning() 会导致 panic
#[mockall::automock]
impl MyService {
    async fn call(&self, input: &str) -> String;
}

#[tokio::test]
async fn test_bad() {
    let mut mock = MockMyService::new();
    // 没有设置期望 → 调用时 panic: "no expectation set"
    let result = mock.call("hello").await;
}

// ✅ 正确: 明确设置期望
#[tokio::test]
async fn test_good() {
    let mut mock = MockMyService::new();
    mock.expect_call()
        .with(mockall::predicate::eq("hello"))
        .times(1)
        .returning(|s| format!("echo: {}", s));

    let result = mock.call("hello").await;
    assert_eq!(result, "echo: hello");
}

// ❌ 陷阱 2: mock 对象的生命周期问题
// MockMyService 的 expect_* 返回的 guard 必须在 mock 之前 drop
fn bad_pattern() {
    let mut mock = MockMyService::new();
    let guard = mock.expect_call().returning(|_| "ok".into());
    // guard 在这里 drop → mock 调用时找不到期望
    drop(guard);
    // ...
}

// ✅ 正确: 让 guard 活到 mock 调用之后
fn good_pattern() {
    let mut mock = MockMyService::new();
    let _guard = mock.expect_call().returning(|_| "ok".into());
    // _guard 活到函数结束
    let result = block_on(mock.call("test"));
    assert_eq!(result, "ok");
}
```

**mockito 使用要点**:

```rust
// ✅ 正确: 每次测试独立 server
#[tokio::test]
async fn test_ai_provider() {
    let mut server = mockito::Server::new_async().await;
    let url = server.url();

    let _mock = server.mock("POST", "/v1/chat/completions")
        .with_status(200)
        .with_header("content-type", "application/json")
        .with_body(r#"{"choices":[{"message":{"content":"test response"}}]}"#)
        .create_async()
        .await;

    // 使用 url 发起请求...
    // server 在测试结束时自动 drop，清理 mock
}

// ❌ 错误: 多个测试共享同一个 server 实例
// 会导致 mock 期望相互干扰
```

**检测方法**: `cargo test -- --nocapture` 可以捕获 mock 不匹配时的 panic 信息。

---

### 2.3 SQLite 测试中的连接池竞争

**症状**: 测试随机失败，报 "database is locked" 或测试间数据串扰。

**根因**:
- 多个测试并发访问同一个 SQLite 文件
- 测试间未清理数据，导致后一个测试受前一个影响
- WAL 模式下未正确关闭连接

**正确做法**:

```rust
// ✅ 方案 1: 每个测试使用独立的 in-memory DB（推荐）
async fn test_db() -> SqlitePool {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("./migrations").run(&pool).await.unwrap();
    pool
}

#[tokio::test]
async fn test_create_asset() {
    let pool = test_db().await;
    // 完全隔离，无竞争
}

// ✅ 方案 2: 使用临时文件 DB（需要持久化测试）
async fn test_file_db() -> (TempDir, SqlitePool) {
    let dir = TempDir::new().unwrap();
    let path = dir.path().join("test.db");
    let pool = SqlitePool::connect(
        &format!("sqlite:{}", path.display())
    ).await.unwrap();
    sqlx::migrate!("./migrations").run(&pool).await.unwrap();
    (dir, pool) // dir 在 drop 时自动清理
}

// ✅ 方案 3: 使用 #[serial] 标记需要串行的测试
use serial_test::serial;

#[tokio::test]
#[serial] // 强制串行执行，防止竞争
async fn test_that_needs_exclusive_access() {
    // ...
}

// ❌ 错误: 使用固定路径的 SQLite 文件
#[tokio::test]
async fn test_bad() {
    let pool = SqlitePool::connect("sqlite:./test_data.db").await.unwrap();
    // 多个测试同时访问同一个文件 → "database is locked"
}

// ❌ 错误: 测试间共享连接池
static SHARED_POOL: OnceLock<SqlitePool> = OnceLock::new();
// 不同测试的数据相互干扰
```

**检测方法**: 使用 `cargo test -- --test-threads=1` 串行运行所有测试来排查竞争问题。如果串行通过但并行失败 → 测试隔离不足。

---

### 2.4 Test Fixture 目录管理

**症状**: 测试依赖的文件找不到，或者测试污染了项目的 fixtures 目录。

**根因**: 测试直接读写 `tests/fixtures/` 下的原始文件，未使用临时副本。

**正确做法**:

```rust
use tempfile::TempDir;
use std::path::PathBuf;

/// 从 fixtures 目录复制文件到临时目录，返回临时路径
fn fixture(path: &str) -> (TempDir, PathBuf) {
    let dir = TempDir::new().unwrap();
    let src = PathBuf::from("tests/fixtures").join(path);
    let dest = dir.path().join(path);
    // 确保父目录存在
    if let Some(parent) = dest.parent() {
        std::fs::create_dir_all(parent).unwrap();
    }
    std::fs::copy(&src, &dest).unwrap();
    (dir, dest)
}

#[test]
fn test_scan_directory() {
    let (_dir, path) = fixture("sample-assets/image.png");
    let result = scan_file(&path).unwrap();
    assert_eq!(result.format, "png");
    // _dir drop 时自动清理临时副本
}

// ❌ 错误: 直接操作 fixtures 原始文件
#[test]
fn test_bad() {
    let path = PathBuf::from("tests/fixtures/sample-assets/image.png");
    std::fs::remove_file(&path).unwrap(); // 破坏了 fixtures!
}
```

**Fixture 目录结构约定**:
```
tests/fixtures/
├── sample-assets/          # 测试用资产文件
│   ├── image.png
│   ├── image.jpg
│   └── video.mp4
├── manifests/              # 测试用插件 manifest
│   ├── valid-plugin.json
│   └── invalid-plugin.json
├── migrations/             # SQLite migration 测试数据
│   └── seed.sql
└── sse-events/             # SSE 事件快照
    └── task-progress.json
```

**检测方法**: `git status` 应显示 `tests/fixtures/` 无变更。如有变更 → 测试污染了 fixtures。

---

### 2.5 并发测试隔离

**症状**: 测试在高并发运行时偶发失败，单线程运行全部通过。

**根因**:
- 使用了全局可变状态（`static mut`、`OnceLock` 可变内容）
- 环境变量在测试间泄漏
- 文件系统锁未释放

**正确做法**:

```rust
// ✅ 使用 temp_env 隔离环境变量
use temp_env::with_var;

#[test]
fn test_with_custom_env() {
    with_var("AIGC_CONFIG_PATH", Some("/test/path"), || {
        let config = load_config().unwrap();
        assert_eq!(config.path, "/test/path");
    });
    // 测试结束后自动恢复原值
}

// ✅ 使用 serial_test 处理必须串行的场景
use serial_test::serial;

#[tokio::test]
#[serial]
async fn test_global_resource() {
    // 这个测试需要独占某个全局资源
}

// ❌ 错误: 直接设置环境变量
#[test]
fn test_bad() {
    std::env::set_var("AIGC_CONFIG_PATH", "/test/path");
    let config = load_config().unwrap();
    // 环境变量泄漏到后续测试!
}
```

**检测方法**: CI 中运行 `cargo test -- --test-threads=4` 多次（至少 3 次），任何一次失败都需要排查。

---

## 三、前端测试陷阱

### 3.1 jsdom 不支持的特性

**症状**: 测试中调用某些浏览器 API 时报 `Not implemented` 或返回意外值。

**jsdom 已知不支持**:

| 特性 | 表现 | 解决方案 |
|------|------|----------|
| `window.matchMedia` | 返回空对象，无法模拟媒体查询 | `vitest` 的 `css: { modules: ... }` 或手动 mock |
| `IntersectionObserver` | `Not implemented` | 在 `vitest.setup.ts` 中全局 mock |
| `ResizeObserver` | `Not implemented` | 同上 |
| `Canvas` / `WebGL` | 无法渲染 | 跳过 canvas 相关测试或使用 `canvas` npm 包 |
| `layout.getBoundingClientRect` | 返回全 0 | 手动 mock，或使用 `@testing-library` 的 `within` |
| `scrollTo` / `scrollIntoView` | 无实际效果 | 验证调用而非验证滚动位置 |
| CSS Layout (Flexbox/Grid) | 计算不准确 | 不验证布局像素值，验证 DOM 结构 |

**全局 mock 示例** (`vitest.setup.ts`):

```typescript
// vitest.setup.ts
import { vi } from "vitest";

// IntersectionObserver mock
Object.defineProperty(window, "IntersectionObserver", {
  writable: true,
  value: vi.fn().mockImplementation(() => ({
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn(),
  })),
});

// ResizeObserver mock
Object.defineProperty(window, "ResizeObserver", {
  writable: true,
  value: vi.fn().mockImplementation(() => ({
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn(),
  })),
});

// matchMedia mock
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});
```

**检测方法**: 测试报 `xxx is not a function` 或 `Not implemented` 时，检查是否是 jsdom 不支持的特性。

---

### 3.2 React 异步状态更新与 `waitFor`

**症状**: 测试报 "Unable to find element" 但元素确实在组件中渲染，或者 `act(...)` 警告。

**根因**: React 状态更新是异步的（尤其是 `useEffect`、`setState`、store 订阅），测试断言在渲染完成前执行。

**正确做法**:

```typescript
import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// ✅ 正确: 使用 waitFor 等待异步渲染
it("should show asset after loading", async () => {
  render(<AssetDetail assetId="asset-1" />);
  // 等待异步数据加载完成
  await waitFor(() => {
    expect(screen.getByText("My Asset")).toBeInTheDocument();
  });
});

// ✅ 正确: 使用 findBy* 查询（内置 waitFor）
it("should show asset with findBy", async () => {
  render(<AssetDetail assetId="asset-1" />);
  const element = await screen.findByText("My Asset");
  expect(element).toBeInTheDocument();
});

// ✅ 正确: 用户交互后用 waitFor
it("should filter after typing", async () => {
  const user = userEvent.setup();
  render(<AssetSearch />);
  await user.type(screen.getByRole("textbox"), "cat");
  await waitFor(() => {
    expect(screen.getByText("cat.png")).toBeInTheDocument();
  });
});

// ❌ 错误: 异步操作后立即断言
it("should NOT do this", () => {
  render(<AssetDetail assetId="asset-1" />);
  expect(screen.getByText("My Asset")).toBeInTheDocument();
  // 数据还没加载完!
});

// ❌ 错误: 使用 waitFor 的 timeout 太短
await waitFor(
  () => expect(screen.getByText("done")).toBeInTheDocument(),
  { timeout: 100 } // 太短，容易 flaky
);

// ✅ 正确: 合理的超时设置
await waitFor(
  () => expect(screen.getByText("done")).toBeInTheDocument(),
  { timeout: 5000 } // 对于异步操作，5s 是合理值
);
```

**检测方法**: CI 中 flaky test（时过时不过）往往是缺少 `waitFor` 或 timeout 太短。

---

### 3.3 Zustand Store 状态泄漏

**症状**: 测试 A 修改了 store 状态，导致测试 B 看到脏数据而失败。单独运行都通过。

**根因**: Zustand store 默认是模块级单例，测试间共享同一个 store 实例。

**正确做法**:

```typescript
import { useAssetStore } from "@/stores/useAssetStore";

// ✅ 方案 1: 每个测试前重置（推荐）
describe("useAssetStore", () => {
  beforeEach(() => {
    // 恢复到初始状态
    useAssetStore.setState(useAssetStore.getInitialState());
  });

  it("should add selection", () => {
    const { result } = renderHook(() => useAssetStore());
    act(() => result.current.selectAsset("a"));
    expect(result.current.selectedIds).toEqual(["a"]);
  });

  it("should start with empty selection", () => {
    const { result } = renderHook(() => useAssetStore());
    // 如果上一个测试没有清理，这里会看到 ["a"]
    expect(result.current.selectedIds).toEqual([]);
  });
});

// ✅ 方案 2: 创建隔离的 store 实例
// 在 store 定义时导出工厂函数
import { create } from "zustand";

export const createAssetStore = () =>
  create<AssetState>((set) => ({
    selectedIds: [],
    selectAsset: (id) =>
      set((state) => ({ selectedIds: [...state.selectedIds, id] })),
  }));

// 测试中使用独立实例
it("isolated store", () => {
  const useStore = createAssetStore();
  const { result } = renderHook(() => useStore());
  // 完全隔离
});

// ❌ 错误: 不重置 store 状态
describe("tests share state", () => {
  it("test A", () => {
    useAssetStore.getState().selectAsset("a");
    // store 状态被污染
  });
  it("test B", () => {
    // 看到了 test A 留下的 "a"
    expect(useAssetStore.getState().selectedIds).toEqual([]);
    // 失败!
  });
});
```

**检测方法**: 用 `--shuffle` 标志运行测试多次，顺序变化时 flaky → store 状态泄漏。

```bash
pnpm test -- --shuffle=1234  # 固定种子
pnpm test -- --shuffle       # 随机种子，多跑几次
```

---

### 3.4 Mock Tauri `invoke` 的正确方式

**症状**: 测试中 `invoke` 返回 `undefined`，或者 mock 不生效，或者 mock 在测试间泄漏。

**根因**:
- 使用了全局 `mockIPC` 但忘记清除
- mock 注册的时机晚于组件 mount
- `invoke` 的 cmd 参数不匹配

**正确做法**:

```typescript
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { invoke } from "@tauri-apps/api/tauri";

// ✅ 正确: 在 beforeAll 中注册，afterAll 中清除
describe("TaskPanel", () => {
  beforeAll(() => {
    mockIPC((cmd, args) => {
      switch (cmd) {
        case "plugin:task|submit":
          return { task_id: "task-001", status: "pending" };
        case "plugin:task|query":
          return { status: "completed", output_asset_id: "asset-001" };
        case "plugin:task|cancel":
          return { success: true };
        default:
          throw new Error(`Unhandled IPC command in test: ${cmd}`);
      }
    });
  });

  afterAll(() => {
    clearMocks();
  });

  it("should display task status", async () => {
    render(<TaskPanel taskId="task-001" />);
    await waitFor(() => {
      expect(screen.getByText("completed")).toBeInTheDocument();
    });
  });
});

// ✅ 正确: 测试内动态修改 mock 行为
it("should handle submit error", async () => {
  // 覆盖特定 cmd 的返回值
  mockIPC((cmd) => {
    if (cmd === "plugin:task|submit") {
      return { error: "rate limited" };
    }
    // 其他 cmd 走默认 mock
    throw new Error(`unexpected: ${cmd}`);
  });

  const user = userEvent.setup();
  render(<TaskSubmit />);
  await user.click(screen.getByText("Submit"));
  await waitFor(() => {
    expect(screen.getByText("rate limited")).toBeInTheDocument();
  });
});

// ❌ 错误: 忘记 clearMocks，泄漏到其他 describe
describe("Panel A", () => {
  beforeAll(() => mockIPC(/* ... */));
  // 缺少 afterAll: clearMocks!
});

describe("Panel B", () => {
  // 可能受到 Panel A mock 的影响
});

// ❌ 错误: mock 了错误的 cmd 字符串
mockIPC((cmd) => {
  if (cmd === "task:submit") { // 实际是 "plugin:task|submit"!
    return {};
  }
  throw new Error(`unhandled: ${cmd}`);
});
```

**检测方法**: 每个 `describe` 块独立运行时通过，但全量运行失败 → mock 泄漏。

---

## 四、E2E 测试陷阱

### 4.1 Playwright 与 Tauri WebView 的交互差异

**症状**: Playwright 测试通过，但在真实 Tauri WebView 中功能异常。

**根因**:
- Playwright 使用 Chromium，Tauri 在 Windows 使用 WebView2（Edge Chromium），macOS 使用 WKWebView
- IPC 机制不同：Playwright 无法模拟真实的 Tauri IPC 通道
- 某些 CSS 和 JS API 在不同 WebView 中表现不同

**缓解策略**:

| 策略 | 说明 |
|------|------|
| E2E 测试用 Mock IPC | 在 Playwright 中 mock `window.__TAURI__`，验证 UI 流程 |
| 手动冒烟测试 | 发布前在真实 Tauri 构建中跑核心旅程 |
| 条件 E2E | 部分测试标记为 `@tauri-only`，仅在真实环境中运行 |

```typescript
// Playwright E2E 中的 Tauri mock
// tests/e2e/helpers/tauri-mock.ts
export async function mockTauriIpc(page: Page) {
  await page.addInitScript(() => {
    // Mock window.__TAURI__ 对象
    window.__TAURI__ = {
      invoke: async (cmd: string, args?: any) => {
        const responses: Record<string, any> = {
          "plugin:asset|list": [{ id: "1", name: "test.png" }],
          "plugin:task|submit": { task_id: "e2e-001", status: "pending" },
        };
        if (cmd in responses) return responses[cmd];
        throw new Error(`E2E mock: unhandled IPC command "${cmd}"`);
      },
    };
  });
}
```

---

### 4.2 截图对比的跨平台确定性问题

**症状**: 同一测试在 macOS 和 Linux CI 上产生不同截图，导致 visual diff 失败。

**根因**:
- 字体渲染差异（不同 OS 的默认字体和抗锯齿算法）
- 颜色空间差异（sRGB vs Display P3）
- 窗口装饰差异（标题栏高度、圆角）
- GPU 渲染差异（如果涉及 Canvas/WebGL）

**正确做法**:

```typescript
// ✅ 正确: 仅在 Linux CI 上执行视觉回归
test.describe("Visual Regression", () => {
  test.skip(({ browserName, platform }) => {
    // 只在 CI Linux + Chromium 上执行截图对比
    return platform !== "linux" || !process.env.CI;
  });

  test("asset panel layout", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator('[data-testid="asset-panel"]'))
      .toHaveScreenshot("asset-panel.png", {
        maxDiffPixelRatio: 0.01, // 1% 容忍度
        threshold: 0.1,           // 像素差异阈值
      });
  });
});

// ✅ 正确: 避免对含文本的复杂区域截图
// 对纯结构/布局元素截图，文本内容用 DOM 断言

// ❌ 错误: 对所有平台都执行截图对比
test("screenshot everywhere", async ({ page }) => {
  await expect(page).toHaveScreenshot("full-page.png");
  // macOS vs Linux → 几乎必然失败
});
```

**检测方法**: 截图基准文件放在 `tests/e2e/screenshots/` 下。如果 CI 更新了截图 → 检查是否是平台差异而非真实 UI 变更。

---

### 4.3 Mock HTTP 层的隔离

**症状**: E2E 测试依赖真实 AI API，测试慢（10min+）、贵（消耗 token）、不稳定（网络波动）。

**根因**: E2E 测试中未 mock 后端 AI 调用。

**正确做法**:

```typescript
// ✅ 正确: E2E 测试使用 test mode 后端
// tests/e2e/helpers/setup.ts
export async function setupE2E() {
  // 1. 启动 Rust 后端，使用 --test-mode
  //    test mode 下所有 AI 调用走 ScriptedProvider
  const backend = spawn("cargo", ["run", "--", "--test-mode"], {
    env: { ...process.env, AIGC_TEST_MODE: "1" },
  });

  // 2. 等待后端就绪
  await waitForServer("http://localhost:1420/health");

  return { backend };
}

// 在 Playwright 配置中
// playwright.config.ts
export default defineConfig({
  webServer: {
    command: "cargo run -- --test-mode",
    port: 1420,
    reuseExistingServer: !process.env.CI,
  },
});

// ❌ 错误: E2E 连接真实 AI API
// 测试慢、贵、不稳定 → 违反"零网络"原则
```

**检测方法**: E2E 测试运行时间 > 5 分钟 → 检查是否有真实网络调用。

---

## 五、契约测试陷阱

### 5.1 骨架 vs 实现的分界线

**症状**: 契约测试骨架（`t.Skip` / `it.skip`）长期不被实现，积累成债务。

**根因**: 没有明确的骨架 → 实现转换的触发机制。

**正确做法**:

```rust
// ✅ 正确: 骨架有明确的 TODO 和关联的 change 编号
#[tokio::test]
#[ignore = "CONTRACT SKELETON (change-005): implement after POST /api/tasks endpoint exists"]
async fn test_contract_task_submit_happy_path() {
    todo!("implement when POST /api/tasks is ready, per change-005 spec");
}

// ❌ 错误: 无上下文的 skip
#[tokio::test]
#[ignore]
async fn test_contract_something() {
    // 被跳过，原因不明，何时实现不明
}
```

**骨架实现触发规则**:
- 关联的 change 进入实现阶段 → 骨架必须在同一 PR 中实现
- 每个 Sprint 结束 → 检查是否有超过 2 个 Sprint 未实现的骨架，标记为 P1 债务

**检测方法**: `cargo test -- --ignored` 列出所有骨架，与 change 进度对比。

---

### 5.2 `t.Skip` 的滥用风险

**症状**: 测试写了一半发现复杂就 skip，或者 CI 失败后临时 skip 但忘记恢复。

**根因**: skip 太容易，没有成本。

**反模式**:

```rust
// ❌ 反模式 1: 测试失败就 skip
#[tokio::test]
#[ignore = "flaky, skip for now"]
async fn test_contract_important_scenario() {
    // 这个测试很重要，但因为 flaky 被跳过了
}

// ❌ 反模式 2: 实现复杂就 skip
#[tokio::test]
#[ignore = "too hard to mock"]
async fn test_contract_error_recovery() {
    // 错误恢复是核心场景，不能 skip
}

// ❌ 反模式 3: 用 skip 代替修复
// PR 中被要求补充测试 → 加了个 skip 的骨架敷衍
```

**正确做法**:
- `skip` / `ignore` 只能出现在契约测试骨架中（编码前阶段）
- 一旦实现开始，骨架必须移除 skip
- flaky test 不允许 skip，必须修复根源
- Code Review 中任何新增 `skip` 必须有充分理由和明确的恢复计划

**检测方法**: CI 中统计 `#[ignore]` 数量，趋势不能上升。

---

## 六、反模式清单

> 以下反模式来自项目工程纪律，在 `.trae/rules/strict.md` 和 `AGENTS.md` 中定义，在此汇总为测试视角。

### ❌ 反模式 1: 修改测试迁就实现

```
症状: 实现改了接口返回格式，测试断言跟着改，但不检查契约是否被破坏
正确: 实现必须满足测试，不是测试去迁就实现
规则: TDD 三阶中，GREEN 阶段不改测试
```

### ❌ 反模式 2: 跳过 DRIFT CHECK

```
症状: 测试通过了就认为完成，不检查实现是否偏离 contracts/
正确: RED → GREEN → DRIFT CHECK 三步缺一不可
规则: 实现完成后必须对照 contracts/ 检查接口一致性
```

### ❌ 反模式 3: "先快修，以后重构"

```
症状: 为了快速合入，写明知有问题的代码，加 TODO 说"以后重构"
正确: TODO 必须关联 change 编号和有明确时间的计划
规则: 超过 2 个 Sprint 未处理的 TODO → P1 债务
```

### ❌ 反模式 4: 测试意外通过不追查

```
症状: 一个本应失败的测试通过了（比如 mock 没生效），直接接受
正确: 测试意外通过 = 测试可能没有真正验证目标行为
规则: 遇到意外通过的测试，必须追查根因并修复测试或 mock
```

### ❌ 反模式 5: 只测 happy path

```
症状: 测试只覆盖"一切正常"的情况，边界和错误场景留空
正确: 每个公开接口至少 1 个 happy + 1 个 error case
规则: 契约测试强制覆盖 error-case（见 README.md §G5）
```

### ❌ 反模式 6: 测试中有真实外部依赖

```
症状: 测试访问真实文件系统（非 temp）、真实网络、真实环境变量
正确: G0-G3 层测试必须零外部依赖
规则: 违反此规则 → L2 门禁不通过
```

### ❌ 反模式 7: 复制粘贴测试

```
症状: 从另一个测试复制代码，改几个参数，形成大量重复测试
正确: 使用参数化测试或 test fixtures 消除重复
Rust: 使用 rstest 的 #[case] 或 test-case crate
TS: 使用 it.each 或 describe.each
```

```rust
// ✅ 参数化测试（Rust）
use rstest::rstest;

#[rstest]
#[case("", false)]       // 空 prompt → 无效
#[case("a", true)]       // 最短有效 prompt
#[case("a cat", true)]   // 正常 prompt
#[case(&"x".repeat(10000), false)] // 超长 prompt → 无效
fn test_validate_prompt(#[case] input: &str, #[case] expected: bool) {
    assert_eq!(validate_prompt(input), expected);
}
```

```typescript
// ✅ 参数化测试（TypeScript）
it.each([
  ["", false],
  ["a", true],
  ["a cat", true],
])("validatePrompt('%s') → %s", (input, expected) => {
  expect(validatePrompt(input)).toBe(expected);
});
```

---

## 七、快速诊断流程图

```
测试失败了？
├── 是 flaky（时过时不过）？
│   ├── 单线程运行通过？ → 并发隔离问题 → §2.5 / §3.3
│   ├── 有 waitFor？timeout 太短？ → §3.2
│   └── 有外部依赖？ → §六·反模式6
│
├── 所有测试都失败？
│   ├── mock 泄漏？ → §2.2 / §3.4
│   ├── fixture 被破坏？ → §2.4
│   └── 环境变量被污染？ → §2.5
│
├── 只有特定平台失败？
│   ├── jsdom 不支持？ → §3.1
│   └── 截图差异？ → §4.2
│
├── 编译失败？
│   ├── #[tokio::test] 缺失？ → §2.1
│   └── mockall trait 不满足 object safety？ → §2.2
│
└── 测试通过了但感觉不对？
    ├── 意外通过？ → §六·反模式4
    ├── skip 太多？ → §5.2
    └── 只测了 happy path？ → §六·反模式5
```

---

## 八、附录: 推荐依赖版本

| Crate / Package | 用途 | 推荐版本 |
|-----------------|------|----------|
| `mockall` | Rust mock 框架 | `0.13` |
| `mockito` | Rust HTTP mock | `1.6` |
| `rstest` | Rust 参数化测试 + fixtures | `0.23` |
| `serial_test` | Rust 串行测试 | `3.2` |
| `tempfile` | Rust 临时文件/目录 | `3.14` |
| `temp_env` | Rust 环境变量隔离 | `0.3` |
| `vitest` | 前端测试框架 | `2.x` |
| `@testing-library/react` | React 组件测试 | `16.x` |
| `@testing-library/user-event` | 用户交互模拟 | `14.x` |
| `@tauri-apps/api` | Tauri IPC mock | 与项目 Tauri 版本一致 |
| `playwright` | E2E 测试 | `1.48+` |

---

> **最后一条**: 本手册是活的——每次踩坑后，请将新陷阱记录在对应的 change `.state-card.md` 中，由 doc-updater 同步到此文档。不要让同一个人踩两次同一个坑。
