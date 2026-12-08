import { useState } from 'react'
import { AlertTriangle, ArrowLeft, ChevronRight, RotateCcw, WifiOff } from 'lucide-react'
import type { FontSlot, TypePreset, TypeStyle, Typography } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { preloadFont } from '../../hooks/useFontLoader'
import type { FontStatus } from '../../hooks/useFontStatus'
import { FONT_WEIGHTS } from '../../engine/typography'
import {
  TYPE_PRESETS, applyPreset, applyScale, editStyle, figmaStyleName, fontWeights, fontsForSlot, isOverridden, lineHeightPx,
  ratioFor, resetStyle, scaledStyle, setStep, stepOf, type TypeIssue,
} from '../../engine/typeScale'
import { Badge, Button, Field, NumberInput, Select, Switch } from '../../components/common'
import { FontSelect } from '../../components/typography/FontSelect'
import { cx } from '../../utils/format'
import { componentsUsing } from './styleUsage'

const SLOTS: { slot: FontSlot; label: string }[] = [
  { slot: 'heading', label: 'Heading' },
  { slot: 'body', label: 'Body' },
  { slot: 'mono', label: 'Mono' },
]

const STEP_LABEL = (n: number) => (n > 0 ? `+${n}` : String(n))

function Section({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cx('flex flex-col gap-3 border-t border-line px-4 py-4 first:border-t-0', className)}>
      <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-3">{title}</h3>
      {children}
    </section>
  )
}

function FontNote({ status, family }: { status?: FontStatus; family: string }) {
  if (status === 'loading') return <p className="text-[11.5px] text-ink-3" aria-live="polite">Loading {family}…</p>
  if (status === 'failed') return <p className="text-[11.5px] text-amber-800">{family} didn't load. Previews use the fallback stack.</p>
  return null
}

/* ---------- No style selected: the system's settings ---------- */

