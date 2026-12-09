import type { ReactNode } from 'react'
import { ArrowRight, Blocks, CircleCheck, TriangleAlert } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { systemStats } from '../../engine/systemStats'
import { nextAction, plural } from './nextAction'
import { Button } from '../../components/common'
import { cx } from '../../utils/format'

type Nav = (id: RouteId) => void

const TONE = {
  warning: { icon: TriangleAlert, className: 'text-amber-600' },
  neutral: { icon: Blocks, className: 'text-ink-3' },
  success: { icon: CircleCheck, className: 'text-emerald-600' },
}

export function NextAction({ onNavigate }: { onNavigate: Nav }) {
  const { active } = useDesignSystem()
  const a = nextAction(systemStats(active))
  const Icon = TONE[a.tone].icon
  return (
    <section aria-labelledby="next-action" className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-card border border-line bg-surface px-5 py-4 shadow-card">
      <Icon size={20} aria-hidden className={cx('shrink-0', TONE[a.tone].className)} />
      <div className="min-w-0 flex-1 basis-[280px]">
        <h2 id="next-action" className="text-[15px] font-semibold leading-6 text-ink">{a.title}</h2>
        <p className="text-[13px] leading-[1.5] text-ink-3">{a.detail}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {a.secondary && <Button onClick={() => onNavigate(a.secondary!.to)}>{a.secondary.label}</Button>}
        <Button variant="primary" iconRight={<ArrowRight size={14} aria-hidden />} onClick={() => onNavigate(a.primary.to)}>{a.primary.label}</Button>
      </div>
    </section>
  )
}

function Stat({ label, value, detail, to, onNavigate, warn }: { label: string; value: ReactNode; detail: string; to: RouteId; onNavigate: Nav; warn?: boolean }) {
  return (
    <li className="min-w-0 bg-surface">
      <button
        type="button"
        onClick={() => onNavigate(to)}
        className="flex h-full w-full flex-col items-start px-5 py-4 text-left outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-500"
      >
        <span className="text-[12px] font-medium text-ink-3">{label}</span>
        <span className={cx('mt-1 font-mono text-[22px] font-semibold leading-7 tabular tracking-[-0.01em]', warn ? 'text-amber-600' : 'text-ink')}>{value}</span>
        <span className="mt-0.5 text-[12px] leading-[1.45] text-ink-3">{detail}</span>
      </button>
    </li>
  )
}

/** Four numbers about the system, from the same source as the header and sidebar */
export function StatRow({ onNavigate }: { onNavigate: Nav }) {
  const { active } = useDesignSystem()
  const s = systemStats(active)
  const t = s.tokens
  const tiers = [`${t.primitive} core`, `${t.semantic} purpose`, `${t.component} component`, ...(t.custom ? [`${t.custom} custom`] : [])].join(' · ')
  return (
    <ul aria-label="System at a glance" className="mb-8 grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line shadow-card lg:grid-cols-4">
      <Stat label="Tokens" value={t.total} detail={tiers} to="tokens" onNavigate={onNavigate} />
      <Stat label="Components" value={s.components} detail={s.components ? 'chosen to ship' : 'none chosen yet'} to="components" onNavigate={onNavigate} />
      <Stat label="Contrast" value={<>{s.contrast.pass}<span className="text-ink-4">/{s.contrast.total}</span></>} detail={`pass WCAG ${s.contrast.target}${s.contrast.warn ? ` · ${plural(s.contrast.warn, 'warning')}` : ''}`} to="accessibility" onNavigate={onNavigate} />
      <Stat label="Issues" value={s.issues} detail={s.issues ? 'contrast checks fail' : 'none open'} to="accessibility" onNavigate={onNavigate} warn={s.issues > 0} />
    </ul>
  )
}
