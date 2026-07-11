// src/components/settings/SearchBar.tsx
// 系统设置页顶部搜索框
// Contract: prototypes/system-settings.md §4 — 按 label / key / description / keywords 模糊匹配

import { useState, useEffect, useRef, useCallback } from 'react';
import { Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface SearchBarProps {
  /** 受控值（外部持有过滤状态） */
  value: string;
  /** 变更回调（带 300ms 防抖） */
  onChange: (value: string) => void;
  /** placeholder */
  placeholder?: string;
  className?: string;
}

export function SearchBar({
  value,
  onChange,
  placeholder = '搜索设置项...',
  className,
}: SearchBarProps) {
  const [local, setLocal] = useState(value);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 同步外部 value
  useEffect(() => {
    setLocal(value);
  }, [value]);

  const handleChange = useCallback(
    (newValue: string) => {
      setLocal(newValue);
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => onChange(newValue), 300);
    },
    [onChange],
  );

  const handleClear = useCallback(() => {
    setLocal('');
    if (timerRef.current) clearTimeout(timerRef.current);
    onChange('');
  }, [onChange]);

  // 清理 timer
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <div className={cn('relative', className)}>
      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
      <Input
        type="text"
        value={local}
        onChange={(e) => handleChange(e.target.value)}
        placeholder={placeholder}
        aria-label="搜索设置项"
        className="pl-8 pr-8 h-9 text-sm"
      />
      {local && (
        <button
          onClick={handleClear}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-accent"
          aria-label="清空搜索"
        >
          <X className="w-3.5 h-3.5 text-muted-foreground" />
        </button>
      )}
    </div>
  );
}
