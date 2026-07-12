// src/components/bottom-panel/__tests__/ProblemRow.test.tsx
// 15-bottom-panel-problems: ProblemRow 单元测试
// T4.1.5 [INTEGRATION] — 验证 4 emoji 渲染 + description 截断 + 稳定 key

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ProblemRow from '../ProblemRow';
import type { DiagnosticIssue } from '@/types/diagnostic';

const baseIssue: DiagnosticIssue = {
  id: 'iss-1',
  level: 'error',
  source: 'api',
  description: 'Sample error description',
  timestamp: new Date(Date.now() - 5 * 60 * 1000).toISOString(), // 5 分钟前
  resolved: false,
};

describe('ProblemRow', () => {
  it('渲染 data-testid="problem-row"', () => {
    render(
      <table>
        <tbody>
          <ProblemRow issue={baseIssue} selected={false} onToggle={vi.fn()} />
        </tbody>
      </table>,
    );
    expect(screen.getByTestId('problem-row')).toBeInTheDocument();
  });

  it('设置 data-issue-id 属性 (INV-I4 稳定 key)', () => {
    render(
      <table>
        <tbody>
          <ProblemRow issue={baseIssue} selected={false} onToggle={vi.fn()} />
        </tbody>
      </table>,
    );
    const row = screen.getByTestId('problem-row');
    expect(row.getAttribute('data-issue-id')).toBe('iss-1');
  });

  it('error 级别渲染 🔴', () => {
    render(
      <table>
        <tbody>
          <ProblemRow issue={baseIssue} selected={false} onToggle={vi.fn()} />
        </tbody>
      </table>,
    );
    expect(screen.getByText('🔴')).toBeInTheDocument();
  });

  it('warning 级别渲染 ⚠️', () => {
    render(
      <table>
        <tbody>
          <ProblemRow
            issue={{ ...baseIssue, level: 'warning' }}
            selected={false}
            onToggle={vi.fn()}
          />
        </tbody>
      </table>,
    );
    expect(screen.getByText('⚠️')).toBeInTheDocument();
  });

  it('info 级别渲染 ℹ️', () => {
    render(
      <table>
        <tbody>
          <ProblemRow
            issue={{ ...baseIssue, level: 'info' }}
            selected={false}
            onToggle={vi.fn()}
          />
        </tbody>
      </table>,
    );
    expect(screen.getByText('ℹ️')).toBeInTheDocument();
  });

  it('resolved 渲染 ✅ + opacity 灰显', () => {
    render(
      <table>
        <tbody>
          <ProblemRow
            issue={{ ...baseIssue, resolved: true }}
            selected={false}
            onToggle={vi.fn()}
          />
        </tbody>
      </table>,
    );
    expect(screen.getByText('✅')).toBeInTheDocument();
    const row = screen.getByTestId('problem-row');
    expect(row.className).toContain('opacity-60');
  });

  it('渲染 description 内容', () => {
    render(
      <table>
        <tbody>
          <ProblemRow issue={baseIssue} selected={false} onToggle={vi.fn()} />
        </tbody>
      </table>,
    );
    expect(screen.getByText('Sample error description')).toBeInTheDocument();
  });

  it('渲染 source 标签', () => {
    render(
      <table>
        <tbody>
          <ProblemRow issue={baseIssue} selected={false} onToggle={vi.fn()} />
        </tbody>
      </table>,
    );
    expect(screen.getByText('api')).toBeInTheDocument();
  });

  it('渲染相对时间（5 分钟前）', () => {
    render(
      <table>
        <tbody>
          <ProblemRow issue={baseIssue} selected={false} onToggle={vi.fn()} />
        </tbody>
      </table>,
    );
    expect(screen.getByText('5 分钟前')).toBeInTheDocument();
  });

  it('description ≤200 字符不截断', () => {
    const shortDesc = 'a'.repeat(100);
    render(
      <table>
        <tbody>
          <ProblemRow
            issue={{ ...baseIssue, description: shortDesc }}
            selected={false}
            onToggle={vi.fn()}
          />
        </tbody>
      </table>,
    );
    expect(screen.getByText(shortDesc)).toBeInTheDocument();
    // 不应有截断后缀 …
    expect(screen.queryByText(/…/)).not.toBeInTheDocument();
  });

  it('description >200 字符截断为 200 字符 + …', () => {
    const longDesc = 'x'.repeat(250);
    const { container } = render(
      <table>
        <tbody>
          <ProblemRow
            issue={{ ...baseIssue, description: longDesc }}
            selected={false}
            onToggle={vi.fn()}
          />
        </tbody>
      </table>,
    );
    // 截断后文本长度 = 200 + 1（…）
    const expectedText = 'x'.repeat(200) + '…';
    expect(container.textContent).toContain(expectedText);
    // 完整内容不应直接显示（只在 tooltip）
    expect(container.textContent).not.toContain(longDesc);
  });

  it('点击 checkbox 调用 onToggle 并传入 id', () => {
    const onToggle = vi.fn();
    render(
      <table>
        <tbody>
          <ProblemRow
            issue={baseIssue}
            selected={false}
            onToggle={onToggle}
          />
        </tbody>
      </table>,
    );
    const checkbox = screen.getByTestId('problem-row-checkbox');
    fireEvent.click(checkbox);
    expect(onToggle).toHaveBeenCalledWith('iss-1');
  });

  it('checkbox 选中状态: selected=true', () => {
    render(
      <table>
        <tbody>
          <ProblemRow issue={baseIssue} selected={true} onToggle={vi.fn()} />
        </tbody>
      </table>,
    );
    const checkbox = screen.getByTestId('problem-row-checkbox');
    // Radix Checkbox 用 data-state 属性
    expect(checkbox.getAttribute('data-state')).toBe('checked');
  });

  it('checkbox 未选中: selected=false', () => {
    render(
      <table>
        <tbody>
          <ProblemRow issue={baseIssue} selected={false} onToggle={vi.fn()} />
        </tbody>
      </table>,
    );
    const checkbox = screen.getByTestId('problem-row-checkbox');
    expect(checkbox.getAttribute('data-state')).toBe('unchecked');
  });
});
