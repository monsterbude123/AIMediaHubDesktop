// src/components/bottom-panel/ProblemsToolbar.tsx
// 15-bottom-panel-problems: 工具栏（清除已解决 / 复制选中 / 导出诊断包）
// Authority: spec §C3 + §S4+S6+S7 + design §2.5 D5

import { useState } from 'react';
import { Trash2, Copy, Download } from 'lucide-react';
import { toast } from 'sonner';
import type { DiagnosticIssue } from '@/types/diagnostic';
import type { IssueLevelFilter } from '@/stores/problemsFilterStore';
import { useClearResolvedIssues, useExportDiagnosticBundle } from '@/hooks/useProblemsData';
import { handleDiagnosticError } from '@/api/diagnostic';

interface ProblemsToolbarProps {
  issues: DiagnosticIssue[];
  totalCount: number;
  filteredCount: number;
  selectedIds: Set<string>;
  filter: IssueLevelFilter;
  /** 容器回调：复制选中 */
  onCopySelected?: (selectedIds: Set<string>, issues: DiagnosticIssue[]) => void;
}

export default function ProblemsToolbar({
  issues,
  totalCount,
  filteredCount,
  selectedIds,
  filter,
  onCopySelected,
}: ProblemsToolbarProps) {
  const clearMutation = useClearResolvedIssues();
  const exportMutation = useExportDiagnosticBundle();
  const [exporting, setExporting] = useState(false);

  const hasAny = totalCount > 0;
  const resolvedCount = issues.filter((i) => i.resolved).length;
  const selectedCount = selectedIds.size;

  const handleClearResolved = async () => {
    if (resolvedCount === 0) {
      toast.warning('暂无已解决问题可清除');
      return;
    }
    const ok = window.confirm(
      `确认清除 ${resolvedCount} 条已解决问题？此操作不可撤销。`,
    );
    if (!ok) return;
    try {
      const result = await clearMutation.mutateAsync();
      toast.success(`已清除 ${result.deleted} 条问题`);
    } catch (e) {
      const err = handleDiagnosticError(e);
      toast.error(`清除失败：${err.message}`);
    }
  };

  const handleExport = async () => {
    if (!hasAny) {
      toast.warning('暂无可导出的问题');
      return;
    }
    setExporting(true);
    try {
      const { filename, blob } = await exportMutation.mutateAsync();
      // 浏览器原生下载
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('诊断包已下载');
    } catch (e) {
      const err = handleDiagnosticError(e);
      toast.error(`导出失败：${err.message}`);
    } finally {
      setExporting(false);
    }
  };

  const handleCopySelected = () => {
    if (selectedCount === 0) {
      toast.warning('请先勾选要复制的问题');
      return;
    }
    if (onCopySelected) {
      onCopySelected(selectedIds, issues);
    } else {
      // fallback：仅序列化
      const md = serializeToMarkdown(selectedIds, issues);
      void navigator.clipboard
        ?.writeText(md)
        .then(() => toast.success(`已复制 ${selectedCount} 条问题到剪贴板`))
        .catch(() => toast.warning('剪贴板不可用，请手动复制'));
    }
  };

  return (
    <div
      data-testid="problems-toolbar"
      className="flex items-center justify-between px-3 py-1.5 border-t border-border bg-card/30 text-xs shrink-0"
    >
      <div className="flex items-center gap-3 text-muted-foreground">
        <span data-testid="problems-toolbar-count">
          <span className="font-mono">{filteredCount}</span>
          {filter !== 'all' && (
            <>
              {' / '}
              <span className="font-mono">{totalCount}</span>
            </>
          )}
          {' 条'}
        </span>
        {selectedCount > 0 && (
          <span
            data-testid="problems-toolbar-selected"
            className="text-primary font-medium"
          >
            已选 {selectedCount} 项
          </span>
        )}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={handleCopySelected}
          disabled={selectedCount === 0}
          data-testid="problems-toolbar-copy"
          className="flex items-center gap-1 h-6 px-2 text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Copy className="w-3 h-3" />
          复制选中
        </button>
        <button
          type="button"
          onClick={handleExport}
          disabled={!hasAny || exporting}
          data-testid="problems-toolbar-export"
          className="flex items-center gap-1 h-6 px-2 text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Download className="w-3 h-3" />
          导出诊断包
        </button>
        <button
          type="button"
          onClick={handleClearResolved}
          disabled={resolvedCount === 0}
          data-testid="problems-toolbar-clear"
          className="flex items-center gap-1 h-6 px-2 text-xs text-muted-foreground hover:text-destructive transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Trash2 className="w-3 h-3" />
          清除已解决
        </button>
      </div>
    </div>
  );
}

/** 选中问题序列化为 Markdown（与 07 serializeBundleToText 风格一致） */
export function serializeToMarkdown(
  selectedIds: Set<string>,
  issues: DiagnosticIssue[],
): string {
  const selected = issues.filter((i) => selectedIds.has(i.id));
  if (selected.length === 0) return '';
  const lines: string[] = [];
  lines.push(`# Diagnostic Issues (${selected.length})`);
  lines.push('');
  for (const issue of selected) {
    const status = issue.resolved ? '✅' : { error: '🔴', warning: '⚠️', info: 'ℹ️' }[issue.level];
    lines.push(`## ${status} ${issue.id}`);
    lines.push(`- **级别**: ${issue.level}`);
    lines.push(`- **来源**: ${issue.source}`);
    lines.push(`- **时间**: ${issue.timestamp}`);
    if (issue.code !== undefined) lines.push(`- **错误码**: ${issue.code}`);
    lines.push(`- **描述**: ${issue.description}`);
    lines.push('');
  }
  return lines.join('\n');
}
