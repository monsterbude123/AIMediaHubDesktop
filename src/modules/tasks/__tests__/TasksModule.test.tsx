/**
 * TasksModule.test.tsx — 任务队列模块基础渲染测试
 *
 * BDD 场景:
 *   1. TasksModule 正确渲染（Sidebar + Toolbar + TaskList 结构）
 *   2. 任务分类 Sidebar 显示所有分类及计数
 *   3. 点击任务项可选中并看到 TaskDetail
 *
 * 关联: docs/standards/ui-component-guide.md §3.3
 */
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import TasksModule from '@/modules/tasks/TasksModule';

describe('TasksModule — 基础渲染', () => {
  it('BDD-1: 组件完整渲染，Sidebar 显示 "任务队列" 标题', () => {
    render(<TasksModule />);

    // Sidebar 标题
    expect(screen.getByText('任务队列')).toBeInTheDocument();

    // 任务分类存在（Sidebar + Toolbar pills 重复出现，用 getAllByText）
    expect(screen.getAllByText('进行中').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('排队中').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('已完成').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('失败').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('全部任务')).toBeInTheDocument();
  });

  it('BDD-2: TaskList 渲染包含至少一个任务项', () => {
    render(<TasksModule />);

    // 任务标题应渲染
    expect(screen.getByText('生成赛博朋克城市夜景')).toBeInTheDocument();
    expect(screen.getByText('AI 视频生成 - 樱花飘落慢动作')).toBeInTheDocument();
  });

  it('BDD-3: Toolbar 搜索框存在', () => {
    render(<TasksModule />);

    const searchInput = screen.getByPlaceholderText('搜索任务...');
    expect(searchInput).toBeInTheDocument();
  });

  it('BDD-4: 搜索过滤功能工作', () => {
    render(<TasksModule />);

    const searchInput = screen.getByPlaceholderText('搜索任务...');
    fireEvent.change(searchInput, { target: { value: '赛博朋克' } });

    // 只显示匹配的任务
    expect(screen.getByText('生成赛博朋克城市夜景')).toBeInTheDocument();
    // 樱花任务应被过滤掉
    expect(screen.queryByText('AI 视频生成 - 樱花飘落慢动作')).toBeNull();
  });

  it('BDD-5: 点击任务显示 TaskDetail', () => {
    render(<TasksModule />);

    // 点击第一个任务
    fireEvent.click(screen.getByText('生成赛博朋克城市夜景'));

    // TaskDetail 应显示
    expect(screen.getByText('任务详情')).toBeInTheDocument();
    // 应显示 prompt
    expect(screen.getByText('提示词')).toBeInTheDocument();
    // 环形进度（Stats 总结中也会出现 67% → 用 getAllByText）
    expect(screen.getAllByText('67%').length).toBeGreaterThanOrEqual(1);
  });

  it('BDD-6: 状态筛选 Pills 存在', () => {
    render(<TasksModule />);

    expect(screen.getAllByText('进行中').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('已完成').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('失败').length).toBeGreaterThanOrEqual(2);
  });
});
