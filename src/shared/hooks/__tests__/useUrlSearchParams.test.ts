/**
 * useUrlSearchParams.test.ts — URL ↔ useAssetStore 双向同步 hook 测试（v4.1 增量 M5/D5）
 *
 * 覆盖 BDD 场景（assets-module-view.md §3.5）:
 *   1. 启动时从 URL 读取 8 param → 同步到 useAssetStore
 *   2. store 变更时 debounce 300ms → history.replaceState 写回
 *   3. popstate 事件 → 重新读取 URL → 更新 store
 *   4. 8 param 正确解析/序列化（多选 file_type / favorite_only / sort 验证）
 *   5. 空 URL 不写入（避免无意义 replaceState）
 *
 * 关联原型: docs/specs/changes/02-asset-management/prototypes/assets-module-view.md §3.5
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useUrlSearchParams } from '@/shared/hooks/useUrlSearchParams';
import { useAssetStore } from '@/shared/stores/assetStore';

function setUrlSearch(qs: string) {
  const url = qs
    ? `${window.location.pathname}?${qs}`
    : window.location.pathname;
  window.history.replaceState(null, '', url);
}

function getUrlSearch(): string {
  return window.location.search.replace(/^\?/, '');
}

function resetStore() {
  useAssetStore.setState({
    viewMode: 'grid',
    filters: {
      search: '',
      fileTypes: [],
      favoriteOnly: false,
      sortBy: 'date',
      sortOrder: 'desc',
      mountId: null,
      // 25-asset-deduplication
      duplicatesOnly: false,
    },
    selectionMode: false,
  });
}

describe('useUrlSearchParams (v4.1 增量 M5/D5)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetStore();
    setUrlSearch('');
  });

  afterEach(() => {
    vi.useRealTimers();
    setUrlSearch('');
  });

  it('BDD-1: 启动时从 URL 读取 8 param → 同步到 useAssetStore', () => {
    setUrlSearch(
      'search=test&file_type=image,video&favorite_only=true&sort_by=name&sort_order=asc&mount_id=m1&view=list&select=true',
    );

    renderHook(() => useUrlSearchParams());

    const state = useAssetStore.getState();
    expect(state.filters.search).toBe('test');
    expect(state.filters.fileTypes).toEqual(['image', 'video']);
    expect(state.filters.favoriteOnly).toBe(true);
    expect(state.filters.sortBy).toBe('name');
    expect(state.filters.sortOrder).toBe('asc');
    expect(state.filters.mountId).toBe('m1');
    expect(state.viewMode).toBe('list');
    expect(state.selectionMode).toBe(true);
  });

  it('BDD-2: store 变更时 debounce 300ms → history.replaceState 写回 URL', () => {
    renderHook(() => useUrlSearchParams());

    // 修改 store
    act(() => {
      useAssetStore.getState().setSearch('hello');
    });

    // 立即检查：未到 debounce 时间，URL 不应被修改
    expect(getUrlSearch()).toBe('');

    // 推进 300ms
    act(() => {
      vi.advanceTimersByTime(300);
    });

    // URL 应该被写回
    expect(getUrlSearch()).toContain('search=hello');
  });

  it('BDD-3: popstate 事件 → 重新读取 URL → 更新 store', () => {
    renderHook(() => useUrlSearchParams());

    // 模拟用户前进/后退导致 URL 变化
    setUrlSearch('search=popped&file_type=audio');
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    const state = useAssetStore.getState();
    expect(state.filters.search).toBe('popped');
    expect(state.filters.fileTypes).toEqual(['audio']);
  });

  it('BDD-4: 8 param 正确解析/序列化（含非法值降级 + 多选 file_type）', () => {
    // 非法 sort_by 降级为 'date'
    setUrlSearch('file_type=image,invalid,video&sort_by=invalid');

    renderHook(() => useUrlSearchParams());

    const state = useAssetStore.getState();
    expect(state.filters.fileTypes).toEqual(['image', 'video']); // 非法值被过滤
    expect(state.filters.sortBy).toBe('date'); // 非法值降级

    // 触发 store 变更 → 写回 URL
    act(() => {
      useAssetStore.getState().setSortBy('name');
    });
    act(() => {
      vi.advanceTimersByTime(300);
    });

    // sort_by=name 应被写出（fileTypes 不在 URL 中因为与初值不同会被写出）
    const qs = getUrlSearch();
    expect(qs).toContain('sort_by=name');
    expect(qs).toContain('file_type=image%2Cvideo'); // URL encoded comma
  });

  it('BDD-5: 空 URL 不写入（默认值不污染 URL）', () => {
    renderHook(() => useUrlSearchParams());

    // store 初值是默认（search='', viewMode='grid' 等）→ 不应写入 URL
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(getUrlSearch()).toBe('');
  });

  it('BDD-6: 多次连续修改 store → debounce 合并（仅最后一次生效）', () => {
    renderHook(() => useUrlSearchParams());

    act(() => {
      useAssetStore.getState().setSearch('a');
    });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    act(() => {
      useAssetStore.getState().setSearch('ab');
    });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    act(() => {
      useAssetStore.getState().setSearch('abc');
    });
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(getUrlSearch()).toContain('search=abc');
  });

  it('BDD-7: mount_id 解析与序列化（含 url-decoded 值）', () => {
    setUrlSearch('mount_id=mount-default');

    renderHook(() => useUrlSearchParams());
    expect(useAssetStore.getState().filters.mountId).toBe('mount-default');

    // 修改 mountId 触发写回
    act(() => {
      useAssetStore.getState().setMountId('mount-other');
    });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(getUrlSearch()).toContain('mount_id=mount-other');
  });

  it('BDD-8: 卸载 hook 时清理 debounce 定时器', () => {
    const { unmount } = renderHook(() => useUrlSearchParams());

    act(() => {
      useAssetStore.getState().setSearch('will-be-cleared');
    });

    // 卸载（清理副作用）
    unmount();

    // 推进 debounce 时间（不应再触发）
    act(() => {
      vi.advanceTimersByTime(500);
    });

    // URL 不会被写回（因为 hook 已卸载）
    expect(getUrlSearch()).toBe('');
  });

  // ── 25-asset-deduplication T11: duplicates 双向绑定 ──

  it('T11.1: 启动时从 URL ?duplicates=1 → 同步 store.duplicatesOnly=true', () => {
    setUrlSearch('duplicates=1');
    renderHook(() => useUrlSearchParams());
    expect(useAssetStore.getState().filters.duplicatesOnly).toBe(true);
  });

  it('T11.2: 启动时 URL 无 duplicates → 缺省 false', () => {
    renderHook(() => useUrlSearchParams());
    expect(useAssetStore.getState().filters.duplicatesOnly).toBe(false);
  });

  it('T11.3: 启动时 URL ?duplicates=0 / ?duplicates=invalid → 缺省 false（容错）', () => {
    setUrlSearch('duplicates=0');
    renderHook(() => useUrlSearchParams());
    expect(useAssetStore.getState().filters.duplicatesOnly).toBe(false);

    setUrlSearch('duplicates=invalid');
    renderHook(() => useUrlSearchParams());
    expect(useAssetStore.getState().filters.duplicatesOnly).toBe(false);
  });

  it('T11.4: store.setDuplicatesOnly(true) → debounce 写回 URL ?duplicates=1', () => {
    renderHook(() => useUrlSearchParams());
    act(() => {
      useAssetStore.getState().setDuplicatesOnly(true);
    });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(getUrlSearch()).toContain('duplicates=1');
  });

  it('T11.5: store.setDuplicatesOnly(false) → URL 移除 duplicates param', () => {
    setUrlSearch('duplicates=1');
    renderHook(() => useUrlSearchParams());
    act(() => {
      useAssetStore.getState().setDuplicatesOnly(false);
    });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(getUrlSearch()).not.toContain('duplicates=');
  });

  it('T11.6: popstate → 重新读取 URL → 更新 store', () => {
    renderHook(() => useUrlSearchParams());
    setUrlSearch('duplicates=1');
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(useAssetStore.getState().filters.duplicatesOnly).toBe(true);
  });
});
