// src/shared/stores/__tests__/layoutStore.persist.test.ts
// layoutStore 持久化测试 — 对齐 contracts/store-contracts.md §1
//
// persist 字段: sidebarExpanded/bottomPanelExpanded/rightPanelVisible/sidebarWidth/rightPanelWidth/bottomPanelHeight/activeModuleId
// 排除字段: breakpoint（响应式计算，不持久化）/ actions（函数不持久化）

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

  it('persist key 使用 amh-layout + version = 3', async () => {
    const { useLayoutStore } = await import('../layoutStore');
    const persistOptions = (
      useLayoutStore as unknown as {
        persist: { getOptions: () => { name?: string; version?: number } };
      }
    ).persist.getOptions();
    expect(persistOptions.name).toBe(STORAGE_KEY);
    expect(persistOptions.version).toBe(3);
  });

  it('partialize 持久化几何/展开字段，排除 breakpoint', async () => {
    const { useLayoutStore } = await import('../layoutStore');

    useLayoutStore.setState({
      sidebarExpanded: false,
      bottomPanelExpanded: true,
      rightPanelVisible: true,
      sidebarWidth: 320,
      rightPanelWidth: 280,
      bottomPanelHeight: 300,
      activeModuleId: 'assets',
      breakpoint: 'mobile',
      commandPaletteOpen: true,
    });

    await flushPersist();

    const raw = localStorage.getItem(STORAGE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!);
    expect(parsed.state.sidebarExpanded).toBe(false);
    expect(parsed.state.bottomPanelExpanded).toBe(true);
    expect(parsed.state.rightPanelVisible).toBe(true);
    expect(parsed.state.sidebarWidth).toBe(320);
    expect(parsed.state.rightPanelWidth).toBe(280);
    expect(parsed.state.bottomPanelHeight).toBe(300);
    expect(parsed.state.activeModuleId).toBe('assets');
    // breakpoint 不写入
    expect(parsed.state.breakpoint).toBeUndefined();
  });

  it('从 v3 localStorage rehydrate 后几何字段恢复', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        state: {
          sidebarExpanded: false,
          bottomPanelExpanded: true,
          rightPanelVisible: true,
          sidebarWidth: 380,
          rightPanelWidth: 400,
          bottomPanelHeight: 250,
          activeModuleId: 'diagnostic',
        },
        version: 3,
      }),
    );

    vi.resetModules();
    const { useLayoutStore: freshStore } = await import('../layoutStore');
    await flushPersist();

    const state = freshStore.getState();
    expect(state.sidebarExpanded).toBe(false);
    expect(state.bottomPanelExpanded).toBe(true);
    expect(state.rightPanelVisible).toBe(true);
    expect(state.sidebarWidth).toBe(380);
    expect(state.rightPanelWidth).toBe(400);
    expect(state.bottomPanelHeight).toBe(250);
    expect(state.activeModuleId).toBe('diagnostic');
    // breakpoint 保持初始默认，不被持久化值覆盖
    expect(state.breakpoint).toBe('desktop');
  });
});
