import { useState } from 'react'
import type { DesignSystem, TypeStyle } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { Card, DsPreview, Field, SegmentedControl, Textarea } from '../../components/common'

type Width = 'narrow' | 'wide'
const WIDTHS: Record<Width, number> = { narrow: 420, wide: 720 }

const SAMPLE: Record<string, string> = {
  display: 'Revenue up 18% this quarter',
  h1: 'Quarterly revenue by region',
  h2: 'Pipeline health',
  h3: 'Open opportunities',
  h4: 'Filters applied',
  'body-lg': 'The dashboard refreshes every fifteen minutes and highlights accounts that changed stage since your last visit.',
  body: 'Forecast totals combine weighted pipeline with closed revenue. Hover any bar to compare it with the same period last year.',
  'body-sm': 'Figures in USD, converted at the monthly average rate.',
  caption: 'Last updated 4 minutes ago · 212 accounts',
  label: 'Status',
}

export const DEFAULT_PREVIEW_TEXT =
  'The dashboard groups every account by stage and shows how much weighted pipeline sits in each one. Owners can drag a deal between columns, and the forecast at the top recalculates as they do.\n\nWhen a quarter closes, the view freezes so reviews compare the same snapshot. Export it as CSV or share a link that keeps the current filters.'

function Meta({ s, ds }: { s: TypeStyle; ds: DesignSystem }) {
  return (
    <p className="font-sans text-[11px] tabular" style={{ color: 'var(--ds-color-text-tertiary)', margin: '0 0 4px' }}>
      {s.name} · {s.fontSize}px / {s.lineHeight} · {s.fontWeight} · {ds.typography[s.font].family}
      {s.letterSpacing !== 0 ? ` · ${s.letterSpacing}em` : ''}
    </p>
  )
}

export function TypographyPreview({ ds }: { ds: DesignSystem }) {
  const { activeTheme, setActiveTheme } = useDesignSystem()
  const [width, setWidth] = useState<Width>('wide')
  const [text, setText] = useState(DEFAULT_PREVIEW_TEXT)
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)

  return (
    <Card
      padded={false}
      title="Preview"
      description="Every style rendered from its own tokens, then a page-like block to judge the measure."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl size="sm" ariaLabel="Preview width" value={width} onChange={setWidth} options={[{ value: 'narrow', label: 'Narrow · 420' }, { value: 'wide', label: 'Wide · 720' }]} />
          <SegmentedControl size="sm" ariaLabel="Preview theme" value={activeTheme.id} onChange={setActiveTheme} options={ds.themes.map((t) => ({ value: t.id, label: t.name }))} />
        </div>
      }
    >
      <DsPreview ds={ds} className="overflow-x-auto p-6">
        <div style={{ maxWidth: WIDTHS[width], transition: 'max-width 160ms' }}>
          <section aria-label="Type hierarchy" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {ds.typography.styles.map((s) => (
              <div key={s.id}>
                <Meta s={s} ds={ds} />
                <p className={`ds-${s.id}`} style={{ margin: 0, textTransform: s.textTransform ?? 'none', fontFamily: `var(--ds-font-${s.font})` }}>
                  {SAMPLE[s.id] ?? s.name}
                </p>
              </div>
            ))}
          </section>

          <section aria-label="Sample page" style={{ marginTop: 32, paddingTop: 28, borderTop: '1px solid var(--ds-color-border-default)' }}>
            <h2 className="ds-h2">Pipeline overview</h2>
            <p className="ds-body-lg ds-text-secondary" style={{ margin: '10px 0 0' }}>{SAMPLE['body-lg']}</p>
            {(paragraphs.length ? paragraphs : [SAMPLE.body]).map((p, i) => (
              <p key={i} className="ds-body" style={{ margin: '14px 0 0' }}>{p}</p>
            ))}
            <p className="ds-caption" style={{ margin: '14px 0 0' }}>{SAMPLE.caption}</p>
            <p className="ds-label" style={{ margin: '14px 0 6px', textTransform: ds.typography.styles.find((s) => s.id === 'label')?.textTransform ?? 'none' }}>{SAMPLE.label}</p>
            <code className="ds-mono ds-body-sm" style={{ display: 'block', padding: '8px 12px', borderRadius: 'var(--ds-radius-sm)', background: 'var(--ds-color-surface-sunken)', color: 'var(--ds-color-text-primary)' }}>
              pipeline.weighted(stage: "proposal", fx: "USD")
            </code>
          </section>
        </div>
      </DsPreview>
      <div className="border-t border-line px-5 py-4">
        <Field label="Preview text" htmlFor="preview-text" hint="Blank lines start a new paragraph. Fonts load from Google Fonts when online; the exported stacks fall back to system fonts.">
          <Textarea id="preview-text" value={text} onChange={(e) => setText(e.target.value)} rows={4} />
        </Field>
      </div>
    </Card>
  )
}
