// ConnectionStatus — 连接状态指示器
// 原型: ui-ux-logic.md §1 StatusBar/ConnectionStatus §2.1 全局状态

export type ConnectionStatusType = 'connected' | 'degraded' | 'disconnected';

const STATUS_CONFIG: Record<
  ConnectionStatusType,
  { dotClass: string; label: string }
> = {
  connected: { dotClass: 'bg-state-success', label: '就绪' },
  degraded: { dotClass: 'bg-state-warning', label: '降级' },
  disconnected: { dotClass: 'bg-state-error', label: '离线' },
};

export interface ConnectionStatusProps {
  status: ConnectionStatusType;
}

export function ConnectionStatus({ status }: ConnectionStatusProps) {
  const config = STATUS_CONFIG[status];

  return (
    <span className="flex items-center gap-1.5" aria-label={`连接状态: ${config.label}`}>
      <span
        className={`w-2 h-2 rounded-full ${config.dotClass}`}
        aria-hidden="true"
      />
      <span className="text-[11px] text-muted-foreground">{config.label}</span>
    </span>
  );
}
