import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Blocks, Check, Gauge, MessageSquare, Package, Palette, Search, SquareDashed, SwatchBook, Wand2, X } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { DesignStyle, GeneratorInput, ProductCategory } from '../../types/designSystem'
import { CATEGORIES, STYLES } from '../../engine/options'
import { applyHints, extractPromptHints } from '../../engine/promptHints'
import { useDesignSystem } from '../../store/designSystemStore'
import { Button, ColorInput, Field, IconButton, Input, Textarea } from '../common'
import { BrandMark } from '../layout/BrandMark'
import { LivePreview } from '../../pages/Generate/LivePreview'
import { SYSTEM_TEMPLATES, buildTemplateSystem } from '../../templates/systemTemplates'
import { TemplateSwatches } from '../../pages/Templates/TemplateSwatches'
import { defaultInput, generateWithDefaults } from '../../workspace/defaults'
import { prefsStore, usePrefs } from '../../workspace/prefs'
import { useOnboardingRequest } from '../../workspace/onboardingControl'
import { FIRST_RUN } from '../../workspace/storage'
import { cx } from '../../utils/format'

type Method = 'prompt' | 'brand' | 'template' | 'scratch'

const STEPS = ['Welcome', 'What it does', 'How to start', 'Product type', 'Style', 'Brand colour', 'Generate', 'Your workspace'] as const
const HEX = /^#[0-9a-f]{6}$/i
const BRAND_PRESETS = ['#2563eb', '#4f46e5', '#7c3aed', '#0d9488', '#047857', '#ea580c', '#e11d48', '#0f172a']

const METHODS: { id: Method; title: string; hint: string; icon: React.ReactNode }[] = [
  { id: 'prompt', title: 'Describe the product', hint: 'Write a sentence or two. Keywords in it set the category, style and density; nothing is sent anywhere.', icon: <MessageSquare size={16} aria-hidden /> },
  { id: 'brand', title: 'Start from a brand colour', hint: 'Pick the colour you already have and choose the rest step by step.', icon: <Palette size={16} aria-hidden /> },
  { id: 'template', title: 'Use a template', hint: 'Begin with a configuration tuned for a kind of product.', icon: <SwatchBook size={16} aria-hidden /> },
  { id: 'scratch', title: 'Start from scratch', hint: 'Neutral defaults that you change yourself in the studios.', icon: <SquareDashed size={16} aria-hidden /> },
]

const CAPABILITIES: { icon: React.ReactNode; title: string; body: string }[] = [
  { icon: <Wand2 size={16} aria-hidden />, title: 'Generate', body: 'Colour scales, type scale, spacing, radius, elevation, purpose tokens and light and dark themes from a few inputs.' },
  { icon: <Blocks size={16} aria-hidden />, title: 'Refine', body: 'Edit any token and watch every component update, because previews are drawn from the tokens themselves.' },
  { icon: <Gauge size={16} aria-hidden />, title: 'Check', body: 'Contrast checks and a design audit point at specific tokens and offer fixes you can apply or undo.' },
  { icon: <Package size={16} aria-hidden />, title: 'Hand off', body: 'Export CSS variables, token JSON, a Tailwind theme, React components and documentation.' },
]

/** Matches the sidebar as it is: workspace pages, the seven build steps in order, then settings */
const TOUR: { icon: React.ReactNode; title: string; body: string }[] = [
  { icon: <SwatchBook size={16} aria-hidden />, title: 'Workspace', body: 'Home, Overview, Activity and Versions sit at the top of the sidebar.' },
  { icon: <Wand2 size={16} aria-hidden />, title: 'Seven build steps', body: 'Set up, Foundations, Tokens, Components, Themes, Review & document, Export. Open a step to see its pages.' },
  { icon: <Package size={16} aria-hidden />, title: 'Export', body: 'The last step: Handoff, Figma files, Code Studio and every format.' },
  { icon: <Search size={16} aria-hidden />, title: 'Search', body: 'Press Ctrl or Command with K to jump to any token, component, project or page.' },
]

