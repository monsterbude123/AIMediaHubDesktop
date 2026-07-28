// StatusBar — 状态栏 (h-7)
// Phase 2: Props 化 — connectionStatus, mountPoints, version
// Phase C7: 诊断状态集成 — green dot + "已连接" / yellow + "断开" + 服务计数
// 原型对齐: contract component-props.md §5

export interface StatusBarProps {
  connectionStatus: 'connected' | 'degraded' | 'disconnected';
  mountPoints: number;
  version: string;
  /** C7: 诊断 — 服务健康计数 (healthy / total) */
  serviceCount?: { healthy: number; total: number };
}

const CONNECTION_CONFIG: Record<string, { dotClass: string; label: string }> = {
  connected: { dotClass: 'bg-[#22C55E]', label: '已连接' },
  degraded: { dotClass: 'bg-[#F59E0B]', label: '降级' },
  disconnected: { dotClass: 'bg-[#EF4444]', label: '断开' },
};

export default function StatusBar({
  connectionStatus,
  mountPoints,
  version,
  serviceCount,
}: StatusBarProps) {
  const conn = CONNECTION_CONFIG[connectionStatus] ?? CONNECTION_CONFIG.disconnected;

  return (
    <footer
      data-testid="statusbar"
      data-connection-status={connectionStatus}
      className="h-7 shrink-0 flex items-center px-3 gap-4 border-t bg-card border-border text-[11px]"
      role="contentinfo"
      tabIndex={-1}
    >
      {/* C7: 诊断连接状态 (green dot + label) */}
      <div
        className="flex items-center gap-1.5"
        aria-label={`连接状态: ${conn.label}`}
        data-testid={`connection-status-${connectionStatus === 'connected' ? 'online' : connectionStatus}`}
      >
        <span
          data-testid="statusbar-connection-dot"
          className={`inline-block w-2 h-2 rounded-full ${conn.dotClass}`}
        />
        <span className="text-muted-foreground">{conn.label}</span>
      </div>

      {/* C7: 服务计数 */}
      {serviceCount && (
        <span className="text-muted-foreground">
          服务: {serviceCount.healthy}/{serviceCount.total}
        </span>
      )}

      <span className="text-muted-foreground">挂载点: {mountPoints}</span>
      <div className="flex-1" />
      <span className="text-muted-foreground">{`AIGC Media Hub v${version}`}</span>
      <span className="text-muted-foreground">UTF-8 | Ln 1, Col 1</span>
    </footer>
  );
}