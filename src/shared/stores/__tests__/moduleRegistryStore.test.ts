// src/shared/stores/__tests__/moduleRegistryStore.test.ts
// T25 — moduleRegistryStore 单元测试 (≥3 tests)
// pitfalls.md §3.3: beforeEach 重置 Store 状态

import { describe, it, expect, beforeEach } from 'vitest';
import { useModuleRegistryStore, selectOrderedModules } from '../moduleRegistryStore';
import type { ModuleDef } from '@shared/types/workbench';

const mockModule: ModuleDef = {
  id: 'test-module',
  name: '测试模块',
  icon: 'Package',
  order: 10,
  component: () => null,
};

const mockModule2: ModuleDef = {
  id: 'test-module-2',
  name: '测试模块2',
  icon: 'Bot',
  order: 20,
  component: () => null,
};

describe('moduleRegistryStore', () => {
  beforeEach(() => {
    // 重置 Store 状态 (pitfalls.md §3.3)
    useModuleRegistryStore.setState({ modules: new Map() });
  });

  it('registerModule 后 modules.size 增加', () => {
    const store = useModuleRegistryStore.getState();
    store.registerModule(mockModule);
    expect(useModuleRegistryStore.getState().modules.size).toBe(1);
    expect(useModuleRegistryStore.getState().modules.get('test-module')).toEqual(mockModule);
  });

  it('重复注册同 id 覆盖旧 ModuleDef', () => {
    const store = useModuleRegistryStore.getState();
    store.registerModule(mockModule);
    store.registerModule({ ...mockModule, name: '新名称' });
    expect(useModuleRegistryStore.getState().modules.size).toBe(1);
    expect(useModuleRegistryStore.getState().modules.get('test-module')?.name).toBe('新名称');
  });

  it('unregisterModule 后 modules.has(id) === false', () => {
    const store = useModuleRegistryStore.getState();
    store.registerModule(mockModule);
    store.unregisterModule('test-module');
    expect(useModuleRegistryStore.getState().modules.has('test-module')).toBe(false);
    expect(useModuleRegistryStore.getState().modules.size).toBe(0);
  });

  it('selectOrderedModules 按 order 排序', () => {
    const store = useModuleRegistryStore.getState();
    store.registerModule(mockModule2); // order 20
    store.registerModule(mockModule);  // order 10
    store.registerModule({ ...mockModule, id: 'no-order', order: undefined });

    const ordered = selectOrderedModules(useModuleRegistryStore.getState());
    expect(ordered[0].id).toBe('test-module');   // order 10
    expect(ordered[1].id).toBe('test-module-2'); // order 20
    expect(ordered[2].id).toBe('no-order');      // default 999
  });
});
