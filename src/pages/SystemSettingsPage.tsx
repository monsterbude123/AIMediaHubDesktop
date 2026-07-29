// ── 00-04-system-settings: SystemSettingsPage ──
// Authority: docs/specs/changes/00-04-system-settings/spec.md REQ-3
// Authority: docs/specs/changes/00-04-system-settings/prototypes/ui-ux-logic.md
// ponytail: 按 ModuleConfigContribution 分组渲染，旧 SettingsPage.tsx 不删不改
// | 添加日期: 2026-07-24

import React, { useState, useMemo } from 'react';
import {
  Monitor,
  Bot,
  Palette,
  Search,
  ChevronDown,
  Minus,
  Plus,
} from 'lucide-react';
// ponytail: useShallow 包裹 selectContributions — Object.values() 每次返回新数组，
// 不包装会触发 useSyncExternalStore "getSnapshot should be cached" → 无限循环。
// | 添加日期: 2026-07-29
import { useShallow } from 'zustand/react/shallow';
import { useAppConfigStore, selectContributionModuleIds, type ModuleConfigContribution } from '@shared/stores/appConfigStore';

// ── 分类定义 ──

interface SettingCategoryDef {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
  /** 匹配的 contribution moduleId 前缀或 contribution category */
  matchModuleId?: string;
  matchCategory?: string;
}

const CATEGORIES: SettingCategoryDef[] = [
  {
    id: 'general',
    label: '通用',
    icon: Monitor,
    description: '基础界面与工作区设置',
    matchCategory: 'general',
  },
  {
    id: 'agent',
    label: 'Agent',
    icon: Bot,
    description: 'AI Agent 默认模型与系统提示词',
    matchCategory: 'agent',
  },
  {
    id: 'appearance',
    label: '显示',
    icon: Palette,
    description: '主题、字体与布局参数',
    matchCategory: 'appearance',
  },
];

// ── 控件渲染 ──

function ToggleControl({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      onClick={() => onChange(!value)}
      className={`relative w-9 h-5 rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
        value ? 'bg-primary' : 'bg-muted'
      }`}
    >
      <span
        className={`absolute top-0.5 w-4 h-4 rounded-full bg-card shadow-sm transition-transform duration-200 ${
          value ? 'left-4' : 'left-0.5'
        }`}
      />
    </button>
  );
}

function SelectControl({ value, options, onChange }: { value: string; options: Array<{ value: string | number; label: string }>; onChange: (v: string) => void }) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="appearance-none flex items-center gap-1.5 px-2.5 h-7 rounded-md text-xs bg-input border border-border text-foreground pr-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
      >
        {options.map((opt) => (
          <option key={String(opt.value)} value={String(opt.value)}>
            {opt.label}
          </option>
        ))}
      </select>
      <ChevronDown className="absolute right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground pointer-events-none" />
    </div>
  );
}

function SliderControl({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-28 h-1.5 rounded-full bg-muted appearance-none cursor-pointer accent-primary"
    />
  );
}

function StepperControl({ value, min, max, step, onChange }: { value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  const s = step ?? 1;
  return (
    <div className="flex items-center border border-border rounded-md overflow-hidden">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - s))}
        disabled={value <= min}
        className="w-6 h-7 flex items-center justify-center text-xs text-foreground hover:bg-hover disabled:opacity-30"
      >
        <Minus className="w-3 h-3" />
      </button>
      <span className="w-10 h-7 flex items-center justify-center text-xs font-mono text-foreground border-x border-border bg-background select-none">
        {value}
      </span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + s))}
        disabled={value >= max}
        className="w-6 h-7 flex items-center justify-center text-xs text-foreground hover:bg-hover disabled:opacity-30"
      >
        <Plus className="w-3 h-3" />
      </button>
    </div>
  );
}

function TextControl({ value, placeholder, onChange }: { value: string; placeholder?: string; onChange: (v: string) => void }) {
  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="h-7 rounded-md px-2 text-xs bg-input border border-border text-foreground font-mono w-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    />
  );
}

// ── 设置项渲染器 ──

interface SettingItemRendererProps {
  id: string;
  label: string;
  description?: string;
  control: string;
  value: unknown;
  defaultValue: unknown;
  controlProps?: Record<string, unknown>;
  onChange: (value: unknown) => void;
}

