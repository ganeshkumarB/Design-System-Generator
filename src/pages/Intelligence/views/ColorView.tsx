import { useMemo, useState } from 'react'
import { Check, Moon, Sun, Wand2, X } from 'lucide-react'
import { useDesignSystem } from '../../../store/designSystemStore'
import { contrastRatio } from '../../../engine/color'
import { semanticColor } from '../../../engine/resolve'
import { Badge, Button, Card, ColorSwatch, Tabs } from '../../../components/common'
import type { AuditApi } from '../IntelligencePage'
import { IssueCard } from '../shared'
import { NoAudit } from './NoAudit'
import { cx } from '../../../utils/format'

const PAIRS: Array<[string, string, string]> = [
  ['text.primary', 'background.canvas', 'Body text on canvas'],
  ['text.secondary', 'background.canvas', 'Secondary text on canvas'],
  ['text.tertiary', 'background.canvas', 'Tertiary text on canvas'],
  ['text.link', 'background.canvas', 'Links on canvas'],
  ['text.primary', 'surface.default', 'Body text on cards'],
  ['text.secondary', 'surface.default', 'Secondary text on cards'],
  ['text.on-primary', 'interactive.primary', 'Primary button label'],
  ['text.on-primary', 'interactive.primary-hover', 'Primary button label on hover'],
  ['text.on-error', 'feedback.error', 'Destructive button label'],
  ['text.success', 'feedback.success-bg', 'Success text'],
  ['text.warning', 'feedback.warning-bg', 'Warning text'],
  ['text.error', 'feedback.error-bg', 'Error text'],
  ['text.info', 'feedback.info-bg', 'Info text'],
  ['text.inverse', 'background.inverse', 'Tooltip text'],
]

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

function Tick({ ok, label }: { ok: boolean; label: string }) {
  return <span className={cx('inline-flex h-5 w-5 items-center justify-center rounded-full', ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700')} role="img" aria-label={`${label}: ${ok ? 'pass' : 'fail'}`}>{ok ? <Check size={12} /> : <X size={12} />}</span>
}

export function ColorView({ audit }: { audit: AuditApi }) {
  const r = audit.result
  const { active } = useDesignSystem()
  const [themeId, setThemeId] = useState(active.themes[0]?.id ?? '')
  const theme = active.themes.find((t) => t.id === themeId) ?? active.themes[0]

  const table = useMemo(() => PAIRS.map(([fg, bg, label]) => {
    if (theme.semantic[fg] === undefined || theme.semantic[bg] === undefined) return null
    const a = semanticColor(active, fg, theme.id), b = semanticColor(active, bg, theme.id)
    const ratio = HEX.test(a) && HEX.test(b) ? contrastRatio(a, b) : null
    return { fg, bg, label, a, b, ratio }
  }).filter((x): x is NonNullable<typeof x> => !!x), [active, theme])

  if (!r) return <NoAudit audit={audit} what="colour intelligence" />
  const colorIssues = r.issues.filter((i) => (i.category === 'color' || i.category === 'accessibility') && (!i.themeId || i.themeId === theme.id))
  const fixes = audit.visibleRecommendations.filter((x) => x.fix?.kind === 'set-semantic' && x.fix.themeId === theme.id)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs ariaLabel="Theme" variant="pills" value={theme.id} onChange={setThemeId} items={active.themes.map((t) => ({ id: t.id, label: t.name, icon: t.mode === 'dark' ? <Moon size={13} aria-hidden /> : <Sun size={13} aria-hidden /> }))} />
        <p className="text-[12.5px] text-ink-3">{colorIssues.length} colour finding{colorIssues.length === 1 ? '' : 's'} in {theme.name} · target {active.input.accessibility.toUpperCase()}</p>
      </div>

      <Card title="Contrast ratios" description="Actual ratios for the pairs components rely on, against WCAG AA normal (4.5:1), AA large (3:1) and AAA (7:1)." padded={false}>
        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full border-collapse text-[12.5px]">
            <thead className="bg-slate-50">
              <tr className="text-left text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-3">
                <th className="h-9 px-5 font-semibold">Pair</th><th className="h-9 px-3 font-semibold">Tokens</th><th className="h-9 px-3 text-right font-semibold">Ratio</th><th className="h-9 px-3 text-center font-semibold">AA</th><th className="h-9 px-3 text-center font-semibold">AA large</th><th className="h-9 px-3 text-center font-semibold">AAA</th>
              </tr>
            </thead>
            <tbody>
              {table.map((row) => (
                <tr key={`${row.fg}-${row.bg}`} className="border-b border-line last:border-b-0">
                  <td className="whitespace-nowrap px-5 py-2 text-ink">
                    <span className="inline-flex items-center gap-2.5">
                      <span className="relative inline-flex h-5 w-8 shrink-0" aria-hidden><ColorSwatch color={row.b} size={20} rounded={999} className="absolute left-0" /><ColorSwatch color={row.a} size={20} rounded={999} className="absolute left-3" /></span>
                      {row.label}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-[11.5px] text-ink-3">{row.fg} / {row.bg}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-mono tabular text-ink">{row.ratio === null ? '—' : `${row.ratio.toFixed(2)}:1`}</td>
                  <td className="px-3 py-2 text-center">{row.ratio !== null && <Tick ok={row.ratio >= 4.5} label="AA normal text" />}</td>
                  <td className="px-3 py-2 text-center">{row.ratio !== null && <Tick ok={row.ratio >= 3} label="AA large text" />}</td>
                  <td className="px-3 py-2 text-center">{row.ratio !== null && <Tick ok={row.ratio >= 7} label="AAA" />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {fixes.length > 0 && (
        <Card title="Suggested replacements" description="Nearest shade of the same family that passes; applying writes to the theme and re-runs the audit." padded={false}>
          <ul>
            {fixes.map((x) => x.fix && x.fix.kind === 'set-semantic' && (
              <li key={x.id} className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-2.5 last:border-b-0">
                <span className="min-w-[200px] flex-1 text-[13px] text-ink">{x.title}</span>
                <span className="inline-flex items-center gap-2 font-mono text-[12px]"><span className="text-ink-3 line-through">{x.fix.from}</span><span aria-hidden>→</span><span className="text-ink">{x.fix.to}</span></span>
                <Button size="xs" variant="subtle" icon={<Wand2 size={12} />} onClick={() => audit.apply(x)}>Apply</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <section aria-labelledby="color-findings">
        <h2 id="color-findings" className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-3">Findings · duplicates, scales, mappings and contrast</h2>
        {colorIssues.length === 0 ? <p className="text-[12.5px] text-ink-3">No colour findings in {theme.name}. <Badge tone="success">Clean</Badge></p> : <ul className="flex flex-col gap-2">{colorIssues.map((i) => <IssueCard key={i.id} issue={i} />)}</ul>}
      </section>
      <p className="text-[12px] leading-[1.5] text-ink-4">Contrast is computed with the WCAG 2.x relative-luminance formula on resolved hex values. Passing every pair here does not make the product accessible; see the Accessibility page for what remains out of scope.</p>
    </div>
  )
}
