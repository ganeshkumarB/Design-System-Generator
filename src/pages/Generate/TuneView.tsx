import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ChevronDown, CopyPlus, Image as ImageIcon, MessageSquare, Palette, RefreshCw, SquareDashed, Wand2 } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { DesignSystem, InputMode } from '../../types/designSystem'
import { generateWithDefaults, regenerateWithDefaults } from '../../workspace/defaults'
import { markNextChange } from '../../store/changeTracking'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { Button, Dialog, EmptyState, Menu, type MenuItem } from '../../components/common'
import { Inspector } from './Inspector'
import { StudioPreview } from './StudioPreview'
import { StudioStatusLine } from './StudioStats'
import { useGeneratorForm } from './useGeneratorForm'
import { editInput, startInput, type GenerateView, type StartKind } from './startInput'

const SOURCES: { id: StartKind; label: string; hint: string; icon: React.ReactNode }[] = [
  { id: 'prompt', label: 'Describe it', hint: 'Fill settings from a sentence', icon: <MessageSquare aria-hidden /> },
  { id: 'brand', label: 'Brand colour & logo', hint: 'Read colours from a logo', icon: <Palette aria-hidden /> },
  { id: 'screenshot', label: 'Screenshot', hint: 'Read colours from a product image', icon: <ImageIcon aria-hidden /> },
]
const sourceOf = (mode: InputMode) => SOURCES.find((s) => s.id === mode)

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
  const [initial] = useState(() => (editing ? editInput(editing.input) : startInput(start ?? 'prompt')))
  const form = useGeneratorForm(initial)
  const { input, validInput, blockingReason } = form
  const [previewTheme, setPreviewTheme] = useState<'light' | 'dark' | null>(null)
  const [confirmReplace, setConfirmReplace] = useState(false)
  const [tried, setTried] = useState(false)

  const preview = useMemo(() => generateWithDefaults(validInput), [validInput])
  const theme = previewTheme ?? (input.themePreference === 'dark' ? 'dark' : 'light')
  const source = sourceOf(input.mode)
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

  const sourceItems: MenuItem[] = [
    ...SOURCES.map((s) => ({
      id: s.id,
      icon: s.icon,
      label: <span className="flex flex-col"><span className="font-medium">{s.label}</span><span className="text-[12px] text-ink-3">{s.hint}</span></span>,
      onSelect: () => form.setMode(s.id),
    })),
    // Scratch resets colour and style, so it says so in the menu
    { id: 'scratch', icon: <SquareDashed aria-hidden />, separatorBefore: true, label: <span className="flex flex-col"><span className="font-medium">Neutral defaults</span><span className="text-[12px] text-ink-3">Resets the colour and style</span></span>, onSelect: () => form.setMode('scratch') },
  ]

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-3">
        <Button variant="ghost" size="sm" icon={<ArrowLeft size={14} aria-hidden />} onClick={onBack} className="-ml-2">Start</Button>
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-[20px] font-semibold leading-tight tracking-[-0.02em] text-ink">{editing ? `Change ${editing.name}` : 'New design system'}</h1>
          <span className="shrink-0 rounded-[6px] bg-slate-100 px-1.5 py-0.5 text-[11.5px] font-medium text-ink-3">{editing ? 'Not applied yet' : 'Not created yet'}</span>
        </div>
        <Menu
          label="Fill settings from"
          align="start"
          width={268}
          items={sourceItems}
          trigger={(p) => (
            <button
              type="button"
              {...p}
              className="inline-flex h-8 items-center gap-1.5 rounded-control border border-line bg-surface px-2.5 text-[12.5px] text-ink-2 outline-none hover:border-line-strong hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-500"
            >
              <span className="text-ink-3">From</span>
              <span className="font-medium text-ink">{source?.label ?? 'Neutral defaults'}</span>
              <ChevronDown size={13} aria-hidden className="text-ink-3" />
            </button>
          )}
        />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {editing ? (
            <>
              <Button variant="ghost" icon={<CopyPlus size={15} aria-hidden />} onClick={create}>Save as new</Button>
              <Button variant="primary" icon={<RefreshCw size={15} aria-hidden />} onClick={askReplace}>Apply to {editing.name}</Button>
            </>
          ) : (
            <Button variant="primary" icon={<Wand2 size={15} aria-hidden />} onClick={create}>Create system</Button>
          )}
        </div>
        {tried && blockingReason && <p role="alert" className="w-full text-right text-[12.5px] text-red-600">{blockingReason}</p>}
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        {/* Below lg the settings come first: on a phone the preview is what you scroll down to check */}
        <div className="order-2 flex min-w-0 flex-col gap-2.5 lg:order-1 lg:sticky lg:top-2">
          <StudioPreview ds={preview} theme={theme} onThemeChange={setPreviewTheme} />
          <StudioStatusLine ds={preview} className="px-1" />
        </div>
        <form
          aria-label="Settings"
          noValidate
          onSubmit={(e) => { e.preventDefault(); if (editing) askReplace(); else create() }}
          // Enter in a text field would otherwise submit and create a system nobody asked for
          onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault() }}
          className="scrollbar-thin order-1 rounded-card border border-line bg-surface shadow-card lg:order-2 lg:sticky lg:top-2 lg:max-h-[calc(100dvh-180px)] lg:overflow-y-auto"
        >
          <Inspector form={form} />
        </form>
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
