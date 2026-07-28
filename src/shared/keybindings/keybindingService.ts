// src/shared/keybindings/keybindingService.ts
// Keybinding runtime service — listens to keydown + dispatches registered commands

import { useEffect } from 'react';
import {
  compileKeybindings,
  getMergedKeybindings,
  type CompiledBinding,
  type KeybindingsFile,
} from './keybindingRegistry';

export type CommandHandler = (args?: Record<string, unknown>) => void;

const commandRegistry = new Map<string, CommandHandler>();

export function registerCommand(id: string, handler: CommandHandler): () => void {
  commandRegistry.set(id, handler);
  return () => commandRegistry.delete(id);
}

export function dispatchCommand(id: string, args?: Record<string, unknown>): boolean {
  const handler = commandRegistry.get(id);
  if (!handler) return false;
  try {
    handler(args);
    return true;
  } catch (err) {
    console.error(`[keybinding] command "${id}" threw:`, err);
    return false;
  }
}

let activeCompiled: CompiledBinding[] = compileKeybindings(getMergedKeybindings(null));

export function reloadKeybindings(userOverrides?: KeybindingsFile | null): void {
  const merged = getMergedKeybindings(userOverrides ?? null);
  activeCompiled = compileKeybindings(merged);
}

export function useKeybindings(): void {
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName?.toLowerCase();
        const isEditable = tag === 'input' || tag === 'textarea' || target.isContentEditable;
        if (isEditable) return;
      }

      for (const binding of activeCompiled) {
        if (binding.match(e)) {
          const dispatched = dispatchCommand(binding.command, binding.args);
          if (dispatched) {
            e.preventDefault();
            e.stopPropagation();
          }
          return;
        }
      }
    };
    document.addEventListener('keydown', handle, true);
    return () => document.removeEventListener('keydown', handle, true);
  }, []);
}

export function listKeybindings(): CompiledBinding[] {
  return activeCompiled;
}