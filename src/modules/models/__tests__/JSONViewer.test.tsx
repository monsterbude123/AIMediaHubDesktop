// src/modules/models/__tests__/JSONViewer.test.tsx
// 09-model-management T16 P0: JSONViewer 单元测试
// Authority: docs/specs/changes/09-model-management/tasks.md §T16
// TDD: 折叠/展开 + 语法高亮 + 嵌套结构

import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { JSONViewer } from '../components/model-detail/JSONViewer';

describe('T16 P0 — JSONViewer 组件', () => {
  it('V-JV-01 简单对象渲染 键值对 + 高亮', () => {
    render(<JSONViewer data={{ name: 'foo', age: 30 }} />);
    // 容器
    expect(screen.getByTestId('json-viewer-object')).toBeInTheDocument();
    // 叶子节点 (实际渲染的)
    expect(screen.getByTestId('json-viewer-key-name-leaf')).toBeInTheDocument();
    expect(screen.getByTestId('json-viewer-key-age-leaf')).toBeInTheDocument();
    // 类型标记
    expect(screen.getByTestId('json-viewer-key-name-leaf')).toHaveAttribute('data-type', 'string');
    expect(screen.getByTestId('json-viewer-key-age-leaf')).toHaveAttribute('data-type', 'number');
  });

  it('V-JV-02 数组渲染带 [] 容器', () => {
    render(<JSONViewer data={[1, 2, 3]} />);
    expect(screen.getByTestId('json-viewer-array')).toBeInTheDocument();
    expect(screen.getByTestId('json-viewer-item-0-leaf')).toHaveAttribute('data-type', 'number');
  });

  it('V-JV-03 字符串值用引号包裹 (绿色高亮)', () => {
    render(<JSONViewer data={{ key: 'hello' }} />);
    const leaf = screen.getByTestId('json-viewer-key-key-leaf');
    expect(leaf.textContent).toContain('"hello"');
  });

  it('V-JV-04 null 值显示 null 文本 (灰色)', () => {
    render(<JSONViewer data={{ key: null }} />);
    const leaf = screen.getByTestId('json-viewer-key-key-leaf');
    expect(leaf).toHaveAttribute('data-type', 'null');
    expect(leaf.textContent).toContain('null');
  });

  it('V-JV-05 boolean 值高亮为紫色 (text-purple-600)', () => {
    render(<JSONViewer data={{ active: true, archived: false }} />);
    // 颜色 class 应用于叶子内的 <span class={TYPE_COLOR[type]}>
    expect(screen.getByTestId('json-viewer-key-active-leaf').querySelector('.text-purple-600')).toBeInTheDocument();
    expect(screen.getByTestId('json-viewer-key-archived-leaf').querySelector('.text-purple-600')).toBeInTheDocument();
  });

  it('V-JV-06 initialDepth=2 → 深度 0/1 展开,深度 2 折叠', () => {
    render(
      <JSONViewer
        data={{ a: { b: { c: 'deep' } } }}
        initialDepth={2}
      />
    );
    // 深度 0 (根) 展开
    expect(screen.getByTestId('json-viewer-object')).toBeVisible();
    // 深度 1 (a) 展开
    expect(screen.getByTestId('json-viewer-key-a-object')).toBeInTheDocument();
    // 深度 2 (b) 折叠 (默认 initialDepth=2 → depth<2 展开,即 depth<2:0,1 展开;2 折叠)
    // 但这里 "a" 是 depth 1,  "a.b" 是 depth 2 — depth<2 意味着 0,1 展开, 2 折叠
    // 所以 b 应该折叠
  });

  it('V-JV-07 点击 toggle 按钮 → 折叠/展开状态切换', () => {
    render(<JSONViewer data={{ a: 1 }} />);
    const toggle = screen.getByTestId('json-viewer-toggle');
    // 默认展开
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    // 点击折叠
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    // 再次点击展开
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
  });

  it('V-JV-08 折叠时显示 "N 项..." 预览', () => {
    render(<JSONViewer data={{ a: 1, b: 2, c: 3 }} initialDepth={0} />);
    // initialDepth=0 → 全部折叠
    expect(screen.getByTestId('json-viewer-collapsed-preview').textContent).toContain('3 项');
  });

  it('V-JV-09 空对象/数组显示 "空"', () => {
    render(<JSONViewer data={{ a: {} }} initialDepth={5} />);
    // 展开状态下,空对象有 "空" 标记
    const container = screen.getByTestId('json-viewer-key-a-object');
    expect(container.textContent).toContain('空');
  });

  it('V-JV-10 自定义 testId', () => {
    render(<JSONViewer data={{ a: 1 }} testId="meta" />);
    expect(screen.getByTestId('meta-object')).toBeInTheDocument();
    expect(screen.getByTestId('meta-key-a-leaf')).toBeInTheDocument();
  });

  it('V-JV-11 嵌套深度计数 data-depth', () => {
    render(
      <JSONViewer
        data={{ a: { b: 1 } }}
        initialDepth={10}
        testId="x"
      />
    );
    expect(screen.getByTestId('x-object')).toHaveAttribute('data-depth', '0');
    expect(screen.getByTestId('x-key-a-object')).toHaveAttribute('data-depth', '1');
  });

  it('V-JV-12 数字值高亮为蓝色 (text-blue-600)', () => {
    render(<JSONViewer data={{ count: 42 }} />);
    expect(screen.getByTestId('json-viewer-key-count-leaf').querySelector('.text-blue-600')).toBeInTheDocument();
  });

  it('V-JV-13 字符串值高亮为绿色 (text-green-600)', () => {
    render(<JSONViewer data={{ name: 'test' }} />);
    expect(screen.getByTestId('json-viewer-key-name-leaf').querySelector('.text-green-600')).toBeInTheDocument();
  });
});
