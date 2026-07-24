// src/components/settings/SettingItem.tsx
// SettingItem — 5 控件分支统一渲染器, T7 视觉对齐: py-2.5 + 控件尺寸
// Contract: docs/specs/changes/10-app-shell/contracts/domain-models.md §9.2
//
// 5 控件类型：switch / select / slider / text / number
// 1. 使用本地 state 维护 input 显示值（避免受控输入 + user.type 产生中间越界值的问题）
// 2. 通过 useAppConfigStore.setSetting(id, value) 提交到 store
// 3. store 内置校验，越界抛 E_CONFIG_*_OUT_OF_RANGE（吞掉错误保持 UI 不抖动）

import { useCallback, useState, useEffect, useRef } from 'react';
import { useShallow } from 'zustand/shallow';
import { useAppConfigStore, type SettingItemDef } from '@shared/stores/appConfigStore';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface SettingItemProps {
  /** 字段定义（来自容器配置或 module contribution） */
  field: SettingItemDef;
  /** 可选：CSS className */
  className?: string;
}

/**
 * 通用设置项渲染器。5 控件分支。
 */
export function SettingItem({ field, className }: SettingItemProps) {
  const setSetting = useAppConfigStore(useShallow((s) => ({ setSetting: s.setSetting }))).setSetting;

  const handleChange = useCallback(
    (newValue: unknown) => {
      try {
        // setSetting 内置校验：越界抛 E_CONFIG_*_OUT_OF_RANGE
        setSetting(field.id, newValue as never);
      } catch (err) {
        if (typeof console !== 'undefined') {
          console.warn(`[SettingItem] "${field.id}" change rejected:`, err);
        }
      }
    },
    [setSetting, field.id],
  );

  return (
    <div
      className={cn(
        'flex items-center justify-between gap-4 py-2.5 border-b border-border last:border-b-0',
        className,
      )}
      data-setting-id={field.id}
    >
      <div className="flex-1 min-w-0">
        <Label
          htmlFor={`setting-${field.id}`}
          className="text-sm font-medium text-foreground"
        >
          {field.label}
        </Label>
        {field.description && (
          <p className="text-xs text-muted-foreground mt-0.5">{field.description}</p>
        )}
      </div>
      <div className="shrink-0">
        <Control
          field={field}
          onChange={handleChange}
        />
      </div>
    </div>
  );
}

// ── Control 派发器 ──

interface ControlProps {
  field: SettingItemDef;
  onChange: (newValue: unknown) => void;
}

function Control({ field, onChange }: ControlProps) {
  switch (field.control) {
    case 'switch':
      return <SwitchControl field={field} onChange={onChange} />;
    case 'select':
      return <SelectControl field={field} onChange={onChange} />;
    case 'slider':
      return <SliderControl field={field} onChange={onChange} />;
    case 'text':
      return <TextControl field={field} onChange={onChange} />;
    case 'number':
      return <NumberControl field={field} onChange={onChange} />;
    default: {
      // exhaustiveness check
      const _exhaustive: never = field.control;
      void _exhaustive;
      return null;
    }
  }
}

// ── Switch 控件 ──

function SwitchControl({ field, onChange }: ControlProps) {
  if (field.control !== 'switch') return null;
  const checked = Boolean(field.value);
  return (
    <Switch
      id={`setting-${field.id}`}
      checked={checked}
      onCheckedChange={(v) => onChange(v)}
      aria-label={field.label}
    />
  );
}

// ── Select 控件（基于原生 select，无外部依赖） ──

function SelectControl({ field, onChange }: ControlProps) {
  if (field.control !== 'select') return null;
  const options = field.controlProps?.options ?? [];
  return (
    <select
      id={`setting-${field.id}`}
      value={String(field.value)}
      onChange={(e) => onChange(e.target.value)}
      className="h-7 rounded-md border border-input bg-transparent px-2.5 text-xs focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/40 outline-none"
      aria-label={field.label}
    >
      {options.map((opt) => (
        <option key={String(opt.value)} value={String(opt.value)}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}

// ── Slider 控件（基于原生 input[type=range]） ──

function SliderControl({ field, onChange }: ControlProps) {
  if (field.control !== 'slider') return null;
  const { min = 0, max = 100, step = 1 } = field.controlProps ?? {};
  const value = typeof field.value === 'number' ? field.value : min;
  return (
    <div className="flex items-center gap-3 min-w-[180px]">
      <input
        id={`setting-${field.id}`}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="flex-1 accent-primary"
        aria-label={field.label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
      />
      <span className="text-xs text-muted-foreground tabular-nums w-12 text-right">
        {value}
      </span>
    </div>
  );
}

// ── Text 控件（本地 state + 即时提交） ──

function TextControl({ field, onChange }: ControlProps) {
  if (field.control !== 'text') return null;
  const propValue = typeof field.value === 'string' ? field.value : '';
  const { maxLength, pattern } = field.controlProps ?? {};

  // 本地 state：避免受控输入在合法路径不存在时丢失字符
  const [local, setLocal] = useState(propValue);
  // 当外部 field.value 变化（例如 store 重置）时同步
  const lastSyncedRef = useRef(propValue);
  useEffect(() => {
    if (propValue !== lastSyncedRef.current) {
      setLocal(propValue);
      lastSyncedRef.current = propValue;
    }
  }, [propValue]);

  return (
    <Input
      id={`setting-${field.id}`}
      type="text"
      value={local}
      maxLength={maxLength}
      pattern={pattern}
      onChange={(e) => {
        const v = e.target.value;
        setLocal(v);
        lastSyncedRef.current = v;
        onChange(v);
      }}
      className="w-48 h-7 text-xs"
      aria-label={field.label}
    />
  );
}

// ── Number 控件（本地 state + 仅合法时提交） ──

function NumberControl({ field, onChange }: ControlProps) {
  if (field.control !== 'number') return null;
  const propValue = typeof field.value === 'number' ? field.value : 0;
  const { min, max, step, integer } = field.controlProps ?? {};

  // 本地 state：用户输入时即时显示，clamp 后再 commit 到 store
  const [local, setLocal] = useState<string>(String(propValue));
  const lastSyncedRef = useRef(propValue);
  useEffect(() => {
    if (propValue !== lastSyncedRef.current) {
      setLocal(String(propValue));
      lastSyncedRef.current = propValue;
    }
  }, [propValue]);

  const commit = useCallback(
    (raw: string) => {
      if (raw === '' || raw === '-') return; // 中间态不提交
      let n = Number(raw);
      if (Number.isNaN(n)) return;
      if (integer) n = Math.round(n);
      if (min !== undefined && n < min) n = min;
      if (max !== undefined && n > max) n = max;
      lastSyncedRef.current = n;
      onChange(n);
    },
    [onChange, min, max, integer],
  );

  return (
    <Input
      id={`setting-${field.id}`}
      type="number"
      value={local}
      min={min}
      max={max}
      step={step ?? (integer ? 1 : 'any')}
      onChange={(e) => {
        const v = e.target.value;
        setLocal(v);
        commit(v);
      }}
      className="w-32 h-7 text-xs"
      aria-label={field.label}
    />
  );
}

// 仅保留 useShallow 引用占位（避免 lint 警告 useShallow import）
export const _settingItemInternals = { useShallow };
