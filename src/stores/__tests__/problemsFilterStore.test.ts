// src/stores/__tests__/problemsFilterStore.test.ts
// 15-bottom-panel-problems: Zustand store + persist 单元测试
// Authority: docs/specs/changes/15-bottom-panel-problems/contracts/domain-models.md §5
// T1.1.4 [CONTRACT_TEST] — 6 contract test 用例

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import {
  useProblemsFilterStore,
  VALID_FILTERS,
  selectFilter,
  selectSetFilter,
  useFilterWithSetter,
} from '../problemsFilterStore';

describe('useProblemsFilterStore', () => {
  beforeEach(() => {
    useProblemsFilterStore.setState({ filter: 'all' });
  });

  it('默认 filter 为 all', () => {
    expect(useProblemsFilterStore.getState().filter).toBe('all');
  });

  it('setFilter 合法值更新 state', () => {
    useProblemsFilterStore.getState().setFilter('error');
    expect(useProblemsFilterStore.getState().filter).toBe('error');

    useProblemsFilterStore.getState().setFilter('warning');
    expect(useProblemsFilterStore.getState().filter).toBe('warning');

    useProblemsFilterStore.getState().setFilter('info');
    expect(useProblemsFilterStore.getState().filter).toBe('info');
  });

  it('setFilter 非法值: console.warn + 不更新 state (INV-PFS-01)', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    useProblemsFilterStore.setState({ filter: 'all' });
    useProblemsFilterStore.getState().setFilter('debug' as never);
    expect(useProblemsFilterStore.getState().filter).toBe('all');
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('setFilter 相同值不触发更新/事件 (INV-PFS-04)', () => {
    useProblemsFilterStore.setState({ filter: 'error' });
    const listener = vi.fn();
    window.addEventListener('problems:filter:change', listener);
    useProblemsFilterStore.getState().setFilter('error'); // 相同值
    expect(listener).not.toHaveBeenCalled();
    window.removeEventListener('problems:filter:change', listener);
  });

  it('setFilter 派发 problems:filter:change CustomEvent (INV-PFS-03)', () => {
    useProblemsFilterStore.setState({ filter: 'all' });
    const listener = vi.fn();
    window.addEventListener('problems:filter:change', listener);
    useProblemsFilterStore.getState().setFilter('warning');
    expect(listener).toHaveBeenCalledTimes(1);
    const event = listener.mock.calls[0][0] as CustomEvent;
    expect(event.type).toBe('problems:filter:change');
    expect(event.detail.filter).toBe('warning');
    expect(event.detail.previousFilter).toBe('all');
    expect(event.detail.fromPersistence).toBe(false);
    expect(typeof event.detail.timestamp).toBe('string');
    window.removeEventListener('problems:filter:change', listener);
  });

  it('reset 重置为 all', () => {
    useProblemsFilterStore.setState({ filter: 'error' });
    useProblemsFilterStore.getState().reset();
    expect(useProblemsFilterStore.getState().filter).toBe('all');
  });

  it('VALID_FILTERS 暴露正确的合法值列表', () => {
    expect(VALID_FILTERS).toEqual(['all', 'error', 'warning', 'info']);
  });

  it('selectors 返回正确字段', () => {
    useProblemsFilterStore.setState({ filter: 'info' });
    const state = useProblemsFilterStore.getState();
    expect(selectFilter(state)).toBe('info');
    expect(typeof selectSetFilter(state)).toBe('function');
  });

  it('useFilterWithSetter 返回组合值', () => {
    useProblemsFilterStore.setState({ filter: 'warning' });
    const { result } = require('@testing-library/react').renderHook(() =>
      useFilterWithSetter(),
    );
    expect(result.current.filter).toBe('warning');
    expect(typeof result.current.setFilter).toBe('function');
  });
});

describe('useProblemsFilterStore (持久化)', () => {
  // 持久化在 jsdom 中需要显式 stub localStorage（jsdom 已提供）
  // 这里主要测试 migrate 函数的降级行为

  it('migrate: 非法持久化值降级为 all (INV-PFS-05)', () => {
    // 直接测试 persist 配置的 migrate 函数
    const persistOptions = (
      useProblemsFilterStore as unknown as {
        persist: { getOptions: () => { migrate?: (p: unknown, v: number) => unknown } };
      }
    ).persist.getOptions();
    const migrate = persistOptions.migrate;
    expect(migrate).toBeDefined();
    // 非法 filter 值 → 降级
    const result1 = migrate!({ filter: 'debug' }, 1) as { filter: string };
    expect(result1.filter).toBe('all');
    // 合法 filter 值 → 保留
    const result2 = migrate!({ filter: 'error' }, 1) as { filter: string };
    expect(result2.filter).toBe('error');
    // 完全无效对象 → 降级
    const result3 = migrate!({ foo: 'bar' }, 1) as { filter: string };
    expect(result3.filter).toBe('all');
    // null → 降级
    const result4 = migrate!(null, 1) as { filter: string };
    expect(result4.filter).toBe('all');
  });
});

describe('useProblemsFilterStore (事件总线集成)', () => {
  let listeners: Array<EventListener>;

  beforeEach(() => {
    listeners = [];
  });

  afterEach(() => {
    for (const l of listeners) {
      window.removeEventListener('problems:filter:change', l);
    }
  });

  it('连续切换 filter 正确触发多次事件', () => {
    const handler = vi.fn();
    const listener: EventListener = (e) => handler(e);
    window.addEventListener('problems:filter:change', listener);
    listeners.push(listener);

    useProblemsFilterStore.getState().setFilter('error');
    useProblemsFilterStore.getState().setFilter('warning');
    useProblemsFilterStore.getState().setFilter('info');

    expect(handler).toHaveBeenCalledTimes(3);
    expect((handler.mock.calls[0][0] as CustomEvent).detail.filter).toBe('error');
    expect((handler.mock.calls[1][0] as CustomEvent).detail.filter).toBe('warning');
    expect((handler.mock.calls[2][0] as CustomEvent).detail.filter).toBe('info');
  });

  it('事件 detail 包含 previousFilter 用于回溯', () => {
    const handler = vi.fn();
    const listener: EventListener = (e) => handler(e);
    window.addEventListener('problems:filter:change', listener);
    listeners.push(listener);

    useProblemsFilterStore.setState({ filter: 'all' });
    useProblemsFilterStore.getState().setFilter('error');
    expect((handler.mock.calls[0][0] as CustomEvent).detail.previousFilter).toBe(
      'all',
    );
  });
});
