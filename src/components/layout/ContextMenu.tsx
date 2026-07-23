// src/components/layout/ContextMenu.tsx
// Phase 3: 右键上下文菜单 — 添加 shortcut + danger 支持

import { useEffect, useRef, useCallback } from 'react';

export interface ContextMenuItem {
  id: string;
  label: string;
  shortcut?: string;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
}

interface ContextMenuProps {
  /** 是否可见 */
  visible: boolean;
  /** 菜单位置 */
  x: number;
  y: number;
  /** 菜单项 */
  items: ContextMenuItem[];
  /** 关闭回调 */
  onClose: () => void;
}

export default function ContextMenu({ visible, x, y, items, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  // 点击外部关闭
  useEffect(() => {
    if (!visible) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    // 延迟绑定，避免触发事件的同一次点击关闭菜单
    setTimeout(() => document.addEventListener('mousedown', handleClickOutside), 0);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [visible, onClose]);

  // ESC 关闭
  useEffect(() => {
    if (!visible) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [visible, onClose]);

  if (!visible) return null;

  // 计算溢出调整
  const adjustedStyle = useCallback(() => {
    const menuWidth = 180;
    const menuHeight = items.length * 32 + 8;
    let adjustedX = x;
    let adjustedY = y;

    if (x + menuWidth > window.innerWidth) {
      adjustedX = window.innerWidth - menuWidth - 8;
    }
    if (y + menuHeight > window.innerHeight) {
      adjustedY = window.innerHeight - menuHeight - 8;
    }

    return { left: adjustedX, top: adjustedY };
  }, [x, y, items.length]);

  const style = adjustedStyle();

  return (
    <div
      ref={menuRef}
      className="fixed z-50 bg-popover border border-border rounded-md shadow-lg py-1 min-w-[160px]"
      style={style}
      role="menu"
      data-testid="context-menu"
    >
      {items.map((item) => (
        <button
          key={item.id}
          role="menuitem"
          disabled={item.disabled}
          onClick={() => {
            if (!item.disabled) {
              item.onClick();
              onClose();
            }
          }}
          className={`w-full flex items-center justify-between px-3 py-1.5 text-xs transition-colors ${
            item.disabled
              ? 'text-muted-foreground/50 cursor-not-allowed'
              : item.danger
                ? 'text-[#EF4444] hover:bg-[#EF4444]/10'
                : 'text-foreground hover:bg-accent'
          }`}
        >
          <span>{item.label}</span>
          {item.shortcut && (
            <span className="ml-4 text-[10px] text-muted-foreground/60">
              {item.shortcut}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
