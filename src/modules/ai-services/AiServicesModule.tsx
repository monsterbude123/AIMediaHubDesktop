// src/modules/ai-services/AiServicesModule.tsx
// AI 服务模块主视图 — C 级 → B 级升级
// 对齐: docs/standards/ui-component-guide.md §3.2

import { useState } from 'react';
import {
  Bot,
  WandSparkles,
  Cpu,
  Key,
  Play,
  Settings,
  ExternalLink,
  HelpCircle,
  Zap,
  BarChart3,
  XCircle,
  ScrollText,
} from 'lucide-react';

// ── 类型 ──

type ProviderStatus = 'online' | 'offline' | 'unconfigured';
type ProviderType = 'comfyui' | 'openai' | 'gemini' | 'sd-api' | 'huggingface';

interface Provider {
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

// ── 示例数据 ──

const MOCK_PROVIDERS: Provider[] = [
  {
    id: 'comfyui-local',
    name: 'ComfyUI Local',
    type: 'comfyui',
    status: 'online',
    description: '本地 ComfyUI 实例，用于 Stable Diffusion 图像生成',
    latency: 45,
    requestCount: 1256,
    successRate: 98.4,
    avgLatency: 320,
    keyCount: 0,
    endpoint: 'http://localhost:8188',
    models: ['SDXL', 'FLUX.1-dev', 'SD 1.5'],
  },
  {
    id: 'openai-default',
    name: 'OpenAI',
    type: 'openai',
    status: 'online',
    description: 'GPT-4o / DALL-E 3 文本与图像生成',
    latency: 210,
    requestCount: 3428,
    successRate: 99.1,
    avgLatency: 450,
    keyCount: 2,
    endpoint: 'https://api.openai.com/v1',
    models: ['gpt-4o', 'gpt-4o-mini', 'dall-e-3'],
  },
  {
    id: 'gemini-default',
    name: 'Gemini',
    type: 'gemini',
    status: 'online',
    description: 'Google Gemini 2.5 Pro / Flash 多模态 AI',
    latency: 180,
    requestCount: 987,
    successRate: 96.8,
    avgLatency: 380,
    keyCount: 1,
    endpoint: 'https://generativelanguage.googleapis.com',
    models: ['gemini-2.5-pro', 'gemini-2.5-flash'],
  },
  {
    id: 'sd-api',
    name: 'Stable Diffusion API',
    type: 'sd-api',
    status: 'unconfigured',
    description: '云端 SD API 服务，备用图像生成通道',
    latency: null,
    requestCount: 0,
    successRate: 0,
    avgLatency: null,
    keyCount: 0,
    models: [],
  },
  {
    id: 'huggingface',
    name: 'HuggingFace',
    type: 'huggingface',
    status: 'offline',
    description: 'HuggingFace Inference API，模型推理服务',
    latency: null,
    requestCount: 45,
    successRate: 72.3,
    avgLatency: 1200,
    keyCount: 1,
    endpoint: 'https://api-inference.huggingface.co',
    models: ['SDXL-Lightning', 'RealESRGAN'],
  },
];

// ── 工具函数 ──

function getProviderGradient(type: ProviderType): string {
  switch (type) {
    case 'comfyui':
      return 'linear-gradient(135deg, var(--color-primary), var(--color-primary-hover))';
    case 'openai':
      return 'linear-gradient(135deg, var(--color-state-info), #2563EB)';
    case 'gemini':
      return 'linear-gradient(135deg, var(--color-state-info), var(--color-primary))';
    case 'sd-api':
      return 'linear-gradient(135deg, var(--color-state-warning), #D97706)';
    case 'huggingface':
      return 'linear-gradient(135deg, #FF9D00, #FFD21E)';
    default:
      return 'linear-gradient(135deg, var(--color-muted-foreground), var(--color-subtle-foreground))';
  }
}

function getProviderIcon(type: ProviderType) {
  switch (type) {
    case 'comfyui':
      return Cpu;
    case 'openai':
      return Bot;
    case 'gemini':
      return WandSparkles;
    case 'sd-api':
      return Zap;
    case 'huggingface':
      return BarChart3;
    default:
      return HelpCircle;
  }
}

function getStatusBadge(status: ProviderStatus) {
  switch (status) {
    case 'online':
      return { dot: 'bg-state-success', badge: 'bg-primary-muted text-state-success', text: '在线' };
    case 'offline':
      return { dot: 'bg-state-error', badge: 'bg-state-error/15 text-state-error', text: '离线' };
    case 'unconfigured':
      return { dot: 'bg-muted-foreground opacity-50', badge: '', text: '未配置' };
  }
}

function formatMs(ms: number | null): string {
  if (ms === null) return '—';
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`;
}

// ── 子组件 ──

function ProviderItem({
  provider,
  isSelected,
  onClick,
}: {
  provider: Provider;
  isSelected: boolean;
  onClick: () => void;
}) {
  const Icon = getProviderIcon(provider.type);
  const statusInfo = getStatusBadge(provider.status);
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-2 px-2 py-1.5 text-xs text-left rounded transition-colors ${
        isSelected ? 'bg-accent text-foreground' : 'text-sidebar-foreground hover:bg-hover'
      }`}
    >
      <span className={`w-2 h-2 rounded-full shrink-0 ${statusInfo.dot}`} />
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span className="truncate flex-1">{provider.name}</span>
      <span className="text-[10px] text-muted-foreground shrink-0">{statusInfo.text}</span>
    </button>
  );
}

