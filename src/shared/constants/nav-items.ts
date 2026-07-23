// src/shared/constants/nav-items.ts
// 首页侧边栏导航项 — 原型: ui-ux-logic.md §1 SidebarNav ×7

import type { LucideIcon } from 'lucide-react';
// ponytail: 内联类型定义避免额外依赖 | 触发条件: 导航项需运行时动态加载时替换为 ModuleDef 复用 | 添加日期: 2026-07-23
import {
  Home,
  FolderOpen,
  Bot,
  ListTodo,
  Tags,
  Puzzle,
  Cpu,
} from 'lucide-react';

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
}

export const HOME_NAV_ITEMS: NavItem[] = [
  { id: 'home', label: '首页', href: '/', icon: Home },
  { id: 'assets', label: '资产管理', href: '/assets', icon: FolderOpen },
  { id: 'ai-services', label: 'AI 服务', href: '/ai-services', icon: Bot },
  { id: 'tasks', label: '任务队列', href: '/tasks', icon: ListTodo },
  { id: 'tags', label: '标签管理', href: '/tags', icon: Tags },
  { id: 'plugins', label: '插件管理', href: '/plugins', icon: Puzzle },
  { id: 'models', label: '模型管理', href: '/models', icon: Cpu },
] as const;
