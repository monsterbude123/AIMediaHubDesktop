/**
 * V-DND-THRESH-02 — DropZoneThresholds 配置持久化契约
 *
 * 对应 domain-models.md §C14.4 / validation-rules.md §C14.2
 * 验证位置：5 个用例
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { DEFAULT_THRESHOLDS, type DropZoneThresholds } from '@/shared/types/workbench';
import {
  loadThresholdConfig,
  saveThresholdConfig,
  resetThresholdConfig,
} from '@/shared/config/dndThresholds';

describe('DnD Thresholds Config Contract (V-DND-THRESH-02)', () => {
  beforeEach(() => {
    // 每个 test 前清空 localStorage
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    // 重置
    resetThresholdConfig();
  });

  describe('loadThresholdConfig', () => {
    it('should return DEFAULT_THRESHOLDS when localStorage has no entry', () => {
      const config = loadThresholdConfig();
      expect(config).toEqual(DEFAULT_THRESHOLDS);
    });

    it('should return DEFAULT_THRESHOLDS when localStorage JSON is malformed', () => {
      localStorage.setItem('amh.dnd.thresholds', '{invalid json,,,');
      const config = loadThresholdConfig();
      expect(config).toEqual(DEFAULT_THRESHOLDS);
    });
  });

  describe('saveThresholdConfig', () => {
    it('should persist custom thresholds to localStorage["amh.dnd.thresholds"]', () => {
      const custom: DropZoneThresholds = {
        colLeft: 0.3,
        colRight: 0.7,
        rowTop: 0.3,
        rowBottom: 0.7,
      };
      saveThresholdConfig(custom);
      const raw = localStorage.getItem('amh.dnd.thresholds');
      expect(raw).not.toBeNull();
      const parsed = JSON.parse(raw!);
      expect(parsed.colLeft).toBe(0.3);
      expect(parsed.colRight).toBe(0.7);
    });

    it('should fall back to in-memory storage when localStorage is unavailable', () => {
      // Mock localStorage.setItem to throw
      const originalSetItem = localStorage.setItem;
      localStorage.setItem = () => {
        throw new Error('localStorage unavailable');
      };

      const custom: DropZoneThresholds = {
        colLeft: 0.2,
        colRight: 0.8,
        rowTop: 0.2,
        rowBottom: 0.8,
      };
      // Should not throw
      const result = saveThresholdConfig(custom);
      expect(result).toBe(true);

      // Restore
      localStorage.setItem = originalSetItem;
    });
  });

  describe('resetThresholdConfig', () => {
    it('should remove localStorage entry and return DEFAULT_THRESHOLDS', () => {
      // 先存一个自定义配置
      saveThresholdConfig({
        colLeft: 0.1,
        colRight: 0.9,
        rowTop: 0.1,
        rowBottom: 0.9,
      });
      expect(localStorage.getItem('amh.dnd.thresholds')).not.toBeNull();

      // 重置
      const reset = resetThresholdConfig();
      expect(reset).toEqual(DEFAULT_THRESHOLDS);
      expect(localStorage.getItem('amh.dnd.thresholds')).toBeNull();
    });
  });
});
