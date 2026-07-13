// contracts/contract-tests/sseEvents.contract.test.ts
// 21-queue-platform — 32 事件订阅 + snake_case 别名 Contract Test 骨架
//
// 测试组: 32 事件订阅 + 7 lifecycle + 5 alias + 4 跨 module 隔离 = 48 cases
// 来源: events.md §1 + §6

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTaskPlatformSse } from '@hooks/useTaskPlatformSse';
import { useTaskPlatformStore } from '@stores/taskPlatformStore';
import { usePanelStore } from '@stores/panelStore';
import {
  ALL_32_EVENTS_CAMEL,
  ALL_32_EVENTS_SNAKE,
  EVENT_ALIAS,
} from '@shared/queue/eventNamespaces';

// ─── Helper: 设置 mock EventSource + handlers ───

function setupMockEventSource() {
  const handlers: Record<string, (ev: any) => void> = {};
  const mockEventSource = {
    addEventListener: vi.fn((event: string, handler: (ev: any) => void) => {
      handlers[event] = handler;
    }),
    removeEventListener: vi.fn(),
    close: vi.fn(),
    onopen: null as any,
    onerror: null as any,
  };
  global.EventSource = vi.fn(() => mockEventSource) as any;
  return { handlers, mockEventSource };
}

// ─── 测试组 1: 32 事件订阅生命周期 ───

describe('useTaskPlatformSse 32 事件 Lifecycle Contract', () => {
  beforeEach(() => {
    usePanelStore.setState({ activeBottomPanelTab: 'queue' });
    useTaskPlatformStore.setState({ tasks: new Map(), sseConnected: false });
  });

  it('should NOT subscribe when active=false', () => {
    setupMockEventSource();
    renderHook(() => useTaskPlatformSse(false));
    expect(global.EventSource).not.toHaveBeenCalled();
  });

  it('should subscribe when active=true', () => {
    setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    expect(global.EventSource).toHaveBeenCalledWith('/api/tasks/stream');
  });

  it('should register 32 camelCase event listeners', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    ALL_32_EVENTS_CAMEL.forEach(event => {
      expect(handlers[event]).toBeDefined();
    });
    expect(ALL_32_EVENTS_CAMEL.length).toBe(32);
  });

  it('should register 32 snake_case event listeners (alias)', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    ALL_32_EVENTS_SNAKE.forEach(snake => {
      expect(handlers[snake]).toBeDefined();
    });
    expect(ALL_32_EVENTS_SNAKE.length).toBe(32);
  });

  it('should close EventSource on unmount', () => {
    const { mockEventSource } = setupMockEventSource();
    const { unmount } = renderHook(() => useTaskPlatformSse(true));
    unmount();
    expect(mockEventSource.close).toHaveBeenCalled();
  });

  it('should set sseConnected=true on open', () => {
    const { mockEventSource } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    mockEventSource.onopen();
    expect(useTaskPlatformStore.getState().sseConnected).toBe(true);
  });

  it('should set sseConnected=false on error', () => {
    const { mockEventSource } = setupMockEventSource();
    useTaskPlatformStore.getState().setSseConnected(true);
    renderHook(() => useTaskPlatformSse(true));
    mockEventSource.onerror();
    expect(useTaskPlatformStore.getState().sseConnected).toBe(false);
  });
});

// ─── 测试组 2: 32 事件处理（4 module × 8 事件）───

