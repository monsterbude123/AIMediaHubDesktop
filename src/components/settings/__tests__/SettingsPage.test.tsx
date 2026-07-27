// src/components/settings/__tests__/SettingsPage.test.tsx
// T28 — SettingsPage 集成测试（P0-4.4~4.7 验证）

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsPage from '@/pages/SettingsPage';
import {
  useAppConfigStore,
  __resetAppConfigForTest,
  type ModuleConfigContribution,
} from '@shared/stores/appConfigStore';

vi.mock('@shared/api/config', () => ({
  getConfig: vi.fn().mockResolvedValue({ key: '', value: '' }),
  setConfig: vi.fn().mockResolvedValue(undefined),
  getConfigBulk: vi.fn().mockResolvedValue([]),
  setConfigBulk: vi.fn().mockResolvedValue(undefined),
}));

describe('SettingsPage (Integration)', () => {
  beforeEach(() => {
    __resetAppConfigForTest();
  });

  it('渲染: 5 分类导航可见（外观/工作台/编辑器/扩展/关于）', () => {
    render(<SettingsPage />);
    expect(screen.getByText('外观')).toBeInTheDocument();
    expect(screen.getByText('工作台')).toBeInTheDocument();
    expect(screen.getByText('编辑器')).toBeInTheDocument();
    expect(screen.getByText('扩展')).toBeInTheDocument();
    expect(screen.getByText('关于')).toBeInTheDocument();
  });

  it('P0-4.4: appearance 分类下有 1 个 switch（diagnosticModuleEnabled）+ 1 个 select（theme）', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.click(screen.getByText('外观'));

    // appearance 分类至少 1 个 switch（diagnosticModuleEnabled）
    const switches = screen.getAllByRole('switch');
    expect(switches.length).toBeGreaterThanOrEqual(1);

    // theme 是 select（combobox role）
    const selects = screen.getAllByRole('combobox');
    expect(selects.length).toBeGreaterThanOrEqual(1);
  });

  it('P0-4.4: workbench 分类下 3 个 slider（sidebarWidth / bottomPanelHeight / mobileBreakpoint）', async () => {
    render(<SettingsPage />);
    // 默认 workbench
    const sliders = screen.getAllByRole('slider');
    expect(sliders.length).toBe(3);
  });

  it('切换分类: 点击「外观」→ 显示主题 + 诊断开关', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.click(screen.getByText('外观'));
    expect(screen.getByText('主题')).toBeInTheDocument();
    expect(screen.getByText('启用诊断模块')).toBeInTheDocument();
  });

  it('切换主题: 选 dark → store.ui.theme = "dark"', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.click(screen.getByText('外观'));

    const themeSelect = screen.getByDisplayValue('跟随系统');
    await user.selectOptions(themeSelect, 'dark');

    expect(useAppConfigStore.getState().getSetting<string>('ui.theme')).toBe('dark');
  });

  it('关闭诊断模块: switch toggle → store.diagnosticModuleEnabled = false', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.click(screen.getByText('外观'));

    const switches = screen.getAllByRole('switch');
    expect(switches.length).toBeGreaterThan(0);
    const initial = useAppConfigStore.getState().getSetting<boolean>('ui.diagnosticModuleEnabled');
    expect(initial).toBe(true);

    await user.click(switches[0]);
    expect(useAppConfigStore.getState().getSetting<boolean>('ui.diagnosticModuleEnabled')).toBe(false);
  });

  it('搜索: 输入「主题」→ 只剩 theme 项', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);

    // 默认工作台分类下输入"主题"
    const searchInput = screen.getByLabelText('搜索设置项');
    await user.type(searchInput, '主题');

    // 等待 300ms 防抖
    await new Promise((r) => setTimeout(r, 350));

    // 应该只剩「主题」项
    expect(screen.getByText('主题')).toBeInTheDocument();
    // 不应再看到「启用诊断模块」（虽然分类里）
    // 但搜索后应该看到 "搜索结果：1 个匹配"
    expect(screen.getByTestId('search-result-count')).toHaveTextContent('1');
  });

  it('搜索无匹配: 显示空状态卡片', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    const searchInput = screen.getByLabelText('搜索设置项');
    await user.type(searchInput, 'xxxx-no-match');
    await new Promise((r) => setTimeout(r, 350));
    expect(screen.getByText('没有匹配的设置项')).toBeInTheDocument();
  });

  it('P0-5: 业务模块 contribute 字段在扩展分类下出现', async () => {
    const contribution: ModuleConfigContribution = {
      moduleId: 'ai-services',
      items: [
        {
          id: 'ai-services.timeout',
          label: '请求超时',
          control: 'number',
          defaultValue: 30,
          value: 30,
          controlProps: { min: 5, max: 300, integer: true },
          category: 'extensions',
        },
        {
          id: 'ai-services.retryCount',
          label: '失败重试',
          control: 'number',
          defaultValue: 3,
          value: 3,
          controlProps: { min: 0, max: 10, integer: true },
          category: 'extensions',
        },
      ],
    };
    act(() => {
      useAppConfigStore.getState().registerContribution(contribution);
    });

    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.click(screen.getByText('扩展'));

    expect(screen.getByText('请求超时')).toBeInTheDocument();
    expect(screen.getByText('失败重试')).toBeInTheDocument();
  });

  it('关于分类: 显示版本号 + GitHub 链接', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.click(screen.getByText('关于'));

    expect(screen.getByText('alpha.18')).toBeInTheDocument();
    expect(screen.getByText('GitHub 仓库')).toBeInTheDocument();
  });

  it('事件: setSetting 派发 app-config:change CustomEvent', async () => {
    const handler = vi.fn();
    window.addEventListener('app-config:change', handler);
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.click(screen.getByText('外观'));

    const themeSelect = screen.getByDisplayValue('跟随系统');
    await user.selectOptions(themeSelect, 'light');

    expect(handler).toHaveBeenCalled();
    const event = handler.mock.calls[0][0] as CustomEvent;
    expect(event.detail).toMatchObject({ id: 'ui.theme', value: 'light' });
    window.removeEventListener('app-config:change', handler);
  });
});

// vi 引用以避免 lint 警告
import { vi } from 'vitest';
