import { useId, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, BarChart3, Check, ChevronDown, FileText, Home, Layers, Monitor, Moon, MoreHorizontal, Plus, Settings, Smartphone, Sun, Tablet, Users, Wallet, Zap } from 'lucide-react'
import type { DesignSystem } from '../../types/designSystem'
import { CATEGORIES } from '../../engine/generator'
import { DsPreview, SegmentedControl } from '../../components/common'
import { SAMPLE_BARS, SAMPLE_MONTHS, SAMPLE_SERIES, sampleFor, type SampleScreen } from './sampleContent'

type PreviewTheme = 'light' | 'dark'
type Device = 'desktop' | 'tablet' | 'mobile'

const DEVICE_WIDTH: Record<Device, string> = { desktop: '100%', tablet: '720px', mobile: '380px' }
const v = (name: string) => `var(--ds-${name})`
/** Card titles in a dense dashboard sit between body and h4 in size, but carry the heading's weight and tracking so the style shows */
const TITLE = { fontFamily: v('font-heading'), fontWeight: v('text-h4-weight'), letterSpacing: v('text-h4-letter-spacing'), fontSize: 14, lineHeight: '20px', color: v('color-text-primary') } as const
const NAV_ICONS = [Home, Wallet, FileText, Users, BarChart3, Settings]
const KPI_ICONS = [Layers, Users, FileText, Zap]

/**
 * The Studio's main preview: a sample product screen drawn entirely from the
 * system the form would generate. It is a picture of a product, so it is inert:
 * no tab stops, and one sentence describes it to assistive technology.
 */
export function StudioPreview({ ds, theme, onThemeChange }: { ds: DesignSystem; theme: PreviewTheme; onThemeChange: (t: PreviewTheme) => void }) {
  const [device, setDevice] = useState<Device>('desktop')
  const sample = sampleFor(ds.input.category)
  const category = CATEGORIES.find((c) => c.id === ds.input.category)?.name ?? 'product'

  return (
    <section aria-labelledby="studio-preview-title" className="rounded-card border border-line bg-surface shadow-card">
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-4">
        <div className="min-w-0">
          <h2 id="studio-preview-title" className="text-[14px] font-semibold text-ink">Live preview</h2>
          <p className="text-[12.5px] text-ink-3">Sample {category} screen, redrawn as you change settings</p>
        </div>
        <div className="flex items-center gap-2">
          <SegmentedControl<Device>
            size="sm"
            ariaLabel="Preview width"
            value={device}
            onChange={setDevice}
            options={[
              { value: 'desktop', title: 'Desktop', label: <><Monitor size={14} aria-hidden /><span className="sr-only">Desktop</span></> },
              { value: 'tablet', title: 'Tablet, 720px', label: <><Tablet size={14} aria-hidden /><span className="sr-only">Tablet</span></> },
              { value: 'mobile', title: 'Mobile, 380px', label: <><Smartphone size={14} aria-hidden /><span className="sr-only">Mobile</span></> },
            ]}
          />
          <SegmentedControl<PreviewTheme>
            size="sm"
            ariaLabel="Preview theme"
            value={theme}
            onChange={onThemeChange}
            options={[
              { value: 'light', title: 'Light theme', label: <><Sun size={14} aria-hidden /><span className="sr-only">Light</span></> },
              { value: 'dark', title: 'Dark theme', label: <><Moon size={14} aria-hidden /><span className="sr-only">Dark</span></> },
            ]}
          />
        </div>
      </header>

      <div className="px-3 pb-3 sm:px-4 sm:pb-4">
        <div className="rounded-[14px] bg-slate-100 p-2 sm:p-3">
          <div className="mx-auto overflow-hidden rounded-[12px] shadow-card ring-1 ring-black/5 motion-safe:transition-[max-width] motion-safe:duration-300" style={{ maxWidth: DEVICE_WIDTH[device] }}>
            <p className="sr-only" aria-live="polite">
              Sample {category} dashboard for {ds.name} in the {theme} theme: {ds.typography.heading.family} headings, {ds.typography.body.family} body text, primary colour {ds.input.primaryColor}.
            </p>
            <DsPreview ds={ds} themeId={theme} pinned className="@container" inert>
              <SampleScreenView ds={ds} sample={sample} />
            </DsPreview>
          </div>
        </div>
      </div>
    </section>
  )
}

