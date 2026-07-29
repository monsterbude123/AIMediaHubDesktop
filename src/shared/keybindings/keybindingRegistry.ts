// src/shared/keybindings/keybindingRegistry.ts
// VSCode-style keybinding registry — default bindings + user override merge

import defaultBindings from './default-keybindings.json';

export interface Keybinding {
  key?: string;
  mac?: string;
  command: string;
  args?: Record<string, unknown>;
  when?: string;
  description?: string;
}

export type KeybindingsFile = Record<string, Keybinding>;

export function mergeKeybindings(
  defaults: KeybindingsFile,
  overrides: KeybindingsFile | null | undefined,
): KeybindingsFile {
  if (!overrides) return { ...defaults };
  const out: KeybindingsFile = { ...defaults };
  for (const [cmdId, override] of Object.entries(overrides)) {
    const base = out[cmdId];
    out[cmdId] = base ? { ...base, ...override } : { ...override };
  }
  return out;
}

function makeMatcher(chord: string): (e: KeyboardEvent) => boolean {
  const parts = chord.toLowerCase().split('+').map((p) => p.trim());
  const expectedKey = parts[parts.length - 1];
  const expectedMods = new Set(parts.slice(0, -1));

  return (e: KeyboardEvent): boolean => {
    const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform);

    const wantMod = expectedMods.has('ctrl') || expectedMods.has('cmd');
    const hasMod = isMac ? e.metaKey : e.ctrlKey;
    if (wantMod && !hasMod) return false;

    const wantShift = expectedMods.has('shift');
    if (wantShift && !e.shiftKey) return false;
    if (!wantShift && e.shiftKey) return false;

    const wantAlt = expectedMods.has('alt');
    if (wantAlt && !e.altKey) return false;
    if (!wantAlt && e.altKey) return false;

    const rawKey = e.key;
    if (expectedKey === 'escape') return rawKey === 'Escape';
    if (expectedKey === 'enter') return rawKey === 'Enter';
    if (expectedKey.length === 1) {
      return rawKey.toLowerCase() === expectedKey;
    }
    return rawKey.toLowerCase() === expectedKey;
  };
}

export interface CompiledBinding {
  cmdId: string;
  command: string;
  args?: Record<string, unknown>;
  match: (e: KeyboardEvent) => boolean;
  when?: string;
}

export function compileKeybindings(bindings: KeybindingsFile): CompiledBinding[] {
  const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform);
  const out: CompiledBinding[] = [];
  for (const [cmdId, def] of Object.entries(bindings)) {
    const chord = isMac && def.mac ? def.mac : def.key;
    if (!chord) continue;
    out.push({
      cmdId,
      command: def.command,
      args: def.args,
      when: def.when,
      match: makeMatcher(chord),
    });
  }
  return out;
}

let cachedCompiled: CompiledBinding[] | null = null;
let cachedMerged: KeybindingsFile | null = null;

export function getMergedKeybindings(userOverrides: KeybindingsFile | null | undefined): KeybindingsFile {
  const merged = mergeKeybindings(defaultBindings as unknown as KeybindingsFile, userOverrides);
  cachedMerged = merged;
  return merged;
}

export function getCompiledKeybindings(userOverrides?: KeybindingsFile | null): CompiledBinding[] {
  const merged = cachedMerged ?? getMergedKeybindings(userOverrides ?? null);
  cachedCompiled = compileKeybindings(merged);
  return cachedCompiled;
}

export function getDefaultBindings(): KeybindingsFile {
  return defaultBindings as unknown as KeybindingsFile;
}