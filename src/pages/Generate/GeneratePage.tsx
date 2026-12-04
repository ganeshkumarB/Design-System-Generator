import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, ChevronDown, Image as ImageIcon, LayoutTemplate, Link2, MessageSquare, Palette, RefreshCw, Sparkles, SquareDashed, Wand2 } from 'lucide-react'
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

type Section = 'product' | 'style'

/**
 * One collapsible step. Closed, it still says what was chosen, so the form stays
 * short without hiding a decision; a step that blocks generation says so in place.
 */
function Fold({ id, n, title, summary, done, attention, open, onToggle, children }: { id: Section; n: number; title: string; summary: string; done: boolean; attention?: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  const panelId = `studio-${id}`
  return (
    <section aria-labelledby={`${panelId}-h`} className="border-b border-line last:border-b-0">
      <h2 id={`${panelId}-h`}>
        <button type="button" aria-expanded={open} aria-controls={panelId} onClick={onToggle} className="flex w-full items-start gap-3 px-5 py-4 text-left outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-500">
          <span aria-hidden className={cx('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold', attention ? 'bg-red-50 text-red-700' : open ? 'bg-accent-600 text-white' : done ? 'bg-accent-100 text-accent-800' : 'bg-slate-100 text-ink-3')}>
            {done && !open && !attention ? <Check size={13} strokeWidth={3} /> : n}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14.5px] font-semibold leading-6 text-ink">{title}</span>
            {!open && <span className={cx('block truncate text-[12.5px]', attention ? 'text-red-600' : 'text-ink-3')}>{attention ?? summary}</span>}
          </span>
          <ChevronDown size={16} aria-hidden className={cx('mt-1 shrink-0 text-ink-3 motion-safe:transition-transform', open && 'rotate-180')} />
        </button>
      </h2>
      <div id={panelId} hidden={!open} className="flex flex-col gap-5 px-5 pb-5">{children}</div>
    </section>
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
  // Product is where most people start; one step open at a time keeps the action in view
  const [open, setOpen] = useState<Section | null>('product')
  const toggle = (k: Section) => setOpen((o) => (o === k ? null : k))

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

  // A step is done once it holds what generation needs from it
  const productDone = input.mode === 'scratch' || !!(input.prompt.trim() || input.brandName.trim() || input.reference?.trim())
  const styleDone = !form.primaryError && !form.secondaryError
  const name = (list: { id: string; name: string }[], id: string) => list.find((x) => x.id === id)?.name
  const theme = input.themePreference === 'dark' ? 'Dark' : input.themePreference === 'both' ? 'Light and dark' : 'Light'
  const productSummary = `${MODES.find((m) => m.id === input.mode)?.label} · ${preview.name} · ${name(CATEGORIES, input.category)}`
  const styleSummary = `${name(STYLES, input.style)} · ${name(DENSITIES, input.density)} · ${theme}`

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-2 inline-flex h-6 items-center gap-1.5 rounded-[6px] bg-accent-50 px-2.5 text-[12px] font-medium text-accent-700 ring-1 ring-accent-100">
            <Sparkles size={12} aria-hidden />Canvas Studio
          </p>
          <h1 className="text-[28px] font-semibold leading-[1.15] tracking-[-0.03em] text-ink">Build your design system</h1>
          <p className="mt-1 max-w-[600px] text-[14px] leading-[1.5] text-ink-2">Tokens, components and guidelines from a prompt, brand, website or screenshot.</p>
        </div>
        <Button variant="ghost" icon={<LayoutTemplate size={15} aria-hidden />} onClick={() => onNavigate('templates')}>Start from a template</Button>
      </header>

      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        <form
          aria-label="Design system settings"
          className="@container flex flex-col rounded-card border border-line bg-surface shadow-card lg:sticky lg:top-2 lg:col-span-5 lg:max-h-[max(520px,calc(100vh-200px))] 2xl:col-span-4"
          onSubmit={(e) => { e.preventDefault(); generate() }}
          // Enter in a text field would otherwise submit the form and create a system the user did not ask for
          onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type !== 'submit' && e.target.type !== 'button') e.preventDefault() }}
          noValidate
        >
          <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
            <Fold id="product" n={1} title="Product" summary={productSummary} done={productDone} open={open === 'product'} onToggle={() => toggle('product')}>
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
            </Fold>
            <Fold id="style" n={2} title="Style and theme" summary={styleSummary} done={styleDone} attention={styleDone ? undefined : 'A colour needs fixing'} open={open === 'style'} onToggle={() => toggle('style')}>
              <StyleFields form={form} showColors={!MODE_OWNS_COLORS.includes(input.mode)} />
            </Fold>
          </div>
          {/* The action stays under the form however long the open step is */}
          <footer className="flex flex-col gap-2.5 rounded-b-card border-t border-line bg-surface-2 p-4">
            <Button type="submit" variant="primary" className="h-11 w-full justify-center text-[14px]" icon={<Wand2 size={15} aria-hidden />} disabled={!!blockingReason}>
              Generate design system
            </Button>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <p className={blockingReason ? 'text-[12px] text-red-600' : 'text-[12px] text-ink-3'} role={blockingReason ? 'alert' : undefined}>
                {blockingReason ?? 'Creates a new system and makes it active. Nothing is sent anywhere.'}
              </p>
              <Button type="button" variant="ghost" size="sm" icon={<RefreshCw size={13} aria-hidden />} disabled={!!blockingReason} onClick={() => setConfirmRegenerate(true)}>
                Regenerate current
              </Button>
            </div>
          </footer>
        </form>

        <div className="flex flex-col gap-4 lg:sticky lg:top-2 lg:col-span-7 2xl:col-span-8">
          <StudioStats ds={preview} />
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
