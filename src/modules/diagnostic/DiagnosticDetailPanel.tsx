// src/modules/diagnostic/DiagnosticDetailPanel.tsx
// RightPanel: 诊断问题详情 (26-ui-redesign)

import { Maximize2, X, RotateCw, Settings } from 'lucide-react';

// ── Mock 数据 ──

interface IssueDetail {
  title: string;
  severity: 'error' | 'warning' | 'info';
  firstSeen: string;
  lastSeen: string;
  occurrenceCount: number;
  endpoint: string;
  timeoutSetting: string;
  logs: { time: string; level: 'ERROR' | 'WARN' | 'INFO'; message: string }[];
}

const MOCK_ISSUE: IssueDetail = {
  title: 'SD API 连接超时',
  severity: 'error',
  firstSeen: '16:35:12',
  lastSeen: '16:45:00',
  occurrenceCount: 12,
  endpoint: 'https://api.example.com/v1',
  timeoutSetting: '30s',
  logs: [
    { time: '16:45:00', level: 'ERROR', message: 'ConnectionTimeout: api.example.com' },
    { time: '16:44:30', level: 'WARN', message: '重试第 3 次...' },
    { time: '16:44:00', level: 'ERROR', message: 'ConnectionRefused' },
  ],
};

// ── 颜色映射 ──

function getSeverityColor(severity: string): string {
  switch (severity) {
    case 'error': return 'text-state-error';
    case 'warning': return 'text-state-warning';
    case 'info': return 'text-state-info';
    default: return 'text-foreground';
  }
}

function getSeverityDot(severity: string): string {
  switch (severity) {
    case 'error': return 'bg-state-error';
    case 'warning': return 'bg-state-warning';
    case 'info': return 'bg-state-info';
    default: return 'bg-foreground';
  }
}

function getLogLevelColor(level: string): string {
  switch (level) {
    case 'ERROR': return 'text-state-error';
    case 'WARN': return 'text-state-warning';
    case 'INFO': return 'text-state-info';
    default: return 'text-foreground';
  }
}

function getSeverityLabel(severity: string): string {
  switch (severity) {
    case 'error': return '错误';
    case 'warning': return '警告';
    case 'info': return '信息';
    default: return severity;
  }
}

// ── 组件 ──

export default function DiagnosticDetailPanel() {
  const issue = MOCK_ISSUE;

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-border">
        <span className="text-xs font-medium text-foreground">问题详情</span>
        <div className="flex items-center gap-2">
          <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent">
            <Maximize2 className="w-3.5 h-3.5 text-muted-foreground" />
          </button>
          <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent">
            <X className="w-3.5 h-3.5 text-muted-foreground" />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 min-h-0 space-y-4">
        {/* Title */}
        <h4 className="text-sm font-semibold text-foreground">{issue.title}</h4>

        {/* Properties */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-muted-foreground">严重程度</span>
            <span className={`inline-flex items-center gap-1 text-[11px] ${getSeverityColor(issue.severity)}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${getSeverityDot(issue.severity)}`} />
              {getSeverityLabel(issue.severity)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-muted-foreground">首次出现</span>
            <span className="text-[11px] font-mono text-foreground">{issue.firstSeen}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-muted-foreground">最后出现</span>
            <span className="text-[11px] font-mono text-foreground">{issue.lastSeen}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-muted-foreground">发生次数</span>
            <span className="text-[11px] font-mono text-foreground">{issue.occurrenceCount} 次</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-muted-foreground">端点</span>
            <span className="text-[11px] font-mono text-foreground">{issue.endpoint}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-muted-foreground">超时设置</span>
            <span className="text-[11px] font-mono text-foreground">{issue.timeoutSetting}</span>
          </div>
        </div>

        {/* Error Log */}
        <div>
          <span className="text-[11px] font-medium text-muted-foreground mb-1.5 block">错误日志</span>
          <div className="rounded-md p-2.5 bg-muted font-mono text-[11px] leading-relaxed space-y-0.5">
            {issue.logs.map((log, i) => (
              <div key={i} className={getLogLevelColor(log.level)}>
                [{log.time}] {log.level.padEnd(5)} {log.message}
              </div>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-2">
          <button className="inline-flex items-center gap-1 border border-primary text-primary bg-transparent rounded px-3 h-7 text-xs hover:bg-primary/10 transition-colors">
            <RotateCw className="w-3 h-3" />
            <span>重试连接</span>
          </button>
          <button className="inline-flex items-center gap-1 border border-border text-foreground bg-card rounded px-3 h-7 text-xs hover:bg-accent transition-colors">
            <Settings className="w-3 h-3" />
            <span>编辑配置</span>
          </button>
          <button className="inline-flex items-center gap-1 border border-border text-muted-foreground bg-card rounded px-3 h-7 text-xs hover:bg-accent transition-colors">
            <span>忽略</span>
          </button>
        </div>
      </div>
    </div>
  );
}
