import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, CopyPlus, RefreshCw, Wand2 } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { DesignSystem, InputMode } from '../../types/designSystem'
import { generateWithDefaults, regenerateWithDefaults } from '../../workspace/defaults'
import { resolvedAppearance, usePrefs } from '../../workspace/prefs'
import { markNextChange } from '../../store/changeTracking'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { Button, Dialog, EmptyState } from '../../components/common'
import { Inspector } from './Inspector'
import { StudioPreview } from './StudioPreview'
import { StudioStatusLine } from './StudioStats'
import { useGeneratorForm } from './useGeneratorForm'
import { editInput, readSeedPrompt, startInput, type GenerateView, type StartKind } from './startInput'
import { readQueryParamOnce } from '../../hooks/useQueryParam'

/** The title names the starting point, so the screen says what it is building from */
const TITLES: Partial<Record<InputMode, string>> = {
  prompt: 'New system from a description',
  brand: 'New system from your brand',
  url: 'New system from your brand',
  screenshot: 'New system from a screenshot',
  scratch: 'New blank system',
}

/** Shown when an `?edit=` link names a system that no longer exists */
function MissingSystem({ onBack }: { onBack: () => void }) {
  return (
    <EmptyState
      title="That system isn't here any more"
      description="It may have been deleted or archived. Start a new one, or pick another of yours."
      action={<Button onClick={onBack} icon={<ArrowLeft size={14} aria-hidden />}>Back to start</Button>}
    />
  )
}

/**
 * Setup, screen two: the system at full size with every setting beside it. A new system is created; an existing
 * one is replaced only through its own button and a confirmation, and can always be saved as a copy instead.
 */
export function TuneView({ view, onBack, onNavigate }: { view: Exclude<GenerateView, { kind: 'start' }>; onBack: () => void; onNavigate: (id: RouteId) => void }) {
  const { systems, active, setActive } = useDesignSystem()
  const editing = view.kind === 'edit' ? systems.find((s) => s.id === view.id) ?? null : null

  // Replacing works on the active system, so editing one makes it active first
  useEffect(() => { if (editing && editing.id !== active.id) setActive(editing.id) }, [editing, active.id, setActive])

  if (view.kind === 'edit' && !editing) return <MissingSystem onBack={onBack} />
  return <Tune editing={editing} start={view.kind === 'new' ? view.start : null} onBack={onBack} onNavigate={onNavigate} />
}

function Tune({ editing, start, onBack, onNavigate }: { editing: DesignSystem | null; start: StartKind | null; onBack: () => void; onNavigate: (id: RouteId) => void }) {
  const { addSystem, replaceSystem, active } = useDesignSystem()
  const { toast } = useToast()
  const [initial] = useState(() => {
    if (editing) return editInput(editing.input)
    const base = startInput(start ?? 'prompt')
    const seed = base.mode === 'prompt' ? readSeedPrompt() : ''
    return seed ? { ...base, prompt: seed } : base
  })
  // The seed is used once; drop it from the URL so a reload or Back does not refill the box
  useEffect(() => { readQueryParamOnce('prompt') }, [])
  const form = useGeneratorForm(initial)
  const { input, validInput, blockingReason } = form
  const [previewTheme, setPreviewTheme] = useState<'light' | 'dark' | null>(null)
  const [confirmReplace, setConfirmReplace] = useState(false)
  const [tried, setTried] = useState(false)

  const preview = useMemo(() => generateWithDefaults(validInput), [validInput])
  const appearance = resolvedAppearance(usePrefs())
  const theme = previewTheme ?? appearance
  const editedGuidelines = editing ? editing.guidelines.filter((g) => g.edited).length : 0

  const create = () => {
    setTried(true)
    if (blockingReason) return
    const ds = generateWithDefaults(validInput)
    addSystem(ds)
    toast({ title: `Created ${ds.name}`, description: 'Next, refine its colours, type and spacing.' })
    onNavigate('colors')
  }

  const replace = () => {
    const ds = regenerateWithDefaults(active, validInput)
    markNextChange('generate', 'Settings changed on the setup screen')
    replaceSystem(ds)
    setConfirmReplace(false)
    toast({ title: `Updated ${ds.name}`, description: editedGuidelines ? `${editedGuidelines} edited guideline section${editedGuidelines === 1 ? '' : 's'} kept.` : undefined })
    onNavigate('colors')
  }

  const askReplace = () => { setTried(true); if (!blockingReason) setConfirmReplace(true) }

  const title = editing ? `Change ${editing.name}` : TITLES[input.mode] ?? 'New design system'
  const error = tried && blockingReason ? blockingReason : null

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button variant="ghost" size="sm" icon={<ArrowLeft size={14} aria-hidden />} onClick={onBack} className="-ml-2">Start</Button>
        <h1 className="min-w-0 truncate text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink">{title}</h1>
      </header>

      {/* Settings on the left, the system on the right; below lg the settings come first */}
      <div className="grid gap-4 lg:grid-cols-[372px_minmax(0,1fr)] lg:items-start">
        <form
          aria-label="Settings"
          noValidate
          onSubmit={(e) => { e.preventDefault(); if (editing) askReplace(); else create() }}
          // Enter in a text field would otherwise submit and create a system nobody asked for
          onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault() }}
          className="flex flex-col rounded-card border border-line bg-surface shadow-card lg:sticky lg:top-2 lg:max-h-[calc(100dvh-200px)]"
        >
          <div className="scrollbar-thin min-h-0 flex-1 lg:overflow-y-auto">
            <Inspector form={form} />
          </div>
          {/* The action stays in reach however long the settings get */}
          <footer className="sticky bottom-0 flex flex-col gap-2 rounded-b-card border-t border-line bg-surface-2 p-3">
            {editing ? (
              <div className="flex gap-2">
                <Button type="submit" variant="primary" className="h-10 min-w-0 flex-1 justify-center" icon={<RefreshCw size={15} aria-hidden />}>Apply changes</Button>
                <Button variant="secondary" className="h-10" icon={<CopyPlus size={15} aria-hidden />} onClick={create}>Save as new</Button>
              </div>
            ) : (
              <Button type="submit" variant="primary" className="h-11 w-full justify-center text-[14px]" icon={<Wand2 size={15} aria-hidden />}>
                <span className="truncate">Create {preview.name}</span>
              </Button>
            )}
            {error && <p role="alert" className="text-[12.5px] text-red-600">{error}</p>}
          </footer>
        </form>

        <div className="flex min-w-0 flex-col gap-2.5 lg:sticky lg:top-2">
          <StudioPreview ds={preview} theme={theme} onThemeChange={setPreviewTheme} />
          <StudioStatusLine ds={preview} className="px-1" />
        </div>
      </div>

      <Dialog
        open={confirmReplace}
        onClose={() => setConfirmReplace(false)}
        title={`Apply these settings to ${editing?.name ?? 'this system'}?`}
        description="Colours, type, spacing, radius, shadows and themes are rebuilt from these settings, replacing hand edits made since. Save as new keeps the original instead."
        width="sm"
        footer={
          <>
            <Button onClick={() => setConfirmReplace(false)}>Cancel</Button>
            <Button variant="primary" onClick={replace} icon={<RefreshCw size={14} aria-hidden />}>Apply</Button>
          </>
        }
      >
        <p className="text-[12.5px] text-ink-3">
          {editedGuidelines > 0 ? `${editedGuidelines} edited guideline section${editedGuidelines === 1 ? '' : 's'} will be kept.` : 'No guideline sections have been edited, so the documentation is rebuilt too.'}
        </p>
      </Dialog>
    </div>
  )
}
