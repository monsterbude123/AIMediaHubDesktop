// src/shared/hooks/usePlugin.ts
// 插件自管理 Hook

import { useState, useEffect, useCallback } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { apiClient } from '../api-client';
import { usePluginStore, selectEnabledPlugins } from '../stores/pluginStore';
import type { PluginInfo, PluginDetail } from '../types/plugin';

interface UsePluginReturn {
  plugin: PluginDetail | null;
  enabledPlugins: PluginInfo[];
  loading: boolean;
  error: string | null;
  toggle: (enabled: boolean) => Promise<void>;
  rescan: () => Promise<void>;
}

export function usePlugin(pluginId?: string): UsePluginReturn {
  const [plugin, setPlugin] = useState<PluginDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enabledPlugins = usePluginStore(useShallow(selectEnabledPlugins));
  const updatePlugin = usePluginStore((s) => s.updatePlugin);

  const fetchPlugin = useCallback(async () => {
    if (!pluginId) return;
    try {
      setLoading(true);
      setError(null);
      const res = await apiClient.get<PluginDetail>(`/plugins/${pluginId}`);
      if (res.success && res.data) {
        setPlugin(res.data);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, [pluginId]);

  useEffect(() => {
    fetchPlugin();
  }, [fetchPlugin]);

  const toggle = useCallback(
    async (enabled: boolean) => {
      if (!pluginId) return;
      const res = await apiClient.post<PluginInfo>(`/plugins/${pluginId}/toggle`, {
        enabled,
      });
      if (res.success && res.data) {
        setPlugin((prev) => (prev ? { ...prev, ...res.data! } : null));
        updatePlugin(pluginId, { enabled, status: res.data!.status });
      }
    },
    [pluginId, updatePlugin],
  );

  const rescan = useCallback(async () => {
    await apiClient.post('/plugins/rescan');
    await fetchPlugin();
  }, [fetchPlugin]);

  return { plugin, enabledPlugins, loading, error, toggle, rescan };
}
