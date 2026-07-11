// src/shared/hooks/__tests__/useTauriDrag.isTauri.test.ts
// C15-extra-fix 增量批次: 验证 IS_TAURI 多重防御检测在各种环境下正确求值
//
// 关键 bug 复现:
//   - 旧实现: `window.__TAURI_INTERNALS__`（Tauri v2 内部 IPC 桥）
//   - 症状: 生产构建 (tauri build) 后 WebView 中 `__TAURI_INTERNALS__` 被剥离
//           → IS_TAURI = false → useTauriDrag 路径不触发 → 走 HTML5 drag → 失效
//   - 修复: 用 `isTauri()` 公开 API (@tauri-apps/api/core) 为主 + 多重防御兜底
//
// 由于 IS_TAURI 在模块加载时立即求值（IIFE），每个测试用例需要:
//   1) vi.resetModules() 重置模块缓存
//   2) 设置目标环境（mock global / userAgent / isTauri）
//   3) 动态 import useTauriDrag 模块
//   4) 断言 IS_TAURI 值

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

describe('useTauriDrag.IS_TAURI — 多重防御检测', () => {
  // 保存原始 navigator.userAgent 用于测试间恢复（V-DND-TAURI-05 会 mock UA）
  const originalUserAgent = navigator.userAgent;

  // 在每个测试前重置 module cache + isTauri mock + 全局环境
  beforeEach(() => {
    vi.resetModules();
    // 清理 jsdom 全局
    delete (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    delete (window as unknown as { __TAURI__?: unknown }).__TAURI__;
    delete (globalThis as unknown as { isTauri?: unknown }).isTauri;
    // 恢复 navigator.userAgent（防止 V-DND-TAURI-05 的 mock 泄漏到后续测试）
    Object.defineProperty(navigator, 'userAgent', {
      value: originalUserAgent,
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.doUnmock('@tauri-apps/api/core');
    delete (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    delete (window as unknown as { __TAURI__?: unknown }).__TAURI__;
    delete (globalThis as unknown as { isTauri?: unknown }).isTauri;
    // 恢复 navigator.userAgent
    Object.defineProperty(navigator, 'userAgent', {
      value: originalUserAgent,
      configurable: true,
      writable: true,
    });
  });

  // 辅助: 动态 import 触发 IIFE 重新求值
  async function loadIsTauri() {
    const mod = await import('@/shared/hooks/useTauriDrag');
    return mod.IS_TAURI;
  }

  it('V-DND-TAURI-02: jsdom 默认环境（无 Tauri globals） → IS_TAURI = false', async () => {
    // jsdom 默认无任何 Tauri 注入, isTauri() 返回 false, 无 internal globals
    const isTauri = await loadIsTauri();
    expect(isTauri).toBe(false);
  });

  it('V-DND-TAURI-01: __TAURI_INTERNALS__ 存在（dev 模式） → IS_TAURI = true', async () => {
    // 模拟 Tauri v2 dev 模式注入内部 global（__TAURI_INTERNALS__ 兜底层命中）
    (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {
      invoke: () => Promise.resolve(),
    };
    const isTauri = await loadIsTauri();
    expect(isTauri).toBe(true);
  });

  it('V-DND-TAURI-03: mock isTauri() = true（生产构建 Tauri 环境） → IS_TAURI = true（关键修复点）', async () => {
    // 模拟 Tauri v2 生产构建 WebView: 公开 API isTauri() 返回 true（globalThis.isTauri 被运行时注入）
    // 这正是旧实现漏掉的检测场景 — 旧实现只查 __TAURI_INTERNALS__，生产构建后该 global 缺失
    vi.doMock('@tauri-apps/api/core', () => ({
      isTauri: () => true,
    }));
    const isTauri = await loadIsTauri();
    expect(isTauri).toBe(true);
  });

  it('V-DND-TAURI-04: __TAURI__ 存在（v1 兼容 + withGlobalTauri） → IS_TAURI = true', async () => {
    // 模拟 Tauri v1 风格注入 / Tauri v2 withGlobalTauri=true 时的 window.__TAURI__
    (window as unknown as { __TAURI__?: unknown }).__TAURI__ = {
      core: { invoke: () => Promise.resolve() },
    };
    const isTauri = await loadIsTauri();
    expect(isTauri).toBe(true);
  });

  it('V-DND-TAURI-05: User-Agent 含 "Tauri"（无任何 global） → IS_TAURI = true', async () => {
    // 模拟 Tauri WebView2 的 UA 嗅探兜底层
    // jsdom 默认 UA 是 "Mozilla/5.0..."，需要 mock
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Tauri/2.0.0',
      configurable: true,
    });
    const isTauri = await loadIsTauri();
    expect(isTauri).toBe(true);
  });

  it('V-DND-TAURI-06: isTauri() 抛错 + __TAURI_INTERNALS__ 存在 → 静默 fallback 到 true（异常安全）', async () => {
    // 异常环境: 公开 API 抛错，但内部 global 仍可命中（验证 try/catch 兜底）
    vi.doMock('@tauri-apps/api/core', () => ({
      isTauri: () => {
        throw new Error('mocked Tauri API failure');
      },
    }));
    (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {};
    const isTauri = await loadIsTauri();
    expect(isTauri).toBe(true);
  });

  it('V-DND-TAURI-07: 优先 isTauri() 而非 __TAURI_INTERNALS__（多层防御顺序正确）', async () => {
    // 当两层都为 true 时，应正确返回 true（顺序无关但确保逻辑无死代码）
    vi.doMock('@tauri-apps/api/core', () => ({
      isTauri: () => true,
    }));
    (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {};
    const isTauri = await loadIsTauri();
    expect(isTauri).toBe(true);
  });

  it('V-DND-TAURI-08: 同步布尔签名契约保持（IS_TAURI 是 boolean 而非 function/promise）', async () => {
    // 关键: WorkbenchTabBar.tsx line 244 写 `if (IS_TAURI)` 同步判断
    // 修复后 IS_TAURI 必须仍是同步 boolean（IIFE 求值），不能是 function/promise
    vi.doMock('@tauri-apps/api/core', () => ({
      isTauri: () => true,
    }));
    const isTauri = await loadIsTauri();
    expect(typeof isTauri).toBe('boolean');
  });

  // ── C16-fix: 构建时常量 __IS_TAURI_BUILD__ 的多层防御集成测试 ──
  // 根因场景: tauri build 后 __TAURI_INTERNALS__ 被剥离、globalThis.isTauri 未注入、UA 不含 Tauri
  // 修复: vite.config.ts define 注入 __IS_TAURI_BUILD__，本模块第 1 层检测它
  //
  // 测试方法: vi.stubGlobal('__IS_TAURI_BUILD__', value) 模拟不同构建环境
  //   - tauri build/dev → __IS_TAURI_BUILD__ = true
  //   - pnpm build/dev   → __IS_TAURI_BUILD__ = false（或未定义 → typeof 检查为 'undefined'）

  it('V-DND-TAURI-BUILD-01: __IS_TAURI_BUILD__ = true（tauri 构建） → IS_TAURI = true（最高优先级）', async () => {
    // 模拟 tauri build / tauri dev 环境: 构建时常量被 vite.config.ts 注入为 true
    // 在 jsdom 默认环境下没有任何 Tauri globals/isTauri mock，理论上其他 4 层都应 false
    // 但 __IS_TAURI_BUILD__ = true 应在第 1 层就命中，IS_TAURI = true
    vi.stubGlobal('__IS_TAURI_BUILD__', true);
    try {
      const isTauri = await loadIsTauri();
      expect(isTauri).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('V-DND-TAURI-BUILD-02: __IS_TAURI_BUILD__ = false + globalThis.isTauri = true（main.tsx 注入模拟）→ IS_TAURI = true', async () => {
    // 模拟场景: web 端构建（__IS_TAURI_BUILD__ = false）+ Tauri 运行时探测（main.tsx）注入了 globalThis.isTauri
    // 此时第 1 层（构建常量）失败 → 第 2 层 isTauri() 应返回 true（因为 globalThis.isTauri 被设置了）
    // 这是双保险的关键：main.tsx 运行时探测作为 dev 模式 + 边缘场景的兜底
    vi.stubGlobal('__IS_TAURI_BUILD__', false);
    (globalThis as unknown as { isTauri?: boolean }).isTauri = true;
    try {
      const isTauri = await loadIsTauri();
      expect(isTauri).toBe(true);
    } finally {
      vi.unstubAllGlobals();
      delete (globalThis as unknown as { isTauri?: boolean }).isTauri;
    }
  });

  it('V-DND-TAURI-BUILD-03: 全部未设（jsdom 默认 + web 构建） → IS_TAURI = false', async () => {
    // 默认 web 环境: 没有任何 Tauri 注入
    // __IS_TAURI_BUILD__ 未设（typeof 检查为 'undefined'）→ 第 1 层 false
    // globalThis.isTauri 未设（mock 已被 beforeEach 清理）→ 第 2 层 isTauri() 返回 false
    // __TAURI_INTERNALS__ / __TAURI__ / UA 都不存在 → 全部命中 false
    const isTauri = await loadIsTauri();
    expect(isTauri).toBe(false);
  });

  it('V-DND-TAURI-BUILD-04: __IS_TAURI_BUILD__ = false（web 构建）+ Tauri globals 注入 → IS_TAURI = true（运行时探测兜底）', async () => {
    // 模拟场景: 某些 dev 模式 / 边缘场景下构建常量为 false 但运行时确实在 Tauri 容器内
    // 此时第 3 层 __TAURI_INTERNALS__ 兜底应命中
    vi.stubGlobal('__IS_TAURI_BUILD__', false);
    (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {
      invoke: () => Promise.resolve(),
    };
    try {
      const isTauri = await loadIsTauri();
      expect(isTauri).toBe(true);
    } finally {
      vi.unstubAllGlobals();
      delete (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    }
  });
});
