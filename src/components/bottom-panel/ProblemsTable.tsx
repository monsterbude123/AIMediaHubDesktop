// src/components/bottom-panel/ProblemsTable.tsx
// 15-bottom-panel-problems: 列表（倒序 + 稳定 key + 全选/反选）
// Authority: spec §S1 + I1 + I4 + design §2.1

import { useMemo } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import ProblemRow from './ProblemRow';
import type { DiagnosticIssue } from '@/types/diagnostic';

interface ProblemsTableProps {
  issues: DiagnosticIssue[];
  selectedIds: Set<string>;
  onToggleRow: (id: string) => void;
  onToggleAll: (checked: boolean) => void;
}

export default function ProblemsTable({
  issues,
  selectedIds,
  onToggleRow,
  onToggleAll,
}: ProblemsTableProps) {
  // INV-I1: 倒序 (按 timestamp DESC)
  const sortedIssues = useMemo(() => {
    return [...issues].sort((a, b) => {
      const ta = new Date(a.timestamp).getTime();
      const tb = new Date(b.timestamp).getTime();
      return tb - ta;
    });
  }, [issues]);

  const allSelected = sortedIssues.length > 0 && selectedIds.size === sortedIssues.length;
  const someSelected =
    selectedIds.size > 0 && selectedIds.size < sortedIssues.length;

  return (
    <div
      data-testid="problems-table"
      className="flex-1 overflow-auto h-full w-full"
    >
      <table className="w-full border-collapse text-left">
        <thead className="sticky top-0 bg-card/95 backdrop-blur z-10">
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            <th className="py-1.5 px-2 font-medium w-8">
              <Checkbox
                checked={allSelected}
                ref={(el) => {
                  if (el) {
                    (el as unknown as { indeterminate: boolean }).indeterminate = someSelected;
                  }
                }}
                onCheckedChange={(c) => onToggleAll(c === true)}
                aria-label="全选/反选"
                data-testid="problems-table-select-all"
              />
            </th>
            <th className="py-1.5 px-2 font-medium w-8 text-center">级别</th>
            <th className="py-1.5 px-2 font-medium">描述</th>
            <th className="py-1.5 px-2 font-medium w-24">来源</th>
            <th className="py-1.5 px-2 font-medium w-24">时间</th>
          </tr>
        </thead>
        <tbody>
          {sortedIssues.map((issue) => (
            <ProblemRow
              key={issue.id}
              issue={issue}
              selected={selectedIds.has(issue.id)}
              onToggle={onToggleRow}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
