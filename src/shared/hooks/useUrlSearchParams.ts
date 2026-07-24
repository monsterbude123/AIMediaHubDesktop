// src/shared/hooks/useUrlSearchParams.ts
// URL ↔ useAssetStore 双向同步（v4.1 增量 M5 / D5 决策）
//
// 9 个 query param（25-asset-deduplication 增量 1 个）:
//   - ?search=xxx          搜索框值
//   - ?file_type=image,video  类型多选（逗号分隔）
//   - ?favorite_only=true  收藏过滤
//   - ?sort_by=name|date|size|type  排序字段
//   - ?sort_order=asc|desc 排序方向
//   - ?mount_id=xxx        挂载点过滤
//   - ?view=grid|list      视图模式
//   - ?select=true         批量选择模式
//   - ?duplicates=1        25 增量 — 仅显示重复资产
//
// 实现契约:
//   - 启动时从 window.location.search 读取 9 param → 同步到 useAssetStore
//   - useAssetStore 变更时 debounce 300ms → history.replaceState 写回（不污染 history stack）
//   - 监听 popstate 事件 → 重新读取 URL → 更新 store（浏览器前进/后退）

import { useEffect, useRef } from 'react';
import { useAssetStore } from '@/shared/stores/assetStore';
import type { AssetFileType, SortBy, SortOrder } from '@/shared/types/asset';

const FILE_TYPE_SET: ReadonlySet<AssetFileType> = new Set([
  'image',
  'video',
  'audio',
  '3d_model',
  'text',
]);

const SORT_BY_SET: ReadonlySet<SortBy> = new Set(['name', 'date', 'size', 'type']);

const SORT_ORDER_SET: ReadonlySet<SortOrder> = new Set(['asc', 'desc']);

// ponytail: 8 param → store setter 映射 | 触发条件: 新增 param 必须同步两边 | 添加日期: 2026-07-10
interface ParsedUrlState {
  search: string;
  fileTypes: AssetFileType[];
  favoriteOnly: boolean;
  sortBy: SortBy;
  sortOrder: SortOrder;
  mountId: string | null;
  viewMode: 'grid' | 'list';
  selectionMode: boolean;
  // 25-asset-deduplication: URL param → store 双向绑定（T11.1）
  duplicatesOnly: boolean;
}

function readFromUrl(search: string): ParsedUrlState {
  const params = new URLSearchParams(search);

  const fileTypeRaw = params.get('file_type') ?? '';
  const fileTypes = fileTypeRaw
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is AssetFileType => FILE_TYPE_SET.has(s as AssetFileType));

  const sortByRaw = params.get('sort_by') ?? 'date';
  const sortBy: SortBy = SORT_BY_SET.has(sortByRaw as SortBy)
    ? (sortByRaw as SortBy)
    : 'date';

  const sortOrderRaw = params.get('sort_order') ?? 'desc';
  const sortOrder: SortOrder = SORT_ORDER_SET.has(sortOrderRaw as SortOrder)
    ? (sortOrderRaw as SortOrder)
    : 'desc';

  const viewRaw = params.get('view') ?? 'grid';
  const viewMode: 'grid' | 'list' = viewRaw === 'list' ? 'list' : 'grid';

  return {
    search: params.get('search') ?? '',
    fileTypes,
    favoriteOnly: params.get('favorite_only') === 'true',
    sortBy,
    sortOrder,
    mountId: params.get('mount_id') || null,
    viewMode,
    selectionMode: params.get('select') === 'true',
    // 25-asset-deduplication: 容错解析（仅 '1' → true，其他/缺省 → false）
    duplicatesOnly: params.get('duplicates') === '1',
  };
}

function buildQueryString(state: ParsedUrlState): string {
  const params = new URLSearchParams();
  if (state.search) params.set('search', state.search);
  if (state.fileTypes.length > 0) params.set('file_type', state.fileTypes.join(','));
  if (state.favoriteOnly) params.set('favorite_only', 'true');
  if (state.sortBy !== 'date') params.set('sort_by', state.sortBy);
  if (state.sortOrder !== 'desc') params.set('sort_order', state.sortOrder);
  if (state.mountId) params.set('mount_id', state.mountId);
  if (state.viewMode !== 'grid') params.set('view', state.viewMode);
  if (state.selectionMode) params.set('select', 'true');
  // 25-asset-deduplication: 仅在启用时写出
  if (state.duplicatesOnly) params.set('duplicates', '1');
  return params.toString();
}

