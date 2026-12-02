import { useCallback, useMemo, useState } from 'react'
import { Braces, FileCode2, Plus, RotateCcw, SearchX } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { TokenType } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { getTheme } from '../../engine/resolve'
import { TOKEN_CATEGORIES, buildTokenIndex, type TokenCategory, type TokenEntry, type TokenTier } from '../../engine/tokenModel'
import { addCustomToken, deleteCustomToken, generatedSystem, generatedValueFor, setTokenValue, updateCustomToken } from '../../engine/tokenEdits'
import { componentUsageMap } from '../../components/ui-library'
import { Button, ConfirmDialog, EmptyState, PageHeader, SearchInput, SegmentedControl, Select } from '../../components/common'
import { readQueryParamOnce } from '../../hooks/useQueryParam'
import { TokenTable, TIER_LABEL } from './TokenTable'
import { TokenInspector } from './TokenInspector'
import { AddTokenDialog } from './AddTokenDialog'

const TIERS: Array<TokenTier | 'all'> = ['all', 'primitive', 'semantic', 'component', 'custom']

export default function TokensPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const { active, activeTheme, updateActive } = useDesignSystem()
  const { toast } = useToast()
  const [themeId, setThemeId] = useState(activeTheme.id)
  const [query, setQuery] = useState('')
  const [tier, setTier] = useState<TokenTier | 'all'>('all')
  const [category, setCategory] = useState<TokenCategory | 'all'>('all')
  const [selected, setSelected] = useState<string | null>(() => readQueryParamOnce('t'))
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState<TokenEntry | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)

  const theme = getTheme(active, active.themes.some((t) => t.id === themeId) ? themeId : activeTheme.id)
  const all = useMemo(() => buildTokenIndex(active, theme), [active, theme])
  const generated = useMemo(() => generatedSystem(active), [active])
  const generatedValues = useMemo(() => new Map(all.map((e) => [e.path, generatedValueFor(generated, theme, e)])), [all, generated, theme])
  const changed = useMemo(() => new Set(all.filter((e) => { const g = generatedValues.get(e.path); return g !== undefined && g !== e.value }).map((e) => e.path)), [all, generatedValues])
  const usage = useMemo(() => componentUsageMap(), [])
  const referencable = useMemo(() => all.filter((e) => e.tier !== 'custom').map((e) => e.path), [all])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return all.filter((t) => {
      if (tier !== 'all' && t.tier !== tier) return false
      if (category !== 'all' && t.category !== category) return false
      if (!q) return true
      return t.path.toLowerCase().includes(q) || t.value.toLowerCase().includes(q) || t.resolved.toLowerCase().includes(q) || t.cssVar.toLowerCase().includes(q) || (t.description ?? '').toLowerCase().includes(q)
    })
  }, [all, query, tier, category])

  const counts = useMemo(() => {
    const byTier: Record<TokenTier, number> = { primitive: 0, semantic: 0, component: 0, custom: 0 }
    for (const t of all) byTier[t.tier]++
    return byTier
  }, [all])

  const entry = selected ? all.find((e) => e.path === selected) ?? null : null
  const changedInView = filtered.filter((e) => changed.has(e.path))
  const filtering = query.trim() !== '' || tier !== 'all' || category !== 'all'
  const clear = () => { setQuery(''); setTier('all'); setCategory('all') }

  const setValue = useCallback((e: TokenEntry, value: string) => {
    updateActive((ds) => setTokenValue(ds, e.source, value, theme.id))
  }, [updateActive, theme.id])

  const reset = (e: TokenEntry) => {
    const g = generatedValues.get(e.path)
    if (g === undefined) return
    setValue(e, g)
    toast({ title: `${e.path} reset`, description: `Back to the generated value ${g}.` })
  }

  const resetView = () => {
    updateActive((ds) => {
      let next = ds
      for (const e of changedInView) { const g = generatedValues.get(e.path); if (g !== undefined) next = setTokenValue(next, e.source, g, theme.id) }
      return next
    })
    setConfirmReset(false)
    toast({ title: `${changedInView.length} token${changedInView.length === 1 ? '' : 's'} reset to generated values` })
  }

  const rename = (e: TokenEntry, name: string, cat: string, description: string) => {
    if (e.source.kind !== 'custom') return
    const id = e.source.id
    updateActive((ds) => {
      const old = ds.customTokens.find((c) => c.id === id)
      if (!old) return ds
      // Follow references to the old name so nothing breaks
      const swap = (v: string) => (v.trim() === `{${old.name}}` ? `{${name}}` : v)
      const next = updateCustomToken(ds, id, { name, category: cat, description: description || undefined })
      return { ...next, customTokens: next.customTokens.map((c) => ({ ...c, value: swap(c.value) })), componentTokens: next.componentTokens.map((c) => ({ ...c, value: swap(c.value) })) }
    })
    setSelected(name)
    toast({ title: 'Token updated' })
  }

  const remove = () => {
    if (!deleting || deleting.source.kind !== 'custom') return
    const id = deleting.source.id
    updateActive((ds) => deleteCustomToken(ds, id, theme))
    toast({ title: `Deleted ${deleting.path}`, description: 'References to it were replaced with its last value.' })
    setDeleting(null)
    setSelected(null)
  }

  const add = (t: { name: string; value: string; type: TokenType; category: string; description: string }) => {
    updateActive((ds) => addCustomToken(ds, { name: t.name, value: t.value, type: t.type, category: t.category, description: t.description || undefined }))
    setAdding(false)
    setTier('all'); setCategory('all'); setQuery('')
    setSelected(t.name)
    toast({ title: `Added ${t.name}` })
  }

  return (
    <>
      <PageHeader
        title="Token Explorer"
        description="Every token across three tiers: primitives, the semantic mappings per theme, and component aliases. Edit, reference, reset or extend; exports follow immediately."
        actions={
          <>
            <Button icon={<Braces size={14} />} onClick={() => onNavigate('json')}>JSON</Button>
            <Button icon={<FileCode2 size={14} />} onClick={() => onNavigate('css')}>CSS</Button>
            <Button variant="primary" icon={<Plus size={14} />} onClick={() => setAdding(true)}>Add custom token</Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3">
        <div role="group" aria-label="Filter tokens" className="flex flex-wrap items-center gap-2">
          <SearchInput value={query} onChange={setQuery} placeholder="Search path, value, variable or description" ariaLabel="Search tokens" className="w-[320px] max-w-full" />
          <SegmentedControl ariaLabel="Tier" size="sm" value={tier} onChange={setTier} options={TIERS.map((t) => ({ value: t, label: t === 'all' ? `All ${all.length}` : `${TIER_LABEL[t]} ${counts[t]}` }))} />
          <label className="sr-only" htmlFor="token-category">Category</label>
          <Select id="token-category" selectSize="sm" value={category} onChange={(e) => setCategory(e.target.value as TokenCategory | 'all')} className="w-[180px]" options={[{ value: 'all', label: 'All categories' }, ...TOKEN_CATEGORIES.map((c) => ({ value: c, label: c }))]} />
          <div className="ml-auto flex items-center gap-2">
            {changedInView.length > 0 && (
              <Button size="sm" variant="ghost" icon={<RotateCcw size={13} />} onClick={() => setConfirmReset(true)}>Reset {filtering ? 'these' : 'all'} ({changedInView.length})</Button>
            )}
            <span className="text-[12px] text-ink-3">Semantic values from</span>
            <SegmentedControl ariaLabel="Theme" size="sm" value={theme.id} onChange={setThemeId} options={active.themes.map((t) => ({ value: t.id, label: t.name }))} />
          </div>
        </div>
        <p className="text-[12.5px] text-ink-3" aria-live="polite">
          {filtering ? <>Showing <span className="font-medium tabular text-ink">{filtered.length}</span> of {all.length} tokens</> : <><span className="font-medium tabular text-ink">{all.length}</span> tokens</>}
          {changed.size > 0 && <> · <span className="tabular">{changed.size}</span> differ from generated defaults</>}
          {active.customTokens.length > 0 && <> · <span className="tabular">{active.customTokens.length}</span> custom</>}
        </p>
      </div>

      <div className={entry ? 'grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_360px]' : ''}>
        {filtered.length === 0 ? (
          <EmptyState icon={<SearchX size={18} />} title="No tokens match" description={`Nothing matches “${query.trim() || 'these filters'}”. Try a shorter search or clear the tier and category filters.`} action={<Button onClick={clear}>Clear filters</Button>} />
        ) : (
          <TokenTable tokens={filtered} selected={selected} onSelect={setSelected} changed={changed} />
        )}
        {entry && (
          <div className="xl:sticky xl:top-0 xl:self-start">
            <TokenInspector
              ds={active}
              theme={theme}
              entry={entry}
              generatedValue={generatedValues.get(entry.path)}
              usedBy={usage.get(entry.path) ?? []}
              referencable={referencable}
              onClose={() => setSelected(null)}
              onSelect={(p) => { setSelected(p); if (!filtered.some((e) => e.path === p)) clear() }}
              onSetValue={setValue}
              onReset={reset}
              onRename={rename}
              onDelete={setDeleting}
            />
          </div>
        )}
      </div>

      <p className="mt-4 text-[12.5px] text-ink-3">Paths map to CSS variables one-to-one (<span className="font-mono">color.text.primary</span> → <span className="font-mono">--color-text-primary</span>, <span className="font-mono">button.radius</span> → <span className="font-mono">--button-radius</span>). Inside the app's previews they carry a <span className="font-mono">--ds-</span> prefix.</p>

      <AddTokenDialog open={adding} onClose={() => setAdding(false)} ds={active} theme={theme} onAdd={add} />
      <ConfirmDialog open={deleting !== null} onClose={() => setDeleting(null)} tone="danger" title={`Delete ${deleting?.path ?? ''}?`} description="The token is removed from the system and every export. Tokens that referenced it keep its last resolved value." confirmLabel="Delete token" onConfirm={remove} />
      <ConfirmDialog open={confirmReset} onClose={() => setConfirmReset(false)} title={`Reset ${changedInView.length} token${changedInView.length === 1 ? '' : 's'} to generated values?`} description="Each token goes back to what the generator derives from the system's input. Custom tokens are not affected." confirmLabel="Reset tokens" onConfirm={resetView} />
    </>
  )
}
