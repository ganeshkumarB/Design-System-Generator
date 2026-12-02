import { useMemo, useState } from 'react'
import { Copy, Eye, SearchX, SlidersHorizontal, Trash2, Wand2 } from 'lucide-react'
import type { PageProps } from '../../App'
import type { Density, ProductCategory } from '../../types/designSystem'
import { CATEGORIES, DENSITIES, STYLES, TYPOGRAPHY_PREFS } from '../../engine/options'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { readQueryParamOnce } from '../../hooks/useQueryParam'
import { Badge, Button, ColorInput, ConfirmDialog, Dialog, DsPreview, EmptyState, Field, Input, PageHeader, SearchInput, Select, Tabs } from '../../components/common'
import { SYSTEM_TEMPLATES, buildTemplateSystem, templateCategories, type SystemTemplate } from '../../templates/systemTemplates'
import { userTemplates, useUserTemplates } from '../../templates/userTemplates'
import { usePrefs } from '../../workspace/prefs'
import { newId } from '../../utils/id'
import { LivePreview } from '../Generate/LivePreview'
import { SHADE_KEYS } from '../../types/designSystem'

const categoryLabel = (id: ProductCategory) => CATEGORIES.find((c) => c.id === id)?.name ?? id
const ELEVATION_LABEL = { subtle: 'Subtle', standard: 'Standard', pronounced: 'Pronounced' } as const
const HEX = /^#[0-9a-f]{6}$/i

function facts(t: SystemTemplate): { label: string; value: string }[] {
  return [
    { label: 'Style', value: STYLES.find((s) => s.id === t.input.style)?.name ?? t.input.style },
    { label: 'Typography', value: TYPOGRAPHY_PREFS.find((p) => p.id === t.input.typography)?.description ?? t.input.typography },
    { label: 'Density', value: DENSITIES.find((d) => d.id === t.input.density)?.name ?? t.input.density },
    { label: 'Radius', value: `${t.radius.join(' / ')} px` },
    { label: 'Elevation', value: ELEVATION_LABEL[t.elevation] },
    { label: 'Grid', value: `${t.layout.gridColumns} columns, ${t.layout.gutter} px gutter, ${t.layout.margin} px margin` },
    { label: 'Contrast target', value: t.input.accessibility.toUpperCase() },
    { label: 'Opens in', value: t.input.themePreference === 'dark' ? 'Dark theme' : 'Light theme' },
  ]
}

