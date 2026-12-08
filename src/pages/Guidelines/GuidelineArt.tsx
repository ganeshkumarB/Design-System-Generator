import type { CSSProperties, ReactNode } from 'react'
import { Check, FileCode2, X } from 'lucide-react'
import { SHADE_KEYS, type ColorFamily, type DesignSystem } from '../../types/designSystem'
import { getTheme, semanticColor } from '../../engine/resolve'
import { usePreviewTheme } from '../../components/common/previewTheme'
import { contrastRatio } from '../../engine/color'
import { useFontLoader } from '../../hooks/useFontLoader'
import { renderInline } from '../../utils/markdown'
import { cx } from '../../utils/format'

/**
 * Pictures of the guideline sections, drawn from the system's own tokens (`sectionArt.tsx` picks one per section).
 * Pictures that only restate tokens are hidden from assistive tech (the text says the same);
 * pictures that carry the section's content (principles, do's and don'ts, contrast) stay readable.
 */

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

const lightId = (ds: DesignSystem) => ds.themes.find((t) => t.mode === 'light')?.id ?? ds.activeThemeId
const family = (ds: DesignSystem, role: ColorFamily['role']) => ds.colors.find((c) => c.role === role) ?? ds.colors[0]
const radiusOf = (ds: DesignSystem, id: string, fallback = 8) => ds.radius.find((r) => r.id === id)?.value ?? fallback
const sizeOf = (ds: DesignSystem, id: string, fallback: number) => ds.sizing.find((s) => s.id === id)?.value ?? fallback
const clampRadius = (v: number, max = 20) => (v >= 9999 ? 999 : Math.min(v, max))

function Panel({ children, className, decorative = true, style }: { children: ReactNode; className?: string; decorative?: boolean; style?: CSSProperties }) {
  return <div aria-hidden={decorative || undefined} className={cx('rounded-[10px] bg-surface-2 p-4 sm:p-5', className)} style={style}>{children}</div>
}

function Label({ children }: { children: ReactNode }) {
  return <span className="text-[11.5px] font-medium text-ink-3">{children}</span>
}

