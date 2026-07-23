// src/shared/stores/moduleRegistryStore.ts
// 模块注册表 — 管理 ModuleDef 的注册/注销
// 与 contracts/domain-models.md §1 对齐
// 00-foundation: 新增 loading/error/sidebarTabs 字段 + reload()/setLoading()/setError() Action

import { create } from 'zustand';
import type { ModuleDef, SidebarTabDef } from '@shared/types/workbench';

export interface ModuleRegistryState {
  /** 已注册的模块，key = ModuleDef.id */
  modules: Map<string, ModuleDef>;

  /** 注册模块，幂等覆盖（同 id 再次调用替换旧定义） */
  registerModule: (module: ModuleDef) => void;

  /** 注销模块，删除条目 */
  unregisterModule: (id: string) => void;

  // ── 00-foundation ADDED ──

  /** 是否正在加载模块注册表 */
  loading: boolean;

  /** 加载或重新加载失败时的错误信息 */
  error: Error | null;

  /** 所有已注册模块聚合的 Sidebar Tab 列表（含 sidebarTabs 字段） */
  sidebarTabs: SidebarTabDef[];

  /** 重新加载模块注册表（触发重新初始化） */
  reload: () => void;

  /** 设置加载状态 */
  setLoading: (loading: boolean) => void;

  /** 设置错误信息 */
  setError: (error: Error | null) => void;
}

export const useModuleRegistryStore = create<ModuleRegistryState>((set, get) => ({
  modules: new Map(),
  loading: false,
  error: null,
  sidebarTabs: [],

  registerModule: (module) =>
    set((state) => {
      const next = new Map(state.modules);
      next.set(module.id, module);
      return { modules: next, sidebarTabs: collectSidebarTabs(next), error: null };
    }),

  unregisterModule: (id) =>
    set((state) => {
      const next = new Map(state.modules);
      next.delete(id);
      return { modules: next, sidebarTabs: collectSidebarTabs(next) };
    }),

  reload: () => {
    // ponytail: 无后端时仅重置状态 | 触发条件: 接入 module registry API 后替换为真实 fetch | 添加日期: 2026-07-23
    const { registerModule } = get();
    const current = new Map(get().modules);
    set({ modules: new Map(), loading: true, error: null, sidebarTabs: [] });
    // 恢复注册的模块
    for (const [_id, module] of current) {
      registerModule(module);
    }
    set({ loading: false });
  },

  setLoading: (loading) => set({ loading }),

  setError: (error) => set({ error }),
}));

// ── Helpers ──

/** 从所有模块中收集 sidebarTabs */
function collectSidebarTabs(modules: Map<string, ModuleDef>): SidebarTabDef[] {
  const tabs: SidebarTabDef[] = [];
  for (const module of modules.values()) {
    if (module.sidebarTabs && module.sidebarTabs.length > 0) {
      tabs.push(...module.sidebarTabs);
    }
  }
  return tabs;
}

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
