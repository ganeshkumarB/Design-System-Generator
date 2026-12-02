import type { Confidence } from '../types/analyzer.types'
import { Badge } from '../../components/common'

export function ConfidenceBadge({ c, compact }: { c: Confidence | { score: number; label: Confidence['label']; reasons?: string[] }; compact?: boolean }) {
  const tone = c.label === 'high' ? 'success' : c.label === 'medium' ? 'warning' : 'danger'
  const title = 'reasons' in c && c.reasons?.length ? c.reasons.join(' · ') : undefined
  return <span title={title} className="inline-flex shrink-0"><Badge tone={tone}>{compact ? '' : 'Confidence '}{c.label} · {Math.round(c.score * 100)}%</Badge></span>
}

export function ConfidenceBar({ score, label }: { score: number; label: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, score)) * 100)
  return (
    <div className="flex items-center gap-2 text-[12px]" title={`${label}: ${pct}%`}>
      <span className="w-[110px] shrink-0 text-ink-2">{label}</span>
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label={`${label} confidence`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <span className={`block h-full rounded-full ${pct >= 75 ? 'bg-emerald-500' : pct >= 45 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${pct}%` }} />
      </span>
      <span className="w-10 text-right font-mono tabular text-ink-3">{pct}%</span>
    </div>
  )
}
