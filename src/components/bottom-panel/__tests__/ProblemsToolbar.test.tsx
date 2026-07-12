// src/components/bottom-panel/__tests__/ProblemsToolbar.test.tsx
// 15-bottom-panel-problems: ProblemsToolbar 单元测试
// T5.2.6 [INTEGRATION] — 验证 3 按钮 + 计数 + 选中项徽标 + 空态禁用

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ProblemsToolbar, { serializeToMarkdown } from '../ProblemsToolbar';
import type { DiagnosticIssue } from '@/types/diagnostic';

const baseIssues: DiagnosticIssue[] = [
  {
    id: 'iss-1',
    level: 'error',
    source: 'api',
    description: 'error 1',
    timestamp: '2026-07-12T10:00:00.000Z',
    resolved: false,
  },
  {
    id: 'iss-2',
    level: 'warning',
    source: 'scanner',
    description: 'warning 1',
    timestamp: '2026-07-12T11:00:00.000Z',
    resolved: true,
  },
  {
    id: 'iss-3',
    level: 'info',
    source: 'plugin',
    description: 'info 1',
    timestamp: '2026-07-12T12:00:00.000Z',
    resolved: false,
  },
];

// mock @/hooks/useProblemsData
vi.mock('@/hooks/useProblemsData', () => ({
  useClearResolvedIssues: vi.fn(),
  useExportDiagnosticBundle: vi.fn(),
}));

import { useClearResolvedIssues, useExportDiagnosticBundle } from '@/hooks/useProblemsData';