function ProviderCard({
  provider,
  isSelected,
  onClick,
}: {
  provider: Provider;
  isSelected: boolean;
  onClick: () => void;
}) {
  const Icon = getProviderIcon(provider.type);
  const statusInfo = getStatusBadge(provider.status);
  return (
    <div
      onClick={onClick}
      className={`p-4 border rounded-lg cursor-pointer transition-all ${
        isSelected
          ? 'border-primary bg-elevated ring-1 ring-primary'
          : 'border-border bg-card hover:bg-elevated hover:border-border-strong'
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: getProviderGradient(provider.type) }}
        >
          <Icon className="w-5 h-5 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-medium text-foreground truncate">{provider.name}</h3>
            {statusInfo.badge && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded ${statusInfo.badge}`}>
                {statusInfo.text}
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">
            {provider.description}
          </p>
        </div>
      </div>
      {/* 统计 */}
      <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-border-subtle">
        <div className="text-center">
          <div className="text-xs font-medium text-foreground">
            {provider.requestCount.toLocaleString()}
          </div>
          <div className="text-[10px] text-muted-foreground">请求数</div>
        </div>
        <div className="text-center">
          <div className="text-xs font-medium text-foreground">
            {provider.status === 'unconfigured' ? '—' : `${provider.successRate}%`}
          </div>
          <div className="text-[10px] text-muted-foreground">成功率</div>
        </div>
        <div className="text-center">
          <div className="text-xs font-medium text-foreground">
            {formatMs(provider.avgLatency)}
          </div>
          <div className="text-[10px] text-muted-foreground">平均延迟</div>
        </div>
      </div>
      {/* 操作按钮 */}
      <div className="flex gap-2 mt-3">
        <button className="flex-1 h-7 flex items-center justify-center gap-1 text-xs rounded-md border border-border hover:bg-accent transition-colors">
          <Settings className="w-3 h-3" />
          配置
        </button>
        <button
          disabled={provider.status === 'unconfigured'}
          className="flex-1 h-7 flex items-center justify-center gap-1 text-xs rounded-md bg-primary text-primary-foreground hover:bg-primary-hover transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Play className="w-3 h-3" />
          测试连接
        </button>
      </div>
    </div>
  );
}

