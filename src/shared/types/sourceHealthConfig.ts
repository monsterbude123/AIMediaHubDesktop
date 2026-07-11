// src/shared/types/sourceHealthConfig.ts
// 19-source-health-monitor: 源健康度配置字段 + 边界 + 默认值
// 权威源: docs/specs/changes/19-source-health-monitor/contracts/domain-models.md §2

/** 源健康度配置字段（持久化字段） */
export interface SourceHealthConfigFields {
  /** 源活跃度阈值（ms）：超过此时长无新消息视为 idle */
  sourceHealthThresholdMs: number;
  /** 扫描周期（ms）：周期 timer 触发间隔 */
  sourceHealthCheckIntervalMs: number;
  /** 诊断防抖时长（ms）：同一 source 沉寂日志 emit 间隔 */
  sourceHealthDiagCooldownMs: number;
}

/** 默认值（与 domain-models.md §2.2 字面一致） */
export const DEFAULT_SOURCE_HEALTH_CONFIG: SourceHealthConfigFields = {
  sourceHealthThresholdMs: 30000, // 30s
  sourceHealthCheckIntervalMs: 5000, // 5s
  sourceHealthDiagCooldownMs: 60000, // 60s
};

/** 字段边界（与 domain-models.md §2.2 + validation-rules §1 字面一致） */
export const SOURCE_HEALTH_CONFIG_BOUNDS: ReadonlyArray<{
  key: keyof SourceHealthConfigFields;
  min: number;
  max: number;
  step: number;
}> = [
  { key: 'sourceHealthThresholdMs', min: 5000, max: 300000, step: 5000 },
  { key: 'sourceHealthCheckIntervalMs', min: 1000, max: 30000, step: 1000 },
  { key: 'sourceHealthDiagCooldownMs', min: 10000, max: 600000, step: 10000 },
];

/**
 * 校验并修正源健康度配置：clamp 到 [min, max] + 步长圆整
 * 任何字段非法（NaN/负数/超界）→ 整体降级为 DEFAULT（SH-CONFIG-001/002）
 */
export function validateSourceHealthConfig(
  raw: unknown,
): { ok: true; value: SourceHealthConfigFields } | { ok: false; reason: 'invalid' } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, reason: 'invalid' };
  }
  const obj = raw as Record<string, unknown>;

  const result: SourceHealthConfigFields = { ...DEFAULT_SOURCE_HEALTH_CONFIG };
  for (const bound of SOURCE_HEALTH_CONFIG_BOUNDS) {
    const rawValue = obj[bound.key];
    const n = Number(rawValue);
    if (!Number.isFinite(n) || n < bound.min || n > bound.max) {
      // SH-CONFIG-001/002: 越界/NaN/负数 → 降级为 DEFAULT
      if (typeof console !== 'undefined') {
        console.warn(
          `[validateSourceHealthConfig] invalid ${bound.key}: ${String(rawValue)}, fallback to default`,
        );
      }
      return { ok: false, reason: 'invalid' };
    }
    // 步长圆整（向下取最近 step 整数倍）
    result[bound.key] = Math.round(n / bound.step) * bound.step;
  }
  return { ok: true, value: result };
}
