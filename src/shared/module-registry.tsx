// src/shared/module-registry.tsx
// 模块注册清单 — 所有业务模块入口统一管理
//
// 接入标准: docs/specs/changes/10-app-shell/module-integration-standard.md
//
// 添加新模块步骤:
//   1. 在此文件 MODULE_DEFS 数组中添加条目（按 order 排序）
//   2. 确认 icon 在 Lucide 中存在
//   3. 确认 component 的 import 路径正确
//   4. 更新 docs/specs/changes/10-app-shell/module-integration-standard.md §4 接入状态表
//   5. 运行 pnpm tsc && pnpm vitest run 验证

import React from 'react';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import type { ModuleDef } from '@shared/types/workbench';

// ── C 级占位组件 (直接引入, 体量极小) ──

import AIServicesPage from '@/pages/AIServicesPage';
import TasksPage from '@/pages/TasksPage';
import TagsPage from '@/pages/TagsPage';

// ── 模块定义清单 (按 order 排序) ──

const MODULE_DEFS: ModuleDef[] = [
  // ── 资产管理 — B 级 (核心功能完整, sidebarTabs 计划中) ──
  {
    id: 'assets',
    name: '资产管理',
    icon: 'FolderOpen',
    order: 10,
    component: React.lazy(() => import('@/pages/AssetsPage')),
    sidebarTabs: [
      {
        id: 'mounts',
        label: '挂载点',
        icon: 'HardDrive',
        component: React.lazy(() =>
          import('@/components/assets/MountList').then((m) => ({ default: m.MountList }))
        ),
      },
    ],
  },

  // ── AI 服务 — C 级 (仅 migration 建表, 业务逻辑待后续 spec) ──
  {
    id: 'ai-services',
    name: 'AI 服务',
    icon: 'Bot',
    order: 20,
    component: AIServicesPage,
  },

  // ── 任务队列 — C 级 (仅 migration 建表, 业务逻辑待后续 spec) ──
  {
    id: 'tasks',
    name: '任务队列',
    icon: 'ListTodo',
    order: 30,
    component: TasksPage,
  },

  // ── 标签管理 — C 级 (仅 migration 建表, 业务逻辑待后续 spec) ──
  {
    id: 'tags',
    name: '标签管理',
    icon: 'Tags',
    order: 40,
    component: TagsPage,
  },

  // ── 插件管理 — B 级 (已实现) ──
  {
    id: 'plugins',
    name: '插件管理',
    icon: 'Puzzle',
    order: 50,
    component: React.lazy(() => import('@/pages/PluginsPage')),
  },

  // ── 诊断 — A 级 (C12 新增, 按 useAppConfigStore.ui.diagnosticModuleEnabled 显隐) ──
  {
    id: 'diagnostic',
    name: '诊断',
    icon: 'Activity',
    order: 200,
    component: React.lazy(() => import('@/pages/DiagnosticTestPage')),
  },

  // ── 系统设置 — B 级 (C13 新增, 通过 ActivityBar 齿轮入口打开) ──
  // order: 999 排在最后，渲染时由 ActivityBar 独立齿轮按钮触发，不依赖列表顺序
  {
    id: 'system-settings',
    name: '系统设置',
    icon: 'Settings',
    order: 999,
    component: React.lazy(() => import('@/pages/SettingsPage')),
  },
];

// ── 注册入口 ──

/** 启动时调用一次, 批量注册所有模块到 moduleRegistryStore */
export function registerAllModules(): void {
  const { registerModule } = useModuleRegistryStore.getState();
  MODULE_DEFS.forEach((mod) => registerModule(mod));
}
