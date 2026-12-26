import { toBnNum } from '../../lib/prepThemes'

export interface MasteryRingProps {
  percent: number
  size?: 'sm' | 'md' | 'lg'
  strokeClass?: string
  label?: string
  className?: string
}

const SIZE_CONFIG = {
  sm: {
    dim: 40,
    strokeWidth: 3.75,
    textClass: 'text-[10px]',
  },
  md: {
    dim: 56,
    strokeWidth: 4.5,
    textClass: 'text-xs',
  },
  lg: {
    dim: 76,
    strokeWidth: 5.5,
    textClass: 'text-base',
  },
} as const

export function MasteryRing({
  percent,
  size = 'md',
  strokeClass = 'stroke-teal-600 dark:stroke-teal-400',
  label,
  className = '',
}: MasteryRingProps) {
  const safePercent = Number.isFinite(percent)
    ? Math.max(0, Math.min(100, percent))
    : 0
  const rounded = Math.round(safePercent)
  const { dim, strokeWidth, textClass } = SIZE_CONFIG[size]

  const center = dim / 2
  const radius = (dim - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference * (1 - safePercent / 100)

  return (
    <div
      className={`inline-flex flex-col items-center gap-1 shrink-0 ${className}`}
      role="progressbar"
      aria-valuenow={rounded}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label ? `${label}: ${rounded}%` : `দক্ষতা ${rounded}%`}
    >
      <div
        className="relative inline-flex items-center justify-center"
        style={{ width: dim, height: dim }}
      >
        <svg
          width={dim}
          height={dim}
          viewBox={`0 0 ${dim} ${dim}`}
          className="-rotate-90 overflow-visible"
          aria-hidden="true"
        >
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            className="stroke-stone-200/90 dark:stroke-slate-700/80"
          />
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className={`${strokeClass} transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none`}
          />
        </svg>

        <span
          className={`pointer-events-none absolute inset-0 flex items-center justify-center font-mono font-bold leading-none tracking-tight text-[var(--ink-primary)] ${textClass}`}
        >
          {toBnNum(rounded)}%
        </span>
      </div>

      {label && (
        <span className="max-w-[92px] text-center text-[11px] font-medium leading-tight text-[var(--ink-secondary)]">
          {label}
        </span>
      )}
    </div>
  )
}
