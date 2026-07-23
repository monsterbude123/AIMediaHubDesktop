// src/components/layout/NewTabButton.tsx
// Phase 3: New tab button at end of tab bar

import { Plus } from 'lucide-react';

interface NewTabButtonProps {
  onClick: () => void;
}

export default function NewTabButton({ onClick }: NewTabButtonProps) {
  return (
    <button
      onClick={onClick}
      className="h-9 w-9 flex items-center justify-center text-muted-foreground hover:bg-hover shrink-0 transition-colors"
      aria-label="新建标签页"
      data-testid="new-tab-button"
    >
      <Plus className="w-4 h-4" />
    </button>
  );
}
