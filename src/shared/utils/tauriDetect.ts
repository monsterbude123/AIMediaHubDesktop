// src/shared/utils/tauriDetect.ts
// C16-fix: Tauri v2 运行时探测 — 独立模块供 main.tsx 在 React 渲染前同步执行
//
// 背景: Tauri v2 + withGlobalTauri=true 生产构建下：
//   1. globalThis.isTauri 在某些构建配置下未被注入（@tauri-apps/api/core isTauri() 返回 false）
//   2. window.__TAURI_INTERNALS__ 在生产构建被剥离/重命名
//   3. window.__TAURI__ 只有 Tauri v1 才有
//   4. Tauri v2 WebView2 默认 UA 不含 "Tauri"（实际是 `Mozilla/5.0 ... Chrome/...`）
// 兜底探测: 检查 window.__TAURI_INTERNALS__.invoke / window.__TAURI_IPC__ / window.__TAURI__
// 命中任意一个 → 同步设置 globalThis.isTauri = true，让 @tauri-apps/api/core 的 isTauri() 在下游能返回 true
//
// 调用方: main.tsx 顶部 `import './shared/utils/tauriDetect';` 即可触发 side effect
// 测试方: src/__tests__/main.test.ts 通过动态 import + setup window globals 验证

/**
 * 同步检测当前是否运行在 Tauri 容器内
 * - 第 1 优先: Tauri v2 IPC 桥内部 global（__TAURI_INTERNALS__.invoke 是 function）
 * - 第 2 兜底: __TAURI_IPC__（部分 Tauri 版本使用此 global 作为 IPC 通道）
 * - 第 3 兜底: __TAURI__（Tauri v1 风格 / v2 withGlobalTauri=true 注入）
 */
export function detectTauriRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    __TAURI_INTERNALS__?: { invoke?: unknown; transformCallback?: unknown };
    __TAURI_IPC__?: unknown;
    __TAURI__?: unknown;
  };
  if (w.__TAURI_INTERNALS__ && typeof w.__TAURI_INTERNALS__.invoke === 'function') {
    return true;
  }
  if (w.__TAURI_IPC__ !== undefined) return true;
  if (w.__TAURI__ !== undefined) return true;
  return false;
}

/**
 * 副作用函数: 如果检测到 Tauri 环境，同步设置 globalThis.isTauri = true
 * 必须在所有 useTauriDrag 导入求值之前完成（同步代码）
 */
export function injectTauriFlag(): void {
  if (detectTauriRuntime()) {
    (globalThis as unknown as { isTauri: boolean }).isTauri = true;
  }
}

// 模块加载时自动执行（main.tsx 顶部 import 即触发）
// #region debug-point A:tauriDetect-load
try {
  injectTauriFlag();
  console.log('[DBG-tauriDetect] module-loaded', {
    hasINTERNALS: typeof (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ !== 'undefined',
    hasIPC: typeof (window as unknown as { __TAURI_IPC__?: unknown }).__TAURI_IPC__ !== 'undefined',
    hasTAURI: typeof (window as unknown as { __TAURI__?: unknown }).__TAURI__ !== 'undefined',
    globalThisIsTauri: (globalThis as unknown as { isTauri?: boolean }).isTauri,
  });
} catch (e) {
  console.error('[DBG-tauriDetect] CRASH at module load', e);
}
// #endregion
