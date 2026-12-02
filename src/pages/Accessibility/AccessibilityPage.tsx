import { useMemo, useState } from 'react'
import { CircleAlert, CircleCheck, ExternalLink, Moon, Sun, TriangleAlert, Wand2 } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { a11yReportMarkdown, auditAccessibility, type A11yCheck, type A11yKind, type A11yStatus } from '../../engine/a11y'
import { slugFilename } from '../../engine/exporters'
import { Badge, Button, Card, ColorSwatch, CopyButton, DownloadButton, EmptyState, KeyValue, PageHeader, SegmentedControl, Tabs } from '../../components/common'
import { cx } from '../../utils/format'

const KIND_LABEL: Record<A11yKind, string> = { text: 'Text contrast', 'large-text': 'Large text', ui: 'UI boundaries', focus: 'Focus indicator', disabled: 'Disabled states', semantic: 'Semantic colour' }
const KIND_ORDER: A11yKind[] = ['text', 'large-text', 'ui', 'focus', 'disabled', 'semantic']
const STATUS_TONE: Record<A11yStatus, 'success' | 'warning' | 'danger'> = { pass: 'success', warn: 'warning', fail: 'danger' }
const STATUS_LABEL: Record<A11yStatus, string> = { pass: 'Pass', warn: 'Warning', fail: 'Fail' }

function StatusIcon({ status }: { status: A11yStatus }) {
  const Icon = status === 'pass' ? CircleCheck : status === 'warn' ? TriangleAlert : CircleAlert
  return <Icon size={13} aria-hidden />
}