function snapshotFromStore(): ParsedUrlState {
  const s = useAssetStore.getState();
  return {
    search: s.filters.search,
    fileTypes: s.filters.fileTypes,
    favoriteOnly: s.filters.favoriteOnly,
    sortBy: s.filters.sortBy,
    sortOrder: s.filters.sortOrder,
    mountId: s.filters.mountId,
    viewMode: s.viewMode,
    selectionMode: s.selectionMode,
    // 25-asset-deduplication: 必须把 store 字段映射进 snapshot，否则 buildQueryString 不会写出 ?duplicates=1（T11.4 修复）
    duplicatesOnly: s.filters.duplicatesOnly,
  };
}

function applyToStore(parsed: ParsedUrlState): void {
  const store = useAssetStore.getState();
  // 8 param 同步：仅在差异时调用 setter 避免触发额外订阅
  if (store.filters.search !== parsed.search) store.setSearch(parsed.search);
  // fileTypes 数组 — 仅在内容不同时更新（深比较）
  if (
    store.filters.fileTypes.length !== parsed.fileTypes.length ||
    store.filters.fileTypes.some((t, i) => t !== parsed.fileTypes[i])
  ) {
    // 简单同步：通过 toggleFileType 重置
    const current = [...store.filters.fileTypes];
    for (const t of current) store.toggleFileType(t);
    for (const t of parsed.fileTypes) store.toggleFileType(t);
  }
  if (store.filters.favoriteOnly !== parsed.favoriteOnly) {
    store.setFavoriteOnly(parsed.favoriteOnly);
  }
  if (store.filters.sortBy !== parsed.sortBy) store.setSortBy(parsed.sortBy);
  if (store.filters.sortOrder !== parsed.sortOrder) {
    store.setSortOrder(parsed.sortOrder);
  }
  if (store.filters.mountId !== parsed.mountId) {
    store.setMountId(parsed.mountId);
  }
  if (store.viewMode !== parsed.viewMode) store.setViewMode(parsed.viewMode);
  if (store.selectionMode !== parsed.selectionMode) {
    if (parsed.selectionMode) store.enterSelectionMode();
    else store.exitSelectionMode();
  }
  // 25-asset-deduplication
  if (store.filters.duplicatesOnly !== parsed.duplicatesOnly) {
    store.setDuplicatesOnly(parsed.duplicatesOnly);
  }
}

const DEBOUNCE_MS = 300;

/**
 * URL ↔ useAssetStore 双向同步 Hook
 *
 * 启动时读 URL → 同步到 store
 * store 变更时 debounce 300ms → 写回 URL
 * popstate → 重新读取 URL → 更新 store
 */
export function useUrlSearchParams(): void {
  const isFirstRenderRef = useRef(true);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 启动时从 URL 读取 → 同步到 store
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const parsed = readFromUrl(window.location.search);
    applyToStore(parsed);
    // 标记首渲染完成
    isFirstRenderRef.current = false;
    // 故意禁用依赖：仅启动时执行一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 订阅 store → debounce 写回 URL
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const unsubscribe = useAssetStore.subscribe((state) => {
      // 首渲染期间不写回（避免覆盖 URL 初值）
      if (isFirstRenderRef.current) return;
      const snapshot = snapshotFromStore();
      void state; // 触发订阅用
      const qs = buildQueryString(snapshot);
      // 与当前 URL 相同则跳过（避免无意义 replaceState）
      const currentQs = window.location.search.replace(/^\?/, '');
      if (qs === currentQs) return;

      // debounce 300ms
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = setTimeout(() => {
        const newUrl = qs
          ? `${window.location.pathname}?${qs}`
          : window.location.pathname;
        window.history.replaceState(null, '', newUrl);
      }, DEBOUNCE_MS);
    });
    return () => {
      unsubscribe();
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  // 监听 popstate → 重新读取 URL → 更新 store
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const parsed = readFromUrl(window.location.search);
      applyToStore(parsed);
    };
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);
}
