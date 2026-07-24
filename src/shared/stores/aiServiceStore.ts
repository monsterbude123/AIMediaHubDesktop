// src/shared/stores/aiServiceStore.ts
// Zustand store — AI 服务模块跨组件状态 (26-ui-redesign F3: B→A 升级)
// 被 ProviderListSidebar / KeyManagementSidebar / ProviderDetailPanel 共享

import { create } from 'zustand';

type ProviderStatus = 'online' | 'offline' | 'unconfigured';
type ProviderType = 'comfyui' | 'openai' | 'gemini' | 'sd-api' | 'huggingface';

export interface Provider {
  id: string;
  name: string;
  type: ProviderType;
  status: ProviderStatus;
  description: string;
  latency: number | null;
  requestCount: number;
  successRate: number;
  avgLatency: number | null;
  keyCount: number;
  endpoint?: string;
  models: string[];
}

const MOCK_PROVIDERS: Provider[] = [
  { id: 'comfyui-local', name: 'ComfyUI Local', type: 'comfyui', status: 'online', description: '本地 ComfyUI 实例，用于 Stable Diffusion 图像生成', latency: 45, requestCount: 1256, successRate: 98.4, avgLatency: 320, keyCount: 0, endpoint: 'http://localhost:8188', models: ['SDXL', 'FLUX.1-dev', 'SD 1.5'] },
  { id: 'openai-default', name: 'OpenAI', type: 'openai', status: 'online', description: 'GPT-4o / DALL-E 3 文本与图像生成', latency: 210, requestCount: 3428, successRate: 99.1, avgLatency: 450, keyCount: 2, endpoint: 'https://api.openai.com/v1', models: ['gpt-4o', 'gpt-4o-mini', 'dall-e-3'] },
  { id: 'gemini-default', name: 'Gemini', type: 'gemini', status: 'online', description: 'Google Gemini 2.5 Pro / Flash 多模态 AI', latency: 180, requestCount: 987, successRate: 96.8, avgLatency: 380, keyCount: 1, endpoint: 'https://generativelanguage.googleapis.com', models: ['gemini-2.5-pro', 'gemini-2.5-flash'] },
  { id: 'sd-api', name: 'Stable Diffusion API', type: 'sd-api', status: 'unconfigured', description: '云端 SD API 服务，备用图像生成通道', latency: null, requestCount: 0, successRate: 0, avgLatency: null, keyCount: 0, models: [] },
  { id: 'huggingface', name: 'HuggingFace', type: 'huggingface', status: 'offline', description: 'HuggingFace Inference API，模型推理服务', latency: null, requestCount: 45, successRate: 72.3, avgLatency: 1200, keyCount: 1, endpoint: 'https://api-inference.huggingface.co', models: ['SDXL-Lightning', 'RealESRGAN'] },
];

export interface AiServiceState {
  providers: Provider[];
  selectedProviderId: string | null;
  setSelectedProviderId: (id: string | null) => void;
}

export const useAiServiceStore = create<AiServiceState>((set) => ({
  providers: MOCK_PROVIDERS,
  selectedProviderId: MOCK_PROVIDERS[0]?.id ?? null,
  setSelectedProviderId: (id) => set({ selectedProviderId: id }),
}));
