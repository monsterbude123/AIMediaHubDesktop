// src/shared/utils/__tests__/dropZone.test.ts
// T25 — dropZone 单元测试 (≥5 tests)

import { describe, it, expect } from 'vitest';
import { computeDropZone, normalizeZone } from '../dropZone';

// 模拟一个 900×600 的 DOMRect
const makeRect = (w = 900, h = 600): DOMRect => ({
  x: 0, y: 0, width: w, height: h,
  left: 0, top: 0, right: w, bottom: h,
  toJSON: () => ({}),
});

describe('computeDropZone', () => {
  it('鼠标在中心区域返回 center', () => {
    const rect = makeRect();
    // 中心点 (450, 300)
    const result = computeDropZone(450, 300, rect);
    expect(result.zone).toBe('center');
    expect(result.denied).toBe(false);
  });

  it('鼠标在左侧返回 left', () => {
    const rect = makeRect();
    // 左侧区域
    const result = computeDropZone(100, 300, rect);
    expect(result.zone).toBe('left');
    expect(result.denied).toBe(false);
  });

  it('鼠标在右侧返回 right', () => {
    const rect = makeRect();
    const result = computeDropZone(800, 300, rect);
    expect(result.zone).toBe('right');
    expect(result.denied).toBe(false);
  });

  it('鼠标在上方返回 up', () => {
    const rect = makeRect();
    const result = computeDropZone(450, 50, rect);
    expect(result.zone).toBe('up');
    expect(result.denied).toBe(false);
  });

  it('鼠标在下方返回 down', () => {
    const rect = makeRect();
    const result = computeDropZone(450, 550, rect);
    expect(result.zone).toBe('down');
    expect(result.denied).toBe(false);
  });

  it('宽度 < 600 时水平分屏返回 denied: true', () => {
    const rect = makeRect(400, 600);
    const result = computeDropZone(50, 300, rect);
    expect(result.zone).toBe('left');
    expect(result.denied).toBe(true);
  });

  it('高度 < 400 时垂直分屏返回 denied: true', () => {
    const rect = makeRect(900, 250);
    const result = computeDropZone(450, 50, rect);
    expect(result.zone).toBe('up');
    expect(result.denied).toBe(true);
  });
});

describe('normalizeZone', () => {
  it('center 保持不变', () => {
    expect(normalizeZone('center')).toBe('center');
  });

  it('left/right/up/down 保持不变', () => {
    expect(normalizeZone('left')).toBe('left');
    expect(normalizeZone('right')).toBe('right');
    expect(normalizeZone('up')).toBe('up');
    expect(normalizeZone('down')).toBe('down');
  });

  it('四角映射到主边', () => {
    expect(normalizeZone('topLeft')).toBe('up');
    expect(normalizeZone('topRight')).toBe('up');
    expect(normalizeZone('bottomLeft')).toBe('down');
    expect(normalizeZone('bottomRight')).toBe('down');
  });
});
