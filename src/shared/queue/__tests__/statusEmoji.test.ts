// src/shared/queue/__tests__/statusEmoji.test.ts
// 21-queue-platform: 7 状态 emoji + 4 module 视觉
// Authority: docs/specs/changes/21-queue-platform/contracts/domain-models.md §2.3

import { describe, it, expect } from 'vitest';
import {
  STATUS_EMOJI,
  STATUS_COLOR,
  MODULE_EMOJI,
  MODULE_DISPLAY_NAME,
  getStatusEmoji,
  getModuleEmoji,
  getModuleDisplayName,
} from '../statusEmoji';
import type { TaskStatus } from '@shared/types/task';
import type { TaskKind } from '../types';

describe('STATUS_EMOJI 7 状态', () => {
  it('7 状态全覆盖', () => {
    const expected: TaskStatus[] = ['pending', 'running', 'paused', 'completed', 'failed', 'cancelled', 'cancelling'];
    for (const s of expected) {
      expect(STATUS_EMOJI[s]).toBeDefined();
      expect(STATUS_EMOJI[s].length).toBeGreaterThan(0);
    }
  });

  it('cancelling emoji = ⟳（21 新增边界态）', () => {
    expect(STATUS_EMOJI.cancelling).toBe('⟳');
  });

  it('getStatusEmoji 工具函数', () => {
    expect(getStatusEmoji('running')).toBe('🔄');
    expect(getStatusEmoji('completed')).toBe('✅');
  });
});

describe('STATUS_COLOR 7 状态颜色', () => {
  it('使用 Tailwind token', () => {
    for (const s of Object.keys(STATUS_COLOR) as TaskStatus[]) {
      expect(STATUS_COLOR[s]).toMatch(/^text-/);
    }
  });

  it('cancelling 含 animate-spin', () => {
    expect(STATUS_COLOR.cancelling).toContain('animate-spin');
  });
});

describe('MODULE_EMOJI / MODULE_DISPLAY_NAME 4 module', () => {
  it('4 module emoji', () => {
    const expected: TaskKind[] = ['task', 'model', 'asset', 'diagnostic'];
    for (const k of expected) {
      expect(MODULE_EMOJI[k]).toBeDefined();
    }
  });

  it('4 module 显示名（非空）', () => {
    expect(MODULE_DISPLAY_NAME.task).toBe('任务');
    expect(MODULE_DISPLAY_NAME.model).toBe('模型');
    expect(MODULE_DISPLAY_NAME.asset).toBe('资产');
    expect(MODULE_DISPLAY_NAME.diagnostic).toBe('诊断');
  });

  it('getModuleEmoji / getModuleDisplayName 工具', () => {
    expect(getModuleEmoji('task')).toBe('📋');
    expect(getModuleDisplayName('model')).toBe('模型');
  });
});
