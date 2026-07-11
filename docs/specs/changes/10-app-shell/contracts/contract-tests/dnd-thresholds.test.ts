/**
 * V-DND-THRESH-01 — DropZoneThresholds 阈值范围 + 单调性约束
 *
 * 对应 domain-models.md §C14.4 / validation-rules.md §C14.1
 * 验证位置：9 个用例
 */

import { describe, it, expect } from 'vitest';
import { DEFAULT_THRESHOLDS, type DropZoneThresholds } from '@/shared/types/workbench';
import { computeDropZone, validateThresholds } from '@/shared/utils/dropZone';

describe('DnD Thresholds Contract (V-DND-THRESH-01)', () => {
  describe('DEFAULT_THRESHOLDS invariants', () => {
    it('should have colLeft === 0.25 and colRight === 0.75', () => {
      expect(DEFAULT_THRESHOLDS.colLeft).toBe(0.25);
      expect(DEFAULT_THRESHOLDS.colRight).toBe(0.75);
    });

    it('should have rowTop === 0.25 and rowBottom === 0.75', () => {
      expect(DEFAULT_THRESHOLDS.rowTop).toBe(0.25);
      expect(DEFAULT_THRESHOLDS.rowBottom).toBe(0.75);
    });

    it('should satisfy monotonic ordering: colLeft < colRight', () => {
      expect(DEFAULT_THRESHOLDS.colLeft).toBeLessThan(DEFAULT_THRESHOLDS.colRight);
    });

    it('should satisfy monotonic ordering: rowTop < rowBottom', () => {
      expect(DEFAULT_THRESHOLDS.rowTop).toBeLessThan(DEFAULT_THRESHOLDS.rowBottom);
    });
  });

  describe('computeDropZone zone detection', () => {
    const makeRect = (w = 800, h = 600): DOMRect => ({
      x: 0,
      y: 0,
      width: w,
      height: h,
      left: 0,
      top: 0,
      right: w,
      bottom: h,
      toJSON: () => ({}),
    });

    it('should return "center" zone for cursor at (0.5*w, 0.5*h)', () => {
      const rect = makeRect();
      const result = computeDropZone(0.5 * 800, 0.5 * 600, rect);
      expect(result.zone).toBe('center');
      expect(result.denied).toBe(false);
    });

    it('should return "left" zone for cursor.x < colLeft * width', () => {
      const rect = makeRect();
      // colLeft * width = 0.25 * 800 = 200
      const result = computeDropZone(100, 0.5 * 600, rect);
      expect(result.zone).toBe('left');
    });

    it('should return "right" zone for cursor.x > colRight * width', () => {
      const rect = makeRect();
      // colRight * width = 0.75 * 800 = 600
      const result = computeDropZone(700, 0.5 * 600, rect);
      expect(result.zone).toBe('right');
    });

    it('should return "up" zone for cursor.y < rowTop * height', () => {
      const rect = makeRect();
      // rowTop * height = 0.25 * 600 = 150
      const result = computeDropZone(0.5 * 800, 100, rect);
      expect(result.zone).toBe('up');
    });

    it('should return "down" zone for cursor.y > rowBottom * height', () => {
      const rect = makeRect();
      // rowBottom * height = 0.75 * 600 = 450
      const result = computeDropZone(0.5 * 800, 500, rect);
      expect(result.zone).toBe('down');
    });

    it('should accept custom thresholds and use them for zone detection', () => {
      const rect = makeRect();
      // 显式传 0.33/0.66 阈值（向后兼容 C13）
      const customThresholds: DropZoneThresholds = {
        colLeft: 0.33,
        colRight: 0.66,
        rowTop: 0.33,
        rowBottom: 0.66,
      };
      // 0.5 * 800 = 400 → 在 0.33*800=264 和 0.66*800=528 之间 → center
      const result = computeDropZone(400, 300, rect, undefined, customThresholds);
      expect(result.zone).toBe('center');
    });

    it('should reject invalid thresholds via validateThresholds', () => {
      const invalid: DropZoneThresholds = {
        colLeft: 0.8,
        colRight: 0.2, // colLeft > colRight → 无效
        rowTop: 0.25,
        rowBottom: 0.75,
      };
      expect(validateThresholds(invalid)).not.toBeNull();
    });
  });
});
