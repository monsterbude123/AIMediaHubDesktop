// src/components/plugins/PluginManager.tsx
// 插件管理页面 — T7 视觉对齐: 表格 → 卡片布局 + Toggle 语义 Token + 图标渐变背景
// ponytail: 纯视觉对齐，不改变数据流 | 添加日期: 2026-07-21

import { useState, useEffect, useCallback } from 'react';
import {
  Search,
  RefreshCw,
  PackageOpen,
  Plug,
  Circle,
  Download,
  User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { apiClient } from '@shared/api-client';
import { usePluginStore } from '@shared/stores/pluginStore';
import type { PluginInfo, PluginDetail, PluginTagDimension, RescanResult } from '@shared/types/plugin';

export default function PluginManager() {
  const { plugins, setPlugins, updatePlugin, loading, setLoading } =
    usePluginStore();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<PluginDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [filterStatus, setFilterStatus] = useState<'all' | 'enabled' | 'disabled' | 'error'>('all');

  // 初始加载插件列表
  const fetchPlugins = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiClient.get<PluginInfo[]>('/plugins');
      if (res.success && res.data) {
        setPlugins(res.data);
      }
    } catch {
      // 静默处理
    } finally {
      setLoading(false);
    }
  }, [setPlugins, setLoading]);

  useEffect(() => {
    fetchPlugins();
  }, [fetchPlugins]);

  // 加载插件详情
  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    const fetchDetail = async () => {
      setDetailLoading(true);
      try {
        const res = await apiClient.get<PluginDetail>(`/plugins/${selectedId}`);
        if (!cancelled && res.success && res.data) {
          setDetail(res.data);
        }
      } catch {
        if (!cancelled) setDetail(null);
      } finally {
        if (!cancelled) setDetailLoading(false);
      }
    };
    fetchDetail();
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  // 启用/禁用切换
  const handleToggle = async (id: string, enabled: boolean) => {
    try {
      const res = await apiClient.post<PluginInfo>(`/plugins/${id}/toggle`, {
        enabled,
      });
      if (res.success && res.data) {
        updatePlugin(id, { enabled, status: res.data.status });
      }
    } catch {
      // 静默处理
    }
  };

  // 重新扫描
  const handleRescan = async () => {
    try {
      await apiClient.post<RescanResult>('/plugins/rescan');
      await fetchPlugins();
    } catch {
      // 静默处理
    }
  };

  // 前端搜索过滤 + 状态筛选
  const filtered = plugins.filter((p) => {
    if (filterStatus === 'enabled' && !(p.enabled && p.status === 'enabled')) return false;
    if (filterStatus === 'disabled' && (p.enabled || p.status !== 'disabled')) return false;
    if (filterStatus === 'error' && p.status !== 'error') return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return p.id.toLowerCase().includes(q) || p.name.toLowerCase().includes(q);
  });

  const enabledCount = plugins.filter(
    (p) => p.enabled && p.status === 'enabled',
  ).length;
  const disabledCount = plugins.filter(
    (p) => !p.enabled || p.status === 'disabled',
  ).length;
  const errorCount = plugins.filter((p) => p.status === 'error').length;

  // 状态图标
  const statusIcon = (status: string) => {
    switch (status) {
      case 'enabled':
        return <Circle className="w-2 h-2 fill-state-success text-state-success" />;
      case 'disabled':
        return <Circle className="w-2 h-2 fill-muted-foreground/50 text-muted-foreground/50" />;
      case 'incompatible':
        return <Circle className="w-2 h-2 fill-state-warning text-state-warning" />;
      case 'error':
        return <Circle className="w-2 h-2 fill-state-error text-state-error" />;
      default:
        return null;
    }
  };

  const statusLabel = (status: string) => {
    switch (status) {
      case 'enabled':
        return '已启用';
      case 'disabled':
        return '已禁用';
      case 'incompatible':
        return '不兼容';
      case 'error':
        return '错误';
      default:
        return status;
    }
  };

  // 图标渐变背景
  const iconGradient = 'bg-gradient-to-br from-primary/20 to-state-info/20';

  // 空态
  if (!loading && plugins.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full">
        <Card className="max-w-md">
          <CardHeader className="items-center text-center">
            <PackageOpen className="w-12 h-12 text-muted-foreground mb-2" />
            <CardTitle>暂无插件</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-center">
            <p className="text-muted-foreground">
              将插件目录放入 <code className="text-xs bg-muted px-1 py-0.5 rounded">src/plugins/</code> 后点击扫描
            </p>
            <Button onClick={handleRescan}>
              <RefreshCw className="w-4 h-4 mr-2" />
              扫描插件
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full p-6 gap-4">
      {/* 头部 */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-foreground">插件管理</h2>
        <Button variant="outline" size="sm" onClick={handleRescan}>
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
          重新扫描
        </Button>
      </div>

      {/* 搜索 + 筛选栏 */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <Input
            className="pl-8 h-8 text-sm"
            placeholder="搜索插件..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-1">
          {[
            { key: 'all', label: '全部' },
            { key: 'enabled', label: '已启用' },
            { key: 'disabled', label: '已禁用' },
            { key: 'error', label: '有错误' },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilterStatus(f.key as typeof filterStatus)}
              className={cn(
                'px-2.5 py-1 rounded-md text-xs transition-colors',
                filterStatus === f.key
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* T7: 卡片网格布局 */}
      <div className="flex-1 overflow-auto">
        <div className="grid grid-cols-2 gap-3" data-testid="plugin-cards">
          {filtered.map((p) => {
            const isSelected = selectedId === p.id;
            return (
              <div
                key={p.id}
                onClick={() => setSelectedId(isSelected ? null : p.id)}
                className={cn(
                  'p-4 bg-card border rounded-lg cursor-pointer transition-colors',
                  isSelected ? 'border-primary' : 'border-border hover:border-border-strong',
                )}
                data-testid={`plugin-card-${p.id}`}
              >
                <div className="flex items-start gap-3">
                  {/* 图标 — 渐变背景 */}
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${iconGradient}`}>
                    <Plug className="w-5 h-5 text-primary" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-sm font-medium text-foreground truncate">{p.name}</span>
                      <span className="text-xs text-muted-foreground shrink-0">v{p.version}</span>
                    </div>
                    <div className="flex items-center gap-2 mb-1.5">
                      {statusIcon(p.status)}
                      <span className="text-xs text-muted-foreground">{statusLabel(p.status)}</span>
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-2 mb-2">
                      {p.id}
                    </p>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <User className="w-3 h-3" />
                        {p.name}
                      </span>
                      <span className="flex items-center gap-1">
                        <Download className="w-3 h-3" />
                        {p.version}
                      </span>
                    </div>
                  </div>

                  {/* Toggle 开关 — w-8 h-4 */}
                  <div className="shrink-0 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={p.enabled && p.status === 'enabled'}
                      disabled={p.status === 'incompatible' || p.status === 'error'}
                      onClick={() => handleToggle(p.id, !(p.enabled && p.status === 'enabled'))}
                      className={cn(
                        'relative inline-flex items-center w-8 h-4 rounded-full transition-colors',
                        'disabled:opacity-40 disabled:cursor-not-allowed',
                        p.enabled && p.status === 'enabled'
                          ? 'bg-primary'
                          : 'bg-muted',
                      )}
                    >
                      <span
                        className={cn(
                          'inline-block w-3 h-3 bg-background rounded-full transition-all shadow-sm',
                          p.enabled && p.status === 'enabled' ? 'translate-x-[18px]' : 'translate-x-[2px]',
                        )}
                      />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 详情面板 */}
      {selectedId && (
        <Card className="shrink-0">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              {detail?.name ?? selectedId} · 详情
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {detailLoading ? (
              <p className="text-muted-foreground">加载中...</p>
            ) : detail ? (
              <>
                {detail.description && (
                  <div>
                    <span className="font-medium">描述:</span>{' '}
                    <span className="text-muted-foreground">{detail.description}</span>
                  </div>
                )}
                <div>
                  <span className="font-medium">平台要求:</span>{' '}
                  <span className="text-muted-foreground">
                    {(detail.manifest_json as Record<string, unknown>)?.platform_version as string ?? '无'}
                  </span>
                </div>
                {detail.data_dir && (
                  <div>
                    <span className="font-medium">数据目录:</span>{' '}
                    <code className="text-xs bg-muted px-1 py-0.5 rounded">
                      {detail.data_dir}
                    </code>
                  </div>
                )}
                {detail.tag_dimensions.length > 0 && (
                  <div>
                    <span className="font-medium">标签维度:</span>
                    <ul className="list-disc list-inside mt-1 text-muted-foreground">
                      {detail.tag_dimensions.map((dim: PluginTagDimension) => (
                        <li key={dim.key}>
                          {dim.name} ({dim.key}):{' '}
                          {dim.preset_values.join(', ')}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {detail.ui_contributions && (
                  <div>
                    <span className="font-medium">UI 贡献:</span>
                    <ul className="list-disc list-inside mt-1 text-muted-foreground">
                      {detail.ui_contributions.sidebar_menu && (
                        <li>
                          侧边栏菜单: &quot;
                          {detail.ui_contributions.sidebar_menu.label}
                          &quot; (icon:{' '}
                          {detail.ui_contributions.sidebar_menu.icon}, order:{' '}
                          {detail.ui_contributions.sidebar_menu.order})
                        </li>
                      )}
                      {detail.ui_contributions.routes && (
                        <li>
                          路由:{' '}
                          {detail.ui_contributions.routes.join(', ')}
                        </li>
                      )}
                    </ul>
                  </div>
                )}
                <div className="text-xs text-muted-foreground">
                  安装时间: {detail.installed_at} | 更新时间:{' '}
                  {detail.updated_at}
                </div>
                <div className="flex gap-2 pt-2">
                  <Button
                    size="sm"
                    variant={
                      detail.enabled && detail.status === 'enabled'
                        ? 'destructive'
                        : 'default'
                    }
                    onClick={() =>
                      handleToggle(
                        detail.id,
                        !(detail.enabled && detail.status === 'enabled'),
                      )
                    }
                  >
                    {detail.enabled && detail.status === 'enabled'
                      ? '禁用'
                      : '启用'}
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-muted-foreground">无法加载详情</p>
            )}
          </CardContent>
        </Card>
      )}

      {/* 状态栏 */}
      <div className="flex items-center gap-4 text-xs text-muted-foreground border-t border-border pt-2">
        <span className="flex items-center gap-1">
          <Circle className="w-2 h-2 fill-state-success text-state-success" />
          已连接
        </span>
        <span>插件 {plugins.length}</span>
        <span>已启用 {enabledCount}</span>
        <span>已禁用 {disabledCount}</span>
        {errorCount > 0 && <span className="text-state-error">错误 {errorCount}</span>}
      </div>
    </div>
  );
}
