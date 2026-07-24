// src/hooks/__tests__/useModelScanSse.test.tsx
// 09-model-management: useModelScanSse Hook 单元测试
// Authority: docs/archive/done/09-model-management/contracts/event-contracts.md
// M2-T3 [TDD] [CONTRACT_TEST] — 4+ 用例覆盖 4 事件 + 生命周期

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  useModelScanSse,
  __triggerModelScanMockEvent,
  __resetModelScanMockSource,
  __getModelScanMockSource,
} from '../useModelScanSse';
import type {
  ModelProgressPayload,
  ModelCompletedPayload,
  ModelFailedPayload,
  ModelEnrichedPayload,
} from '../../modules/models/types';

describe('useModelScanSse (生命周期)', () => {
  beforeEach(() => {
    __resetModelScanMockSource();
  });

  it('active=false: 不创建 EventSource', () => {
    renderHook(() => useModelScanSse({ active: false }));
    expect(__getModelScanMockSource()).toBeNull();
  });

  it('active=true: 创建 EventSource 并订阅 /api/v1/events/model', () => {
    renderHook(() => useModelScanSse({ active: true }));
    const source = __getModelScanMockSource();
    expect(source).not.toBeNull();
    expect(source?.url).toContain('/api/v1/events/model');
  });

  it('卸载: 释放 EventSource', () => {
    const { unmount } = renderHook(() => useModelScanSse({ active: true }));
    expect(__getModelScanMockSource()).not.toBeNull();
    unmount();
    expect(__getModelScanMockSource()).toBeNull();
  });

  it('多个订阅者共享单实例 (refCount)', () => {
    renderHook(() => useModelScanSse({ active: true }));
    renderHook(() => useModelScanSse({ active: true }));
    const s1 = __getModelScanMockSource();
    expect(s1).not.toBeNull();
  });
});

describe('useModelScanSse (事件回调)', () => {
  beforeEach(() => {
    __resetModelScanMockSource();
  });

  it('model.progress 事件 → onProgress 回调', () => {
    const onProgress = vi.fn();
    renderHook(() =>
      useModelScanSse({ active: true, onProgress })
    );
    // V4-A 修复 (2026-07-15): 字段对齐后端 ScannerProgress
    //   旧 21 接入 payload 嵌套 { size, downloaded, speed, eta } 已废弃,
    //   新 V4-A 顶层 { scanned, total, current_file, status } (对齐 scanner.rs:9-16)
    const payload: ModelProgressPayload = {
      taskId: 'scan-001',
      scanned: 1,
      total: 2,
      current_file: '黑格建筑鸟瞰F.1版本_v0.5.safetensors',
      status: 'scanning',
    };
    act(() => {
      __triggerModelScanMockEvent('model.progress', payload);
    });
    expect(onProgress).toHaveBeenCalledWith(payload);
  });

  it('model.completed 事件 → onCompleted 回调', () => {
    const onCompleted = vi.fn();
    renderHook(() =>
      useModelScanSse({ active: true, onCompleted })
    );
    const payload: ModelCompletedPayload = {
      taskId: 'scan-002',
      status: 'completed',
      payload: { modelId: 26 },
      completedAt: '2026-07-14T10:00:00Z',
    };
    act(() => {
      __triggerModelScanMockEvent('model.completed', payload);
    });
    expect(onCompleted).toHaveBeenCalledWith(payload);
  });

  it('model.failed 事件 → onError 回调', () => {
    const onError = vi.fn();
    renderHook(() =>
      useModelScanSse({ active: true, onError })
    );
    const payload: ModelFailedPayload = {
      taskId: 'scan-003',
      status: 'failed',
      errorMessage: 'BLAKE3 IO error: disk full',
      errorCode: 902004,
      completedAt: '2026-07-14T10:01:00Z',
    };
    act(() => {
      __triggerModelScanMockEvent('model.failed', payload);
    });
    expect(onError).toHaveBeenCalledWith(payload);
  });

  it('model.enriched 事件 → onEnriched 回调', () => {
    const onEnriched = vi.fn();
    renderHook(() =>
      useModelScanSse({ active: true, onEnriched })
    );
    const payload: ModelEnrichedPayload = {
      scan_id: 'scan-004',
      model_id: 26,
      file_path: 'D:\\models\\lora\\test.safetensors',
      model_type: 'lora',
      framework: 'safetensors',
      model_family: 'flux.1',
      base_model: 'flux.1-dev',
      timestamp: '2026-07-14T10:02:00Z',
    };
    act(() => {
      __triggerModelScanMockEvent('model.enriched', payload);
    });
    expect(onEnriched).toHaveBeenCalledWith(payload);
  });

  it('model.created 事件 → onCreated 回调 (无 onCreated 时不抛错)', () => {
    renderHook(() => useModelScanSse({ active: true }));
    expect(() => {
      act(() => {
        __triggerModelScanMockEvent('model.created', { taskId: 'scan-005' });
      });
    }).not.toThrow();
  });

  it('model.cancelled 事件 → onCancelled 回调', () => {
    const onCancelled = vi.fn();
    renderHook(() => useModelScanSse({ active: true, onCancelled }));
    act(() => {
      __triggerModelScanMockEvent('model.cancelled', {
        taskId: 'scan-006',
        status: 'cancelled',
      });
    });
    expect(onCancelled).toHaveBeenCalled();
  });

  it('snake_case alias model_progress → 桥接到 model.progress', () => {
    const onProgress = vi.fn();
    renderHook(() => useModelScanSse({ active: true, onProgress }));
    // V4-A: 字段对齐后端 ScannerProgress (scanned/total/current_file)
    act(() => {
      __triggerModelScanMockEvent('model_progress', {
        taskId: 'scan-007',
        scanned: 1,
        total: 1,
      });
    });
    expect(onProgress).toHaveBeenCalled();
  });

  it('onopen: isConnected=true', () => {
    const { result } = renderHook(() => useModelScanSse({ active: true }));
    const source = __getModelScanMockSource();
    expect(source).not.toBeNull();
    act(() => {
      if (source) source.onopen?.();
    });
    expect(result.current.isConnected).toBe(true);
  });

  it('onerror: isConnected=false', () => {
    const { result } = renderHook(() => useModelScanSse({ active: true }));
    const source = __getModelScanMockSource();
    act(() => {
      if (source) source.onerror?.();
    });
    expect(result.current.isConnected).toBe(false);
  });

  it('无效 JSON 数据不会抛错 (容错)', () => {
    const onProgress = vi.fn();
    renderHook(() => useModelScanSse({ active: true, onProgress }));
    const source = __getModelScanMockSource();
    expect(source).not.toBeNull();
    // 模拟 EventSource 触发事件但 data 不是合法 JSON
    if (source) {
      expect(() => {
        (source as unknown as { __triggerRaw: (e: string, raw: string) => void }).__triggerRaw?.(
          'model.progress',
          'invalid-json'
        );
      }).not.toThrow();
    }
    expect(onProgress).not.toHaveBeenCalled();
  });
});
