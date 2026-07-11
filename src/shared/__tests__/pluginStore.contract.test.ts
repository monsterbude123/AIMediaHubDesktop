/**
 * 契约测试: pluginStore
 *
 * 对应 frontend-contracts.md §4.2 + contract-test-skeleton.md §5.1
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  usePluginStore,
  selectEnabledPlugins,
  selectSidebarMenuItems,
} from '../stores/pluginStore';
import type { PluginInfo } from '../types/plugin';

function makePlugin(overrides: Partial<PluginInfo> = {}): PluginInfo {
  return {
    id: 'test-plugin',
    name: 'Test Plugin',
    version: '1.0.0',
    enabled: true,
    status: 'enabled',
    description: 'A test plugin',
    permissions: ['assets:read'],
    tag_dimensions: [],
    ui_contributions: {
      sidebar_menu: { label: 'Test', icon: 'box', order: 10 },
    },
    installed_at: '2026-01-01T00:00:00',
    updated_at: '2026-01-01T00:00:00',
    ...overrides,
  };
}

describe('pluginStore — Contract Tests', () => {
  beforeEach(() => {
    // 重置 store 到初始状态
    usePluginStore.setState({
      plugins: [],
      loading: false,
      error: null,
    });
  });

  it('setPlugins 设置插件列表', () => {
    const store = usePluginStore.getState();
    store.setPlugins([makePlugin()]);

    const state = usePluginStore.getState();
    expect(state.plugins).toHaveLength(1);
    expect(state.plugins[0].id).toBe('test-plugin');
  });

  it('updatePlugin 部分更新插件', () => {
    const store = usePluginStore.getState();
    store.setPlugins([makePlugin({ enabled: false, status: 'disabled' })]);
    store.updatePlugin('test-plugin', { enabled: true, status: 'enabled' });

    const state = usePluginStore.getState();
    expect(state.plugins[0].enabled).toBe(true);
    expect(state.plugins[0].status).toBe('enabled');
  });

  it('selectEnabledPlugins 只返回已启用的插件', () => {
    const store = usePluginStore.getState();
    store.setPlugins([
      makePlugin({ id: 'a', enabled: true, status: 'enabled' }),
      makePlugin({ id: 'b', enabled: false, status: 'disabled' }),
      makePlugin({ id: 'c', enabled: true, status: 'incompatible' }),
    ]);

    const enabled = selectEnabledPlugins(usePluginStore.getState());
    expect(enabled).toHaveLength(1);
    expect(enabled[0].id).toBe('a');
  });

  it('selectSidebarMenuItems 返回排序后的菜单项', () => {
    const store = usePluginStore.getState();
    store.setPlugins([
      makePlugin({
        id: 'first',
        name: 'First',
        ui_contributions: {
          sidebar_menu: { label: 'First', icon: 'box', order: 1 },
        },
      }),
      makePlugin({
        id: 'second',
        name: 'Second',
        ui_contributions: {
          sidebar_menu: { label: 'Second', icon: 'video', order: 10 },
        },
      }),
    ]);

    const items = selectSidebarMenuItems(usePluginStore.getState());
    expect(items).toHaveLength(2);
    expect(items[0].order).toBe(1);
    expect(items[0].label).toBe('First');
    expect(items[1].order).toBe(10);
    expect(items[1].label).toBe('Second');
  });
});
