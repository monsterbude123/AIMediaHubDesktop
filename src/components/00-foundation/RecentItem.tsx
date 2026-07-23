// RecentItem — 最近打开列表行
// 原型: ui-ux-logic.md §1 RecentItem §2.2

import type { RecentItem as RecentItemType } from '@shared/types/recentItem';
import { File, Cpu, ListTodo, Clock } from 'lucide-react';

const TYPE_ICONS: Record<string, typeof File> = {
  asset: File,
  model: Cpu,
  task: ListTodo,
};

interface RecentItemProps {
  item: RecentItemType;
  onClick: (item: RecentItemType) => void;
}

/** 格式化 ISO 时间戳为相对时间 */
function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return '刚刚';
  if (mins < 60) return `${mins} 分钟前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} 天前`;
  return new Date(iso).toLocaleDateString('zh-CN');
}

export function RecentItem({ item, onClick }: RecentItemProps) {
  const TypeIcon = TYPE_ICONS[item.type] ?? File;

  return (
    <button
      type="button"
      onClick={() => onClick(item)}
      title={item.path}
      aria-label={`打开 ${item.name}`}
      className="flex items-center gap-3 py-2 px-2 rounded-md transition-colors duration-150 hover:bg-hover w-full text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <TypeIcon className="w-4 h-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="text-sm truncate text-foreground min-w-0">{item.name}</span>
      <span className="text-xs truncate text-muted-foreground font-mono hidden sm:inline">
        {item.path}
      </span>
      <span className="text-xs shrink-0 ml-auto whitespace-nowrap text-muted-foreground">
        <Clock className="w-3 h-3 inline mr-1" aria-hidden="true" />
        {formatRelativeTime(item.accessedAt)}
      </span>
    </button>
  );
}
