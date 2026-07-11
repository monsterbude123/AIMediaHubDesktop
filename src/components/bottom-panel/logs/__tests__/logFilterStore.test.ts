// src/components/bottom-panel/logs/__tests__/logFilterStore.test.ts
// 12-bottom-panel-logs: logFilterStore 单元测试
// T3.1 [TDD] — 验证 Zustand store 的 actions 行为

import { describe, it, expect, beforeEach } from 'vitest';
import { useLogFilterStore } from '../logFilterStore';

const initialState = {
  level: 'all' as const,
  sources: [] as Array<'axum' | 'scanner' | 'db' | 'asset' | 'plugin' | 'aigc' | 'http' | 'diagnostic' | 'sse' | 'workbench'>,
  text: '',
  autoScroll: true,
};

describe('useLogFilterStore', () => {
  beforeEach(() => {
    useLogFilterStore.setState(initialState);
  });

  it('默认 level 为 all', () => {
    expect(useLogFilterStore.getState().level).toBe('all');
  });

  it('默认 sources 为空数组', () => {
    expect(useLogFilterStore.getState().sources).toEqual([]);
  });

  it('默认 text 为空字符串', () => {
    expect(useLogFilterStore.getState().text).toBe('');
  });

  it('默认 autoScroll 为 true', () => {
    expect(useLogFilterStore.getState().autoScroll).toBe(true);
  });

  it('setLevel 正确更新级别', () => {
    useLogFilterStore.getState().setLevel('error');
    expect(useLogFilterStore.getState().level).toBe('error');
  });

  it('toggleSource 第一次添加 source', () => {
    useLogFilterStore.getState().toggleSource('axum');
    expect(useLogFilterStore.getState().sources).toEqual(['axum']);
  });

  it('toggleSource 第二次切换为移除', () => {
    useLogFilterStore.getState().toggleSource('axum');
    useLogFilterStore.getState().toggleSource('axum');
    expect(useLogFilterStore.getState().sources).toEqual([]);
  });

  it('toggleSource 支持多 source 共存', () => {
    useLogFilterStore.getState().toggleSource('axum');
    useLogFilterStore.getState().toggleSource('scanner');
    expect(useLogFilterStore.getState().sources).toEqual(['axum', 'scanner']);
  });

  it('setSources 批量替换', () => {
    useLogFilterStore.getState().setSources(['db', 'http']);
    expect(useLogFilterStore.getState().sources).toEqual(['db', 'http']);
  });

  it('setText 正确更新关键字', () => {
    useLogFilterStore.getState().setText('connection');
    expect(useLogFilterStore.getState().text).toBe('connection');
  });

  it('toggleAutoScroll 切换状态', () => {
    expect(useLogFilterStore.getState().autoScroll).toBe(true);
    useLogFilterStore.getState().toggleAutoScroll();
    expect(useLogFilterStore.getState().autoScroll).toBe(false);
    useLogFilterStore.getState().toggleAutoScroll();
    expect(useLogFilterStore.getState().autoScroll).toBe(true);
  });

  it('setAutoScroll 直接设置', () => {
    useLogFilterStore.getState().setAutoScroll(false);
    expect(useLogFilterStore.getState().autoScroll).toBe(false);
  });

  it('reset 恢复默认状态', () => {
    useLogFilterStore.getState().setLevel('warn');
    useLogFilterStore.getState().toggleSource('axum');
    useLogFilterStore.getState().setText('test');
    useLogFilterStore.getState().setAutoScroll(false);

    useLogFilterStore.getState().reset();

    const state = useLogFilterStore.getState();
    expect(state.level).toBe('all');
    expect(state.sources).toEqual([]);
    expect(state.text).toBe('');
    expect(state.autoScroll).toBe(true);
  });
});
