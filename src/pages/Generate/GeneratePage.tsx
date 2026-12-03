import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { ArrowRight, Check, Image as ImageIcon, LayoutTemplate, Link2, MessageSquare, Palette, RefreshCw, Sparkles, SquareDashed, Wand2 } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { InputMode } from '../../types/designSystem'
import { defaultInput, generateWithDefaults, regenerateWithDefaults } from '../../workspace/defaults'
import { markNextChange } from '../../store/changeTracking'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { readQueryParamOnce } from '../../hooks/useQueryParam'
import { Button, Dialog } from '../../components/common'
import { CATEGORIES, DENSITIES, STYLES } from '../../engine/generator'
import { cx } from '../../utils/format'
import { ProductFields, StyleFields } from './ConfigSection'
import { StudioPreview } from './StudioPreview'
import { StudioStats } from './StudioStats'
import { BrandBlock, PromptBlock, ScratchBlock, ScreenshotBlock, UrlBlock } from './ModeBlocks'
import { SCRATCH_DEFAULTS, useGeneratorForm } from './useGeneratorForm'

const MODES: { id: InputMode; label: string; short: string; icon: React.ReactNode }[] = [
  { id: 'prompt', label: 'Prompt', short: 'Prompt', icon: <MessageSquare size={16} aria-hidden /> },
  { id: 'url', label: 'Website URL', short: 'Website', icon: <Link2 size={16} aria-hidden /> },
  { id: 'screenshot', label: 'Screenshot', short: 'Screenshot', icon: <ImageIcon size={16} aria-hidden /> },
  { id: 'brand', label: 'Brand / Logo', short: 'Brand', icon: <Palette size={16} aria-hidden /> },
  { id: 'scratch', label: 'Start from scratch', short: 'Scratch', icon: <SquareDashed size={16} aria-hidden /> },
]

const STEPS = [
  { id: 'studio-step-product', label: 'Product' },
  { id: 'studio-step-style', label: 'Style' },
  { id: 'studio-step-generate', label: 'Generate' },
] as const

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduce'

/** Five input modes as a compact tab grid that fits a narrow column without hiding any of them */
function ModePicker({ value, onChange }: { value: InputMode; onChange: (m: InputMode) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const onKeyDown = (e: KeyboardEvent) => {
    const idx = MODES.findIndex((m) => m.id === value)
    let next = idx
    if (e.key === 'ArrowRight') next = (idx + 1) % MODES.length
    else if (e.key === 'ArrowLeft') next = (idx - 1 + MODES.length) % MODES.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = MODES.length - 1
    else return
    e.preventDefault()
    onChange(MODES[next].id)
    ref.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus()
  }
  return (
    <div ref={ref} role="tablist" aria-label="Start from" onKeyDown={onKeyDown} className="grid grid-cols-3 gap-1.5 @md:grid-cols-5">
      {MODES.map((m) => {
        const selected = m.id === value
        return (
          <button
            key={m.id}
            type="button"
            role="tab"
            id={`studio-mode-${m.id}`}
            aria-selected={selected}
            aria-controls="studio-mode-panel"
            aria-label={m.label}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(m.id)}
            className={cx(
              'flex h-[58px] min-w-0 flex-col items-center justify-center gap-1 rounded-[12px] border text-[12px] font-medium transition-colors',
              selected ? 'border-accent-300 bg-accent-50 text-accent-800' : 'border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink',
            )}
          >
            <span className={selected ? 'text-accent-700' : 'text-ink-3'}>{m.icon}</span>
            <span className="max-w-full truncate px-1">{m.short}</span>
          </button>
        )
      })}
    </div>
  )
}

function StepHeading({ id, n, title, hint }: { id: string; n: number; title: string; hint?: string }) {
  return (
    <div className="flex items-start gap-3">
      <span aria-hidden className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-100 text-[12px] font-semibold text-accent-800">{n}</span>
      <div className="min-w-0">
        <h2 id={id} tabIndex={-1} className="text-[15px] font-semibold leading-6 text-ink outline-none">{title}</h2>
        {hint && <p className="text-[12.5px] leading-[1.45] text-ink-3">{hint}</p>}
      </div>
    </div>
  )
}

/** Decorative line field behind the hero metrics; static, so it needs no reduced-motion handling */
function HeroWaves() {
  const paths = Array.from({ length: 9 }, (_, i) => {
    const o = i * 9
    return `M0 ${150 + o} C 140 ${60 + o}, 260 ${230 - o}, 420 ${120 + o * 0.6} S 640 ${20 + o}, 760 ${90 + o}`
  })
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 760 260" preserveAspectRatio="none" className="pointer-events-none absolute -right-4 -top-6 hidden h-[260px] w-[70%] text-accent-300 lg:block">
      {paths.map((d, i) => <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth="1" opacity={0.18 + i * 0.05} />)}
    </svg>
  )
}