function SettingItemRenderer({ label, description, control, value, controlProps, onChange }: SettingItemRendererProps) {
  const cprops = controlProps ?? {};

  const renderControl = () => {
    switch (control) {
      case 'switch':
        return <ToggleControl value={!!value} onChange={(v) => onChange(v)} />;
      case 'select':
        return (
          <SelectControl
            value={String(value ?? '')}
            options={(cprops.options as Array<{ value: string | number; label: string }>) ?? []}
            onChange={(v) => onChange(v)}
          />
        );
      case 'slider':
        return (
          <div className="flex items-center gap-2">
            <SliderControl
              value={Number(value ?? 0)}
              min={(cprops.min as number) ?? 0}
              max={(cprops.max as number) ?? 100}
              onChange={(v) => onChange(v)}
            />
            <span className="text-xs font-mono text-muted-foreground w-8 text-right">{String(value)}</span>
          </div>
        );
      case 'number':
        return (
          <StepperControl
            value={Number(value ?? 0)}
            min={(cprops.min as number) ?? 0}
            max={(cprops.max as number) ?? 100}
            step={(cprops.step as number) ?? 1}
            onChange={(v) => onChange(v)}
          />
        );
      case 'text':
        return (
          <TextControl
            value={String(value ?? '')}
            placeholder={(cprops.placeholder as string) ?? ''}
            onChange={(v) => onChange(v)}
          />
        );
      default:
        return <span className="text-xs text-muted-foreground">{JSON.stringify(value)}</span>;
    }
  };

  return (
    <div className="flex items-center justify-between py-2.5">
      <div className="flex flex-col min-w-0">
        <span className="text-sm text-foreground">{label}</span>
        {description && (
          <span className="text-[11px] mt-0.5 text-muted-foreground">{description}</span>
        )}
      </div>
      <div className="ml-4 shrink-0">{renderControl()}</div>
    </div>
  );
}

// ── 容器配置直接项 ──
// ponytail: system-settings 内置项不走 ModuleConfigContribution，直接从 store 读写
// | 添加日期: 2026-07-24

interface ContainerSettingDef {
  id: string;
  label: string;
  description?: string;
  control: string;
  defaultValue: unknown;
  controlProps?: Record<string, unknown>;
  category: string;
}

const CONTAINER_SETTINGS: ContainerSettingDef[] = [
  // 显示
  {
    id: 'ui.theme',
    label: '主题',
    description: '浅色 / 深色 / 跟随系统',
    control: 'select',
    defaultValue: 'system',
    controlProps: { options: [
      { value: 'light', label: '浅色' },
      { value: 'dark', label: '深色' },
      { value: 'system', label: '跟随系统' },
    ]},
    category: 'appearance',
  },
  {
    id: 'editor.fontSize',
    label: '编辑器字号',
    description: '代码编辑器字体大小 (10-32)',
    control: 'number',
    defaultValue: 14,
    controlProps: { min: 10, max: 32, step: 1 },
    category: 'appearance',
  },
  {
    id: 'workbench.sidebarWidth',
    label: '侧边栏宽度',
    description: '200-400 像素',
    control: 'slider',
    defaultValue: 260,
    controlProps: { min: 200, max: 400 },
    category: 'appearance',
  },
  // Agent
  {
    id: 'agent.default_model',
    label: '默认模型',
    description: 'Agent 启动时使用的 LLM 模型',
    control: 'text',
    defaultValue: 'gpt-4o',
    controlProps: { placeholder: '如 gpt-4o, claude-sonnet-4' },
    category: 'agent',
  },
  {
    id: 'agent.system_prompt_suffix',
    label: '系统提示词后缀',
    description: '追加到 Agent system_prompt 末尾的指令',
    control: 'text',
    defaultValue: '',
    controlProps: { placeholder: '如: 优先使用中文回答' },
    category: 'agent',
  },
  // 通用
  {
    id: 'ui.diagnosticModuleEnabled',
    label: '诊断模块',
    description: '启用/禁用诊断面板',
    control: 'switch',
    defaultValue: true,
    category: 'general',
  },
  {
    id: 'workbench.bottomPanelHeight',
    label: '底部面板高度',
    description: '100-500 像素',
    control: 'number',
    defaultValue: 200,
    controlProps: { min: 100, max: 500 },
    category: 'general',
  },
];

// ── 主组件 ──

type SystemSettingsPageProps = Record<string, never>;

