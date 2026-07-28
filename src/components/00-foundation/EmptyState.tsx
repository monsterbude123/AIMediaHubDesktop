// EmptyState â€” é€šç”¨ç©ºçŠ¶æ€ç»„ä»¶
// åŽŸåž‹: ui-ux-logic.md Â§2.2 EmptyState
// v2 æ³›åŒ– (2026-07-28): props é€šç”¨åŒ–,æ”¯æŒä»»æ„ title/description/icon/action

import type { LucideIcon } from 'lucide-react';
import { TriangleAlert } from 'lucide-react';

export interface EmptyStateAction {
  label: string;
  onClick: () => void;
  testId?: string;
}

export interface EmptyStateProps {
  /** æ ‡é¢˜ â€” å¿…ä¼  (ä¸å†æ˜¯ç¡¬ç¼–ç  "æš‚æ— å¯ç”¨æ¨¡å—") */
  title: string;
  /** æè¿°æ–‡æ¡ˆ */
  description?: string;
  /** è‡ªå®šä¹‰å›¾æ ‡ (é»˜è®¤ TriangleAlert) */
  icon?: LucideIcon;
  /** ä¸»æ“ä½œæŒ‰é’® */
  action?: EmptyStateAction;
  /** å…¼å®¹æ—§æŽ¥å£: ç›´æŽ¥ç»™ onRetry (é»˜è®¤ action label = "é‡æ–°åŠ è½½") */
  onRetry?: () => void;
  testId?: string;
}

export function EmptyState({
  title,
  description,
  icon: Icon = TriangleAlert,
  action,
  onRetry,
  testId = 'empty-state',
}: EmptyStateProps) {
  // å…¼å®¹æ—§æŽ¥å£ onRetry (WelcomeContent ç­‰å·²å­˜è°ƒç”¨)
  const finalAction: EmptyStateAction | undefined = action ?? (onRetry
    ? { label: 'é‡æ–°åŠ è½½', onClick: onRetry, testId: `${testId}-retry` }
    : undefined);

  return (
    <div
      className="flex flex-col items-center justify-center py-16 px-8 min-h-[400px]"
      data-testid={testId}
    >
      <Icon
        className="w-12 h-12 mb-4 text-muted-foreground"
        aria-hidden="true"
      />
      <h2 className="text-lg font-medium text-foreground mb-2">{title}</h2>
      {description && (
        <p className="text-sm text-muted-foreground mb-6 text-center max-w-sm">
          {description}
        </p>
      )}
      {finalAction && (
        <button
          type="button"
          data-testid={finalAction.testId ?? `${testId}-action`}
          onClick={finalAction.onClick}
          className="px-4 py-2 rounded-md border border-border text-sm text-foreground hover:bg-accent transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {finalAction.label}
        </button>
      )}
    </div>
  );
}