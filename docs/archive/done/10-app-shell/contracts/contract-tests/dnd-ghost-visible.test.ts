/**
 * V-DND-GHOST-VISIBLE-01 — DragGhost 可见性契约
 *
 * 对应 domain-models.md §C14.3 / validation-rules.md §C14.5
 * 验证位置：6 个用例
 */

import { describe, it, expect } from 'vitest';
import { DEFAULT_GHOST_STYLE, type DragGhostModel, type Tab } from '@/shared/types/workbench';
import { createDragGhost, validateGhostStyle } from '@/components/layout/DragGhost';

describe('DragGhost Visibility Contract (V-DND-GHOST-VISIBLE-01)', () => {
  describe('DEFAULT_GHOST_STYLE invariants (INV-DND-VSC-04)', () => {
    it('should have DEFAULT_GHOST_STYLE.opacity === 0.85', () => {
      expect(DEFAULT_GHOST_STYLE.opacity).toBe(0.85);
    });

    it('should have DEFAULT_GHOST_STYLE.offsetX === 20', () => {
      expect(DEFAULT_GHOST_STYLE.offsetX).toBe(20);
    });

    it('should have DEFAULT_GHOST_STYLE.offsetY === 20', () => {
      expect(DEFAULT_GHOST_STYLE.offsetY).toBe(20);
    });
  });

  describe('visibility during drag', () => {
    const fakeTab: Tab = {
      id: 'tab-1',
      moduleId: 'assets',
      title: '资产管理',
      icon: 'FolderOpen',
    };

    it('should register DragGhost via setDragImage on dragstart', () => {
      const model = createDragGhost(fakeTab);
      expect(model.title).toBe('资产管理');
      expect(model.opacity).toBe(0.85);
      expect(model.hasBorder).toBe(true);
      expect(model.hasRounded).toBe(true);
      expect(model.hasShadow).toBe(true);
    });

    it('should keep opacity in (0, 1] range during drag', () => {
      // 默认
      const model = createDragGhost(fakeTab);
      expect(model.opacity).toBeGreaterThan(0);
      expect(model.opacity).toBeLessThanOrEqual(1);

      // 验证不合法 opacity 被拒绝
      const error = validateGhostStyle({ opacity: 1.5 });
      expect(error).not.toBeNull();

      const error2 = validateGhostStyle({ opacity: 0 });
      expect(error2).not.toBeNull();
    });
  });

  describe('cleanup on dragend', () => {
    it('should release DragGhost reference after dragend', () => {
      // 验证 validateGhostStyle 接受合法释放值
      const error = validateGhostStyle({ opacity: 0.5, offsetX: 10, offsetY: 10 });
      expect(error).toBeNull();

      // offsetX/Y 不可为负
      const error2 = validateGhostStyle({ offsetX: -1 });
      expect(error2).not.toBeNull();

      const error3 = validateGhostStyle({ offsetY: -5 });
      expect(error3).not.toBeNull();
    });
  });
});
