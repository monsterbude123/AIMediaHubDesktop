// src/shared/stores/createModuleSlice.ts
// æ¨¡å— store å·¥åŽ‚ â€” è‡ªåŠ¨æ³¨å…¥ reset() è¡Œä¸º
//
// ç”¨é€”: æ¨¡å— store å¸è½½/é‡è½½æ—¶ä¸€é”® reset,é¿å…è„ state æ®‹ç•™
// ç”¨æ³•:
//   type MyState = { count: number; setCount: (n:number)=>void; reset: ()=>void };
//   const useStore = create<MyState>()(
//     createModuleSlice<MyState>((set) => ({ count: 0, setCount: (n) => set({ count: n }) }))
//   );
//
// çº¦æŸ:
//   - T å¿…é¡»ç»§æ‰¿ ModuleSlice<unknown> (å« reset æ–¹æ³•)
//   - initializer è¿”å›žçš„æ‰€æœ‰ key éƒ½ä¼šè¢« reset ç½®ä¸º undefined
//   - reset ä»…æ¸…ä¸šåŠ¡å­—æ®µ; reset æ–¹æ³•æœ¬èº«ä¿ç•™

import type { StateCreator } from 'zustand';

export interface ModuleSlice<T> {
  reset: () => void;
}

/**
 * æ¨¡å— store å·¥åŽ‚ â€” åŒ…è£… initializer æ³¨å…¥ reset() è¡Œä¸º
 *
 * @param initializer StateCreator (zustand)
 * @returns wrapped initializer,å¯ç›´æŽ¥ä¼ å…¥ zustand create()
 */
export function createModuleSlice<T extends ModuleSlice<unknown>>(
  initializer: StateCreator<T, [], [], T>
): StateCreator<T, [], [], T> {
  return (set, get, store) => {
    const initial = initializer(set, get, store);
    return {
      ...initial,
      reset: () => {
        // æž„é€  "æ‰€æœ‰ key = undefined" çš„ partial
        const cleared: Record<string, unknown> = {};
        for (const key of Object.keys(initial)) {
          if (key === 'reset') continue;
          cleared[key] = undefined;
        }
        set(cleared as Partial<T>);
      },
    } as T;
  };
}