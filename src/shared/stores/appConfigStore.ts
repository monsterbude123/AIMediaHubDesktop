// src/shared/stores/appConfigStore.ts
// 应用配置 Store — 主题/UI 开关/Workbench 几何配置
// 与 contracts/domain-models.md §9 AppConfig 对齐
// 与 contracts/validation-rules.md §X 字段级验证规则表对齐
//
// 00-04-system-settings: 持久化从 localStorage 改为 /api/v1/config 后端
//
// 设计要点：
// 1. 纯 TypeScript 校验（不依赖 zod，避免引入新依赖）
// 2. 持久化: /api/v1/config REST API (system_settings 表)
// 3. 路径 API: getSetting('ui.theme') / setSetting('ui.theme', 'dark') → 保持兼容
// 4. 细粒度订阅: subscribeSetting('ui.theme', cb) 在该设置变更时触发
// 5. 跨标签页同步: W3C StorageEvent → reloadFromApi（4 边界处理）
// 6. localStorage 残留数据不污染 (spec.md REQ-4 scenario)

import { create } from 'zustand';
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
// 00-04-system-settings: Config API client
import { getConfig as apiGetConfig, setConfig as apiSetConfig } from '@shared/api/config';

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
      sourceHealthThresholdMs: 30000,
      sourceHealthCheckIntervalMs: 5000,
      sourceHealthDiagCooldownMs: 60000,
    },
  },
  contributions: {},
};

// ── 设置项路径注册表（白名单） ──

interface SettingMeta {
  type: 'enum' | 'boolean' | 'number';
  options?: string[];
  min?: number;
  max?: number;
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
  'diagnostic.sourceHealthThresholdMs': {
    type: 'number',
    min: 5000,
    max: 300000,
    outOfRangeCode: E_CONFIG_FONT_SIZE_OUT_OF_RANGE,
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
        if (typeof console !== 'undefined') {
          console.error(`[appConfigStore] subscriber for "${path}" threw:`, err);
        }
      }
    }
  });
}

// ── JSON 值序列化/反序列化 ──

/** 将 JS 值序列化为 JSON 字符串（用于存入 API） */
function serializeValue(value: unknown): string {
  return JSON.stringify(value);
}

/** 将 API 返回的 JSON 字符串反序列化为 JS 值 */
function deserializeValue(raw: string): unknown {
  return JSON.parse(raw);
}

// ── 跨标签页同步常量（前置声明，setSetting 与 storage event 处理器共用） ──

const SYNC_STORAGE_KEY = 'settings:broadcast';

interface SettingsBroadcastPayload {
  changedKey: string;
  newValue: string;
  operation: 'set' | 'delete';
  timestamp: string;
}

// ── 从 API 恢复配置 ──

/** 需要持久化的 key 列表 */
const PERSISTED_KEYS = Object.keys(SETTING_REGISTRY);

/**
 * 从 API 加载所有持久化配置，合并到 ContainerConfig。
 * API 无数据的 key 使用默认值。
 */
async function loadConfigFromApi(): Promise<ContainerConfig> {
  let container: ContainerConfig = { ...DEFAULT_APP_CONFIG.container };

  // 并行加载所有持久化配置
  await Promise.allSettled(
    PERSISTED_KEYS.map(async (key) => {
      try {
        const item = await apiGetConfig(key);
        const value = deserializeValue(item.value);
        const meta = SETTING_REGISTRY[key];
        if (!meta) return;

        // 校验类型
        if (meta.type === 'enum' && typeof value === 'string' && meta.options?.includes(value)) {
          container = setValueAtPath(container, key, value);
        } else if (meta.type === 'boolean' && typeof value === 'boolean') {
          container = setValueAtPath(container, key, value);
        } else if (meta.type === 'number' && typeof value === 'number') {
          // 边界校验
          if ((meta.min === undefined || value >= meta.min) &&
              (meta.max === undefined || value <= meta.max)) {
            container = setValueAtPath(container, key, value);
          }
        }
      } catch {
        // API 404 / 网络错误 → 使用默认值，静默
      }
    }),
  );

  // diagnostic 段额外校验
  if (container.diagnostic) {
    const validated = validateSourceHealthConfig({
      sourceHealthThresholdMs: container.diagnostic.sourceHealthThresholdMs,
      sourceHealthCheckIntervalMs: container.diagnostic.sourceHealthCheckIntervalMs,
      sourceHealthDiagCooldownMs: container.diagnostic.sourceHealthDiagCooldownMs,
    });
    if (validated.ok) {
      container.diagnostic = validated.value;
    }
  }

  return container;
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
   * 写入设置值（同步更新本地状态 + 异步 PUT 到 API）。
   * @throws {Error} E_CONFIG_SETTING_ID_INVALID — 路径不存在或格式不合法
   * @throws {Error} E_CONFIG_THEME_INVALID / E_CONFIG_BOOLEAN_INVALID / E_CONFIG_*_OUT_OF_RANGE — 值越界
   */
  setSetting: <T = unknown>(path: string, value: T) => void;

  /** 重置所有设置为默认值（contributions 不重置），并同步到 API */
  resetAll: () => Promise<void>;

  /**
   * 订阅指定设置的变更。
   * @returns 取消订阅函数
   */
  subscribeSetting: <T = unknown>(
    path: string,
    callback: (value: T) => void,
  ) => () => void;

  // === ModuleConfigContribution 协议 ===
  registerContribution: (contribution: ModuleConfigContribution) => void;
  unregisterContribution: (moduleId: string) => void;

  /** 从 API 重新加载配置（跨标签页同步入口） */
  reloadFromApi: () => Promise<void>;
}