describe('ProblemsToolbar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('渲染 data-testid="problems-toolbar"', () => {
    render(
      <ProblemsToolbar
        issues={baseIssues}
        totalCount={3}
        filteredCount={3}
        selectedIds={new Set()}
        filter="all"
      />,
    );
    expect(screen.getByTestId('problems-toolbar')).toBeInTheDocument();
  });

  it('显示总数 (filteredCount + totalCount 文案)', () => {
    render(
      <ProblemsToolbar
        issues={baseIssues}
        totalCount={3}
        filteredCount={3}
        selectedIds={new Set()}
        filter="all"
      />,
    );
    const count = screen.getByTestId('problems-toolbar-count');
    expect(count.textContent).toContain('3');
  });

  it('filter === "all" 不显示分母 total', () => {
    render(
      <ProblemsToolbar
        issues={baseIssues}
        totalCount={3}
        filteredCount={3}
        selectedIds={new Set()}
        filter="all"
      />,
    );
    const count = screen.getByTestId('problems-toolbar-count');
    // 3 条
    expect(count.textContent).toBe('3 条');
  });

  it('filter !== "all" 显示 "filtered / total 条" 格式', () => {
    render(
      <ProblemsToolbar
        issues={baseIssues}
        totalCount={3}
        filteredCount={1}
        selectedIds={new Set()}
        filter="error"
      />,
    );
    const count = screen.getByTestId('problems-toolbar-count');
    expect(count.textContent).toContain('1');
    expect(count.textContent).toContain('3');
    expect(count.textContent).toContain('条');
  });

  it('selectedIds 非空时显示「已选 N 项」徽标', () => {
    render(
      <ProblemsToolbar
        issues={baseIssues}
        totalCount={3}
        filteredCount={3}
        selectedIds={new Set(['iss-1', 'iss-3'])}
        filter="all"
      />,
    );
    const selected = screen.getByTestId('problems-toolbar-selected');
    expect(selected.textContent).toContain('已选');
    expect(selected.textContent).toContain('2');
  });

  it('selectedIds 为空时不显示已选徽标', () => {
    render(
      <ProblemsToolbar
        issues={baseIssues}
        totalCount={3}
        filteredCount={3}
        selectedIds={new Set()}
        filter="all"
      />,
    );
    expect(screen.queryByTestId('problems-toolbar-selected')).not.toBeInTheDocument();
  });

  it('渲染 3 个按钮: 复制 / 导出 / 清除', () => {
    render(
      <ProblemsToolbar
        issues={baseIssues}
        totalCount={3}
        filteredCount={3}
        selectedIds={new Set()}
        filter="all"
      />,
    );
    expect(screen.getByTestId('problems-toolbar-copy')).toBeInTheDocument();
    expect(screen.getByTestId('problems-toolbar-export')).toBeInTheDocument();
    expect(screen.getByTestId('problems-toolbar-clear')).toBeInTheDocument();
  });

  it('复制按钮: selectedIds 为空时 disabled', () => {
    render(
      <ProblemsToolbar
        issues={baseIssues}
        totalCount={3}
        filteredCount={3}
        selectedIds={new Set()}
        filter="all"
      />,
    );
    const copyBtn = screen.getByTestId('problems-toolbar-copy');
    expect(copyBtn).toBeDisabled();
  });

  it('复制按钮: selectedIds 非空时 enabled', () => {
    render(
      <ProblemsToolbar
        issues={baseIssues}
        totalCount={3}
        filteredCount={3}
        selectedIds={new Set(['iss-1'])}
        filter="all"
      />,
    );
    const copyBtn = screen.getByTestId('problems-toolbar-copy');
    expect(copyBtn).not.toBeDisabled();
  });

  it('导出按钮: totalCount=0 时 disabled', () => {
    render(
      <ProblemsToolbar
        issues={[]}
        totalCount={0}
        filteredCount={0}
        selectedIds={new Set()}
        filter="all"
      />,
    );
    const exportBtn = screen.getByTestId('problems-toolbar-export');
    expect(exportBtn).toBeDisabled();
  });

  it('清除按钮: resolvedCount=0 时 disabled', () => {
    const noResolved = baseIssues.map((i) => ({ ...i, resolved: false }));
    render(
      <ProblemsToolbar
        issues={noResolved}
        totalCount={3}
        filteredCount={3}
        selectedIds={new Set()}
        filter="all"
      />,
    );
    const clearBtn = screen.getByTestId('problems-toolbar-clear');
    expect(clearBtn).toBeDisabled();
  });

  it('清除按钮: resolvedCount>0 时 enabled', () => {
    render(
      <ProblemsToolbar
        issues={baseIssues}
        totalCount={3}
        filteredCount={3}
        selectedIds={new Set()}
        filter="all"
      />,
    );
    const clearBtn = screen.getByTestId('problems-toolbar-clear');
    expect(clearBtn).not.toBeDisabled();
  });

  it('点击清除按钮 + confirm 取消 → 不调用 mutation', async () => {
    vi.stubGlobal('confirm', vi.fn(() => false));
    const mutate = vi.fn();
    vi.mocked(useClearResolvedIssues).mockReturnValue({
      mutateAsync: mutate,
    } as unknown as ReturnType<typeof useClearResolvedIssues>);
    render(
      <ProblemsToolbar
        issues={baseIssues}
        totalCount={3}
        filteredCount={3}
        selectedIds={new Set()}
        filter="all"
      />,
    );
    fireEvent.click(screen.getByTestId('problems-toolbar-clear'));
    expect(mutate).not.toHaveBeenCalled();
  });

  it('点击清除按钮 + confirm 确认 → 调用 mutation', async () => {
    vi.stubGlobal('confirm', vi.fn(() => true));
    const mutate = vi.fn().mockResolvedValue({ deleted: 1 });
    vi.mocked(useClearResolvedIssues).mockReturnValue({
      mutateAsync: mutate,
    } as unknown as ReturnType<typeof useClearResolvedIssues>);
    render(
      <ProblemsToolbar
        issues={baseIssues}
        totalCount={3}
        filteredCount={3}
        selectedIds={new Set()}
        filter="all"
      />,
    );
    fireEvent.click(screen.getByTestId('problems-toolbar-clear'));
    await waitFor(() => expect(mutate).toHaveBeenCalled());
  });

  it('点击导出按钮 + mutate 成功 → 创建下载链接', async () => {
    // jsdom 不实现 URL.createObjectURL / revokeObjectURL
    // 直接挂在全局 URL 对象上
    const createObjectURL = vi.fn(() => 'blob:mock');
    const revokeObjectURL = vi.fn();
    const origCreate = (URL as unknown as { createObjectURL?: typeof URL.createObjectURL }).createObjectURL;
    const origRevoke = (URL as unknown as { revokeObjectURL?: typeof URL.revokeObjectURL }).revokeObjectURL;
    (URL as unknown as { createObjectURL: typeof URL.createObjectURL }).createObjectURL = createObjectURL as never;
    (URL as unknown as { revokeObjectURL: typeof URL.revokeObjectURL }).revokeObjectURL = revokeObjectURL as never;

    // 拦截 createElement('a') 的 click
    const origCreateElement = document.createElement.bind(document);
    const clickSpy = vi.fn();
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = origCreateElement(tag);
      if (tag === 'a') {
        el.click = clickSpy;
      }
      return el;
    });

    const blob = new Blob(['test']);
    const mutate = vi.fn().mockResolvedValue({ filename: 'test.zip', blob });
    vi.mocked(useExportDiagnosticBundle).mockReturnValue({
      mutateAsync: mutate,
    } as unknown as ReturnType<typeof useExportDiagnosticBundle>);

    render(
      <ProblemsToolbar
        issues={baseIssues}
        totalCount={3}
        filteredCount={3}
        selectedIds={new Set()}
        filter="all"
      />,
    );
    fireEvent.click(screen.getByTestId('problems-toolbar-export'));
    await waitFor(() => expect(mutate).toHaveBeenCalled());
    expect(createObjectURL).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalled();
    expect(clickSpy).toHaveBeenCalled();

    // 恢复 URL 全局方法
    (URL as unknown as { createObjectURL: typeof URL.createObjectURL }).createObjectURL = origCreate as never;
    (URL as unknown as { revokeObjectURL: typeof URL.revokeObjectURL }).revokeObjectURL = origRevoke as never;
  });

  it('点击复制按钮: 触发 onCopySelected 回调（容器模式）', () => {
    const onCopySelected = vi.fn();
    render(
      <ProblemsToolbar
        issues={baseIssues}
        totalCount={3}
        filteredCount={3}
        selectedIds={new Set(['iss-1'])}
        filter="all"
        onCopySelected={onCopySelected}
      />,
    );
    fireEvent.click(screen.getByTestId('problems-toolbar-copy'));
    expect(onCopySelected).toHaveBeenCalledTimes(1);
    const call = onCopySelected.mock.calls[0];
    expect(call[0]).toBeInstanceOf(Set);
    expect(Array.from(call[0] as Set<string>)).toEqual(['iss-1']);
  });
});

