// src/shared/stores/moduleRegistryStore.ts
// 模块注册表 — 管理 ModuleDef 的注册/注销
// 与 contracts/domain-models.md §1 对齐

import { create } from 'zustand';
import type { ModuleDef } from '@shared/types/workbench';

export interface ModuleRegistryState {
  /** 已注册的模块，key = ModuleDef.id */
  modules: Map<string, ModuleDef>;

  /** 注册模块，幂等覆盖（同 id 再次调用替换旧定义） */
  registerModule: (module: ModuleDef) => void;

  /** 注销模块，删除条目 */
  unregisterModule: (id: string) => void;
}

export const useModuleRegistryStore = create<ModuleRegistryState>((set) => ({
  modules: new Map(),

  registerModule: (module) =>
    set((state) => {
      const next = new Map(state.modules);
      next.set(module.id, module);
      return { modules: next };
    }),

  unregisterModule: (id) =>
    set((state) => {
      const next = new Map(state.modules);
      next.delete(id);
      return { modules: next };
    }),
}));

// ── Selectors ──

/** 空数组常量，用于保持 selector 返回引用稳定（避免 Zustand v5 无限重渲染） */
const EMPTY_MODULES: ModuleDef[] = [];

/** 按 order 排序的模块列表（用于 ActivityBar 渲染） */
export function selectOrderedModules(state: ModuleRegistryState): ModuleDef[] {
  const values = Array.from(state.modules.values());
  if (values.length === 0) return EMPTY_MODULES;
  return values.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
}

/** 按 id 获取单个模块 */
export function selectModuleById(
  state: ModuleRegistryState,
  id: string
): ModuleDef | undefined {
  return state.modules.get(id);
}