// ── Store 实现 ──

export const useAppConfigStore = create<AppConfigState>()((set, get) => ({
  config: DEFAULT_APP_CONFIG,

  getSetting: <T = unknown>(path: string): T => {
    validateSettingId(path);
    const value = getValueAtPath(get().config.container, path);
    return value as T;
  },

  setSetting: <T = unknown>(path: string, value: T): void => {
    validateSettingId(path);
    validateSettingValue(path, value);

    // 记录旧值用于 API 失败回滚（F5）
    const previousValue = getValueAtPath(get().config.container, path);

    // 同步更新本地状态（optimistic）
    set((state) => ({
      config: {
        ...state.config,
        container: setValueAtPath(state.config.container, path, value),
      },
    }));

    // 异步持久化到 API；失败时回滚到 previousValue
    const jsonValue = serializeValue(value);
    apiSetConfig(path, jsonValue)
      .then(() => {
        // 持久化成功：写入 localStorage 广播信号（用于跨标签页 storage event 同步）
        if (typeof window !== 'undefined') {
          try {
            const broadcastPayload: SettingsBroadcastPayload = {
              changedKey: path,
              newValue: jsonValue,
              operation: 'set',
              timestamp: new Date().toISOString(),
            };
            window.localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(broadcastPayload));
          } catch {
            // localStorage 不可用（隐私模式、配额耗尽）→ 静默，不影响主功能
          }
        }

        // F5 修复: 持久化成功后再通知订阅者 + 派发 app-config:change 事件
        notifySubscribers(path, value);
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
      })
      .catch((err) => {
        // F5: API 失败 → 回滚乐观更新 + 通知订阅者
        if (typeof console !== 'undefined') {
          console.error(`[appConfigStore] setSetting "${path}" API failed, rolling back:`, err);
        }
        set((state) => ({
          config: {
            ...state.config,
            container: setValueAtPath(state.config.container, path, previousValue),
          },
        }));
        notifySubscribers(path, previousValue);

        // F5 修复: 回滚时也派发 app-config:change 事件，带 rolledBack: true
        if (typeof window !== 'undefined') {
          try {
            window.dispatchEvent(
              new CustomEvent('app-config:change', {
                detail: {
                  id: path,
                  value: previousValue,
                  rolledBack: true,
                  timestamp: new Date().toISOString(),
                },
              }),
            );
          } catch {
            // 静默
          }
        }
      });
  },

  resetAll: (): Promise<void> => {
    // F5 修复: 同步重置 state（用户即时反馈），异步持久化到 API
    set((state) => ({
      config: {
        ...DEFAULT_APP_CONFIG,
        contributions: state.config.contributions,
      },
    }));

    // 异步持久化所有 key 到默认值；任一失败不影响本地状态回滚
    const persistPromises = PERSISTED_KEYS.map((key) => {
      const defaultValue = getValueAtPath(DEFAULT_APP_CONFIG.container, key);
      return apiSetConfig(key, JSON.stringify(defaultValue));
    });

    return Promise.allSettled(persistPromises).then((results) => {
      const failed = results.filter((r) => r.status === 'rejected');
      if (failed.length > 0 && typeof console !== 'undefined') {
        console.warn(
          `[appConfigStore] resetAll: ${failed.length}/${PERSISTED_KEYS.length} keys failed to persist to API`,
        );
      }

      // 通知所有订阅者（使用重置后的值）
      PERSISTED_KEYS.forEach((path) => {
        const value = getValueAtPath(DEFAULT_APP_CONFIG.container, path);
        notifySubscribers(path, value);
      });

      if (typeof window !== 'undefined') {
        try {
          window.dispatchEvent(
            new CustomEvent('app-config:reset', {
              detail: { scope: 'all', timestamp: new Date().toISOString() },
            }),
          );
        } catch {
          // 静默
        }
      }
    });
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
        config: { ...s.config, contributions: next },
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

  reloadFromApi: async (): Promise<void> => {
    try {
      const container = await loadConfigFromApi();
      set((state) => ({
        config: { ...state.config, container },
      }));
      // 通知所有订阅者
      PERSISTED_KEYS.forEach((path) => {
        const value = getValueAtPath(container, path);
        notifySubscribers(path, value);
      });
    } catch (err) {
      if (typeof console !== 'undefined') {
        console.error('[appConfigStore] reloadFromApi failed:', err);
      }
    }
  },
}));

