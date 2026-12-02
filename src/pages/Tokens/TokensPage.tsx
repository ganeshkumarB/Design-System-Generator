import { useMemo, useState } from 'react'
import { Braces, FileCode2, SearchX } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { FlatToken } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { flattenTokens, getTheme } from '../../engine/resolve'
import { Button, EmptyState, PageHeader, SearchInput, SegmentedControl, Select } from '../../components/common'
import { TokenTable, TYPE_LABEL } from './TokenTable'

export default function TokensPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const { active, activeTheme } = useDesignSystem()
  const [themeId, setThemeId] = useState(activeTheme.id)
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('all')
  const [type, setType] = useState('all')

  const theme = getTheme(active, active.themes.some((t) => t.id === themeId) ? themeId : activeTheme.id)
  const all = useMemo(() => flattenTokens(active, theme), [active, theme])

  const groups = useMemo(() => Array.from(new Set(all.map((t) => t.group))), [all])
  const types = useMemo(() => Array.from(new Set(all.map((t) => t.type))) as FlatToken['type'][], [all])
  const byType = useMemo(() => {
    const counts = new Map<FlatToken['type'], number>()
    for (const t of all) counts.set(t.type, (counts.get(t.type) ?? 0) + 1)
    return Array.from(counts.entries())
  }, [all])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return all.filter((t) => {
      if (group !== 'all' && t.group !== group) return false
      if (type !== 'all' && t.type !== type) return false
      if (!q) return true
      return t.path.toLowerCase().includes(q) || t.value.toLowerCase().includes(q) || t.resolved.toLowerCase().includes(q) || t.cssVar.toLowerCase().includes(q)
    })
  }, [all, query, group, type])

  const filtering = query.trim() !== '' || group !== 'all' || type !== 'all'
  const clear = () => { setQuery(''); setGroup('all'); setType('all') }

  return (
    <>
      <PageHeader
        title="Design Tokens"
        description="Every token the system defines, resolved for one theme. Semantic colours change with the theme; everything else is shared."
        actions={
          <>
            <Button icon={<Braces size={14} />} onClick={() => onNavigate('json')}>Export as JSON</Button>
            <Button icon={<FileCode2 size={14} />} onClick={() => onNavigate('css')}>Export as CSS</Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3">
        <div role="group" aria-label="Filter tokens" className="flex flex-wrap items-center gap-2">
          <SearchInput value={query} onChange={setQuery} placeholder="Search path, value or CSS variable" ariaLabel="Search tokens" className="w-[300px] max-w-full" />
          <label className="sr-only" htmlFor="token-group">Group</label>
          <Select id="token-group" selectSize="sm" value={group} onChange={(e) => setGroup(e.target.value)} className="w-[220px]" options={[{ value: 'all', label: 'All groups' }, ...groups.map((g) => ({ value: g, label: g }))]} />
          <label className="sr-only" htmlFor="token-type">Type</label>
          <Select id="token-type" selectSize="sm" value={type} onChange={(e) => setType(e.target.value)} className="w-[160px]" options={[{ value: 'all', label: 'All types' }, ...types.map((t) => ({ value: t, label: TYPE_LABEL[t] }))]} />
          <div className="ml-auto flex items-center gap-2">
            <span className="text-[12px] text-ink-3">Semantic values from</span>
            <SegmentedControl ariaLabel="Theme" size="sm" value={theme.id} onChange={setThemeId} options={active.themes.map((t) => ({ value: t.id, label: t.name }))} />
          </div>
        </div>

        <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[12.5px]" aria-label="Token counts">
          <div className="flex items-baseline gap-1.5"><dt className="text-ink-3">Total</dt><dd className="font-semibold tabular text-ink">{all.length}</dd></div>
          {byType.map(([t, n]) => (
            <div key={t} className="flex items-baseline gap-1.5">
              <dt className="text-ink-3">{TYPE_LABEL[t]}</dt>
              <dd className="tabular text-ink">{n}</dd>
            </div>
          ))}
          {filtering && <div className="ml-auto text-ink-3" aria-live="polite">Showing <span className="font-medium tabular text-ink">{filtered.length}</span> of {all.length}</div>}
        </dl>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<SearchX size={18} />}
          title="No tokens match"
          description={`Nothing matches “${query.trim() || 'these filters'}”. Try a shorter search or clear the group and type filters.`}
          action={<Button onClick={clear}>Clear filters</Button>}
        />
      ) : (
        <TokenTable tokens={filtered} />
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-ink-3">
        <p>Token paths map to CSS custom properties one-to-one (<span className="font-mono">color.text.primary</span> → <span className="font-mono">--color-text-primary</span>). The app's own preview prefixes them with <span className="font-mono">--ds-</span>.</p>
        <div className="flex items-center gap-2">
          <Button size="sm" icon={<Braces size={13} />} onClick={() => onNavigate('json')}>Export as JSON</Button>
          <Button size="sm" icon={<FileCode2 size={13} />} onClick={() => onNavigate('css')}>Export as CSS</Button>
        </div>
      </div>
    </>
  )
}
