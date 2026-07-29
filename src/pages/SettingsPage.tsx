// src/pages/SettingsPage.tsx
// 系统设置中心 — Change #26 (ui-redesign): 12 分类 + 6 新 Section
// Contract: docs/specs/changes/10-app-shell/contracts/domain-models.md §9
// Prototype: aigc-desktop-ui.design/pages/settings.html

import { useState, useMemo, useCallback, useEffect } from 'react';
import { useShallow } from 'zustand/shallow';
import {
  useAppConfigStore,
  selectContributionModuleIds,
  type ModuleConfigContribution,
  type SettingItemDef,
  type SettingCategory,
} from '@shared/stores/appConfigStore';
import { useDiagnosticStore } from '@shared/stores/diagnosticStore';
import { apiClient } from '@/shared/api-client';
import { CategoryNav } from '@/components/settings/CategoryNav';
import { SettingItem } from '@/components/settings/SettingItem';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Minus, Plus, Github } from 'lucide-react';
import { cn } from '@/lib/utils';

// ── 常量 ──

const THEME_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
  { value: 'system', label: '跟随系统' },
];

/** 分类标题 + 描述映射 */
const CATEGORY_META: Record<string, { title: string; desc: string }> = {
  general: { title: '通用设置', desc: '应用程序的基本配置' },
  appearance: { title: '外观', desc: '主题、颜色和视觉偏好' },
  storage: { title: '存储与挂载', desc: '文件目录和磁盘管理' },
  'ai-services': { title: 'AI 服务', desc: 'AI Provider 和 API 配置' },
  'task-queue': { title: '任务队列', desc: '任务调度和执行策略' },
  plugins: { title: '插件', desc: '插件管理和配置' },
  models: { title: '模型管理', desc: 'AI 模型的下载和管理' },
  notifications: { title: '通知', desc: '通知偏好和提醒方式' },
  keyboard: { title: '快捷键', desc: '键盘快捷键配置' },
  security: { title: '安全与隐私', desc: '数据安全和隐私保护' },
  diagnostics: { title: '诊断与日志', desc: '日志和性能监控' },
  about: { title: '关于', desc: '应用版本和信息' },
};

// ── 本地设置类型（6 个新 Section，暂无 store 持久化） ──

interface LocalSettings {
  // 窗口
  windowSize: string;
  rememberWindowPos: boolean;
  minimizeToTray: boolean;
  // AI 服务
  defaultProvider: string;
  apiTimeout: number;
  concurrentTasks: number;
  autoFailover: boolean;
  // 存储与挂载
  defaultModelDir: string;
  defaultAssetDir: string;
  scanInterval: string;
  diskWarnThreshold: number;
  // 任务队列
  maxParallelTasks: number;
  autoRetry: boolean;
  notifyOnComplete: boolean;
  autoCleanup: string;
  // 诊断与日志
  logLevel: string;
  logMaxSize: number;
  perfMonitor: boolean;
  // 通知
  desktopNotify: boolean;
  notifySound: boolean;
  notifyDuration: string;
}

const DEFAULT_LOCAL_SETTINGS: LocalSettings = {
  windowSize: '1280x800',
  rememberWindowPos: true,
  minimizeToTray: true,
  defaultProvider: 'comfyui',
  apiTimeout: 30,
  concurrentTasks: 3,
  autoFailover: true,
  defaultModelDir: 'D:\\Models',
  defaultAssetDir: 'D:\\素材库',
  scanInterval: '5min',
  diskWarnThreshold: 90,
  maxParallelTasks: 3,
  autoRetry: true,
  notifyOnComplete: true,
  autoCleanup: '7days',
  logLevel: 'info',
  logMaxSize: 10,
  perfMonitor: false,
  desktopNotify: true,
  notifySound: true,
  notifyDuration: '5s',
};

// ── 下拉选项 ──

const WINDOW_SIZE_OPTIONS = [
  { value: '1024x640', label: '1024 × 640' },
  { value: '1280x800', label: '1280 × 800' },
  { value: '1440x900', label: '1440 × 900' },
  { value: '1920x1080', label: '1920 × 1080' },
];

const SCAN_INTERVAL_OPTIONS = [
  { value: '1min', label: '每 1 分钟' },
  { value: '5min', label: '每 5 分钟' },
  { value: '15min', label: '每 15 分钟' },
  { value: '30min', label: '每 30 分钟' },
  { value: 'off', label: '关闭' },
];

