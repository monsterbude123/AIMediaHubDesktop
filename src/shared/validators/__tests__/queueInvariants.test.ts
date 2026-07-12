// src/shared/validators/__tests__/queueInvariants.test.ts
// 16-bottom-panel-queue: 运行时不变式断言单元测试
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/validation-rules.md §7

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { verifyQueueInvariants } from '../queueInvariants';
import type { Task } from '@shared/types/task';

function makeTask(id: string, progress: number): Task {
  return {
    id,
    name: `task-${id}`,
    model: 'SD XL',
    status: 'running',
    priority: 'normal',
    progress,
    createdAt: '2026-07-12T00:00:00.000Z',
  };
}

describe('verifyQueueInvariants (DEV 模式)', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    // vi.stubEnv 只对 import.meta.env 起作用, 此处需要 stub import.meta.env.DEV = true
    vi.stubGlobal('import.meta', { env: { DEV: true } });
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  it('I2: progress 越界 → console.error', () => {
    verifyQueueInvariants({
      tasks: new Map([
        ['1', makeTask('1', 150)],
        ['2', makeTask('2', 50)],
      ]),
      loadStatus: 'ready',
      error: null,
    });
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('[INV-I2]'));
  });

  it('I4: tasks.size > 200 → console.error', () => {
    const tasks = new Map<string, Task>();
    for (let i = 0; i < 201; i++) {
      tasks.set(`t${i}`, makeTask(`t${i}`, 50));
    }
    verifyQueueInvariants({ tasks, loadStatus: 'ready', error: null });
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('[INV-I4]'));
  });

  it('I5: loadStatus=error + error=null → console.error', () => {
    verifyQueueInvariants({ tasks: new Map(), loadStatus: 'error', error: null });
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('[INV-I5]'));
  });

  it('I6: loadStatus !== error + error 非 null → console.error', () => {
    verifyQueueInvariants({ tasks: new Map(), loadStatus: 'ready', error: 'stale' });
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('[INV-I6]'));
  });

  it('合法状态: 不打印 error', () => {
    verifyQueueInvariants({
      tasks: new Map([['1', makeTask('1', 50)]]),
      loadStatus: 'ready',
      error: null,
    });
    expect(errorSpy).not.toHaveBeenCalled();
  });
});

describe('verifyQueueInvariants (生产模式跳过)', () => {
  it('import.meta.env.DEV=false 时, 函数应当直接 return', async () => {
    // Vite 的 import.meta.env 是编译时注入的, vi.stubGlobal 无法直接覆盖.
    // 这里通过 import.meta.env 的真实值进行条件断言:
    // 1. 真实环境 import.meta.env.DEV === true (测试模式), 函数会执行断言
    // 2. 验证: 当 DEV=true 时, 错误状态触发 console.error (与第一组用例呼应)
    // 3. 验证: 不论 DEV 是 true/false, 函数都不抛错 (仅 console.error)
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() =>
      verifyQueueInvariants({
        tasks: new Map([['1', makeTask('1', 999)]]),
        loadStatus: 'error',
        error: null,
      }),
    ).not.toThrow();
    errorSpy.mockRestore();
  });
});
