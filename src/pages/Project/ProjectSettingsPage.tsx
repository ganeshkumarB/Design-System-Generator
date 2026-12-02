import { useEffect, useState } from 'react'
import { Archive, Copy, Download, RefreshCw, Star, Trash2 } from 'lucide-react'
import type { PageProps } from '../../App'
import type { ProductCategory, ProjectStatus } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { Badge, Button, Card, ColorSwatch, ConfirmDialog, Field, Input, PageHeader, Select, Textarea } from '../../components/common'
import { CATEGORIES, DENSITIES, STYLES, TYPOGRAPHY_PREFS } from '../../engine/options'
import { exportSystemJson } from '../../engine/systemIO'
import { slugFilename } from '../../engine/exporters'
import { componentCatalog } from '../../engine/componentCatalog'
import { downloadText } from '../../utils/download'
import { STATUS_OPTIONS, isSemver, primaryOf, projectStatus, tokenCount } from '../../workspace/projects'
import { SYSTEM_TEMPLATES } from '../../templates/systemTemplates'
import { logActivity } from '../../workspace/activity'

const fullDate = (iso?: string) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Not recorded')

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-2 last:border-0">
      <dt className="shrink-0 text-[12.5px] text-ink-3">{label}</dt>
      <dd className="min-w-0 text-right text-[12.5px] text-ink">{children}</dd>
    </div>
  )
}

