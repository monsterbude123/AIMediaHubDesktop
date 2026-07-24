// src/shared/stores/assetStore.ts
// Zustand store — 资产管理全局状态（视图模式/筛选/多选/Lightbox）

import { create } from 'zustand';
import type { AssetSummary, AssetFileType, SortBy, SortOrder } from '../types/asset';

export type ViewMode = 'grid' | 'list';

export interface AssetFilters {
  search: string;
  fileTypes: AssetFileType[];
  favoriteOnly: boolean;
  sortBy: SortBy;
  sortOrder: SortOrder;
  // M5 增量 (T5.1): URL 同步 8 param 之一 — 挂载点过滤
  mountId: string | null;
  // 25-asset-deduplication: 仅显示重复资产（c5）
  duplicatesOnly: boolean;
}

export interface AssetState {
  // 视图
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;

  // 筛选
  filters: AssetFilters;
  setSearch: (search: string) => void;
  toggleFileType: (ft: AssetFileType) => void;
  setFavoriteOnly: (v: boolean) => void;
  setSortBy: (sortBy: SortBy) => void;
  setSortOrder: (order: SortOrder) => void;
  // M5 增量 (T5.1): 挂载点过滤 setter
  setMountId: (mountId: string | null) => void;
  // 25-asset-deduplication (T10): 重复过滤 setter
  setDuplicatesOnly: (v: boolean) => void;
  resetFilters: () => void;

  // 多选
  selectionMode: boolean;
  selectedIds: Set<number>;
  lastClickedId: number | null;
  enterSelectionMode: () => void;
  exitSelectionMode: () => void;
  toggleSelection: (id: number) => void;
  rangeSelect: (id: number) => void;
  selectAll: (ids: number[]) => void;
  deselectAll: () => void;

  // Lightbox
  lightboxAssetId: number | null;
  lightboxAssetIds: number[];
  openLightbox: (assetId: number, assetIds: number[]) => void;
  closeLightbox: () => void;
  navigateLightbox: (direction: 'prev' | 'next') => void;

  // 资产缓存（用于乐观更新等）
  assetCache: Map<number, AssetSummary>;
  updateAssetInCache: (asset: AssetSummary) => void;
  removeAssetFromCache: (id: number) => void;
  setAssetCache: (assets: AssetSummary[]) => void;
}

const DEFAULT_FILTERS: AssetFilters = {
  search: '',
  fileTypes: [],
  favoriteOnly: false,
  sortBy: 'date',
  sortOrder: 'desc',
  mountId: null,
  // 25-asset-deduplication
  duplicatesOnly: false,
};

export const useAssetStore = create<AssetState>((set) => ({
  // 视图
  viewMode: (localStorage.getItem('ui.asset_view_mode') as ViewMode) || 'grid',
  setViewMode: (mode) => {
    localStorage.setItem('ui.asset_view_mode', mode);
    set({ viewMode: mode });
  },

  // 筛选
  filters: { ...DEFAULT_FILTERS },
  setSearch: (search) =>
    set((s) => ({ filters: { ...s.filters, search } })),
  toggleFileType: (ft) =>
    set((s) => {
      const current = s.filters.fileTypes;
      const next = current.includes(ft)
        ? current.filter((t) => t !== ft)
        : [...current, ft];
      return { filters: { ...s.filters, fileTypes: next } };
    }),
  setFavoriteOnly: (v) =>
    set((s) => ({ filters: { ...s.filters, favoriteOnly: v } })),
  setSortBy: (sortBy) =>
    set((s) => ({ filters: { ...s.filters, sortBy } })),
  setSortOrder: (order) =>
    set((s) => ({ filters: { ...s.filters, sortOrder: order } })),
  // M5 增量 (T5.1): 挂载点过滤 setter
  setMountId: (mountId) =>
    set((s) => ({ filters: { ...s.filters, mountId } })),
  // 25-asset-deduplication: 重复过滤 setter
  setDuplicatesOnly: (v) =>
    set((s) => ({ filters: { ...s.filters, duplicatesOnly: v } })),
  resetFilters: () => set({ filters: { ...DEFAULT_FILTERS } }),

  // 多选
  selectionMode: false,
  selectedIds: new Set<number>(),
  lastClickedId: null,
  enterSelectionMode: () => set({ selectionMode: true, selectedIds: new Set(), lastClickedId: null }),
  exitSelectionMode: () => set({ selectionMode: false, selectedIds: new Set(), lastClickedId: null }),
  toggleSelection: (id) =>
    set((s) => {
      const next = new Set(s.selectedIds);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return { selectedIds: next, lastClickedId: id };
    }),
  rangeSelect: (id) =>
    set((s) => {
      if (s.lastClickedId === null) {
        return { selectedIds: new Set([id]), lastClickedId: id };
      }
      // 需要 assetIds 来构建范围 — 由调用方通过 selectAll + toggle 处理
      // 这里仅设置 lastClickedId 供组件层处理
      return { lastClickedId: id };
    }),
  selectAll: (ids) => set({ selectedIds: new Set(ids) }),
  deselectAll: () => set({ selectedIds: new Set(), lastClickedId: null }),

  // Lightbox
  lightboxAssetId: null,
  lightboxAssetIds: [],
  openLightbox: (assetId, assetIds) =>
    set({ lightboxAssetId: assetId, lightboxAssetIds: assetIds }),
  closeLightbox: () =>
    set({ lightboxAssetId: null, lightboxAssetIds: [] }),
  navigateLightbox: (direction) =>
    set((s) => {
      if (s.lightboxAssetId === null || s.lightboxAssetIds.length === 0) return {};
      const idx = s.lightboxAssetIds.indexOf(s.lightboxAssetId);
      if (idx === -1) return {};
      const nextIdx = direction === 'prev'
        ? Math.max(0, idx - 1)
        : Math.min(s.lightboxAssetIds.length - 1, idx + 1);
      return { lightboxAssetId: s.lightboxAssetIds[nextIdx] };
    }),

  // 资产缓存
  assetCache: new Map(),
  updateAssetInCache: (asset) =>
    set((s) => {
      const next = new Map(s.assetCache);
      next.set(asset.id, asset);
      return { assetCache: next };
    }),
  removeAssetFromCache: (id) =>
    set((s) => {
      const next = new Map(s.assetCache);
      next.delete(id);
      return { assetCache: next };
    }),
  setAssetCache: (assets) =>
    set({ assetCache: new Map(assets.map((a) => [a.id, a])) }),
}));
