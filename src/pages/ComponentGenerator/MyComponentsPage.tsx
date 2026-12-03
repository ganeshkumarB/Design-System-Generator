import { useMemo, useRef, useState } from 'react'
import { Code2, Copy, Download, FileUp, Pencil, Plus, Star, Trash2 } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { Badge, Button, Card, ConfirmDialog, DsPreview, EmptyState, IconButton, Input, PageHeader, SearchInput, Select, Switch } from '../../components/common'
import { GEN_CATEGORIES, type ComponentDefinition, type GenCategory } from '../../component-generator/types/component.types'
import { useComponentLibrary } from '../../component-generator/store/componentLibraryStore'
import { duplicateComponent, parseComponentJson, renameComponent, serializeComponent, serializeLibrary, validateComponent } from '../../component-generator/engine'
import { ComponentRenderer } from '../../component-generator/render/ComponentRenderer'
import { downloadText } from '../../utils/download'
import { formatRelative } from '../../utils/format'

export default function MyComponentsPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const lib = useComponentLibrary()
  const { active, activeTheme } = useDesignSystem()
  const { toast } = useToast()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<GenCategory | 'all'>('all')
  const [favorites, setFavorites] = useState(false)
  const [deleting, setDeleting] = useState<ComponentDefinition | null>(null)
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const list = useMemo(() => lib.filter({ query, category, favoritesOnly: favorites }), [lib, query, category, favorites])

  const importFile = async (f: File | undefined) => {
    if (!f) return
    const res = parseComponentJson(await f.text(), lib.components.map((c) => c.slug))
    if (!res.ok) { toast({ title: 'Import failed', description: res.error, variant: 'error' }); return }
    for (const c of res.components) lib.upsert(c)
    toast({ title: `Imported ${res.components.length} component${res.components.length === 1 ? '' : 's'}`, description: res.warnings[0] })
  }

  return (
    <>
      <PageHeader title="My components" description={`${lib.components.length} saved component${lib.components.length === 1 ? '' : 's'}, stored in this browser. Previews render the real components with the active system's tokens.`} actions={<><input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => void importFile(e.target.files?.[0])} aria-label="Import component JSON" /><Button icon={<FileUp size={14} />} onClick={() => fileRef.current?.click()}>Import JSON</Button>{lib.components.length > 0 && <Button icon={<Download size={14} />} onClick={() => { downloadText('components.json', serializeLibrary(lib.components), 'application/json'); toast({ title: 'Downloaded components.json' }) }}>Export all</Button>}<Button variant="primary" icon={<Plus size={14} />} onClick={() => onNavigate('cg-builder')}>New component</Button></>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="Search name, description or tag" ariaLabel="Search components" className="w-[280px]" />
        <Select aria-label="Category" selectSize="sm" value={category} onChange={(e) => setCategory(e.target.value as GenCategory | 'all')} options={[{ value: 'all', label: 'All categories' }, ...GEN_CATEGORIES.map((c) => ({ value: c.id, label: c.name }))]} className="w-[180px]" />
        <Switch checked={favorites} onChange={setFavorites} label="Favourites only" />
        <span className="ml-auto text-[12.5px] text-ink-3">{list.length} shown</span>
      </div>
      {list.length === 0 ? (
        <EmptyState title={lib.components.length === 0 ? 'No components yet' : 'Nothing matches'} description={lib.components.length === 0 ? 'Pick a style in the gallery, customize it in the builder, then save it here.' : 'Try another search or category.'} action={lib.components.length === 0 ? <Button variant="primary" onClick={() => { window.location.hash = '#/cg-gallery' }}>Browse the gallery</Button> : undefined} />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((c) => {
            const v = validateComponent(c, active, lib.byId)
            return (
              <Card key={c.id} padded={false} title={renaming?.id === c.id ? <Input value={renaming.name} onChange={(e) => setRenaming({ id: c.id, name: e.target.value })} inputSize="sm" autoFocus aria-label="Component name" onBlur={() => { if (renaming.name.trim()) lib.upsert(renameComponent(c, renaming.name.trim(), lib.components.filter((x) => x.id !== c.id).map((x) => x.slug))); setRenaming(null) }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setRenaming(null) }} /> : <span className="inline-flex items-center gap-2">{c.name}{c.composition && <Badge tone="accent">composition</Badge>}{v.errors > 0 && <Badge tone="danger">{v.errors} error{v.errors === 1 ? '' : 's'}</Badge>}</span>} description={`${GEN_CATEGORIES.find((g) => g.id === c.category)?.name} · ${c.variants.length} variants · ${c.sizes.length} sizes · updated ${formatRelative(c.updatedAt)}`} actions={<IconButton label={c.favorite ? 'Remove from favourites' : 'Add to favourites'} size="sm" onClick={() => lib.setFavorite(c.id, !c.favorite)} className={c.favorite ? 'text-amber-500' : undefined}><Star size={14} fill={c.favorite ? 'currentColor' : 'none'} /></IconButton>}>
                <DsPreview ds={active} theme={activeTheme} className="flex min-h-[140px] items-center justify-center overflow-hidden p-5">
                  <ComponentRenderer def={c} ds={active} theme={activeTheme} ctx={{ variantId: c.defaultVariantId, sizeId: c.defaultSizeId, state: 'default', viewportWidth: 600, library: lib.byId }} />
                </DsPreview>
                <div className="flex flex-wrap items-center gap-1 border-t border-line px-3 py-2">
                  <Button size="xs" variant="primary" icon={<Pencil size={12} />} onClick={() => { window.location.hash = `#/cg-builder?id=${c.id}` }}>Edit</Button>
                  <Button size="xs" variant="ghost" icon={<Code2 size={12} />} onClick={() => { window.location.hash = `#/cg-export?id=${c.id}` }}>Code</Button>
                  <IconButton label="Rename" size="sm" onClick={() => setRenaming({ id: c.id, name: c.name })}><Pencil size={13} /></IconButton>
                  <IconButton label="Duplicate" size="sm" onClick={() => { lib.upsert(duplicateComponent(c, lib.components.map((x) => x.slug))); toast({ title: `Duplicated ${c.name}` }) }}><Copy size={13} /></IconButton>
                  <IconButton label="Download JSON" size="sm" onClick={() => downloadText(`${c.slug}.component.json`, serializeComponent(c), 'application/json')}><Download size={13} /></IconButton>
                  <IconButton label="Delete" size="sm" onClick={() => setDeleting(c)} className="ml-auto hover:text-red-600"><Trash2 size={13} /></IconButton>
                </div>
              </Card>
            )
          })}
        </div>
      )}
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} tone="danger" title={`Delete "${deleting?.name}"?`} description="Compositions that reference this component will show a missing-reference warning until you remove the reference." confirmLabel="Delete component" onConfirm={() => { if (deleting) { lib.remove(deleting.id); toast({ title: `Deleted ${deleting.name}` }) } setDeleting(null) }} />
    </>
  )
}
