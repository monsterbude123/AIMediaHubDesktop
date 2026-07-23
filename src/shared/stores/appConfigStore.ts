// src/shared/stores/appConfigStore.ts
// 应用配置 Store — 主题/UI 开关/Workbench 几何配置
// 与 contracts/domain-models.md §9 AppConfig 对齐
// 与 contracts/validation-rules.md §X 字段级验证规则表对齐
//
// 设计要点：
// 1. 纯 TypeScript 校验（不依赖 zod，避免引入新依赖）
// 2. 持久化：Zustand persist → localStorage 'aigc-app-config-v1'
// 3. 路径 API：getSetting('ui.theme') / setSetting('ui.theme', 'dark')
// 4. 细粒度订阅：subscribeSetting('ui.theme', cb) 在该设置变更时触发

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import {
  E_CONFIG_SETTING_ID_INVALID,
  E_CONFIG_THEME_INVALID,
  E_CONFIG_BOOLEAN_INVALID,
  E_CONFIG_SIDEBAR_WIDTH_OUT_OF_RANGE,
  E_CONFIG_BOTTOM_PANEL_HEIGHT_OUT_OF_RANGE,
  E_CONFIG_MOBILE_BREAKPOINT_OUT_OF_RANGE,
  E_CONFIG_FONT_SIZE_OUT_OF_RANGE,
  E_CONFIG_MODULE_DUPLICATE,
  E_CONFIG_CATEGORY_INVALID,
  E_CONFIG_CONTROL_INVALID,
  makeConfigError,
} from '@shared/errors/codes';
// 19-source-health-monitor: 源健康度配置 migrate 校验（clamp + 步长圆整 + 整体降级）
import { validateSourceHealthConfig } from '@shared/types/sourceHealthConfig';

// ── 类型定义 ──

/** 主题模式 */
export type ThemeMode = 'light' | 'dark' | 'system';

/** 5 种设置项控件类型 */
export type SettingControlType = 'switch' | 'select' | 'slider' | 'text' | 'number';

/** 设置项分类 — 12 分类 (Change #26 ui-redesign) */
export type SettingCategory =
  | 'general'
  | 'appearance'
  | 'storage'
  | 'ai-services'
  | 'task-queue'
  | 'plugins'
  | 'models'
  | 'notifications'
  | 'keyboard'
  | 'security'
  | 'diagnostics'
  | 'about'
  // Legacy aliases (backward compat with existing store fields)
  | 'workbench'
  | 'editor'
  | 'extensions';

export interface SettingItemDef<T = unknown> {
  /** 设置项唯一 ID, 格式: 'category.key' */
  id: string;
  label: string;
  description?: string;
  control: SettingControlType;
  defaultValue: T;
  value: T;
  controlProps?: {
    options?: Array<{ value: string | number; label: string }>;
    min?: number;
    max?: number;
    step?: number;
    pattern?: string;
    maxLength?: number;
    integer?: boolean;
  };
  category: SettingCategory;
  keywords?: string[];
}

export interface UIConfig {
  theme: ThemeMode;
  diagnosticModuleEnabled: boolean;
}

export interface WorkbenchConfig {
  sidebarWidth: number;       // 200-400
  bottomPanelHeight: number;  // 100-500
  mobileBreakpoint: number;   // 320-1024
}

export interface EditorConfig {
  fontSize: number;  // 10-32
}

/** 19-source-health-monitor 源健康度配置 */
export interface DiagnosticHealthConfig {
  sourceHealthThresholdMs: number;      // 5000-300000
  sourceHealthCheckIntervalMs: number;  // 1000-30000
  sourceHealthDiagCooldownMs: number;   // 10000-600000
}

export interface ContainerConfig {
  ui: UIConfig;
  workbench: WorkbenchConfig;
  editor: EditorConfig;
  diagnostic: DiagnosticHealthConfig;
}

export interface ModuleConfigContribution {
  moduleId: string;
  items: SettingItemDef[];
}

export interface AppConfig {
  container: ContainerConfig;
  /** 业务模块贡献的配置，key = moduleId */
  contributions: Record<string, ModuleConfigContribution>;
}

// ── 默认值 ──