export default function AccessibilityPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const { active, updateActive } = useDesignSystem()
  const { toast } = useToast()
  const report = useMemo(() => auditAccessibility(active), [active])
  const [themeId, setThemeId] = useState(report.themes[0]?.themeId ?? '')
  const [status, setStatus] = useState<A11yStatus | 'all'>('all')
  const theme = report.themes.find((t) => t.themeId === themeId) ?? report.themes[0]
  const markdown = useMemo(() => a11yReportMarkdown(active, report), [active, report])

  const groups = useMemo(() => {
    const checks = theme.checks.filter((c) => status === 'all' || c.status === status)
    return KIND_ORDER.map((k) => ({ kind: k, checks: checks.filter((c) => c.kind === k) })).filter((g) => g.checks.length)
  }, [theme, status])

  const apply = (check: A11yCheck) => {
    const s = check.suggestion
    if (!s) return
    updateActive((ds) => ({ ...ds, themes: ds.themes.map((t) => (t.id === theme.themeId ? { ...t, semantic: { ...t.semantic, [s.token]: s.value } } : t)) }))
    toast({ title: `${s.token} → ${s.value}`, description: `${theme.themeName}: now ${s.ratio}:1 against ${check.fgToken === s.token ? check.bgToken : check.fgToken}.` })
  }

  const openThemeToken = (token: string) => {
    updateActive((ds) => ({ ...ds, activeThemeId: theme.themeId }))
    window.location.hash = `#/themes?token=${encodeURIComponent(token)}`
    onNavigate('themes')
  }

  return (
    <>
      <PageHeader
        title="Accessibility audit"
        description={`Computed from the live semantic tokens against WCAG 2.2 ${report.target.toUpperCase()} (text ${report.textMinimum}:1, non-text 3:1). Colour checks are one requirement among many; passing here is not a compliance claim.`}
        actions={<><CopyButton value={markdown} label="Copy report" /><DownloadButton filename={slugFilename(active, 'accessibility-report.md')} content={markdown} mime="text/markdown" label="Download report" /></>}
      />

      <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card padded={false}>
          <div className="grid grid-cols-3 divide-x divide-line">
            {(['pass', 'warn', 'fail'] as const).map((s) => (
              <button key={s} type="button" onClick={() => setStatus((cur) => (cur === s ? 'all' : s))} aria-pressed={status === s} className={cx('flex flex-col items-start gap-1 px-5 py-4 text-left transition-colors hover:bg-slate-50', status === s && 'bg-slate-50')}>
                <span className={cx('flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em]', s === 'pass' ? 'text-emerald-700' : s === 'warn' ? 'text-amber-700' : 'text-red-700')}><StatusIcon status={s} />{STATUS_LABEL[s]}</span>
                <span className="text-[26px] font-semibold leading-8 tabular text-ink">{report.counts[s]}</span>
                <span className="text-[12px] text-ink-3">{report.themes.map((t) => `${t.themeName} ${t.counts[s]}`).join(' · ')}</span>
              </button>
            ))}
          </div>
        </Card>
        <Card title="Scope">
          <dl className="-my-1.5 divide-y divide-line">
            <KeyValue label="Themes audited" value={report.themes.length} mono />
            <KeyValue label="Checks per theme" value={theme.checks.length} mono />
            <KeyValue label="Components flagged" value={report.components.length} mono />
            <KeyValue label="Target" value={`WCAG 2.2 ${report.target.toUpperCase()}`} />
          </dl>
        </Card>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs ariaLabel="Theme" variant="pills" value={theme.themeId} onChange={setThemeId} items={report.themes.map((t) => ({ id: t.themeId, label: t.themeName, icon: t.mode === 'dark' ? <Moon size={13} aria-hidden /> : <Sun size={13} aria-hidden />, count: t.counts.fail || undefined }))} />
        <SegmentedControl ariaLabel="Status filter" size="sm" value={status} onChange={setStatus} options={[{ value: 'all', label: 'All' }, { value: 'fail', label: `Fail ${theme.counts.fail}` }, { value: 'warn', label: `Warn ${theme.counts.warn}` }, { value: 'pass', label: `Pass ${theme.counts.pass}` }]} />
      </div>

      {groups.length === 0 ? (
        <EmptyState icon={<CircleCheck size={18} />} title={`No ${status === 'all' ? '' : STATUS_LABEL[status].toLowerCase() + ' '}checks in ${theme.themeName}`} description="Change the filter to see the other results." />
      ) : (
        <div className="flex flex-col gap-4">
          {groups.map((g) => (
            <Card key={g.kind} title={KIND_LABEL[g.kind]} description={KIND_HINT[g.kind]} padded={false}>
              <ul>
                {g.checks.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-2.5 last:border-b-0">
                    <Badge tone={STATUS_TONE[c.status]} className="w-[84px] justify-center"><StatusIcon status={c.status} /><span className="ml-1">{STATUS_LABEL[c.status]}</span></Badge>
                    <span className="relative inline-flex h-5 w-8 shrink-0 items-center" aria-hidden>
                      <ColorSwatch color={c.bg} size={20} rounded={999} className="absolute left-0" />
                      <ColorSwatch color={c.fg} size={20} rounded={999} className="absolute left-3" />
                    </span>
                    <div className="min-w-[220px] flex-1">
                      <p className="text-[13px] font-medium text-ink">{c.label}</p>
                      <p className="text-[12px] text-ink-3">{c.note}</p>
                    </div>
                    <span className="w-[120px] shrink-0 text-right font-mono text-[12px] tabular text-ink-2">
                      {c.ratio === null ? '—' : `${c.ratio.toFixed(2)}:1`}{c.required > 0 && c.ratio !== null && <span className="text-ink-4"> / {c.required}:1</span>}
                    </span>
                    <span className="flex w-[230px] shrink-0 items-center justify-end gap-1.5">
                      {c.suggestion ? (
                        <Button size="xs" variant="subtle" icon={<Wand2 size={12} />} onClick={() => apply(c)} title={`Set ${c.suggestion.token} to ${c.suggestion.value} (${c.suggestion.resolved}) for ${c.suggestion.ratio}:1`}>
                          Use {c.suggestion.value}
                        </Button>
                      ) : c.status !== 'pass' && c.fgToken.startsWith('#') === false ? (
                        <Button size="xs" variant="ghost" iconRight={<ExternalLink size={11} />} onClick={() => openThemeToken(c.fgToken)}>Edit in Theme Builder</Button>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}

      {report.components.length > 0 && (
        <Card title="Component state coverage" description="Interactive components that do not expose a focus or disabled state for review, or do not declare the focus ring token. Derived from the studio registry, not from rendered DOM." className="mt-4" padded={false}>
          <ul>
            {report.components.map((c, i) => (
              <li key={`${c.componentId}-${i}`} className="flex items-center justify-between gap-3 border-b border-line px-5 py-2 last:border-b-0 text-[12.5px]">
                <span><span className="font-medium text-ink">{c.componentName}</span> <span className="text-ink-3">· {c.issue}</span></span>
                <a href={`#/components?c=${c.componentId}`} className="inline-flex items-center gap-1 text-[12px] text-accent-700 hover:underline">Open<ExternalLink size={11} aria-hidden /></a>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <p className="mt-5 text-[12.5px] leading-[1.55] text-ink-3">
        What this does not check: keyboard operability, screen-reader semantics, motion, target size, content and reading order. Suggestions pick the nearest shade of the same family that meets the floor; review them visually before shipping.
      </p>
    </>
  )
}

const KIND_HINT: Record<A11yKind, string> = {
  text: 'Normal text needs 4.5:1 (AA) or 7:1 (AAA) against its background (1.4.3, 1.4.6).',
  'large-text': 'Text at 24px, or 19px bold, needs only 3:1. Shown for the text tokens on the canvas.',
  ui: 'Control boundaries and meaningful graphics need 3:1 (1.4.11). Decorative dividers are exempt and shown as warnings only.',
  focus: 'The focus indicator must stay visible on every surface it can appear on (2.4.7, 2.4.11, 2.4.13).',
  disabled: 'WCAG exempts inactive controls from contrast minimums; 3:1 is still recommended so disabled text stays readable.',
  semantic: 'Hue-distance checks: status colours that are nearly the same hue cannot be told apart by colour, so they must always carry an icon or label.',
}
