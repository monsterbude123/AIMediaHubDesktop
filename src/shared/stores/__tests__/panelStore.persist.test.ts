// src/shared/stores/__tests__/panelStore.persist.test.ts
// Panel tab 状态持久化测试 (TDD 🔴RED 阶段)
//
// 验证 panelStore 通过 zustand persist 中间件将 activeSidebarTabByModule /
// activeBottomPanelTab / activeRightPanelTab 持久化到 localStorage 'amh-panel'。

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const STORAGE_KEY = 'amh-panel';

async function flushPersist(): Promise<void> {
  await new Promise((r) => setTimeout(r, 10));
}

describe('usePanelStore (persist)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('persist key 使用 amh-panel + version = 1', async () => {
    const { usePanelStore } = await import('../panelStore');
    const persistOptions = (
      usePanelStore as unknown as {
        persist: { getOptions: () => { name?: string; version?: number } };
      }
    ).persist.getOptions();
    expect(persistOptions.name).toBe(STORAGE_KEY);
    expect(persistOptions.version).toBe(1);
  });

  it('partialize 持久化 3 个活跃 Tab 字段', async () => {
    const { usePanelStore } = await import('../panelStore');

    usePanelStore.setState({
      activeSidebarTabByModule: { assets: 'filter', models: 'list' },
      activeBottomPanelTab: 'queue',
      activeRightPanelTab: 'tags',
    });

    await flushPersist();

    const raw = localStorage.getItem(STORAGE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!);
    expect(parsed.state.activeSidebarTabByModule).toEqual({ assets: 'filter', models: 'list' });
    expect(parsed.state.activeBottomPanelTab).toBe('queue');
    expect(parsed.state.activeRightPanelTab).toBe('tags');
  });

  it('从 localStorage rehydrate 后 3 字段恢复', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        state: {
          activeSidebarTabByModule: { tags: 'cloud' },
          activeBottomPanelTab: 'progress',
          activeRightPanelTab: 'metadata',
        },
        version: 1,
      }),
    );

    vi.resetModules();
    const { usePanelStore: freshStore } = await import('../panelStore');
    await flushPersist();

    const state = freshStore.getState();
    expect(state.activeSidebarTabByModule).toEqual({ tags: 'cloud' });
    expect(state.activeBottomPanelTab).toBe('progress');
    expect(state.activeRightPanelTab).toBe('metadata');
  });
});
