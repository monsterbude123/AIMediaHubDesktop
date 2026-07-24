// src/modules/tasks/CategoryListSidebar.tsx
// Sidebar Tab: 任务分类列表 (26-ui-redesign F3: B→A 升级)

import { Loader, Clock, CheckCircle2, XCircle, PauseCircle, BarChart3 } from 'lucide-react';
import { useTaskStore } from '@shared/stores/taskStore';

const CATEGORIES = [
  { id: 'running', label: '进行中', icon: Loader, iconClass: 'text-state-info' },
  { id: 'queued', label: '排队中', icon: Clock, iconClass: 'text-state-warning' },
  { id: 'completed', label: '已完成', icon: CheckCircle2, iconClass: 'text-state-success' },
  { id: 'failed', label: '失败', icon: XCircle, iconClass: 'text-state-error' },
  { id: 'paused', label: '已暂停', icon: PauseCircle, iconClass: 'text-state-warning' },
  { id: 'all', label: '全部任务', icon: BarChart3, iconClass: 'text-muted-foreground' },
];

export default function CategoryListSidebar() {
  const selectedCategory = useTaskStore((s) => s.selectedCategory);
  const setSelectedCategory = useTaskStore((s) => s.setSelectedCategory);
  const getCategoryCounts = useTaskStore((s) => s.getCategoryCounts);
  const counts = getCategoryCounts();

  return (
    <div className="flex-1 overflow-y-auto" data-scroll-region="sidebar">
      <div className="py-1">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setSelectedCategory(cat.id)}
            className={`w-full flex items-center gap-2 h-7 px-3 text-xs transition-colors ${
              selectedCategory === cat.id
                ? 'bg-accent text-foreground'
                : 'text-sidebar-foreground hover:bg-hover'
            }`}
          >
            <cat.icon className={`w-3.5 h-3.5 ${cat.iconClass}`} />
            <span>{cat.label}</span>
            <span className="ml-auto text-[10px] text-muted-foreground">{counts[cat.id] ?? 0}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
