// src/shared/stores/tagStore.ts
// Zustand store — 标签管理模块跨组件状态 (26-ui-redesign F3: B→A 升级)
// 被 DimensionTreeSidebar / AutoRulesSidebar / TagDetailPanel 共享

import { create } from 'zustand';

interface AutoRule {
  id: string;
  name: string;
  trigger: string;
  action: string;
  enabled: boolean;
}

export interface TagData {
  id: string;
  name: string;
  dimensionId: string;
  color: string;
  assetCount: number;
  autoRule: AutoRule | null;
  createdAt: string;
}

export interface Dimension {
  id: string;
  name: string;
  color: string;
  tags: string[];
}

const MOCK_DIMENSIONS: Dimension[] = [
  { id: 'dim-style', name: '风格', color: '#60A5FA', tags: ['tag-style-realistic', 'tag-style-anime', 'tag-style-oil', 'tag-style-watercolor', 'tag-style-sketch'] },
  { id: 'dim-theme', name: '主题', color: '#4ADE80', tags: ['tag-theme-landscape', 'tag-theme-portrait', 'tag-theme-architecture', 'tag-theme-animal'] },
  { id: 'dim-quality', name: '质量', color: '#FBBF24', tags: ['tag-quality-masterpiece', 'tag-quality-high', 'tag-quality-medium', 'tag-quality-low'] },
  { id: 'dim-source', name: '来源', color: '#C084FC', tags: ['tag-source-comfyui', 'tag-source-openai', 'tag-source-manual', 'tag-source-import'] },
];

const MOCK_TAGS: TagData[] = [
  { id: 'tag-style-realistic', name: '写实', dimensionId: 'dim-style', color: '#60A5FA', assetCount: 245, autoRule: null, createdAt: '2026-07-10 09:00:00' },
  { id: 'tag-style-anime', name: '动漫', dimensionId: 'dim-style', color: '#C084FC', assetCount: 189, autoRule: { id: 'rule-001', name: 'ComfyUI 动漫模型自动标记', trigger: '模型文件包含 anime', action: '打标 动漫', enabled: true }, createdAt: '2026-07-11 14:20:00' },
  { id: 'tag-style-oil', name: '油画', dimensionId: 'dim-style', color: '#FBBF24', assetCount: 56, autoRule: null, createdAt: '2026-07-12 10:00:00' },
  { id: 'tag-style-watercolor', name: '水彩', dimensionId: 'dim-style', color: '#2DD4BF', assetCount: 34, autoRule: null, createdAt: '2026-07-13 08:30:00' },
  { id: 'tag-style-sketch', name: '素描', dimensionId: 'dim-style', color: '#94A3B8', assetCount: 22, autoRule: null, createdAt: '2026-07-14 16:00:00' },
  { id: 'tag-theme-landscape', name: '风景', dimensionId: 'dim-theme', color: '#4ADE80', assetCount: 312, autoRule: null, createdAt: '2026-07-10 09:00:00' },
  { id: 'tag-theme-portrait', name: '人物', dimensionId: 'dim-theme', color: '#FB7185', assetCount: 267, autoRule: { id: 'rule-002', name: 'OpenAI 人像标记', trigger: 'prompt 包含 portrait', action: '打标 人物', enabled: true }, createdAt: '2026-07-11 11:15:00' },
  { id: 'tag-theme-architecture', name: '建筑', dimensionId: 'dim-theme', color: '#FB923C', assetCount: 98, autoRule: null, createdAt: '2026-07-15 09:45:00' },
  { id: 'tag-theme-animal', name: '动物', dimensionId: 'dim-theme', color: '#F472B6', assetCount: 45, autoRule: null, createdAt: '2026-07-16 13:20:00' },
  { id: 'tag-quality-masterpiece', name: '杰作', dimensionId: 'dim-quality', color: '#FBBF24', assetCount: 120, autoRule: null, createdAt: '2026-07-10 09:00:00' },
  { id: 'tag-quality-high', name: '高质量', dimensionId: 'dim-quality', color: '#F59E0B', assetCount: 345, autoRule: null, createdAt: '2026-07-10 09:00:00' },
  { id: 'tag-quality-medium', name: '中等', dimensionId: 'dim-quality', color: '#9CA3AF', assetCount: 180, autoRule: null, createdAt: '2026-07-10 09:00:00' },
  { id: 'tag-quality-low', name: '低质量', dimensionId: 'dim-quality', color: '#6B7280', assetCount: 56, autoRule: { id: 'rule-003', name: '分辨率自动标记', trigger: '分辨率 < 512x512', action: '打标 低质量', enabled: true }, createdAt: '2026-07-10 09:00:00' },
  { id: 'tag-source-comfyui', name: 'ComfyUI', dimensionId: 'dim-source', color: '#22C55E', assetCount: 425, autoRule: null, createdAt: '2026-07-10 09:00:00' },
  { id: 'tag-source-openai', name: 'OpenAI', dimensionId: 'dim-source', color: '#3B82F6', assetCount: 89, autoRule: null, createdAt: '2026-07-10 09:00:00' },
  { id: 'tag-source-manual', name: '手动导入', dimensionId: 'dim-source', color: '#8B5CF6', assetCount: 134, autoRule: null, createdAt: '2026-07-10 09:00:00' },
  { id: 'tag-source-import', name: '批量导入', dimensionId: 'dim-source', color: '#EC4899', assetCount: 67, autoRule: null, createdAt: '2026-07-10 09:00:00' },
];

export interface TagState {
  tags: TagData[];
  dimensions: Dimension[];
  selectedTagId: string | null;
  expandedDimensions: Set<string>;
  setSelectedTagId: (id: string | null) => void;
  toggleDimension: (id: string) => void;
}

export const useTagStore = create<TagState>((set) => ({
  tags: MOCK_TAGS,
  dimensions: MOCK_DIMENSIONS,
  selectedTagId: null,
  expandedDimensions: new Set(MOCK_DIMENSIONS.map((d) => d.id)),
  setSelectedTagId: (id) => set({ selectedTagId: id }),
  toggleDimension: (id) =>
    set((state) => {
      const next = new Set(state.expandedDimensions);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { expandedDimensions: next };
    }),
}));
