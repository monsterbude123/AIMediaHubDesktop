// src/modules/tasks/FilterSidebar.tsx
// Sidebar Tab: 任务筛选器 (26-ui-redesign F3: B→A 升级)

import { Search } from 'lucide-react';
import { useTaskStore } from '@shared/stores/taskStore';

export default function FilterSidebar() {
  const search = useTaskStore((s) => s.search);
  const typeFilter = useTaskStore((s) => s.typeFilter);
  const statusFilter = useTaskStore((s) => s.statusFilter);
  const setSearch = useTaskStore((s) => s.setSearch);
  const setTypeFilter = useTaskStore((s) => s.setTypeFilter);
  const setStatusFilter = useTaskStore((s) => s.setStatusFilter);

  return (
    <div className="flex-1 overflow-y-auto p-3 space-y-4" data-scroll-region="sidebar">
      {/* 搜索 */}
      <div>
        <h4 className="text-[11px] text-muted-foreground mb-2">搜索</h4>
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <input
            className="w-full h-7 pl-7 pr-2 text-xs rounded-md bg-input border border-border text-foreground placeholder:text-muted-foreground"
            placeholder="搜索任务..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>
      {/* 类型筛选 */}
      <div>
        <h4 className="text-[11px] text-muted-foreground mb-2">任务类型</h4>
        <div className="space-y-0.5">
          {(['all', 'image-gen', 'video-gen', 'download'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTypeFilter(t)}
              className={`w-full text-left h-7 px-2 text-xs rounded transition-colors ${
                typeFilter === t ? 'bg-accent text-foreground' : 'text-sidebar-foreground hover:bg-hover'
              }`}
            >
              {t === 'all' ? '全部' : t === 'image-gen' ? '图像生成' : t === 'video-gen' ? '视频生成' : '下载'}
            </button>
          ))}
        </div>
      </div>
      {/* 状态筛选 */}
      <div>
        <h4 className="text-[11px] text-muted-foreground mb-2">任务状态</h4>
        <div className="space-y-0.5">
          {(['all', 'running', 'queued', 'completed', 'failed'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`w-full text-left h-7 px-2 text-xs rounded transition-colors ${
                statusFilter === s ? 'bg-accent text-foreground' : 'text-sidebar-foreground hover:bg-hover'
              }`}
            >
              {s === 'all' ? '全部' : s === 'running' ? '进行中' : s === 'queued' ? '排队中' : s === 'completed' ? '已完成' : '失败'}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