const SystemSettingsPage: React.FC<SystemSettingsPageProps> = () => {
  const [activeCategoryId, setActiveCategoryId] = useState('general');
  const [searchQuery, setSearchQuery] = useState('');

  const getSetting = useAppConfigStore((s) => s.getSetting);
  const setSetting = useAppConfigStore((s) => s.setSetting);
  // F6 修复: 用 moduleId 字符串数组代替 Object.values(contributions) — 后者 items 数组每次都新，
  // 导致 useShallow 检测到 array element 不等返回新数组 → React #185 死循环。
  const contributionModuleIds = useAppConfigStore(useShallow(selectContributionModuleIds));
  const contributions = useMemo(
    () => contributionModuleIds
      .map((id) => useAppConfigStore.getState().config.contributions[id])
      .filter((c): c is ModuleConfigContribution => Boolean(c)),
    [contributionModuleIds],
  );

  // 收集所有设置项：容器内置 + contributions
  const allItems = useMemo(() => {
    const items: Array<{ id: string; label: string; description?: string; control: string; value: unknown; defaultValue: unknown; controlProps?: Record<string, unknown>; category: string }> = [];

    // 容器内置设置
    for (const def of CONTAINER_SETTINGS) {
      let value: unknown;
      try {
        value = getSetting(def.id);
      } catch {
        value = def.defaultValue;
      }
      items.push({
        ...def,
        value: value ?? def.defaultValue,
      });
    }

    // ModuleConfigContribution 贡献的设置项
    for (const contrib of contributions) {
      for (const item of contrib.items) {
        const cat = item.category ?? 'general';
        items.push({
          id: item.id,
          label: item.label,
          description: item.description,
          control: item.control,
          value: item.value ?? item.defaultValue,
          defaultValue: item.defaultValue,
          controlProps: item.controlProps as Record<string, unknown> | undefined,
          category: cat,
        });
      }
    }

    return items;
  }, [contributions, getSetting]);

  // 按分类分组
  const groupedItems = useMemo(() => {
    const groups: Record<string, typeof allItems> = {};
    for (const item of allItems) {
      const cat = item.category;
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(item);
    }
    return groups;
  }, [allItems]);

  // 过滤后的分类
  const filteredCategories = useMemo(() => {
    return CATEGORIES.filter((cat) => {
      // 搜索过滤
      if (searchQuery) {
        const catItems = groupedItems[cat.id] ?? [];
        if (catItems.length === 0) return false;
        return catItems.some(
          (item) =>
            item.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
            (item.description?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false),
        );
      }
      return true;
    });
  }, [searchQuery, groupedItems]);

  // 当前激活分类的设置项
  const activeItems = useMemo(() => {
    const items = groupedItems[activeCategoryId] ?? [];
    if (!searchQuery) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.description?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false),
    );
  }, [activeCategoryId, groupedItems, searchQuery]);

  const activeCategory = CATEGORIES.find((c) => c.id === activeCategoryId);

  const handleSettingChange = (id: string, value: unknown) => {
    try {
      // ModuleConfigContribution 项通过 contribution 自身的逻辑处理
      // 容器内置项通过 store
      const isContainerItem = CONTAINER_SETTINGS.some((d) => d.id === id);
      if (isContainerItem) {
        setSetting(id, value);
      }
    } catch (err) {
      if (typeof console !== 'undefined') {
        console.error(`[SystemSettingsPage] set ${id} failed:`, err);
      }
    }
  };

  return (
    <div className="flex-1 flex min-h-0 bg-background" data-testid="system-settings-page">
      {/* CategoryNav 左侧分类导航 */}
      <nav className="w-56 shrink-0 flex flex-col bg-sidebar border-r border-border" aria-label="设置分类">
        {/* 搜索 */}
        <div className="px-3 pt-3 pb-2">
          <div className="flex items-center gap-2 px-2.5 rounded-md h-8 bg-input border border-border">
            <Search className="w-[13px] h-[13px] text-muted-foreground shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索设置..."
              className="bg-transparent text-xs text-foreground w-full outline-none placeholder:text-muted-foreground"
            />
          </div>
        </div>

        {/* 分类列表 */}
        <div className="flex-1 overflow-y-auto py-1">
          {filteredCategories.map((cat) => {
            const isActive = activeCategoryId === cat.id;
            const Icon = cat.icon;
            const itemCount = (groupedItems[cat.id] ?? []).length;

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategoryId(cat.id)}
                className={`w-full flex items-center gap-2 px-4 py-1.5 text-sm cursor-pointer relative transition-colors ${
                  isActive
                    ? 'bg-sidebar-accent text-foreground'
                    : 'text-sidebar-foreground hover:bg-[rgba(255,255,255,0.04)]'
                }`}
                aria-current={isActive ? 'page' : undefined}
              >
                {isActive && (
                  <span className="absolute left-0 top-1 bottom-1 w-0.5 rounded-r bg-primary" aria-hidden="true" />
                )}
                <Icon className="w-[15px] h-[15px]" />
                <span className="flex-1 text-left">{cat.label}</span>
                {itemCount > 0 && (
                  <span className="text-[10px] text-muted-foreground">{itemCount}</span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* SettingsContent 右侧设置内容 */}
      <div className="flex-1 min-h-0 overflow-y-auto bg-background" data-scroll-region="primary">
        {/* Header */}
        <div className="px-6 pt-5 pb-4">
          <h1 className="text-lg font-semibold text-foreground">
            {activeCategory?.label ?? '设置'}
          </h1>
          {activeCategory?.description && (
            <p className="text-xs mt-1 text-muted-foreground">{activeCategory.description}</p>
          )}
        </div>

        {/* 设置项列表 */}
        {activeItems.length === 0 ? (
          <div className="px-6 py-8 text-center text-sm text-muted-foreground">
            {searchQuery ? '未找到匹配的设置项' : '此分类暂无设置项'}
          </div>
        ) : (
          <div className="px-6 py-4 border-t border-border">
            <h2 className="text-sm font-medium mb-1 text-foreground">
              {activeCategory?.label}设置
            </h2>
            <div className="divide-y divide-border/50">
              {activeItems.map((item) => (
                <SettingItemRenderer
                  key={item.id}
                  id={item.id}
                  label={item.label}
                  description={item.description}
                  control={item.control}
                  value={item.value}
                  defaultValue={item.defaultValue}
                  controlProps={item.controlProps}
                  onChange={(v) => handleSettingChange(item.id, v)}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SystemSettingsPage;
