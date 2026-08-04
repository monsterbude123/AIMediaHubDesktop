// src/shared/utils/__tests__/tauriDetect.test.ts
// 回归测试 — C16-fix 引入的 Tauri v2 运行时探测。
//
// 覆盖三类探测路径 + side-effect（globalThis.isTauri 注入）。
// 该模块被 main.tsx 顶部 import 触发副作用，是 useTauriDrag / useTauri* 链路
// 的"开关"——探测失败会导致下游所有 Tauri 通道失效但 UI 仍渲染，引发静默故障。

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

type Internals = { invoke?: unknown; transformCallback?: unknown };
type WindowLike = {
  __TAURI_INTERNALS__?: Internals;
  __TAURI_IPC__?: unknown;
  __TAURI__?: unknown;
};

function resetTauriGlobals(): void {
  delete (window as WindowLike).__TAURI_INTERNALS__;
  delete (window as WindowLike).__TAURI_IPC__;
  delete (window as WindowLike).__TAURI__;
  delete (globalThis as { isTauri?: boolean }).isTauri;
}

async function loadFreshModule(): Promise<
  typeof import('../tauriDetect')
> {
  vi.resetModules();
  return import('../tauriDetect');
}

describe('tauriDetect — detectTauriRuntime', () => {
  beforeEach(() => {
    resetTauriGlobals();
  });
  afterEach(() => {
    resetTauriGlobals();
  });

  it('window 完全无 Tauri global 时返回 false', async () => {
    const { detectTauriRuntime } = await loadFreshModule();
    expect(detectTauriRuntime()).toBe(false);
  });

  it('Tauri v2 命中：window.__TAURI_INTERNALS__.invoke 是 function → true', async () => {
    (window as WindowLike).__TAURI_INTERNALS__ = {
      invoke: () => undefined,
      transformCallback: () => 0,
    };
    const { detectTauriRuntime } = await loadFreshModule();
    expect(detectTauriRuntime()).toBe(true);
  });

  it('__TAURI_INTERNALS__ 存在但 invoke 不是 function → false（fall-through）', async () => {
    (window as WindowLike).__TAURI_INTERNALS__ = { invoke: 'not-a-function' };
    const { detectTauriRuntime } = await loadFreshModule();
    expect(detectTauriRuntime()).toBe(false);
  });

  it('兜底命中：只有 window.__TAURI_IPC__ → true', async () => {
    (window as WindowLike).__TAURI_IPC__ = { postMessage: () => undefined };
    const { detectTauriRuntime } = await loadFreshModule();
    expect(detectTauriRuntime()).toBe(true);
  });

  it('兜底命中：只有 window.__TAURI__（v1 风格 / v2 withGlobalTauri=true） → true', async () => {
    (window as WindowLike).__TAURI__ = { invoke: () => undefined };
    const { detectTauriRuntime } = await loadFreshModule();
    expect(detectTauriRuntime()).toBe(true);
  });
});

describe('tauriDetect — injectTauriFlag (side-effect)', () => {
  beforeEach(() => {
    resetTauriGlobals();
  });
  afterEach(() => {
    resetTauriGlobals();
  });

  it('检测为 false 时不写入 globalThis.isTauri', async () => {
    const { injectTauriFlag } = await loadFreshModule();
    injectTauriFlag();
    expect((globalThis as { isTauri?: boolean }).isTauri).toBeUndefined();
  });

  it('检测为 true 时同步设置 globalThis.isTauri = true', async () => {
    (window as WindowLike).__TAURI_INTERNALS__ = { invoke: () => undefined };
    const { injectTauriFlag } = await loadFreshModule();
    injectTauriFlag();
    expect((globalThis as { isTauri?: boolean }).isTauri).toBe(true);
  });

  it('__TAURI_IPC__ 兜底路径也能注入 isTauri', async () => {
    (window as WindowLike).__TAURI_IPC__ = {};
    const { injectTauriFlag } = await loadFreshModule();
    injectTauriFlag();
    expect((globalThis as { isTauri?: boolean }).isTauri).toBe(true);
  });
});