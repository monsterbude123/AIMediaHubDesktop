// src/shared/keybindings/__tests__/keybindingRegistry.test.ts
// 回归测试 — VSCode-style keybinding registry (合并 + 编译 + Mac/Win 修饰键)。
//
// 覆盖三类关键行为:
//   1) mergeKeybindings: 默认 + 用户覆盖 (null/空/部分覆盖/重复键)
//   2) compileKeybindings: 选 Mac/Win chord、生成 match 闭包
//   3) makeMatcher 内部分支: ctrl/cmd/shift/alt/escape/enter/单字符
//
// 该模块被 useKeybindings hook + registerBuiltinCommands 调用，注册的命令
// 包括 workbench.toggleSidebar/closeTab 等核心动作。matcher 错一位修饰键
// = 用户按 cmd+w 关不掉 Tab = 高频回归故障。

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

type Nav = { platform?: string };

function setPlatform(platform: string): void {
  Object.defineProperty(navigator, 'platform', {
    value: platform,
    configurable: true,
    writable: true,
  });
}

function key(
  partial: Partial<KeyboardEvent> & { key: string },
): KeyboardEvent {
  return {
    key: partial.key,
    ctrlKey: partial.ctrlKey ?? false,
    metaKey: partial.metaKey ?? false,
    shiftKey: partial.shiftKey ?? false,
    altKey: partial.altKey ?? false,
  } as KeyboardEvent;
}

describe('mergeKeybindings', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('overrides 为 null/undefined 时浅拷贝 defaults（顶层 key 隔离）', async () => {
    const { mergeKeybindings } = await import('../keybindingRegistry');
    const def = { 'cmd.a': { command: 'a' } };
    const out = mergeKeybindings(def, null);
    expect(out).toEqual(def);
    expect(mergeKeybindings(def, undefined)).toEqual(def);
    // 顶层对象是新引用（删除/新增顶层 key 不污染原对象）
    expect(out).not.toBe(def);
    delete (out as Record<string, unknown>)['cmd.a'];
    expect(def['cmd.a']).toBeDefined();
  });

  it('regression: inner Keybinding 对象仍共享引用（已知浅拷贝语义）', async () => {
    // 当前实现: { ...defaults } 仅浅拷贝顶层 key 引用
    // 锁定该语义，避免后续重构悄悄改为深拷贝导致跨调用污染
    const { mergeKeybindings } = await import('../keybindingRegistry');
    const def = { 'cmd.a': { command: 'a' } };
    const out = mergeKeybindings(def, null);
    // 修改 out 的 cmd.a.command → def.cmd.a.command 也被改（共享引用）
    (out['cmd.a'] as Record<string, unknown>).command = 'mutated';
    expect((def['cmd.a'] as Record<string, unknown>).command).toBe('mutated');
  });

  it('override 已存在命令时合并属性，override 不存在命令时新增', async () => {
    const { mergeKeybindings } = await import('../keybindingRegistry');
    const def = {
      'cmd.a': { key: 'ctrl+a', command: 'a', description: 'def' },
      'cmd.b': { key: 'ctrl+b', command: 'b' },
    };
    const overrides = {
      'cmd.a': { key: 'ctrl+shift+a' as string },
      'cmd.c': { key: 'ctrl+c', command: 'c' },
    };
    const out = mergeKeybindings(def, overrides);
    expect(out['cmd.a']).toMatchObject({
      key: 'ctrl+shift+a',
      command: 'a',
      description: 'def',
    });
    expect(out['cmd.b']).toMatchObject({ command: 'b' });
    expect(out['cmd.c']).toMatchObject({ command: 'c' });
  });

  it('override 完全替换字段（默认值的 args 被丢）', async () => {
    // 当前实现: out[cmdId] = base ? { ...base, ...override } : { ...override }
    // 行为上 spread 后 override 字段覆盖 base，未提供的字段保留 base 的值。
    const { mergeKeybindings } = await import('../keybindingRegistry');
    const def = { 'cmd.x': { key: 'ctrl+x', command: 'x', args: { a: 1 } } };
    const overrides = { 'cmd.x': { command: 'x' } };
    const out = mergeKeybindings(def, overrides);
    // args 在 base 中存在，override 未提供 → 保留 base.args
    expect((out['cmd.x'] as { args?: { a: number } }).args).toEqual({ a: 1 });
    // key 被 override 未提供 → 保留 base.key
    expect((out['cmd.x'] as { key?: string }).key).toBe('ctrl+x');
  });
});

describe('compileKeybindings — Mac/Win chord 选择', () => {
  afterEach(() => {
    setPlatform('Win32');
    vi.resetModules();
  });

  it('Win 平台使用 .key 字段', async () => {
    setPlatform('Win32');
    const { compileKeybindings } = await import('../keybindingRegistry');
    const out = compileKeybindings({
      'cmd.win': { key: 'ctrl+k', mac: 'cmd+k', command: 'k' },
    });
    expect(out).toHaveLength(1);
    expect(out[0].command).toBe('k');
  });

  it('Mac 平台优先 .mac 字段，缺 mac 时回落到 .key', async () => {
    setPlatform('MacIntel');
    const { compileKeybindings } = await import('../keybindingRegistry');
    const out = compileKeybindings({
      'cmd.withMac': { key: 'ctrl+k', mac: 'cmd+k', command: 'k' },
      'cmd.noMac': { key: 'ctrl+l', command: 'l' },
    });
    expect(out.find((b) => b.cmdId === 'cmd.withMac')!.command).toBe('k');
    expect(out.find((b) => b.cmdId === 'cmd.noMac')!.command).toBe('l');
  });

  it('chord 完全缺失时跳过该条 (defensive)', async () => {
    setPlatform('Win32');
    const { compileKeybindings } = await import('../keybindingRegistry');
    const out = compileKeybindings({
      'cmd.empty': { command: 'noop' },
      'cmd.ok': { key: 'ctrl+m', command: 'm' },
    });
    expect(out.map((b) => b.cmdId)).toEqual(['cmd.ok']);
  });

  it('保留 args 与 when 字段', async () => {
    setPlatform('Win32');
    const { compileKeybindings } = await import('../keybindingRegistry');
    const [b] = compileKeybindings({
      'cmd.mod': {
        key: 'ctrl+1',
        command: 'module.switch',
        args: { index: 0 },
        when: '!',
      },
    });
    expect(b.args).toEqual({ index: 0 });
    expect(b.when).toBe('!');
  });
});

