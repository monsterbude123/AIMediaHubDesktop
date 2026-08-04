// src/shared/errors/__tests__/codes.test.ts
// 回归测试 — AppConfig 错误码常量与 makeConfigError 工具。
//
// 下游 catch path 用正则 /E_CONFIG_<X>/ 匹配这些常量字符串，
// 任何重命名/拼写改动都会让 store/UI 的错误显示静默失效。

import { describe, it, expect } from 'vitest';
import * as codes from '../codes';

describe('error codes — 常量值锁定', () => {
  it('所有错误码遵循 E_CONFIG_<SCOPE>_<REASON> 模式', () => {
    const keys = Object.keys(codes).filter((k) => k !== 'makeConfigError');
    for (const k of keys) {
      const v = (codes as Record<string, string>)[k];
      expect(v, `${k} should match pattern`).toMatch(/^E_CONFIG_[A-Z_]+$/);
    }
  });

  it('所有错误码唯一（无重复定义）', () => {
    const values = Object.entries(codes)
      .filter(([k]) => k !== 'makeConfigError')
      .map(([, v]) => v);
    const set = new Set(values);
    expect(set.size).toBe(values.length);
  });

  it('关键错误码字面值锁定（防 rename）', () => {
    expect(codes.E_CONFIG_SETTING_ID_INVALID).toBe('E_CONFIG_SETTING_ID_INVALID');
    expect(codes.E_CONFIG_THEME_INVALID).toBe('E_CONFIG_THEME_INVALID');
    expect(codes.E_CONFIG_BOOLEAN_INVALID).toBe('E_CONFIG_BOOLEAN_INVALID');
    expect(codes.E_CONFIG_SIDEBAR_WIDTH_OUT_OF_RANGE).toBe(
      'E_CONFIG_SIDEBAR_WIDTH_OUT_OF_RANGE',
    );
    expect(codes.E_CONFIG_BOTTOM_PANEL_HEIGHT_OUT_OF_RANGE).toBe(
      'E_CONFIG_BOTTOM_PANEL_HEIGHT_OUT_OF_RANGE',
    );
    expect(codes.E_CONFIG_MOBILE_BREAKPOINT_OUT_OF_RANGE).toBe(
      'E_CONFIG_MOBILE_BREAKPOINT_OUT_OF_RANGE',
    );
    expect(codes.E_CONFIG_FONT_SIZE_OUT_OF_RANGE).toBe(
      'E_CONFIG_FONT_SIZE_OUT_OF_RANGE',
    );
    expect(codes.E_CONFIG_MODULE_NOT_REGISTERED).toBe(
      'E_CONFIG_MODULE_NOT_REGISTERED',
    );
    expect(codes.E_CONFIG_MODULE_DUPLICATE).toBe('E_CONFIG_MODULE_DUPLICATE');
    expect(codes.E_CONFIG_CATEGORY_INVALID).toBe('E_CONFIG_CATEGORY_INVALID');
    expect(codes.E_CONFIG_CONTROL_INVALID).toBe('E_CONFIG_CONTROL_INVALID');
  });
});

describe('makeConfigError', () => {
  it('拼装 "<code>: <message>" 格式', () => {
    const e = codes.makeConfigError(
      codes.E_CONFIG_THEME_INVALID,
      'theme must be one of light|dark|system',
    );
    expect(e).toBeInstanceOf(Error);
    expect(e.message).toBe(
      'E_CONFIG_THEME_INVALID: theme must be one of light|dark|system',
    );
  });

  it('与下游正则 /E_CONFIG_xxx/ 匹配（锁定抛错路径）', () => {
    const e = codes.makeConfigError(
      codes.E_CONFIG_SETTING_ID_INVALID,
      'key must match category.subkey',
    );
    expect(e.message).toMatch(/E_CONFIG_SETTING_ID_INVALID/);
  });

  it('message 为空时仍以 ": " 结尾（保持下游 split 安全）', () => {
    const e = codes.makeConfigError(codes.E_CONFIG_BOOLEAN_INVALID, '');
    expect(e.message).toBe('E_CONFIG_BOOLEAN_INVALID: ');
  });
});