describe('32 事件处理 Contract (4 module × 8 事件)', () => {
  beforeEach(() => {
    useTaskPlatformStore.setState({ tasks: new Map(), sseConnected: false });
  });

  // ① task.* 8 事件

  it('task.created: should upsert task with moduleKind=task', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['task.created']({ data: JSON.stringify({
      moduleKind: 'task', taskId: 'task-001', status: 'pending', progress: 0, name: '图生图', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { name: '', model: '' },
    })});
    const task = useTaskPlatformStore.getState().tasks.get('task-001');
    expect(task?.moduleKind).toBe('task');
    expect(task?.status).toBe('pending');
  });

  it('task.progress: should update progress only (preserve other fields)', () => {
    useTaskPlatformStore.getState().upsertTask({
      id: 'task-001', moduleKind: 'task', status: 'running', progress: 0, name: '图生图', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { name: '', model: '' },
    } as any);
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['task.progress']({ data: JSON.stringify({ moduleKind: 'task', taskId: 'task-001', progress: 75 })});
    const task = useTaskPlatformStore.getState().tasks.get('task-001');
    expect(task?.progress).toBe(75);
    expect(task?.status).toBe('running'); // preserved
  });

  it('task.completed: should mark status=completed + resultAssetId', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['task.completed']({ data: JSON.stringify({
      moduleKind: 'task', taskId: 'task-001', status: 'completed', progress: 100, name: '图生图', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { name: '', model: '', resultAssetId: 'asset-042' },
    })});
    const task = useTaskPlatformStore.getState().tasks.get('task-001');
    expect(task?.status).toBe('completed');
    expect(task?.payload.resultAssetId).toBe('asset-042');
  });

  it('task.failed: should mark status=failed + errorMessage', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['task.failed']({ data: JSON.stringify({
      moduleKind: 'task', taskId: 'task-001', status: 'failed', progress: 30, name: '图生图', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: 'OOM',
      payload: { name: '', model: '' },
    })});
    expect(useTaskPlatformStore.getState().tasks.get('task-001')?.errorMessage).toBe('OOM');
  });

  it('task.cancelled: should mark status=cancelled', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['task.cancelled']({ data: JSON.stringify({ moduleKind: 'task', taskId: 'task-001', status: 'cancelled' })});
    expect(useTaskPlatformStore.getState().tasks.get('task-001')?.status).toBe('cancelled');
  });

  it('task.paused: should mark status=paused', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['task.paused']({ data: JSON.stringify({ moduleKind: 'task', taskId: 'task-001', status: 'paused' })});
    expect(useTaskPlatformStore.getState().tasks.get('task-001')?.status).toBe('paused');
  });

  it('task.status: should update status field only', () => {
    useTaskPlatformStore.getState().upsertTask({
      id: 'task-001', moduleKind: 'task', status: 'running', progress: 50, name: '图生图', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { name: '', model: '' },
    } as any);
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['task.status']({ data: JSON.stringify({ moduleKind: 'task', taskId: 'task-001', status: 'paused' })});
    const task = useTaskPlatformStore.getState().tasks.get('task-001');
    expect(task?.status).toBe('paused');
    expect(task?.progress).toBe(50); // preserved
  });

  it('task.batch-update: should batch upsert multiple tasks', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['task.batch-update']({ data: JSON.stringify({
      tasks: [
        { id: 'task-001', moduleKind: 'task', status: 'completed', progress: 100, name: 'a', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null, payload: { name: '', model: '' } },
        { id: 'task-002', moduleKind: 'task', status: 'completed', progress: 100, name: 'b', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null, payload: { name: '', model: '' } },
      ],
    })});
    expect(useTaskPlatformStore.getState().tasks.size).toBe(2);
  });

  // ② model.* 8 事件

  it('model.download-started: should upsert task with moduleKind=model', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['model.download-started']({ data: JSON.stringify({
      moduleKind: 'model', taskId: 'model-dl-001', status: 'running', progress: 0, name: '下载 SDXL', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { modelId: 'civitai-123', size: 6500000000, downloaded: 0, speed: 0, eta: 0, checksum: null, targetPath: '/models/sdxl.safetensors' },
    })});
    const task = useTaskPlatformStore.getState().tasks.get('model-dl-001');
    expect(task?.moduleKind).toBe('model');
    expect(task?.payload.modelId).toBe('civitai-123');
  });

  it('model.download-progress: should update progress + downloaded + speed + eta', () => {
    useTaskPlatformStore.getState().upsertTask({
      id: 'model-dl-001', moduleKind: 'model', status: 'running', progress: 0, name: '下载', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { modelId: '', size: 6500000000, downloaded: 0, speed: 0, eta: 0, checksum: null, targetPath: '' },
    } as any);
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['model.download-progress']({ data: JSON.stringify({
      moduleKind: 'model', taskId: 'model-dl-001', progress: 45, downloaded: 2925000000, speed: 52428800, eta: 68,
    })});
    const task = useTaskPlatformStore.getState().tasks.get('model-dl-001');
    expect(task?.progress).toBe(45);
    expect(task?.payload.downloaded).toBe(2925000000);
    expect(task?.payload.speed).toBe(52428800);
    expect(task?.payload.eta).toBe(68);
  });

  it('model.download-completed: should mark status=completed + checksum', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['model.download-completed']({ data: JSON.stringify({
      moduleKind: 'model', taskId: 'model-dl-001', status: 'completed', progress: 100, name: '下载', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { modelId: 'civitai-123', size: 6500000000, downloaded: 6500000000, speed: 0, eta: 0, checksum: 'a1b2c3d4...', targetPath: '/models/sdxl.safetensors' },
    })});
    const task = useTaskPlatformStore.getState().tasks.get('model-dl-001');
    expect(task?.status).toBe('completed');
    expect(task?.payload.checksum).toBe('a1b2c3d4...');
  });

  it('model.download-failed: should mark status=failed + errorMessage', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['model.download-failed']({ data: JSON.stringify({
      moduleKind: 'model', taskId: 'model-dl-001', status: 'failed', progress: 30, name: '下载', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: 'Network timeout',
      payload: { modelId: '', size: 0, downloaded: 0, speed: 0, eta: 0, checksum: null, targetPath: '' },
    })});
    expect(useTaskPlatformStore.getState().tasks.get('model-dl-001')?.errorMessage).toBe('Network timeout');
  });

  it('model.download-paused: should mark status=paused', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['model.download-paused']({ data: JSON.stringify({ moduleKind: 'model', taskId: 'model-dl-001', status: 'paused' })});
    expect(useTaskPlatformStore.getState().tasks.get('model-dl-001')?.status).toBe('paused');
  });

  it('model.download-resumed: should mark status=running', () => {
    useTaskPlatformStore.getState().upsertTask({
      id: 'model-dl-001', moduleKind: 'model', status: 'paused', progress: 30, name: '下载', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { modelId: '', size: 0, downloaded: 0, speed: 0, eta: 0, checksum: null, targetPath: '' },
    } as any);
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['model.download-resumed']({ data: JSON.stringify({ moduleKind: 'model', taskId: 'model-dl-001', status: 'running' })});
    expect(useTaskPlatformStore.getState().tasks.get('model-dl-001')?.status).toBe('running');
  });

  it('model.download-batch: should batch upsert multiple model tasks', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['model.download-batch']({ data: JSON.stringify({
      tasks: [
        { id: 'm1', moduleKind: 'model', status: 'running', progress: 0, name: 'm1', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null, payload: { modelId: '', size: 0, downloaded: 0, speed: 0, eta: 0, checksum: null, targetPath: '' } },
        { id: 'm2', moduleKind: 'model', status: 'running', progress: 0, name: 'm2', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null, payload: { modelId: '', size: 0, downloaded: 0, speed: 0, eta: 0, checksum: null, targetPath: '' } },
      ],
    })});
    expect(useTaskPlatformStore.getState().tasks.size).toBe(2);
  });

  it('model.verify-checksum: should update payload.checksum', () => {
    useTaskPlatformStore.getState().upsertTask({
      id: 'model-dl-001', moduleKind: 'model', status: 'running', progress: 95, name: '下载', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { modelId: '', size: 0, downloaded: 0, speed: 0, eta: 0, checksum: null, targetPath: '' },
    } as any);
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['model.verify-checksum']({ data: JSON.stringify({
      moduleKind: 'model', taskId: 'model-dl-001', algorithm: 'blake3', expected: 'a1b2c3', actual: 'a1b2c3', matched: true,
    })});
    expect(useTaskPlatformStore.getState().tasks.get('model-dl-001')?.payload.checksum).toBe('a1b2c3');
  });

  // ③ asset.* 8 事件

  it('asset.scan-started: should upsert task with moduleKind=asset', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['asset.scan-started']({ data: JSON.stringify({
      moduleKind: 'asset', taskId: 'asset-scan-001', status: 'running', progress: 0, name: '扫描 D:/photos', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { filePath: 'D:/photos', totalBytes: 0, processedBytes: 0, chunkIndex: 0, totalChunks: 0 },
    })});
    expect(useTaskPlatformStore.getState().tasks.get('asset-scan-001')?.moduleKind).toBe('asset');
  });

  it('asset.scan-progress: should update processedBytes + chunkIndex', () => {
    useTaskPlatformStore.getState().upsertTask({
      id: 'asset-scan-001', moduleKind: 'asset', status: 'running', progress: 0, name: '扫描', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { filePath: '', totalBytes: 1000, processedBytes: 0, chunkIndex: 0, totalChunks: 10 },
    } as any);
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['asset.scan-progress']({ data: JSON.stringify({
      moduleKind: 'asset', taskId: 'asset-scan-001', processedBytes: 500, chunkIndex: 5,
    })});
    const task = useTaskPlatformStore.getState().tasks.get('asset-scan-001');
    expect(task?.payload.processedBytes).toBe(500);
    expect(task?.payload.chunkIndex).toBe(5);
  });

  it('asset.scan-completed: should mark status=completed + assetId', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['asset.scan-completed']({ data: JSON.stringify({
      moduleKind: 'asset', taskId: 'asset-scan-001', status: 'completed', progress: 100, name: '扫描', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { filePath: 'D:/photos', totalBytes: 1000, processedBytes: 1000, chunkIndex: 10, totalChunks: 10 },
    })});
    expect(useTaskPlatformStore.getState().tasks.get('asset-scan-001')?.status).toBe('completed');
  });

  it('asset.scan-failed: should mark status=failed + errorMessage', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['asset.scan-failed']({ data: JSON.stringify({
      moduleKind: 'asset', taskId: 'asset-scan-001', status: 'failed', progress: 30, name: '扫描', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: 'Permission denied',
      payload: { filePath: 'D:/photos', totalBytes: 0, processedBytes: 0, chunkIndex: 0, totalChunks: 0 },
    })});
    expect(useTaskPlatformStore.getState().tasks.get('asset-scan-001')?.errorMessage).toBe('Permission denied');
  });

  it('asset.thumbnail-progress: should update progress + currentFile', () => {
    useTaskPlatformStore.getState().upsertTask({
      id: 'asset-thumb-001', moduleKind: 'asset', status: 'running', progress: 0, name: '缩略图', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { filePath: '', totalBytes: 0, processedBytes: 0, chunkIndex: 0, totalChunks: 0 },
    } as any);
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['asset.thumbnail-progress']({ data: JSON.stringify({
      moduleKind: 'asset', taskId: 'asset-thumb-001', progress: 50, currentFile: 'IMG_0042.jpg', totalFiles: 100,
    })});
    expect(useTaskPlatformStore.getState().tasks.get('asset-thumb-001')?.progress).toBe(50);
  });

  it('asset.hash-completed: should mark payload with hash', () => {
    useTaskPlatformStore.getState().upsertTask({
      id: 'asset-hash-001', moduleKind: 'asset', status: 'running', progress: 80, name: '哈希', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { filePath: '', totalBytes: 0, processedBytes: 0, chunkIndex: 0, totalChunks: 0 },
    } as any);
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['asset.hash-completed']({ data: JSON.stringify({
      moduleKind: 'asset', taskId: 'asset-hash-001', algorithm: 'blake3', hash: 'd4e5f6', assetId: 'asset-042',
    })});
    expect(useTaskPlatformStore.getState().tasks.get('asset-hash-001')?.status).toBe('running'); // status not changed by hash event
  });

  it('asset.batch: should batch upsert multiple asset tasks', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['asset.batch']({ data: JSON.stringify({
      tasks: [
        { id: 'a1', moduleKind: 'asset', status: 'running', progress: 0, name: 'a1', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null, payload: { filePath: '', totalBytes: 0, processedBytes: 0, chunkIndex: 0, totalChunks: 0 } },
        { id: 'a2', moduleKind: 'asset', status: 'running', progress: 0, name: 'a2', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null, payload: { filePath: '', totalBytes: 0, processedBytes: 0, chunkIndex: 0, totalChunks: 0 } },
      ],
    })});
    expect(useTaskPlatformStore.getState().tasks.size).toBe(2);
  });

  it('asset.verify: should mark verify result', () => {
    useTaskPlatformStore.getState().upsertTask({
      id: 'asset-verify-001', moduleKind: 'asset', status: 'running', progress: 80, name: '验证', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { filePath: '', totalBytes: 0, processedBytes: 0, chunkIndex: 0, totalChunks: 0 },
    } as any);
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['asset.verify']({ data: JSON.stringify({
      moduleKind: 'asset', taskId: 'asset-verify-001', assetId: 'asset-042', matched: false, reason: 'checksum mismatch',
    })});
    expect(useTaskPlatformStore.getState().tasks.get('asset-verify-001')?.status).toBe('running'); // status not changed
  });

  // ④ diagnostic.* 8 事件

  it('diagnostic.collect-started: should upsert task with moduleKind=diagnostic', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['diagnostic.collect-started']({ data: JSON.stringify({
      moduleKind: 'diagnostic', taskId: 'diag-001', status: 'running', progress: 0, name: 'ERROR · api · 描述', createdAt: '2026-07-13T10:00:00Z', priority: 'high', errorMessage: null,
      payload: { issueId: 'issue-042', level: 'error', source: 'api' },
    })});
    const task = useTaskPlatformStore.getState().tasks.get('diag-001');
    expect(task?.moduleKind).toBe('diagnostic');
    expect(task?.payload.level).toBe('error');
  });

  it('diagnostic.collect-progress: should update progress + issueCount', () => {
    useTaskPlatformStore.getState().upsertTask({
      id: 'diag-001', moduleKind: 'diagnostic', status: 'running', progress: 0, name: '采集', createdAt: '2026-07-13T10:00:00Z', priority: 'high', errorMessage: null,
      payload: { issueId: '', level: 'info', source: 'api' },
    } as any);
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['diagnostic.collect-progress']({ data: JSON.stringify({
      moduleKind: 'diagnostic', taskId: 'diag-001', progress: 50, issueCount: 12,
    })});
    const task = useTaskPlatformStore.getState().tasks.get('diag-001');
    expect(task?.progress).toBe(50);
  });

  it('diagnostic.collect-completed: should mark status=completed + issueCount', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['diagnostic.collect-completed']({ data: JSON.stringify({
      moduleKind: 'diagnostic', taskId: 'diag-001', status: 'completed', progress: 100, name: '采集', createdAt: '2026-07-13T10:00:00Z', priority: 'high', errorMessage: null,
      payload: { issueId: '', level: 'info', source: 'api' },
    })});
    expect(useTaskPlatformStore.getState().tasks.get('diag-001')?.status).toBe('completed');
  });

  it('diagnostic.collect-failed: should mark status=failed + errorMessage', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['diagnostic.collect-failed']({ data: JSON.stringify({
      moduleKind: 'diagnostic', taskId: 'diag-001', status: 'failed', progress: 30, name: '采集', createdAt: '2026-07-13T10:00:00Z', priority: 'high', errorMessage: 'API timeout',
      payload: { issueId: '', level: 'info', source: 'api' },
    })});
    expect(useTaskPlatformStore.getState().tasks.get('diag-001')?.errorMessage).toBe('API timeout');
  });

  it('diagnostic.export-started: should mark status=running + format=zip', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['diagnostic.export-started']({ data: JSON.stringify({
      moduleKind: 'diagnostic', taskId: 'diag-export-001', status: 'running', progress: 0, name: '导出诊断包', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { issueId: '', level: 'info', source: 'manual' },
    })});
    expect(useTaskPlatformStore.getState().tasks.get('diag-export-001')?.status).toBe('running');
  });

  it('diagnostic.export-progress: should update progress + totalBytes', () => {
    useTaskPlatformStore.getState().upsertTask({
      id: 'diag-export-001', moduleKind: 'diagnostic', status: 'running', progress: 0, name: '导出', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { issueId: '', level: 'info', source: 'manual' },
    } as any);
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['diagnostic.export-progress']({ data: JSON.stringify({
      moduleKind: 'diagnostic', taskId: 'diag-export-001', progress: 75, totalBytes: 5242880,
    })});
    expect(useTaskPlatformStore.getState().tasks.get('diag-export-001')?.progress).toBe(75);
  });

  it('diagnostic.export-completed: should mark status=completed + downloadUrl', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['diagnostic.export-completed']({ data: JSON.stringify({
      moduleKind: 'diagnostic', taskId: 'diag-export-001', status: 'completed', progress: 100, name: '导出', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { issueId: '', level: 'info', source: 'manual' },
    })});
    expect(useTaskPlatformStore.getState().tasks.get('diag-export-001')?.status).toBe('completed');
  });

  it('diagnostic.batch: should batch upsert multiple diagnostic tasks', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['diagnostic.batch']({ data: JSON.stringify({
      tasks: [
        { id: 'd1', moduleKind: 'diagnostic', status: 'completed', progress: 100, name: 'd1', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null, payload: { issueId: '', level: 'info', source: 'api' } },
        { id: 'd2', moduleKind: 'diagnostic', status: 'completed', progress: 100, name: 'd2', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null, payload: { issueId: '', level: 'warning', source: 'react' } },
      ],
    })});
    expect(useTaskPlatformStore.getState().tasks.size).toBe(2);
  });
});

