// src/utils/diagnostic-validation.ts
// 15-bottom-panel-problems: 客户端校验工具
// Authority: docs/specs/changes/15-bottom-panel-problems/contracts/validation-rules.md §1.1.1

import type { IssueLevel, IssueSource } from '@/types/diagnostic';

const VALID_LEVELS: ReadonlyArray<IssueLevel> = ['error', 'warning', 'info'];
const VALID_SOURCES: ReadonlyArray<IssueSource> = [
  'api',
  'react',
  'scanner',
  'plugin',
  'manual',
  'unhandledrejection',
];
const ISO_8601_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const LIMIT_MIN = 1;
const LIMIT_MAX = 1000;

/** INV-VR-LEVEL-01: level 白名单校验 */
export function isValidIssueLevel(v: unknown): v is IssueLevel {
  return typeof v === 'string' && (VALID_LEVELS as readonly string[]).includes(v);
}

/** INV-VR-SOURCE-01: source 白名单校验 */
export function isValidIssueSource(v: unknown): v is IssueSource {
  return typeof v === 'string' && (VALID_SOURCES as readonly string[]).includes(v);
}

/** parseBooleanStrict: 严格 true/false 解析 */
export function parseBooleanStrict(v: string | null): boolean | null {
  if (v === 'true') return true;
  if (v === 'false') return false;
  return null;
}

/** INV-VR-ISO-01: ISO 8601 格式校验 */
export function isValidISODate(v: unknown): v is string {
  return typeof v === 'string' && ISO_8601_REGEX.test(v) && !isNaN(Date.parse(v));
}

/** INV-VR-LIMIT-01: limit 永远 clamp 到 [1, 1000]，非法值 fallback 100 */
export function clampLimit(v: unknown): number {
  const n = typeof v === 'string' ? parseInt(v, 10) : typeof v === 'number' ? v : NaN;
  if (isNaN(n)) return 100;
  return Math.max(LIMIT_MIN, Math.min(LIMIT_MAX, n));
}

export const VALIDATION_LIMITS = {
  LIMIT_MIN,
  LIMIT_MAX,
} as const;

export { VALID_LEVELS, VALID_SOURCES };