function SampleScreenView({ ds, sample }: { ds: DesignSystem; sample: SampleScreen }) {
  const initial = ds.name.trim().charAt(0).toUpperCase() || 'D'
  const brand = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
      <span aria-hidden style={{ display: 'grid', placeItems: 'center', width: 30, height: 30, flex: 'none', borderRadius: v('radius-md'), background: v('color-interactive-primary'), color: v('color-text-on-primary'), fontWeight: 700, fontSize: 14 }}>{initial}</span>
      <span style={{ ...TITLE, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ds.name}</span>
    </div>
  )
  return (
    <div style={{ display: 'flex', minHeight: 540 }}>
      <aside className="hidden @2xl:flex" style={{ width: 188, flex: 'none', flexDirection: 'column', gap: 4, padding: 16, background: v('color-background-subtle'), borderRight: `1px solid ${v('color-border-subtle')}` }}>
        <div style={{ marginBottom: 14 }}>{brand}</div>
        {sample.nav.map((label, i) => {
          const Icon = NAV_ICONS[i] ?? Home
          return (
            <span key={label} className={i === 0 ? 'ds-sidenav__item is-active' : 'ds-sidenav__item'}>
              <Icon aria-hidden />{label}
            </span>
          )
        })}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col gap-4 p-4 @xl:p-6">
        <div className="@2xl:hidden">{brand}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <h3 className="ds-h4" style={{ fontSize: 20 }}>Good morning</h3>
            <p className="ds-body-sm ds-text-secondary" style={{ margin: '2px 0 0' }}>Here is what is happening across {ds.name} today.</p>
          </div>
          <span className="ds-btn ds-btn--secondary ds-btn--sm">This month<ChevronDown size={14} aria-hidden /></span>
        </div>

        <div className="grid grid-cols-2 gap-3 @4xl:grid-cols-4">
          {sample.kpis.map((k, i) => {
            const Icon = KPI_ICONS[i] ?? Layers
            return (
              <div key={k.label} className="ds-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                <Icon size={18} aria-hidden style={{ color: v('color-text-link') }} />
                <span style={{ ...TITLE, fontSize: 20, lineHeight: '26px', fontVariantNumeric: 'tabular-nums', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k.value}</span>
                <span className="ds-caption ds-text-secondary" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k.label}</span>
                <span className={`ds-badge ${k.down ? 'ds-badge--error' : 'ds-badge--success'}`} style={{ alignSelf: 'flex-start' }}>
                  {k.down ? <ArrowDownRight size={12} aria-hidden /> : <ArrowUpRight size={12} aria-hidden />}{k.delta}
                </span>
              </div>
            )
          })}
        </div>

        <div className="grid gap-3 @2xl:grid-cols-[1.5fr_1fr]">
          <AreaChartCard title={sample.chart} />
          <BarsCard title={sample.bars} value={sample.kpis[1]?.value ?? ''} />
        </div>

        <div className="ds-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <span style={TITLE}>Components</span>
            <span className="ds-link ds-body-sm">View all</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
            <span className="ds-btn ds-btn--primary">Primary</span>
            <span className="ds-btn ds-btn--secondary">Secondary</span>
            <span className="ds-btn ds-btn--ghost"><Plus size={15} aria-hidden />Add item</span>
            <span className="ds-toggle is-checked" />
            <span className="ds-check is-checked"><span className="ds-check__box"><Check strokeWidth={3} aria-hidden /></span></span>
            <span className="ds-check"><span className="ds-check__box" /></span>
            <span className="ds-check ds-check--radio is-checked"><span className="ds-check__box" /></span>
            <span className="ds-badge ds-badge--primary">Badge</span>
          </div>
        </div>
      </div>
    </div>
  )
}

function AreaChartCard({ title }: { title: string }) {
  const gradientId = useId()
  const W = 300, H = 120
  const max = Math.max(...SAMPLE_SERIES) * 1.1
  const pts = SAMPLE_SERIES.map((y, i) => [(i / (SAMPLE_SERIES.length - 1)) * W, H - (y / max) * H] as const)
  // Smooth the line with midpoint quadratic curves so it reads as a trend, not a zigzag
  let line = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 1; i < pts.length; i++) {
    const [px, py] = pts[i - 1]
    const [x, y] = pts[i]
    line += ` Q${px},${py} ${(px + x) / 2},${(py + y) / 2}`
  }
  line += ` T${pts[pts.length - 1][0]},${pts[pts.length - 1][1]}`
  const marker = pts[8]
  return (
    <div className="ds-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={TITLE}>{title}</span>
        <MoreHorizontal size={16} aria-hidden style={{ color: v('color-text-tertiary') }} />
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: '100%', height: 130, overflow: 'visible' }} aria-hidden>
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" style={{ stopColor: v('color-interactive-primary'), stopOpacity: 0.22 }} />
            <stop offset="1" style={{ stopColor: v('color-interactive-primary'), stopOpacity: 0 }} />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} style={{ stroke: v('color-border-subtle') }} strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />)}
        <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#${gradientId})`} />
        <path d={line} fill="none" style={{ stroke: v('color-interactive-primary') }} strokeWidth={2.25} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        <line x1={marker[0]} x2={marker[0]} y1={marker[1]} y2={H} style={{ stroke: v('color-interactive-primary') }} strokeOpacity={0.35} strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="ds-caption ds-text-tertiary" style={{ display: 'flex', justifyContent: 'space-between' }}>
        {SAMPLE_MONTHS.map((m) => <span key={m}>{m}</span>)}
      </div>
    </div>
  )
}

function BarsCard({ title, value }: { title: string; value: string }) {
  const shades = ['200', '200', '300', '300', '400', '500', '600']
  const max = Math.max(...SAMPLE_BARS)
  return (
    <div className="ds-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={TITLE}>{title}</span>
        <span className="ds-badge ds-badge--success"><ArrowUpRight size={12} aria-hidden />8%</span>
      </div>
      <div aria-hidden style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 112 }}>
        {SAMPLE_BARS.map((b, i) => (
          <span key={i} style={{ flex: 1, height: `${(b / max) * 100}%`, borderRadius: `${v('radius-sm')} ${v('radius-sm')} 2px 2px`, background: v(`color-primary-${shades[i]}`) }} />
        ))}
      </div>
      <div>
        <div style={{ ...TITLE, fontSize: 22, lineHeight: '28px', fontVariantNumeric: 'tabular-nums' }}>{value}</div>
        <div className="ds-caption ds-text-secondary">Last 7 days</div>
      </div>
    </div>
  )
}
