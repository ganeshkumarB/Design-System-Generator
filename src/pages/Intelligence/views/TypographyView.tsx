import { useMemo } from 'react'
import { useDesignSystem } from '../../../store/designSystemStore'
import { Badge, Card } from '../../../components/common'
import type { AuditApi } from '../IntelligencePage'
import { IssueCard } from '../shared'
import { NoAudit } from './NoAudit'
import { cx } from '../../../utils/format'

export function TypographyView({ audit }: { audit: AuditApi }) {
  const r = audit.result
  const { active } = useDesignSystem()
  const t = active.typography
  const rows = useMemo(() => {
    const max = Math.max(...t.styles.map((s) => s.fontSize))
    return [...t.styles].sort((a, b) => b.fontSize - a.fontSize).map((s) => {
      const step = Math.round(Math.log(s.fontSize / t.baseSize) / Math.log(t.scaleRatio))
      const ideal = t.baseSize * Math.pow(t.scaleRatio, step)
      const deviation = s.fontSize - ideal
      return { ...s, step, ideal, deviation, pct: (s.fontSize / max) * 100, onScale: Math.abs(deviation) <= 1 }
    })
  }, [t])
  const weights = useMemo(() => { const m = new Map<number, number>(); for (const s of t.styles) m.set(s.fontWeight, (m.get(s.fontWeight) ?? 0) + 1); return [...m.entries()].sort((a, b) => a[0] - b[0]) }, [t])

  if (!r) return <NoAudit audit={audit} what="typography intelligence" />
  const issues = r.issues.filter((i) => i.category === 'typography')
  const body = t.styles.find((s) => s.id === 'body')

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-12 gap-4">
        <Card className="col-span-12 xl:col-span-8" title="Type scale" description={`Base ${t.baseSize}px, ratio ${t.scaleRatio}. Each style is compared with the nearest step of the modular scale; within 1px counts as on scale.`} padded={false}>
          <ul>
            {rows.map((s) => (
              <li key={s.id} className="flex items-center gap-4 border-b border-line px-5 py-2 last:border-b-0">
                <span className="w-[110px] shrink-0 text-[13px] font-medium text-ink">{s.name}</span>
                <span className="relative h-5 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <span className={cx('absolute inset-y-0 left-0 rounded-full', s.onScale ? 'bg-accent-500' : 'bg-amber-500')} style={{ width: `${s.pct}%` }} aria-hidden />
                </span>
                <span className="w-[180px] shrink-0 font-mono text-[11.5px] tabular text-ink-2">{s.fontSize}px / {s.lineHeight} · {s.fontWeight}</span>
                <span className="w-[150px] shrink-0 text-right text-[11.5px]">
                  {s.onScale ? <Badge tone="success">step {s.step >= 0 ? `+${s.step}` : s.step}</Badge> : <Badge tone="warning">{s.deviation > 0 ? '+' : ''}{s.deviation.toFixed(1)}px off step {s.step}</Badge>}
                </span>
              </li>
            ))}
          </ul>
        </Card>
        <div className="col-span-12 flex flex-col gap-4 xl:col-span-4">
          <Card title="Weight distribution" description={`${weights.length} weight${weights.length === 1 ? '' : 's'} in use`}>
            <ul className="flex flex-col gap-1.5">
              {weights.map(([w, n]) => (
                <li key={w} className="flex items-center gap-3 text-[12.5px]">
                  <span className="w-10 font-mono tabular text-ink">{w}</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-accent-500" style={{ width: `${(n / t.styles.length) * 100}%` }} /></span>
                  <span className="w-14 text-right text-ink-3">{n} style{n === 1 ? '' : 's'}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Body readability" description="Body copy is where most reading happens.">
            {body ? (
              <dl className="flex flex-col gap-1 text-[12.5px]">
                <div className="flex justify-between"><dt className="text-ink-3">Size</dt><dd className={cx('font-mono tabular', body.fontSize >= 14 ? 'text-ink' : 'text-amber-700')}>{body.fontSize}px {body.fontSize >= 16 ? '(comfortable)' : body.fontSize >= 14 ? '(dense)' : '(small)'}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-3">Line height</dt><dd className={cx('font-mono tabular', body.lineHeight >= 1.4 ? 'text-ink' : 'text-amber-700')}>{body.lineHeight}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-3">Family</dt><dd className="text-ink">{t.body.family}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-3">Headings</dt><dd className="text-ink">{t.heading.family}</dd></div>
              </dl>
            ) : <p className="text-[12.5px] text-ink-3">No body style defined.</p>}
          </Card>
        </div>
      </div>
      <section aria-labelledby="type-findings">
        <h2 id="type-findings" className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-3">Findings</h2>
        {issues.length === 0 ? <p className="text-[12.5px] text-ink-3">Hierarchy, sizes, line heights and weights are consistent. <Badge tone="success">Clean</Badge></p> : <ul className="flex flex-col gap-2">{issues.map((i) => <IssueCard key={i.id} issue={i} />)}</ul>}
      </section>
    </div>
  )
}
