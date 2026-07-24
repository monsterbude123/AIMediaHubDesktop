// ── ViewModeSwitcher (T13 P0 — D6 3 视图模式切换) ──
// 3 选项: grouped / list / grid（D6 决策）
//
// ponytail: 纯展示切换器,受控组件 | 触发条件: 新增视图模式时扩展 option
// 添加日期: 2026-07-16

export type ViewMode = 'grouped' | 'list' | 'grid';

export interface ViewModeSwitcherProps {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
  /** 可选 disabled（如数据加载中） */
  disabled?: boolean;
}

const OPTIONS: Array<{ value: ViewMode; label: string; icon: string; testId: string }> = [
  { value: 'grouped', label: '分组', icon: '⊟', testId: 'view-grouped' },
  { value: 'list', label: '列表', icon: '☰', testId: 'view-list' },
  { value: 'grid', label: '网格', icon: '⊞', testId: 'view-grid' },
];

/** T13 P0: 3 选项视图切换器
 *  - 单一受控组件
 *  - data-testid 复用 V2 `view-mode-toggle` 容器 + 每个 option testid
 */
export function ViewModeSwitcher({ value, onChange, disabled }: ViewModeSwitcherProps) {
  return (
    <div
      className="flex rounded border border-border text-xs"
      data-testid="view-mode-toggle"
      role="group"
      aria-label="视图模式"
    >
      {OPTIONS.map((opt, idx) => {
        const active = value === opt.value;
        const isFirst = idx === 0;
        const isLast = idx === OPTIONS.length - 1;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            disabled={disabled}
            className={[
              isFirst ? 'rounded-l' : '',
              isLast ? 'rounded-r' : '',
              'px-2 py-1 transition-colors',
              active
                ? 'bg-primary-muted text-primary'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground',
              disabled ? 'opacity-50' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            data-testid={opt.testId}
            aria-pressed={active}
          >
            {opt.icon} {opt.label}
          </button>
        );
      })}
    </div>
  );
}
