// src/components/bottom-panel/logs/LogFilterBar.tsx
// 12-bottom-panel-logs: 过滤栏（级别下拉 + 源多选 + 关键字搜索 + 自动滚动切换）
// 19-source-health-monitor: 每个 source 按钮叠加 SourceHealthDot 圆点（向后兼容 — 不传 sourceHealth props 时不渲染）
// 与 design.md §3.2 / domain-models.md §5 对齐
//
// 字段:
// - level: LogLevel | 'all'  (Select 下拉)
// - sources: LogSource[]      (多选按钮组)
// - text: string              (Input 200ms debounce)
// - autoScroll: boolean       (Switch 切换)
// - sourceHealth?: SourceHealthMap (19 新增, 可选, 向后兼容)

import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { useLogFilterStore } from './logFilterStore';
import { LOG_LEVELS, LOG_SOURCES } from './types';
import type { LogLevel, LogSource } from './types';
import type { SourceHealthMap } from '@shared/types/sourceHealth';
import { SourceHealthDot } from '@/components/shared/SourceHealthDot';

const DEBOUNCE_MS = 200;

export interface LogFilterBarProps {
  /**
   * 19-source-health-monitor: 10 source 健康度状态映射
   * 传 prop 时 LogFilterBar 渲染 SourceHealthDot 圆点；
   * 不传时保持原行为（不渲染圆点，向后兼容）。
   */
  sourceHealth?: SourceHealthMap;
}

export default function LogFilterBar({ sourceHealth }: LogFilterBarProps = {}) {
  const level = useLogFilterStore((s) => s.level);
  const sources = useLogFilterStore((s) => s.sources);
  const text = useLogFilterStore((s) => s.text);
  const autoScroll = useLogFilterStore((s) => s.autoScroll);

  const setLevel = useLogFilterStore((s) => s.setLevel);
  const toggleSource = useLogFilterStore((s) => s.toggleSource);
  const setText = useLogFilterStore((s) => s.setText);
  const toggleAutoScroll = useLogFilterStore((s) => s.toggleAutoScroll);
  const reset = useLogFilterStore((s) => s.reset);

  // 200ms debounce：避免每次按键都触发 LogList 重过滤
  const [textInput, setTextInput] = useState(text);
  useEffect(() => {
    const id = setTimeout(() => {
      setText(textInput);
    }, DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [textInput, setText]);

  return (
    <div
      data-testid="log-filter-bar"
      className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-border bg-card/40 shrink-0"
    >
      {/* 级别下拉 */}
      <label className="flex items-center gap-1 text-xs text-muted-foreground">
        级别
        <select
          data-testid="log-level-select"
          value={level}
          onChange={(e) => setLevel(e.target.value as LogLevel | 'all')}
          className="h-7 px-2 text-xs bg-background border border-border rounded"
        >
          <option value="all">全部</option>
          {LOG_LEVELS.map((l) => (
            <option key={l} value={l}>
              {l.toUpperCase()}
            </option>
          ))}
        </select>
      </label>

      {/* 来源多选按钮组 */}
      <div className="flex items-center gap-1">
        <span className="text-xs text-muted-foreground">来源</span>
        <div className="flex flex-wrap gap-1">
          {LOG_SOURCES.map((src) => {
            const active = sources.includes(src);
            return (
              <button
                key={src}
                data-testid={`log-source-toggle-${src}`}
                data-active={active}
                onClick={() => toggleSource(src as LogSource)}
                className={`relative px-1.5 h-6 text-[10px] uppercase tracking-wide rounded border transition-colors flex items-center gap-1 ${
                  active
                    ? 'bg-primary/20 border-primary text-primary'
                    : 'bg-background border-border text-muted-foreground hover:border-primary/50'
                }`}
                type="button"
              >
                {src}
                {/* 19-source-health-monitor: 右侧 2×2 圆点（向后兼容 — 仅在传入 sourceHealth 时渲染） */}
                {sourceHealth && (
                  <SourceHealthDot source={src} status={sourceHealth[src]} size="sm" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 关键字搜索 */}
      <label className="flex items-center gap-1 text-xs text-muted-foreground flex-1 min-w-[160px]">
        <Search className="w-3 h-3" />
        <input
          data-testid="log-text-input"
          type="text"
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          placeholder="搜索消息内容..."
          className="h-7 px-2 text-xs bg-background border border-border rounded flex-1"
        />
      </label>

      {/* 自动滚动切换 */}
      <label className="flex items-center gap-1 text-xs text-muted-foreground cursor-pointer">
        <input
          data-testid="log-autoscroll-toggle"
          type="checkbox"
          checked={autoScroll}
          onChange={toggleAutoScroll}
          className="w-3.5 h-3.5"
        />
        自动滚动
      </label>

      {/* 重置按钮 */}
      <button
        data-testid="log-filter-reset"
        onClick={reset}
        type="button"
        className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground transition-colors"
      >
        重置
      </button>
    </div>
  );
}
