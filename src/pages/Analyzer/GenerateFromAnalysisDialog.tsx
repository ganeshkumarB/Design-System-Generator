import { useEffect, useMemo, useState } from 'react'
import { Check, Replace, Save } from 'lucide-react'
import type { Density, DesignStyle, TypographyPreference } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { Badge, Button, ColorSwatch, ConfirmDialog, Dialog, DsPreview, Field, Input, Select, Switch } from '../../components/common'
import { DENSITIES, STYLES, TYPOGRAPHY_PREFS } from '../../engine/options'
import { ThemePreview } from '../Themes/ThemePreview'
import { buildSystemFromMapping, proposeMapping, type GenerationMapping } from '../../analyzer/generateFromAnalysis'
import { effectiveColors } from '../../analyzer/effective'
import type { AnalysisRecord } from '../../analyzer/types/analyzer.types'

export function GenerateFromAnalysisDialog({ open, onClose, record, onGenerated }: { open: boolean; onClose: () => void; record: AnalysisRecord; onGenerated: (systemId: string) => void }) {
  const { active, addSystem, replaceSystem } = useDesignSystem()
  const { toast } = useToast()
  const [mapping, setMapping] = useState<GenerationMapping>(() => proposeMapping(record))
  const [applyBase, setApplyBase] = useState(true)
  const [applySpacing, setApplySpacing] = useState(true)
  const [applyRadius, setApplyRadius] = useState(true)
  const [confirmReplace, setConfirmReplace] = useState(false)
  useEffect(() => { if (open) setMapping(proposeMapping(record)) }, [open, record])

  const palette = useMemo(() => (record.result ? effectiveColors(record.result.palette.colors, record.edits) : []), [record])
  const colorOptions = useMemo(() => {
    const opts = palette.map((c) => ({ value: c.hex, label: `${c.hex.toUpperCase()} · ${c.role !== 'ignore' ? c.role : `${(c.share * 100).toFixed(1)}%`}` }))
    for (const hex of [mapping.primary, mapping.secondary]) if (hex && !opts.some((o) => o.value === hex)) opts.unshift({ value: hex, label: `${hex.toUpperCase()} · suggested` })
    return opts
  }, [palette, mapping.primary, mapping.secondary])

  const effective = useMemo<GenerationMapping>(() => ({ ...mapping, baseSize: applyBase ? mapping.baseSize : null, spacing: applySpacing ? mapping.spacing : null, radius: applyRadius ? mapping.radius : null }), [mapping, applyBase, applySpacing, applyRadius])
  const proposed = useMemo(() => buildSystemFromMapping(record, effective, record.result?.palette.isDark ?? false), [record, effective])

  const saveNew = () => { addSystem(proposed); onGenerated(proposed.id); toast({ title: `Saved "${proposed.name}"`, description: 'It is now the active system.' }); onClose() }
  const replaceActive = () => { const merged = { ...proposed, id: active.id, createdAt: active.createdAt, name: mapping.name || active.name }; replaceSystem(merged); onGenerated(active.id); setConfirmReplace(false); toast({ title: `Replaced "${active.name}"`, description: 'Save a version first next time if you want a fallback.' }); onClose() }

  const set = (patch: Partial<GenerationMapping>) => setMapping((m) => ({ ...m, ...patch }))

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        width="xl"
        title="Generate a design system from this analysis"
        description="The proposal maps the extracted colours and measurements onto the generator. Compare it with the active system, adjust the mapping, then save it as a new system or replace the active one."
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>Reject</Button>
            <Button variant="secondary" icon={<Replace size={14} />} onClick={() => setConfirmReplace(true)}>Replace “{active.name}”</Button>
            <Button variant="primary" icon={<Save size={14} />} onClick={saveNew}>Save as new system</Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-5 py-2 lg:grid-cols-[320px_minmax(0,1fr)]">
          <aside className="flex flex-col gap-3">
            <Field label="System name" htmlFor="gen-name"><Input id="gen-name" value={mapping.name} onChange={(e) => set({ name: e.target.value })} /></Field>
            <Field label="Primary colour" htmlFor="gen-primary"><Select id="gen-primary" value={mapping.primary} onChange={(e) => set({ primary: e.target.value })} options={colorOptions} /></Field>
            <Field label="Secondary colour" htmlFor="gen-secondary"><Select id="gen-secondary" value={mapping.secondary ?? ''} onChange={(e) => set({ secondary: e.target.value || null })} options={[{ value: '', label: 'Derive automatically' }, ...colorOptions]} /></Field>
            <Field label="Style" htmlFor="gen-style"><Select id="gen-style" value={mapping.style} onChange={(e) => set({ style: e.target.value as DesignStyle })} options={STYLES.map((s) => ({ value: s.id, label: s.name }))} /></Field>
            <Field label="Typography" htmlFor="gen-type"><Select id="gen-type" value={mapping.typography} onChange={(e) => set({ typography: e.target.value as TypographyPreference })} options={TYPOGRAPHY_PREFS.map((t) => ({ value: t.id, label: t.name }))} /></Field>
            <Field label="Density" htmlFor="gen-density"><Select id="gen-density" value={mapping.density} onChange={(e) => set({ density: e.target.value as Density })} options={DENSITIES.map((d) => ({ value: d.id, label: d.name }))} /></Field>
            <div className="flex flex-col gap-2 border-t border-line pt-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">Measured overrides</p>
              <Switch checked={applyBase && mapping.baseSize !== null} onChange={setApplyBase} disabled={mapping.baseSize === null} label={`Body size ${mapping.baseSize ? `${mapping.baseSize}px` : '(not measured)'}`} />
              <Switch checked={applySpacing && mapping.spacing !== null} onChange={setApplySpacing} disabled={mapping.spacing === null} label={`Spacing scale ${mapping.spacing ? `(${mapping.spacing.length} steps)` : '(too few steps)'}`} />
              <Switch checked={applyRadius && mapping.radius !== null} onChange={setApplyRadius} disabled={mapping.radius === null} label={`Corner radius ${mapping.radius !== null ? `≈${mapping.radius}px` : '(not measured)'}`} />
              {(mapping.headingFont || mapping.bodyFont) && <p className="text-[12px] text-ink-2">Fonts from the source: {mapping.headingFont ?? '—'} / {mapping.bodyFont ?? '—'}</p>}
            </div>
            {mapping.notes.length > 0 && <ul className="list-disc pl-4 text-[12px] leading-[1.5] text-amber-800">{mapping.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
          </aside>

          <div className="flex min-w-0 flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Compare title={`Current · ${active.name}`} ds={active} />
              <Compare title={`Proposed · ${proposed.name}`} ds={proposed} highlight />
            </div>
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">Proposed system preview · {proposed.themes.find((t) => t.id === proposed.activeThemeId)?.name}</p>
              <ThemePreview ds={proposed} themeId={proposed.activeThemeId} />
            </div>
          </div>
        </div>
      </Dialog>
      <ConfirmDialog open={confirmReplace} onClose={() => setConfirmReplace(false)} tone="danger" title={`Replace “${active.name}” with the generated system?`} description="Every token, theme and guideline of the active system is overwritten. Its id and version history are kept, so you can roll back from the Systems page if you saved a version." confirmLabel="Replace system" onConfirm={replaceActive} />
    </>
  )
}

function Compare({ title, ds, highlight }: { title: string; ds: import('../../types/designSystem').DesignSystem; highlight?: boolean }) {
  const theme = ds.themes.find((t) => t.id === ds.activeThemeId) ?? ds.themes[0]
  return (
    <section className={`rounded-card border p-3 ${highlight ? 'border-accent-200 bg-accent-50/40' : 'border-line bg-surface'}`} aria-label={title}>
      <p className="mb-2 flex items-center justify-between text-[12.5px] font-semibold text-ink">{title}{highlight && <Badge tone="accent"><Check size={10} className="mr-1" aria-hidden />proposed</Badge>}</p>
      <div className="mb-2 flex gap-1">{ds.colors.map((c) => <span key={c.id} className="flex flex-1 flex-col items-center gap-0.5"><ColorSwatch color={c.scale['500']} size={22} rounded={5} className="w-full" /><span className="text-[10px] text-ink-4">{c.name.slice(0, 9)}</span></span>)}</div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[12px]">
        <dt className="text-ink-3">Headings</dt><dd className="truncate text-ink" style={{ fontFamily: ds.typography.heading.stack }}>{ds.typography.heading.family}</dd>
        <dt className="text-ink-3">Body</dt><dd className="truncate text-ink" style={{ fontFamily: ds.typography.body.stack }}>{ds.typography.body.family} {ds.typography.baseSize}px</dd>
        <dt className="text-ink-3">Scale</dt><dd className="font-mono tabular text-ink">×{ds.typography.scaleRatio}</dd>
        <dt className="text-ink-3">Spacing</dt><dd className="truncate font-mono tabular text-ink">{ds.spacing.map((s) => s.value).join(' ')}</dd>
        <dt className="text-ink-3">Radius</dt><dd className="font-mono tabular text-ink">{ds.radius.filter((r) => r.value < 9999).map((r) => r.value).join(' / ')}</dd>
        <dt className="text-ink-3">Density</dt><dd className="text-ink">{ds.input.density}</dd>
        <dt className="text-ink-3">Themes</dt><dd className="text-ink">{ds.themes.map((t) => t.name).join(', ')} · {theme.name} active</dd>
      </dl>
      <DsPreview ds={ds} theme={theme} className="mt-2 flex flex-wrap items-center gap-2 rounded-control p-3">
        <span className="ds-btn ds-btn--primary ds-btn--sm">Primary</span>
        <span className="ds-btn ds-btn--secondary ds-btn--sm">Secondary</span>
        <span className="ds-badge ds-badge--success">Badge</span>
        <span className="ds-input ds-input--sm" style={{ width: 120 }}>Input</span>
      </DsPreview>
    </section>
  )
}
