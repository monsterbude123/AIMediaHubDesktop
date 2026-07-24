// src/shared/stores/taskStore.ts
// Zustand store — 任务队列模块跨组件状态 (26-ui-redesign F3: B→A 升级)
// 被 CategoryListSidebar / FilterSidebar / TaskDetailPanel 共享

import { create } from 'zustand';

export type TaskStatus = 'running' | 'queued' | 'completed' | 'failed' | 'paused';
type TaskType = 'image-gen' | 'video-gen' | 'download' | 'batch' | 'upscale' | 'watermark';

export interface Task {
  id: string;
  title: string;
  type: TaskType;
  status: TaskStatus;
  progress: number;
  provider: string;
  model: string | null;
  prompt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  error: string | null;
}

const MOCK_TASKS: Task[] = [
  { id: 'task-001', title: '生成赛博朋克城市夜景', type: 'image-gen', status: 'running', progress: 67, provider: 'ComfyUI Local', model: 'FLUX.1-dev', prompt: 'cyberpunk city at night, neon lights, rain, cinematic lighting, 8k', startedAt: '2026-07-21 14:23:00', completedAt: null, error: null },
  { id: 'task-002', title: 'AI 视频生成 - 樱花飘落慢动作', type: 'video-gen', status: 'queued', progress: 0, provider: 'ComfyUI Local', model: 'Wan2.1', prompt: 'cherry blossoms falling in slow motion, spring garden, cinematic', startedAt: null, completedAt: null, error: null },
  { id: 'task-003', title: '下载 CivitAI 模型文件', type: 'download', status: 'running', progress: 45, provider: 'CivitAI', model: null, prompt: null, startedAt: '2026-07-21 14:30:00', completedAt: null, error: null },
  { id: 'task-004', title: '批量图片超分辨率放大', type: 'batch', status: 'completed', progress: 100, provider: 'ComfyUI Local', model: 'RealESRGAN', prompt: null, startedAt: '2026-07-21 13:00:00', completedAt: '2026-07-21 13:15:00', error: null },
  { id: 'task-005', title: '生成动漫角色立绘', type: 'image-gen', status: 'completed', progress: 100, provider: 'OpenAI', model: 'dall-e-3', prompt: 'anime character full body illustration, fantasy armor, clean lineart', startedAt: '2026-07-21 12:00:00', completedAt: '2026-07-21 12:02:00', error: null },
  { id: 'task-006', title: '视频去水印处理', type: 'watermark', status: 'failed', progress: 23, provider: 'ComfyUI Local', model: 'ProPainter', prompt: null, startedAt: '2026-07-21 11:45:00', completedAt: '2026-07-21 11:48:00', error: 'GPU 内存不足 (OOM), 需要 ≥ 8GB VRAM' },
  { id: 'task-007', title: '生成风景油画风格图片 x4', type: 'batch', status: 'paused', progress: 50, provider: 'Stable Diffusion API', model: 'SDXL', prompt: 'landscape oil painting, impressionist style, vibrant colors', startedAt: '2026-07-21 10:00:00', completedAt: null, error: null },
  { id: 'task-008', title: '4K 图片超分放大', type: 'upscale', status: 'queued', progress: 0, provider: 'ComfyUI Local', model: '4x-UltraSharp', prompt: null, startedAt: null, completedAt: null, error: null },
  { id: 'task-009', title: '生成产品展示视频', type: 'video-gen', status: 'failed', progress: 88, provider: 'Gemini', model: 'Veo 2', prompt: 'product showcase, rotating view, studio lighting', startedAt: '2026-07-21 09:00:00', completedAt: '2026-07-21 09:15:00', error: 'API 配额已耗尽' },
];

export interface TaskState {
  tasks: Task[];
  selectedTaskId: string | null;
  selectedCategory: string;
  search: string;
  typeFilter: string;
  statusFilter: string;
  setSelectedTaskId: (id: string | null) => void;
  setSelectedCategory: (cat: string) => void;
  setSearch: (s: string) => void;
  setTypeFilter: (t: string) => void;
  setStatusFilter: (s: string) => void;
  getFilteredTasks: () => Task[];
  getCategoryCounts: () => Record<string, number>;
}

export const useTaskStore = create<TaskState>((set, get) => ({
  tasks: MOCK_TASKS,
  selectedTaskId: null,
  selectedCategory: 'all',
  search: '',
  typeFilter: 'all',
  statusFilter: 'all',
  setSelectedTaskId: (id) => set({ selectedTaskId: id }),
  setSelectedCategory: (cat) => set({ selectedCategory: cat }),
  setSearch: (s) => set({ search: s }),
  setTypeFilter: (t) => set({ typeFilter: t }),
  setStatusFilter: (s) => set({ statusFilter: s }),
  getFilteredTasks: () => {
    const { tasks, search, typeFilter, statusFilter, selectedCategory } = get();
    let result = tasks;
    if (search) {
      const q = search.toLowerCase();
      result = result.filter((t) => t.title.toLowerCase().includes(q));
    }
    if (typeFilter !== 'all') {
      result = result.filter((t) => t.type === typeFilter);
    }
    if (statusFilter !== 'all') {
      result = result.filter((t) => t.status === statusFilter);
    }
    if (selectedCategory !== 'all') {
      result = result.filter((t) => t.status === selectedCategory);
    }
    return result;
  },
  getCategoryCounts: () => {
    const { tasks } = get();
    const counts: Record<string, number> = {};
    for (const t of tasks) {
      counts[t.status] = (counts[t.status] ?? 0) + 1;
    }
    counts['all'] = tasks.length;
    return counts;
  },
}));