function TemplateCard({ template, onPreview, onUse, onDuplicate, onDelete }: { template: SystemTemplate; onPreview: () => void; onUse: () => void; onDuplicate: () => void; onDelete?: () => void }) {
  // Built once per card: this is the real system the template produces, so the card cannot misrepresent it
  const ds = useMemo(() => buildTemplateSystem(template), [template])
  const primary = ds.colors.find((c) => c.role === 'primary')
  return (
    <li className="flex flex-col overflow-hidden rounded-card border border-line bg-surface">
      <DsPreview ds={ds} themeId={ds.activeThemeId} aria-hidden className="flex h-[112px] flex-col justify-center gap-2.5 px-4">
        <span className="ds-h3" style={{ margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Aa · {ds.typography.heading.family}</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="ds-btn ds-btn--primary ds-btn--sm">Primary</span>
          <span className="ds-btn ds-btn--secondary ds-btn--sm">Secondary</span>
          <span className="ds-badge ds-badge--success">Active</span>
        </span>
      </DsPreview>
      {primary && <div className="flex h-1.5" aria-hidden>{SHADE_KEYS.map((k) => <span key={k} className="flex-1" style={{ background: primary.scale[k] }} />)}</div>}
      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[14px] font-semibold leading-5 text-ink">{template.name}</h3>
          <Badge tone={template.custom ? 'accent' : 'neutral'}>{template.custom ? 'Yours' : categoryLabel(template.input.category)}</Badge>
        </div>
        <p className="text-[12.5px] leading-[1.5] text-ink-2">{template.summary}</p>
        <ul className="flex flex-wrap gap-1.5" aria-label="Best for">
          {template.bestFor.map((b) => <li key={b} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-ink-2">{b}</li>)}
        </ul>
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
          <Button size="sm" variant="primary" icon={<Wand2 size={14} aria-hidden />} onClick={onUse} aria-label={`Create a system from ${template.name}`}>Use template</Button>
          <Button size="sm" icon={<Eye size={14} aria-hidden />} onClick={onPreview} aria-label={`Preview ${template.name}`}>Preview</Button>
          <span className="ml-auto flex items-center gap-1">
            <Button size="sm" variant="ghost" icon={<Copy size={14} aria-hidden />} onClick={onDuplicate} aria-label={`Duplicate ${template.name} into your templates`}>Duplicate</Button>
            {onDelete && <Button size="sm" variant="ghost" icon={<Trash2 size={14} aria-hidden />} onClick={onDelete} aria-label={`Delete ${template.name}`} />}
          </span>
        </div>
      </div>
    </li>
  )
}

export default function TemplatesPage({ onNavigate }: PageProps) {
  const { addSystem } = useDesignSystem()
  const { toast } = useToast()
  const prefs = usePrefs()
  const mine = useUserTemplates()
  const all = useMemo(() => [...mine, ...SYSTEM_TEMPLATES], [mine])
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<ProductCategory | 'all' | 'mine'>('all')
  const [previewId, setPreviewId] = useState<string | null>(() => readQueryParamOnce('t'))
  const [previewTheme, setPreviewTheme] = useState<'light' | 'dark'>('light')
  const [customising, setCustomising] = useState(false)
  const [name, setName] = useState('')
  const [color, setColor] = useState('')
  const [density, setDensity] = useState<Density>('comfortable')
  const [deleting, setDeleting] = useState<SystemTemplate | null>(null)

  const categories = useMemo(() => templateCategories(SYSTEM_TEMPLATES), [])
  const visible = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
    return all.filter((t) => {
      if (category === 'mine' ? !t.custom : category !== 'all' && (t.custom || t.input.category !== category)) return false
      const hay = `${t.name} ${t.summary} ${t.bestFor.join(' ')} ${categoryLabel(t.input.category)} ${t.input.style} ${t.input.typography} ${t.input.density}`.toLowerCase()
      return terms.every((x) => hay.includes(x))
    })
  }, [all, query, category])

  const previewing = all.find((t) => t.id === previewId) ?? null
  // Options apply only while the customise panel is open, so closing it shows the template as shipped
  const optName = customising && previewing ? name.trim() || previewing.name : undefined
  const optColor = customising && previewing ? (HEX.test(color) ? color : previewing.input.primaryColor) : undefined
  const optDensity = customising ? density : undefined
  const options = useMemo(() => ({ name: optName, primaryColor: optColor, density: optDensity }), [optName, optColor, optDensity])
  const previewSystem = useMemo(() => (previewing ? buildTemplateSystem(previewing, options) : null), [previewing, options])

  const openPreview = (t: SystemTemplate, customise = false) => {
    setPreviewId(t.id)
    setCustomising(customise)
    setName(t.custom ? t.name : '')
    setColor(t.input.primaryColor)
    setDensity(t.input.density)
    setPreviewTheme(t.input.themePreference === 'dark' ? 'dark' : 'light')
  }
  const closePreview = () => { setPreviewId(null); setCustomising(false) }

  const create = (t: SystemTemplate, opts = {}) => {
    const ds = buildTemplateSystem(t, opts)
    addSystem(ds, true, `Created from the ${t.name} template`)
    toast({ title: `Created ${ds.name}`, description: `From the ${t.name} template. It is now the active project.` })
    closePreview()
    onNavigate(prefs.workspace.openView)
  }

  const duplicate = (t: SystemTemplate, changes: Partial<SystemTemplate> = {}) => {
    const copy: SystemTemplate = { ...structuredClone(t), ...changes, id: newId('tpl'), name: changes.name ?? `${t.name} copy`, custom: true, baseId: t.baseId ?? t.id }
    const stored = userTemplates.save(copy)
    setCategory('mine')
    toast(stored ? { title: `Saved ${copy.name} to your templates` } : { title: 'Saved for this session only', description: 'Browser storage is full, so the template will not survive a reload.', variant: 'error' })
    return copy
  }

  const saveCustomised = () => {
    if (!previewing) return
    const input = { ...previewing.input, primaryColor: options.primaryColor ?? previewing.input.primaryColor, density, secondaryColor: options.primaryColor !== previewing.input.primaryColor ? undefined : previewing.input.secondaryColor }
    if (previewing.custom) {
      userTemplates.save({ ...previewing, name: options.name ?? previewing.name, input })
      toast({ title: `Updated ${options.name ?? previewing.name}` })
    } else {
      duplicate(previewing, { name: name.trim() || `${previewing.name} copy`, input })
    }
    closePreview()
  }

  return (
    <>
      <PageHeader
        title="Templates"
        description="Each template is a full configuration: palette, type, density, radius, elevation, grid and component tokens, with light and dark themes. Creating a system from one runs the same generator as everything else, so you can edit every value afterwards."
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Tabs<ProductCategory | 'all' | 'mine'>
          variant="pills"
          ariaLabel="Template category"
          value={category}
          onChange={setCategory}
          className="-ml-1 flex-wrap"
          items={[
            { id: 'all', label: 'All', count: all.length },
            ...categories.map((c) => ({ id: c, label: categoryLabel(c), count: SYSTEM_TEMPLATES.filter((t) => t.input.category === c).length })),
            { id: 'mine' as const, label: 'My templates', count: mine.length },
          ]}
        />
        <SearchInput value={query} onChange={setQuery} placeholder="Search templates" ariaLabel="Search templates" className="w-full sm:w-[240px]" />
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<SearchX size={18} aria-hidden />}
          title={category === 'mine' && !query ? 'You have not saved a template yet' : 'No templates match'}
          description={category === 'mine' && !query ? 'Duplicate a built-in template, or customise one and save it, to keep your own starting point here.' : 'Try another search or category.'}
          action={<Button size="sm" onClick={() => { setQuery(''); setCategory('all') }}>Show all templates</Button>}
        />
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((t) => (
            <TemplateCard key={t.id} template={t} onPreview={() => openPreview(t)} onUse={() => create(t)} onDuplicate={() => duplicate(t)} onDelete={t.custom ? () => setDeleting(t) : undefined} />
          ))}
        </ul>
      )}

      <Dialog
        open={!!previewing}
        onClose={closePreview}
        width="xl"
        title={previewing ? (customising ? `Customise ${previewing.name}` : previewing.name) : ''}
        description={previewing?.summary}
        footer={previewing && (
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Button variant="ghost" icon={<SlidersHorizontal size={14} aria-hidden />} onClick={() => setCustomising((v) => !v)} aria-pressed={customising}>{customising ? 'Hide options' : 'Customise'}</Button>
            <span className="flex flex-wrap items-center gap-2">
              {customising && <Button onClick={saveCustomised}>{previewing.custom ? 'Save changes to template' : 'Save as my template'}</Button>}
              <Button variant="primary" icon={<Wand2 size={14} aria-hidden />} onClick={() => create(previewing, options)}>Create system</Button>
            </span>
          </div>
        )}
      >
        {previewing && previewSystem && (
          <div className="grid grid-cols-1 gap-5 pb-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <div className="flex min-w-0 flex-col gap-4">
              {customising && (
                <fieldset className="flex flex-col gap-3 rounded-control border border-line bg-slate-50 p-3.5">
                  <legend className="px-1 text-[12px] font-semibold text-ink">Options</legend>
                  <Field label="Name" htmlFor="tpl-name" hint="Used for the system and, if you save it, the template">
                    <Input id="tpl-name" value={name} placeholder={previewing.name} onChange={(e) => setName(e.target.value)} maxLength={60} />
                  </Field>
                  <Field label="Brand colour" htmlFor="tpl-color" hint={color.toLowerCase() !== previewing.input.primaryColor.toLowerCase() ? 'The secondary colour is derived from the new brand colour.' : undefined}>
                    <ColorInput id="tpl-color" label="Brand colour" value={HEX.test(color) ? color : previewing.input.primaryColor} onChange={setColor} />
                  </Field>
                  <Field label="Density" htmlFor="tpl-density">
                    <Select id="tpl-density" value={density} onChange={(e) => setDensity(e.target.value as Density)} options={DENSITIES.map((d) => ({ value: d.id, label: `${d.name}: ${d.description}` }))} />
                  </Field>
                </fieldset>
              )}
              <div>
                <h3 className="mb-2 text-[12px] font-semibold text-ink">Palette</h3>
                <ul className="flex flex-col gap-1.5">
                  {previewSystem.colors.map((f) => (
                    <li key={f.id} className="flex items-center gap-2.5">
                      <span className="w-[72px] shrink-0 text-[11.5px] text-ink-2">{f.name}</span>
                      <span className="flex h-5 flex-1 overflow-hidden rounded-[5px] border border-line" role="img" aria-label={`${f.name} scale from ${f.scale['50']} to ${f.scale['950']}`}>
                        {SHADE_KEYS.map((k) => <span key={k} className="flex-1" style={{ background: f.scale[k] }} />)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-[12.5px] sm:grid-cols-2">
                {facts({ ...previewing, input: { ...previewing.input, density: options.density ?? previewing.input.density } }).map((f) => (
                  <div key={f.label} className="min-w-0"><dt className="text-[11px] font-medium uppercase tracking-[0.05em] text-ink-3">{f.label}</dt><dd className="text-ink">{f.value}</dd></div>
                ))}
              </dl>
              <div>
                <h3 className="mb-1.5 text-[12px] font-semibold text-ink">Component configuration</h3>
                <ul className="grid grid-cols-1 gap-x-4 gap-y-1 font-mono text-[11.5px] text-ink-2 sm:grid-cols-2">
                  {Object.entries(previewing.components).map(([k, v]) => <li key={k} className="flex justify-between gap-2"><span className="truncate">{k}</span><span className="shrink-0 text-ink-3">{v}</span></li>)}
                </ul>
              </div>
            </div>
            <div className="min-w-0">
              <LivePreview ds={previewSystem} theme={previewTheme} onThemeChange={setPreviewTheme} />
            </div>
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        tone="danger"
        title={`Delete “${deleting?.name ?? ''}”?`}
        description="The template is removed from your templates. Systems already created from it are not affected."
        confirmLabel="Delete template"
        onConfirm={() => { if (deleting) { userTemplates.remove(deleting.id); toast({ title: `Deleted ${deleting.name}` }) } setDeleting(null) }}
      />
    </>
  )
}