export const DEFAULT_APP_CONFIG: AppConfig = {
  container: {
    ui: {
      theme: 'system',
      diagnosticModuleEnabled: true,
    },
    workbench: {
      sidebarWidth: 260,
      bottomPanelHeight: 200,
      mobileBreakpoint: 768,
    },
    editor: {
      fontSize: 14,
    },
    diagnostic: {
      // 19-source-health-monitor: 与 contracts/domain-models.md §2.2 + validation-rules §1 字面一致
      sourceHealthThresholdMs: 30000,
      sourceHealthCheckIntervalMs: 5000,
      sourceHealthDiagCooldownMs: 60000,
    },
  },
  contributions: {},
};

// ── 设置项路径注册表（白名单） ──

interface SettingMeta {
  /** 字段类型 */
  type: 'enum' | 'boolean' | 'number';
  /** 合法取值（仅 type=enum） */
  options?: string[];
  /** 范围（仅 type=number） */
  min?: number;
  max?: number;
  /** 字段错误码（仅 type=number 范围越界时使用） */
  outOfRangeCode?: string;
}

const SETTING_REGISTRY: Record<string, SettingMeta> = {
  'ui.theme': {
    type: 'enum',
    options: ['light', 'dark', 'system'],
    outOfRangeCode: E_CONFIG_THEME_INVALID,
  },
  'ui.diagnosticModuleEnabled': {
    type: 'boolean',
    outOfRangeCode: E_CONFIG_BOOLEAN_INVALID,
  },
  'workbench.sidebarWidth': {
    type: 'number',
    min: 200,
    max: 400,
    outOfRangeCode: E_CONFIG_SIDEBAR_WIDTH_OUT_OF_RANGE,
  },
  'workbench.bottomPanelHeight': {
    type: 'number',
    min: 100,
    max: 500,
    outOfRangeCode: E_CONFIG_BOTTOM_PANEL_HEIGHT_OUT_OF_RANGE,
  },
  'workbench.mobileBreakpoint': {
    type: 'number',
    min: 320,
    max: 1024,
    outOfRangeCode: E_CONFIG_MOBILE_BREAKPOINT_OUT_OF_RANGE,
  },
  'editor.fontSize': {
    type: 'number',
    min: 10,
    max: 32,
    outOfRangeCode: E_CONFIG_FONT_SIZE_OUT_OF_RANGE,
  },
  // ── 19-source-health-monitor: 源健康度配置 (contracts/domain-models.md §2.2) ──
  'diagnostic.sourceHealthThresholdMs': {
    type: 'number',
    min: 5000,
    max: 300000,
    outOfRangeCode: E_CONFIG_FONT_SIZE_OUT_OF_RANGE, // 复用 out-of-range 错误码
  },
  'diagnostic.sourceHealthCheckIntervalMs': {
    type: 'number',
    min: 1000,
    max: 30000,
    outOfRangeCode: E_CONFIG_FONT_SIZE_OUT_OF_RANGE,
  },
  'diagnostic.sourceHealthDiagCooldownMs': {
    type: 'number',
    min: 10000,
    max: 600000,
    outOfRangeCode: E_CONFIG_FONT_SIZE_OUT_OF_RANGE,
  },
};

/** 合法设置项 ID 格式：'section.field'（section ∈ {ui, workbench, editor, diagnostic}） */
const SETTING_ID_PATTERN = /^(ui|workbench|editor|diagnostic)\.[a-z][a-zA-Z0-9]*$/;

// ── 路径解析 ──

interface PathParts {
  section: keyof ContainerConfig;
  field: string;
}

function parseSettingPath(path: string): PathParts | null {
  if (typeof path !== 'string' || !SETTING_ID_PATTERN.test(path)) {
    return null;
  }
  const [section, field] = path.split('.') as [keyof ContainerConfig, string];
  return { section, field };
}

function getValueAtPath(container: ContainerConfig, path: string): unknown {
  const parts = parseSettingPath(path);
  if (!parts) return undefined;
  const section = container[parts.section] as unknown as Record<string, unknown>;
  return section[parts.field];
}

function setValueAtPath(
  container: ContainerConfig,
  path: string,
  value: unknown,
): ContainerConfig {
  const parts = parseSettingPath(path);
  if (!parts) return container;
  const section = container[parts.section] as unknown as Record<string, unknown>;
  return {
    ...container,
    [parts.section]: {
      ...section,
      [parts.field]: value,
    },
  };
}

// ── 校验 ──

