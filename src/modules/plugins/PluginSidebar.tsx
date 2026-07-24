// src/modules/plugins/PluginSidebar.tsx
// Sidebar: 已安装插件列表 + 市场 Tab (26-ui-redesign)
// 对齐原型: plugins.html L247-317

import { useState } from 'react';

interface PluginItem {
  id: string;
  name: string;
  version: string;
  description: string;
  status: 'active' | 'error' | 'disabled';
}

// ponytail: mock 数据，待后端插件 API 就绪后替换
// 添加日期: 2026-07-22
const MOCK_PLUGINS: PluginItem[] = [
  { id: 'demo-plugin', name: 'demo-plugin', version: 'v1.0.0', description: '示例插件', status: 'active' },
  { id: 'metadata-extractor', name: 'metadata-extractor', version: 'v2.1.0', description: 'AIGC 元数据提取', status: 'active' },
  { id: 'batch-renamer', name: 'batch-renamer', version: 'v1.3.2', description: '批量重命名工具', status: 'active' },
  { id: 'auto-tag-ai', name: 'auto-tag-ai', version: 'v0.9.1', description: 'AI 自动标签 (错误)', status: 'error' },
  { id: 'image-optimizer', name: 'image-optimizer', version: 'v1.0.0', description: '图片优化 (已禁用)', status: 'disabled' },
];

function StatusDot({ status }: { status: PluginItem['status'] }) {
  const color =
    status === 'active' ? 'bg-state-success' :
    status === 'error' ? 'bg-state-error' :
    'bg-muted-foreground';
  return <span className={`w-2 h-2 rounded-full shrink-0 ${color}`} />;
}

export default function PluginSidebar() {
  const [activeTab, setActiveTab] = useState<'installed' | 'market'>('installed');
  const [selectedId, setSelectedId] = useState('demo-plugin');

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Sidebar Tabs */}
      <div className="flex shrink-0 border-b border-border">
        <button
          className={`flex-1 h-8 text-xs font-medium transition-colors ${
            activeTab === 'installed'
              ? 'text-foreground border-b-2 border-primary'
              : 'text-sidebar-foreground'
          }`}
          onClick={() => setActiveTab('installed')}
        >
          已安装
        </button>
        <button
          className={`flex-1 h-8 text-xs transition-colors ${
            activeTab === 'market'
              ? 'text-foreground border-b-2 border-primary'
              : 'text-sidebar-foreground'
          }`}
          onClick={() => setActiveTab('market')}
        >
          市场
        </button>
      </div>

      {/* Plugin List */}
      <div className="flex-1 overflow-y-auto px-2 py-2" data-scroll-region="sidebar">
        {activeTab === 'installed' ? (
          <div className="flex flex-col gap-0.5">
            {MOCK_PLUGINS.map((p) => (
              <button
                key={p.id}
                onClick={() => setSelectedId(p.id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-md cursor-pointer text-left transition-colors ${
                  selectedId === p.id
                    ? 'bg-accent'
                    : 'hover:bg-hover'
                } ${p.status === 'disabled' ? 'opacity-50' : ''}`}
              >
                <StatusDot status={p.status} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className={`text-xs truncate ${
                      selectedId === p.id ? 'font-medium text-foreground' : 'text-foreground'
                    }`}>{p.name}</span>
                    <span className="text-[10px] text-muted-foreground truncate">{p.version}</span>
                  </div>
                  <span className={`text-[11px] truncate block ${
                    p.status === 'error' ? 'text-state-error' : 'text-sidebar-foreground'
                  }`}>{p.description}</span>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="flex items-center justify-center h-32 text-xs text-muted-foreground">
            插件市场开发中...
          </div>
        )}
      </div>
    </div>
  );
}
