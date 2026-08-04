---
layer: process
---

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

## 二、Rust 测试陷阱（5 节）

完整内容 → 详见各 §2.1-§2.5 子节（async/runtime、Mock 库、SQLite 池、Fixture、并发隔离）

## 三、前端测试陷阱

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

## 四、E2E 测试陷阱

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
