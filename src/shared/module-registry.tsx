// src/shared/module-registry.tsx
// 模块注册清单 — 所有业务模块入口统一管理
//
// 接入标准: docs/standards/module-integration.md
//
// 添加新模块步骤:
//   1. 在此文件 MODULE_DEFS 数组中添加条目（按 order 排序）
//   2. 确认 icon 在 Lucide 中存在
//   3. 确认 component 的 import 路径正确
//   4. 更新 docs/standards/module-integration.md §4 接入状态表
//   5. 运行 pnpm tsc && pnpm vitest run 验证

import React from 'react';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import { useAppConfigStore } from '@shared/stores/appConfigStore';
import type { ModuleDef } from '@shared/types/workbench';

// ── C 级占位 → A 级升级: ai-services, tasks, tags (26-ui-redesign F3) ──

// ── 19-source-health-monitor: 诊断源健康度配置贡献 ──
// 启动时统一注册到 useAppConfigStore.contributions['diagnostic']，被 SettingsPage 扩展分类渲染
import { DIAGNOSTIC_HEALTH_CONTRIBUTION } from '@shared/module-registry.diagnosticHealth';

// ── 模块定义清单 (按 order 排序) ──

const MODULE_DEFS: ModuleDef[] = [
  // ── 资产管理 — A 级 (v4.1 增量: component 指向 AssetsModuleView, sidebarTabs 指向 SidebarExplorer) ──
  // 关联设计: docs/specs/changes/02-asset-management/design.md §3 D1 + D2 决策
  {
    id: 'assets',
    name: '资产管理',
    icon: 'FolderOpen',
    order: 10,
    // T2.3: 主 component 指向 AssetsModuleView（v4.1 替代 AssetsPage）
    component: React.lazy(() => import('@/modules/assets/AssetsModuleView')),
    sidebarTabs: [
      {
        id: 'explorer',
        label: '资源',
        icon: 'FolderTree',
        // T2.3: sidebarTabs 指向 SidebarExplorer（v4.1 紧凑 56px 列表 + 默认挂载点 ⭐ 顶部）
        component: React.lazy(() => import('@/modules/assets/SidebarExplorer')),
      },
      {
        id: 'filter',
        label: '筛选',
        icon: 'SlidersHorizontal',
        // 25-asset-deduplication: 新增筛选 Tab，承载「显示重复」等过滤能力
        component: React.lazy(() => import('@/modules/assets/SidebarFilter')),
      },
    ],
    rightPanelComponent: React.lazy(() => import('@/modules/assets/AssetDetailRightPanel')),
  },

  // ── AI 服务 — A 级 (26-ui-redesign F3 升级: sidebarTabs + rightPanelComponent) ──
  {
    id: 'ai-services',
    name: 'AI 服务',
    icon: 'Bot',
    order: 20,
    component: React.lazy(() => import('@/modules/ai-services/AiServicesModule')),
    sidebarTabs: [
      {
        id: 'providers',
        label: 'Provider',
        icon: 'Bot',
        component: React.lazy(() => import('@/modules/ai-services/ProviderListSidebar')),
      },
      {
        id: 'keys',
        label: '密钥',
        icon: 'Key',
        component: React.lazy(() => import('@/modules/ai-services/KeyManagementSidebar')),
      },
    ],
    rightPanelComponent: React.lazy(() => import('@/modules/ai-services/ProviderDetailPanel')),
  },

  // ── 任务队列 — A 级 (26-ui-redesign F3 升级: sidebarTabs + rightPanelComponent) ──
  {
    id: 'tasks',
    name: '任务队列',
    icon: 'ListTodo',
    order: 30,
    component: React.lazy(() => import('@/modules/tasks/TasksModule')),
    sidebarTabs: [
      {
        id: 'categories',
        label: '分类',
        icon: 'ListTodo',
        component: React.lazy(() => import('@/modules/tasks/CategoryListSidebar')),
      },
      {
        id: 'filter',
        label: '筛选',
        icon: 'SlidersHorizontal',
        component: React.lazy(() => import('@/modules/tasks/FilterSidebar')),
      },
    ],
    rightPanelComponent: React.lazy(() => import('@/modules/tasks/TaskDetailPanel')),
  },

  // ── 标签管理 — A 级 (26-ui-redesign F3 升级: sidebarTabs + rightPanelComponent) ──
  {
    id: 'tags',
    name: '标签管理',
    icon: 'Tags',
    order: 40,
    component: React.lazy(() => import('@/modules/tags/TagsModule')),
    sidebarTabs: [
      {
        id: 'dimension-tree',
        label: '维度',
        icon: 'FolderTree',
        component: React.lazy(() => import('@/modules/tags/DimensionTreeSidebar')),
      },
      {
        id: 'auto-rules',
        label: '规则',
        icon: 'Zap',
        component: React.lazy(() => import('@/modules/tags/AutoRulesSidebar')),
      },
    ],
    rightPanelComponent: React.lazy(() => import('@/modules/tags/TagDetailPanel')),
  },

  // ── 插件管理 — A 级 (26-ui-redesign: sidebarTabs + rightPanelComponent) ──
  {
    id: 'plugins',
    name: '插件管理',
    icon: 'Puzzle',
    order: 50,
    component: React.lazy(() => import('@/pages/PluginsPage')),
    sidebarTabs: [
      {
        id: 'installed',
        label: '已安装',
        icon: 'Puzzle',
        component: React.lazy(() => import('@/modules/plugins/PluginSidebar')),
      },
      {
        id: 'market',
        label: '市场',
        icon: 'Store',
        component: React.lazy(() => import('@/modules/plugins/PluginSidebar')),
      },
    ],
    rightPanelComponent: React.lazy(() => import('@/modules/plugins/PluginDetailPanel')),
  },

  // ── 模型管理 — A 级 (09-model-management Phase C UI 接入, order 60 居中位置) ──
  // V2 REDESIGN: ModuleDef { id: 'models', name: '模型管理', icon: 'Boxes', order: 60 }
  // ModelsPage 是命名导出，React.lazy 需 .then(m => ({ default: m.ModelsPage })) 解包
  {
    id: 'models',
    name: '模型管理',
    icon: 'Boxes',
    order: 60,
    component: React.lazy(() =>
      import('@/modules/models/ModelsPage').then((m) => ({ default: m.ModelsPage }))
    ),
    sidebarTabs: [
      {
        id: 'model-browser',
        label: '模型浏览器',
        icon: 'FolderTree',
        component: React.lazy(() => import('@/modules/models/ModelSidebar')),
      },
      {
        id: 'scan-config',
        label: '扫描配置',
        icon: 'Settings',
        component: React.lazy(() => import('@/modules/models/ModelSidebar')),
      },
    ],
    rightPanelComponent: React.lazy(() => import('@/modules/models/ModelDetailRightPanel')),
  },

  // ── 诊断 — A 级 (C12 新增, 26-ui-redesign: sidebarTabs + rightPanelComponent) ──
  {
    id: 'diagnostic',
    name: '诊断',
    icon: 'Activity',
    order: 200,
    component: React.lazy(() => import('@/pages/DiagnosticTestPage')),
    sidebarTabs: [
      {
        id: 'health',
        label: '系统健康',
        icon: 'HeartPulse',
        component: React.lazy(() => import('@/modules/diagnostic/DiagnosticSidebar')),
      },
      {
        id: 'datasource',
        label: '数据源',
        icon: 'Database',
        component: React.lazy(() => import('@/modules/diagnostic/DiagnosticSidebar')),
      },
    ],
    rightPanelComponent: React.lazy(() => import('@/modules/diagnostic/DiagnosticDetailPanel')),
  },

  // ── 系统设置 — B 级 (C13 新增, 通过 ActivityBar 齿轮入口打开) ──
  // order: 999 排在最后，渲染时由 ActivityBar 独立齿轮按钮触发，不依赖列表顺序
  {
    id: 'system-settings',
    name: '系统设置',
    icon: 'Settings',
    order: 999,
    component: React.lazy(() => import('@/pages/SystemSettingsPage')),
  },
];

// ── 注册入口 ──

/** 启动时调用一次, 批量注册所有模块到 moduleRegistryStore */
export function registerAllModules(): void {
  const { registerModule } = useModuleRegistryStore.getState();
  MODULE_DEFS.forEach((mod) => registerModule(mod));

  // ── 19-source-health-monitor: 注册诊断源健康度配置贡献 ──
  // 复用 useAppConfigStore.registerContribution 协议（与 10-app-shell 对齐）
  // 重复注册由 store 内置 E_CONFIG_MODULE_DUPLICATE 保护
  useAppConfigStore.getState().registerContribution(DIAGNOSTIC_HEALTH_CONTRIBUTION);
}
