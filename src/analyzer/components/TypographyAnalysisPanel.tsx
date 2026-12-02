import type { AnalysisEdits, TypographyAnalysis, WebsiteInspection } from '../types/analyzer.types'
import { Badge, Card, Field, NumberInput } from '../../components/common'
import { FONT_LIBRARY } from '../../engine/typography'
import { ConfidenceBadge, ConfidenceBar } from './ConfidenceBadge'

const WEIGHT_CSS = { light: 300, regular: 400, medium: 500, bold: 700 } as const

export function TypographyAnalysisPanel({ typography, website, edits, onEdits }: { typography: TypographyAnalysis | null; website: WebsiteInspection | null; edits: AnalysisEdits; onEdits: (next: AnalysisEdits) => void }) {
  const t = typography
  const body = edits.typographyBodyPx ?? t?.bodySizePx ?? null
  const appearance = t?.appearance.family ?? 'unknown'
  const suggestions = FONT_LIBRARY.filter((f) => (appearance === 'serif' ? f.category === 'serif' : appearance === 'monospace' ? f.category === 'monospace' : f.category === 'sans-serif')).slice(0, 4)
  const siteFonts = website?.fontFamilies.filter((f) => !/^(sans-serif|serif|monospace|system-ui|-apple-system|inherit)$/i.test(f.value)) ?? []

  return (
    <div className="flex flex-col gap-4">
      {siteFonts.length > 0 && (
        <Card title="Font families from the site's CSS" description="Read from accessible stylesheets; these take priority over image estimates." padded={false}>
          <ul className="divide-y divide-line">{siteFonts.slice(0, 8).map((f) => <li key={f.value} className="flex items-center justify-between px-4 py-2 text-[13px]"><span className="text-ink" style={{ fontFamily: `"${f.value}", sans-serif` }}>{f.value}</span><span className="font-mono text-[11.5px] text-ink-3">{f.count} declaration{f.count === 1 ? '' : 's'}</span></li>)}</ul>
          {website && website.fontSizesPx.length > 0 && <p className="border-t border-line px-4 py-2 text-[12px] text-ink-3">Font sizes declared: {website.fontSizesPx.slice(0, 10).map((s) => `${s.value}px×${s.count}`).join(', ')}</p>}
        </Card>
      )}
      {t ? (
        <>
          <Card title="Estimated hierarchy" description={`${t.lines.length} text lines detected and grouped into ${t.levels.length} levels by height. Sizes are estimates from pixel rows (≈ line height × 0.92), not CSS values.`} actions={<ConfidenceBadge c={t.confidence} />} padded={false}>
            <ul>
              {t.levels.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center gap-4 border-b border-line px-4 py-3 last:border-b-0">
                  <div className="w-[90px] shrink-0"><Badge tone={l.label === 'body' ? 'accent' : 'neutral'}>{l.label}</Badge></div>
                  <p className="min-w-[200px] flex-1 truncate text-ink" style={{ fontSize: Math.min(56, Math.max(10, l.fontSizePx)), fontWeight: WEIGHT_CSS[l.weight], lineHeight: l.lineHeight ?? 1.3, fontFamily: appearance === 'serif' ? 'Georgia, serif' : appearance === 'monospace' ? 'ui-monospace, monospace' : undefined }}>The quick brown fox</p>
                  <dl className="grid shrink-0 grid-cols-4 gap-x-4 text-[12px]">
                    <div><dt className="text-ink-4">Size</dt><dd className="font-mono tabular text-ink">≈{Math.round(l.fontSizePx)}px</dd></div>
                    <div><dt className="text-ink-4">Line height</dt><dd className="font-mono tabular text-ink">{l.lineHeight ? l.lineHeight.toFixed(2) : '—'}</dd></div>
                    <div><dt className="text-ink-4">Weight</dt><dd className="text-ink">{l.weight}</dd></div>
                    <div><dt className="text-ink-4">Lines</dt><dd className="font-mono tabular text-ink">{l.count}</dd></div>
                  </dl>
                  <div className="w-[140px] shrink-0"><ConfidenceBar score={l.confidence} label="" /></div>
                </li>
              ))}
              {t.levels.length === 0 && <li className="px-4 py-6 text-[12.5px] text-ink-3">No text lines could be separated from the background. Low-resolution or heavily textured screenshots often cause this.</li>}
            </ul>
          </Card>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card title="Body size for generation" description="The generator pivots its type scale around this value. Correct it if the estimate is off.">
              <Field label="Body size" htmlFor="body-px" hint={t.bodySizePx ? `Estimated ${Math.round(t.bodySizePx)}px from the most common line height.` : 'No body level was detected.'}>
                <NumberInput id="body-px" value={body ?? 16} min={10} max={24} unit="px" onChange={(v) => onEdits({ ...edits, typographyBodyPx: v })} className="max-w-[160px]" />
              </Field>
            </Card>
            <Card title="Font appearance" description="A screenshot cannot reveal the font family or any CSS property. This is a stroke-shape guess." actions={<ConfidenceBadge c={{ score: t.appearance.confidence, label: t.appearance.confidence >= 0.75 ? 'high' : t.appearance.confidence >= 0.45 ? 'medium' : 'low' }} />}>
              <p className="text-[13px] text-ink">Looks like <strong>{appearance}</strong>. <span className="text-ink-2">{t.appearance.reason}</span></p>
              <p className="mt-3 mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">Library suggestions</p>
              <ul className="flex flex-wrap gap-1.5">{suggestions.map((f) => <li key={f.family} className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[12.5px] text-ink" style={{ fontFamily: f.stack }}>{f.family}</li>)}</ul>
            </Card>
          </div>
        </>
      ) : (
        <Card><p className="text-[12.5px] text-ink-3">No screenshot was analysed, so there are no image-based typography estimates. {siteFonts.length ? 'The site CSS above is the only source.' : 'Analyse a screenshot to estimate hierarchy.'}</p></Card>
      )}
    </div>
  )
}
