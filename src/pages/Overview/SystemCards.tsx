import { useMemo } from 'react'
import { Info } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { Theme } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { contrastLevel, contrastRatio } from '../../engine/color'
import { flattenTokens, semanticColor } from '../../engine/resolve'
import { effectiveGuidelines } from '../../engine/guidelines'
import { Badge, Card, DsPreview, EmptyState, KeyValue, SegmentedControl } from '../../components/common'
import { ViewLink } from './TokenCards'

type Nav = (id: RouteId) => void

export function ThemesCard({ onNavigate }: { onNavigate: Nav }) {
  const { active, activeTheme, setActiveTheme } = useDesignSystem()
  return (
    <Card title="Themes" description={`${active.themes.length} themes · ${activeTheme.name} is active`} actions={<ViewLink to="themes" onNavigate={onNavigate} />} className="col-span-12 md:col-span-6 lg:col-span-4">
      <SegmentedControl
        ariaLabel="Active theme"
        value={activeTheme.id}
        onChange={setActiveTheme}
        options={active.themes.map((t) => ({ value: t.id, label: t.name, title: `${t.mode} mode` }))}
        className="mb-3"
      />
      <div className="grid grid-cols-2 gap-2">
        {active.themes.map((t) => (
          <DsPreview key={t.id} ds={active} theme={t} pinned className="rounded-control border border-line p-3" aria-label={`${t.name} theme preview`}>
            <div className="ds-card">
              <div className="ds-card__body" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span className="ds-label">{t.name}</span>
                <span className="ds-caption">{t.mode} mode</span>
                <button type="button" className="ds-btn ds-btn--primary ds-btn--sm" tabIndex={-1} style={{ alignSelf: 'flex-start' }}>Button</button>
              </div>
            </div>
          </DsPreview>
        ))}
      </div>
    </Card>
  )
}

export function ComponentsCard({ onNavigate }: { onNavigate: Nav }) {
  const { active } = useDesignSystem()
  return (
    <Card title="Components" description="Rendered from the active tokens" actions={<ViewLink to="components" onNavigate={onNavigate} />} className="col-span-12 lg:col-span-8">
      <DsPreview ds={active} className="rounded-control border border-line p-4">
        <div className="ds-card">
          <div className="ds-card__header">
            <div>
              <h4 className="ds-h4">Deployments</h4>
              <p className="ds-body-sm ds-text-secondary" style={{ margin: 0 }}>Last 24 hours across all regions</p>
            </div>
            <span className="ds-badge ds-badge--primary">Live</span>
          </div>
          <div className="ds-card__body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--ds-spacing-4)' }}>
            <div className="ds-alert ds-alert--info" role="note">
              <Info aria-hidden />
              <div>
                <div className="ds-alert__title">Rollout at 68%</div>
                <div className="ds-alert__body">Canary checks are passing. Full rollout completes in about 12 minutes.</div>
              </div>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="ds-table">
                <thead><tr><th>Service</th><th>Region</th><th>Status</th><th className="is-num">p95</th></tr></thead>
                <tbody>
                  <tr><td>api-gateway</td><td>eu-west-1</td><td><span className="ds-badge ds-badge--success">Healthy</span></td><td className="is-num">182 ms</td></tr>
                  <tr><td>billing</td><td>us-east-1</td><td><span className="ds-badge ds-badge--warning">Degraded</span></td><td className="is-num">640 ms</td></tr>
                  <tr><td>search</td><td>ap-south-1</td><td><span className="ds-badge ds-badge--error">Failing</span></td><td className="is-num">—</td></tr>
                </tbody>
              </table>
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span className="ds-label">Rollout progress</span>
                <span className="ds-caption ds-mono">68%</span>
              </div>
              <div className="ds-progress" role="progressbar" aria-valuenow={68} aria-valuemin={0} aria-valuemax={100} aria-label="Rollout progress"><div className="ds-progress__bar" style={{ width: '68%' }} /></div>
            </div>
          </div>
          <div className="ds-card__footer">
            <button type="button" className="ds-btn ds-btn--secondary" tabIndex={-1}>Pause</button>
            <button type="button" className="ds-btn ds-btn--primary" tabIndex={-1}>Promote to 100%</button>
          </div>
        </div>
      </DsPreview>
    </Card>
  )
}

