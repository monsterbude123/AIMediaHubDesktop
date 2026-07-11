// src/components/bottom-panel/logs/LogsView.tsx
// 12-bottom-panel-logs: BottomPanel 日志 Tab 主容器
// 整合 LogFilterBar + LogList + LogToolbar + SseReconnectBanner
// 19-source-health-monitor: 集成 SourceHealthBanner + useSourceHealth 监听 10 source 健康度
// 通过 useLogStream Hook 统一管理数据流（SSE + 历史拉取）
// 通过 useLogFilterStore 统一管理过滤状态
//
// 数据流:
//   useLogStream() → { entries, status, bufferSize, bufferCapacity, refresh, clear, reconnect }
//   useLogFilterStore → level / sources / text / autoScroll
//   useSourceHealth() → { healthMap, detailedHealth, ... }  // 19 新增
//   ↓
//   LogFilterBar (filter inputs + 10 source 圆点)
//   SseReconnectBanner (SSE status)
//   SourceHealthBanner (10 source 健康度异常条 — 19 新增)
//   LogList (filter + render)
//   LogToolbar (count + clear + export)
//
// 设计约束（design.md D6 + domain-models.md §8）:
// - 与 panelStore 隔离（仅订阅 activeBottomPanelTab 由 BottomPanelContent 注入）
// - useLogStream 负责所有 SSE 生命周期（mount 启动，unmount 清理）
// - 客户端过滤纯客户端执行（无网络请求）

import { useCallback, useMemo } from 'react';
import LogFilterBar from './LogFilterBar';
import LogList from './LogList';
import LogToolbar from './LogToolbar';
import SseReconnectBanner from './SseReconnectBanner';
import SourceHealthBanner from './SourceHealthBanner';
import { useLogStream } from './useLogStream';
import { useLogFilterStore } from './logFilterStore';
import { useSourceHealth } from '@/hooks/useSourceHealth';
import type { GetLogsParams, LogEntry } from './types';

interface LogsViewProps {
  /** 可选：初始 entries（来自路由 state 等；默认由 useLogStream 拉取） */
  initialEntries?: LogEntry[];
  /** 可选：拉取历史的过滤参数（用于聚焦特定时间窗/级别） */
  fetchParams?: GetLogsParams;
  /** 可选：是否启用（false = 暂停订阅；用于 BottomPanel 折叠时停止 SSE） */
  enabled?: boolean;
}

export default function LogsView({
  initialEntries,
  fetchParams,
  enabled = true,
}: LogsViewProps) {
  // ── 数据流：useLogStream（封装 SSE + 历史拉取 + 去重 + 容量上限） ──
  const {
    entries,
    status,
    reconnectAttempt,
    bufferCapacity,
    refresh,
    clear,
    reconnect: reconnectStream,
  } = useLogStream({
    initialEntries,
    fetchParams,
    enabled,
  });

  // ── 过滤状态：useLogFilterStore（Zustand） ──
  const autoScroll = useLogFilterStore((s) => s.autoScroll);
  const setAutoScroll = useLogFilterStore((s) => s.setAutoScroll);

  // ── 19-source-health-monitor: 10 source 健康度监控 ──
  // healthMap 用于 LogFilterBar 圆点；detailedHealth 用于 SourceHealthBanner
  const { healthMap, detailedHealth } = useSourceHealth();

  // ── 防御性归一化：useLogStream 在 initialEntries 缺失 + 异步刷新未完成时
  // 可能瞬时返回 undefined（虽然 useState 已给空数组初值，但 props 链上不假设），
  // 一次 ?? [] 在入口集中处理，避免下游 LogList / stats 各自重复防御。
  // 回归：Round 2 修复（2026-07-10）— 见 state-card.md "LogsView 崩溃修复记录 Round 2"
  const safeEntries = entries ?? [];

  // ── 防御性归一化（Round 3, 2026-07-10）：bufferCapacity 来自 useLogStream 解构，
  // 即便 useLogStream 内部已 ?? 0 兜底，传递链上仍做一次防御以应对任何未来重构
  // （如有人误删 useLogStream 内的兜底、或新增返回路径）。bufferSize 直接用 stats.total
  // （已是 number，无需 ?? 0）。
  // 触发根因：用户最新诊断包报 TypeError: Cannot read properties of undefined
  // (reading 'toLocaleString') at LogToolbar.tsx:95/97。
  const safeBufferCapacity = bufferCapacity ?? 0;

  // ── 计算属性：日志列表统计 ──
  const stats = useMemo(() => {
    const total = safeEntries.length;
    const errors = safeEntries.filter((e) => e.level === 'error').length;
    const warnings = safeEntries.filter((e) => e.level === 'warn').length;
    return { total, errors, warnings };
  }, [safeEntries]);

  // ── 回调：清空（SSE 广播 + 本地同步） ──
  const handleClear = useCallback(async () => {
    await clear();
  }, [clear]);

  // ── 回调：导出（由 LogToolbar 内部处理 HTTP 请求） ──
  const handleExport = useCallback(
    async (_format: 'json' | 'text') => {
      // LogToolbar 已自带实现；此处留空 hook 留给未来扩展（如自定义字段过滤后导出）
      // 触发一次 refresh 确保 buffer 状态最新
      await refresh();
    },
    [refresh],
  );

  return (
    <div
      data-testid="logs-view"
      data-status={status}
      className="flex flex-col h-full w-full"
    >
      {/* 顶部：SSE 连接状态横幅（connecting/reconnecting/offline） */}
      <SseReconnectBanner
        status={status}
        reconnectAttempt={reconnectAttempt}
        onReconnect={reconnectStream}
      />

      {/* 19-source-health-monitor: 源健康度异常条（idle/unhealthy 折叠显示） */}
      <SourceHealthBanner detailedHealth={detailedHealth} />

      {/* 顶部：过滤栏 */}
      <LogFilterBar sourceHealth={healthMap} />

      {/* 中部：日志列表（flex-1 占据剩余空间） */}
      <LogList
        entries={safeEntries}
        autoScroll={autoScroll}
        onAutoScrollChange={setAutoScroll}
      />

      {/* 底部：工具栏（计数 + 清空 + 导出） */}
      <LogToolbar
        bufferSize={stats.total}
        bufferCapacity={safeBufferCapacity}
        status={status}
        onClear={handleClear}
        onExport={handleExport}
      />
    </div>
  );
}
