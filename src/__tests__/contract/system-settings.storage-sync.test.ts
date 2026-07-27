// ── 00-04-system-settings: Event Contract Tests — 跨标签页同步 ──
// Authority: docs/specs/changes/00-04-system-settings/contracts/event-contracts.md
// Coverage: storage event 4 边界处理
// Test type: Unit test (mock StorageEvent + localStorage)
// ponytail: jsdom environment
// | 添加日期: 2026-07-24

import { describe, it, expect, beforeEach, vi } from 'vitest';

// ============================================================================
// Types — 来自 contracts/event-contracts.md §2.2
// ============================================================================

interface SettingsBroadcastPayload {
  changedKey: string;
  newValue: string;
  operation: 'set' | 'delete';
  timestamp: string;
}

// ============================================================================
// Storage Sync Handler (stub — 待 implementer 实现)
// ============================================================================

function createSettingsSyncHandler(
  onConfigChanged: (changedKey: string) => void
): { setup: () => void; cleanup: () => void } {
  const handler = (event: StorageEvent) => {
    // 边界 1: 非 settings 域 → 忽略
    if (event.key !== 'settings:broadcast') return;

    // 边界 2: null → 忽略
    if (event.newValue === null) return;

    // 边界 3: 非法 JSON → 静默忽略
    let payload: SettingsBroadcastPayload;
    try {
      payload = JSON.parse(event.newValue);
    } catch {
      console.warn('[settings:sync] invalid JSON in storage event, ignored');
      return;
    }

    // 边界 4: payload 结构校验
    if (!payload.changedKey || !payload.timestamp) {
      console.warn('[settings:sync] incomplete payload, ignored');
      return;
    }

    onConfigChanged(payload.changedKey);
  };

  return {
    setup: () => window.addEventListener('storage', handler),
    cleanup: () => window.removeEventListener('storage', handler),
  };
}

// ============================================================================
// Helpers
// ============================================================================

function createStorageEvent(overrides: Partial<StorageEventInit> = {}): StorageEvent {
  return new StorageEvent('storage', {
    key: 'settings:broadcast',
    newValue: JSON.stringify({
      changedKey: 'ui.theme',
      newValue: '"dark"',
      operation: 'set' as const,
      timestamp: '2026-07-24T08:01:00.123Z',
    }),
    oldValue: null,
    storageArea: localStorage,
    url: 'http://localhost:5173/',
    ...overrides,
  });
}

// ============================================================================
// Tests
// ============================================================================

describe('跨标签页同步: storage event 处理器', () => {
  let onConfigChanged: ReturnType<typeof vi.fn>;
  let handler: ReturnType<typeof createSettingsSyncHandler>;

  beforeEach(() => {
    onConfigChanged = vi.fn();
    handler = createSettingsSyncHandler(onConfigChanged);
  });

  // ── 边界 1: 正常同步 ──

  it('正常: 合法 payload → 触发 onConfigChanged', () => {
    handler.setup();
    window.dispatchEvent(createStorageEvent());
    expect(onConfigChanged).toHaveBeenCalledTimes(1);
    expect(onConfigChanged).toHaveBeenCalledWith('ui.theme');
    handler.cleanup();
  });

  it('正常: 操作类型 "delete" → 仍触发回调', () => {
    handler.setup();
    const event = createStorageEvent({
      newValue: JSON.stringify({
        changedKey: 'temp.key',
        newValue: '',
        operation: 'delete',
        timestamp: '2026-07-24T08:01:00.123Z',
      }),
    });
    window.dispatchEvent(event);
    expect(onConfigChanged).toHaveBeenCalledWith('temp.key');
    handler.cleanup();
  });

  // ── 边界 2: null 忽略 ──

  it('忽略: event.key 为 null → 不触发回调', () => {
    handler.setup();
    window.dispatchEvent(createStorageEvent({ key: null }));
    expect(onConfigChanged).not.toHaveBeenCalled();
    handler.cleanup();
  });

  it('忽略: event.newValue 为 null → 不触发回调', () => {
    handler.setup();
    window.dispatchEvent(createStorageEvent({ newValue: null }));
    expect(onConfigChanged).not.toHaveBeenCalled();
    handler.cleanup();
  });

  // ── 边界 3: 非法 JSON ──

  it('忽略: 非法 JSON newValue → 不触发回调 + console.warn', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    handler.setup();
    window.dispatchEvent(createStorageEvent({ newValue: '{invalid' }));
    expect(onConfigChanged).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalledWith('[settings:sync] invalid JSON in storage event, ignored');
    handler.cleanup();
    warnSpy.mockRestore();
  });

  // ── 边界 4: key 不匹配 ──

  it('忽略: 非 settings:broadcast 的 key → 不触发回调', () => {
    handler.setup();
    window.dispatchEvent(createStorageEvent({ key: 'other-key' }));
    expect(onConfigChanged).not.toHaveBeenCalled();
    handler.cleanup();
  });

  // ── 边界 4: payload 结构校验 ──

  it('忽略: 缺少 changedKey 字段 → 不触发回调', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    handler.setup();
    window.dispatchEvent(createStorageEvent({
      newValue: JSON.stringify({ timestamp: '2026-07-24T08:01:00Z' }),
    }));
    expect(onConfigChanged).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalledWith('[settings:sync] incomplete payload, ignored');
    handler.cleanup();
    warnSpy.mockRestore();
  });

  it('忽略: 缺少 timestamp 字段 → 不触发回调', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    handler.setup();
    window.dispatchEvent(createStorageEvent({
      newValue: JSON.stringify({ changedKey: 'ui.theme' }),
    }));
    expect(onConfigChanged).not.toHaveBeenCalled();
    handler.cleanup();
    warnSpy.mockRestore();
  });

  // ── 清理 ──

  it('cleanup 后不再响应 storage 事件', () => {
    handler.setup();
    handler.cleanup();
    window.dispatchEvent(createStorageEvent());
    expect(onConfigChanged).not.toHaveBeenCalled();
  });

  // ── 边界场景矩阵覆盖 ──

  it.each([
    ['正常修改', 'settings:broadcast', JSON.stringify({ changedKey: 'k', newValue: '"v"', operation: 'set', timestamp: '2026-07-24T08:00:00Z' }), true],
    ['localStorage 清理', null, null, false],
    ['非法 JSON', 'settings:broadcast', '{invalid', false],
    ['非 settings 域', 'other-key', '{}', false],
    ['payload 字段缺失', 'settings:broadcast', '{}', false],
  ])('场景矩阵: %s → %s', (_scenario, key, newValue, shouldTrigger) => {
    handler.setup();
    window.dispatchEvent(createStorageEvent({ key, newValue }));
    if (shouldTrigger) {
      expect(onConfigChanged).toHaveBeenCalledTimes(1);
    } else {
      expect(onConfigChanged).not.toHaveBeenCalled();
    }
    handler.cleanup();
  });
});
