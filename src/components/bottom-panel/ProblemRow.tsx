// src/components/bottom-panel/ProblemRow.tsx
// 15-bottom-panel-problems: 单行渲染（4 emoji + description 截断 + 来源 + 时间 + checkbox）
// Authority: spec §S1 + I4 + design §2.1
// INV-VR-DESC-01: description > 200 字符 → 截断 + tooltip 全文

import { useMemo } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { DiagnosticIssue, IssueLevel } from '@/types/diagnostic';

const TRUNCATE_LENGTH = 200;

const LEVEL_EMOJI: Record<IssueLevel | 'resolved', string> = {
  error: '🔴',
  warning: '⚠️',
  info: 'ℹ️',
  resolved: '✅',
};

interface ProblemRowProps {
  issue: DiagnosticIssue;
  selected: boolean;
  onToggle: (id: string) => void;
}

export default function ProblemRow({ issue, selected, onToggle }: ProblemRowProps) {
  const isResolved = issue.resolved;
  const emoji = isResolved ? LEVEL_EMOJI.resolved : LEVEL_EMOJI[issue.level];

  // INV-VR-DESC-01: description 截断
  const { displayDescription, fullDescription } = useMemo(() => {
    if (issue.description.length <= TRUNCATE_LENGTH) {
      return { displayDescription: issue.description, fullDescription: null };
    }
    return {
      displayDescription: issue.description.slice(0, TRUNCATE_LENGTH) + '…',
      fullDescription: issue.description,
    };
  }, [issue.description]);

  // 相对时间（避免 dayjs 等依赖，原生 Intl 即可）
  const relativeTime = useMemo(() => formatRelativeTime(issue.timestamp), [issue.timestamp]);

  return (
    <tr
      data-testid="problem-row"
      data-issue-id={issue.id}
      className={`border-b border-border/50 hover:bg-muted/30 transition-colors ${
        isResolved ? 'opacity-60' : ''
      }`}
    >
      <td className="py-1.5 px-2 w-8">
        <Checkbox
          checked={selected}
          onCheckedChange={() => onToggle(issue.id)}
          aria-label={`选择问题 ${issue.id}`}
          data-testid="problem-row-checkbox"
        />
      </td>
      <td className="py-1.5 px-2 w-8 text-center text-sm" title={issue.level}>
        {emoji}
      </td>
      <td className="py-1.5 px-2 text-xs text-foreground/90 max-w-0">
        {fullDescription ? (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger
                render={(props) => (
                  <span {...props} className="block truncate cursor-help">
                    {displayDescription}
                  </span>
                )}
              >
                <span className="sr-only">{displayDescription}</span>
              </TooltipTrigger>
              <TooltipContent className="max-w-md break-all">
                <p>{fullDescription}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ) : (
          <span className="block truncate">{displayDescription}</span>
        )}
      </td>
      <td className="py-1.5 px-2 text-xs text-muted-foreground whitespace-nowrap w-24">
        {issue.source}
      </td>
      <td className="py-1.5 px-2 text-xs text-muted-foreground whitespace-nowrap w-24">
        {relativeTime}
      </td>
    </tr>
  );
}

/** 相对时间格式：刚刚 / N 分钟前 / N 小时前 / YYYY-MM-DD */
function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  const now = Date.now();
  const diff = now - date.getTime();
  if (isNaN(diff)) return iso;

  const sec = Math.floor(diff / 1000);
  if (sec < 60) return '刚刚';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} 分钟前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} 小时前`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day} 天前`;
  return date.toISOString().slice(0, 10);
}
