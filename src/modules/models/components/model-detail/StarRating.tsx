// ── StarRating (T16 P0 — 1-5 星交互) ──
// 1-5 星评分,支持 readonly 模式 + hover 半选
//
// ponytail: 纯展示组件,无业务副作用 | 触发条件: 新增评分维度时扩展为 N 星
// 添加日期: 2026-07-16

import { useState } from 'react';

export interface StarRatingProps {
  value: number | null;
  onChange?: (value: number) => void;
  /** 只读模式 (展示已有评分) */
  readonly?: boolean;
  size?: 'sm' | 'md' | 'lg';
  testIdPrefix?: string;
}

const SIZE_CLASS: Record<NonNullable<StarRatingProps['size']>, string> = {
  sm: 'text-sm',
  md: 'text-base',
  lg: 'text-xl',
};

/** T16 P0: 1-5 星交互组件
 *  - 只读: 渲染实心/空心星
 *  - 可编辑: click 设置值,hover 显示临时预览
 */
export function StarRating({
  value,
  onChange,
  readonly = false,
  size = 'md',
  testIdPrefix = 'star',
}: StarRatingProps) {
  const [hover, setHover] = useState<number | null>(null);
  const display = hover ?? value ?? 0;

  return (
    <div
      className={`inline-flex items-center gap-0.5 ${SIZE_CLASS[size]}`}
      data-testid={`${testIdPrefix}-rating`}
      role={readonly ? 'img' : 'group'}
      aria-label={`评分 ${value ?? 0} / 5`}
    >
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = n <= display;
        const isHover = hover !== null && n === Math.ceil(hover);
        return (
          <button
            key={n}
            type="button"
            disabled={readonly}
            onClick={() => onChange?.(n)}
            onMouseEnter={() => !readonly && setHover(n)}
            onMouseLeave={() => !readonly && setHover(null)}
            className={[
              'cursor-pointer leading-none transition-colors',
              readonly ? 'cursor-default' : 'hover:scale-110',
              filled ? 'text-yellow-500' : 'text-slate-600',
              isHover ? 'opacity-80' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            data-testid={`${testIdPrefix}-star-${n}`}
            data-filled={filled}
            aria-label={`${n} 星`}
            aria-pressed={!readonly && value === n}
          >
            {filled ? '★' : '☆'}
          </button>
        );
      })}
      {value !== null && !readonly && (
        <span className="ml-1 text-xs text-muted-foreground" data-testid={`${testIdPrefix}-value`}>
          {value.toFixed(1)}
        </span>
      )}
    </div>
  );
}
