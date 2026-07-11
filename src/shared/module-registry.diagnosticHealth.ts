// src/shared/module-registry.ts
// 19-source-health-monitor: 诊断源健康度配置贡献（DIAGNOSTIC_HEALTH_CONTRIBUTION）
//
// 接入位置: 由 registerAllModules() 在 module-registry.tsx 启动时统一注册到
// useAppConfigStore.contributions[moduleId='diagnostic']，被 SettingsPage 扩展分类
// 渲染为 3 个 slider 字段。
//
// 设计要点（与 docs/specs/changes/19-source-health-monitor/contracts/domain-models.md §2.5 一致）：
// 1. moduleId = 'diagnostic'（与 18-diagnostic-issues-api 的 moduleId 对齐）
// 2. 3 字段 id 严格遵守 "diagnostic.<fieldName>" 格式（与 SETTING_REGISTRY 注册路径 1:1）
// 3. control = 'slider'，min/max/step 取自 SOURCE_HEALTH_CONFIG_BOUNDS（避免硬编码漂移）
// 4. 初始 value 读自 useAppConfigStore 当前位置（设置覆盖后下次 setSetting 写入 store）
//    字段更新逻辑：用户拖动滑块 → SettingItem.handleChange → store.setSetting
//    → 触发 app-config:change CustomEvent + 通知订阅者
//    → useSourceHealth 通过 useAppConfigStore 订阅自动拿到新值
// 5. category = 'extensions'（与既有 13 业务模块贡献一致；分类内按字段数量计数）
//
// 验收：启动应用 → 打开 SettingsPage → 切换到「扩展」分类 → 看到 3 个滑块：
//   - 源活跃度阈值（ms）
//   - 扫描周期（ms）
//   - 诊断防抖时长（ms）

import { useAppConfigStore, type ModuleConfigContribution } from '@shared/stores/appConfigStore';
import {
  DEFAULT_SOURCE_HEALTH_CONFIG,
  SOURCE_HEALTH_CONFIG_BOUNDS,
} from '@shared/types/sourceHealthConfig';

const findBound = (key: keyof typeof DEFAULT_SOURCE_HEALTH_CONFIG) => {
  const b = SOURCE_HEALTH_CONFIG_BOUNDS.find((x) => x.key === key);
  if (!b) {
    throw new Error(`[DIAGNOSTIC_HEALTH_CONTRIBUTION] missing bounds for ${key}`);
  }
  return b;
};

/**
 * 19-source-health-monitor: 诊断源健康度配置贡献
 *
 * 与既有 ModuleConfigContribution 协议对齐（moduleId + items + category）。
 * 启动时由 registerAllModules() 调用，注入 useAppConfigStore.contributions。
 */
export const DIAGNOSTIC_HEALTH_CONTRIBUTION: ModuleConfigContribution = {
  moduleId: 'diagnostic',
  items: [
    {
      id: 'diagnostic.sourceHealthThresholdMs',
      label: '源活跃度阈值（ms）',
      description: '超过该时长无新消息视为沉寂',
      control: 'slider',
      defaultValue: DEFAULT_SOURCE_HEALTH_CONFIG.sourceHealthThresholdMs,
      value: useAppConfigStore.getState().getSetting<number>('diagnostic.sourceHealthThresholdMs'),
      controlProps: {
        min: findBound('sourceHealthThresholdMs').min,
        max: findBound('sourceHealthThresholdMs').max,
        step: findBound('sourceHealthThresholdMs').step,
        integer: true,
      },
      category: 'extensions',
      keywords: ['source', 'health', 'threshold', '源', '健康', '阈值', '活跃'],
    },
    {
      id: 'diagnostic.sourceHealthCheckIntervalMs',
      label: '扫描周期（ms）',
      description: '周期 timer 触发间隔（5s 粒度，缩短可提升实时性但增加 CPU）',
      control: 'slider',
      defaultValue: DEFAULT_SOURCE_HEALTH_CONFIG.sourceHealthCheckIntervalMs,
      value: useAppConfigStore.getState().getSetting<number>('diagnostic.sourceHealthCheckIntervalMs'),
      controlProps: {
        min: findBound('sourceHealthCheckIntervalMs').min,
        max: findBound('sourceHealthCheckIntervalMs').max,
        step: findBound('sourceHealthCheckIntervalMs').step,
        integer: true,
      },
      category: 'extensions',
      keywords: ['scan', 'interval', 'timer', '扫描', '周期', '定时'],
    },
    {
      id: 'diagnostic.sourceHealthDiagCooldownMs',
      label: '诊断防抖时长（ms）',
      description: '同一 source 沉寂日志 emit 的最小间隔',
      control: 'slider',
      defaultValue: DEFAULT_SOURCE_HEALTH_CONFIG.sourceHealthDiagCooldownMs,
      value: useAppConfigStore.getState().getSetting<number>('diagnostic.sourceHealthDiagCooldownMs'),
      controlProps: {
        min: findBound('sourceHealthDiagCooldownMs').min,
        max: findBound('sourceHealthDiagCooldownMs').max,
        step: findBound('sourceHealthDiagCooldownMs').step,
        integer: true,
      },
      category: 'extensions',
      keywords: ['cooldown', 'debounce', '防抖', '节流'],
    },
  ],
};
