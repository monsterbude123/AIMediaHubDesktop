// src/__tests__/main.test.ts
// C16-fix: 验证 main.tsx 的 Tauri 运行时探测 side effect
//
// 根因: tauri build 后 globalThis.isTauri 未注入 → useTauriDrag 的 isTauri() 路径失败
// 修复: main.tsx 顶部 import './shared/utils/tauriDetect' → 模块加载时同步执行 detectTauriRuntime()
//      如果命中 window.__TAURI_INTERNALS__.invoke / __TAURI_IPC__ / __TAURI__ 任一 → 设置 globalThis.isTauri = true
//
// 测试方法:
//   1) vi.mock 拦截 main.tsx 的所有重依赖（React DOM / ThemeProvider / etc.）— 避免实际副作用
//   2) beforeEach: vi.resetModules() + 清理 window globals + globalThis.isTauri
//   3) 动态 import('../main') 触发模块加载 → tauriDetect.ts 的 injectTauriFlag() 同步执行
//   4) 断言 globalThis.isTauri 的值

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// ── 拦截 main.tsx 的所有重依赖 ──
// 防止 React DOM 渲染、ThemeProvider 初始化、QueryClient 创建等副作用
vi.mock('react-dom/client', () => ({
  default: {
    createRoot: () => ({
      render: vi.fn(),
    }),
  },
  // 同时提供命名导出，以防 main.tsx 或其他模块使用 import { ... }
  createRoot: () => ({
    render: vi.fn(),
  }),
}));

vi.mock('next-themes', () => ({
  default: {
    ThemeProvider: ({ children }: { children: React.ReactNode }) => children,
  },
  ThemeProvider: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('@tanstack/react-query', () => ({
  QueryClient: class MockQueryClient {
    constructor(_opts?: unknown) {
      // noop
    }
  },
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('react-router-dom', () => ({
  BrowserRouter: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('../components/ErrorBoundary', () => ({
  ErrorBoundary: ({ children }: { children: React.ReactNode }) => children,
  GlobalErrorFallback: () => null,
}));

vi.mock('../support/feedbackNotifier', () => ({
  installGlobalErrorCapture: vi.fn(),
  reportApiError: vi.fn(),
}));

vi.mock('../shared/api-client', () => ({
  apiClient: {
    config: {
      onApiError: undefined,
    },
  },
}));

vi.mock('../shared/module-registry', () => ({
  registerAllModules: vi.fn(),
}));

vi.mock('../App', () => ({
  default: () => null,
}));

describe('main.tsx — C16-fix Tauri 运行时探测 side effect', () => {
  beforeEach(() => {
    // 重置模块缓存（确保每个测试用例都重新加载 main.tsx → tauriDetect.ts）
    vi.resetModules();
    // 清理所有可能的 Tauri globals
    delete (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    delete (window as unknown as { __TAURI_IPC__?: unknown }).__TAURI_IPC__;
    delete (window as unknown as { __TAURI__?: unknown }).__TAURI__;
    delete (globalThis as unknown as { isTauri?: unknown }).isTauri;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    delete (window as unknown as { __TAURI_IPC__?: unknown }).__TAURI_IPC__;
    delete (window as unknown as { __TAURI__?: unknown }).__TAURI__;
    delete (globalThis as unknown as { isTauri?: unknown }).isTauri;
  });

  // 辅助: 动态 import main.tsx 触发模块加载（tauriDetect.ts 顶层副作用同步执行）
  async function loadMain() {
    await import('../main');
  }

  it('V-MAIN-01: __TAURI_INTERNALS__.invoke 存在 → globalThis.isTauri 被设置（关键修复路径）', async () => {
    // 模拟 Tauri v2 IPC 桥注入（生产构建下 invoke 是真实 IPC 入口）
    (window as unknown as { __TAURI_INTERNALS__?: { invoke: unknown } }).__TAURI_INTERNALS__ = {
      invoke: () => Promise.resolve(),
    };
    await loadMain();
    // 关键断言: globalThis.isTauri 已被同步设置为 true
    // 这样下游 useTauriDrag 导入求值时，@tauri-apps/api/core 的 isTauri() 能正确返回 true
    expect((globalThis as unknown as { isTauri?: boolean }).isTauri).toBe(true);
  });

  it('V-MAIN-02: __TAURI_IPC__ 存在 → globalThis.isTauri 被设置（兜底层 1）', async () => {
    // 模拟部分 Tauri 版本使用 __TAURI_IPC__ 作为 IPC 通道
    (window as unknown as { __TAURI_IPC__?: unknown }).__TAURI_IPC__ = {};
    await loadMain();
    expect((globalThis as unknown as { isTauri?: boolean }).isTauri).toBe(true);
  });

  it('V-MAIN-03: __TAURI__ 存在 → globalThis.isTauri 被设置（兜底层 2，v1 兼容）', async () => {
    // 模拟 Tauri v1 风格注入 / v2 withGlobalTauri=true 时的 __TAURI__ global
    (window as unknown as { __TAURI__?: unknown }).__TAURI__ = {
      core: { invoke: () => Promise.resolve() },
    };
    await loadMain();
    expect((globalThis as unknown as { isTauri?: boolean }).isTauri).toBe(true);
  });

  it('V-MAIN-04: 默认 jsdom（无任何 Tauri 全局） → globalThis.isTauri 不被设置', async () => {
    // 默认 web 端环境: 没有 Tauri 注入
    await loadMain();
    // 关键断言: globalThis.isTauri 保持 undefined（不是 false，而是未设置）
    expect((globalThis as unknown as { isTauri?: boolean }).isTauri).toBeUndefined();
  });

  it('V-MAIN-05: __TAURI_INTERNALS__ 存在但 invoke 不是 function → 不设置（防御性）', async () => {
    // 边界场景: __TAURI_INTERNALS__ 存在但结构异常（不是有效 Tauri 环境）
    (window as unknown as { __TAURI_INTERNALS__?: Record<string, unknown> }).__TAURI_INTERNALS__ = {
      // 故意不提供 invoke 字段（仅提供 metadata 模拟结构异常）
      metadata: {},
    };
    await loadMain();
    // 关键断言: 因为 invoke 不是 function，第 1 优先层失败；其他 Tauri globals 也未设置
    // 所以 globalThis.isTauri 保持 undefined
    expect((globalThis as unknown as { isTauri?: boolean }).isTauri).toBeUndefined();
  });
});