const CONTRAST_CHECKS: { fg: string; bg: string; label: string }[] = [
  { fg: 'text.primary', bg: 'background.canvas', label: 'Text on canvas' },
  { fg: 'text.secondary', bg: 'background.canvas', label: 'Secondary text on canvas' },
  { fg: 'text.on-primary', bg: 'interactive.primary', label: 'Text on primary button' },
  { fg: 'text.link', bg: 'background.canvas', label: 'Link on canvas' },
]

export function HealthCard({ onNavigate }: { onNavigate: Nav }) {
  const { active, activeTheme } = useDesignSystem()
  const minimum = active.input.accessibility === 'aaa' ? 7 : 4.5
  const tokenCount = useMemo(() => flattenTokens(active, activeTheme).length, [active, activeTheme])

  const checks = useMemo(() => {
    const themes = active.themes.filter((t) => t.id === 'light' || t.id === 'dark')
    return themes.map((theme: Theme) => ({
      theme,
      rows: CONTRAST_CHECKS.map((c) => {
        const ratio = contrastRatio(semanticColor(active, c.fg, theme.id), semanticColor(active, c.bg, theme.id))
        return { ...c, ratio, level: contrastLevel(ratio), pass: ratio >= minimum }
      }),
    }))
  }, [active, minimum])

  const failing = checks.reduce((n, t) => n + t.rows.filter((r) => !r.pass).length, 0)

  return (
    <Card title="Health" description={failing === 0 ? `All contrast checks meet ${active.input.accessibility.toUpperCase()}` : `${failing} contrast check${failing === 1 ? '' : 's'} below ${active.input.accessibility.toUpperCase()}`} actions={<ViewLink to="tokens" onNavigate={onNavigate} label="Tokens" />} className="col-span-12 md:col-span-6 lg:col-span-4">
      <dl className="divide-y divide-line">
        <KeyValue label={`Tokens (${activeTheme.name})`} value={tokenCount} mono />
        <KeyValue label="Colour families" value={active.colors.length} mono />
        <KeyValue label="Type styles" value={active.typography.styles.length} mono />
        <KeyValue label="Themes" value={active.themes.length} mono />
      </dl>
      <div className="mt-3 border-t border-line pt-3">
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-3">Contrast checks (computed)</p>
        <p className="mb-2 text-[11.5px] text-ink-4">Target {active.input.accessibility.toUpperCase()} · minimum {minimum}:1</p>
        {checks.map(({ theme, rows }) => (
          <div key={theme.id} className="mb-2 last:mb-0">
            <p className="mb-1 text-[12px] font-medium text-ink-2">{theme.name}</p>
            <ul className="flex flex-col gap-1">
              {rows.map((r) => (
                <li key={r.label} className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="truncate text-ink-2">{r.label}</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span className="font-mono tabular text-ink-3">{r.ratio.toFixed(2)}:1</span>
                    <Badge tone={r.pass ? 'success' : 'danger'}>{r.pass ? r.level : `Fail · ${r.level}`}</Badge>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Card>
  )
}

function excerpt(markdown: string, max = 160): string {
  const text = markdown
    .replace(/^#+\s.*$/gm, ' ')
    .replace(/^\s*[-*]\s+/gm, '')
    .replace(/[`*_>|]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text
}

export function GuidelinesCard({ onNavigate }: { onNavigate: Nav }) {
  const { active } = useDesignSystem()
  const sections = useMemo(() => effectiveGuidelines(active), [active])
  const edited = sections.filter((g) => g.edited).length
  return (
    <Card title="Guidelines" description={`${sections.length} sections${edited ? ` · ${edited} edited by hand` : ''}`} actions={<ViewLink to="guidelines" onNavigate={onNavigate} />} className="col-span-12">
      {sections.length === 0 ? (
        <EmptyState title="No guideline sections yet" description="Regenerate the system from the generator to create documentation, or write sections in the Guidelines editor." />
      ) : (
        <ul className="grid gap-x-6 gap-y-3 md:grid-cols-2 xl:grid-cols-3">
          {sections.map((g) => (
            <li key={g.id} className="min-w-0">
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => onNavigate('guidelines')} className="truncate text-left text-[13px] font-medium text-ink underline-offset-2 hover:underline">{g.title}</button>
                {g.edited && <Badge tone="accent">Edited</Badge>}
              </div>
              <p className="mt-0.5 line-clamp-2 text-[12px] leading-[1.5] text-ink-3">{excerpt(g.content) || <span className="text-ink-4">Empty section</span>}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