function validateSettingId(path: string): void {
  if (typeof path !== 'string' || !SETTING_ID_PATTERN.test(path)) {
    throw makeConfigError(
      E_CONFIG_SETTING_ID_INVALID,
      `Setting ID "${path}" must match "section.field" pattern (e.g. "ui.theme")`,
    );
  }
  if (!SETTING_REGISTRY[path]) {
    throw makeConfigError(
      E_CONFIG_SETTING_ID_INVALID,
      `Setting ID "${path}" is not registered. Valid paths: ${Object.keys(SETTING_REGISTRY).join(', ')}`,
    );
  }
}

function validateSettingValue(path: string, value: unknown): void {
  const meta = SETTING_REGISTRY[path];
  if (!meta) {
    throw makeConfigError(
      E_CONFIG_SETTING_ID_INVALID,
      `Setting ID "${path}" is not registered`,
    );
  }
  if (meta.type === 'enum') {
    if (typeof value !== 'string' || !meta.options!.includes(value)) {
      throw makeConfigError(
        meta.outOfRangeCode!,
        `Invalid value for "${path}": expected one of ${meta.options!.join(', ')}, got ${JSON.stringify(value)}`,
      );
    }
  } else if (meta.type === 'boolean') {
    if (typeof value !== 'boolean') {
      throw makeConfigError(
        meta.outOfRangeCode!,
        `Invalid value for "${path}": expected boolean, got ${typeof value}`,
      );
    }
  } else if (meta.type === 'number') {
    if (typeof value !== 'number' || Number.isNaN(value)) {
      throw makeConfigError(
        meta.outOfRangeCode!,
        `Invalid value for "${path}": expected number, got ${typeof value}`,
      );
    }
    if (meta.min !== undefined && value < meta.min) {
      throw makeConfigError(
        meta.outOfRangeCode!,
        `Value ${value} for "${path}" is below minimum ${meta.min}`,
      );
    }
    if (meta.max !== undefined && value > meta.max) {
      throw makeConfigError(
        meta.outOfRangeCode!,
        `Value ${value} for "${path}" exceeds maximum ${meta.max}`,
      );
    }
  }
}

// ── 细粒度订阅者管理 ──

interface Subscriber {
  path: string;
  callback: (value: unknown) => void;
}

const subscribers = new Map<number, Subscriber>();
let subscriberIdCounter = 0;

function notifySubscribers(path: string, value: unknown): void {
  subscribers.forEach((sub) => {
    if (sub.path === path) {
      try {
        sub.callback(value);
      } catch (err) {
        // 订阅者异常不阻塞其他订阅者
        if (typeof console !== 'undefined') {
          console.error(`[appConfigStore] subscriber for "${path}" threw:`, err);
        }
      }
    }
  });
}

// ── Store 接口 ──

export interface AppConfigState {
  config: AppConfig;

  /**
   * 读取设置值。
   * @throws {Error} E_CONFIG_SETTING_ID_INVALID — 路径不存在或格式不合法
   */
  getSetting: <T = unknown>(path: string) => T;

  /**
   * 写入设置值。
   * @throws {Error} E_CONFIG_SETTING_ID_INVALID — 路径不存在或格式不合法
   * @throws {Error} E_CONFIG_THEME_INVALID / E_CONFIG_BOOLEAN_INVALID / E_CONFIG_*_OUT_OF_RANGE — 值越界
   */
  setSetting: <T = unknown>(path: string, value: T) => void;

  /** 重置所有设置为默认值（contributions 不重置） */
  resetAll: () => void;

  /**
   * 订阅指定设置的变更。
   * @returns 取消订阅函数
   */
  subscribeSetting: <T = unknown>(
    path: string,
    callback: (value: T) => void,
  ) => () => void;

  // === ModuleConfigContribution 协议 ===
  /** 注册业务模块贡献的配置。重复注册抛 E_CONFIG_MODULE_DUPLICATE */
  registerContribution: (contribution: ModuleConfigContribution) => void;
  /** 注销业务模块贡献的配置。模块不存在静默忽略 */
  unregisterContribution: (moduleId: string) => void;
}

// ── Store 实现 ──

