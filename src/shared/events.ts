// src/shared/events.ts
// äº‹ä»¶æ€»çº¿ â€” åŸºäºŽ EventTarget + CustomEventï¼Œç±»åž‹å®‰å…¨
//
// â”€â”€â”€ æ–°æ¨¡å—äº‹ä»¶ç±»åž‹è¯·åŠ åœ¨è¿™é‡Œ â”€â”€â”€
// å‘½åçº¦å®šï¼ˆcontract 1):
//   - æ ¼å¼:  `<domain>:<action>`     (kebab/snake ä¹‹å¤–ç»Ÿä¸€å†’å·)
//   - domain: æ¨¡å—/å­ç³»ç»ŸçŸ­å        (models / tasks / scanner / plugin ...)
//   - action: åŠ¨è¯è¿‡åŽ»å¼æˆ–çŠ¶æ€å      (scanned / completed / failed / enabled)
//   - ç¤ºä¾‹:
//       'models:scanned'     â€” æ¨¡åž‹æ‰«æå®Œæˆ
//       'tasks:completed'    â€” ä»»åŠ¡å®Œæˆ
//       'plugin:disabled'    â€” æ’ä»¶ç¦ç”¨
//   - åŒæ—¶æ”¯æŒ SSE åŒæ ¼å¼è®¢é˜… (camelCase + snake_case) è¯¦è§ queue-integration.md Â§4.3
//
// æ–°å¢žäº‹ä»¶æµç¨‹:
//   1. åœ¨ EventPayloads æ·»åŠ  key + payload ç±»åž‹
//   2. åŽç«¯ SseBroadcaster::broadcast(EventName::New("domain:action"), payload)
//    3. å‰ç«¯ useXxxSse hook + eventBus.on('domain:action', handler)

import type { ScannerProgress, ScanCompletedSummary, ScanErrorSummary } from './types/asset';

export type EventPayloads = {
  'plugin:enabled': { plugin_id: string };
  'plugin:disabled': { plugin_id: string };
  'scan:progress': ScannerProgress;
  'scan:completed': ScanCompletedSummary;
  'scan:error': ScanErrorSummary;
  // â†“â†“â†“ æ–°æ¨¡å—äº‹ä»¶ä»Žè¿™é‡ŒåŠ  â†“â†“â†“
};

export type EventName = keyof EventPayloads;

export class EventBus {
  private target: EventTarget;
  private handlerMap = new Map<(...args: never[]) => void, EventListener>();

  constructor() {
    this.target = new EventTarget();
  }

  /** è®¢é˜…äº‹ä»¶ï¼Œè¿”å›žå–æ¶ˆå‡½æ•° */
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

  /** å–æ¶ˆè®¢é˜…ï¼ˆé€šè¿‡ handler å¼•ç”¨ç§»é™¤å¯¹åº”çš„åŒ…è£…å™¨ï¼‰ */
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

  /** å‘é€äº‹ä»¶ï¼ˆç”± SSE æ¡¥æŽ¥å±‚è°ƒç”¨ï¼‰ */
  emit<E extends EventName>(event: E, payload: EventPayloads[E]): void {
    // ä½¿ç”¨ dispatchEvent åŽŸç”Ÿæ”¯æŒé”™è¯¯éš”ç¦»ï¼ˆå•ä¸ª handler æŠ›å¼‚å¸¸ä¸é˜»å¡žå…¶ä»– handlerï¼‰
    this.target.dispatchEvent(
      new CustomEvent(event, { detail: payload }),
    );
  }
}

/** å…¨å±€å•ä¾‹ */
export const eventBus = new EventBus();