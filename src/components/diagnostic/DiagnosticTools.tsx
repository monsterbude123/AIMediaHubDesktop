// DiagnosticTools — 诊断工具按钮组
// Phase C6: 4 按钮: 运行检测 / 导出报告 / 清理缓存 / 重启后端

import { Activity, Download, Trash2, RotateCw } from 'lucide-react';

export interface DiagnosticToolsProps {
  onRunCheck?: () => void;
  onExport?: () => void;
  onClearCache?: () => void;
  onRestart?: () => void;
  isLoading?: boolean;
}

export function DiagnosticTools({
  onRunCheck,
  onExport,
  onClearCache,
  onRestart,
  isLoading = false,
}: DiagnosticToolsProps) {
  const isDisabled = isLoading;

  const buttons: Array<{
    key: string;
    label: string;
    Icon: typeof Activity;
    onClick: (() => void) | undefined;
    danger: boolean;
  }> = [
    { key: 'run-check', label: '运行连接检测', Icon: Activity, onClick: onRunCheck, danger: false },
    { key: 'export', label: '导出诊断报告', Icon: Download, onClick: onExport, danger: false },
    { key: 'clear-cache', label: '清理缓存', Icon: Trash2, onClick: onClearCache, danger: false },
    { key: 'restart', label: '重启后端', Icon: RotateCw, onClick: onRestart, danger: true },
  ];

  return (
    <div data-testid="diagnostic-tools" className="flex gap-2">
      {buttons.map(({ key, label, Icon, onClick, danger }) => (
        <button
          key={key}
          type="button"
          data-testid={`diagnostic-tool-${key}`}
          onClick={onClick}
          disabled={isDisabled}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs border bg-card transition-colors ${
            isDisabled
              ? 'opacity-50 cursor-not-allowed'
              : 'hover:bg-accent'
          } ${
            danger
              ? 'border-[rgba(245,158,11,0.3)] text-[#F59E0B]'
              : 'border-border text-foreground'
          }`}
        >
          <Icon className="w-3.5 h-3.5" />
          {label}
        </button>
      ))}
    </div>
  );
}

export default DiagnosticTools;
