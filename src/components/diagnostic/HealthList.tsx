// HealthItem + HealthList — Sidebar 健康列表
// Phase C3: dot(w-2 h-2) + 名称(text-xs) + 描述(text-[11px] ml-4)
// 双Tab切换: "系统健康" / "数据源"

import { useState } from 'react';

export type HealthItemStatus = 'green' | 'gray' | 'red';

export interface HealthItemProps {
  source: string;
  name: string;
  status: HealthItemStatus;
  description?: string;
  isActive?: boolean;
  onClick?: () => void;
}

const DOT_COLOR_MAP: Record<HealthItemStatus, string> = {
  green: 'bg-[#22C55E]',
  gray: 'bg-muted-foreground',
  red: 'bg-destructive',
};

export function HealthItem({
  source,
  name,
  status,
  description,
  isActive = false,
  onClick,
}: HealthItemProps) {
  const isAbnormal = status === 'red';

  return (
    <button
      type="button"
      data-testid={`health-item-${source}`}
      data-status={status}
      onClick={onClick}
      className={`w-full flex flex-col gap-0.5 px-3 py-2 text-left transition-colors hover:bg-hover ${
        isActive ? 'bg-accent' : ''
      } ${isAbnormal ? 'bg-[rgba(239,68,68,0.06)]' : ''}`}
    >
      <div className="flex items-center gap-1.5">
        <span
          data-testid={`health-item-dot-${source}`}
          className={`inline-block w-2 h-2 rounded-full shrink-0 ${DOT_COLOR_MAP[status]}`}
        />
        <span className="text-xs truncate">{name}</span>
      </div>
      {description && (
        <span
          className={`text-[11px] ml-4 truncate ${
            isAbnormal ? 'text-destructive' : 'text-muted-foreground'
          }`}
        >
          {description}
        </span>
      )}
    </button>
  );
}

// ── HealthList 容器 ──

export interface HealthListSource {
  source: string;
  name: string;
  status: HealthItemStatus;
  description?: string;
}

export interface HealthListProps {
  systemSources: HealthListSource[];
  dataSources: HealthListSource[];
  isLoading?: boolean;
  onItemClick?: (source: string) => void;
  activeSource?: string | null;
}

export function HealthList({
  systemSources,
  dataSources,
  isLoading = false,
  onItemClick,
  activeSource,
}: HealthListProps) {
  const [activeTab, setActiveTab] = useState<'system' | 'data'>('system');

  const currentSources = activeTab === 'system' ? systemSources : dataSources;

  return (
    <div data-testid="health-list" className="flex flex-col h-full">
      {/* 双 Tab 切换 */}
      <div className="flex border-b border-border-subtle shrink-0">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'system'}
          data-testid="health-list-tab-system"
          onClick={() => setActiveTab('system')}
          className={`flex-1 h-8 text-xs font-medium transition-colors ${
            activeTab === 'system'
              ? 'text-foreground border-b-2 border-primary'
              : 'text-muted-foreground'
          }`}
        >
          系统健康
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'data'}
          data-testid="health-list-tab-data"
          onClick={() => setActiveTab('data')}
          className={`flex-1 h-8 text-xs font-medium transition-colors ${
            activeTab === 'data'
              ? 'text-foreground border-b-2 border-primary'
              : 'text-muted-foreground'
          }`}
        >
          数据源
        </button>
      </div>

      {/* 列表内容 */}
      <div className="flex-1 overflow-y-auto min-h-0 py-1">
        {isLoading ? (
          <div data-testid="health-list-loading" className="space-y-1 px-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="flex flex-col gap-1 px-3 py-2"
              >
                <div className="flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full bg-muted-foreground/20 animate-pulse" />
                  <div className="h-3 w-20 bg-muted-foreground/20 rounded animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : currentSources.length === 0 ? (
          <div className="flex items-center justify-center py-8">
            <span className="text-xs text-muted-foreground">暂无数据</span>
          </div>
        ) : (
          currentSources.map((s) => (
            <HealthItem
              key={s.source}
              source={s.source}
              name={s.name}
              status={s.status}
              description={s.description}
              isActive={s.source === activeSource}
              onClick={onItemClick ? () => onItemClick(s.source) : undefined}
            />
          ))
        )}
      </div>
    </div>
  );
}

export default HealthItem;
