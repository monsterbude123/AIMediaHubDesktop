// StatusBar — 状态栏 (h-7)
// Phase 2: Props 化 — connectionStatus, mountPoints, version
// 原型对齐: contract component-props.md §5

import { ConnectionStatus } from '@/components/00-foundation/ConnectionStatus';
import type { ConnectionStatusType } from '@/components/00-foundation/ConnectionStatus';

export interface StatusBarProps {
  connectionStatus: 'connected' | 'degraded' | 'disconnected';
  mountPoints: number;
  version: string;
}

export default function StatusBar({ connectionStatus, mountPoints, version }: StatusBarProps) {
  return (
    <footer
      className="h-7 shrink-0 flex items-center px-3 gap-4 border-t bg-card border-border text-[11px]"
      role="contentinfo"
    >
      <ConnectionStatus status={connectionStatus as ConnectionStatusType} />
      <span className="text-muted-foreground">挂载点: {mountPoints}</span>
      <div className="flex-1" />
      <span className="text-muted-foreground">{`AIGC Media Hub v${version}`}</span>
      <span className="text-muted-foreground">UTF-8 | Ln 1, Col 1</span>
    </footer>
  );
}
