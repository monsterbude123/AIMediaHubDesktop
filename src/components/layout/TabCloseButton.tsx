// src/components/layout/TabCloseButton.tsx
// Phase 3: Tab close button with hover reveal

import { X } from 'lucide-react';

interface TabCloseButtonProps {
  onClick: () => void;
}

export default function TabCloseButton({ onClick }: TabCloseButtonProps) {
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="ml-1 p-0.5 rounded opacity-0 group-hover:opacity-100 hover:bg-hover text-muted-foreground transition-opacity"
      aria-label="关闭标签页"
      data-testid="tab-close-button"
    >
      <X className="w-3 h-3" />
    </button>
  );
}
