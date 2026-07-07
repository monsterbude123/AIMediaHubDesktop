/**
 * 契约测试: EventBus
 *
 * 对应 frontend-contracts.md §3 + contract-test-skeleton.md §3.3
 */
import { describe, it, expect, vi } from 'vitest';
import { eventBus } from '../events';

describe('EventBus — Contract Tests', () => {
  it('on() 订阅事件 → emit() 触发 handler', () => {
    const handler = vi.fn();
    eventBus.on('plugin:enabled', handler);
    eventBus.emit('plugin:enabled', { plugin_id: 'test' });
    expect(handler).toHaveBeenCalledWith({ plugin_id: 'test' });

    // cleanup
    eventBus.off('plugin:enabled', handler);
  });

  it('on() 返回取消函数 → 调用后不再触发', () => {
    const handler = vi.fn();
    const unsub = eventBus.on('plugin:enabled', handler);
    unsub();
    eventBus.emit('plugin:enabled', { plugin_id: 'test' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('off() 取消订阅', () => {
    const handler = vi.fn();
    eventBus.on('plugin:enabled', handler);
    eventBus.off('plugin:enabled', handler);
    eventBus.emit('plugin:enabled', { plugin_id: 'test' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('多次订阅同一 handler → 触发多次', () => {
    const handler = vi.fn();
    eventBus.on('plugin:enabled', handler);
    eventBus.on('plugin:enabled', handler);
    eventBus.emit('plugin:enabled', { plugin_id: 'test' });
    expect(handler).toHaveBeenCalledTimes(2);

    // cleanup
    eventBus.off('plugin:enabled', handler);
  });

  it('一个 handler 抛异常不阻塞其他 handler', () => {
    const badHandler = () => {
      throw new Error('boom');
    };
    const goodHandler = vi.fn();
    eventBus.on('plugin:enabled', badHandler);
    eventBus.on('plugin:enabled', goodHandler);

    expect(() =>
      eventBus.emit('plugin:enabled', { plugin_id: 'test' }),
    ).not.toThrow();
    expect(goodHandler).toHaveBeenCalled();

    // cleanup
    eventBus.off('plugin:enabled', badHandler);
    eventBus.off('plugin:enabled', goodHandler);
  });

  it('不同事件类型隔离', () => {
    const enabledHandler = vi.fn();
    const disabledHandler = vi.fn();
    eventBus.on('plugin:enabled', enabledHandler);
    eventBus.on('plugin:disabled', disabledHandler);

    eventBus.emit('plugin:enabled', { plugin_id: 'test' });
    expect(enabledHandler).toHaveBeenCalled();
    expect(disabledHandler).not.toHaveBeenCalled();

    // cleanup
    eventBus.off('plugin:enabled', enabledHandler);
    eventBus.off('plugin:disabled', disabledHandler);
  });
});
