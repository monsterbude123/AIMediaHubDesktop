// src/shared/constants/quick-actions.ts
// 首页快捷操作卡片 — 原型: ui-ux-logic.md §1 QuickActionCards ×4

import type { LucideIcon } from 'lucide-react';
import { Upload, Plus, Cpu, Bot } from 'lucide-react';

export interface QuickActionCardDef {
  id: string;
  icon: LucideIcon;
  title: string;
  description: string;
  /** 点击后导航到的路由 */
  target: string;
}

export const QUICK_ACTION_CARDS: QuickActionCardDef[] = [
  {
    id: 'quick-import',
    icon: Upload,
    title: '导入资产',
    description: '拖拽或选择文件，自动提取 AIGC 元数据',
    target: '/assets',
  },
  {
    id: 'quick-new-task',
    icon: Plus,
    title: '新建任务',
    description: '创建图片生成、视频合成等 AIGC 任务',
    target: '/tasks',
  },
  {
    id: 'quick-models',
    icon: Cpu,
    title: '模型管理',
    description: '下载、扫描、管理本地和远程 AI 模型',
    target: '/models',
  },
  {
    id: 'quick-ai-services',
    icon: Bot,
    title: 'AI 服务',
    description: '配置 API 密钥、管理多 Provider 网关',
    target: '/ai-services',
  },
] as const;
