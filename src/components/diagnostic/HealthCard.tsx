// HealthCard — 诊断健康状态卡片
// Phase C1: 3×2 grid 内的单卡，4 种颜色变体

export type HealthCardStatus = 'green' | 'amber' | 'red' | 'gray';

export interface HealthCardProps {
  source: string;
  label: string;
  status: HealthCardStatus;
  description?: string;
  detail?: string;
  onClick?: () => void;
}

const DOT_COLOR_MAP: Record<HealthCardStatus, string> = {
  green: 'bg-[#22C55E]',
  amber: 'bg-[#F59E0B]',
  red: 'bg-[#EF4444]',
  gray: 'bg-muted-foreground',
};

const STATUS_TEXT_MAP: Record<HealthCardStatus, string> = {
  green: '正常',
  amber: '警告',
  red: '异常',
  gray: '未知',
};

const BORDER_MAP: Record<HealthCardStatus, string> = {
  red: 'rgba(239,68,68,0.3)',
  green: '',
  amber: '',
  gray: '',
};

export function HealthCard({
  source,
  label,
  status,
  description,
  detail,
  onClick,
}: HealthCardProps) {
  const isClickable = !!onClick;
  const borderColor = BORDER_MAP[status];

  return (
    <button
      type="button"
      data-testid={`health-card-${source}`}
      data-status={status}
      onClick={onClick}
      disabled={!isClickable}
      aria-label={`${label} 健康状态 ${STATUS_TEXT_MAP[status]}`}
      className="flex flex-col gap-1.5 p-3 rounded-md border bg-card text-left transition-colors hover:bg-accent"
      style={borderColor ? { borderColor } : { borderColor: 'var(--color-border)' }}
    >
      {/* 标签 + dot */}
      <div className="flex items-center gap-1.5">
        <span className="text-xs text-muted-foreground truncate">{label}</span>
        <span
          data-testid={`health-card-dot-${source}`}
          className={`inline-block w-2.5 h-2.5 rounded-full shrink-0 ${DOT_COLOR_MAP[status]}`}
        />
      </div>

      {/* 状态文字 */}
      <span className="text-sm font-semibold">{STATUS_TEXT_MAP[status]}</span>

      {/* 描述 (最多 2 行) */}
      {description && (
        <p className="text-[11px] text-muted-foreground leading-tight line-clamp-2">
          {description}
        </p>
      )}

      {/* 详情 (额外行) */}
      {detail && (
        <p className="text-[11px] text-muted-foreground/70 leading-tight line-clamp-2">
          {detail}
        </p>
      )}
    </button>
  );
}

export default HealthCard;
