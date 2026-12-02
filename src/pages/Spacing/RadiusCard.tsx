import { Lock } from 'lucide-react'
import { Card, DsPreview, NumberInput } from '../../components/common'
import { useDesignSystem } from '../../store/designSystemStore'

export function RadiusCard() {
  const { active, updateActive } = useDesignSystem()
  const setValue = (id: string, value: number) =>
    updateActive((ds) => ({ ...ds, radius: ds.radius.map((r) => (r.id === id ? { ...r, value: Math.min(64, Math.max(0, Math.round(value))) } : r)) }))

  return (
    <Card title="Radius" description="Corner radii from none to pill. Edits apply to every component preview." padded={false}>
      <ul className="divide-y divide-line" aria-label="Radius tokens">
        {active.radius.map((r) => {
          const pill = r.id === 'full' || r.value >= 9999
          return (
            <li key={r.id} className="flex items-center gap-3 px-5 py-2">
              <div className="w-[104px] min-w-0">
                <p className="truncate text-[13px] font-medium text-ink">{r.name}</p>
                <code className="font-mono text-[11px] text-ink-3">--radius-{r.id}</code>
              </div>
              <div className="w-[104px]">
                {pill ? (
                  <span className="flex h-8 items-center gap-1.5 rounded-control border border-line bg-slate-50 px-2.5 text-[12.5px] text-ink-3" title="The full radius is always a pill">
                    <Lock size={12} aria-hidden /> pill
                  </span>
                ) : (
                  <NumberInput inputSize="sm" unit="px" min={0} max={64} step={1} value={r.value} aria-label={`${r.name} radius in pixels`} onChange={(v) => setValue(r.id, v)} />
                )}
              </div>
              <DsPreview ds={active} bare className="ml-auto flex h-12 w-12 items-center justify-center">
                <div className="h-12 w-12" style={{ borderRadius: `var(--ds-radius-${r.id})`, border: '1px solid var(--ds-color-border-strong)', background: 'var(--ds-color-surface-default)' }} aria-hidden />
              </DsPreview>
            </li>
          )
        })}
      </ul>
      <div className="border-t border-line px-5 py-3">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">In context</p>
        <DsPreview ds={active} className="rounded-[10px] p-4">
          <div className="ds-card" style={{ borderRadius: 'var(--ds-radius-lg)' }}>
            <div className="ds-card__body ds-stack" style={{ gap: 12 }}>
              <div className="ds-row" style={{ justifyContent: 'space-between' }}>
                <span className="ds-h4">Card · lg</span>
                <span className="ds-badge ds-badge--primary ds-badge--square">Badge · sm</span>
              </div>
              <input className="ds-input" type="text" aria-label="Input radius example" defaultValue="Input · md" readOnly />
              <div className="ds-row">
                <button type="button" className="ds-btn ds-btn--primary">Button · md</button>
                <button type="button" className="ds-btn ds-btn--secondary">Secondary · md</button>
              </div>
            </div>
          </div>
        </DsPreview>
      </div>
    </Card>
  )
}
