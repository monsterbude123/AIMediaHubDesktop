// src/hooks/__tests__/useAigcTaskStream.test.ts
// T23-B: useAigcTaskStream Hook 单元测试
//   - 订阅 T23-A 全平台 SSE 端点 /api/v1/aigc/stream (T23-A 后端实现后对接)
//   - 解析 task.change 事件 → 更新 useTaskPlatformStore
//   - 字段映射: aigc_tasks.id → GenericTask.id, capability='model-download' → moduleKind='model',
//     status('pending'|'processing'|'completed'|'failed'|'cancelled') → TaskStatus,
//     error → errorMessage, created_at → createdAt
//   - payload: target_path → targetPath, params_json.size → size
//
// Authority: T23-B 任务描述 + docs/specs/changes/09-model-management/contracts/event-contracts.md

import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  useAigcTaskStream,
  __triggerAigcTaskStreamMockEvent,
  __resetAigcTaskStreamMockSource,
} from '../useAigcTaskStream';
import { useTaskPlatformStore } from '@stores/taskPlatformStore';

describe('useAigcTaskStream — T23-B 全平台 task.change 桥接', () => {
  beforeEach(() => {
    useTaskPlatformStore.getState().reset();
    __resetAigcTaskStreamMockSource();
  });

  it('t23b_stream_parses_task_change: 推 task.change 事件 → store.upsertTask', () => {
    renderHook(() => useAigcTaskStream({ active: true }));
    act(() => {
      __triggerAigcTaskStreamMockEvent('task.change', {
        id: 'task-001',
        capability: 'model-download',
        status: 'pending',
        progress: 0,
        name: 'Civitai 下载任务',
        priority: 'normal',
        created_at: '2026-07-19T00:00:00Z',
        error_message: null,
        params_json: {
          target_path: '/models/sd_xl.safetensors',
          size: 1024,
          downloaded: 0,
          speed: 0,
          eta: 0,
          checksum: null,
        },
      });
    });
    const t = useTaskPlatformStore.getState().tasks.get('task-001');
    expect(t).toBeTruthy();
    expect(t?.moduleKind).toBe('model');
  });

  it('t23b_stream_status_mapping: status 5 状态全部正确映射', () => {
    renderHook(() => useAigcTaskStream({ active: true }));
    const statusCases: Array<{ backend: string; expected: string }> = [
      { backend: 'pending', expected: 'pending' },
      { backend: 'processing', expected: 'running' },
      { backend: 'completed', expected: 'completed' },
      { backend: 'failed', expected: 'failed' },
      { backend: 'cancelled', expected: 'cancelled' },
    ];

    for (let i = 0; i < statusCases.length; i++) {
      const c = statusCases[i];
      const id = `task-${i}`;
      act(() => {
        __triggerAigcTaskStreamMockEvent('task.change', {
          id,
          capability: 'model-download',
          status: c.backend,
          progress: 0,
          name: `t-${c.backend}`,
          priority: 'normal',
          created_at: '2026-07-19T00:00:00Z',
          error_message: null,
          params_json: { target_path: '', size: 0, downloaded: 0, speed: 0, eta: 0, checksum: null },
        });
      });
      const t = useTaskPlatformStore.getState().tasks.get(id);
      expect(t?.status).toBe(c.expected);
    }
  });

  it('t23b_stream_module_kind: capability=model-download → moduleKind=model', () => {
    renderHook(() => useAigcTaskStream({ active: true }));
    act(() => {
      __triggerAigcTaskStreamMockEvent('task.change', {
        id: 'm1',
        capability: 'model-download',
        status: 'pending',
        progress: 0,
        name: 'm1',
        priority: 'normal',
        created_at: '2026-07-19T00:00:00Z',
        error_message: null,
        params_json: { target_path: '', size: 0, downloaded: 0, speed: 0, eta: 0, checksum: null },
      });
    });
    const t = useTaskPlatformStore.getState().tasks.get('m1');
    expect(t?.moduleKind).toBe('model');
  });

  it('t23b_stream_payload_extraction: target_path → targetPath, params_json.size → size', () => {
    renderHook(() => useAigcTaskStream({ active: true }));
    act(() => {
      __triggerAigcTaskStreamMockEvent('task.change', {
        id: 'm2',
        capability: 'model-download',
        status: 'processing',
        progress: 50,
        name: 'm2',
        priority: 'normal',
        created_at: '2026-07-19T00:00:00Z',
        error_message: null,
        params_json: {
          target_path: '/models/foo.safetensors',
          size: 1234567,
          downloaded: 600000,
          speed: 1000,
          eta: 60,
          checksum: 'abc',
        },
      });
    });
    const t = useTaskPlatformStore.getState().tasks.get('m2');
    expect(t).toBeTruthy();
    if (t && t.moduleKind === 'model') {
      expect(t.payload.targetPath).toBe('/models/foo.safetensors');
      expect(t.payload.size).toBe(1234567);
      expect(t.payload.downloaded).toBe(600000);
      expect(t.payload.speed).toBe(1000);
      expect(t.payload.eta).toBe(60);
      expect(t.payload.checksum).toBe('abc');
    } else {
      throw new Error('expected model task payload');
    }
  });

  it('t23b_stream_error_message_mapping: error_message → errorMessage', () => {
    renderHook(() => useAigcTaskStream({ active: true }));
    act(() => {
      __triggerAigcTaskStreamMockEvent('task.change', {
        id: 'err1',
        capability: 'model-download',
        status: 'failed',
        progress: 30,
        name: 'err1',
        priority: 'normal',
        created_at: '2026-07-19T00:00:00Z',
        error_message: 'connection timeout',
        params_json: { target_path: '', size: 0, downloaded: 0, speed: 0, eta: 0, checksum: null },
      });
    });
    const t = useTaskPlatformStore.getState().tasks.get('err1');
    expect(t?.status).toBe('failed');
    expect(t?.errorMessage).toBe('connection timeout');
  });

  it('t23b_stream_active_false: active=false 时不订阅,事件不进入 store', () => {
    renderHook(() => useAigcTaskStream({ active: false }));
    act(() => {
      __triggerAigcTaskStreamMockEvent('task.change', {
        id: 'inactive',
        capability: 'model-download',
        status: 'pending',
        progress: 0,
        name: 'inactive',
        priority: 'normal',
        created_at: '2026-07-19T00:00:00Z',
        error_message: null,
        params_json: { target_path: '', size: 0, downloaded: 0, speed: 0, eta: 0, checksum: null },
      });
    });
    expect(useTaskPlatformStore.getState().tasks.has('inactive')).toBe(false);
  });

  it('t23b_stream_progress_mapping: progress 0-100 正确传递', () => {
    renderHook(() => useAigcTaskStream({ active: true }));
    act(() => {
      __triggerAigcTaskStreamMockEvent('task.change', {
        id: 'prog',
        capability: 'model-download',
        status: 'processing',
        progress: 75,
        name: 'prog',
        priority: 'normal',
        created_at: '2026-07-19T00:00:00Z',
        error_message: null,
        params_json: { target_path: '', size: 100, downloaded: 75, speed: 1, eta: 25, checksum: null },
      });
    });
    const t = useTaskPlatformStore.getState().tasks.get('prog');
    expect(t?.progress).toBe(75);
  });

  // T23-C 回归测试: 后端 SQLite datetime('now') 返回 "YYYY-MM-DD HH:MM:SS" (空格分隔)
  // 旧正则 /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/ 要求 ISO 8601 T 分隔 → 解析失败 → 事件被丢弃
  // 主上下文已修正则为宽松校验 + replace 空格为 T, 此测试守护该修复不回归
  it('t23c_parse_sqlite_datetime_format: SQLite "YYYY-MM-DD HH:MM:SS" 格式解析成功不返回 null', () => {
    renderHook(() => useAigcTaskStream({ active: true }));
    act(() => {
      __triggerAigcTaskStreamMockEvent('task.change', {
        id: 'sqlite-time',
        capability: 'model-download',
        status: 'pending',
        progress: 0,
        name: 'sqlite time test',
        priority: 'normal',
        // SQLite datetime('now') 格式: 空格分隔, 无 T, 无时区
        created_at: '2026-07-19 17:49:33',
        error_message: null,
        params_json: { target_path: '', size: 0, downloaded: 0, speed: 0, eta: 0, checksum: null },
      });
    });
    const t = useTaskPlatformStore.getState().tasks.get('sqlite-time');
    // 关键断言: 事件未被丢弃 (旧正则下会返回 null → store 无此 task)
    expect(t).toBeTruthy();
    expect(t?.moduleKind).toBe('model');
    expect(t?.status).toBe('pending');
    // 空格被替换为 T, 并补全 Z 后缀 (sanitizeGenericTask 严格要求 Z 后缀)
    expect(t?.createdAt).toBe('2026-07-19T17:49:33Z');
  });
});