describe('serializeToMarkdown', () => {
  it('空 selectedIds 返回空字符串', () => {
    const md = serializeToMarkdown(new Set(), baseIssues);
    expect(md).toBe('');
  });

  it('序列化选中问题为 Markdown', () => {
    const md = serializeToMarkdown(new Set(['iss-1', 'iss-3']), baseIssues);
    expect(md).toContain('# Diagnostic Issues (2)');
    expect(md).toContain('iss-1');
    expect(md).toContain('iss-3');
    expect(md).toContain('error');
    expect(md).toContain('info');
    expect(md).toContain('**来源**: api');
    expect(md).toContain('**来源**: plugin');
  });

  it('已解决问题使用 ✅ emoji', () => {
    const md = serializeToMarkdown(new Set(['iss-2']), baseIssues);
    expect(md).toContain('✅');
  });

  it('未解决问题按级别使用不同 emoji', () => {
    const md = serializeToMarkdown(new Set(['iss-1', 'iss-3']), baseIssues);
    expect(md).toContain('🔴'); // error
    expect(md).toContain('ℹ️'); // info
  });

  it('包含可选 code 字段', () => {
    const withCode: DiagnosticIssue[] = [
      { ...baseIssues[0], code: 500 },
    ];
    const md = serializeToMarkdown(new Set(['iss-1']), withCode);
    expect(md).toContain('**错误码**: 500');
  });

  it('无 code 字段时不显示「错误码」行', () => {
    const md = serializeToMarkdown(new Set(['iss-3']), baseIssues);
    expect(md).not.toContain('**错误码**');
  });
});
