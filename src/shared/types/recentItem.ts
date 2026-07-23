// src/shared/types/recentItem.ts
// 最近打开资产类型 — store-contracts.md §6

export interface RecentItem {
  id: string;
  name: string;
  path: string;
  type: 'asset' | 'model' | 'task';
  accessedAt: string; // ISO 8601
}