// ── 初始化：从 API 加载配置 ──

if (typeof window !== 'undefined') {
  // 忽略 localStorage 旧数据（spec.md REQ-4: localStorage 残留数据不污染）
  loadConfigFromApi()
    .then((container) => {
      useAppConfigStore.setState((state) => ({
        config: { ...state.config, container },
      }));
    })
    .catch((err) => {
      if (typeof console !== 'undefined') {
        console.warn('[appConfigStore] init from API failed, using defaults:', err);
      }
    });
}

// ── 跨标签页同步 ──
// 00-04-system-settings (B2): 使用 W3C StorageEvent 实现跨标签页同步
// 权威源: docs/specs/changes/00-04-system-settings/contracts/event-contracts.md §1-§4
//
// 流程：
//   1. 本标签页 setSetting → 乐观更新 + PUT /api/v1/config/{key} + localStorage 广播
//   2. 其他标签页通过 window 'storage' 事件接收广播信号
//   3. 4 边界处理：key 不匹配 / null / 非法 JSON / payload 缺字段
//   4. 合法信号触发 reloadFromApi() → react-query invalidation → UI 反映新值
//
// 关键差异（vs BroadcastChannel）：W3C storage 事件是浏览器原生，
//   同一 storage 区域下的不同标签页无需显式 channel 名称，浏览器自动派发。

if (typeof window !== 'undefined') {
  const handleStorageEvent = (event: StorageEvent) => {
    // 边界 1: 非 settings 域 → 忽略
    if (event.key !== SYNC_STORAGE_KEY) return;
    // 边界 2: null → 忽略（localStorage.removeItem 信号，不是同步信号）
    if (event.newValue === null) return;
    // 边界 3: 非法 JSON → 静默忽略
    let payload: SettingsBroadcastPayload;
    try {
      payload = JSON.parse(event.newValue) as SettingsBroadcastPayload;
    } catch {
      if (typeof console !== 'undefined') {
        console.warn('[appConfigStore] storage sync: invalid JSON, ignored');
      }
      return;
    }
    // 边界 4: payload 结构校验
    if (!payload.changedKey || !payload.timestamp || !payload.operation) {
      if (typeof console !== 'undefined') {
        console.warn('[appConfigStore] storage sync: incomplete payload, ignored');
      }
      return;
    }

    if (typeof console !== 'undefined') {
      console.info('[appConfigStore] cross-tab sync: key=', payload.changedKey, 'op=', payload.operation);
    }

    // 触发 reloadFromApi() 拉取最新值（避免回环：同标签页不会触发 storage 事件）
    useAppConfigStore.getState().reloadFromApi();
  };

  window.addEventListener('storage', handleStorageEvent);
}

// ── Selectors ──

export function selectUIConfig(state: AppConfigState): UIConfig {
  return state.config.container.ui;
}

export function selectWorkbenchConfig(state: AppConfigState): WorkbenchConfig {
  return state.config.container.workbench;
}

export function selectEditorConfig(state: AppConfigState): EditorConfig {
  return state.config.container.editor;
}

export function selectDiagnosticEnabled(state: AppConfigState): boolean {
  return state.config.container.ui.diagnosticModuleEnabled;
}

export function selectDiagnosticHealthConfig(
  state: AppConfigState,
): DiagnosticHealthConfig {
  return state.config.container.diagnostic;
}

/**
 * 选择已注册的 contribution moduleId 列表（字符串数组，引用稳定）。
 *
 * 为什么返回 moduleId 而非完整 ModuleConfigContribution：
 * - 原实现返回 Object.values(state.config.contributions)，每次都新建数组。
 * - 每个 ModuleConfigContribution.items 是数组字面量，引用每次都新。
 * - 即使外层 useShallow 也无法稳定 items 子数组 → 死循环 (React #185)。
 *
 * 修复日期: 2026-07-29 (React #185 死循环根因)
 * 调用方: SystemSettingsPage 通过 selectContributionItems(moduleId) 单条获取 items。
 */
export function selectContributionModuleIds(state: AppConfigState): string[] {
  return Object.keys(state.config.contributions);
}

/**
 * 根据 moduleId 选择 contribution 完整数据。
 * 调用方负责传入稳定 moduleId 字符串，避免 selector 返回新引用。
 */
export function selectContributionById(state: AppConfigState, moduleId: string): ModuleConfigContribution | undefined {
  return state.config.contributions[moduleId];
}

// ── 工具：用于测试重置 ──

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

export { E_CONFIG_SETTING_ID_INVALID, E_CONFIG_THEME_INVALID, E_CONFIG_BOOLEAN_INVALID, E_CONFIG_CATEGORY_INVALID, E_CONFIG_CONTROL_INVALID };
