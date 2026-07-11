/**
 * V-DND-PREVIEW-COLOR-01 — SplitPreview 颜色映射契约
 *
 * 对应 domain-models.md §C14.2 / validation-rules.md §C14.4
 * 验证位置：11 个用例
 */

import { describe, it, expect } from 'vitest';
import type { DropZone } from '@/shared/types/workbench';
import {
  computePreviewColor,
  computePreviewRect,
  computePreviewBorderStyle,
  buildSplitPreviewModel,
} from '@/components/layout/SplitPreview';

describe('SplitPreview Color Contract (V-DND-PREVIEW-COLOR-01)', () => {
  describe('color: blue for edge zones', () => {
    const edgeZones: DropZone[] = [
      'left', 'right', 'up', 'down',
      'topLeft', 'topRight', 'bottomLeft', 'bottomRight',
    ];

    edgeZones.forEach((zone) => {
      it(`should return "blue" for zone="${zone}"`, () => {
        expect(computePreviewColor(zone, false)).toBe('blue');
      });
    });
  });

  describe('color: green for center zone', () => {
    it('should return "green" for zone="center"', () => {
      expect(computePreviewColor('center', false)).toBe('green');
    });
  });

  describe('zIndex invariant', () => {
    it('should set SplitPreview.zIndex === 50 (INV-DND-VSC-03)', () => {
      const rect: DOMRect = {
        x: 0, y: 0, width: 800, height: 600,
        left: 0, top: 0, right: 800, bottom: 600,
        toJSON: () => ({}),
      };
      const model = buildSplitPreviewModel(rect, 'center');
      expect(model.zIndex).toBe(50);
    });
  });

  describe('borderStyle: dashed for denied', () => {
    it('should return "dashed" borderStyle when denied=true', () => {
      expect(computePreviewBorderStyle(true)).toBe('dashed');
      expect(computePreviewBorderStyle(false)).toBe('solid');
    });

    it('should return "gray" color when denied=true (overrides other colors)', () => {
      expect(computePreviewColor('center', true)).toBe('gray');
      expect(computePreviewColor('left', true)).toBe('gray');
      expect(computePreviewColor('right', true)).toBe('gray');
    });
  });

  describe('computePreviewRect geometry', () => {
    const rect: DOMRect = {
      x: 0, y: 0, width: 800, height: 600,
      left: 0, top: 0, right: 800, bottom: 600,
      toJSON: () => ({}),
    };

    it('should compute correct rect for left zone (50% width)', () => {
      const result = computePreviewRect(rect, 'left');
      expect(result.width).toBe(400);
      expect(result.height).toBe(600);
      expect(result.left).toBe(0);
    });

    it('should compute correct rect for right zone', () => {
      const result = computePreviewRect(rect, 'right');
      expect(result.left).toBe(400);
      expect(result.width).toBe(400);
    });
  });
});
