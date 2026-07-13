// src/stores/__tests__/taskPlatformSortStore.test.ts
// 21-queue-platform: useTaskPlatformSortStore v2 单元测试（persist + 迁移）
// Authority: docs/specs/changes/21-queue-platform/contracts/domain-models.md §4

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  useTaskPlatformSortStore,
  isValidViewMode,
  isValidGroupBy,
  type ViewMode,
  type GroupBy,
} from '../taskPlatformSortStore';

describe('isValidViewMode / isValidGroupBy', () => {
  it('isValidViewMode: 3 viewMode 合法', () => {
    expect(isValidViewMode('grouped')).toBe(true);
    expect(isValidViewMode('switcher')).toBe(true);
    expect(isValidViewMode('mixed')).toBe(true);
  });

  it('isValidViewMode: 非法拒绝', () => {
    expect(isValidViewMode('unknown')).toBe(false);
    expect(isValidViewMode(null)).toBe(false);
  });

  it('isValidGroupBy: 3 groupBy 合法', () => {
    expect(isValidGroupBy('module')).toBe(true);
    expect(isValidGroupBy('status')).toBe(true);
    expect(isValidGroupBy('none')).toBe(true);
  });
});

describe('useTaskPlatformSortStore 基础', () => {
  beforeEach(() => {
    useTaskPlatformSortStore.getState().reset();
  });

  it('默认 state: viewMode=grouped + module=all + sortBy=createdAt-desc', () => {
    const s = useTaskPlatformSortStore.getState();
    expect(s.viewMode).toBe('grouped');
    expect(s.module).toBe('all');
    expect(s.sortBy).toBe('createdAt-desc');
    expect(s.groupBy).toBe('module');
    expect(s.filter).toEqual({});
  });

  it('setViewMode: 合法值更新', () => {
    useTaskPlatformSortStore.getState().setViewMode('switcher');
    expect(useTaskPlatformSortStore.getState().viewMode).toBe('switcher');
  });

  it('setViewMode: 非法值 console.warn + 不更新', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    useTaskPlatformSortStore.getState().setViewMode('unknown' as ViewMode);
    expect(useTaskPlatformSortStore.getState().viewMode).toBe('grouped');
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('setModule: 合法值更新', () => {
    useTaskPlatformSortStore.getState().setModule('model');
    expect(useTaskPlatformSortStore.getState().module).toBe('model');
  });

  it('setModule: 非法值降级为 all', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    useTaskPlatformSortStore.getState().setModule('video' as never);
    expect(useTaskPlatformSortStore.getState().module).toBe('all');
    warnSpy.mockRestore();
  });

  it('setSortBy: 合法值更新', () => {
    useTaskPlatformSortStore.getState().setSortBy('priority-desc');
    expect(useTaskPlatformSortStore.getState().sortBy).toBe('priority-desc');
  });

  it('setSortBy: 非法值 console.warn', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    useTaskPlatformSortStore.getState().setSortBy('unknown' as never);
    expect(useTaskPlatformSortStore.getState().sortBy).toBe('createdAt-desc');
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('setFilter: 更新 filter', () => {
    useTaskPlatformSortStore.getState().setFilter({ status: ['running'] });
    expect(useTaskPlatformSortStore.getState().filter.status).toEqual(['running']);
  });

  it('setGroupBy: 合法值更新', () => {
    useTaskPlatformSortStore.getState().setGroupBy('status');
    expect(useTaskPlatformSortStore.getState().groupBy).toBe('status');
  });

  it('setGroupBy: 非法值降级', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    useTaskPlatformSortStore.getState().setGroupBy('unknown' as GroupBy);
    expect(useTaskPlatformSortStore.getState().groupBy).toBe('module');
    warnSpy.mockRestore();
  });

  it('setModuleFilter: 同时设置 viewMode + module', () => {
    useTaskPlatformSortStore.getState().setModuleFilter({
      moduleKind: 'asset',
      viewMode: 'switcher',
    });
    const s = useTaskPlatformSortStore.getState();
    expect(s.module).toBe('asset');
    expect(s.viewMode).toBe('switcher');
  });

  it('reset: 回到默认 state', () => {
    useTaskPlatformSortStore.getState().setViewMode('mixed');
    useTaskPlatformSortStore.getState().setModule('model');
    useTaskPlatformSortStore.getState().reset();
    const s = useTaskPlatformSortStore.getState();
    expect(s.viewMode).toBe('grouped');
    expect(s.module).toBe('all');
  });
});

describe('useTaskPlatformSortStore 持久化 (persist v2)', () => {
  beforeEach(() => {
    // 清空 localStorage + 重置 store
    localStorage.clear();
    useTaskPlatformSortStore.getState().reset();
  });

  it('persist key = amh-task-platform', () => {
    useTaskPlatformSortStore.getState().setViewMode('switcher');
    const stored = localStorage.getItem('amh-task-platform');
    expect(stored).not.toBeNull();
  });

  it('version = 2', () => {
    useTaskPlatformSortStore.getState().setViewMode('switcher');
    const stored = localStorage.getItem('amh-task-platform');
    expect(stored).toContain('"version":2');
  });
});
