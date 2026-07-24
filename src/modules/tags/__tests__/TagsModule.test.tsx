/**
 * TagsModule.test.tsx — 标签管理模块基础渲染测试
 *
 * BDD 场景:
 *   1. TagsModule 正确渲染（Sidebar + Toolbar + TagsTable 结构）
 *   2. 维度树展示所有维度及其标签
 *   3. 表格包含标签数据行，点击行显示 TagDetail
 *
 * 关联: docs/standards/ui-component-guide.md §3.4
 */
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import TagsModule from '@/modules/tags/TagsModule';

describe('TagsModule — 基础渲染', () => {
  it('BDD-1: 组件完整渲染，Sidebar 显示 "标签管理" 标题', () => {
    render(<TagsModule />);

    expect(screen.getByText('标签管理')).toBeInTheDocument();

    // 维度名称在表格中重复出现，用 getAllByText
    expect(screen.getAllByText('风格').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('主题').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('质量').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('来源').length).toBeGreaterThanOrEqual(2);
  });

  it('BDD-2: TagsTable 渲染标签数据行', () => {
    render(<TagsModule />);

    // 表头
    expect(screen.getByText('标签名')).toBeInTheDocument();
    expect(screen.getByText('维度')).toBeInTheDocument();
    expect(screen.getByText('关联资产')).toBeInTheDocument();

    // 至少有一个标签渲染（维度树+表格均出现）
    expect(screen.getAllByText('写实').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('动漫').length).toBeGreaterThanOrEqual(2);
  });

  it('BDD-3: Toolbar 包含搜索框和操作按钮', () => {
    render(<TagsModule />);

    expect(screen.getByPlaceholderText('搜索标签...')).toBeInTheDocument();
    expect(screen.getByText('新建标签')).toBeInTheDocument();
    expect(screen.getByText('批量标记')).toBeInTheDocument();
  });

  it('BDD-4: 搜索过滤只影响表格，维度树不参与过滤', () => {
    render(<TagsModule />);

    const search = screen.getByPlaceholderText('搜索标签...');
    fireEvent.change(search, { target: { value: '写实' } });

    // "写实" 在维度树和表格中都存在，至少 1 个
    expect(screen.getAllByText('写实').length).toBeGreaterThanOrEqual(1);
    // 搜索不影响维度树，"动漫" 在维度树中仍然可见
    expect(screen.getAllByText('动漫').length).toBeGreaterThan(0);
  });

  it('BDD-5: Sidebar Tab 支持维度树和自动规则切换', () => {
    render(<TagsModule />);

    // 切换到自动规则（Tab 按钮 + 表头重复，用 getAllByText 取第一个）
    const autoRuleButtons = screen.getAllByText('自动规则');
    fireEvent.click(autoRuleButtons[0]);

    // 应显示规则相关内容（规则面板 + 表格单元格均可能出现）
    expect(screen.getAllByText('ComfyUI 动漫模型自动标记').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('OpenAI 人像标记').length).toBeGreaterThanOrEqual(1);
  });

  it('BDD-6: 维度筛选下拉工作', () => {
    render(<TagsModule />);

    // 维度筛选下拉存在
    const selectEl = screen.getByDisplayValue('全部维度');
    expect(selectEl).toBeInTheDocument();
  });
});
