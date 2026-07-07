// src/components/plugins/PluginOutlet.tsx
// 插件路由出口 — ErrorBoundary + Suspense + 空态

import { Component, Suspense, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { usePluginStore } from '@shared/stores/pluginStore';

// ── ErrorBoundary ──

interface ErrorBoundaryProps {
  children: ReactNode;
  pluginId?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class PluginErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center h-full">
          <Card className="max-w-md">
            <CardHeader className="items-center text-center">
              <AlertTriangle className="w-12 h-12 text-red-500 mb-2" />
              <CardTitle>插件崩溃</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-center">
              <p className="text-muted-foreground">
                插件 <strong>{this.props.pluginId ?? 'unknown'}</strong> 运行时发生错误
              </p>
              <p className="text-xs text-red-400 font-mono">
                {this.state.error?.message ?? 'Unknown error'}
              </p>
              <Button
                variant="outline"
                onClick={() => this.setState({ hasError: false, error: null })}
              >
                重试
              </Button>
            </CardContent>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}

// ── PluginOutlet ──

export default function PluginOutlet() {
  const { pluginId } = useParams<{ pluginId: string }>();
  const plugin = usePluginStore((s) => (pluginId ? s.getPluginById(pluginId) : undefined));

  // 未启用
  if (plugin && (!plugin.enabled || plugin.status !== 'enabled')) {
    return (
      <div className="flex flex-col items-center justify-center h-full">
        <Card className="max-w-md">
          <CardHeader className="items-center text-center">
            <AlertTriangle className="w-12 h-12 text-yellow-500 mb-2" />
            <CardTitle>插件未启用</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-center">
            <p className="text-muted-foreground">
              请在插件管理中启用该插件后访问
            </p>
            <Button onClick={() => window.location.hash = '/plugins'}>
              前往插件管理
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // 无内容（占位）
  if (!plugin) {
    return (
      <div className="flex flex-col items-center justify-center h-full">
        <Card className="max-w-md">
          <CardHeader className="items-center text-center">
            <AlertTriangle className="w-12 h-12 text-muted-foreground mb-2" />
            <CardTitle>插件未找到</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-center">
            <p className="text-muted-foreground">
              插件 <strong>{pluginId}</strong> 不存在或已被移除
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <PluginErrorBoundary pluginId={pluginId}>
      <Suspense
        fallback={
          <div className="flex items-center justify-center h-full">
            <p className="text-muted-foreground">加载插件...</p>
          </div>
        }
      >
        <div className="flex flex-col items-center justify-center h-full p-6">
          <Card className="max-w-md w-full">
            <CardHeader className="items-center text-center">
              <CardTitle className="font-mono">{plugin.name}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-center">
              <p className="text-muted-foreground">
                插件组件加载区域
              </p>
              <p className="text-xs text-muted-foreground">
                版本: {plugin.version} | 状态: {plugin.status}
              </p>
            </CardContent>
          </Card>
        </div>
      </Suspense>
    </PluginErrorBoundary>
  );
}
