// src/shared/stores/__tests__/recentItemsStore.test.ts
// TDD RED: recentItemsStore 测试 — store-contracts.md §6

import { describe, it, expect, beforeEach } from 'vitest';
import { useRecentItemsStore } from '../recentItemsStore';
import type { RecentItem } from '@shared/types/recentItem';

const mockItem: RecentItem = {
  id: 'item-1',
  name: 'test.png',
  path: '/assets/test.png',
  type: 'asset',
  accessedAt: '2026-07-23T10:00:00.000Z',
};

const mockItem2: RecentItem = {
  id: 'item-2',
  name: 'model.safetensors',
  path: '/models/model.safetensors',
  type: 'model',
  accessedAt: '2026-07-22T08:00:00.000Z',
};

const initialState = {
  items: [],
  isLoading: false,
  error: null,
};

describe('recentItemsStore', () => {
  beforeEach(() => {
    useRecentItemsStore.setState(initialState);
  });

  it('初始状态 items=[] isEmpty', () => {
    const state = useRecentItemsStore.getState();
    expect(state.items).toEqual([]);
    expect(state.isLoading).toBe(false);
    expect(state.error).toBeNull();
  });

  it('addItem 添加条目到 items', () => {
    useRecentItemsStore.getState().addItem(mockItem);
    const state = useRecentItemsStore.getState();
    expect(state.items).toHaveLength(1);
    expect(state.items[0]).toEqual(mockItem);
  });

  it('addItem 去重：同 id 覆盖旧条目', () => {
    const store = useRecentItemsStore.getState();
    store.addItem(mockItem);
    store.addItem({ ...mockItem, name: 'updated.png' });
    const state = useRecentItemsStore.getState();
    expect(state.items).toHaveLength(1);
    expect(state.items[0].name).toBe('updated.png');
  });

  it('clearAll 清空 items', () => {
    const store = useRecentItemsStore.getState();
    store.addItem(mockItem);
    store.addItem(mockItem2);
    store.clearAll();
    expect(useRecentItemsStore.getState().items).toEqual([]);
  });

  it('fetchRecent success 设置 items + isLoading=false', async () => {
    const store = useRecentItemsStore.getState();
    // fetchRecent 在 store 中默认实现为清空当前项（deck 本地无后端时）
    store.addItem(mockItem);
    await store.fetchRecent();
    const state = useRecentItemsStore.getState();
    expect(state.isLoading).toBe(false);
    // 默认实现保留原有 items（无后端时的降级行为）
    expect(state.items).toHaveLength(1);
  });

  it('isLoading 初始为 false', () => {
    expect(useRecentItemsStore.getState().isLoading).toBe(false);
  });
});
