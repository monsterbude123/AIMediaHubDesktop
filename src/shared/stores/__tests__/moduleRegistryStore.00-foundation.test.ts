// F.9 — moduleRegistryStore extended tests (00-foundation new fields)
// 覆盖: loading/error/sidebarTabs, reload(), setLoading(), setError()
import { describe, it, expect, beforeEach } from 'vitest';
import { useModuleRegistryStore } from '../moduleRegistryStore';
import type { ModuleDef, SidebarTabDef } from '@shared/types/workbench';

const mockSidebarTab: SidebarTabDef = {
  id: 'explorer',
  label: '资源管理器',
  icon: 'FolderOpen',
  component: () => null,
};

const mockModuleWithTabs: ModuleDef = {
  id: 'module-with-tabs',
  name: '带标签模块',
  icon: 'Package',
  order: 10,
  component: () => null,
  sidebarTabs: [mockSidebarTab],
};

describe('moduleRegistryStore — 00-foundation extensions', () => {
  beforeEach(() => {
    useModuleRegistryStore.setState({
      modules: new Map(),
      loading: false,
      error: null,
      sidebarTabs: [],
    });
  });

  it('初始 loading=false, error=null, sidebarTabs=[]', () => {
    const state = useModuleRegistryStore.getState();
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
    expect(state.sidebarTabs).toEqual([]);
  });

  it('registerModule 有 sidebarTabs 时自动聚合到 sidebarTabs', () => {
    useModuleRegistryStore.getState().registerModule(mockModuleWithTabs);
    const state = useModuleRegistryStore.getState();
    expect(state.sidebarTabs).toHaveLength(1);
    expect(state.sidebarTabs[0].id).toBe('explorer');
  });

  it('registerModule 无 sidebarTabs 时不影响已有 tabs', () => {
    const store = useModuleRegistryStore.getState();
    store.registerModule(mockModuleWithTabs);
    store.registerModule({
      id: 'plain',
      name: '无标签模块',
      icon: 'Box',
      component: () => null,
    });
    expect(useModuleRegistryStore.getState().sidebarTabs).toHaveLength(1);
  });

  it('setLoading() 更新 loading 状态', () => {
    useModuleRegistryStore.getState().setLoading(true);
    expect(useModuleRegistryStore.getState().loading).toBe(true);
    useModuleRegistryStore.getState().setLoading(false);
    expect(useModuleRegistryStore.getState().loading).toBe(false);
  });

  it('setError() 更新 error', () => {
    const err = new Error('test error');
    useModuleRegistryStore.getState().setError(err);
    expect(useModuleRegistryStore.getState().error).toBe(err);
    useModuleRegistryStore.getState().setError(null);
    expect(useModuleRegistryStore.getState().error).toBeNull();
  });

  it('reload() 保留已注册模块并重置 loading', () => {
    const store = useModuleRegistryStore.getState();
    store.registerModule(mockModuleWithTabs);
    store.reload();
    const state = useModuleRegistryStore.getState();
    expect(state.loading).toBe(false);
    expect(state.modules.has('module-with-tabs')).toBe(true);
  });
});