function Choice({ selected, onSelect, title, hint, lead, name }: { selected: boolean; onSelect: () => void; title: string; hint?: string; lead?: React.ReactNode; name: string }) {
  return (
    <label className={cx('flex cursor-pointer items-start gap-3 rounded-control border p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent-600', selected ? 'border-ink bg-slate-50' : 'border-line hover:border-line-strong')}>
      <input type="radio" name={name} checked={selected} onChange={onSelect} className="sr-only" />
      {lead && <span className={cx('flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]', selected ? 'bg-ink text-on-ink' : 'bg-slate-100 text-ink-2')}>{lead}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold leading-5 text-ink">{title}</span>
        {hint && <span className="block text-[12px] leading-[1.45] text-ink-3">{hint}</span>}
      </span>
      <span aria-hidden className={cx('mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border', selected ? 'border-ink bg-ink text-on-ink' : 'border-line-strong')}>{selected && <Check size={10} strokeWidth={3} />}</span>
    </label>
  )
}

/**
 * First-run flow. It opens once for a browser that has never saved a system and
 * again only when asked for from Settings. Skipping is always available and
 * creates nothing; finishing creates one real system through the generator.
 */
export function Onboarding({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const prefs = usePrefs()
  const request = useOnboardingRequest()
  const { addSystem } = useDesignSystem()
  const ref = useRef<HTMLDialogElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [seen, setSeen] = useState(0)
  const [open, setOpen] = useState(() => FIRST_RUN && !prefs.onboarding.completedAt && !prefs.onboarding.skipped)
  const [step, setStep] = useState(0)
  const [method, setMethod] = useState<Method>('prompt')
  const [category, setCategory] = useState<ProductCategory>('saas')
  const [templateId, setTemplateId] = useState(SYSTEM_TEMPLATES[0].id)
  const [style, setStyle] = useState<DesignStyle>('modern')
  const [color, setColor] = useState('#2563eb')
  const [name, setName] = useState('')
  const [prompt, setPrompt] = useState('')
  const [previewTheme, setPreviewTheme] = useState<'light' | 'dark'>('light')
  const [createdName, setCreatedName] = useState<string | null>(null)

  // A restart from Settings reopens the flow from the first step
  if (request !== seen) {
    setSeen(request)
    setOpen(true)
    setStep(0)
    setCreatedName(null)
  }

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  // Each step is a new screen for assistive technology: move focus to its heading
  useEffect(() => { if (open) headingRef.current?.focus() }, [open, step])

  const template = SYSTEM_TEMPLATES.find((t) => t.id === templateId) ?? SYSTEM_TEMPLATES[0]
  const validColor = HEX.test(color) ? color : '#2563eb'

  const system = useMemo(() => {
    if (method === 'template') return buildTemplateSystem(template, { name: name.trim() || undefined, primaryColor: validColor })
    const base: GeneratorInput = { ...defaultInput(), mode: method === 'prompt' ? 'prompt' : method === 'brand' ? 'brand' : 'scratch', brandName: name.trim(), prompt: method === 'prompt' ? prompt.trim() : '', primaryColor: validColor, category, style }
    // Keywords in the description refine what was chosen in the earlier steps, exactly as on the Generate page
    const input = method === 'prompt' && prompt.trim() ? { ...applyHints(base, extractPromptHints(prompt)), primaryColor: validColor, brandName: name.trim() } : base
    return generateWithDefaults(input)
  }, [method, template, name, validColor, prompt, category, style])

  // Templates define their own style, so that step is passed over in both directions
  const skipsStyle = method === 'template'
  const next = () => setStep((s) => Math.min(STEPS.length - 1, s + (s === 3 && skipsStyle ? 2 : 1)))
  const back = () => setStep((s) => Math.max(0, s - (s === 5 && skipsStyle ? 2 : 1)))

  const chooseTemplate = (id: string) => { setTemplateId(id); const t = SYSTEM_TEMPLATES.find((x) => x.id === id); if (t) setColor(t.input.primaryColor) }

  const close = (completed: boolean) => {
    prefsStore.update('onboarding', completed ? { completedAt: new Date().toISOString(), skipped: false } : { skipped: true })
    setOpen(false)
  }
  const skip = () => { const created = createdName !== null; close(created); if (!created) onNavigate('home') }
  const generate = () => {
    addSystem(system, true, method === 'template' ? `Created from the ${template.name} template during onboarding` : 'Created during onboarding')
    setCreatedName(system.name)
    setStep(7)
  }
  const finish = () => { close(true); onNavigate('overview') }

  const titleId = 'onboarding-title'
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); skip() }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[720px] max-w-[calc(100vw-2rem)] overflow-visible rounded-[20px] border border-line bg-surface p-0 text-ink shadow-pop backdrop:bg-navy-950/45 backdrop:backdrop-blur-[2px] open:motion-safe:animate-[scale-in_160ms_ease-out]"
    >
      {open && (
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
          <header className="flex items-center justify-between gap-4 px-6 pt-5">
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-medium text-ink-3">Step {step + 1} of {STEPS.length} · {STEPS[step]}</p>
              <div className="mt-2 flex gap-1" role="progressbar" aria-label="Onboarding progress" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1}>
                {STEPS.map((s, i) => <span key={s} className={cx('h-1 flex-1 rounded-full', i <= step ? 'bg-ink' : 'bg-slate-200')} />)}
              </div>
            </div>
            <IconButton label={createdName ? 'Close' : 'Skip onboarding'} onClick={skip} className="-mr-2"><X size={16} /></IconButton>
          </header>

          <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-6 py-5">
            {step === 0 && (
              <div className="flex flex-col items-start gap-4 py-4">
                <BrandMark size={44} />
                <h2 id={titleId} ref={headingRef} tabIndex={-1} className="text-[24px] font-semibold leading-8 tracking-[-0.02em] text-ink outline-none">Welcome to Design System Generator</h2>
                <p className="max-w-[560px] text-[14px] leading-[1.6] text-ink-2">Build a complete, consistent design system for a product and hand it to engineering as real code. Everything runs in this browser: no account, nothing uploaded, and your work is saved locally as you go.</p>
                <p className="text-[12.5px] text-ink-3">The next steps set up your first system. It takes about a minute, and you can skip at any point.</p>
              </div>
            )}

            {step === 1 && (
              <div>
                <h2 id={titleId} ref={headingRef} tabIndex={-1} className="text-[18px] font-semibold leading-7 text-ink outline-none">What you can do here</h2>
                <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {CAPABILITIES.map((c) => (
                    <li key={c.title} className="flex items-start gap-3 rounded-control border border-line p-3.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-slate-100 text-ink-2">{c.icon}</span>
                      <span><span className="block text-[13px] font-semibold text-ink">{c.title}</span><span className="block text-[12.5px] leading-[1.5] text-ink-2">{c.body}</span></span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-[12.5px] leading-[1.5] text-ink-3">Generation is rule based and repeatable: the same inputs always give the same system. There is no AI service behind it.</p>
              </div>
            )}

            {step === 2 && (
              <fieldset>
                <legend className="contents"><h2 id={titleId} ref={headingRef} tabIndex={-1} className="text-[18px] font-semibold leading-7 text-ink outline-none">How would you like to start?</h2></legend>
                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {METHODS.map((m) => <Choice key={m.id} name="onboarding-method" selected={method === m.id} onSelect={() => setMethod(m.id)} title={m.title} hint={m.hint} lead={m.icon} />)}
                </div>
                <p className="mt-4 text-[12.5px] leading-[1.5] text-ink-3">You can also build a system from a website or screenshot later, in the Reference Analyzer.</p>
              </fieldset>
            )}

            {step === 3 && (method === 'template' ? (
              <fieldset>
                <legend className="contents"><h2 id={titleId} ref={headingRef} tabIndex={-1} className="text-[18px] font-semibold leading-7 text-ink outline-none">Choose a template</h2></legend>
                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {SYSTEM_TEMPLATES.map((t) => <Choice key={t.id} name="onboarding-template" selected={templateId === t.id} onSelect={() => chooseTemplate(t.id)} title={t.name} hint={t.bestFor.join(' · ')} lead={<TemplateSwatches template={t} size={20} />} />)}
                </div>
              </fieldset>
            ) : (
              <fieldset>
                <legend className="contents"><h2 id={titleId} ref={headingRef} tabIndex={-1} className="text-[18px] font-semibold leading-7 text-ink outline-none">What kind of product is it?</h2></legend>
                <p className="mt-1 text-[12.5px] text-ink-3">The category tunes the generated guidelines and defaults.</p>
                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3">
                  {CATEGORIES.map((c) => <Choice key={c.id} name="onboarding-category" selected={category === c.id} onSelect={() => setCategory(c.id)} title={c.name} hint={c.hint} />)}
                </div>
              </fieldset>
            ))}

            {step === 4 && (
              <fieldset>
                <legend className="contents"><h2 id={titleId} ref={headingRef} tabIndex={-1} className="text-[18px] font-semibold leading-7 text-ink outline-none">Pick a visual style</h2></legend>
                <p className="mt-1 text-[12.5px] text-ink-3">Style sets radius, shadow strength and how the secondary colour relates to the brand colour.</p>
                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3">
                  {STYLES.map((s) => <Choice key={s.id} name="onboarding-style" selected={style === s.id} onSelect={() => setStyle(s.id)} title={s.name} hint={s.description} />)}
                </div>
              </fieldset>
            )}

            {step === 5 && (
              <div>
                <h2 id={titleId} ref={headingRef} tabIndex={-1} className="text-[18px] font-semibold leading-7 text-ink outline-none">Choose the brand colour</h2>
                <p className="mt-1 text-[12.5px] leading-[1.5] text-ink-3">An 11-step scale is built around it, and the shades used for text and buttons are chosen so they meet WCAG contrast.{method === 'template' && ` ${template.name} ships with ${template.input.primaryColor}; keep it or pick your own.`}</p>
                <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end">
                  <Field label="Brand colour" htmlFor="onboarding-color" className="sm:w-[220px]">
                    <ColorInput id="onboarding-color" label="Brand colour" value={validColor} onChange={setColor} />
                  </Field>
                  <ul className="flex flex-wrap gap-2" aria-label="Suggested colours">
                    {BRAND_PRESETS.map((c) => (
                      <li key={c}>
                        <button type="button" onClick={() => setColor(c)} aria-label={`Use ${c}`} aria-pressed={validColor.toLowerCase() === c} className={cx('h-8 w-8 rounded-full border-2 outline-offset-2', validColor.toLowerCase() === c ? 'border-ink' : 'border-transparent')}>
                          <span className="block h-full w-full rounded-full border border-black/10" style={{ background: c }} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-5 flex h-8 overflow-hidden rounded-control border border-line" role="img" aria-label="Preview of the generated brand colour scale">
                  {Object.values(system.colors.find((f) => f.role === 'primary')?.scale ?? {}).map((hex, i) => <span key={i} className="flex-1" style={{ background: hex }} />)}
                </div>
              </div>
            )}

            {step === 6 && (
              <div>
                <h2 id={titleId} ref={headingRef} tabIndex={-1} className="text-[18px] font-semibold leading-7 text-ink outline-none">Generate your first design system</h2>
                <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
                  <div className="flex min-w-0 flex-col gap-4">
                    <Field label="Name" htmlFor="onboarding-name" hint="Usually the product or brand name. You can rename it later.">
                      <Input id="onboarding-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={system.name} maxLength={60} />
                    </Field>
                    {method === 'prompt' && (
                      <Field label="Describe the product (optional)" htmlFor="onboarding-prompt" hint="Words such as compact, playful, fintech or serif adjust the result. Matching is by keyword.">
                        <Textarea id="onboarding-prompt" rows={4} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="An analytics dashboard for operations teams. Compact tables, modern feel." maxLength={400} />
                      </Field>
                    )}
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[12.5px]">
                      <div><dt className="text-[11px] font-medium uppercase tracking-[0.05em] text-ink-3">Starting from</dt><dd className="text-ink">{method === 'template' ? template.name : METHODS.find((m) => m.id === method)?.title}</dd></div>
                      <div><dt className="text-[11px] font-medium uppercase tracking-[0.05em] text-ink-3">Category</dt><dd className="text-ink">{CATEGORIES.find((c) => c.id === system.input.category)?.name}</dd></div>
                      <div><dt className="text-[11px] font-medium uppercase tracking-[0.05em] text-ink-3">Style</dt><dd className="text-ink">{STYLES.find((s) => s.id === system.input.style)?.name}</dd></div>
                      <div><dt className="text-[11px] font-medium uppercase tracking-[0.05em] text-ink-3">Density</dt><dd className="capitalize text-ink">{system.input.density}</dd></div>
                    </dl>
                  </div>
                  <div className="min-w-0"><LivePreview ds={system} theme={previewTheme} onThemeChange={setPreviewTheme} /></div>
                </div>
              </div>
            )}

            {step === 7 && (
              <div>
                <h2 id={titleId} ref={headingRef} tabIndex={-1} className="text-[18px] font-semibold leading-7 text-ink outline-none">{createdName ? `${createdName} is ready` : 'Finding your way around'}</h2>
                <p className="mt-1 text-[12.5px] leading-[1.5] text-ink-3">{createdName ? 'It is saved in this browser and is now the active project. Here is where things are.' : 'Here is where things are.'}</p>
                <ul className="mt-4 flex flex-col divide-y divide-line rounded-control border border-line">
                  {TOUR.map((t) => (
                    <li key={t.title} className="flex items-start gap-3 px-3.5 py-2.5">
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-ink-2">{t.icon}</span>
                      <span><span className="block text-[13px] font-semibold text-ink">{t.title}</span><span className="block text-[12.5px] leading-[1.45] text-ink-2">{t.body}</span></span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-[12px] text-ink-3">This introduction can be replayed from Settings, General.</p>
              </div>
            )}
          </div>

          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-6 py-3.5">
            <div>{step < 7 && <Button variant="ghost" onClick={skip}>Skip for now</Button>}</div>
            <div className="flex items-center gap-2">
              {step > 0 && step < 7 && <Button icon={<ArrowLeft size={14} aria-hidden />} onClick={back}>Back</Button>}
              {step < 6 && <Button variant="primary" iconRight={<ArrowRight size={14} aria-hidden />} onClick={next}>{step === 0 ? 'Get started' : 'Continue'}</Button>}
              {step === 6 && <Button variant="primary" icon={<Wand2 size={14} aria-hidden />} onClick={generate}>Generate design system</Button>}
              {step === 7 && <Button variant="primary" onClick={createdName ? finish : () => { close(true); onNavigate('home') }}>{createdName ? 'Open my design system' : 'Done'}</Button>}
            </div>
          </footer>
        </div>
      )}
    </dialog>
  )
}
