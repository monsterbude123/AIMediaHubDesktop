// src/stores/__tests__/queueSortStore.test.ts
// 16-bottom-panel-queue: Zustand queueSortStore + persist 单元测试
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/domain-models.md §3
// T1.1.2 [NOW] [TDD] — 5+ contract test 用例

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  useQueueSortStore,
  selectSortBy,
  selectSetSortBy,
  selectReset,
} from '../queueSortStore';

describe('useQueueSortStore (基础)', () => {
  beforeEach(() => {
    useQueueSortStore.setState({ sortBy: 'createdAt-desc' });
  });

  it('默认 sortBy 为 createdAt-desc (INV-001)', () => {
    expect(useQueueSortStore.getState().sortBy).toBe('createdAt-desc');
  });

  it('setSortBy 合法值更新 state', () => {
    useQueueSortStore.getState().setSortBy('priority-desc');
    expect(useQueueSortStore.getState().sortBy).toBe('priority-desc');

    useQueueSortStore.getState().setSortBy('createdAt-asc');
    expect(useQueueSortStore.getState().sortBy).toBe('createdAt-asc');
  });

  it('setSortBy 非法值: console.warn + 不更新 state', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    useQueueSortStore.setState({ sortBy: 'createdAt-desc' });
    useQueueSortStore.getState().setSortBy('invalid' as never);
    expect(useQueueSortStore.getState().sortBy).toBe('createdAt-desc');
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('reset 重置为 createdAt-desc', () => {
    useQueueSortStore.setState({ sortBy: 'priority-desc' });
    useQueueSortStore.getState().reset();
    expect(useQueueSortStore.getState().sortBy).toBe('createdAt-desc');
  });

  it('selectors 返回正确字段', () => {
    useQueueSortStore.setState({ sortBy: 'priority-desc' });
    const state = useQueueSortStore.getState();
    expect(selectSortBy(state)).toBe('priority-desc');
    expect(typeof selectSetSortBy(state)).toBe('function');
    expect(typeof selectReset(state)).toBe('function');
  });
});

describe('useQueueSortStore (持久化)', () => {
  it('migrate: 非法 sortBy 降级为 createdAt-desc', () => {
    const persistOptions = (
      useQueueSortStore as unknown as {
        persist: { getOptions: () => { migrate?: (p: unknown, v: number) => unknown } };
      }
    ).persist.getOptions();
    const migrate = persistOptions.migrate;
    expect(migrate).toBeDefined();
    // 非法 sortBy → 降级
    const result1 = migrate!({ sortBy: 'invalid' }, 1) as { sortBy: string };
    expect(result1.sortBy).toBe('createdAt-desc');
    // 合法 sortBy → 保留
    const result2 = migrate!({ sortBy: 'priority-desc' }, 1) as { sortBy: string };
    expect(result2.sortBy).toBe('priority-desc');
    // 完全无效对象 → 降级
    const result3 = migrate!({ foo: 'bar' }, 1) as { sortBy: string };
    expect(result3.sortBy).toBe('createdAt-desc');
    // null → 降级
    const result4 = migrate!(null, 1) as { sortBy: string };
    expect(result4.sortBy).toBe('createdAt-desc');
  });

  it('persist key 使用 amh-queue-filter (与 11 协调规范一致)', () => {
    const persistOptions = (
      useQueueSortStore as unknown as {
        persist: { getOptions: () => { name?: string } };
      }
    ).persist.getOptions();
    expect(persistOptions.name).toBe('amh-queue-filter');
  });

  it('version = 1', () => {
    const persistOptions = (
      useQueueSortStore as unknown as {
        persist: { getOptions: () => { version?: number } };
      }
    ).persist.getOptions();
    expect(persistOptions.version).toBe(1);
  });
});
