// src/shared/stores/__tests__/layoutStore.persist.test.ts
// 布局几何状态持久化测试 (TDD 🔴RED 阶段)
//
// 验证 layoutStore 通过 zustand persist 中间件将几何/折叠状态
// 持久化到 localStorage 'amh-layout'。
//
// 排除字段：
//   - isMobile/isTablet: 响应式断点由视口宽度实时计算，不持久化
//   - actions: zustand persist 默认不持久化函数

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const STORAGE_KEY = 'amh-layout';

async function flushPersist(): Promise<void> {
  await new Promise((r) => setTimeout(r, 10));
}

describe('useLayoutStore (persist)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('persist key 使用 amh-layout + version = 1', async () => {
    const { useLayoutStore } = await import('../layoutStore');
    const persistOptions = (
      useLayoutStore as unknown as {
        persist: { getOptions: () => { name?: string; version?: number } };
      }
    ).persist.getOptions();
    expect(persistOptions.name).toBe(STORAGE_KEY);
    expect(persistOptions.version).toBe(1);
  });

  it('partialize 持久化几何/折叠字段，排除 isMobile/isTablet', async () => {
    const { useLayoutStore } = await import('../layoutStore');

    useLayoutStore.setState({
      sidebarCollapsed: true,
      bottomPanelOpen: false,
      bottomPanelTab: 'logs',
      detailPanelTab: 'tags',
      sidebarWidth: 320,
      rightPanelWidth: 280,
      rightPanelOpen: true,
      bottomPanelHeight: 300,
      // 响应式字段应被 partialize 排除
      isMobile: true,
      isTablet: false,
    });

    await flushPersist();

    const raw = localStorage.getItem(STORAGE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!);
    expect(parsed.state.sidebarCollapsed).toBe(true);
    expect(parsed.state.bottomPanelOpen).toBe(false);
    expect(parsed.state.bottomPanelTab).toBe('logs');
    expect(parsed.state.detailPanelTab).toBe('tags');
    expect(parsed.state.sidebarWidth).toBe(320);
    expect(parsed.state.rightPanelWidth).toBe(280);
    expect(parsed.state.rightPanelOpen).toBe(true);
    expect(parsed.state.bottomPanelHeight).toBe(300);
    // 响应式字段不写入
    expect(parsed.state.isMobile).toBeUndefined();
    expect(parsed.state.isTablet).toBeUndefined();
  });

  it('从 localStorage rehydrate 后几何字段恢复，响应式字段保持默认 false', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        state: {
          sidebarCollapsed: true,
          bottomPanelOpen: false,
          bottomPanelTab: 'output',
          detailPanelTab: 'ai_meta',
          sidebarWidth: 380,
          rightPanelWidth: 400,
          rightPanelOpen: true,
          bottomPanelHeight: 250,
        },
        version: 1,
      }),
    );

    vi.resetModules();
    const { useLayoutStore: freshStore } = await import('../layoutStore');
    await flushPersist();

    const state = freshStore.getState();
    expect(state.sidebarCollapsed).toBe(true);
    expect(state.bottomPanelOpen).toBe(false);
    expect(state.bottomPanelTab).toBe('output');
    expect(state.detailPanelTab).toBe('ai_meta');
    expect(state.sidebarWidth).toBe(380);
    expect(state.rightPanelWidth).toBe(400);
    expect(state.rightPanelOpen).toBe(true);
    expect(state.bottomPanelHeight).toBe(250);
    // 响应式字段保持初始默认（不应被持久化值覆盖）
    expect(state.isMobile).toBe(false);
    expect(state.isTablet).toBe(false);
  });
});