export const useAppConfigStore = create<AppConfigState>()(
  persist(
    (set, get) => ({
      config: DEFAULT_APP_CONFIG,

      getSetting: <T = unknown>(path: string): T => {
        validateSettingId(path);
        const value = getValueAtPath(get().config.container, path);
        return value as T;
      },

      setSetting: <T = unknown>(path: string, value: T): void => {
        validateSettingId(path);
        validateSettingValue(path, value);
        set((state) => ({
          config: {
            ...state.config,
            container: setValueAtPath(state.config.container, path, value),
          },
        }));
        notifySubscribers(path, value);
        // 派发 app-config:change 事件（与 events.md §X 对齐）
        if (typeof window !== 'undefined') {
          try {
            window.dispatchEvent(
              new CustomEvent('app-config:change', {
                detail: { id: path, value, timestamp: new Date().toISOString() },
              }),
            );
          } catch {
            // 静默
          }
        }
      },

      resetAll: (): void => {
        set((state) => ({
          config: {
            ...DEFAULT_APP_CONFIG,
            contributions: state.config.contributions, // contributions 不重置
          },
        }));
        // 通知所有订阅者（值已变回默认）
        Object.keys(SETTING_REGISTRY).forEach((path) => {
          const value = getValueAtPath(DEFAULT_APP_CONFIG.container, path);
          notifySubscribers(path, value);
        });
        if (typeof window !== 'undefined') {
          try {
            window.dispatchEvent(
              new CustomEvent('app-config:reset', {
                detail: {
                  scope: 'all',
                  timestamp: new Date().toISOString(),
                },
              }),
            );
          } catch {
            // 静默
          }
        }
      },

      subscribeSetting: <T = unknown>(
        path: string,
        callback: (value: T) => void,
      ): (() => void) => {
        const id = ++subscriberIdCounter;
        subscribers.set(id, { path, callback: callback as (value: unknown) => void });
        return () => {
          subscribers.delete(id);
        };
      },

      registerContribution: (contribution: ModuleConfigContribution): void => {
        const state = get();
        if (state.config.contributions[contribution.moduleId]) {
          throw makeConfigError(
            E_CONFIG_MODULE_DUPLICATE,
            `Module "${contribution.moduleId}" has already contributed config`,
          );
        }
        set((s) => ({
          config: {
            ...s.config,
            contributions: {
              ...s.config.contributions,
              [contribution.moduleId]: contribution,
            },
          },
        }));
        if (typeof window !== 'undefined') {
          try {
            window.dispatchEvent(
              new CustomEvent('module-config:contribute', {
                detail: {
                  moduleId: contribution.moduleId,
                  itemCount: contribution.items.length,
                  timestamp: new Date().toISOString(),
                },
              }),
            );
          } catch {
            // 静默
          }
        }
      },

      unregisterContribution: (moduleId: string): void => {
        set((s) => {
          if (!s.config.contributions[moduleId]) return s;
          const next = { ...s.config.contributions };
          delete next[moduleId];
          return {
            config: {
              ...s.config,
              contributions: next,
            },
          };
        });
        if (typeof window !== 'undefined') {
          try {
            window.dispatchEvent(
              new CustomEvent('module-config:uncontribute', {
                detail: { moduleId, timestamp: new Date().toISOString() },
              }),
            );
          } catch {
            // 静默
          }
        }
      },
    }),
    {
      name: 'aigc-app-config-v1',
      storage: createJSONStorage(() => localStorage),
      // 仅持久化 container 段（contributions 在运行时注册，无需持久化）
      partialize: (state) => ({ config: { container: state.config.container } }),
      // 反序列化时合并默认值，防止旧版本缺失字段
      merge: (persisted, current) => {
        const persistedAny = persisted as Partial<AppConfigState> | undefined;
        const persistedContainer =
          (persistedAny?.config as AppConfig | undefined)?.container;
        return {
          ...current,
          config: {
            ...DEFAULT_APP_CONFIG,
            ...(persistedAny?.config ?? {}),
            container: {
              ...DEFAULT_APP_CONFIG.container,
              ...(persistedContainer ?? {}),
              ui: { ...DEFAULT_APP_CONFIG.container.ui, ...(persistedContainer?.ui ?? {}) },
              workbench: {
                ...DEFAULT_APP_CONFIG.container.workbench,
                ...(persistedContainer?.workbench ?? {}),
              },
              editor: {
                ...DEFAULT_APP_CONFIG.container.editor,
                ...(persistedContainer?.editor ?? {}),
              },
              // 19-source-health-monitor: 新增 diagnostic 段（缺失字段用 DEFAULT 填充 — INV-SHC-04）
              // 持久化时校验（SH-CONFIG-001/002：任何字段越界/NaN/负数 → 整体降级为 DEFAULT）
              diagnostic: (() => {
                const raw = {
                  sourceHealthThresholdMs: persistedContainer?.diagnostic?.sourceHealthThresholdMs,
                  sourceHealthCheckIntervalMs: persistedContainer?.diagnostic?.sourceHealthCheckIntervalMs,
                  sourceHealthDiagCooldownMs: persistedContainer?.diagnostic?.sourceHealthDiagCooldownMs,
                };
                const validated = validateSourceHealthConfig(raw);
                return validated.ok
                  ? validated.value
                  : DEFAULT_APP_CONFIG.container.diagnostic;
              })(),
            },
            contributions:
              (persistedAny?.config as AppConfig | undefined)?.contributions ?? {},
          },
        };
      },
    },
  ),
);