/* Introduction: the system at a glance; each figure jumps to its section */
export function IntroArt({ ds, onJump }: { ds: DesignSystem; onJump: (id: string) => void }) {
  const primary = family(ds, 'primary').scale
  const dark = ds.themes.find((t) => t.mode === 'dark')
  const darkBg = dark ? semanticColor(ds, 'background.canvas', dark.id) : '#0f172a'
  const tiles: { id: string; n: number; label: string; art: ReactNode }[] = [
    { id: 'color', n: ds.colors.length, label: 'Colour families', art: <span className="flex -space-x-1.5">{ds.colors.slice(0, 4).map((c) => <span key={c.id} className="h-5 w-5 rounded-full ring-2 ring-surface" style={{ background: c.scale['500'] }} />)}</span> },
    { id: 'typography', n: ds.typography.styles.length, label: 'Type styles', art: <span className="text-[20px] font-semibold leading-5 text-ink" style={{ fontFamily: ds.typography.heading.stack }}>Aa</span> },
    { id: 'spacing', n: ds.spacing.length, label: 'Spacing steps', art: <span className="flex items-end gap-[3px]">{[6, 10, 15, 20].map((h) => <span key={h} className="w-1.5 rounded-[2px]" style={{ height: h, background: primary['400'] }} />)}</span> },
    { id: 'elevation', n: ds.radius.length, label: 'Radii', art: <span className="h-5 w-5 border-r-2 border-t-2" style={{ borderColor: primary['500'], borderTopRightRadius: clampRadius(radiusOf(ds, 'lg', 12), 14) }} /> },
    { id: 'elevation', n: ds.shadows.length, label: 'Shadow levels', art: <span className="h-4 w-6 rounded-[4px] bg-white dark:bg-slate-100" style={{ boxShadow: ds.shadows[Math.min(2, ds.shadows.length - 1)]?.value }} /> },
    { id: 'themes', n: ds.themes.length, label: 'Themes', art: <span className="flex h-5 w-5 overflow-hidden rounded-full ring-1 ring-line"><span className="flex-1 bg-white" /><span className="flex-1" style={{ background: darkBg }} /></span> },
  ]
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
      {tiles.map((t) => (
        <li key={t.label} className="min-w-0">
          <button
            type="button"
            onClick={() => onJump(t.id)}
            aria-label={`${t.n} ${t.label.toLowerCase()}, go to the section`}
            className="flex w-full flex-col items-start gap-3 rounded-[10px] bg-surface-2 p-3 text-left outline-none transition-shadow hover:ring-1 hover:ring-line-strong focus-visible:ring-2 focus-visible:ring-accent-500"
          >
            <span aria-hidden className="flex h-6 items-center">{t.art}</span>
            <span className="flex flex-col">
              <span className="text-[20px] font-semibold leading-6 tabular-nums text-ink">{t.n}</span>
              <span className="text-[12px] text-ink-3">{t.label}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

export function PrinciplesArt({ items, ds }: { items: { title: string; body: string }[]; ds: DesignSystem }) {
  const accent = family(ds, 'primary').scale['600']
  return (
    <ol className={cx('grid gap-2', items.length >= 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
      {items.map((p, i) => (
        <li key={i} className="flex flex-col rounded-[10px] bg-surface-2 p-4">
          <span className="text-[12px] font-semibold tabular-nums" style={{ color: accent }}>{String(i + 1).padStart(2, '0')}</span>
          <span className="mt-2.5 text-[14px] font-semibold leading-snug text-ink">{p.title}</span>
          {p.body && <span className="mt-1 text-[12.5px] leading-[1.45] text-ink-3">{renderInline(p.body)}</span>}
        </li>
      ))}
    </ol>
  )
}

export function BrandArt({ ds }: { ds: DesignSystem }) {
  const p = family(ds, 'primary')
  const roles = [p, family(ds, 'secondary'), family(ds, 'neutral')].filter((c, i, a) => c && a.indexOf(c) === i)
  return (
    <Panel className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
      <span className="flex items-center gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center text-[20px] font-bold" style={{ background: p.scale['600'], color: semanticColor(ds, 'text.on-primary', lightId(ds)), borderRadius: clampRadius(radiusOf(ds, 'lg', 12), 16), fontFamily: ds.typography.heading.stack }}>
          {ds.name.trim().charAt(0).toUpperCase() || 'D'}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-[18px] font-semibold text-ink" style={{ fontFamily: ds.typography.heading.stack }}>{ds.name}</span>
          <span className="text-[12px] text-ink-3">{ds.typography.heading.family} · {ds.typography.body.family}</span>
        </span>
      </span>
      <span className="flex gap-3">
        {roles.map((c) => (
          <span key={c.id} className="flex flex-col gap-1">
            <span className="h-11 w-16 rounded-[8px] ring-1 ring-black/5" style={{ background: c.role === 'neutral' ? c.scale['500'] : c.base }} />
            <span className="text-[11.5px] font-medium text-ink-2">{c.name}</span>
            <span className="font-mono text-[11px] text-ink-3">{c.role === 'neutral' ? c.scale['500'] : c.base}</span>
          </span>
        ))}
      </span>
    </Panel>
  )
}

export function ColorArt({ ds }: { ds: DesignSystem }) {
  const shown = ds.colors.slice(0, 8)
  return (
    <Panel className="grid grid-cols-[84px_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5">
      {shown.map((c) => (
        <div key={c.id} className="contents">
          <span className="truncate text-[12px] text-ink-2">{c.name}</span>
          <span className="flex h-5 overflow-hidden rounded-[6px]">
            {SHADE_KEYS.map((k) => <span key={k} className="flex-1" style={{ background: c.scale[k] }} />)}
          </span>
        </div>
      ))}
      <span />
      <span className="flex justify-between font-mono text-[10.5px] text-ink-4"><span>50</span><span>500</span><span>950</span></span>
    </Panel>
  )
}

export function TypeArt({ ds }: { ds: DesignSystem }) {
  useFontLoader(ds.typography)
  const sorted = [...ds.typography.styles].sort((a, b) => b.fontSize - a.fontSize)
  // Up to five steps spread across the scale, largest first
  // Sizes above 20px are compressed toward a 40px ceiling, so the steps keep their order without overflowing
  const top = sorted[0]?.fontSize ?? 40
  const shown = (px: number) => (px <= 20 || top <= 40 ? px : 20 + ((px - 20) * 20) / (top - 20))
  const picks = sorted.length <= 5 ? sorted : [0, 0.25, 0.5, 0.75, 1].map((f) => sorted[Math.round(f * (sorted.length - 1))]).filter((s, i, a) => a.indexOf(s) === i)
  return (
    <Panel className="flex flex-col">
      {picks.map((s) => (
        <div key={s.id} className="flex items-baseline justify-between gap-4 border-b border-line py-1.5 first:pt-0 last:border-b-0 last:pb-0">
          <span
            className="min-w-0 truncate text-ink"
            style={{ fontFamily: ds.typography[s.font].stack, fontSize: shown(s.fontSize), fontWeight: s.fontWeight, lineHeight: 1.25, letterSpacing: `${s.letterSpacing}em`, textTransform: s.textTransform }}
          >
            Clear and calm
          </span>
          <span className="shrink-0 font-mono text-[11px] text-ink-3">{s.name} · {s.fontSize}/{Math.round(s.fontSize * s.lineHeight)}</span>
        </div>
      ))}
    </Panel>
  )
}

export function SpacingArt({ ds }: { ds: DesignSystem }) {
  const steps = ds.spacing.filter((s) => s.value > 0).slice(0, 12)
  const max = Math.max(...steps.map((s) => s.value), 1)
  const fill = family(ds, 'primary').scale['300']
  return (
    <Panel className="overflow-x-auto">
      <span className="flex h-[112px] min-w-max items-end gap-3">
        {steps.map((s) => (
          <span key={s.id} className="flex w-7 flex-col items-center gap-1.5">
            <span className="w-4 rounded-[3px]" style={{ height: Math.max(4, (s.value / max) * 84), background: fill }} />
            <span className="font-mono text-[10.5px] text-ink-3">{s.value}</span>
          </span>
        ))}
      </span>
    </Panel>
  )
}

export function ElevationArt({ ds }: { ds: DesignSystem }) {
  const p = family(ds, 'primary').scale
  const md = radiusOf(ds, 'md')
  return (
    <Panel className="flex flex-col gap-5">
      <div className="flex flex-col gap-2.5">
        <Label>Radius</Label>
        <span className="flex flex-wrap gap-4">
          {ds.radius.map((r) => (
            <span key={r.id} className="flex w-12 flex-col items-center gap-1.5">
              <span className="h-10 w-10 border-[1.5px]" style={{ background: p['50'], borderColor: p['400'], borderRadius: clampRadius(r.value) }} />
              <span className="font-mono text-[10.5px] text-ink-3">{r.value >= 9999 ? 'full' : r.value}</span>
            </span>
          ))}
        </span>
      </div>
      <div className="flex flex-col gap-2.5">
        <Label>Shadow</Label>
        <span className="flex flex-wrap gap-5">
          {ds.shadows.map((s) => (
            <span key={s.id} className="flex flex-col items-center gap-2">
              <span className="h-9 w-14 bg-white dark:bg-slate-100" style={{ boxShadow: s.value, borderRadius: clampRadius(md, 12) }} />
              <span className="font-mono text-[10.5px] text-ink-3">{s.name}</span>
            </span>
          ))}
        </span>
      </div>
    </Panel>
  )
}

/** A few controls drawn with the system's own tokens, in its light or dark theme to match the app */
function useLook(ds: DesignSystem) {
  const id = usePreviewTheme(ds, getTheme(ds, lightId(ds))).id
  const t = (name: string) => semanticColor(ds, name, id)
  return { t, radius: clampRadius(radiusOf(ds, 'md'), 14), height: sizeOf(ds, 'control-md', 36), font: ds.typography.body.stack }
}

export function ComponentsArt({ ds }: { ds: DesignSystem }) {
  const { t, radius, height, font } = useLook(ds)
  const control = { height, borderRadius: radius, fontFamily: font, fontSize: 13 }
  return (
    <Panel className="flex flex-wrap items-center gap-3" style={{ background: t('background.canvas') }}>
      <span className="inline-flex items-center px-4 font-medium" style={{ ...control, background: t('interactive.primary'), color: t('text.on-primary') }}>Save changes</span>
      <span className="inline-flex items-center border px-4 font-medium" style={{ ...control, background: t('surface.default'), borderColor: t('border.default'), color: t('text.primary') }}>Cancel</span>
      <span className="inline-flex w-44 items-center border px-3" style={{ ...control, background: t('surface.default'), borderColor: t('border.default'), color: t('text.tertiary') }}>Search accounts</span>
      <span className="inline-flex items-center gap-2" style={{ fontFamily: font, fontSize: 13, color: t('text.primary') }}>
        <span className="grid h-4 w-4 place-items-center" style={{ background: t('interactive.primary'), borderRadius: Math.min(radius, 4), color: t('text.on-primary') }}><Check size={11} strokeWidth={3} /></span>
        Notify team
      </span>
      <span className="relative h-5 w-9 rounded-full" style={{ background: t('interactive.primary') }}><span className="absolute right-0.5 top-0.5 h-4 w-4 rounded-full bg-white" /></span>
      <span className="inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-medium" style={{ background: t('feedback.success-bg'), color: t('text.success'), fontFamily: font }}>Active</span>
    </Panel>
  )
}

export function VariantsArt({ ds }: { ds: DesignSystem }) {
  const { t, radius, font } = useLook(ds)
  const base = { borderRadius: radius, fontFamily: font, fontSize: 13 }
  const sizes = [['control-sm', 30], ['control-md', 36], ['control-lg', 44]] as const
  return (
    <Panel className="flex flex-col gap-5" style={{ background: t('background.canvas') }}>
      <div className="flex flex-col gap-2.5">
        <span className="text-[11.5px] font-medium" style={{ color: t('text.secondary') }}>Variants</span>
        <span className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex h-9 items-center px-4 font-medium" style={{ ...base, background: t('interactive.primary'), color: t('text.on-primary') }}>Primary</span>
          <span className="inline-flex h-9 items-center border px-4 font-medium" style={{ ...base, background: t('surface.default'), borderColor: t('border.default'), color: t('text.primary') }}>Secondary</span>
          <span className="inline-flex h-9 items-center px-4 font-medium" style={{ ...base, color: t('text.link') }}>Ghost</span>
          <span className="inline-flex h-9 items-center px-4 font-medium" style={{ ...base, background: t('feedback.error'), color: t('text.on-error') }}>Delete</span>
        </span>
      </div>
      <div className="flex flex-col gap-2.5">
        <span className="text-[11.5px] font-medium" style={{ color: t('text.secondary') }}>Sizes</span>
        <span className="flex flex-wrap items-end gap-2.5">
          {sizes.map(([id, fb], i) => (
            <span key={id} className="inline-flex items-center px-4 font-medium" style={{ ...base, height: sizeOf(ds, id, fb), fontSize: 12 + i, background: t('interactive.primary'), color: t('text.on-primary') }}>{['Small', 'Medium', 'Large'][i]}</span>
          ))}
        </span>
      </div>
    </Panel>
  )
}

export function AccessibilityArt({ ds }: { ds: DesignSystem }) {
  const { t } = useLook(ds)
  const min = ds.input.accessibility === 'aaa' ? 7 : 4.5
  const level = ds.input.accessibility.toUpperCase()
  const pairs: { label: string; fg: string; bg: string; min: number; ring?: boolean }[] = [
    { label: 'Body text', fg: t('text.primary'), bg: t('surface.default'), min },
    { label: 'Secondary text', fg: t('text.secondary'), bg: t('surface.default'), min },
    { label: 'Button label', fg: t('text.on-primary'), bg: t('interactive.primary'), min },
    { label: 'Link', fg: t('text.link'), bg: t('surface.default'), min },
    { label: 'Focus ring', fg: t('focus.ring'), bg: t('surface.default'), min: 3, ring: true },
  ]
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(176px,1fr))] gap-2">
      {pairs.map((p) => {
        const ratio = HEX.test(p.fg) && HEX.test(p.bg) ? contrastRatio(p.fg, p.bg) : null
        const pass = ratio !== null && ratio >= p.min
        return (
          <li key={p.label} className="flex items-center gap-3 rounded-[10px] bg-surface-2 p-2.5">
            <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-[8px] text-[15px] font-semibold ring-1 ring-black/5" style={{ background: p.bg, color: p.fg }}>
              {p.ring ? <span className="h-5 w-5 rounded-[5px] ring-2 ring-offset-2" style={{ ['--tw-ring-color' as string]: p.fg, ['--tw-ring-offset-color' as string]: p.bg }} /> : 'Aa'}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-[12px] text-ink-3">{p.label}</span>
              <span className="flex items-center gap-1.5">
                <span className="text-[13.5px] font-semibold tabular-nums text-ink">{ratio === null ? 'n/a' : `${ratio.toFixed(1)}:1`}</span>
                <span className={cx('inline-flex items-center gap-0.5 rounded-[5px] px-1 text-[10.5px] font-semibold', pass ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700')}>
                  {pass ? <Check size={10} strokeWidth={3} aria-hidden /> : <X size={10} strokeWidth={3} aria-hidden />}
                  {p.ring ? '3:1' : level}
                  <span className="sr-only">{pass ? 'passes' : 'fails'}</span>
                </span>
              </span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

export function ThemesArt({ ds }: { ds: DesignSystem }) {
  return (
    <Panel className="flex flex-wrap gap-4">
      {ds.themes.slice(0, 3).map((theme) => {
        const t = (n: string) => semanticColor(ds, n, theme.id)
        return (
          <span key={theme.id} className="flex flex-col gap-2">
            <span className="flex h-[104px] w-[208px] overflow-hidden rounded-[8px] ring-1 ring-black/10" style={{ background: t('background.canvas') }}>
              <span className="flex w-11 flex-col gap-1.5 p-2" style={{ background: t('surface.default'), borderRight: `1px solid ${t('border.subtle')}` }}>
                <span className="h-3 w-3 rounded-[3px]" style={{ background: t('interactive.primary') }} />
                {[80, 64, 72].map((w) => <span key={w} className="h-1.5 rounded-full" style={{ width: `${w}%`, background: t('text.tertiary'), opacity: 0.5 }} />)}
              </span>
              <span className="flex flex-1 flex-col gap-2 p-2.5">
                <span className="h-2 w-[55%] rounded-full" style={{ background: t('text.primary') }} />
                <span className="flex flex-1 flex-col justify-between rounded-[6px] p-2" style={{ background: t('surface.raised'), border: `1px solid ${t('border.default')}` }}>
                  <span className="flex flex-col gap-1">
                    <span className="h-1.5 w-[80%] rounded-full" style={{ background: t('text.secondary'), opacity: 0.6 }} />
                    <span className="h-1.5 w-[60%] rounded-full" style={{ background: t('text.secondary'), opacity: 0.6 }} />
                  </span>
                  <span className="h-3.5 w-12 self-end rounded-[4px]" style={{ background: t('interactive.primary') }} />
                </span>
              </span>
            </span>
            <span className="text-[12px] font-medium text-ink-2">{theme.name}</span>
          </span>
        )
      })}
    </Panel>
  )
}

export function DeveloperArt({ ds }: { ds: DesignSystem }) {
  const { t } = useLook(ds)
  const slug = ds.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'design-system'
  const files = ['tokens.css', 'components.css', 'tokens.json', 'tokens.app.json', 'tailwind.css']
  const space = ds.spacing.find((s) => s.name === '4')?.value ?? 16
  const lines: [string, string, string?][] = [
    ['--color-text-primary', t('text.primary'), t('text.primary')],
    ['--color-interactive-primary', t('interactive.primary'), t('interactive.primary')],
    ['--spacing-4', `${space}px`],
    ['--radius-md', `${radiusOf(ds, 'md')}px`],
  ]
  return (
    <Panel className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <span className="flex flex-col gap-1.5">
        {files.map((f) => (
          <span key={f} className="flex min-w-0 items-center gap-2 rounded-[7px] bg-surface px-2.5 py-1.5 ring-1 ring-line">
            <FileCode2 size={14} className="shrink-0 text-ink-3" />
            <span className="truncate font-mono text-[11.5px] text-ink-2">{slug}-{f}</span>
          </span>
        ))}
      </span>
      <span className="flex flex-col justify-center gap-1 rounded-[8px] bg-slate-900 p-3.5 font-mono text-[11.5px] leading-[1.7]">
        <span className="text-slate-500">:root {'{'}</span>
        {lines.map(([k, v, swatch]) => (
          <span key={k} className="flex min-w-0 items-center gap-1.5 pl-4">
            <span className="truncate text-sky-300">{k}<span className="text-slate-500">:</span></span>
            {swatch && <span className="h-2.5 w-2.5 shrink-0 rounded-[2px] ring-1 ring-white/20" style={{ background: swatch }} />}
            <span className="text-[#f1f5f9]">{v}<span className="text-slate-500">;</span></span>
          </span>
        ))}
        <span className="text-slate-500">{'}'}</span>
      </span>
    </Panel>
  )
}

export function DosDontsArt({ dos, donts }: { dos: string[]; donts: string[] }) {
  const col = (title: string, items: string[], good: boolean) => (
    <div className="flex flex-col gap-2.5 rounded-[10px] bg-surface-2 p-4">
      <span className="flex items-center gap-2">
        <span className={cx('grid h-5 w-5 place-items-center rounded-full', good ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700')}>
          {good ? <Check size={12} strokeWidth={3} aria-hidden /> : <X size={12} strokeWidth={3} aria-hidden />}
        </span>
        <h3 className="text-[13px] font-semibold text-ink">{title}</h3>
      </span>
      <ul className="flex flex-col gap-1.5">
        {items.map((it, i) => <li key={i} className="text-[13px] leading-[1.45] text-ink-2">{renderInline(it)}</li>)}
      </ul>
    </div>
  )
  return <div className="grid gap-2 md:grid-cols-2">{col('Do', dos, true)}{col("Don't", donts, false)}</div>
}