export default function ProjectSettingsPage({ onNavigate }: PageProps) {
  const { active, updateActive, renameSystem, duplicateSystem, deleteSystem, archiveSystem, canArchive, setFavorite, setStatus, versionsOf } = useDesignSystem()
  const { toast } = useToast()
  // Text fields are drafts committed on blur, so a half-typed name or version is never saved
  const [name, setName] = useState(active.name)
  const [description, setDescription] = useState(active.description)
  const [version, setVersion] = useState(active.version)
  const [brand, setBrand] = useState(active.input.brandName)
  const [confirm, setConfirm] = useState<'delete' | 'archive' | null>(null)

  // Switching project (or a rollback) replaces the drafts with the stored values
  useEffect(() => { setName(active.name); setDescription(active.description); setVersion(active.version); setBrand(active.input.brandName) }, [active.id, active.name, active.description, active.version, active.input.brandName])

  const status = projectStatus(active)
  const nameError = name.trim() === '' ? 'A project needs a name.' : undefined
  const versionError = isSemver(version) ? undefined : 'Use three numbers separated by dots, for example 1.2.0.'
  const template = active.meta?.templateId ? SYSTEM_TEMPLATES.find((t) => t.id === active.meta?.templateId) : undefined

  const commitName = () => { if (nameError) { setName(active.name); return } if (name.trim() !== active.name) renameSystem(active.id, name) }
  const commitDescription = () => { if (description !== active.description) updateActive((ds) => ({ ...ds, description })) }
  const commitBrand = () => { if (brand !== active.input.brandName) updateActive((ds) => ({ ...ds, input: { ...ds.input, brandName: brand.trim() } })) }
  const commitVersion = () => {
    if (versionError) return
    const next = version.trim()
    if (next === active.version) return
    updateActive((ds) => ({ ...ds, version: next }))
    logActivity({ kind: 'project', title: `Set version ${next}`, detail: `Was ${active.version}`, href: '#/project' })
  }
  const changeStatus = (next: ProjectStatus) => {
    setStatus(active.id, next)
    logActivity({ kind: 'project', title: `Marked as ${STATUS_OPTIONS.find((s) => s.value === next)?.label.toLowerCase()}`, href: '#/project' })
  }
  const exportFile = () => { const file = slugFilename(active, 'system.json'); downloadText(file, exportSystemJson(active), 'application/json'); toast({ title: `Downloaded ${file}` }) }

  return (
    <>
      <PageHeader
        title="Project settings"
        description={`Details and housekeeping for ${active.name}. Changes save as you leave each field.`}
        actions={
          <>
            <Button icon={<Star size={14} aria-hidden className={active.meta?.favorite ? 'fill-amber-400 text-amber-500' : undefined} />} aria-pressed={!!active.meta?.favorite} onClick={() => setFavorite(active.id, !active.meta?.favorite)}>{active.meta?.favorite ? 'Favourite' : 'Add to favourites'}</Button>
            <Button icon={<Download size={14} aria-hidden />} onClick={exportFile}>Export system file</Button>
          </>
        }
      />

      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-12 flex flex-col gap-6 lg:col-span-7">
          <Card title="Details">
            <div className="flex flex-col gap-4">
              <Field label="Name" htmlFor="project-name" error={nameError}>
                <Input id="project-name" value={name} onChange={(e) => setName(e.target.value)} onBlur={commitName} maxLength={80} aria-invalid={!!nameError} />
              </Field>
              <Field label="Description" htmlFor="project-description" hint="Shown on Home and at the top of exported documentation.">
                <Textarea id="project-description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} onBlur={commitDescription} maxLength={400} />
              </Field>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Category" htmlFor="project-category" hint="Describes the product. It does not regenerate anything.">
                  <Select id="project-category" value={active.input.category} onChange={(e) => updateActive((ds) => ({ ...ds, input: { ...ds.input, category: e.target.value as ProductCategory } }))} options={CATEGORIES.map((c) => ({ value: c.id, label: c.name }))} />
                </Field>
                <Field label="Status" htmlFor="project-status" hint="For your own tracking; shown on project cards.">
                  <Select id="project-status" value={active.meta?.status ?? 'draft'} onChange={(e) => changeStatus(e.target.value as ProjectStatus)} options={STATUS_OPTIONS} />
                </Field>
                <Field label="Version" htmlFor="project-version" error={versionError} hint="Written into every export header.">
                  <Input id="project-version" mono value={version} onChange={(e) => setVersion(e.target.value)} onBlur={commitVersion} aria-invalid={!!versionError} maxLength={32} />
                </Field>
              </div>
            </div>
          </Card>

          <Card title="Brand identity" description="The inputs this system was generated from" actions={<Button size="xs" icon={<RefreshCw size={12} aria-hidden />} onClick={() => onNavigate('generate')}>Change in Generate</Button>}>
            <div className="flex flex-col gap-4">
              <Field label="Brand name" htmlFor="project-brand" hint="Used by guidelines and documentation where the brand is named.">
                <Input id="project-brand" value={brand} onChange={(e) => setBrand(e.target.value)} onBlur={commitBrand} maxLength={60} />
              </Field>
              <dl>
                <Fact label="Primary colour"><span className="inline-flex items-center gap-2 font-mono text-[12px]"><ColorSwatch color={primaryOf(active)} size={14} rounded={4} />{primaryOf(active)}</span></Fact>
                <Fact label="Style">{STYLES.find((s) => s.id === active.input.style)?.name ?? active.input.style}</Fact>
                <Fact label="Typography">{active.typography.heading.family === active.typography.body.family ? active.typography.body.family : `${active.typography.heading.family} and ${active.typography.body.family}`} <span className="text-ink-3">({TYPOGRAPHY_PREFS.find((p) => p.id === active.input.typography)?.name})</span></Fact>
                <Fact label="Density">{DENSITIES.find((d) => d.id === active.input.density)?.name ?? active.input.density}</Fact>
                <Fact label="Contrast target">WCAG {active.input.accessibility.toUpperCase()}</Fact>
              </dl>
              <p className="text-[12px] leading-[1.5] text-ink-3">Colour, style, typography and density shape the tokens, so they are changed by regenerating from the Generate page, which asks before replacing hand edits.</p>
            </div>
          </Card>
        </div>

        <div className="col-span-12 flex flex-col gap-6 lg:col-span-5">
          <Card title="About this project" actions={<Badge tone={status.tone}>{status.label}</Badge>}>
            <dl>
              <Fact label="Created">{fullDate(active.createdAt)}</Fact>
              <Fact label="Last modified">{fullDate(active.updatedAt)}</Fact>
              <Fact label="Last opened">{fullDate(active.meta?.lastOpenedAt)}</Fact>
              <Fact label="Origin">{active.source?.kind === 'analysis' ? `Analysis of ${active.source.reference}` : template ? `${template.name} template` : active.input.mode === 'scratch' ? 'Started from scratch' : `Generated (${active.input.mode})`}</Fact>
              <Fact label="Tokens"><span className="tabular">{tokenCount(active)}</span></Fact>
              <Fact label="Components"><span className="tabular">{componentCatalog().length}</span></Fact>
              <Fact label="Themes">{active.themes.map((t) => t.name).join(', ')}</Fact>
              <Fact label="Saved versions"><button type="button" className="font-medium text-accent-700 underline-offset-2 hover:underline" onClick={() => onNavigate('systems')}>{versionsOf(active.id).length}</button></Fact>
              <Fact label="Project ID"><span className="font-mono text-[11.5px] text-ink-2">{active.id}</span></Fact>
            </dl>
          </Card>

          <Card title="Manage">
            <ul className="flex flex-col divide-y divide-line">
              <li className="flex flex-wrap items-center justify-between gap-3 pb-3">
                <div className="min-w-0 flex-1 basis-[200px]"><p className="text-[13px] font-medium text-ink">Duplicate</p><p className="text-[12px] text-ink-3">Creates a copy and makes it the active project.</p></div>
                <Button size="sm" icon={<Copy size={14} aria-hidden />} onClick={() => { duplicateSystem(active.id); toast({ title: `Duplicated ${active.name}` }) }}>Duplicate</Button>
              </li>
              <li className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 flex-1 basis-[200px]"><p className="text-[13px] font-medium text-ink">Archive</p><p className="text-[12px] text-ink-3">{canArchive(active.id) ? 'Hides the project from the workspace. It can be restored from Home.' : 'This is the only open project. Create or restore another one before archiving it.'}</p></div>
                <Button size="sm" icon={<Archive size={14} aria-hidden />} disabled={!canArchive(active.id)} onClick={() => setConfirm('archive')}>Archive</Button>
              </li>
              <li className="flex flex-wrap items-center justify-between gap-3 pt-3">
                <div className="min-w-0 flex-1 basis-[200px]"><p className="text-[13px] font-medium text-ink">Delete</p><p className="text-[12px] text-ink-3">Removes the project and its saved versions from this browser.</p></div>
                <Button size="sm" variant="danger" icon={<Trash2 size={14} aria-hidden />} onClick={() => setConfirm('delete')}>Delete</Button>
              </li>
            </ul>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirm === 'archive'}
        onClose={() => setConfirm(null)}
        title={`Archive “${active.name}”?`}
        description="The project leaves the workspace and the most recently opened project becomes active. Nothing is deleted; restore it any time from Home, Archived."
        confirmLabel="Archive project"
        onConfirm={() => { const n = active.name; archiveSystem(active.id); setConfirm(null); toast({ title: `Archived ${n}` }); onNavigate('home') }}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        onClose={() => setConfirm(null)}
        tone="danger"
        title={`Delete “${active.name}”?`}
        description="The project and all of its saved versions are removed from this browser. This cannot be undone. Export the system file first if you may need it again."
        confirmLabel="Delete project"
        onConfirm={() => { const n = active.name; deleteSystem(active.id); setConfirm(null); toast({ title: `Deleted ${n}` }); onNavigate('home') }}
      />
    </>
  )
}
