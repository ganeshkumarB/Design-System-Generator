import { Check, Loader2 } from 'lucide-react'
import type { AnalysisProgress as Progress, AnalysisStage } from '../types/analyzer.types'
import { cx } from '../../utils/format'

const STAGES: Array<{ id: AnalysisStage; label: string }> = [
  { id: 'decode', label: 'Decode' }, { id: 'colors', label: 'Colours' }, { id: 'typography', label: 'Typography' }, { id: 'components', label: 'Components' }, { id: 'layout', label: 'Layout' }, { id: 'style', label: 'Style' },
]

export function AnalysisProgress({ progress }: { progress: Progress }) {
  const idx = STAGES.findIndex((s) => s.id === progress.stage)
  const done = progress.stage === 'done'
  return (
    <div className="rounded-card border border-line bg-surface p-4" role="status" aria-live="polite">
      <div className="mb-2 flex items-center justify-between gap-3 text-[13px]">
        <span className="inline-flex items-center gap-2 text-ink">{done ? <Check size={14} className="text-emerald-600" aria-hidden /> : <Loader2 size={14} className="animate-spin text-accent-600" aria-hidden />}{progress.message}</span>
        <span className="font-mono text-[12px] tabular text-ink-3">{progress.pct}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200" aria-hidden>
        <div className="h-full rounded-full bg-accent-600 transition-[width] duration-200 motion-reduce:transition-none" style={{ width: `${progress.pct}%` }} />
      </div>
      <ol className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px]">
        {STAGES.map((s, i) => {
          const state = done || i < idx || (progress.stage === 'merge') ? 'done' : i === idx ? 'active' : 'todo'
          return <li key={s.id} className={cx('inline-flex items-center gap-1', state === 'done' ? 'text-emerald-700' : state === 'active' ? 'font-medium text-ink' : 'text-ink-4')}>{state === 'done' ? <Check size={11} aria-hidden /> : <span className={cx('inline-block h-1.5 w-1.5 rounded-full', state === 'active' ? 'bg-accent-600' : 'bg-slate-300 dark:bg-slate-500')} aria-hidden />}{s.label}</li>
        })}
      </ol>
      <p className="mt-2 text-[11.5px] text-ink-4">Everything runs in this tab. No pixels leave your browser.</p>
    </div>
  )
}
