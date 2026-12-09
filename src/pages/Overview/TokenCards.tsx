import { ArrowRight } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { SHADE_KEYS } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { semanticColor } from '../../engine/resolve'
import { Button, Card, ColorSwatch, DsPreview, KeyValue } from '../../components/common'

type Nav = (id: RouteId) => void
type CardArgs = { onNavigate: Nav; className?: string }

export function ViewLink({ to, onNavigate, label = 'View' }: { to: RouteId; onNavigate: Nav; label?: string }) {
  return <Button variant="ghost" size="xs" iconRight={<ArrowRight size={13} aria-hidden />} onClick={() => onNavigate(to)}>{label}</Button>
}

const SEMANTIC_SAMPLE: { name: string; label: string }[] = [
  { name: 'background.canvas', label: 'Canvas' },
  { name: 'surface.default', label: 'Surface' },
  { name: 'text.primary', label: 'Text' },
  { name: 'interactive.primary', label: 'Interactive' },
]

export function ColorsCard({ onNavigate, className }: CardArgs) {
  const { active, activeTheme } = useDesignSystem()
  return (
    <Card title="Colours" description={`${active.colors.length} families · 11 shades each`} actions={<ViewLink to="colors" onNavigate={onNavigate} />} className={className ?? 'col-span-12 lg:col-span-8'}>
      <ul className="flex flex-col gap-2">
        {active.colors.map((f) => (
          <li key={f.id} className="grid grid-cols-[88px_72px_1fr] items-center gap-3 text-[12.5px] sm:grid-cols-[112px_80px_1fr]">
            <span className="truncate font-medium text-ink">{f.name}</span>
            <span className="font-mono text-[11.5px] text-ink-3">{f.base}</span>
            <div className="flex h-6 overflow-hidden rounded-[5px] border border-black/10" role="img" aria-label={`${f.name} scale`}>
              {SHADE_KEYS.map((k) => <span key={k} title={`${f.name} ${k} · ${f.scale[k]}`} className="flex-1" style={{ background: f.scale[k] }} />)}
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-4 border-t border-line pt-3">
        <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-3">Purpose · {activeTheme.name} theme</p>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
          {SEMANTIC_SAMPLE.map((s) => {
            const value = semanticColor(active, s.name, activeTheme.id)
            return (
              <div key={s.name} className="flex items-center gap-2.5">
                <ColorSwatch color={value} size={28} rounded={6} />
                <div className="min-w-0">
                  <dt className="truncate text-[12px] text-ink-2">{s.label}</dt>
                  <dd className="font-mono text-[11.5px] text-ink-3">{value}</dd>
                </div>
              </div>
            )
          })}
        </dl>
      </div>
    </Card>
  )
}

export function TypographyCard({ onNavigate, className }: CardArgs) {
  const { active } = useDesignSystem()
  const t = active.typography
  return (
    <Card title="Typography" description={`${t.styles.length} type styles`} actions={<ViewLink to="typography" onNavigate={onNavigate} />} className={className ?? 'col-span-12 md:col-span-6 lg:col-span-4'}>
      <DsPreview ds={active} className="rounded-control border border-line px-4 py-3">
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 16 }}>
          <span className="ds-h2">Aa</span>
          <span className="ds-body ds-text-secondary">The quick brown fox jumps over the lazy dog.</span>
        </div>
      </DsPreview>
      <dl className="mt-3 divide-y divide-line">
        <KeyValue label="Heading" value={t.heading.family} />
        <KeyValue label="Body" value={t.body.family} />
        <KeyValue label="Mono" value={t.mono.family} />
        <KeyValue label="Base size" value={`${t.baseSize}px`} mono />
        <KeyValue label="Scale ratio" value={t.scaleRatio.toFixed(3)} mono />
      </dl>
    </Card>
  )
}

export function SpacingCard({ onNavigate, className }: CardArgs) {
  const { active } = useDesignSystem()
  return (
    <Card title="Spacing & radius" description={`${active.spacing.length} spacing · ${active.radius.length} radius tokens`} actions={<ViewLink to="spacing" onNavigate={onNavigate} />} className={className ?? 'col-span-12 md:col-span-6 lg:col-span-4'}>
      <ul className="flex flex-col gap-1" aria-label="Spacing tokens">
        {active.spacing.map((s) => (
          <li key={s.id} className="grid grid-cols-[28px_1fr_40px] items-center gap-2 text-[11.5px]">
            <span className="font-mono text-ink-3">{s.name}</span>
            <span className="h-2 rounded-[2px] bg-accent-500" style={{ width: Math.min(s.value, 96) }} aria-hidden />
            <span className="text-right font-mono tabular text-ink-2">{s.value}px</span>
          </li>
        ))}
      </ul>
      <ul className="mt-4 flex flex-wrap items-end gap-3 border-t border-line pt-3" aria-label="Radius tokens">
        {active.radius.map((r) => (
          <li key={r.id} className="flex flex-col items-center gap-1 text-[11px] text-ink-3">
            <span aria-hidden className="block h-8 w-8 border border-line-strong bg-slate-100" style={{ borderRadius: Math.min(r.value, 999) }} />
            <span className="font-mono">{r.id}</span>
            <span className="tabular">{r.value >= 9999 ? 'pill' : `${r.value}px`}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** For an imported system, says how many steps came from the code; dashed steps were generated */
function elevationNote(shadows: Array<{ generated?: boolean }>): string {
  const made = shadows.filter((s) => s.generated).length
  return made ? `${shadows.length - made} of ${shadows.length} found in the code. Dashed steps are not found in the code and were generated.` : `${shadows.length} levels, all found in the code`
}

export function ElevationCard({ onNavigate }: { onNavigate: Nav }) {
  const { active } = useDesignSystem()
  return (
    <Card title="Elevation" description={active.origin ? elevationNote(active.shadows) : `${active.shadows.length} levels, tinted with the darkest neutral`} actions={<ViewLink to="spacing" onNavigate={onNavigate} />} className="col-span-12 md:col-span-6 lg:col-span-4">
      <DsPreview ds={active} themeId="light" className="rounded-control border border-line p-4">
        <ul style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12, listStyle: 'none', margin: 0, padding: '4px 0' }}>
          {active.shadows.map((s) => (
            <li key={s.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
              <span
                title={s.generated && active.origin ? `${s.value} · not found in the code` : s.value}
                style={{ display: 'block', width: '100%', aspectRatio: '1', background: 'var(--ds-color-surface-default)', borderRadius: 'var(--ds-radius-md)', boxShadow: `var(--ds-shadow-${s.id})`, ...(s.generated && active.origin ? { outline: '1.5px dashed var(--ds-color-border-strong)', outlineOffset: 3 } : {}) }}
              />
              <span className="ds-caption ds-mono">{s.id}</span>
            </li>
          ))}
        </ul>
      </DsPreview>
    </Card>
  )
}
