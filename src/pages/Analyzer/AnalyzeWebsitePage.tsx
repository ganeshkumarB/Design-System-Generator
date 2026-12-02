import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Globe, ImageUp, PenLine, Save } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useToast } from '../../hooks/useToast'
import { Badge, Button, Card, ColorSwatch, Field, Input, PageHeader, Textarea } from '../../components/common'
import { LOCAL_SERVICE_KEY, adapters, analyzeWebsite, validateUrl } from '../../analyzer/engine/websiteAnalyzer'
import { analysisStore } from '../../analyzer/store/analysisStore'
import { EMPTY_EDITS, type AnalysisRecord, type ManualBrandDetails, type WebsiteAnalysisOutcome } from '../../analyzer/types/analyzer.types'
import { isValidHex, normalizeHex } from '../../engine/color'
import { newId } from '../../utils/id'

export default function AnalyzeWebsitePage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const { toast } = useToast()
  const [url, setUrl] = useState('')
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<WebsiteAnalysisOutcome | null>(null)
  const [manual, setManual] = useState<ManualBrandDetails | null>(null)
  const [endpoint, setEndpoint] = useState(() => { try { return localStorage.getItem(LOCAL_SERVICE_KEY) ?? '' } catch { return '' } })
  const abort = useRef<AbortController | null>(null)
  useEffect(() => () => abort.current?.abort(), [])

  const v = validateUrl(url)
  const error = touched && !v.ok ? v.message : null

  const run = async () => {
    setTouched(true)
    if (!v.ok) return
    abort.current?.abort()
    abort.current = new AbortController()
    setBusy(true); setOutcome(null); setManual(null)
    setStep('Requesting the page')
    const timer = window.setTimeout(() => setStep('Reading stylesheets the origin allows'), 900)
    try {
      const out = await analyzeWebsite(url, abort.current.signal)
      setOutcome(out)
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setOutcome({ ok: false, reason: 'network', message: (e as Error).message, adapter: 'cors-fetch' })
    } finally {
      window.clearTimeout(timer); setBusy(false); setStep(null)
    }
  }

  const save = async (record: Omit<AnalysisRecord, 'id' | 'createdAt' | 'updatedAt' | 'edits' | 'generatedSystemId' | 'images' | 'result'>) => {
    const id = newId('an')
    const full: AnalysisRecord = { id, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), images: [], result: null, edits: { ...EMPTY_EDITS }, generatedSystemId: null, ...record }
    await analysisStore.put(full)
    analysisStore.notify()
    toast({ title: 'Analysis saved' })
    window.location.hash = `#/analysis?id=${id}`
  }

  const saveEndpoint = (value: string) => {
    setEndpoint(value)
    try { if (value.trim()) localStorage.setItem(LOCAL_SERVICE_KEY, value.trim()); else localStorage.removeItem(LOCAL_SERVICE_KEY) } catch { /* no storage */ }
  }

  const inspection = outcome?.ok ? outcome.inspection : null
  const hexColors = inspection?.colors.filter((c) => isValidHex(c.value)) ?? []

  return (
    <>
      <PageHeader title="Analyze website" description="Reads the HTML and CSS a site allows the browser to fetch and lists its colours, fonts, sizes, radii and container widths. Most sites block cross-origin reads; when that happens the page says so and offers the screenshot and manual routes." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-4">
          <Card title="Website address">
            <form className="flex flex-wrap items-start gap-2" onSubmit={(e) => { e.preventDefault(); void run() }}>
              <Field htmlFor="site-url" error={error ?? undefined} className="min-w-[280px] flex-1">
                <Input id="site-url" value={url} onChange={(e) => setUrl(e.target.value)} onBlur={() => setTouched(true)} placeholder="https://example.com" inputMode="url" autoComplete="url" aria-invalid={error ? true : undefined} disabled={busy} />
              </Field>
              <Button type="submit" variant="primary" icon={<Globe size={14} />} loading={busy} disabled={busy}>Analyze website</Button>
            </form>
            {busy && <p role="status" className="mt-2 text-[12.5px] text-ink-3">{step}…</p>}
          </Card>

          {outcome && !outcome.ok && (
            <Card title={outcome.reason === 'cors' ? 'The browser blocked the request' : 'Could not analyse this address'} tone-danger="true" padded>
              <div className="flex items-start gap-3">
                <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" aria-hidden />
                <div className="text-[13px] leading-[1.55] text-ink-2">
                  <p>{outcome.message}</p>
                  {outcome.reason === 'cors' && <p className="mt-2 text-[12.5px] text-ink-3">Web pages are only readable by scripts from their own origin unless the site opts in with CORS headers. This app runs in your browser, so it has the same limit as any page; nothing was analysed and nothing is being guessed.</p>}
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="primary" icon={<ImageUp size={14} />} onClick={() => onNavigate('analyze-image')}>Analyse a screenshot instead</Button>
                <Button icon={<PenLine size={14} />} onClick={() => setManual({ brandName: v.ok ? v.url.hostname.replace(/^www\./, '') : '', primary: '#2563eb' })}>Enter brand details manually</Button>
              </div>
            </Card>
          )}

          {inspection && (
            <Card title={inspection.title ?? inspection.url} description={`${inspection.url} · ${inspection.stylesheets.fetched} of ${inspection.stylesheets.found} stylesheets readable${inspection.stylesheets.blocked ? ` (${inspection.stylesheets.blocked} blocked by CORS)` : ''} · computed styles ${inspection.computed ? 'available' : 'not available'}`} actions={<Button variant="primary" size="sm" icon={<Save size={13} />} onClick={() => save({ name: inspection.title ?? new URL(inspection.url).hostname, sourceType: 'website', sourceLabel: inspection.url, website: inspection, manual: null })}>Save analysis</Button>}>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <section>
                  <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">Colours ({hexColors.length}){inspection.themeColor && <> · theme-color <span className="font-mono normal-case">{inspection.themeColor}</span></>}</h3>
                  <ul className="flex flex-wrap gap-1.5">{hexColors.slice(0, 24).map((c) => <li key={c.value + c.source} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2 py-0.5 font-mono text-[11px]" title={`${c.count} occurrences in ${c.source}`}><ColorSwatch color={c.value} size={12} rounded={999} />{c.value}<span className="text-ink-4">×{c.count}</span></li>)}</ul>
                  {hexColors.length === 0 && <p className="text-[12.5px] text-ink-3">No colour literals in the readable CSS; the site may use variables defined in blocked stylesheets.</p>}
                </section>
                <section>
                  <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">Fonts</h3>
                  <ul className="flex flex-wrap gap-1.5">{inspection.fontFamilies.slice(0, 10).map((f) => <li key={f.value} className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[12px] text-ink">{f.value} <span className="text-ink-4">×{f.count}</span></li>)}</ul>
                  <h3 className="mb-2 mt-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">Sizes, radii, containers</h3>
                  <p className="text-[12.5px] text-ink-2">Font sizes: {inspection.fontSizesPx.slice(0, 8).map((s) => `${s.value}px`).join(', ') || '—'}</p>
                  <p className="text-[12.5px] text-ink-2">Radii: {inspection.radiiPx.slice(0, 6).map((s) => `${s.value}px`).join(', ') || '—'}</p>
                  <p className="text-[12.5px] text-ink-2">Max widths: {inspection.maxWidthsPx.slice(0, 5).map((s) => `${s.value}px`).join(', ') || '—'}</p>
                  <p className="text-[12.5px] text-ink-2">Shadows: {inspection.shadows.length}</p>
                </section>
              </div>
              <p className="mt-4 text-[12px] text-ink-3">These are declared values found in text, not what the page renders: a declaration may be overridden or unused. Pair with a screenshot analysis for measured results.</p>
            </Card>
          )}

          {manual && (
            <ManualForm value={manual} onChange={setManual} onSave={() => {
              if (!isValidHex(manual.primary)) { toast({ title: 'Primary colour must be a hex value', variant: 'error' }); return }
              void save({ name: manual.brandName || 'Manual brand', sourceType: 'manual', sourceLabel: v.ok ? v.url.toString() : 'manual entry', website: null, manual: { ...manual, primary: normalizeHex(manual.primary), secondary: manual.secondary && isValidHex(manual.secondary) ? normalizeHex(manual.secondary) : undefined } })
            }} onCancel={() => setManual(null)} />
          )}
        </div>

        <aside className="flex flex-col gap-4">
          <Card title="Inspection methods" description="Adapters are tried in order. Nothing here calls a paid service." padded={false}>
            <ul>
              {adapters().map((a) => (
                <li key={a.id} className="border-b border-line px-4 py-3 last:border-b-0">
                  <p className="flex items-center justify-between gap-2 text-[13px] font-medium text-ink">{a.name}<Badge tone={a.available() ? 'success' : 'neutral'}>{a.available() ? 'available' : 'not configured'}</Badge></p>
                  <p className="mt-0.5 text-[12px] leading-[1.5] text-ink-3">{a.description}</p>
                </li>
              ))}
            </ul>
            <div className="border-t border-line px-4 py-3">
              <Field label="Local inspection service endpoint" htmlFor="svc" hint="Optional. A service you run on your machine, e.g. http://localhost:8787. It must answer GET /inspect?url= with the inspection JSON.">
                <Input id="svc" value={endpoint} onChange={(e) => saveEndpoint(e.target.value)} placeholder="http://localhost:8787" mono />
              </Field>
            </div>
          </Card>
        </aside>
      </div>
    </>
  )
}

function ManualForm({ value, onChange, onSave, onCancel }: { value: ManualBrandDetails; onChange: (v: ManualBrandDetails) => void; onSave: () => void; onCancel: () => void }) {
  const set = (patch: Partial<ManualBrandDetails>) => onChange({ ...value, ...patch })
  return (
    <Card title="Brand details" description="What you know about the reference. Only the primary colour is required; everything else refines the generated system.">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Field label="Brand name" htmlFor="m-name"><Input id="m-name" value={value.brandName} onChange={(e) => set({ brandName: e.target.value })} /></Field>
        <Field label="Primary colour" htmlFor="m-primary" error={isValidHex(value.primary) ? undefined : 'Hex colour required'}><Input id="m-primary" mono value={value.primary} onChange={(e) => set({ primary: e.target.value })} /></Field>
        <Field label="Secondary colour" htmlFor="m-secondary"><Input id="m-secondary" mono value={value.secondary ?? ''} onChange={(e) => set({ secondary: e.target.value || undefined })} placeholder="Optional" /></Field>
        <Field label="Background colour" htmlFor="m-bg"><Input id="m-bg" mono value={value.background ?? ''} onChange={(e) => set({ background: e.target.value || undefined })} placeholder="Optional" /></Field>
        <Field label="Heading font" htmlFor="m-hf"><Input id="m-hf" value={value.headingFont ?? ''} onChange={(e) => set({ headingFont: e.target.value || undefined })} placeholder="e.g. Manrope" /></Field>
        <Field label="Body font" htmlFor="m-bf"><Input id="m-bf" value={value.bodyFont ?? ''} onChange={(e) => set({ bodyFont: e.target.value || undefined })} placeholder="e.g. Inter" /></Field>
        <Field label="Notes" htmlFor="m-notes" className="md:col-span-2"><Textarea id="m-notes" value={value.notes ?? ''} onChange={(e) => set({ notes: e.target.value || undefined })} className="min-h-[72px]" /></Field>
      </div>
      <div className="mt-3 flex justify-end gap-2"><Button variant="secondary" onClick={onCancel}>Cancel</Button><Button variant="primary" icon={<Save size={14} />} onClick={onSave}>Save as analysis</Button></div>
    </Card>
  )
}