/** Modes whose top block owns the colour fields (so they are not repeated in the configuration) */
const MODE_OWNS_COLORS: InputMode[] = ['url', 'brand']
const MODE_OWNS_BRAND: InputMode[] = ['url', 'brand', 'scratch']

export default function GeneratePage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const { active, addSystem, replaceSystem } = useDesignSystem()
  const { toast } = useToast()
  // Home's quick actions link here with ?mode=prompt or ?mode=scratch; those start from the defaults, not from the active system
  const [startMode] = useState(() => { const m = readQueryParamOnce('mode'); return MODES.some((x) => x.id === m) ? (m as InputMode) : null })
  const form = useGeneratorForm(startMode ? { ...defaultInput(), mode: startMode, ...(startMode === 'scratch' ? SCRATCH_DEFAULTS : {}) } : active.input)
  const { input, validInput, blockingReason } = form
  const [loadedFrom, setLoadedFrom] = useState<string | null>(startMode ? null : active.name)
  const [previewTheme, setPreviewTheme] = useState<'light' | 'dark' | null>(null)
  const [confirmRegenerate, setConfirmRegenerate] = useState(false)

  const preview = useMemo(() => generateWithDefaults(validInput), [validInput])
  const effectiveTheme = previewTheme ?? (input.themePreference === 'dark' ? 'dark' : 'light')
  const editedGuidelines = active.guidelines.filter((g) => g.edited).length

  const generate = () => {
    if (blockingReason) return
    const ds = generateWithDefaults(validInput)
    addSystem(ds)
    toast({ title: `Generated ${ds.name}`, description: 'Open any studio to refine it.' })
    onNavigate('overview')
  }

  const regenerate = () => {
    const ds = regenerateWithDefaults(active, validInput)
    markNextChange('generate', 'Regenerated from the Generate settings')
    replaceSystem(ds)
    setConfirmRegenerate(false)
    toast({ title: `Regenerated ${ds.name}`, description: editedGuidelines ? `${editedGuidelines} edited guideline section${editedGuidelines === 1 ? '' : 's'} kept.` : undefined })
    onNavigate('overview')
  }

  const resetDefaults = () => {
    form.reset(defaultInput())
    setLoadedFrom(null)
  }

  const modeBlock = {
    prompt: <PromptBlock form={form} />,
    url: <UrlBlock form={form} />,
    screenshot: <ScreenshotBlock form={form} />,
    brand: <BrandBlock form={form} />,
    scratch: <ScratchBlock form={form} />,
  }[input.mode]

  // A step is done once it holds what generation needs from it; the first open step is the current one
  const productDone = input.mode === 'scratch' || !!(input.prompt.trim() || input.brandName.trim() || input.reference?.trim())
  const styleDone = !form.primaryError && !form.secondaryError
  const done = [productDone, styleDone, false]
  const currentStep = done.findIndex((d) => !d)
  const goToStep = (id: string) => {
    const el = document.getElementById(id)
    el?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' })
    el?.focus({ preventScroll: true })
  }
  const summary = [
    { label: 'Name', value: preview.name },
    { label: 'Category', value: CATEGORIES.find((c) => c.id === input.category)?.name },
    { label: 'Style', value: STYLES.find((x) => x.id === input.style)?.name },
    { label: 'Density', value: DENSITIES.find((d) => d.id === input.density)?.name },
  ]

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="studio-title" className="relative grid gap-6 pt-2 lg:grid-cols-12 lg:items-end">
        <HeroWaves />
        <div className="relative lg:col-span-5">
          <p className="mb-3 inline-flex h-7 items-center gap-1.5 rounded-[6px] bg-accent-50 px-3 text-[12.5px] font-medium text-accent-700 ring-1 ring-accent-100">
            <Sparkles size={13} aria-hidden />Canvas Studio
          </p>
          <h1 id="studio-title" className="text-[34px] font-semibold leading-[1.05] tracking-[-0.035em] text-ink sm:text-[42px]">Build your<br />design system</h1>
          <p className="mt-3 max-w-[440px] text-[15px] leading-[1.5] text-ink-2">Generate a production-ready design system with tokens, components and guidelines from a prompt, brand, website or screenshot.</p>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Button type="submit" form="studio-form" variant="primary" className="h-11 px-5 text-[14px]" iconRight={<ArrowRight size={16} aria-hidden />} disabled={!!blockingReason}>
              Generate design system
            </Button>
            <Button className="h-11 px-4 text-[14px]" variant="ghost" icon={<LayoutTemplate size={16} aria-hidden />} onClick={() => onNavigate('templates')}>
              Start from a template
            </Button>
          </div>
        </div>
        <div className="relative lg:col-span-7">
          <StudioStats ds={preview} />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <form
          id="studio-form"
          aria-label="Design system settings"
          className="@container flex flex-col rounded-card border border-line bg-surface shadow-card lg:col-span-5 2xl:col-span-4"
          onSubmit={(e) => { e.preventDefault(); generate() }}
          // Enter in a text field would otherwise submit the form and create a system the user did not ask for
          onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type !== 'submit' && e.target.type !== 'button') e.preventDefault() }}
          noValidate
        >
          <nav aria-label="Steps" className="border-b border-line px-5 py-3.5">
            <ol className="flex flex-wrap items-center gap-x-1 gap-y-1 sm:gap-x-2">
              {STEPS.map((step, i) => (
                <li key={step.id} className="flex items-center gap-2">
                  {i > 0 && <span aria-hidden className="h-1 w-1 rounded-full bg-line-strong" />}
                  <button
                    type="button"
                    onClick={() => goToStep(step.id)}
                    aria-current={i === currentStep ? 'step' : undefined}
                    className="flex h-8 items-center gap-1.5 rounded-full pl-1 pr-2 text-[13px] font-medium text-ink-2 outline-none hover:bg-slate-100 hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-500"
                  >
                    <span className={cx('flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-semibold', done[i] ? 'bg-accent-100 text-accent-800' : i === currentStep ? 'bg-accent-600 text-white' : 'bg-slate-100 text-ink-3')}>
                      {done[i] ? <Check size={13} strokeWidth={3} aria-hidden /> : i + 1}
                    </span>
                    {step.label}
                    {done[i] && <span className="sr-only">(done)</span>}
                  </button>
                </li>
              ))}
            </ol>
          </nav>

          <section aria-labelledby={STEPS[0].id} className="flex scroll-mt-4 flex-col gap-5 p-5">
            <StepHeading id={STEPS[0].id} n={1} title="Product details" hint="Start from a description, a website, a screenshot, a brand colour or nothing at all." />
            <ModePicker value={input.mode} onChange={form.setMode} />
            {loadedFrom && (
              <p className="-mt-2 text-[12px] text-ink-3">
                Loaded settings from <span className="font-medium text-ink-2">{loadedFrom}</span>.{' '}
                <button type="button" onClick={resetDefaults} className="font-medium text-accent-700 underline-offset-2 hover:underline">Reset to defaults</button>
              </p>
            )}
            <div id="studio-mode-panel" role="tabpanel" aria-labelledby={`studio-mode-${input.mode}`} className="flex flex-col gap-5">
              {modeBlock}
              <ProductFields form={form} showBrandName={!MODE_OWNS_BRAND.includes(input.mode)} />
            </div>
          </section>

          <section aria-labelledby={STEPS[1].id} className="flex scroll-mt-4 flex-col gap-5 border-t border-line p-5">
            <StepHeading id={STEPS[1].id} n={2} title="Style & theme" hint="The preview redraws with every change." />
            <StyleFields form={form} showColors={!MODE_OWNS_COLORS.includes(input.mode)} />
          </section>

          <section aria-labelledby={STEPS[2].id} className="flex scroll-mt-4 flex-col gap-4 rounded-b-card border-t border-line bg-surface-2 p-5">
            <StepHeading id={STEPS[2].id} n={3} title="Generate" />
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[12.5px]">
              {summary.map((row) => (
                <div key={row.label} className="min-w-0">
                  <dt className="text-ink-3">{row.label}</dt>
                  <dd className="truncate font-medium text-ink">{row.value}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" variant="primary" icon={<Wand2 size={15} aria-hidden />} disabled={!!blockingReason}>
                Generate design system
              </Button>
              <Button type="button" icon={<RefreshCw size={14} aria-hidden />} disabled={!!blockingReason} onClick={() => setConfirmRegenerate(true)}>
                Regenerate current system
              </Button>
            </div>
            <p className={blockingReason ? 'text-[12px] text-red-600' : 'text-[12px] text-ink-3'} role={blockingReason ? 'alert' : undefined}>
              {blockingReason ?? 'Creates a new system and makes it active. Nothing is sent anywhere.'}
            </p>
          </section>
        </form>

        <div className="lg:sticky lg:top-2 lg:col-span-7 2xl:col-span-8">
          <StudioPreview ds={preview} theme={effectiveTheme} onThemeChange={setPreviewTheme} />
        </div>
      </div>

      <Dialog
        open={confirmRegenerate}
        onClose={() => setConfirmRegenerate(false)}
        title={`Regenerate “${active.name}”?`}
        description="Colours, typography, spacing, radius, shadows and themes are rebuilt from the settings on this page, replacing any hand edits made in the studios. Guideline sections you have edited are kept."
        width="sm"
        footer={
          <>
            <Button onClick={() => setConfirmRegenerate(false)}>Cancel</Button>
            <Button variant="primary" onClick={regenerate} icon={<RefreshCw size={14} aria-hidden />}>Regenerate</Button>
          </>
        }
      >
        <p className="text-[12.5px] text-ink-3">
          {editedGuidelines > 0
            ? `${editedGuidelines} edited guideline section${editedGuidelines === 1 ? '' : 's'} will be preserved.`
            : 'No guideline sections have been edited yet, so all documentation is regenerated.'}
        </p>
      </Dialog>
    </div>
  )
}
