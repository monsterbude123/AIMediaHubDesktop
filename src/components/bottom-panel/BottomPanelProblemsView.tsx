// src/components/bottom-panel/BottomPanelProblemsView.tsx
// 15-bottom-panel-problems: 主容器（4 状态协调 + 过滤 + 多选 + 批量操作）
// Authority: spec §S1+S2+S4+S5+S6+S7 + design §4 + 12-logs 模式

import { useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useProblemsData } from '@/hooks/useProblemsData';
import { useProblemsFilterStore, selectFilter } from '@/stores/problemsFilterStore';
import ProblemsFilter from './ProblemsFilter';
import ProblemsTable from './ProblemsTable';
import ProblemsToolbar from './ProblemsToolbar';
import ProblemsSkeleton from './ProblemsSkeleton';
import ProblemsEmptyState from './ProblemsEmptyState';
import ProblemsErrorState from './ProblemsErrorState';
import { serializeToMarkdown } from './ProblemsToolbar';
import type { DiagnosticIssue } from '@/types/diagnostic';

export default function BottomPanelProblemsView() {
  const filter = useProblemsFilterStore(selectFilter);
  const { data, isLoading, error, refetch } = useProblemsData();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // 客户端过滤：D4 方案 A 顶部 fetch + 派生过滤
  const filteredIssues = useMemo<DiagnosticIssue[]>(() => {
    const all = data?.issues ?? [];
    if (filter === 'all') return all;
    return all.filter((i) => i.level === filter);
  }, [data, filter]);

  const totalCount = data?.issues.length ?? 0;
  const filteredCount = filteredIssues.length;

  // 多选切换
  const handleToggleRow = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // 全选/反选：仅作用于当前 filteredIssues
  const handleToggleAll = useCallback(
    (checked: boolean) => {
      setSelectedIds((prev) => {
        if (checked) {
          const next = new Set(prev);
          for (const issue of filteredIssues) next.add(issue.id);
          return next;
        }
        const next = new Set(prev);
        for (const issue of filteredIssues) next.delete(issue.id);
        return next;
      });
    },
    [filteredIssues],
  );

  // 复制选中 Markdown
  const handleCopySelected = useCallback(
    (ids: Set<string>, issues: DiagnosticIssue[]) => {
      const md = serializeToMarkdown(ids, issues);
      if (!md) {
        toast.warning('未选中任何问题');
        return;
      }
      // clipboard 不可用降级
      if (navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText(md)
          .then(() => toast.success(`已复制 ${ids.size} 条问题到剪贴板`))
          .catch(() => {
            toast.warning('剪贴板不可用，请手动复制');
            console.warn('[ProblemsView] clipboard writeText failed');
          });
      } else {
        toast.warning('剪贴板不可用，请手动复制');
      }
    },
    [],
  );

  // ── 状态分支：4 状态 (loading / error / empty / data) ──
  const renderContent = () => {
    if (isLoading && !data) {
      return <ProblemsSkeleton />;
    }
    if (error) {
      return (
        <ProblemsErrorState
          error={error instanceof Error ? error : new Error(String(error))}
          onRetry={() => {
            void refetch();
          }}
        />
      );
    }
    if (!data || data.issues.length === 0) {
      return <ProblemsEmptyState />;
    }
    return (
      <>
        <ProblemsFilter />
        <ProblemsTable
          issues={filteredIssues}
          selectedIds={selectedIds}
          onToggleRow={handleToggleRow}
          onToggleAll={handleToggleAll}
        />
        <ProblemsToolbar
          issues={data.issues}
          totalCount={totalCount}
          filteredCount={filteredCount}
          selectedIds={selectedIds}
          filter={filter}
          onCopySelected={handleCopySelected}
        />
      </>
    );
  };

  return (
    <div
      data-testid="bottom-panel-problems-view"
      className="flex flex-col h-full w-full"
    >
      {renderContent()}
    </div>
  );
}