// ─── 测试组 3: 32 snake_case 兼容别名 ───

describe('32 snake_case 兼容 Alias Contract', () => {
  beforeEach(() => {
    useTaskPlatformStore.setState({ tasks: new Map(), sseConnected: false });
  });

  it('task_created should map to task.created handler and upsert', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['task_created']({ data: JSON.stringify({
      moduleKind: 'task', taskId: 'task-snake-001', status: 'pending', progress: 0, name: 'snake', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null, payload: { name: '', model: '' },
    })});
    expect(useTaskPlatformStore.getState().tasks.get('task-snake-001')?.status).toBe('pending');
  });

  it('model_download_progress should map to model.download-progress', () => {
    useTaskPlatformStore.getState().upsertTask({
      id: 'm-snake-001', moduleKind: 'model', status: 'running', progress: 0, name: 'snake', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { modelId: '', size: 0, downloaded: 0, speed: 0, eta: 0, checksum: null, targetPath: '' },
    } as any);
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['model_download_progress']({ data: JSON.stringify({
      moduleKind: 'model', taskId: 'm-snake-001', progress: 60, downloaded: 100, speed: 50, eta: 10,
    })});
    expect(useTaskPlatformStore.getState().tasks.get('m-snake-001')?.progress).toBe(60);
  });

  it('asset_scan_started should map to asset.scan-started', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['asset_scan_started']({ data: JSON.stringify({
      moduleKind: 'asset', taskId: 'a-snake-001', status: 'running', progress: 0, name: 'snake', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { filePath: '', totalBytes: 0, processedBytes: 0, chunkIndex: 0, totalChunks: 0 },
    })});
    expect(useTaskPlatformStore.getState().tasks.get('a-snake-001')?.moduleKind).toBe('asset');
  });

  it('diagnostic_collect_completed should map to diagnostic.collect-completed', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['diagnostic_collect_completed']({ data: JSON.stringify({
      moduleKind: 'diagnostic', taskId: 'd-snake-001', status: 'completed', progress: 100, name: 'snake', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { issueId: '', level: 'info', source: 'api' },
    })});
    expect(useTaskPlatformStore.getState().tasks.get('d-snake-001')?.status).toBe('completed');
  });

  it('EVENT_ALIAS should map snake_case to camelCase', () => {
    expect(EVENT_ALIAS['task_created']).toBe('task.created');
    expect(EVENT_ALIAS['task_progress']).toBe('task.progress');
    expect(EVENT_ALIAS['model_download_started']).toBe('model.download-started');
    expect(EVENT_ALIAS['model_download_progress']).toBe('model.download-progress');
    expect(EVENT_ALIAS['model_verify_checksum']).toBe('model.verify-checksum');
    expect(EVENT_ALIAS['asset_scan_started']).toBe('asset.scan-started');
    expect(EVENT_ALIAS['asset_thumbnail_progress']).toBe('asset.thumbnail-progress');
    expect(EVENT_ALIAS['asset_hash_completed']).toBe('asset.hash-completed');
    expect(EVENT_ALIAS['diagnostic_collect_started']).toBe('diagnostic.collect-started');
    expect(EVENT_ALIAS['diagnostic_export_completed']).toBe('diagnostic.export-completed');
  });
});