// ── 跨标签页同步 ──
// T29 (2026-07-07): 监听 window 'storage' 事件，当其他标签页修改 localStorage 时同步更新本标签的 store
// 仅同步 container 段（contributions 由各标签页独立注册）
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== 'aigc-app-config-v1' || !e.newValue) return;
    try {
      const parsed = JSON.parse(e.newValue);
      const persistedContainer = parsed?.state?.config?.container;
      if (!persistedContainer) return;
      // 合并默认值（防旧版本缺字段）
      useAppConfigStore.setState((s) => ({
        config: {
          ...s.config,
          container: {
            ...DEFAULT_APP_CONFIG.container,
            ...persistedContainer,
            ui: { ...DEFAULT_APP_CONFIG.container.ui, ...(persistedContainer.ui ?? {}) },
            workbench: {
              ...DEFAULT_APP_CONFIG.container.workbench,
              ...(persistedContainer.workbench ?? {}),
            },
            editor: {
              ...DEFAULT_APP_CONFIG.container.editor,
              ...(persistedContainer.editor ?? {}),
            },
            // 19-source-health-monitor: 跨标签同步 diagnostic 段（同样走 migrate 校验）
            diagnostic: (() => {
              const raw = {
                sourceHealthThresholdMs: persistedContainer.diagnostic?.sourceHealthThresholdMs,
                sourceHealthCheckIntervalMs: persistedContainer.diagnostic?.sourceHealthCheckIntervalMs,
                sourceHealthDiagCooldownMs: persistedContainer.diagnostic?.sourceHealthDiagCooldownMs,
              };
              const validated = validateSourceHealthConfig(raw);
              return validated.ok
                ? validated.value
                : DEFAULT_APP_CONFIG.container.diagnostic;
            })(),
          },
        },
      }));
      if (typeof console !== 'undefined') {
        console.info('[appConfigStore] cross-tab sync applied');
      }
    } catch (err) {
      if (typeof console !== 'undefined') {
        console.warn('[appConfigStore] cross-tab sync parse failed:', err);
      }
    }
  });
}

// ── Selectors ──

/** 直接读取 useAppConfigStore 中 ui 段（容器配置） */
export function selectUIConfig(state: AppConfigState): UIConfig {
  return state.config.container.ui;
}

/** 直接读取 useAppConfigStore 中 workbench 段（容器配置） */
export function selectWorkbenchConfig(state: AppConfigState): WorkbenchConfig {
  return state.config.container.workbench;
}

/** 直接读取 useAppConfigStore 中 editor 段（容器配置） */
export function selectEditorConfig(state: AppConfigState): EditorConfig {
  return state.config.container.editor;
}

/** 获取诊断模块开关状态 */
export function selectDiagnosticEnabled(state: AppConfigState): boolean {
  return state.config.container.ui.diagnosticModuleEnabled;
}

/** 19-source-health-monitor: 获取源健康度配置（3 字段） */
export function selectDiagnosticHealthConfig(
  state: AppConfigState,
): DiagnosticHealthConfig {
  return state.config.container.diagnostic;
}

/** 获取所有 contributions 数组 */
export function selectContributions(state: AppConfigState): ModuleConfigContribution[] {
  return Object.values(state.config.contributions);
}

// ── 工具：用于测试重置 ──

/**
 * 完全重置 Store 到默认状态（包括 contributions 和所有订阅者）。
 * 仅供测试 / 调试使用。
 */
export function __resetAppConfigForTest(): void {
  useAppConfigStore.setState({
    config: {
      ...DEFAULT_APP_CONFIG,
      contributions: {},
    },
  });
  subscribers.clear();
  subscriberIdCounter = 0;
}

// 抑制「未使用」警告（这些常量在外部被消费时不会触发）
export { E_CONFIG_SETTING_ID_INVALID, E_CONFIG_THEME_INVALID, E_CONFIG_BOOLEAN_INVALID, E_CONFIG_CATEGORY_INVALID, E_CONFIG_CONTROL_INVALID };
