// src/shared/hooks/useResponsive.ts
// 响应式断点监听 Hook
// Design §5.1 — 使用 window.matchMedia 监听断点变化

import { useEffect, useRef } from 'react';
import { useLayoutStore } from '@shared/stores/layoutStore';

export function useResponsive() {
  const setResponsive = useLayoutStore((s) => s.setResponsive);
  const prevModeRef = useRef<'desktop' | 'tablet' | 'mobile'>('desktop');

  useEffect(() => {
    const check = () => {
      const w = window.innerWidth;
      setResponsive(w);

      // 跨断点检测
      const currentMode: 'desktop' | 'tablet' | 'mobile' =
        w < 768 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop';

      if (prevModeRef.current !== currentMode) {
        const prevMode = prevModeRef.current;
        prevModeRef.current = currentMode;

        try {
          window.dispatchEvent(
            new CustomEvent('workbench:responsive:change', {
              detail: {
                event: 'workbench:responsive:change',
                width: w,
                isMobile: currentMode === 'mobile',
                isTablet: currentMode === 'tablet',
                previousMode: prevMode,
                currentMode,
                timestamp: new Date().toISOString(),
              },
            })
          );
        } catch {
          // 静默
        }
      }
    };

    // 初始检查
    check();

    // 监听 matchMedia
    const mqMobile = window.matchMedia('(max-width: 767px)');
    const mqTablet = window.matchMedia('(min-width: 768px) and (max-width: 1023px)');

    // 使用 addEventListener 而非 addListener (deprecated)
    mqMobile.addEventListener('change', check);
    mqTablet.addEventListener('change', check);

    return () => {
      mqMobile.removeEventListener('change', check);
      mqTablet.removeEventListener('change', check);
    };
  }, [setResponsive]);
}