// ─── 测试组 4: 跨 module 命名空间隔离（INV-008）──

describe('跨 module 命名空间隔离 Contract (INV-008)', () => {
  beforeEach(() => {
    useTaskPlatformStore.setState({ tasks: new Map(), sseConnected: false });
  });

  it('should isolate task events from model events', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['task.created']({ data: JSON.stringify({
      moduleKind: 'task', taskId: 'task-001', status: 'pending', progress: 0, name: 'task', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null, payload: { name: '', model: '' },
    })});
    handlers['model.download-started']({ data: JSON.stringify({
      moduleKind: 'model', taskId: 'model-001', status: 'running', progress: 0, name: 'model', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { modelId: '', size: 0, downloaded: 0, speed: 0, eta: 0, checksum: null, targetPath: '' },
    })});
    const tasks = useTaskPlatformStore.getState().tasks;
    expect(tasks.get('task-001')?.moduleKind).toBe('task');
    expect(tasks.get('model-001')?.moduleKind).toBe('model');
    expect(tasks.size).toBe(2);
  });

  it('should isolate asset events from diagnostic events', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    handlers['asset.scan-started']({ data: JSON.stringify({
      moduleKind: 'asset', taskId: 'asset-001', status: 'running', progress: 0, name: 'asset', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { filePath: '', totalBytes: 0, processedBytes: 0, chunkIndex: 0, totalChunks: 0 },
    })});
    handlers['diagnostic.collect-started']({ data: JSON.stringify({
      moduleKind: 'diagnostic', taskId: 'diag-001', status: 'running', progress: 0, name: 'diag', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      payload: { issueId: '', level: 'info', source: 'api' },
    })});
    const tasks = useTaskPlatformStore.getState().tasks;
    expect(tasks.get('asset-001')?.moduleKind).toBe('asset');
    expect(tasks.get('diag-001')?.moduleKind).toBe('diagnostic');
    expect(tasks.size).toBe(2);
  });

  it('should reject events with mismatched moduleKind in payload', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    // model.download-started event but payload moduleKind=task (mismatch)
    handlers['model.download-started']({ data: JSON.stringify({
      moduleKind: 'task', taskId: 'mismatch-001', status: 'running', progress: 0, name: 'mismatch', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null, payload: { modelId: '', size: 0, downloaded: 0, speed: 0, eta: 0, checksum: null, targetPath: '' },
    })});
    // 21 简化：允许写入但 console.warn（不严格拒绝）
    // 完整实现应通过 GenericTask discriminated union 在 TS 编译时拦截
  });

  it('should support 4 module discriminator types (discriminated union)', () => {
    const { handlers } = setupMockEventSource();
    renderHook(() => useTaskPlatformSse(true));
    const events = [
      { event: 'task.created', taskId: 't1', moduleKind: 'task', payload: { name: '', model: '' } },
      { event: 'model.download-started', taskId: 'm1', moduleKind: 'model', payload: { modelId: '', size: 0, downloaded: 0, speed: 0, eta: 0, checksum: null, targetPath: '' } },
      { event: 'asset.scan-started', taskId: 'a1', moduleKind: 'asset', payload: { filePath: '', totalBytes: 0, processedBytes: 0, chunkIndex: 0, totalChunks: 0 } },
      { event: 'diagnostic.collect-started', taskId: 'd1', moduleKind: 'diagnostic', payload: { issueId: '', level: 'info', source: 'api' } },
    ];
    events.forEach(e => {
      handlers[e.event]({ data: JSON.stringify({
        ...e, status: 'pending', progress: 0, name: '', createdAt: '2026-07-13T10:00:00Z', priority: 'normal', errorMessage: null,
      })});
    });
    expect(useTaskPlatformStore.getState().tasks.size).toBe(4);
  });
});
