import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// ponytail: @vitejs/plugin-react 4.x 在 jsdom 测试环境下注入 react-refresh preamble 检查 + $RefreshReg$/$RefreshSig$ 调用，
// 需要在 window 上标记 __vite_plugin_react_preamble_installed__ 并提供 stub $Refresh* 函数，
// 否则 babel 注入的 $RefreshSig$(...) 会因函数未定义而抛 "is not a function"
// | 触发条件: 若 @vitejs/plugin-react 升级到 5+ 或改用 plugin-react-swc，可移除此段
// | 添加日期: 2026-07-07
Object.defineProperty(window, '__vite_plugin_react_preamble_installed__', {
  writable: true,
  configurable: true,
  value: true,
});
Object.defineProperty(window, '$RefreshReg$', {
  writable: true,
  configurable: true,
  value: () => {},
});
Object.defineProperty(window, '$RefreshSig$', {
  writable: true,
  configurable: true,
  value: () => (type: unknown) => type,
});

// ── jsdom 不支持的特性 mock (pitfalls.md §3.1) ──

// IntersectionObserver mock
Object.defineProperty(window, 'IntersectionObserver', {
  writable: true,
  value: vi.fn().mockImplementation(() => ({
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn(),
  })),
});

// ResizeObserver mock
Object.defineProperty(window, 'ResizeObserver', {
  writable: true,
  value: vi.fn().mockImplementation(() => ({
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn(),
  })),
});

// matchMedia mock
Object.defineProperty(window, 'matchMedia', {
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

// scrollTo mock
window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;

// ponytail: jsdom 不实现 EventSource，但 02/09/12 等模块通过 sse-bridge.ts 消费 EventSource
// 这里提供最小可用的 mock（close/addEventListener/removeEventListener），
// 真实测试中通过 vi.mock('@/shared/sse-bridge') 完全替换 EventSource 副作用
// | 触发条件: 若 jsdom 升级到原生支持 EventSource 可移除此段
// | 添加日期: 2026-07-10
class EventSourceMock {
  url: string;
  readyState = 0;
  onerror: ((e: Event) => void) | null = null;
  onopen: ((e: Event) => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  private listeners = new Map<string, Set<EventListener>>();

  constructor(url: string) {
    this.url = url;
  }
  addEventListener(type: string, listener: EventListener): void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(listener);
  }
  removeEventListener(type: string, listener: EventListener): void {
    this.listeners.get(type)?.delete(listener);
  }
  dispatchEvent(event: Event): boolean {
    const set = this.listeners.get(event.type);
    if (set) for (const fn of set) fn(event);
    return true;
  }
  close(): void {
    this.readyState = 2;
    this.listeners.clear();
  }
}
Object.defineProperty(window, 'EventSource', {
  writable: true,
  configurable: true,
  value: EventSourceMock,
});
Object.defineProperty(globalThis, 'EventSource', {
  writable: true,
  configurable: true,
  value: EventSourceMock,
});

// ponytail: jsdom 默认的 requestAnimationFrame 异步调度在多测试并发时易错过断言窗口，
// 改为同步执行（回调立即触发）保证基于 RAF 的拖拽/动画测试在 vitest run 下稳定通过
// | 触发条件: 若 jsdom 升级或测试改用 await flushPromises 等待 RAF，可移除此段
// | 添加日期: 2026-07-07
let rafIdCounter = 0;
Object.defineProperty(window, 'requestAnimationFrame', {
  writable: true,
  configurable: true,
  value: (cb: FrameRequestCallback) => {
    const id = ++rafIdCounter;
    queueMicrotask(() => cb(performance.now()));
    return id;
  },
});
Object.defineProperty(window, 'cancelAnimationFrame', {
  writable: true,
  configurable: true,
  value: (_id: number) => {},
});
