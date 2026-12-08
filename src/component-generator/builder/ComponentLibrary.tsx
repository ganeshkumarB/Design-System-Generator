import { useMemo, useState } from 'react'
import { ChevronDown, Library, Plus, Sparkles } from 'lucide-react'
import { SearchInput } from '../../components/common'
import { GEN_CATEGORIES, type ComponentDefinition, type TemplateDef } from '../types/component.types'
import { TEMPLATES } from '../templates'
import { cx } from '../../utils/format'

function Row({ label, hint, onClick, active, composition }: { label: string; hint?: string; onClick: () => void; active?: boolean; composition?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-current={active ? 'true' : undefined} className={cx('flex w-full flex-col items-start rounded-[8px] px-2.5 py-1.5 text-left transition-colors', active ? 'bg-ink text-on-ink' : 'hover:bg-slate-100')}>
      <span className={cx('flex items-center gap-1.5 text-[12.5px] font-medium', active ? 'text-on-ink' : 'text-ink')}>{label}{composition && <Sparkles size={10} aria-hidden className={active ? 'text-accent-300' : 'text-accent-600'} />}</span>
      {hint && <span className={cx('truncate text-[11px]', active ? 'text-on-ink/70' : 'text-ink-4')}>{hint}</span>}
    </button>
  )
}

/** Left panel: templates by category, saved components, start from scratch */
export function ComponentLibrary({ saved, onTemplate, onSaved, onScratch, currentId }: { saved: ComponentDefinition[]; onTemplate: (t: TemplateDef) => void; onSaved: (c: ComponentDefinition) => void; onScratch: () => void; currentId: string | null }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<Set<string>>(() => new Set(['buttons', 'cards', 'saved']))
  const q = query.trim().toLowerCase()
  const groups = useMemo(() => GEN_CATEGORIES.map((c) => ({ ...c, templates: TEMPLATES.filter((t) => t.category === c.id && (!q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q))) })).filter((g) => g.templates.length || g.id === 'custom'), [q])
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const savedFiltered = saved.filter((c) => !q || c.name.toLowerCase().includes(q))
  return (
    <aside className="flex h-full min-h-0 flex-col gap-2" aria-label="Component library">
      <SearchInput value={query} onChange={setQuery} placeholder="Find a template" ariaLabel="Find a template" />
      <button type="button" onClick={onScratch} className="flex items-center gap-2 rounded-[8px] border border-dashed border-line-strong px-2.5 py-2 text-left text-[12.5px] text-ink-2 hover:border-accent-400 hover:bg-accent-50"><Plus size={13} aria-hidden />Start from scratch</button>
      <nav className="scrollbar-thin min-h-0 flex-1 overflow-y-auto pr-1" aria-label="Templates">
        {groups.map((g) => (
          <div key={g.id} className="mb-1">
            <button type="button" aria-expanded={open.has(g.id) || !!q} onClick={() => toggle(g.id)} className="flex w-full items-center justify-between px-2 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">{g.name}<span className="flex items-center gap-1 tabular text-ink-4">{g.templates.length}<ChevronDown size={12} className={cx('transition-transform', !(open.has(g.id) || q) && '-rotate-90')} /></span></button>
            {(open.has(g.id) || !!q) && <ul className="flex flex-col gap-px">{g.templates.map((t) => <li key={t.id}><Row label={t.name} hint={t.description} onClick={() => onTemplate(t)} composition={t.composition} /></li>)}{g.id === 'custom' && g.templates.length === 0 && <li className="px-2.5 py-1 text-[11.5px] text-ink-4">Saved components appear below.</li>}</ul>}
          </div>
        ))}
        <div className="mb-1 mt-2 border-t border-line pt-2">
          <button type="button" aria-expanded={open.has('saved')} onClick={() => toggle('saved')} className="flex w-full items-center justify-between px-2 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3"><span className="inline-flex items-center gap-1"><Library size={11} aria-hidden />My components</span><span className="flex items-center gap-1 tabular text-ink-4">{saved.length}<ChevronDown size={12} className={cx('transition-transform', !open.has('saved') && '-rotate-90')} /></span></button>
          {open.has('saved') && <ul className="flex flex-col gap-px">{savedFiltered.map((c) => <li key={c.id}><Row label={c.name} hint={`${c.variants.length} variants · ${c.sizes.length} sizes`} onClick={() => onSaved(c)} active={c.id === currentId} composition={c.composition} /></li>)}{savedFiltered.length === 0 && <li className="px-2.5 py-1 text-[11.5px] text-ink-4">Nothing saved yet.</li>}</ul>}
        </div>
      </nav>
    </aside>
  )
}
