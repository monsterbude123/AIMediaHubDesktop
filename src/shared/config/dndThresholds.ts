// src/shared/config/dndThresholds.ts
// DnD 阈值配置持久化 — 与 contracts/validation-rules.md §C14.2 对齐
//
// 持久化策略：
//   - localStorage key: "amh.dnd.thresholds"
//   - 不可用时降级为内存存储（防止 SSR/隐私模式崩溃）
//   - JSON 格式错误时回退 DEFAULT_THRESHOLDS

import {
  DEFAULT_THRESHOLDS,
  type DropZoneThresholds,
} from '@shared/types/workbench';
import { validateThresholds } from '@shared/utils/dropZone';

const STORAGE_KEY = 'amh.dnd.thresholds';

/** 内存 fallback（当 localStorage 不可用时） */
let inMemoryStorage: DropZoneThresholds | null = null;

/**
 * 读取阈值配置
 * 1. 优先 localStorage[amh.dnd.thresholds]
 * 2. JSON 损坏 → 返回 DEFAULT_THRESHOLDS
 * 3. localStorage 不可用 → 返回 inMemoryStorage || DEFAULT_THRESHOLDS
 */
export function loadThresholdConfig(): DropZoneThresholds {
  try {
    if (typeof localStorage === 'undefined') {
      return inMemoryStorage ?? DEFAULT_THRESHOLDS;
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return inMemoryStorage ?? DEFAULT_THRESHOLDS;
    }
    const parsed = JSON.parse(raw) as Partial<DropZoneThresholds>;
    // 完整性校验
    const candidate: DropZoneThresholds = {
      colLeft: parsed.colLeft ?? DEFAULT_THRESHOLDS.colLeft,
      colRight: parsed.colRight ?? DEFAULT_THRESHOLDS.colRight,
      rowTop: parsed.rowTop ?? DEFAULT_THRESHOLDS.rowTop,
      rowBottom: parsed.rowBottom ?? DEFAULT_THRESHOLDS.rowBottom,
    };
    if (validateThresholds(candidate) !== null) {
      return DEFAULT_THRESHOLDS;
    }
    return candidate;
  } catch {
    // JSON 解析失败或 localStorage 抛出
    return DEFAULT_THRESHOLDS;
  }
}

/**
 * 保存阈值配置
 * 1. 校验通过 → localStorage + 内存
 * 2. localStorage 不可用 → 仅内存
 * 3. 校验失败 → 静默忽略（保留现有配置）
 */
export function saveThresholdConfig(t: DropZoneThresholds): boolean {
  if (validateThresholds(t) !== null) return false;
  inMemoryStorage = t;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(t));
    }
    return true;
  } catch {
    // localStorage 不可用（隐私模式 / 配额超限）— 仅内存
    return true;
  }
}

/**
 * 重置为 DEFAULT_THRESHOLDS
 * 删除 localStorage 条目 + 清空内存
 */
export function resetThresholdConfig(): DropZoneThresholds {
  inMemoryStorage = null;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // 静默
  }
  return DEFAULT_THRESHOLDS;
}