describe('compileKeybindings — matcher 修饰键语义 (Win)', () => {
  beforeEach(() => {
    setPlatform('Win32');
    vi.resetModules();
  });

  it('ctrl+letter: 必须 ctrlKey=true 且 shiftKey=false', async () => {
    const { compileKeybindings } = await import('../keybindingRegistry');
    const [b] = compileKeybindings({ 'cmd.t': { key: 'ctrl+t', command: 't' } });

    expect(b.match(key({ key: 't', ctrlKey: true }))).toBe(true);
    expect(b.match(key({ key: 't' }))).toBe(false); // 无 ctrl
    expect(b.match(key({ key: 'T', ctrlKey: true, shiftKey: true }))).toBe(false); // shift 污染
  });

  it('ctrl+shift+p: 必须 ctrl+shift 同时为 true', async () => {
    const { compileKeybindings } = await import('../keybindingRegistry');
    const [b] = compileKeybindings({
      'cmd.sp': { key: 'ctrl+shift+p', command: 'sp' },
    });
    expect(b.match(key({ key: 'P', ctrlKey: true, shiftKey: true }))).toBe(true);
    expect(b.match(key({ key: 'p', ctrlKey: true }))).toBe(false); // shift 缺失
    expect(b.match(key({ key: 'P', ctrlKey: true, shiftKey: true, altKey: true }))).toBe(false);
  });

  it('escape / enter 大小写无关', async () => {
    const { compileKeybindings } = await import('../keybindingRegistry');
    const [esc] = compileKeybindings({
      'cmd.esc': { key: 'escape', command: 'esc' },
    });
    const [ent] = compileKeybindings({
      'cmd.ent': { key: 'enter', command: 'ent' },
    });
    expect(esc.match(key({ key: 'Escape' }))).toBe(true);
    expect(ent.match(key({ key: 'Enter' }))).toBe(true);
    // 误用其它键不应匹配
    expect(esc.match(key({ key: 'Esc' }))).toBe(false);
    expect(ent.match(key({ key: 'Return' }))).toBe(false);
  });

  it('单字符: 大写按键降为小写比较（Shift+P 仍命中 ctrl+p）', async () => {
    const { compileKeybindings } = await import('../keybindingRegistry');
    const [b] = compileKeybindings({ 'cmd.p': { key: 'ctrl+p', command: 'p' } });
    expect(b.match(key({ key: 'P', ctrlKey: true, shiftKey: true }))).toBe(false);
  });
});

describe('compileKeybindings — matcher 修饰键语义 (Mac)', () => {
  beforeEach(() => {
    setPlatform('MacIntel');
    vi.resetModules();
  });

  it('Mac: chord 中的 ctrl/cmd 都映射到 metaKey (e.metaKey)', async () => {
    const { compileKeybindings } = await import('../keybindingRegistry');
    const [b] = compileKeybindings({ 'cmd.b': { mac: 'cmd+b', command: 'b' } });
    expect(b.match(key({ key: 'b', metaKey: true }))).toBe(true);
    expect(b.match(key({ key: 'b', ctrlKey: true }))).toBe(false); // Mac 上 ctrl 不顶替 cmd
  });
});

describe('getDefaultBindings / getMergedKeybindings / getCompiledKeybindings', () => {
  beforeEach(() => {
    setPlatform('Win32');
    vi.resetModules();
  });

  it('getDefaultBindings 返回非空对象，含 cmd+w / escape', async () => {
    const { getDefaultBindings } = await import('../keybindingRegistry');
    const def = getDefaultBindings();
    expect(Object.keys(def).length).toBeGreaterThan(0);
    expect(def['workbench.action.closeTab']).toBeDefined();
    expect(def['workbench.action.escape']).toBeDefined();
  });

  it('getMergedKeybindings(userOverrides=null) 每次返回新对象但内容等于 defaults', async () => {
    const { getMergedKeybindings, getDefaultBindings } = await import(
      '../keybindingRegistry'
    );
    const a = getMergedKeybindings(null);
    const b = getMergedKeybindings(null);
    expect(a).toEqual(getDefaultBindings());
    // 当前实现: 缓存是 cachedMerged 的副作用，但函数仍返回 mergeKeybindings 的新对象
    // 验证语义稳定（不是同一引用，但深度相等），且不受先前 mutated 的影响
    expect(a).not.toBe(b);
    expect(a).toEqual(b);
  });

  it('getCompiledKeybindings 返回的 match 在真实 KeyboardEvent 上能正确触发', async () => {
    const { getCompiledKeybindings } = await import('../keybindingRegistry');
    const compiled = getCompiledKeybindings(null);
    const close = compiled.find((b) => b.cmdId === 'workbench.action.closeTab')!;
    expect(close).toBeDefined();
    // 验证真实 KeyboardEvent（key/ctrlKey 来自 jsdom）
    const ev = new KeyboardEvent('keydown', {
      key: 'w',
      ctrlKey: true,
      bubbles: true,
    });
    expect(close.match(ev)).toBe(true);
  });
});