const AUTO_CLEANUP_OPTIONS = [
  { value: '1day', label: '保留 1 天' },
  { value: '3days', label: '保留 3 天' },
  { value: '7days', label: '保留 7 天' },
  { value: '30days', label: '保留 30 天' },
  { value: 'never', label: '不清理' },
];

const LOG_LEVEL_OPTIONS = [
  { value: 'error', label: 'ERROR' },
  { value: 'warn', label: 'WARN' },
  { value: 'info', label: 'INFO' },
  { value: 'debug', label: 'DEBUG' },
  { value: 'trace', label: 'TRACE' },
];

const NOTIFY_DURATION_OPTIONS = [
  { value: '3s', label: '3 秒' },
  { value: '5s', label: '5 秒' },
  { value: '10s', label: '10 秒' },
  { value: '30s', label: '30 秒' },
];

const AI_PROVIDER_OPTIONS = [
  { value: 'comfyui', label: 'ComfyUI (本地)' },
  { value: 'openai', label: 'OpenAI' },
  { value: 'gemini', label: 'Gemini' },
];

// ── 主组件 ──

export default function SettingsPage() {
  const [activeCategory, setActiveCategory] = useState<SettingCategory>('general');
  const [searchQuery, setSearchQuery] = useState('');
  const [localSettings, setLocalSettings] = useState<LocalSettings>(DEFAULT_LOCAL_SETTINGS);

  // 04-model-management-rootpath: 启动时从 API 读取 models 配置
  useEffect(() => {
    let cancelled = false;
    apiClient
      .get<{ root_path: string; max_concurrent_downloads: number }>('/config/models')
      .then((res) => {
        if (!cancelled && res.success && res.data) {
          setLocalSettings((prev) => ({ ...prev, defaultModelDir: res.data!.root_path }));
        }
      })
      .catch(() => {
        // API 不可用时保持默认值（纯本地 state 退化）
      });
    return () => { cancelled = true; };
  }, []);

  // 当 defaultModelDir 变化时，PUT 到后端持久化
  useEffect(() => {
    // 跳过初始化阶段（首次渲染值已在上面 effect 中同步）
    // ponytail: 简单 debounce — 每次变更立即 PUT | 触发条件: 用户修改目录
    const path = localSettings.defaultModelDir;
    // 跳过 API 返回前的默认值
    if (path === DEFAULT_LOCAL_SETTINGS.defaultModelDir) return;
    apiClient.put('/config/models', { root_path: path }).catch(() => {});
  }, [localSettings.defaultModelDir]);

  // Store-backed config
  const ui = useAppConfigStore(useShallow((s) => s.config.container.ui));
  const workbench = useAppConfigStore(useShallow((s) => s.config.container.workbench));
  const editor = useAppConfigStore(useShallow((s) => s.config.container.editor));
// F6 修复: 用 moduleId 字符串数组代替 Object.values(contributions) — items 数组每次都新，
  // 导致 useShallow 检测到 array element 不等返回新数组 → React #185 死循环。
  const contributionModuleIds = useAppConfigStore(useShallow(selectContributionModuleIds));
  const contributions = useMemo(
    () => contributionModuleIds
      .map((id) => useAppConfigStore.getState().config.contributions[id])
      .filter((c): c is ModuleConfigContribution => Boolean(c)),
    [contributionModuleIds],
  );

  const updateLocal = useCallback(<K extends keyof LocalSettings>(key: K, value: LocalSettings[K]) => {
    setLocalSettings((prev) => ({ ...prev, [key]: value }));
  }, []);

  // ── Store-backed fields (appearance + general) ──
  const storeFields: SettingItemDef[] = useMemo(() => {
    const fields: SettingItemDef[] = [];

    // general: 主题 + 诊断模块开关
    fields.push({
      id: 'ui.theme',
      label: '主题',
      description: '控制应用整体颜色方案',
      control: 'select',
      defaultValue: 'system',
      value: ui.theme,
      controlProps: { options: THEME_OPTIONS },
      category: 'general',
      keywords: ['theme', 'dark', 'light', '主题', '深色', '浅色', '颜色'],
    });
    fields.push({
      id: 'ui.diagnosticModuleEnabled',
      label: '启用诊断模块',
      description: '控制 ActivityBar 是否显示诊断模块图标',
      control: 'switch',
      defaultValue: true,
      value: ui.diagnosticModuleEnabled,
      category: 'general',
      keywords: ['diagnostic', '诊断', 'activitybar'],
    });

    // general: workbench 配置
    fields.push({
      id: 'workbench.sidebarWidth',
      label: '边栏宽度',
      description: '工作台左侧边栏宽度',
      control: 'slider',
      defaultValue: 260,
      value: workbench.sidebarWidth,
      controlProps: { min: 200, max: 400, step: 10 },
      category: 'general',
      keywords: ['sidebar', 'width', '边栏', '宽度'],
    });
    fields.push({
      id: 'workbench.bottomPanelHeight',
      label: '底部面板高度',
      description: 'BottomPanel 默认展开高度',
      control: 'slider',
      defaultValue: 200,
      value: workbench.bottomPanelHeight,
      controlProps: { min: 100, max: 500, step: 10 },
      category: 'general',
      keywords: ['bottom', 'panel', 'height', '底部'],
    });
    fields.push({
      id: 'workbench.mobileBreakpoint',
      label: '移动端断点',
      description: '窗口宽度小于此值进入移动端模式',
      control: 'slider',
      defaultValue: 768,
      value: workbench.mobileBreakpoint,
      controlProps: { min: 320, max: 1024, step: 1 },
      category: 'general',
      keywords: ['mobile', 'breakpoint', '移动', '断点'],
    });

    // general: editor 配置
    fields.push({
      id: 'editor.fontSize',
      label: '字号',
      description: '编辑器基础字号',
      control: 'number',
      defaultValue: 14,
      value: editor.fontSize,
      controlProps: { min: 10, max: 32, integer: true },
      category: 'general',
      keywords: ['font', 'size', '字号', '字体'],
    });

    return fields;
  }, [ui, workbench, editor]);

  // 业务模块贡献的字段
  const contributionFields: SettingItemDef[] = useMemo(() => {
    return contributions.flatMap((c) => c.items);
  }, [contributions]);

  // 合并所有 store-backed 字段
  const allStoreFields = useMemo(
    () => [...storeFields, ...contributionFields],
    [storeFields, contributionFields],
  );

  // ── 搜索过滤 ──
  const filteredStoreFields = useMemo(() => {
    if (!searchQuery.trim()) return allStoreFields;
    const q = searchQuery.toLowerCase();
    return allStoreFields.filter((f) => {
      if (f.label.toLowerCase().includes(q)) return true;
      if (f.id.toLowerCase().includes(q)) return true;
      if (f.description?.toLowerCase().includes(q)) return true;
      if (f.keywords?.some((k) => k.toLowerCase().includes(q))) return true;
      return false;
    });
  }, [allStoreFields, searchQuery]);

  // 当前可见的 store-backed 字段
  const visibleStoreFields = useMemo(() => {
    if (searchQuery.trim()) return filteredStoreFields;
    return allStoreFields.filter((f) => f.category === activeCategory);
  }, [filteredStoreFields, allStoreFields, searchQuery, activeCategory]);

  // ── 导航 ──
  const handleCategoryChange = useCallback((cat: SettingCategory) => {
    setActiveCategory(cat);
    setSearchQuery('');
  }, []);

  const handleSearch = useCallback((value: string) => {
    setSearchQuery(value);
  }, []);

  // ── 分类元数据 ──
  const meta = CATEGORY_META[activeCategory] ?? { title: '设置', desc: '' };

  // ── 是否有内容可显示 ──
  const hasStoreFields = visibleStoreFields.length > 0;
  const hasLocalSection = LOCAL_SECTION_CATEGORIES.has(activeCategory);
  const isAbout = activeCategory === 'about' && !searchQuery.trim();
  const isEmpty = !hasStoreFields && !hasLocalSection && !isAbout;

  return (
    <div className="flex h-full bg-background" data-testid="settings-page">
      {/* 左侧分类导航 */}
      <CategoryNav
        activeCategory={activeCategory}
        onCategoryChange={handleCategoryChange}
        searchValue={searchQuery}
        onSearchChange={handleSearch}
      />

      {/* 右侧内容区 */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* 页面标题 */}
        <header className="shrink-0 px-6 pt-5 pb-4">
          <h1 className="text-lg font-semibold text-foreground">{meta.title}</h1>
          <p className="text-xs mt-1 text-muted-foreground">{meta.desc}</p>
          {searchQuery.trim() && (
            <p className="text-xs mt-1 text-muted-foreground">
              搜索「{searchQuery}」— {visibleStoreFields.length} 个匹配
            </p>
          )}
        </header>

        {/* 滚动内容区 */}
        <div className="flex-1 overflow-y-auto">
          {isEmpty ? (
            <EmptyState query={searchQuery} />
          ) : (
            <div className="max-w-3xl mx-auto px-6 pb-8">
              {/* Store-backed 字段 */}
              {hasStoreFields && (
                <Card className="p-2">
                  {visibleStoreFields.map((field) => (
                    <SettingItem key={field.id} field={field} />
                  ))}
                </Card>
              )}

              {/* 6 个新 Section（本地状态） */}
              {hasLocalSection && !searchQuery.trim() && (
                <LocalSections
                  activeCategory={activeCategory}
                  settings={localSettings}
                  onUpdate={updateLocal}
                />
              )}

              {/* 关于 */}
              {isAbout && <AboutSection />}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── 本地 Section 路由 ──

const LOCAL_SECTION_CATEGORIES = new Set([
  'window',
  'ai-services',
  'storage',
  'task-queue',
  'diagnostics',
  'notifications',
]);

interface SectionProps {
  settings: LocalSettings;
  onUpdate: <K extends keyof LocalSettings>(key: K, value: LocalSettings[K]) => void;
}

interface LocalSectionsProps extends SectionProps {
  activeCategory: string;
}

function LocalSections({ activeCategory, settings, onUpdate }: LocalSectionsProps) {
  switch (activeCategory) {
    case 'window':
      return <WindowSection settings={settings} onUpdate={onUpdate} />;
    case 'ai-services':
      return <AiServicesSection settings={settings} onUpdate={onUpdate} />;
    case 'storage':
      return <StorageSection settings={settings} onUpdate={onUpdate} />;
    case 'task-queue':
      return <TaskQueueSection settings={settings} onUpdate={onUpdate} />;
    case 'diagnostics':
      return <DiagnosticsSection settings={settings} onUpdate={onUpdate} />;
    case 'notifications':
      return <NotificationsSection settings={settings} onUpdate={onUpdate} />;
    default:
      return null;
  }
}

// ── Section: 窗口 ──

function WindowSection({ settings, onUpdate }: SectionProps) {
  return (
    <section className="py-4">
      {/* 默认窗口大小 */}
      <LocalRow label="默认窗口大小">
        <select
          value={settings.windowSize}
          onChange={(e) => onUpdate('windowSize', e.target.value)}
          className="h-7 rounded-md border border-input bg-transparent px-2.5 text-xs text-foreground outline-none
                     focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/40"
        >
          {WINDOW_SIZE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </LocalRow>

      {/* 记住窗口位置 */}
      <LocalRow label="记住窗口位置">
        <Switch
          checked={settings.rememberWindowPos}
          onCheckedChange={(v) => onUpdate('rememberWindowPos', v)}
        />
      </LocalRow>

      {/* 最小化到系统托盘 */}
      <LocalRow label="最小化到系统托盘">
        <Switch
          checked={settings.minimizeToTray}
          onCheckedChange={(v) => onUpdate('minimizeToTray', v)}
        />
      </LocalRow>
    </section>
  );
}

// ── Section: AI 服务 ──

function AiServicesSection({ settings, onUpdate }: SectionProps) {
  return (
    <section className="py-4">
      {/* 默认 Provider */}
      <LocalRow label="默认 Provider">
        <select
          value={settings.defaultProvider}
          onChange={(e) => onUpdate('defaultProvider', e.target.value)}
          className="h-7 rounded-md border border-input bg-transparent px-2.5 text-xs text-foreground outline-none
                     focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/40"
        >
          {AI_PROVIDER_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </LocalRow>

      {/* API 请求超时 */}
      <LocalRow label="API 请求超时">
        <div className="flex items-center gap-0">
          <Input
            type="number"
            value={settings.apiTimeout}
            min={5}
            max={300}
            onChange={(e) => onUpdate('apiTimeout', Number(e.target.value) || 0)}
            className="w-14 h-7 text-xs text-center rounded-r-none font-mono"
          />
          <span className="h-7 flex items-center px-2 rounded-r-md text-xs bg-muted border border-l-0 border-input text-muted-foreground">
            秒
          </span>
        </div>
      </LocalRow>

      {/* 并发任务数 (Stepper) */}
      <LocalRow label="并发任务数">
        <Stepper
          value={settings.concurrentTasks}
          min={1}
          max={10}
          onChange={(v) => onUpdate('concurrentTasks', v)}
        />
      </LocalRow>

      {/* 自动故障转移 */}
      <LocalRow label="自动故障转移" description="当 Provider 不可用时自动切换到备用">
        <Switch
          checked={settings.autoFailover}
          onCheckedChange={(v) => onUpdate('autoFailover', v)}
        />
      </LocalRow>

      {/* API Key 管理 */}
      <LocalRow label="API Key 管理">
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-muted-foreground">已配置 3 个密钥</span>
          <Button variant="outline" size="sm">管理密钥</Button>
        </div>
      </LocalRow>
    </section>
  );
}

// ── Section: 存储与挂载 ──

function StorageSection({ settings, onUpdate }: SectionProps) {
  return (
    <section className="py-4">
      {/* 默认模型目录 */}
      <LocalRow label="默认模型目录">
        <div className="flex items-center gap-0">
          <Input
            type="text"
            value={settings.defaultModelDir}
            onChange={(e) => onUpdate('defaultModelDir', e.target.value)}
            className="w-36 h-7 text-xs rounded-r-none font-mono"
          />
          <Button variant="outline" size="sm" className="rounded-l-none border-l-0 h-7">
            浏览
          </Button>
        </div>
      </LocalRow>

      {/* 默认资产目录 */}
      <LocalRow label="默认资产目录">
        <div className="flex items-center gap-0">
          <Input
            type="text"
            value={settings.defaultAssetDir}
            onChange={(e) => onUpdate('defaultAssetDir', e.target.value)}
            className="w-36 h-7 text-xs rounded-r-none font-mono"
          />
          <Button variant="outline" size="sm" className="rounded-l-none border-l-0 h-7">
            浏览
          </Button>
        </div>
      </LocalRow>

      {/* 自动扫描间隔 */}
      <LocalRow label="自动扫描间隔">
        <select
          value={settings.scanInterval}
          onChange={(e) => onUpdate('scanInterval', e.target.value)}
          className="h-7 rounded-md border border-input bg-transparent px-2.5 text-xs text-foreground outline-none
                     focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/40"
        >
          {SCAN_INTERVAL_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </LocalRow>

      {/* 磁盘空间警告阈值 */}
      <LocalRow label="磁盘空间警告阈值">
        <div className="flex items-center gap-0">
          <Input
            type="number"
            value={settings.diskWarnThreshold}
            min={50}
            max={99}
            onChange={(e) => onUpdate('diskWarnThreshold', Number(e.target.value) || 0)}
            className="w-14 h-7 text-xs text-center rounded-r-none font-mono"
          />
          <span className="h-7 flex items-center px-2 rounded-r-md text-xs bg-muted border border-l-0 border-input text-muted-foreground">
            %
          </span>
        </div>
      </LocalRow>
    </section>
  );
}

// ── Section: 任务队列 ──

function TaskQueueSection({ settings, onUpdate }: SectionProps) {
  return (
    <section className="py-4">
      {/* 最大并行任务 */}
      <LocalRow label="最大并行任务">
        <Stepper
          value={settings.maxParallelTasks}
          min={1}
          max={10}
          onChange={(v) => onUpdate('maxParallelTasks', v)}
        />
      </LocalRow>

      {/* 失败自动重试 */}
      <LocalRow label="失败自动重试" description="最多重试 3 次">
        <Switch
          checked={settings.autoRetry}
          onCheckedChange={(v) => onUpdate('autoRetry', v)}
        />
      </LocalRow>

      {/* 完成后通知 */}
      <LocalRow label="完成后通知">
        <Switch
          checked={settings.notifyOnComplete}
          onCheckedChange={(v) => onUpdate('notifyOnComplete', v)}
        />
      </LocalRow>

      {/* 自动清理已完成任务 */}
      <LocalRow label="自动清理已完成任务">
        <select
          value={settings.autoCleanup}
          onChange={(e) => onUpdate('autoCleanup', e.target.value)}
          className="h-7 rounded-md border border-input bg-transparent px-2.5 text-xs text-foreground outline-none
                     focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/40"
        >
          {AUTO_CLEANUP_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </LocalRow>
    </section>
  );
}

// ── Section: 诊断与日志 ──

// SH-CONFIG 约束校验（纯函数，与 diagnosticStore 内 validateShConfig 对齐）
function computeShConfigErrors(
  thresholdMs: number,
  checkIntervalMs: number,
  diagCooldownMs: number,
): string[] {
  const errors: string[] = [];
  // SH-CONFIG-002: NaN/非正数
  if (!Number.isFinite(thresholdMs) || thresholdMs <= 0) {
    errors.push(`源活跃度阈值必须为正数，当前 ${thresholdMs}`);
  }
  if (!Number.isFinite(checkIntervalMs) || checkIntervalMs <= 0) {
    errors.push(`扫描周期必须为正数，当前 ${checkIntervalMs}`);
  }
  if (!Number.isFinite(diagCooldownMs) || diagCooldownMs <= 0) {
    errors.push(`诊断防抖必须为正数，当前 ${diagCooldownMs}`);
  }
  // SH-CONFIG-001
  if (Number.isFinite(checkIntervalMs) && Number.isFinite(thresholdMs) && checkIntervalMs >= thresholdMs) {
    errors.push(`SH-CONFIG-001: 扫描周期 (${checkIntervalMs}ms) 必须 < 源活跃度阈值 (${thresholdMs}ms)`);
  }
  if (Number.isFinite(diagCooldownMs) && Number.isFinite(thresholdMs) && diagCooldownMs < thresholdMs) {
    errors.push(`SH-CONFIG-001: 诊断防抖 (${diagCooldownMs}ms) 必须 >= 源活跃度阈值 (${thresholdMs}ms)`);
  }
  if (Number.isFinite(checkIntervalMs) && Number.isFinite(thresholdMs) && checkIntervalMs > 0 && thresholdMs / checkIntervalMs < 2) {
    errors.push(`SH-CONFIG-001: 源活跃度阈值 / 扫描周期 必须 >= 2 (当前 ${(thresholdMs / checkIntervalMs).toFixed(1)})`);
  }
  return errors;
}

function DiagnosticsSection({ settings, onUpdate }: SectionProps) {
  // 源健康配置 — 从 store 读取原始值，本地 draft 状态用于编辑
  const srcThreshold = useDiagnosticStore((s) => s.sourceHealthThresholdMs);
  const srcCheck = useDiagnosticStore((s) => s.sourceHealthCheckIntervalMs);
  const srcCooldown = useDiagnosticStore((s) => s.sourceHealthDiagCooldownMs);
  const setAllHealthConfig = useDiagnosticStore((s) => s.setAllHealthConfig);

  // Draft 状态（本地编辑缓冲）
  const [draft, setDraft] = useState({ threshold: srcThreshold, check: srcCheck, cooldown: srcCooldown });

  // 当 store 值外部变更时同步 draft
  useEffect(() => {
    setDraft({ threshold: srcThreshold, check: srcCheck, cooldown: srcCooldown });
  }, [srcThreshold, srcCheck, srcCooldown]);

  // 约束校验结果（基于 draft 值）
  const configErrors = computeShConfigErrors(draft.threshold, draft.check, draft.cooldown);
  const hasConstraintError = configErrors.length > 0;

  // 是否有未保存的修改
  const isDirty = draft.threshold !== srcThreshold || draft.check !== srcCheck || draft.cooldown !== srcCooldown;

  // 保存处理
  const handleSave = () => {
    try {
      setAllHealthConfig(draft.threshold, draft.check, draft.cooldown);
    } catch {
      // 约束违规 — 已在 UI 显示
    }
  };

  return (
    <section className="py-4 space-y-6">
      {/* 源健康配置（diagnosticStore 持久化） */}
      <div className="space-y-3">
        <h3 className="text-sm font-medium text-foreground">源健康监控配置</h3>

        {/* 1. 源活跃度阈值 */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">源活跃度阈值</span>
            <span className={cn('text-xs font-mono', configErrors.some(e => e.includes('阈值')) && 'text-red-500')}>
              {Math.round(draft.threshold / 1000)}秒
            </span>
          </div>
          <input
            type="range"
            min={5}
            max={300}
            step={5}
            value={Math.round(draft.threshold / 1000)}
            onChange={(e) => {
              const ms = Number(e.target.value) * 1000;
              setDraft((prev) => ({ ...prev, threshold: ms }));
            }}
            className={cn(
              'w-full h-2 rounded-full appearance-none cursor-pointer',
              'bg-muted accent-primary',
              configErrors.some(e => e.includes('阈值')) && 'accent-red-500',
            )}
          />
        </div>

        {/* 2. 扫描周期 */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">扫描周期</span>
            <span className={cn('text-xs font-mono', configErrors.some(e => e.includes('扫描周期') || e.includes('checkIntervalMs')) && 'text-red-500')}>
              {Math.round(draft.check / 1000)}秒
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={30}
            step={1}
            value={Math.round(draft.check / 1000)}
            onChange={(e) => {
              const ms = Number(e.target.value) * 1000;
              setDraft((prev) => ({ ...prev, check: ms }));
            }}
            className={cn(
              'w-full h-2 rounded-full appearance-none cursor-pointer',
              'bg-muted accent-primary',
              configErrors.some(e => e.includes('扫描周期') || e.includes('checkIntervalMs')) && 'accent-red-500',
            )}
          />
        </div>

        {/* 3. 诊断防抖 */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">诊断防抖</span>
            <span className={cn('text-xs font-mono', configErrors.some(e => e.includes('防抖') || e.includes('diagCooldownMs')) && 'text-red-500')}>
              {Math.round(draft.cooldown / 1000)}秒
            </span>
          </div>
          <input
            type="range"
            min={10}
            max={600}
            step={10}
            value={Math.round(draft.cooldown / 1000)}
            onChange={(e) => {
              const ms = Number(e.target.value) * 1000;
              setDraft((prev) => ({ ...prev, cooldown: ms }));
            }}
            className={cn(
              'w-full h-2 rounded-full appearance-none cursor-pointer',
              'bg-muted accent-primary',
              configErrors.some(e => e.includes('防抖') || e.includes('diagCooldownMs')) && 'accent-red-500',
            )}
          />
        </div>

        {/* 保存按钮 + 约束错误 */}
        <div className="flex items-center gap-3">
          <Button
            variant="default"
            size="sm"
            disabled={hasConstraintError || !isDirty}
            onClick={handleSave}
            data-testid="diagnostic-save-btn"
            title={hasConstraintError ? configErrors.join('\n') : isDirty ? '保存配置' : '配置未修改'}
          >
            保存
          </Button>
          {isDirty && (
            <span className="text-xs text-muted-foreground">配置已修改</span>
          )}
        </div>

        {/* 约束错误提示 */}
        {hasConstraintError && (
          <div className="rounded-md border border-red-500/30 bg-red-500/5 p-2.5 space-y-1"
               data-testid="diagnostic-config-errors">
            {configErrors.map((err, i) => (
              <p key={i} className="text-xs text-red-500">{err}</p>
            ))}
          </div>
        )}
      </div>

      {/* 分隔 */}
      <div className="border-t border-border" />

      {/* 日志级别 */}
      <LocalRow label="日志级别">
        <select
          value={settings.logLevel}
          onChange={(e) => onUpdate('logLevel', e.target.value)}
          className="h-7 rounded-md border border-input bg-transparent px-2.5 text-xs text-foreground outline-none
                     focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/40"
        >
          {LOG_LEVEL_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </LocalRow>

      {/* 日志文件最大大小 */}
      <LocalRow label="日志文件最大大小">
        <div className="flex items-center gap-0">
          <Input
            type="number"
            value={settings.logMaxSize}
            min={1}
            max={100}
            onChange={(e) => onUpdate('logMaxSize', Number(e.target.value) || 0)}
            className="w-14 h-7 text-xs text-center rounded-r-none font-mono"
          />
          <span className="h-7 flex items-center px-2 rounded-r-md text-xs bg-muted border border-l-0 border-input text-muted-foreground">
            MB
          </span>
        </div>
      </LocalRow>

      {/* 启用性能监控 */}
      <LocalRow label="启用性能监控">
        <Switch
          checked={settings.perfMonitor}
          onCheckedChange={(v) => onUpdate('perfMonitor', v)}
        />
      </LocalRow>

      {/* 导出诊断数据 */}
      <LocalRow label="导出诊断数据">
        <Button variant="outline" size="sm">导出</Button>
      </LocalRow>
    </section>
  );
}

// ── Section: 通知 ──

function NotificationsSection({ settings, onUpdate }: SectionProps) {
  return (
    <section className="py-4">
      {/* 启用桌面通知 */}
      <LocalRow label="启用桌面通知">
        <Switch
          checked={settings.desktopNotify}
          onCheckedChange={(v) => onUpdate('desktopNotify', v)}
        />
      </LocalRow>

      {/* 通知声音 */}
      <LocalRow label="通知声音">
        <Switch
          checked={settings.notifySound}
          onCheckedChange={(v) => onUpdate('notifySound', v)}
        />
      </LocalRow>

      {/* 通知持续时间 */}
      <LocalRow label="通知持续时间">
        <select
          value={settings.notifyDuration}
          onChange={(e) => onUpdate('notifyDuration', e.target.value)}
          className="h-7 rounded-md border border-input bg-transparent px-2.5 text-xs text-foreground outline-none
                     focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/40"
        >
          {NOTIFY_DURATION_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </LocalRow>
    </section>
  );
}

// ── 共享小组件 ──

/** 本地设置行 — 与 SettingItem 视觉对齐 */
function LocalRow({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div className="flex-1 min-w-0">
        <span className="text-sm text-foreground">{label}</span>
        {description && (
          <p className="text-[11px] text-muted-foreground mt-0.5">{description}</p>
        )}
      </div>
      <div className="shrink-0">
        {children}
      </div>
    </div>
  );
}

/** Stepper 控件 — NumberInput + 增减按钮 */
function Stepper({
  value,
  min,
  max,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const clamp = (v: number) => Math.max(min, Math.min(max, v));

  return (
    <div className="flex items-center">
      <button
        type="button"
        onClick={() => onChange(clamp(value - 1))}
        disabled={value <= min}
        className="w-7 h-7 flex items-center justify-center rounded-l-md border border-input bg-input
                   text-muted-foreground hover:bg-accent disabled:opacity-40 disabled:pointer-events-none"
      >
        <Minus className="w-3 h-3" />
      </button>
      <Input
        type="number"
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(clamp(Number(e.target.value) || min))}
        className={cn(
          'w-10 h-7 text-xs text-center rounded-none border-t border-b border-input',
          'font-mono',
        )}
      />
      <button
        type="button"
        onClick={() => onChange(clamp(value + 1))}
        disabled={value >= max}
        className="w-7 h-7 flex items-center justify-center rounded-r-md border border-input bg-input
                   text-muted-foreground hover:bg-accent disabled:opacity-40 disabled:pointer-events-none"
      >
        <Plus className="w-3 h-3" />
      </button>
    </div>
  );
}

// ── AboutSection ──

function AboutSection() {
  return (
    <Card className="p-6 space-y-4 mt-4">
      <div>
        <h2 className="text-lg font-medium text-foreground">AIGC Media Hub</h2>
        <p className="text-sm text-muted-foreground mt-1">桌面端 AIGC 媒资中心</p>
      </div>
      <div className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <div className="text-xs text-muted-foreground">版本</div>
          <div className="text-foreground">alpha.18</div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">构建日期</div>
          <div className="text-foreground">2026-07-07</div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">技术栈</div>
          <div className="text-foreground">Tauri v2 + React 19</div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">许可</div>
          <div className="text-foreground">MIT</div>
        </div>
      </div>
      <div className="pt-2 border-t border-border flex items-center gap-2">
        <a
          href="https://github.com/aigc-media-hub/aigc-media-hub"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
        >
          <Github className="w-4 h-4" />
          GitHub 仓库
        </a>
      </div>
    </Card>
  );
}

// ── EmptyState ──

function EmptyState({ query }: { query: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-3">
      <div className="text-4xl">🔍</div>
      <p className="text-sm">没有匹配的设置项</p>
      <p className="text-xs">建议：检查拼写、尝试其他关键词、前往「关于」查看版本</p>
      {query && <p className="text-xs italic">搜索词：{query}</p>}
    </div>
  );
}
