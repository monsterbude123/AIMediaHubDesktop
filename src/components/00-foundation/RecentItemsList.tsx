// RecentItemsList — 最近打开列表容器
// 原型: ui-ux-logic.md §1 RecentItems §2.2

import type { RecentItem as RecentItemType } from '@shared/types/recentItem';
import { RecentItem } from './RecentItem';

export interface RecentItemsListProps {
  items: RecentItemType[];
  isLoading: boolean;
  onItemClick: (item: RecentItemType) => void;
}

export function RecentItemsList({
  items,
  isLoading,
  onItemClick,
}: RecentItemsListProps) {
  // 空列表且非加载中 → 不渲染
  if (!isLoading && items.length === 0) return null;

  return (
    <div className="mb-10">
      <h2 className="text-sm font-medium text-foreground mb-3">最近打开</h2>

      {isLoading ? (
        <div className="flex flex-col gap-2" aria-label="加载中">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-9 rounded bg-muted animate-pulse"
              aria-hidden="true"
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col">
          {items.slice(0, 5).map((item) => (
            <RecentItem key={item.id} item={item} onClick={onItemClick} />
          ))}
        </div>
      )}
    </div>
  );
}
