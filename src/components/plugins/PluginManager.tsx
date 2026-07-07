// src/components/plugins/PluginManager.tsx
// 插件管理页面 — 表格 + 搜索 + 开关 + 详情面板 + 空态

import { useState, useEffect, useCallback } from 'react';
import {
  Search,
  RefreshCw,
  PackageOpen,
  Plug,
  Circle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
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

  // 前端搜索过滤
  const filtered = plugins.filter((p) => {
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
        return <Circle className="w-3 h-3 fill-green-500 text-green-500" />;
      case 'disabled':
        return <Circle className="w-3 h-3 fill-muted-foreground text-muted-foreground" />;
      case 'incompatible':
        return <Circle className="w-3 h-3 fill-yellow-500 text-yellow-500" />;
      case 'error':
        return <Circle className="w-3 h-3 fill-red-500 text-red-500" />;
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
        <h2 className="text-lg font-semibold font-mono">插件管理</h2>
        <Button variant="outline" onClick={handleRescan}>
          <RefreshCw className="w-4 h-4 mr-2" />
          重新扫描
        </Button>
      </div>

      {/* 搜索框 */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="搜索插件..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* 表格 */}
      <div className="flex-1 overflow-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>插件名称</TableHead>
              <TableHead>版本</TableHead>
              <TableHead>状态</TableHead>
              <TableHead>权限</TableHead>
              <TableHead>操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((p) => (
              <TableRow
                key={p.id}
                className="cursor-pointer"
                onClick={() =>
                  setSelectedId(selectedId === p.id ? null : p.id)
                }
              >
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Plug className="w-4 h-4 text-muted-foreground" />
                    <div>
                      <div className="font-medium">{p.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {p.id}
                      </div>
                    </div>
                  </div>
                </TableCell>
                <TableCell>{p.version}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-1.5">
                    {statusIcon(p.status)}
                    <span className="text-sm">{statusLabel(p.status)}</span>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="text-xs text-muted-foreground max-w-[200px] truncate">
                    {p.permissions.join(', ')}
                  </div>
                </TableCell>
                <TableCell>
                  <div
                    className="flex items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Switch
                      checked={p.enabled && p.status === 'enabled'}
                      onCheckedChange={(checked) =>
                        handleToggle(p.id, checked)
                      }
                      disabled={
                        p.status === 'incompatible' || p.status === 'error'
                      }
                    />
                    <span className="text-xs text-muted-foreground">
                      {p.enabled && p.status === 'enabled' ? '禁用' : '启用'}
                    </span>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* 详情面板 */}
      {selectedId && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-mono">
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
                    {detail.description}
                  </div>
                )}
                <div>
                  <span className="font-medium">平台要求:</span>{' '}
                  {(detail.manifest_json as Record<string, unknown>)?.platform_version as string ?? '无'}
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
                    <ul className="list-disc list-inside mt-1">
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
                    <ul className="list-disc list-inside mt-1">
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
          <Circle className="w-2 h-2 fill-green-500 text-green-500" />
          已连接
        </span>
        <span>插件 {plugins.length}</span>
        <span>已启用 {enabledCount}</span>
        <span>已禁用 {disabledCount}</span>
        {errorCount > 0 && <span>错误 {errorCount}</span>}
      </div>
    </div>
  );
}
