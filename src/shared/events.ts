// src/shared/events.ts
// 事件总线 — 基于 EventTarget + CustomEvent，类型安全

import type { ScannerProgress, ScanCompletedSummary, ScanErrorSummary } from './types/asset';

export type EventPayloads = {
  'plugin:enabled': { plugin_id: string };
  'plugin:disabled': { plugin_id: string };
  'scan:progress': ScannerProgress;
  'scan:completed': ScanCompletedSummary;
  'scan:error': ScanErrorSummary;
};

export type EventName = keyof EventPayloads;

export class EventBus {
  private target: EventTarget;
  private handlerMap = new Map<(...args: never[]) => void, EventListener>();

  constructor() {
    this.target = new EventTarget();
  }

  /** 订阅事件，返回取消函数 */
  on<E extends EventName>(
    event: E,
    handler: (payload: EventPayloads[E]) => void,
  ): () => void {
    const wrapper = (e: Event) => {
      const detail = (e as CustomEvent<EventPayloads[E]>).detail;
      handler(detail);
    };

    this.handlerMap.set(handler as (...args: never[]) => void, wrapper);
    this.target.addEventListener(event, wrapper);
    return () => {
      this.target.removeEventListener(event, wrapper);
      this.handlerMap.delete(handler as (...args: never[]) => void);
    };
  }

  /** 取消订阅（通过 handler 引用移除对应的包装器） */
  off<E extends EventName>(
    event: E,
    handler: (payload: EventPayloads[E]) => void,
  ): void {
    const wrapper = this.handlerMap.get(handler as (...args: never[]) => void);
    if (wrapper) {
      this.target.removeEventListener(event, wrapper);
      this.handlerMap.delete(handler as (...args: never[]) => void);
    }
  }

  /** 发送事件（由 SSE 桥接层调用） */
  emit<E extends EventName>(event: E, payload: EventPayloads[E]): void {
    // 使用 dispatchEvent 原生支持错误隔离（单个 handler 抛异常不阻塞其他 handler）
    this.target.dispatchEvent(
      new CustomEvent(event, { detail: payload }),
    );
  }
}

/** 全局单例 */
export const eventBus = new EventBus();
