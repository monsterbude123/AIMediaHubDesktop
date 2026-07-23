// src/components/layout/CommandPalette.tsx
// Phase 4 — Command Palette (⌘K 命令面板)
// Design §4.3 — Portal 挂载全屏浮层，搜索 + 键盘导航

import { useState, useEffect, useRef, useCallback, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Search } from 'lucide-react';
import { getIcon } from '@shared/icons';

export interface CommandPaletteModule {
  id: string;
  name: string;
  icon: string;
}

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  modules: CommandPaletteModule[];
  onActivateModule: (moduleId: string) => void;
}

export function CommandPalette({ open, onClose, modules, onActivateModule }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);

  // 过滤模块（模糊匹配 case-insensitive）
  const filtered = modules.filter(
    (m) => m.name.toLowerCase().includes(query.toLowerCase()) || m.id.toLowerCase().includes(query.toLowerCase()),
  );

  // 搜索词变化时重置选中
  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // 打开时聚焦搜索框 + 重置状态
  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      // 延迟聚焦确保 Portal 已挂载
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  // 选中项滚动到可见（jsdom 环境可能无 scrollIntoView）
  useEffect(() => {
    if (selectedRef.current?.scrollIntoView) {
      selectedRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex]);

  const handleSelect = useCallback(
    (moduleId: string) => {
      onActivateModule(moduleId);
      onClose();
    },
    [onActivateModule, onClose],
  );

  const handleKeyDown = (e: KeyboardEvent) => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(prev + 1, filtered.length - 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(prev - 1, 0));
        break;
      case 'Enter':
        e.preventDefault();
        if (filtered[selectedIndex]) {
          handleSelect(filtered[selectedIndex].id);
        }
        break;
      case 'Escape':
        e.preventDefault();
        onClose();
        break;
    }
  };

  if (!open) return null;

  return createPortal(
    <div
      data-component="command-palette"
      data-testid="command-palette"
      className="fixed inset-0 z-[100]"
    >
      {/* 半透明遮罩 */}
      <div
        data-testid="command-palette-backdrop"
        className="absolute inset-0 bg-black/50"
        onClick={onClose}
      />

      {/* 居中面板 */}
      <div className="absolute top-[20%] left-1/2 -translate-x-1/2 w-full max-w-lg bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden">
        {/* 搜索框 */}
        <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-700">
          <Search className="w-5 h-5 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            data-testid="command-palette-input"
            className="flex-1 bg-transparent text-slate-200 text-sm outline-none placeholder:text-slate-500"
            placeholder="搜索模块..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
          />
        </div>

        {/* 模块列表 */}
        <div
          data-testid="command-palette-list"
          className="max-h-64 overflow-y-auto py-1"
          role="listbox"
        >
          {filtered.length === 0 ? (
            <div className="px-4 py-6 text-sm text-slate-500 text-center">
              未找到匹配的模块
            </div>
          ) : (
            filtered.map((mod, idx) => {
              const Icon = getIcon(mod.icon);
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={mod.id}
                  ref={isSelected ? selectedRef : undefined}
                  data-testid={`command-palette-item-${mod.id}`}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left transition-colors ${
                    isSelected ? 'bg-accent text-accent-foreground' : 'text-slate-300 hover:bg-slate-800'
                  }`}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => handleSelect(mod.id)}
                >
                  {Icon && <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />}
                  <span className="truncate">{mod.name}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
