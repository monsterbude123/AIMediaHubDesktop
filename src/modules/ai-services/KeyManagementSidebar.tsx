// src/modules/ai-services/KeyManagementSidebar.tsx
// Sidebar Tab: 密钥管理 (26-ui-redesign F3: B→A 升级)

import { Key } from 'lucide-react';
import { useAiServiceStore } from '@shared/stores/aiServiceStore';

export default function KeyManagementSidebar() {
  const providers = useAiServiceStore((s) => s.providers);

  return (
    <div className="flex-1 overflow-y-auto p-3" data-scroll-region="sidebar">
      {providers.filter((p) => p.status !== 'unconfigured').map((p) => (
        <div key={p.id} className="mb-3 last:mb-0">
          <div className="text-xs font-medium text-sidebar-foreground mb-1">{p.name}</div>
          <div className="flex items-center gap-2 text-xs">
            <Key className="w-3 h-3 text-muted-foreground" />
            <span className="text-muted-foreground">
              {p.keyCount > 0 ? `${p.keyCount} 个密钥已配置` : '未配置密钥'}
            </span>
          </div>
        </div>
      ))}
      <div className="mt-4 pt-3 border-t border-border-subtle">
        <button className="w-full h-7 flex items-center justify-center gap-1.5 text-xs rounded-md border border-border-subtle hover:bg-accent transition-colors text-sidebar-foreground">
          <Key className="w-3 h-3" />
          添加密钥
        </button>
      </div>
    </div>
  );
}
