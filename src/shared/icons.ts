import {
  FolderOpen,
  FolderTree,
  Bot,
  ListTodo,
  ListChecks,
  Tags,
  Puzzle,
  Boxes,
  Cpu,
  Activity,
  HardDrive,
  Settings,
  Search,
  ScanSearch,
  WandSparkles,
  Zap,
  Plus,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Key,
  type LucideIcon,
} from 'lucide-react';

/**
 * 显式图标映射 — 规避 `import * as` 在 Vite 下对 `forwardRef` 组件的 typeof 误判。
 * lucide-react 0.400.0 中 `forwardRef` 返回的组件 `typeof` 为 `object`，
 * 导致 `typeof value === 'function'` 过滤条件失效。
 */
const ICON_MAP: Record<string, LucideIcon> = {
  FolderOpen,
  FolderTree,
  Bot,
  ListTodo,
  ListChecks,
  Tags,
  Puzzle,
  Boxes,
  Cpu,
  Activity,
  HardDrive,
  Settings,
  Search,
  ScanSearch,
  WandSparkles,
  Zap,
  Plus,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Key,
};

export function getIcon(name: string): LucideIcon | null {
  return ICON_MAP[name] ?? null;
}

export function registerIcon(name: string, icon: LucideIcon): void {
  ICON_MAP[name] = icon;
}

export { type LucideIcon };
