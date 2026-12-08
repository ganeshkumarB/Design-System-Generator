import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronDown, Copy, MoreHorizontal, Moon, Plus, RotateCcw, Sun } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { Theme } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { Button, IconButton, Menu, PageHeader, SectionTitle, Switch, Tabs } from '../../components/common'
import { TokenValuePicker, type PickerCounterpart } from '../../components/tokens/TokenValuePicker'
import { counterpartFor } from '../../components/tokens/contrast'
import { semanticColor } from '../../engine/resolve'
import { SEMANTIC_TOKEN_DEFS } from '../../engine/themes'
import { ContrastAudit } from './ContrastAudit'
import { SemanticEditor } from './SemanticEditor'
import { ThemePreview } from './ThemePreview'
import { ThemeEssentials } from './ThemeEssentials'
import { ConfirmDialog, NewThemeDialog, RenameThemeDialog } from './ThemeDialogs'
import { cx } from '../../utils/format'
import { generatedFor, prefersReducedMotion, tokenRowId, uniqueThemeId, type GroupedTokens } from './themeUtils'

const DEFAULT_OPEN = new Set(['text', 'interactive'])

export default function ThemesPage(_props: { onNavigate: (id: RouteId) => void }) {
  const { active, activeTheme, updateActive, setActiveTheme } = useDesignSystem()
  const { toast } = useToast()

  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set(DEFAULT_OPEN))
  const [picking, setPicking] = useState<string | null>(null)
  const [highlight, setHighlight] = useState<string | null>(null)
  const [compare, setCompare] = useState(false)
  const [allOpen, setAllOpen] = useState(false)
  const [dialog, setDialog] = useState<'new' | 'rename' | 'delete' | 'reset' | null>(null)

  const generated = useMemo(() => generatedFor(active, activeTheme), [active, activeTheme])
  const editedCount = useMemo(() => Object.keys(activeTheme.semantic).filter((k) => activeTheme.semantic[k] !== generated.semantic[k]).length, [activeTheme, generated])

  const setToken = useCallback((name: string, value: string) => {
    updateActive((ds) => ({ ...ds, themes: ds.themes.map((t) => (t.id === ds.activeThemeId ? { ...t, semantic: { ...t.semantic, [name]: value } } : t)) }))
  }, [updateActive])

  const resetTokens = useCallback((names: string[]) => {
    updateActive((ds) => {
      const theme = ds.themes.find((t) => t.id === ds.activeThemeId) ?? ds.themes[0]
      const gen = generatedFor(ds, theme)
      const semantic = { ...theme.semantic }
      for (const n of names) if (gen.semantic[n] !== undefined) semantic[n] = gen.semantic[n]
      return { ...ds, themes: ds.themes.map((t) => (t.id === theme.id ? { ...t, semantic } : t)) }
    })
  }, [updateActive])

  const toggleGroup = (id: string) => setOpenGroups((s) => { const next = new Set(s); if (next.has(id)) next.delete(id); else next.add(id); return next })

  const jumpTo = (token: string) => {
    const group = token.split('.')[0]
    setAllOpen(true)
    setOpenGroups((s) => new Set(s).add(group))
    setHighlight(token)
    window.setTimeout(() => {
      const el = document.getElementById(tokenRowId(token))
      el?.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
      el?.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')?.focus({ preventScroll: true })
    }, 30)
    window.setTimeout(() => setHighlight((h) => (h === token ? null : h)), 1800)
  }

  // Deep link from the accessibility audit: #/themes?token=text.primary
  useEffect(() => {
    const q = window.location.hash.indexOf('?')
    const token = q < 0 ? null : new URLSearchParams(window.location.hash.slice(q + 1)).get('token')
    if (token && activeTheme.semantic[token] !== undefined) {
      history.replaceState(null, '', window.location.hash.slice(0, q))
      window.setTimeout(() => jumpTo(token), 80)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const createTheme = ({ name, mode, sourceId }: { name: string; mode: 'light' | 'dark'; sourceId: string }) => {
    const source = active.themes.find((t) => t.id === sourceId) ?? activeTheme
    const theme: Theme = { id: uniqueThemeId(name, active.themes), name, mode, semantic: structuredClone(source.semantic), removable: true }
    updateActive((ds) => ({ ...ds, themes: [...ds.themes, theme], activeThemeId: theme.id }))
    setDialog(null)
    toast({ title: `Created ${name}`, description: `Started from ${source.name}.` })
  }

  const duplicateTheme = () => {
    const name = `${activeTheme.name} copy`
    const theme: Theme = { id: uniqueThemeId(name, active.themes), name, mode: activeTheme.mode, semantic: structuredClone(activeTheme.semantic), removable: true }
    updateActive((ds) => ({ ...ds, themes: [...ds.themes, theme], activeThemeId: theme.id }))
    toast({ title: `Duplicated as ${name}`, description: 'Rename it from the theme menu.' })
  }

  const renameTheme = (name: string) => {
    updateActive((ds) => ({ ...ds, themes: ds.themes.map((t) => (t.id === ds.activeThemeId ? { ...t, name } : t)) }))
    setDialog(null)
    toast({ title: 'Theme renamed' })
  }

  const deleteTheme = () => {
    const name = activeTheme.name
    updateActive((ds) => {
      const themes = ds.themes.filter((t) => t.id !== ds.activeThemeId)
      return { ...ds, themes, activeThemeId: themes[0].id }
    })
    setDialog(null)
    toast({ title: `Deleted ${name}` })
  }

  const resetTheme = () => {
    updateActive((ds) => ({ ...ds, themes: ds.themes.map((t) => (t.id === ds.activeThemeId ? { ...t, semantic: generatedFor(ds, t).semantic } : t)) }))
    setDialog(null)
    toast({ title: `${activeTheme.name} reset to generated values` })
  }

  const resetGroup = (group: GroupedTokens) => {
    resetTokens(group.tokens.map((t) => t.name))
    toast({ title: `${group.name} tokens reset` })
  }

  // Picker context for the token being edited
  const pickerDef = picking ? SEMANTIC_TOKEN_DEFS.find((d) => d.name === picking) : undefined
  const pickerCounterpart: PickerCounterpart | null = useMemo(() => {
    if (!picking) return null
    const cp = counterpartFor(picking)
    if (activeTheme.semantic[cp.token] === undefined) return null
    return { token: cp.token, hex: semanticColor(active, cp.token, activeTheme.id), min: cp.min }
  }, [picking, active, activeTheme])

  const themeTabs = active.themes.map((t) => ({ id: t.id, label: t.name, icon: t.mode === 'dark' ? <Moon size={13} aria-label="Dark mode" /> : <Sun size={13} aria-label="Light mode" /> }))

  return (
    <>
      <PageHeader
        title="Theme Builder"
        description="Choose which colour each part of the interface uses."
        actions={
          <>
            <div className="flex items-center gap-1">
              <Tabs value={activeTheme.id} onChange={setActiveTheme} items={themeTabs} ariaLabel="Theme" variant="pills" />
              <Menu
                label={`Actions for ${activeTheme.name}`}
                trigger={(props) => <IconButton {...props} label={`Actions for ${activeTheme.name}`} size="md"><MoreHorizontal size={16} /></IconButton>}
                items={[
                  { id: 'rename', label: 'Rename theme', onSelect: () => setDialog('rename') },
                  { id: 'duplicate', label: 'Duplicate theme', icon: <Copy />, onSelect: duplicateTheme },
                  { id: 'reset', label: 'Reset theme to generated', icon: <RotateCcw />, disabled: editedCount === 0, onSelect: () => setDialog('reset') },
                  { id: 'delete', label: activeTheme.removable ? 'Delete theme' : 'Delete theme (built-in)', danger: true, disabled: !activeTheme.removable, separatorBefore: true, onSelect: () => setDialog('delete') },
                ]}
              />
            </div>
            <Button variant="secondary" icon={<Plus size={14} />} onClick={() => setDialog('new')}>New theme</Button>
          </>
        }
      />

      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-12 flex flex-col gap-4 xl:col-span-7">
          <ThemeEssentials ds={active} theme={activeTheme} generated={generated} onPick={setPicking} onReset={(name) => resetTokens([name])} />
          <ContrastAudit ds={active} themeId={activeTheme.id} onJump={jumpTo} />
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <button
              type="button"
              aria-expanded={allOpen}
              aria-controls="all-tokens"
              onClick={() => setAllOpen((v) => !v)}
              className="inline-flex h-8 items-center gap-1.5 rounded-control px-1.5 text-[13px] font-medium text-ink-2 outline-none hover:bg-slate-100 hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-500"
            >
              <ChevronDown size={15} aria-hidden className={cx('text-ink-3 motion-safe:transition-transform', !allOpen && '-rotate-90')} />
              All {Object.keys(activeTheme.semantic).length} tokens
            </button>
            {editedCount > 0 && (
              <>
                <span className="tabular text-[12px] text-ink-3">{editedCount} edited</span>
                <Button size="xs" variant="ghost" icon={<RotateCcw size={12} />} onClick={() => setDialog('reset')}>Reset theme</Button>
              </>
            )}
          </div>
          {allOpen && (
            <div id="all-tokens">
              <SemanticEditor
                ds={active}
                theme={activeTheme}
                generated={generated}
                openGroups={openGroups}
                onToggleGroup={toggleGroup}
                onPick={setPicking}
                onReset={(name) => resetTokens([name])}
                onResetGroup={resetGroup}
                highlight={highlight}
              />
            </div>
          )}
        </div>

        <aside className="col-span-12 xl:col-span-5">
          <div className="flex flex-col gap-3 xl:sticky xl:top-0">
            <SectionTitle actions={<Switch checked={compare} onChange={setCompare} label="Compare themes" />}>Preview</SectionTitle>
            {compare ? (
              <div className="flex flex-col gap-4">
                {active.themes.map((t) => (
                  <figure key={t.id} className="flex flex-col gap-1.5">
                    <ThemePreview ds={active} themeId={t.id} />
                    <figcaption className="flex items-center gap-1.5 text-[12px] text-ink-3">
                      {t.mode === 'dark' ? <Moon size={12} aria-hidden /> : <Sun size={12} aria-hidden />}
                      {t.name}{t.id === activeTheme.id && <span className="text-ink-4">· editing</span>}
                    </figcaption>
                  </figure>
                ))}
              </div>
            ) : (
              <ThemePreview ds={active} themeId={activeTheme.id} />
            )}
          </div>
        </aside>
      </div>

      {picking && (
        <TokenValuePicker
          open
          onClose={() => setPicking(null)}
          tokenName={picking}
          description={pickerDef?.description}
          value={activeTheme.semantic[picking] ?? ''}
          colors={active.colors}
          counterpart={pickerCounterpart}
          onChange={(v) => setToken(picking, v)}
        />
      )}

      <NewThemeDialog open={dialog === 'new'} onClose={() => setDialog(null)} themes={active.themes} defaultSource={activeTheme.id} onCreate={createTheme} />
      <RenameThemeDialog open={dialog === 'rename'} onClose={() => setDialog(null)} theme={activeTheme} themes={active.themes} onRename={renameTheme} />
      <ConfirmDialog
        open={dialog === 'delete'}
        onClose={() => setDialog(null)}
        tone="danger"
        title={`Delete ${activeTheme.name}?`}
        description="The theme and its semantic mapping are removed from this system and from every export. This cannot be undone."
        confirmLabel="Delete theme"
        onConfirm={deleteTheme}
      />
      <ConfirmDialog
        open={dialog === 'reset'}
        onClose={() => setDialog(null)}
        title={`Reset ${activeTheme.name} to generated values?`}
        description={`${editedCount} edited token${editedCount === 1 ? '' : 's'} will go back to what the generator derives from the current palette and accessibility target.`}
        confirmLabel="Reset theme"
        onConfirm={resetTheme}
      />
    </>
  )
}
