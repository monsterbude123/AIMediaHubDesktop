// src/pages/DiagnosticTestPage.tsx
// 诊断测试页面 — 验证 ErrorBoundary / ApiClient / Toast / 诊断包等诊断反馈功能
//
// ponytail: 后续功能测试扩展通过添加 TestSection 实现 | 触发条件: 新功能需要集成测试入口 | 添加日期: 2026-07-06

import { useState, useCallback, type ReactNode } from 'react';
import {
  Bug,
  AlertTriangle,
  WifiOff,
  Clock,
  ServerCrash,
  Copy,
  Trash2,
  Play,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { apiClient } from '../shared/api-client';
import { ErrorBoundary, ErrorFallback } from '../components/ErrorBoundary';
import {
  peekRecentIncidents,
  buildFeedbackBundle,
  serializeBundleToText,
  _resetForTest,
  type FeedbackIncident,
} from '../support/feedback';
import {
  reportApiError,
  reportUnhandledRejection,
} from '../support/feedbackNotifier';
import { ApiRequestError } from '../shared/types/common';

// ── 测试场景定义 ──

interface TestScenario {
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
  variant: 'default' | 'destructive' | 'outline' | 'secondary';
  action: () => void | Promise<void>;
}

// ── 主页面 ──

export default function DiagnosticTestPage() {
  const [incidents, setIncidents] = useState<readonly FeedbackIncident[]>([]);
  const [lastAction, setLastAction] = useState<string>('');
  const [errorBoundaryKey, setErrorBoundaryKey] = useState(0);

  const refreshIncidents = useCallback(() => {
    setIncidents(peekRecentIncidents());
  }, []);

  const clearBuffer = useCallback(() => {
    _resetForTest();
    setIncidents([]);
    toast.success('诊断缓冲已清空');
    setLastAction('清空缓冲');
  }, []);

  const copyDiagnostic = useCallback(async () => {
    try {
      const bundle = buildFeedbackBundle(__APP_VERSION__);
      const text = serializeBundleToText(bundle);
      await navigator.clipboard.writeText(text);
      toast.success('诊断包已复制到剪贴板');
      setLastAction('复制诊断包');
    } catch {
      toast.error('复制失败');
    }
  }, []);

  // ── 测试场景 ──

  const scenarios: TestScenario[] = [
    {
      id: 'network-error',
      label: '网络不可达',
      description: '触发 ApiClient 网络错误 → 诊断反馈 → Toast',
      icon: WifiOff,
      variant: 'outline',
      action: async () => {
        // 构造一个必定失败的请求（指向不存在的端口）
        const testClient = new (apiClient.constructor as new (cfg?: Partial<typeof apiClient.config>) => typeof apiClient)({
          baseUrl: 'http://127.0.0.1:19999/api/v1',
          timeout: 2000,
        });
        try {
          await testClient.get('/health');
        } catch {
          // 预期失败，诊断回调已触发
        }
        refreshIncidents();
        setLastAction('网络不可达');
      },
    },
    {
      id: 'timeout',
      label: '请求超时',
      description: '触发 ApiClient 超时 → 诊断反馈 → Toast',
      icon: Clock,
      variant: 'outline',
      action: async () => {
        const testClient = new (apiClient.constructor as new (cfg?: Partial<typeof apiClient.config>) => typeof apiClient)({
          baseUrl: 'http://127.0.0.1:18080/api/v1',
          timeout: 1, // 1ms 超时
        });
        try {
          await testClient.get('/health');
        } catch {
          // 预期超时
        }
        refreshIncidents();
        setLastAction('请求超时');
      },
    },
    {
      id: 'http-500',
      label: 'HTTP 500 错误',
      description: '构造 ApiRequestError(500) → 诊断反馈 → Toast',
      icon: ServerCrash,
      variant: 'secondary',
      action: () => {
        const error = new ApiRequestError({
          code: 500,
          severity: 'error',
          message: 'Internal Server Error',
          status: 500,
          requestId: 'test-req-001',
        });
        reportApiError(error, { method: 'POST', url: '/api/test/500' });
        refreshIncidents();
        setLastAction('HTTP 500');
      },
    },
    {
      id: 'http-422',
      label: 'HTTP 422 校验失败',
      description: '构造 ApiRequestError(422) → warning toast',
      icon: ShieldAlert,
      variant: 'secondary',
      action: () => {
        const error = new ApiRequestError({
          code: 422,
          severity: 'warning',
          message: 'Validation failed: name is required',
          status: 422,
          requestId: 'test-req-002',
        });
        reportApiError(error, { method: 'POST', url: '/api/test/422' });
        refreshIncidents();
        setLastAction('HTTP 422');
      },
    },
    {
      id: 'react-error',
      label: 'React 渲染错误',
      description: 'ErrorBoundary 捕获 → 记录 + Toast + fallback UI',
      icon: Bug,
      variant: 'destructive',
      action: () => {
        // 通过重置 ErrorBoundary key 来卸载旧实例 + 挂载新实例（含故意出错组件）
        setErrorBoundaryKey(prev => prev + 1);
        setLastAction('React 渲染错误');
      },
    },
    {
      id: 'unhandled-rejection',
      label: '未处理 Promise 拒绝',
      description: '触发 unhandledrejection → 诊断记录 + Toast',
      icon: AlertTriangle,
      variant: 'destructive',
      action: () => {
        reportUnhandledRejection(new Error('测试：未捕获的 Promise 错误'));
        refreshIncidents();
        setLastAction('未处理 Promise 拒绝');
      },
    },
    {
      id: 'dedup-test',
      label: '去重测试',
      description: '连续 3 次相同 API 错误 → 仅展示 1 次 Toast',
      icon: Play,
      variant: 'outline',
      action: () => {
        const error = new ApiRequestError({
          code: 503,
          severity: 'error',
          message: 'Service Unavailable',
          status: 503,
          requestId: 'test-req-dedup',
        });
        // 连续 3 次，去重窗口内只展示 1 次
        for (let i = 0; i < 3; i++) {
          reportApiError(error, { method: 'GET', url: '/api/test/dedup' });
        }
        refreshIncidents();
        setLastAction('去重测试 (3 次 → 1 toast)');
      },
    },
  ];

  return (
    <div className="space-y-6">
      {/* 标题 */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">诊断测试</h1>
          <p className="text-sm text-muted-foreground mt-1">
            验证诊断反馈系统各模块：ErrorBoundary / ApiClient 回调 / Toast 通知 / 去重 / 诊断包
          </p>
        </div>
        <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
          v{__APP_VERSION__}
        </span>
      </div>

      <Separator />

      {/* 测试场景面板 */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">测试场景</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {scenarios.map(scenario => (
              <TestScenarioCard
                key={scenario.id}
                scenario={scenario}
                disabled={scenario.id === 'react-error' && errorBoundaryKey > 0}
              />
            ))}
          </div>
          <p className="text-xs text-muted-foreground mt-4">
            上次操作：{lastAction || '—'}
          </p>
        </CardContent>
      </Card>

      {/* ErrorBoundary 测试区域（隔离的 ErrorBoundary） */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">ErrorBoundary 隔离测试区</CardTitle>
        </CardHeader>
        <CardContent>
          <ErrorBoundary
            key={errorBoundaryKey}
            fallback={<ErrorFallback />}
            onReset={() => setErrorBoundaryKey(0)}
          >
            {errorBoundaryKey > 0 ? (
              <CrashComponent />
            ) : (
              <p className="text-sm text-muted-foreground">
                点击上方「React 渲染错误」触发崩溃 → 观察 fallback UI → 点击「重试」恢复
              </p>
            )}
          </ErrorBoundary>
        </CardContent>
      </Card>

      {/* 诊断缓冲查看器 */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">
            诊断缓冲
            <span className="ml-2 inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
              {incidents.length} 条
            </span>
          </CardTitle>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={refreshIncidents}>
              <Play className="w-3.5 h-3.5 mr-1" />
              刷新
            </Button>
            <Button variant="outline" size="sm" onClick={copyDiagnostic}>
              <Copy className="w-3.5 h-3.5 mr-1" />
              复制诊断包
            </Button>
            <Button variant="outline" size="sm" onClick={clearBuffer}>
              <Trash2 className="w-3.5 h-3.5 mr-1" />
              清空
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {incidents.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              暂无诊断记录。点击上方测试场景触发错误。
            </p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {incidents.map((incident, i) => (
                <IncidentCard key={`${incident.timestamp}-${i}`} incident={incident} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ── 子组件 ──

function TestScenarioCard({
  scenario,
  disabled,
}: {
  scenario: TestScenario;
  disabled: boolean;
}) {
  const [running, setRunning] = useState(false);
  const Icon = scenario.icon;

  const handleClick = async () => {
    if (running || disabled) return;
    setRunning(true);
    try {
      await scenario.action();
    } finally {
      setRunning(false);
    }
  };

  return (
    <Button
      variant={scenario.variant}
      onClick={handleClick}
      disabled={disabled || running}
      className="h-auto flex-col items-start gap-2 p-4 text-left w-full"
    >
      <div className="flex items-center gap-2 w-full">
        <Icon className="w-4 h-4 shrink-0" />
        <span className="font-medium text-sm">{scenario.label}</span>
        {running && (
          <span className="ml-auto text-xs opacity-70 animate-pulse">执行中...</span>
        )}
      </div>
      <span className="text-xs opacity-70 font-normal">{scenario.description}</span>
    </Button>
  );
}

function IncidentCard({ incident }: { incident: FeedbackIncident }) {
  const levelColors: Record<string, string> = {
    error: 'border-red-500/30 bg-red-500/5',
    warning: 'border-amber-500/30 bg-amber-500/5',
    info: 'border-blue-500/30 bg-blue-500/5',
  };

  const levelBadgeColors: Record<string, string> = {
    error: 'bg-red-500/20 text-red-400',
    warning: 'bg-amber-500/20 text-amber-400',
    info: 'bg-blue-500/20 text-blue-400',
  };

  return (
    <div className={`border rounded-md p-3 text-sm ${levelColors[incident.level]}`}>
      <div className="flex items-center gap-2 mb-1 flex-wrap">
        <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${levelBadgeColors[incident.level]}`}>
          {incident.level.toUpperCase()}
        </span>
        <span className="text-xs text-muted-foreground">{incident.source}</span>
        {incident.method && incident.url && (
          <span className="text-xs font-mono text-muted-foreground">
            {incident.method} {incident.url}
          </span>
        )}
        {incident.status !== undefined && (
          <span className="text-xs text-muted-foreground">HTTP {incident.status}</span>
        )}
        <span className="text-xs text-muted-foreground ml-auto">
          {new Date(incident.timestamp).toLocaleTimeString()}
        </span>
      </div>
      <p className="text-slate-300">{incident.message}</p>
      {incident.code !== undefined && incident.code > 0 && (
        <p className="text-xs text-muted-foreground mt-0.5">错误码: {incident.code}</p>
      )}
      {incident.stack && (
        <pre className="mt-1 text-xs text-muted-foreground/60 truncate max-w-full overflow-hidden">
          {incident.stack.split('\n')[0]}
        </pre>
      )}
    </div>
  );
}

/** 故意崩溃的组件，用于测试 ErrorBoundary */
function CrashComponent(): ReactNode {
  throw new Error('测试：组件渲染异常 — 这将被 ErrorBoundary 捕获');
}
