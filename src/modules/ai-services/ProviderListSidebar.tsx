// src/modules/ai-services/ProviderListSidebar.tsx
// Sidebar Tab: Provider 列表 (26-ui-redesign F3: B→A 升级)
// 框架 Sidebar 渲染，通过 useAiServiceStore 共享选中状态

import { Bot, WandSparkles, Cpu, Zap, BarChart3 } from 'lucide-react';
import { useAiServiceStore } from '@shared/stores/aiServiceStore';

function getProviderIcon(type: string) {
  switch (type) {
    case 'comfyui': return Cpu;
    case 'openai': return Bot;
    case 'gemini': return WandSparkles;
    case 'sd-api': return Zap;
    case 'huggingface': return BarChart3;
    default: return Bot;
  }
}

function getStatusBadge(status: string) {
  switch (status) {
    case 'online': return { dot: 'bg-state-success', text: '在线' };
    case 'offline': return { dot: 'bg-neutral-400', text: '离线' };
    default: return { dot: 'bg-neutral-300', text: '未配置' };
  }
}

export default function ProviderListSidebar() {
  const providers = useAiServiceStore((s) => s.providers);
  const selectedId = useAiServiceStore((s) => s.selectedProviderId);
  const setSelectedProviderId = useAiServiceStore((s) => s.setSelectedProviderId);

  return (
    <div className="flex-1 overflow-y-auto" data-scroll-region="sidebar">
      <div className="px-2 py-2 space-y-0.5">
        {providers.map((p) => {
          const Icon = getProviderIcon(p.type);
          const info = getStatusBadge(p.status);
          return (
            <button
              key={p.id}
              onClick={() => setSelectedProviderId(p.id)}
              className={`w-full flex items-center gap-2 h-9 px-2 text-xs rounded-md transition-colors ${
                selectedId === p.id
                  ? 'bg-accent text-foreground'
                  : 'text-sidebar-foreground hover:bg-hover'
              }`}
            >
              <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-muted">
                <Icon className="w-4 h-4 text-muted-foreground" />
              </div>
              <div className="flex-1 min-w-0 text-left">
                <div className="truncate">{p.name}</div>
                <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                  <span className={`w-1.5 h-1.5 rounded-full ${info.dot}`} />
                  {info.text}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
