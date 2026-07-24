// src/modules/ai-services/ProviderDetailPanel.tsx
// RightPanel: Provider 配置详情 (26-ui-redesign F3: B→A 升级)

import { useState } from 'react';
import { ExternalLink, XCircle, Edit3, Trash2, RefreshCw, Download } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { useAiServiceStore } from '@shared/stores/aiServiceStore';

function getStatusBadge(status: string) {
  switch (status) {
    case 'online': return { dot: 'bg-state-success', text: '在线', badge: 'bg-state-success/10 text-state-success' };
    case 'offline': return { dot: 'bg-neutral-400', text: '离线', badge: 'bg-neutral-400/10 text-neutral-400' };
    default: return { dot: 'bg-neutral-300', text: '未配置', badge: 'bg-neutral-300/10 text-neutral-300' };
  }
}

export default function ProviderDetailPanel() {
  const providers = useAiServiceStore((s) => s.providers);
  const selectedId = useAiServiceStore((s) => s.selectedProviderId);
  const provider = providers.find((p) => p.id === selectedId) ?? null;

  if (!provider) {
    return (
      <div className="flex-1 flex items-center justify-center p-4">
        <p className="text-xs text-muted-foreground">请选择一个 Provider</p>
      </div>
    );
  }

  const [enabledModels, setEnabledModels] = useState<Set<string>>(new Set(provider.models));

  const toggleModel = (model: string) => {
    setEnabledModels((prev) => {
      const next = new Set(prev);
      if (next.has(model)) next.delete(model);
      else next.add(model);
      return next;
    });
  };

  const info = getStatusBadge(provider.status);

  return (
    <div className="flex flex-col h-full">
      <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-border">
        <span className="text-xs font-semibold text-foreground">Provider 配置</span>
        <div className="flex items-center gap-1">
          <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent">
            <ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />
          </button>
          <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent">
            <XCircle className="w-3.5 h-3.5 text-muted-foreground" />
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        <div>
          <h4 className="text-[11px] text-muted-foreground mb-2">基本信息</h4>
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground w-20">名称</span>
              <span className="text-foreground flex-1 text-right">{provider.name}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground w-20">类型</span>
              <span className="text-foreground flex-1 text-right">{provider.type}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground w-20">状态</span>
              <span className="flex-1 text-right">
                <span className="inline-flex items-center gap-1">
                  <span className={`w-1.5 h-1.5 rounded-full ${info.dot}`} />
                  <span className="text-foreground">{info.text}</span>
                </span>
              </span>
            </div>
          </div>
        </div>
        <div>
          <h4 className="text-[11px] text-muted-foreground mb-2">端点配置</h4>
          <div className="space-y-2">
            <div>
              <label className="text-[10px] text-muted-foreground">API 端点</label>
              <input
                className="w-full h-7 mt-1 px-2 text-xs rounded-md bg-input border border-border text-foreground font-mono"
                defaultValue={provider.endpoint || ''}
                placeholder="https://api.example.com/v1"
              />
            </div>
          </div>
        </div>
        {/* 已启用的模型 */}
        {provider.models.length > 0 && (
          <div>
            <h4 className="text-[11px] text-muted-foreground mb-2">已启用的模型</h4>
            <div className="space-y-1.5">
              {provider.models.map((model) => (
                <div key={model} className="flex items-center justify-between py-1 px-2 rounded hover:bg-accent/50">
                  <span className="text-xs text-foreground">{model}</span>
                  <Switch
                    checked={enabledModels.has(model)}
                    onCheckedChange={() => toggleModel(model)}
                  />
                </div>
              ))}
            </div>
          </div>
        )}
        {/* 操作按钮 */}
        <div className="flex flex-col gap-2 pt-2">
          <button className="w-full h-8 flex items-center justify-center gap-2 text-xs rounded-md bg-primary text-primary-foreground hover:bg-primary-hover transition-colors">
            <Edit3 className="w-3.5 h-3.5" />
            编辑
          </button>
          <button className="w-full h-8 flex items-center justify-center gap-2 text-xs rounded-md border border-state-error/30 text-state-error hover:bg-state-error/10 transition-colors">
            <Trash2 className="w-3.5 h-3.5" />
            移除
          </button>
          <button className="w-full h-8 flex items-center justify-center gap-2 text-xs rounded-md border border-border hover:bg-accent transition-colors text-subtle-foreground">
            <RefreshCw className="w-3.5 h-3.5" />
            测试连接
          </button>
          <button className="w-full h-8 flex items-center justify-center gap-2 text-xs rounded-md border border-border hover:bg-accent transition-colors text-subtle-foreground">
            <Download className="w-3.5 h-3.5" />
            导出配置
          </button>
        </div>
      </div>
    </div>
  );
}