function ProviderDetail({ provider }: { provider: Provider }) {
  const statusInfo = getStatusBadge(provider.status);
  const Icon = getProviderIcon(provider.type);

  return (
    <div className="flex-1 p-4 overflow-y-auto">
      {/* 头部 */}
      <div className="flex items-center gap-3 pb-3 border-b border-border">
        <div
          className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
          style={{ background: getProviderGradient(provider.type) }}
        >
          <Icon className="w-6 h-6 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-lg font-semibold text-foreground">{provider.name}</h2>
          <p className="text-xs text-muted-foreground">{provider.description}</p>
        </div>
        {statusInfo.badge && (
          <span className={`text-xs px-2 py-1 rounded ${statusInfo.badge}`}>{statusInfo.text}</span>
        )}
      </div>

      {/* 连接信息 */}
      {provider.endpoint && (
        <div className="mt-4">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            连接信息
          </h3>
          <div className="bg-muted rounded-lg p-3 space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">端点</span>
              <span className="text-foreground font-mono text-[11px]">{provider.endpoint}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">延迟</span>
              <span className="text-foreground">{formatMs(provider.latency)}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">密钥数</span>
              <span className="text-foreground">{provider.keyCount}</span>
            </div>
          </div>
        </div>
      )}

      {/* 模型列表 */}
      {provider.models.length > 0 && (
        <div className="mt-4">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            可用模型
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {provider.models.map((m) => (
              <span
                key={m}
                className="px-2 py-0.5 text-xs rounded bg-subtle text-subtle-foreground"
              >
                {m}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 统计 */}
      <div className="mt-4">
        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
          使用统计
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-muted rounded-lg p-2.5">
            <div className="text-xs font-medium text-foreground">{provider.requestCount.toLocaleString()}</div>
            <div className="text-[10px] text-muted-foreground">总请求</div>
          </div>
          <div className="bg-muted rounded-lg p-2.5">
            <div className="text-xs font-medium text-state-success">{provider.successRate}%</div>
            <div className="text-[10px] text-muted-foreground">成功率</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Sidebar Tab 1: Provider 列表 ──

function ProviderListPanel({
  providers,
  selectedId,
  onSelect,
}: {
  providers: Provider[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="flex-1 overflow-y-auto" data-scroll-region="sidebar">
      <div className="px-2 py-2 space-y-0.5">
        {providers.map((p) => (
          <ProviderItem
            key={p.id}
            provider={p}
            isSelected={selectedId === p.id}
            onClick={() => onSelect(p.id)}
          />
        ))}
      </div>
    </div>
  );
}

// ── Sidebar Tab 2: 密钥管理 ──

function KeyManagementPanel({ providers }: { providers: Provider[] }) {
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

// ── RightPanel: Provider 配置详情 ──

function ProviderConfigPanel({ provider }: { provider: Provider }) {
  const statusInfo = getStatusBadge(provider.status);
  return (
    <div className="flex flex-col h-full">
      {/* Header */}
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
      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* 基本信息 */}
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
                  <span className={`w-1.5 h-1.5 rounded-full ${statusInfo.dot}`} />
                  <span className="text-foreground">{statusInfo.text}</span>
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* 端点配置 */}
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
            <div>
              <label className="text-[10px] text-muted-foreground">API Key</label>
              <div className="flex gap-1.5 mt-1">
                <input
                  className="flex-1 h-7 px-2 text-xs rounded-md bg-input border border-border text-foreground font-mono"
                  type="password"
                  defaultValue="sk-••••••••••••••••"
                  placeholder="sk-..."
                />
                <button className="h-7 px-2 text-xs rounded-md bg-primary text-primary-foreground hover:bg-primary-hover">
                  保存
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 高级设置 */}
        <div>
          <h4 className="text-[11px] text-muted-foreground mb-2">高级设置</h4>
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-xs text-muted-foreground">请求超时 (ms)</span>
              <input className="w-20 h-6 px-2 text-xs rounded bg-input border border-border text-foreground text-right" defaultValue="30000" />
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs text-muted-foreground">最大重试次数</span>
              <input className="w-20 h-6 px-2 text-xs rounded bg-input border border-border text-foreground text-right" defaultValue="3" />
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs text-muted-foreground">速率限制 (rpm)</span>
              <input className="w-20 h-6 px-2 text-xs rounded bg-input border border-border text-foreground text-right" defaultValue="60" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── API 日志面板 ──

const MOCK_API_LOGS = [
  { time: '16:45:12', method: 'GET', path: '/api/v1/generate', status: 200, provider: 'ComfyUI', duration: '1.2s' },
  { time: '16:45:08', method: 'POST', path: '/api/v1/chat/completions', status: 200, provider: 'OpenAI', duration: '2.3s' },
  { time: '16:44:55', method: 'POST', path: '/api/v1/generate', status: 504, provider: 'SD API', duration: '超时' },
  { time: '16:44:30', method: 'GET', path: '/api/v1/models', status: 200, provider: 'Gemini', duration: '0.8s' },
  { time: '16:44:12', method: 'POST', path: '/api/v1/embeddings', status: 200, provider: 'OpenAI', duration: '0.5s' },
];

function ApiLogPanel() {
  return (
    <div className="flex-1 overflow-y-auto" data-scroll-region="primary">
      <div className="px-4 py-2">
        <div className="flex items-center gap-2 mb-2">
          <ScrollText className="w-4 h-4 text-muted-foreground" />
          <span className="text-sm font-medium text-foreground">API 请求日志</span>
          <span className="text-xs text-muted-foreground ml-auto">{MOCK_API_LOGS.length} 条记录</span>
        </div>
        <div className="space-y-0.5">
          {/* Header */}
          <div className="flex items-center gap-3 px-2 py-1 text-[10px] text-muted-foreground uppercase tracking-wider border-b border-border">
            <span className="w-[70px] shrink-0">时间</span>
            <span className="w-12 shrink-0">方法</span>
            <span className="flex-1 min-w-0">路径</span>
            <span className="w-10 shrink-0 text-right">状态</span>
            <span className="w-20 shrink-0">Provider</span>
            <span className="w-14 shrink-0 text-right">耗时</span>
          </div>
          {/* Rows */}
          {MOCK_API_LOGS.map((log, i) => (
            <div
              key={i}
              className="flex items-center gap-3 px-2 py-1 text-xs rounded hover:bg-accent/50 transition-colors"
            >
              <span className="w-[70px] shrink-0 text-muted-foreground font-mono">{log.time}</span>
              <span
                className={`w-12 shrink-0 px-1.5 py-0 rounded text-[10px] font-medium text-center ${
                  log.method === 'GET'
                    ? 'text-state-success bg-primary-muted'
                    : 'text-state-info bg-state-info/15'
                }`}
              >
                {log.method}
              </span>
              <span className="flex-1 min-w-0 truncate text-foreground font-mono text-[11px]">
                {log.path}
              </span>
              <span
                className={`w-10 shrink-0 text-right font-mono ${
                  log.status >= 400 ? 'text-state-error' : 'text-state-success'
                }`}
              >
                {log.status}
              </span>
              <span className="w-20 shrink-0 text-muted-foreground">{log.provider}</span>
              <span
                className={`w-14 shrink-0 text-right font-mono ${
                  log.duration === '超时' ? 'text-state-error' : 'text-muted-foreground'
                }`}
              >
                {log.duration}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── 主组件 ──

export default function AiServicesModule() {
  const [selectedProviderId, setSelectedProviderId] = useState<string | null>(MOCK_PROVIDERS[0]?.id ?? null);
  const [sidebarTab, setSidebarTab] = useState<'providers' | 'keys'>('providers');
  const [activeTab, setActiveTab] = useState<'services' | 'api-logs'>('services');
  const selectedProvider = MOCK_PROVIDERS.find((p) => p.id === selectedProviderId) ?? null;

  return (
    <div className="flex flex-col h-full">
      {/* Sidebar (模拟: 在此作为左侧面板, 实际由框架 Sidebar 渲染) */}
      <div className="flex flex-1 min-h-0">
        {/* 左侧面板 */}
        <div className="w-64 shrink-0 border-r border-border bg-sidebar flex flex-col">
          {/* Header */}
          <div className="h-9 shrink-0 flex items-center px-3 border-b border-border">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              AI 服务
            </span>
          </div>
          {/* Tabs */}
          <div className="flex border-b border-border shrink-0">
            <button
              onClick={() => setSidebarTab('providers')}
              className={`flex-1 h-8 text-xs font-medium border-b-2 transition-colors ${
                sidebarTab === 'providers'
                  ? 'text-foreground border-primary'
                  : 'text-muted-foreground border-transparent'
              }`}
            >
              Provider 列表
            </button>
            <button
              onClick={() => setSidebarTab('keys')}
              className={`flex-1 h-8 text-xs font-medium border-b-2 transition-colors ${
                sidebarTab === 'keys'
                  ? 'text-foreground border-primary'
                  : 'text-muted-foreground border-transparent'
              }`}
            >
              密钥管理
            </button>
          </div>
          {/* Tab Content */}
          {sidebarTab === 'providers' ? (
            <ProviderListPanel
              providers={MOCK_PROVIDERS}
              selectedId={selectedProviderId}
              onSelect={setSelectedProviderId}
            />
          ) : (
            <KeyManagementPanel providers={MOCK_PROVIDERS} />
          )}
        </div>

        {/* 中间区域 */}
        <div className="flex-1 min-w-0 flex flex-col bg-background overflow-hidden">
          {/* Tab Bar */}
          <div className="h-9 flex items-end shrink-0 bg-muted">
            <button
              onClick={() => setActiveTab('services')}
              className={`h-full px-4 text-sm flex items-center gap-2 relative truncate transition-colors ${
                activeTab === 'services' ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              AI 服务
              {activeTab === 'services' && (
                <span className="absolute top-0 left-0 right-0 h-0.5 bg-primary" />
              )}
            </button>
            <button
              onClick={() => setActiveTab('api-logs')}
              className={`h-full px-4 text-sm flex items-center gap-2 relative truncate transition-colors ${
                activeTab === 'api-logs' ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              API 日志
              {activeTab === 'api-logs' && (
                <span className="absolute top-0 left-0 right-0 h-0.5 bg-primary" />
              )}
            </button>
          </div>
          {/* Tab Content */}
          {activeTab === 'services' && (
          selectedProvider ? (
            <div className="flex-1 flex min-h-0">
              {/* Provider 卡片网格 */}
              <div className="flex-1 overflow-y-auto p-4" data-scroll-region="primary">
                <div className="grid grid-cols-2 gap-3">
                  {MOCK_PROVIDERS.map((p) => (
                    <ProviderCard
                      key={p.id}
                      provider={p}
                      isSelected={selectedProviderId === p.id}
                      onClick={() => setSelectedProviderId(p.id)}
                    />
                  ))}
                </div>
              </div>
              {/* 选中 Provider 详情 */}
              <div className="w-96 shrink-0 border-l border-border bg-card overflow-y-auto">
                <ProviderDetail provider={selectedProvider} />
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center">
                <Bot className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">选择一个 Provider 查看详情</p>
              </div>
            </div>
          )
          )}
          {activeTab === 'api-logs' && (
            <ApiLogPanel />
          )}
        </div>

        {/* RightPanel: Provider 配置 */}
        {selectedProvider && (
          <div className="w-96 shrink-0 border-l border-border bg-card hidden xl:flex flex-col">
            <ProviderConfigPanel provider={selectedProvider} />
          </div>
        )}
      </div>
    </div>
  );
}
