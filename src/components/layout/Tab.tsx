// src/components/layout/Tab.tsx
// Phase 3: Individual tab with dirty dot, DnD dragstart

import { useCallback } from 'react';
import { getIcon } from '@shared/icons';
import TabCloseButton from './TabCloseButton';

interface TabProps {
  id: string;
  moduleId: string;
  title: string;
  icon?: string;
  isActive: boolean;
  isDirty: boolean;
  onClick: () => void;
  onClose: () => void;
  onDragStart?: (e: React.DragEvent) => void;
}

export default function Tab({
  id,
  moduleId,
  title,
  icon,
  isActive,
  isDirty,
  onClick,
  onClose,
  onDragStart,
}: TabProps) {
  const Icon = getIcon(moduleId) ?? (icon ? getIcon(icon) : null);

  const handleDragStart = useCallback(
    (e: React.DragEvent) => {
      e.dataTransfer.setData('application/x-tab-id', id);
      e.dataTransfer.setData('application/x-tab-module-id', moduleId);
      e.dataTransfer.effectAllowed = 'move';
      onDragStart?.(e);
    },
    [id, moduleId, onDragStart],
  );

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      onClick={onClick}
      className={`h-9 flex items-center gap-1.5 px-3 text-xs cursor-pointer transition-colors group select-none ${
        isActive
          ? 'text-foreground bg-background border-t-2 border-primary'
          : 'text-muted-foreground border-t-2 border-transparent hover:text-foreground hover:bg-background/50'
      }`}
      role="tab"
      aria-selected={isActive}
      data-testid="tab"
      data-tab-id={id}
      data-active={isActive}
    >
      {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
      <span className="truncate max-w-[160px]">{title}</span>
      {isDirty && (
        <span
          className="w-2 h-2 rounded-full bg-[#EAB308] shrink-0"
          data-testid="tab-dirty-dot"
          aria-label="未保存更改"
        />
      )}
      <TabCloseButton onClick={onClose} />
    </div>
  );
}
