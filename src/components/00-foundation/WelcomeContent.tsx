// WelcomeContent — 首页欢迎区（组装 Welcome 页）
// 原型: ui-ux-logic.md §1 WelcomeContent

import type { ModuleDef } from '@shared/types/workbench';
import type { RecentItem as RecentItemType } from '@shared/types/recentItem';
import { QUICK_ACTION_CARDS } from '@shared/constants/quick-actions';
import { WelcomeHeader } from './WelcomeHeader';
import { QuickActionCard } from './QuickActionCard';
import { RecentItemsList } from './RecentItemsList';
import { QuickStartTips } from './QuickStartTips';
import { EmptyState } from './EmptyState';

export interface WelcomeContentProps {
  modules: ModuleDef[];
  version: string;
  recentItems: RecentItemType[];
  recentLoading: boolean;
  registryLoading: boolean;
  registryError: Error | null;
  onQuickAction: (target: string) => void;
  onRecentClick: (item: RecentItemType) => void;
  onRetry: () => void;
}

export function WelcomeContent({
  modules,
  version,
  recentItems,
  recentLoading,
  registryLoading,
  registryError,
  onQuickAction,
  onRecentClick,
  onRetry,
}: WelcomeContentProps) {
  // Loading 状态
  if (registryLoading) {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto bg-background" data-testid="welcome-loading">
        <div className="pt-16 pb-12 px-8 max-w-2xl mx-auto flex items-center justify-center min-h-[400px]">
          <div
            className="w-10 h-10 rounded-full border-2 border-primary border-t-transparent animate-spin"
            aria-label="加载中"
            role="status"
          />
        </div>
      </div>
    );
  }

  // Error 或空模块 → EmptyState
  if (registryError || modules.length === 0) {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto bg-background" data-testid="welcome-empty-wrapper">
        <EmptyState title="暂无可用模块" onRetry={onRetry} testId="welcome-empty-state" />
      </div>
    );
  }

  // Normal state
  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-background" data-testid="welcome-content">
      <div className="pt-16 pb-12 px-8 max-w-2xl mx-auto">
        <WelcomeHeader version={version} />

        {/* Quick Action Cards */}
        <div
          className="grid grid-cols-2 gap-3 mb-10"
          data-testid="welcome-quick-actions-grid"
        >
          {QUICK_ACTION_CARDS.map((card) => (
            <QuickActionCard
              key={card.id}
              icon={card.icon}
              title={card.title}
              description={card.description}
              testId={`welcome-quick-action-${card.id}`}
              onClick={() => onQuickAction(card.target)}
            />
          ))}
        </div>

        {/* Recent Items */}
        <div data-testid="welcome-recent-items">
          <RecentItemsList
            items={recentItems}
            isLoading={recentLoading}
            onItemClick={onRecentClick}
          />
        </div>

        {/* Quick Start Tips */}
        <QuickStartTips />
      </div>
    </div>
  );
}

export default WelcomeContent;