export function SystemSettings({ t, issues, fontStatus, onSelect }: { t: Typography; issues: TypeIssue[]; fontStatus: Record<string, FontStatus>; onSelect: (id: string) => void }) {
  const { updateActive } = useDesignSystem()
  const [advanced, setAdvanced] = useState(false)
  const update = (fn: (t: Typography) => Typography) => updateActive((ds) => ({ ...ds, typography: fn(ds.typography) }))
  const preset = t.preset
  const offline = Object.values(fontStatus).includes('offline')

  return (
    <div>
      {offline && (
        <p className="flex gap-2 border-b border-line bg-amber-50 px-4 py-2.5 text-[12px] text-amber-900">
          <WifiOff size={14} aria-hidden className="mt-0.5 shrink-0" />
          Offline, so web fonts can't load. Previews show the fallback, and exported font stacks fall back to system fonts wherever the font isn't installed.
        </p>
      )}
      <Section title="Font families">
        {SLOTS.map(({ slot, label }) => (
          <Field key={slot} label={label} htmlFor={`type-font-${slot}`}>
            <FontSelect
              id={`type-font-${slot}`}
              value={t[slot].family}
              fonts={fontsForSlot(slot)}
              onChange={(choice) => { preloadFont(choice.googleQuery); update((x) => ({ ...x, [slot]: choice })) }}
            />
            <FontNote status={fontStatus[t[slot].family]} family={t[slot].family} />
          </Field>
        ))}
      </Section>

      <Section title="Scale">
        <div role="radiogroup" aria-label="Scale preset" className="flex flex-col gap-1.5">
          {TYPE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={preset === p.id}
              onClick={() => update((x) => applyPreset(x, p.id as TypePreset))}
              className={cx('flex flex-col rounded-control border px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent-500', preset === p.id ? 'border-ink bg-slate-50' : 'border-line hover:border-line-strong')}
            >
              <span className="text-[13px] font-medium text-ink">{p.name}</span>
              <span className="text-[11.5px] text-ink-3">{p.hint}</span>
            </button>
          ))}
          {!preset && <p className="text-[11.5px] text-ink-3">This system uses its original modular scale. Pick a preset to switch; sizes you set by hand stay.</p>}
        </div>
        <Field label="Base size" htmlFor="type-base" hint="12–20 px">
          <NumberInput id="type-base" value={t.baseSize} min={12} max={20} step={1} unit="px" onChange={(v) => update((x) => applyScale(x, { baseSize: Math.min(20, Math.max(12, Math.round(v))) }))} />
        </Field>
        <Switch checked={!!t.snapLineHeight} onChange={(v) => update((x) => applyScale(x, { snapLineHeight: v }))} label="Snap line height to 4px" description="Line boxes land on the spacing grid." />
        <button type="button" aria-expanded={advanced} onClick={() => setAdvanced((a) => !a)} className="flex w-fit items-center gap-1 rounded text-[12px] font-medium text-ink-2 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-500">
          <ChevronRight size={13} aria-hidden className={cx('transition-transform motion-reduce:transition-none', advanced && 'rotate-90')} />Advanced
        </button>
        {advanced && (
          <div className="flex flex-col gap-3">
            <Field label="Ratio" htmlFor="type-ratio" hint={preset && preset !== 'expressive' ? 'Used by Expressive; product presets use a fixed product scale' : '1.05–1.8'}>
              <NumberInput id="type-ratio" value={t.scaleRatio} min={1.05} max={1.8} step={0.005} onChange={(v) => update((x) => applyScale(x, { scaleRatio: Math.min(1.8, Math.max(1.05, Number(v.toFixed(3)))) }))} />
            </Field>
            <Field label="Mobile ratio" htmlFor="type-mobile" hint="Headings on screens up to 640px. Empty keeps desktop sizes.">
              <NumberInput id="type-mobile" value={t.mobileRatio ?? NaN} min={1.05} max={1.5} step={0.005} onChange={(v) => update((x) => applyScale(x, { mobileRatio: Math.min(1.5, Math.max(1.05, Number(v.toFixed(3)))) }))} />
            </Field>
            {t.mobileRatio !== undefined && <Button size="xs" variant="ghost" className="w-fit" onClick={() => update((x) => applyScale(x, { mobileRatio: undefined }))}>Keep desktop sizes on mobile</Button>}
          </div>
        )}
      </Section>

      <Section title={issues.length ? `Checks · ${issues.length}` : 'Checks'}>
        {issues.length === 0 ? (
          <p className="text-[12.5px] text-ink-2">No type issues: reading sizes, the 4px grid, weights and heading steps all check out.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {issues.map((i) => (
              <li key={i.id} className="flex gap-2 text-[12.5px] leading-[1.45] text-ink-2">
                <AlertTriangle size={13} aria-hidden className={cx('mt-0.5 shrink-0', i.severity === 'warning' ? 'text-amber-600' : 'text-ink-4')} />
                <span>
                  {i.message}
                  {i.styleId && <> <button type="button" onClick={() => onSelect(i.styleId!)} className="font-medium text-accent-700 underline-offset-2 hover:underline">Inspect</button></>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  )
}

/* ---------- A style selected: its properties ---------- */

export function StyleProperties({ t, style: s, issues, onBack }: { t: Typography; style: TypeStyle; issues: TypeIssue[]; onBack: () => void }) {
  const { updateActive } = useDesignSystem()
  const update = (fn: (t: Typography) => Typography) => updateActive((ds) => ({ ...ds, typography: fn(ds.typography) }))
  const edit = (patch: Partial<TypeStyle>) => update((x) => editStyle(x, s.id, patch))
  const scaled = scaledStyle(t, s)
  const step = stepOf(s)
  const font = t[s.font]
  const weights = fontWeights(font)
  const weightOptions = Array.from(new Set([...FONT_WEIGHTS.filter((w) => weights.includes(w)), s.fontWeight])).sort((a, b) => a - b)
  const lh = lineHeightPx(s)
  const own = issues.filter((i) => i.styleId === s.id)
  const used = componentsUsing(s.id)
  const sizeOverride = isOverridden(s, 'fontSize')
  const lhOverride = isOverridden(s, 'lineHeight')

  return (
    <div>
      <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
        <Button size="xs" variant="ghost" icon={<ArrowLeft size={13} aria-hidden />} onClick={onBack} aria-label="Back to system settings">System</Button>
        <h2 className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-ink">{s.name}</h2>
        {(sizeOverride || lhOverride) && <Button size="xs" variant="ghost" icon={<RotateCcw size={12} aria-hidden />} onClick={() => update((x) => resetStyle(x, s.id))}>Reset to scale</Button>}
      </div>

      {own.length > 0 && (
        <ul className="flex flex-col gap-1.5 border-b border-line bg-amber-50 px-4 py-2.5">
          {own.map((i) => <li key={i.id} className="flex gap-2 text-[12px] text-amber-900"><AlertTriangle size={13} aria-hidden className="mt-0.5 shrink-0" />{i.message}</li>)}
        </ul>
      )}

      <Section title="Properties">
        <Field label="Family slot" htmlFor="ts-slot" hint={`${font.family} · change families in the system settings`}>
          <Select id="ts-slot" value={s.font} onChange={(e) => edit({ font: e.target.value as FontSlot })} options={SLOTS.map((x) => ({ value: x.slot, label: `${x.label} · ${t[x.slot].family}` }))} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Size" htmlFor="ts-size" hint={scaled ? `Scale: ${scaled.fontSize}px` : undefined}>
            <NumberInput id="ts-size" value={s.fontSize} min={8} max={120} step={1} unit="px" onChange={(v) => edit({ fontSize: Math.round(v) })} />
          </Field>
          {step !== undefined && (
            <Field label="Scale step" htmlFor="ts-step">
              <Select id="ts-step" value={String(step)} onChange={(e) => update((x) => setStep(x, s.id, Number(e.target.value)))} options={[-2, -1, 0, 1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: STEP_LABEL(n) }))} />
            </Field>
          )}
        </div>
        {sizeOverride && (
          <p className="flex items-center gap-2 text-[12px] text-ink-2">
            <Badge tone="warning">Override</Badge>Kept when the scale changes.
            <button type="button" onClick={() => update((x) => resetStyle(x, s.id, 'fontSize'))} className="font-medium text-accent-700 underline-offset-2 hover:underline">Reset size</button>
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Line height" htmlFor="ts-lh" hint={`${s.lineHeight} × size`}>
            <NumberInput id="ts-lh" value={lh} min={s.fontSize} max={s.fontSize * 3} step={t.snapLineHeight ? 4 : 1} unit="px" onChange={(v) => edit({ lineHeight: ratioFor(Math.round(v), s.fontSize) })} />
          </Field>
          <Field label="Weight" htmlFor="ts-weight" hint={weights.includes(s.fontWeight) ? `${font.family} has ${weights.length}` : 'Not in this font'}>
            <Select id="ts-weight" value={String(s.fontWeight)} onChange={(e) => edit({ fontWeight: Number(e.target.value) })} options={weightOptions.map((w) => ({ value: String(w), label: weights.includes(w) ? String(w) : `${w} (not in font)` }))} />
          </Field>
        </div>
        {lhOverride && (
          <p className="flex items-center gap-2 text-[12px] text-ink-2">
            <Badge tone="warning">Override</Badge>Line height set by hand.
            <button type="button" onClick={() => update((x) => resetStyle(x, s.id, 'lineHeight'))} className="font-medium text-accent-700 underline-offset-2 hover:underline">Reset</button>
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Tracking" htmlFor="ts-track" hint="em">
            <NumberInput id="ts-track" value={s.letterSpacing} min={-0.1} max={0.3} step={0.005} onChange={(v) => edit({ letterSpacing: Number(v.toFixed(3)) })} />
          </Field>
          <Field label="Case" htmlFor="ts-case">
            <Select id="ts-case" value={s.textTransform ?? 'none'} onChange={(e) => edit({ textTransform: e.target.value as 'none' | 'uppercase' })} options={[{ value: 'none', label: 'As written' }, { value: 'uppercase', label: 'Uppercase' }]} />
          </Field>
        </div>
        <Switch
          checked={!!s.features?.includes('tnum')}
          onChange={(v) => edit({ features: v ? [...(s.features ?? []), 'tnum'] : s.features?.filter((f) => f !== 'tnum') })}
          label="Tabular numbers"
          description="Digits share one width, so columns of figures line up."
        />
      </Section>

      <Section title="Where it's used">
        {used.length ? (
          <ul className="flex flex-wrap gap-1.5">{used.map((c) => <li key={c}><Badge>{c}</Badge></li>)}</ul>
        ) : (
          <p className="text-[12.5px] text-ink-3">No built-in component sets this style directly; use it for page text.</p>
        )}
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[12px]">
          <dt className="text-ink-3">Figma style</dt><dd className="truncate font-mono text-ink">{figmaStyleName(s)}</dd>
          <dt className="text-ink-3">CSS class</dt><dd className="truncate font-mono text-ink">.text-{s.id}</dd>
        </dl>
      </Section>
    </div>
  )
}
