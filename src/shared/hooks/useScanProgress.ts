// src/shared/hooks/useScanProgress.ts
// 监听 SSE scan 事件 → 进度状态

import { useState, useEffect } from 'react';
import type { ScannerProgress, ScanCompletedSummary, ScanErrorSummary } from '../types/asset';

export interface ScanState {
  phase: 'idle' | 'scanning' | 'completed' | 'error';
  progress: ScannerProgress | null;
  summary: ScanCompletedSummary | null;
  error: ScanErrorSummary | null;
}

export function useScanProgress(mountId?: string): ScanState {
  const [state, setState] = useState<ScanState>({
    phase: 'idle',
    progress: null,
    summary: null,
    error: null,
  });

  useEffect(() => {
    const handleProgress = (e: Event) => {
      const detail = (e as CustomEvent<ScannerProgress>).detail;
      if (mountId && (detail as unknown as { mount_id?: string }).mount_id !== mountId) return;
      setState((s) => ({ ...s, phase: 'scanning' as const, progress: detail }));
    };

    const handleCompleted = (e: Event) => {
      const detail = (e as CustomEvent<ScanCompletedSummary>).detail;
      setState((s) => ({ ...s, phase: 'completed' as const, summary: detail, progress: null }));
    };

    const handleError = (e: Event) => {
      const detail = (e as CustomEvent<ScanErrorSummary>).detail;
      setState((s) => ({ ...s, phase: 'error' as const, error: detail, progress: null }));
    };

    window.addEventListener('scan:progress', handleProgress);
    window.addEventListener('scan:completed', handleCompleted);
    window.addEventListener('scan:error', handleError);

    return () => {
      window.removeEventListener('scan:progress', handleProgress);
      window.removeEventListener('scan:completed', handleCompleted);
      window.removeEventListener('scan:error', handleError);
    };
  }, [mountId]);

  return state;
}
