// src/modules/diagnostic/DiagnosticSidebar.tsx
// Sidebar: 诊断模块 — 系统健康 / 数据源 双 Tab (26-ui-redesign)

import { useState } from 'react';

// ── 类型定义 ──

type HealthStatus = 'healthy' | 'warning' | 'error';

interface HealthItem {
  id: string;
  name: string;
  status: HealthStatus;
  detail: string;
  detailColor?: string;
}

// ── Mock 数据 ──

const HEALTH_ITEMS: HealthItem[] = [
  { id: 'backend', name: '后端服务', status: 'healthy', detail: 'Axum · 正常运行' },
  { id: 'database', name: '数据库', status: 'healthy', detail: 'SQLite WAL · 12.3 MB' },
  { id: 'memory', name: '内存', status: 'healthy', detail: '已用 4.2 / 16 GB · 26%' },
  { id: 'gpu', name: 'GPU', status: 'warning', detail: 'NVIDIA RTX 4090 · 78% · 12.3/24 GB VRAM' },
  { id: 'comfyui', name: 'ComfyUI', status: 'healthy', detail: 'localhost:8188 · 12ms' },
  { id: 'sd-api', name: 'SD API', status: 'error', detail: '连接超时 · 重试中', detailColor: 'text-state-error' },
  { id: 'disk', name: '磁盘空间', status: 'healthy', detail: 'D: 67% · E: 23%' },
];

// ── 状态点颜色 ──

function getStatusDotClass(status: HealthStatus): string {
  switch (status) {
    case 'healthy': return 'bg-state-success';
    case 'warning': return 'bg-state-warning';
    case 'error': return 'bg-state-error';
  }
}

// ── 组件 ──

export default function DiagnosticSidebar() {
  const [activeTab, setActiveTab] = useState<'health' | 'datasource'>('health');
  const [selectedId, setSelectedId] = useState<string | null>('sd-api');

  return (
    <div className="flex flex-col h-full">
      {/* Sidebar Header */}
      <div className="px-4 pt-4 pb-2">
        <h2 className="text-sm font-semibold text-foreground">诊断</h2>
      </div>

      {/* Sidebar Tabs */}
      <div className="flex px-3 gap-1 mb-2">
        <button
          onClick={() => setActiveTab('health')}
          className={`flex-1 text-xs py-1.5 rounded-md text-center truncate transition-colors ${
            activeTab === 'health'
              ? 'bg-accent text-foreground'
              : 'text-sidebar-foreground hover:bg-hover'
          }`}
        >
          系统健康
        </button>
        <button
          onClick={() => setActiveTab('datasource')}
          className={`flex-1 text-xs py-1.5 rounded-md text-center truncate transition-colors ${
            activeTab === 'datasource'
              ? 'bg-accent text-foreground'
              : 'text-sidebar-foreground hover:bg-hover'
          }`}
        >
          数据源
        </button>
      </div>

      {/* Health List */}
      <div className="flex-1 overflow-y-auto px-2" data-scroll-region="sidebar">
        {activeTab === 'health' ? (
          HEALTH_ITEMS.map((item) => {
            const isSelected = selectedId === item.id;
            const isError = item.status === 'error';
            return (
              <button
                key={item.id}
                onClick={() => setSelectedId(item.id)}
                className={`w-full text-left py-2 px-3 rounded-md mb-0.5 transition-colors ${
                  isError
                    ? isSelected
                      ? 'bg-state-error/10 ring-1 ring-state-error/20'
                      : 'bg-state-error/6'
                    : isSelected
                      ? 'bg-accent'
                      : 'hover:bg-hover'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${getStatusDotClass(item.status)}`} />
                  <span className="text-xs font-medium truncate text-foreground">{item.name}</span>
                </div>
                <p className={`text-[11px] mt-0.5 ml-4 truncate ${item.detailColor ?? 'text-muted-foreground'}`}>
                  {item.detail}
                </p>
              </button>
            );
          })
        ) : (
          <div className="flex items-center justify-center h-32 text-xs text-muted-foreground">
            数据源配置（待扩展）
          </div>
        )}
      </div>
    </div>
  );
}
