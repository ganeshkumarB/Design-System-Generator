import { cx } from '../../utils/format'

export const scoreTone = (score: number) => (score >= 90 ? 'text-emerald-700' : score >= 75 ? 'text-ink' : score >= 60 ? 'text-amber-700' : 'text-red-700')
export const scoreStroke = (score: number) => (score >= 90 ? 'stroke-emerald-500' : score >= 75 ? 'stroke-accent-600' : score >= 60 ? 'stroke-amber-500' : 'stroke-red-500')
export const scoreFill = (score: number) => (score >= 90 ? 'bg-emerald-500' : score >= 75 ? 'bg-accent-600' : score >= 60 ? 'bg-amber-500' : 'bg-red-500')
export const scoreLabel = (score: number) => (score >= 90 ? 'Excellent' : score >= 75 ? 'Good' : score >= 60 ? 'Needs attention' : 'Poor')

/** Circular score indicator; the number is the content, the ring is decoration */
export function ScoreRing({ score, size = 120, label }: { score: number; size?: number; label: string }) {
  const r = (size - 12) / 2
  const c = 2 * Math.PI * r
  const dash = (Math.max(0, Math.min(100, score)) / 100) * c
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${score} out of 100, ${scoreLabel(score).toLowerCase()}`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={8} className="stroke-slate-200" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={8} strokeLinecap="round" strokeDasharray={`${dash} ${c - dash}`} className={cx('transition-[stroke-dasharray] duration-500 motion-reduce:transition-none', scoreStroke(score))} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={cx('text-[30px] font-semibold leading-none tabular tracking-[-0.03em]', scoreTone(score))}>{score}</span>
        <span className="mt-1 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-3">/ 100</span>
      </div>
    </div>
  )
}

export function ScoreBar({ score, label, detail }: { score: number; label: string; detail?: string }) {
  return (
    <div className="flex flex-col gap-1" title={detail}>
      <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
        <span className="text-ink-2">{label}</span>
        <span className={cx('font-semibold tabular', scoreTone(score))}>{score}</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={score}>
        <div className={cx('h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none', scoreFill(score))} style={{ width: `${score}%` }} />
      </div>
    </div>
  )
}
