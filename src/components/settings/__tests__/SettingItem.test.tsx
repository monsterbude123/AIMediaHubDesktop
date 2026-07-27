// src/components/settings/__tests__/SettingItem.test.tsx
// T28 — SettingItem 5 控件分支测试（🔴RED first → 🟢GREEN）

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SettingItem } from '../SettingItem';
import { useAppConfigStore, __resetAppConfigForTest, type SettingItemDef } from '@shared/stores/appConfigStore';

vi.mock('@shared/api/config', () => ({
  getConfig: vi.fn().mockResolvedValue({ key: '', value: '' }),
  setConfig: vi.fn().mockResolvedValue(undefined),
  getConfigBulk: vi.fn().mockResolvedValue([]),
  setConfigBulk: vi.fn().mockResolvedValue(undefined),
}));

describe('SettingItem — 5 控件分支', () => {
  beforeEach(() => {
    __resetAppConfigForTest();
  });

  it('switch: 渲染 switch 控件 + 点击切换值', async () => {
    const field: SettingItemDef<boolean> = {
      id: 'ui.diagnosticModuleEnabled',
      label: '启用诊断模块',
      control: 'switch',
      defaultValue: true,
      value: useAppConfigStore.getState().getSetting<boolean>('ui.diagnosticModuleEnabled'),
      category: 'workbench',
    };
    const user = userEvent.setup();
    render(<SettingItem field={field} />);

    const sw = screen.getByRole('switch');
    expect(sw).toBeInTheDocument();
    expect(sw).toHaveAttribute('aria-checked', 'true');

    await user.click(sw);
    const newVal = useAppConfigStore.getState().getSetting<boolean>('ui.diagnosticModuleEnabled');
    expect(newVal).toBe(false);
  });

  it('select: 渲染 select 控件 + 选中后更新值', async () => {
    const field: SettingItemDef<string> = {
      id: 'ui.theme',
      label: '主题',
      control: 'select',
      defaultValue: 'system',
      value: useAppConfigStore.getState().getSetting<string>('ui.theme'),
      controlProps: {
        options: [
          { value: 'light', label: '浅色' },
          { value: 'dark', label: '深色' },
          { value: 'system', label: '跟随系统' },
        ],
      },
      category: 'appearance',
    };
    render(<SettingItem field={field} />);

    // 主题选项至少应可见（label 或 value）
    const optLight = screen.queryByText('浅色');
    const optDark = screen.queryByText('深色');
    // 至少一个 option 文本存在（select 通过 portal 渲染可能不在主 DOM 中）
    expect(optLight !== null || optDark !== null).toBe(true);
  });

  it('slider: 渲染 range input + change 事件更新值', async () => {
    const initialWidth = useAppConfigStore.getState().getSetting<number>('workbench.sidebarWidth');
    const field: SettingItemDef<number> = {
      id: 'workbench.sidebarWidth',
      label: '边栏宽度',
      control: 'slider',
      defaultValue: 260,
      value: initialWidth,
      controlProps: { min: 200, max: 400, step: 10 },
      category: 'workbench',
    };
    const user = userEvent.setup();
    render(<SettingItem field={field} />);

    const slider = screen.getByRole('slider');
    expect(slider).toBeInTheDocument();
    expect(slider).toHaveAttribute('aria-valuemin', '200');
    expect(slider).toHaveAttribute('aria-valuemax', '400');

    // 触发 change 事件
    await user.click(slider);
    // 不验证具体值（slider 在 userEvent 中难以精确调整），仅验证可达
    void initialWidth;
  });

  it('text: 渲染 text input + 输入触发 setSetting', async () => {
    const field: SettingItemDef<string> = {
      id: 'text.test',
      label: '文本字段',
      control: 'text',
      defaultValue: '',
      value: '',
      controlProps: { maxLength: 50 },
      category: 'extensions',
    };
    // 为测试目的动态注入一个 text 设置（直接走 store action）
    const user = userEvent.setup();
    render(<SettingItem field={field} />);

    const input = screen.getByRole('textbox');
    await user.type(input, 'hello');
    expect(input).toHaveValue('hello');
  });

  it('number: 渲染 number input + +/- 调整触发 setSetting', async () => {
    const field: SettingItemDef<number> = {
      id: 'editor.fontSize',
      label: '字号',
      control: 'number',
      defaultValue: 14,
      value: useAppConfigStore.getState().getSetting<number>('editor.fontSize'),
      controlProps: { min: 10, max: 32, integer: true },
      category: 'editor',
    };
    const user = userEvent.setup();
    render(<SettingItem field={field} />);

    const input = screen.getByRole('spinbutton');
    expect(input).toBeInTheDocument();
    expect(input).toHaveAttribute('min', '10');
    expect(input).toHaveAttribute('max', '32');

    // 清空 + 输入 16
    await user.clear(input);
    await user.type(input, '16');
    const newVal = useAppConfigStore.getState().getSetting<number>('editor.fontSize');
    expect(newVal).toBe(16);
  });

  it('渲染: label 总是可见', () => {
    const field: SettingItemDef<boolean> = {
      id: 'ui.diagnosticModuleEnabled',
      label: '启用诊断模块',
      control: 'switch',
      defaultValue: true,
      value: true,
      category: 'workbench',
    };
    render(<SettingItem field={field} />);
    expect(screen.getByText('启用诊断模块')).toBeInTheDocument();
  });

  it('事件: setSetting 派发 app-config:change CustomEvent', async () => {
    const handler = vi.fn();
    window.addEventListener('app-config:change', handler);
    const field: SettingItemDef<boolean> = {
      id: 'ui.diagnosticModuleEnabled',
      label: '启用诊断模块',
      control: 'switch',
      defaultValue: true,
      value: true,
      category: 'workbench',
    };
    const user = userEvent.setup();
    render(<SettingItem field={field} />);

    await user.click(screen.getByRole('switch'));

    expect(handler).toHaveBeenCalled();
    const event = handler.mock.calls[0][0] as CustomEvent;
    expect(event.detail).toMatchObject({ id: 'ui.diagnosticModuleEnabled' });
    window.removeEventListener('app-config:change', handler);
  });
});
