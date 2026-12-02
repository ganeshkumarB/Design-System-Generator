import { useMemo, useState } from 'react'
import { Image as ImageIcon, Link2, MessageSquare, Palette, RefreshCw, SquareDashed, Wand2 } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { InputMode } from '../../types/designSystem'
import { defaultInput, generateWithDefaults, regenerateWithDefaults } from '../../workspace/defaults'
import { markNextChange } from '../../store/changeTracking'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { readQueryParamOnce } from '../../hooks/useQueryParam'
import { Button, Dialog, Tabs } from '../../components/common'
import { ConfigSection } from './ConfigSection'
import { LivePreview } from './LivePreview'
import { BrandBlock, PromptBlock, ScratchBlock, ScreenshotBlock, UrlBlock } from './ModeBlocks'
import { SCRATCH_DEFAULTS, useGeneratorForm } from './useGeneratorForm'

const MODES: { id: InputMode; label: string; icon: React.ReactNode }[] = [
  { id: 'prompt', label: 'Prompt', icon: <MessageSquare size={14} aria-hidden /> },
  { id: 'url', label: 'Website URL', icon: <Link2 size={14} aria-hidden /> },
  { id: 'screenshot', label: 'Screenshot', icon: <ImageIcon size={14} aria-hidden /> },
  { id: 'brand', label: 'Brand / Logo', icon: <Palette size={14} aria-hidden /> },
  { id: 'scratch', label: 'Start from scratch', icon: <SquareDashed size={14} aria-hidden /> },
]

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

  return (
    <div className="flex flex-col gap-6">
      <header className="max-w-[640px]">
        <h1 className="text-[22px] font-semibold leading-7 tracking-[-0.01em] text-ink">Create a complete design system for your product in minutes.</h1>
        <p className="mt-1.5 text-[13.5px] leading-[1.5] text-ink-2">Generate colors, typography, tokens, components and documentation from a brand, URL, screenshot or simple prompt.</p>
      </header>

      <div className="grid grid-cols-12 gap-6">
        <form className="col-span-12 flex flex-col gap-6 lg:col-span-7" onSubmit={(e) => { e.preventDefault(); generate() }}
          // Enter in a text field would otherwise submit the form and create a system the user did not ask for
          onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type !== 'submit' && e.target.type !== 'button') e.preventDefault() }}
          noValidate
        >
          <div className="rounded-card border border-line bg-surface shadow-card">
            <div className="border-b border-line px-5 py-3">
              <Tabs<InputMode>
                variant="pills"
                ariaLabel="Input mode"
                value={input.mode}
                onChange={form.setMode}
                items={MODES.map((m) => ({ id: m.id, label: m.label, icon: m.icon }))}
                className="-ml-1 flex-wrap"
              />
              {loadedFrom && (
                <p className="mt-2 text-[12px] text-ink-3">
                  Loaded settings from <span className="font-medium text-ink-2">{loadedFrom}</span>.{' '}
                  <button type="button" onClick={resetDefaults} className="font-medium text-accent-700 underline-offset-2 hover:underline">Reset to defaults</button>
                </p>
              )}
            </div>
            <div role="tabpanel" aria-label={MODES.find((m) => m.id === input.mode)?.label} className="flex flex-col gap-6 p-5">
              {modeBlock}
              <div className="h-px bg-line" role="presentation" />
              <ConfigSection form={form} showBrandName={!MODE_OWNS_BRAND.includes(input.mode)} showColors={!MODE_OWNS_COLORS.includes(input.mode)} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-slate-50 px-5 py-3.5 rounded-b-card">
              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" variant="primary" size="md" icon={<Wand2 size={15} aria-hidden />} disabled={!!blockingReason}>
                  Generate design system
                </Button>
                <Button type="button" size="md" icon={<RefreshCw size={14} aria-hidden />} disabled={!!blockingReason} onClick={() => setConfirmRegenerate(true)}>
                  Regenerate current system
                </Button>
              </div>
              <p className={blockingReason ? 'text-[12px] text-red-600' : 'text-[12px] text-ink-3'} role={blockingReason ? 'alert' : undefined}>
                {blockingReason ?? 'Creates a new system and makes it active. Nothing is sent anywhere.'}
              </p>
            </div>
          </div>
        </form>

        <aside className="col-span-12 lg:col-span-5">
          <div className="lg:sticky lg:top-0">
            <LivePreview ds={preview} theme={effectiveTheme} onThemeChange={setPreviewTheme} />
          </div>
        </aside>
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
