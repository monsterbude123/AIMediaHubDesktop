// src/shared/hooks/useHealth.ts
// Health check Hook — 自动 fetch + 30s 轮询

import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '../api-client';
import type { HealthCheckResponse } from '../types/common';

interface UseHealthReturn {
  health: HealthCheckResponse | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export function useHealth(): UseHealthReturn {
  const [health, setHealth] = useState<HealthCheckResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchHealth = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiClient.get<HealthCheckResponse>('/health');
      if (res.success && res.data) {
        setHealth(res.data);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHealth();
    const interval = setInterval(fetchHealth, 30_000);
    return () => clearInterval(interval);
  }, [fetchHealth]);

  return { health, loading, error, refetch: fetchHealth };
}
