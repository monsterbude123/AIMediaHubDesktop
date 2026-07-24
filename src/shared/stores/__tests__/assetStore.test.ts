// src/shared/stores/__tests__/assetStore.test.ts
// 25-asset-deduplication T16.5: assetStore duplicatesOnly 字段单测
// 覆盖:
//   - duplicatesOnly_toggle_updates_filter
//   - duplicatesOnly_resets_on_resetFilters

import { describe, it, expect, beforeEach } from 'vitest';
import { useAssetStore } from '@/shared/stores/assetStore';

function resetStore() {
  useAssetStore.setState({
    filters: {
      search: '',
      fileTypes: [],
      favoriteOnly: false,
      sortBy: 'date',
      sortOrder: 'desc',
      mountId: null,
      // 25 增量
      duplicatesOnly: false,
    },
  });
}

describe('25-asset-deduplication T16.5: useAssetStore.duplicatesOnly', () => {
  beforeEach(() => {
    resetStore();
  });

  it('duplicatesOnly_toggle_updates_filter: setDuplicatesOnly(true) → filters.duplicatesOnly = true', () => {
    expect(useAssetStore.getState().filters.duplicatesOnly).toBe(false);
    useAssetStore.getState().setDuplicatesOnly(true);
    expect(useAssetStore.getState().filters.duplicatesOnly).toBe(true);
    useAssetStore.getState().setDuplicatesOnly(false);
    expect(useAssetStore.getState().filters.duplicatesOnly).toBe(false);
  });

  it('duplicatesOnly_resets_on_resetFilters: 启用后 reset → false', () => {
    useAssetStore.getState().setDuplicatesOnly(true);
    expect(useAssetStore.getState().filters.duplicatesOnly).toBe(true);
    useAssetStore.getState().resetFilters();
    expect(useAssetStore.getState().filters.duplicatesOnly).toBe(false);
  });

  it('duplicatesOnly 字段存在于 DEFAULT_FILTERS（向兼容）', () => {
    resetStore();
    const filters = useAssetStore.getState().filters;
    expect(filters).toHaveProperty('duplicatesOnly');
    expect(filters.duplicatesOnly).toBe(false);
  });
});
