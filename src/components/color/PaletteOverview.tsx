import { useRef, useState, type KeyboardEvent } from 'react'
import { MoreHorizontal, Pencil } from 'lucide-react'
import { SHADE_KEYS, type ColorFamily, type DesignSystem, type ShadeKey } from '../../types/designSystem'
import { readableOn } from '../../engine/color'
import { parseReference } from '../../engine/resolve'
import { useDesignSystem } from '../../store/designSystemStore'
import { useToast } from '../../hooks/useToast'
import { Button, Card, Dialog, IconButton, Input, Menu } from '../../components/common'
import { cx } from '../../utils/format'
import { VariationDialog } from './VariationDialog'
import { baseShade, countReferences, deleteFamily, rampFor, ROLE_LABEL, updateFamily } from './familyActions'

export interface ShadeTarget { familyId: string; shade: ShadeKey }

export interface PaletteRow {
  family: ColorFamily
  /** When a search matched by value, only these shades stay at full strength */
  highlight: Set<ShadeKey> | null
}

/** How many purpose tokens in one theme point at a family */
function tokensInTheme(ds: DesignSystem, familyId: string, themeId: string): number {
  const theme = ds.themes.find((t) => t.id === themeId) ?? ds.themes[0]
  return Object.values(theme.semantic).filter((v) => parseReference(v)?.family === familyId).length
}

/**
 * Every family as one slim ramp, so the whole palette reads on one screen. The swatches form a grid with a single
 * tab stop: arrow keys move between shades and families, Home and End jump to a row's ends, and selection follows focus.
 */
export function PaletteOverview({ ds, rows, selected, onSelect }: { ds: DesignSystem; rows: PaletteRow[]; selected: ShadeTarget; onSelect: (t: ShadeTarget) => void }) {
  const gridRef = useRef<HTMLDivElement>(null)
  const selectedVisible = rows.some((r) => r.family.id === selected.familyId)
  const tabStop = selectedVisible ? selected : rows[0] ? { familyId: rows[0].family.id, shade: SHADE_KEYS[0] } : null

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Only the swatches navigate; keys in the rename field or a family menu stay theirs
    if (!(e.target instanceof HTMLElement) || !e.target.dataset.cell) return
    // Move from the focused swatch, which is not the selected one while a search hides the selection
    const cell = e.target.dataset.cell
    const dot = cell.lastIndexOf('.')
    const r = rows.findIndex((x) => x.family.id === cell.slice(0, dot))
    const c = SHADE_KEYS.indexOf(cell.slice(dot + 1) as ShadeKey)
    if (r < 0) return
    let nr = r, nc = c
    if (e.key === 'ArrowRight') nc = Math.min(c + 1, SHADE_KEYS.length - 1)
    else if (e.key === 'ArrowLeft') nc = Math.max(c - 1, 0)
    else if (e.key === 'ArrowDown') nr = Math.min(r + 1, rows.length - 1)
    else if (e.key === 'ArrowUp') nr = Math.max(r - 1, 0)
    else if (e.key === 'Home') nc = 0
    else if (e.key === 'End') nc = SHADE_KEYS.length - 1
    else return
    e.preventDefault()
    const next = { familyId: rows[nr].family.id, shade: SHADE_KEYS[nc] }
    onSelect(next)
    gridRef.current?.querySelector<HTMLElement>(`[data-cell="${next.familyId}.${next.shade}"]`)?.focus()
  }

  return (
    <Card padded={false} aria-label="Palette" className="@container overflow-hidden">
      {/* Shade numbers line up with the swatch columns below. The layout follows the card's width, not the window's,
          so a narrow card beside the inspector stacks its rows instead of squeezing the swatches into slivers */}
      <div aria-hidden className="grid grid-cols-1 gap-x-4 px-4 pb-1.5 pt-3 @min-[600px]:grid-cols-[148px_minmax(0,1fr)_96px]">
        <span className="hidden @min-[600px]:block" />
        <span className="grid grid-cols-11 gap-[3px] text-center text-[10.5px] tabular text-ink-4">
          {SHADE_KEYS.map((k) => <span key={k} className="min-w-0 overflow-hidden">{k}</span>)}
        </span>
        <span className="hidden @min-[600px]:block" />
      </div>
      <div ref={gridRef} role="grid" aria-label="Colour families and their shades" aria-rowcount={rows.length} onKeyDown={onKeyDown}>
        {rows.map(({ family, highlight }) => (
          <FamilyRow
            key={family.id}
            ds={ds}
            family={family}
            highlight={highlight}
            selected={selected.familyId === family.id ? selected.shade : null}
            tabStop={tabStop?.familyId === family.id ? tabStop.shade : null}
            onSelect={(shade) => onSelect({ familyId: family.id, shade })}
          />
        ))}
      </div>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-4 py-2.5 text-[11.5px] text-ink-3">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-ink-2" />Base shade</span>
        <span>Select a shade to inspect it · arrow keys move between shades</span>
      </p>
    </Card>
  )
}

function FamilyRow({ ds, family, highlight, selected, tabStop, onSelect }: {
  ds: DesignSystem
  family: ColorFamily
  highlight: Set<ShadeKey> | null
  selected: ShadeKey | null
  tabStop: ShadeKey | null
  onSelect: (shade: ShadeKey) => void
}) {
  const base = baseShade(family)
  const tokens = tokensInTheme(ds, family.id, ds.activeThemeId)
  return (
    <div
      role="row"
      className={cx(
        'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-t border-line px-4 py-2.5 transition-colors @min-[600px]:grid-cols-[148px_minmax(0,1fr)_96px]',
        selected && 'bg-slate-50',
      )}
    >
      <div role="rowheader" className="flex min-w-0 flex-col">
        <FamilyName family={family} />
        {/* Core families are named after their role, so only custom ones say what they are */}
        <span className="truncate text-[11.5px] text-ink-3">{[family.role === 'custom' ? ROLE_LABEL.custom : null, base ? `Base ${base}` : 'Custom base'].filter(Boolean).join(' · ')}</span>
      </div>
      <div className="order-last col-span-2 grid grid-cols-11 gap-[3px] @min-[600px]:order-none @min-[600px]:col-span-1">
        {SHADE_KEYS.map((k) => {
          const hex = family.scale[k]
          const isSelected = selected === k
          return (
            <div role="gridcell" key={k} className="min-w-0">
              <button
                type="button"
                data-cell={`${family.id}.${k}`}
                tabIndex={tabStop === k ? 0 : -1}
                aria-pressed={isSelected}
                aria-label={`${family.name} ${k}, ${hex}${k === base ? ', base shade' : ''}`}
                title={`${family.name} ${k} · ${hex}`}
                onClick={() => onSelect(k)}
                style={{ background: hex, color: readableOn(hex) }}
                className={cx(
                  'relative block h-9 w-full rounded-[5px] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.06)] outline-none transition-opacity',
                  'focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
                  isSelected && 'ring-2 ring-ink ring-offset-2 ring-offset-surface',
                  highlight && !highlight.has(k) && 'opacity-25',
                )}
              >
                {k === base && <span aria-hidden className="absolute bottom-1.5 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-current" />}
              </button>
            </div>
          )
        })}
      </div>
      <div className="flex items-center justify-end gap-1">
        <span className="whitespace-nowrap text-[12px] tabular text-ink-3">{tokens} token{tokens === 1 ? '' : 's'}</span>
        <FamilyMenu ds={ds} family={family} />
      </div>
    </div>
  )
}

/** Regenerate, vary or delete a family, with the confirmations those need */
function FamilyMenu({ ds, family }: { ds: DesignSystem; family: ColorFamily }) {
  const { updateActive } = useDesignSystem()
  const { toast } = useToast()
  const [variationOpen, setVariationOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const references = countReferences(ds, family.id)

  const regenerate = () => {
    updateActive((d) => updateFamily(d, family.id, (f) => ({ ...f, scale: rampFor(d, f) })))
    toast({ title: `${family.name} shades regenerated`, description: family.role === 'neutral' ? 'Neutral ramp tinted with the primary hue.' : `Ramp rebuilt around ${family.base}.` })
  }
  const confirmDelete = () => {
    let repointed = 0
    updateActive((d) => { const r = deleteFamily(d, family.id); repointed = r.repointed; return r.ds })
    setDeleteOpen(false)
    toast({ title: `Deleted ${family.name}`, description: repointed === 0 ? 'No purpose tokens referenced it.' : `${repointed} purpose token${repointed === 1 ? '' : 's'} repointed to neutral.500.` })
  }

  return (
    <>
      <Menu
        label={`${family.name} actions`}
        width={240}
        trigger={(p) => <IconButton {...p} label={`${family.name} actions`}><MoreHorizontal size={16} /></IconButton>}
        items={[
          { id: 'regen', label: 'Regenerate shades from base', onSelect: regenerate },
          { id: 'variation', label: 'Generate variation…', onSelect: () => setVariationOpen(true) },
          { id: 'delete', label: 'Delete family', danger: true, separatorBefore: true, disabled: !family.removable, onSelect: () => setDeleteOpen(true) },
        ]}
      />
      <VariationDialog
        ds={ds}
        family={family}
        open={variationOpen}
        onClose={() => setVariationOpen(false)}
        onApply={(v, base) => {
          updateActive((d) => updateFamily(d, family.id, (f) => ({ ...f, base, scale: rampFor(d, f, base) })))
          setVariationOpen(false)
          toast({ title: `${family.name} is now ${v.label.toLowerCase()}`, description: `Base ${base}; all shades regenerated.` })
        }}
      />
      <Dialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        width="sm"
        tone="danger"
        title={`Delete ${family.name}?`}
        description={references === 0
          ? 'No purpose token references this family. The eleven shades and their CSS variables are removed from every export.'
          : `${references} purpose token${references === 1 ? '' : 's'} across ${ds.themes.length} theme${ds.themes.length === 1 ? '' : 's'} reference this family. They will be repointed to neutral.500 so nothing breaks, but the result will look wrong until you reassign them.`}
        footer={<><Button onClick={() => setDeleteOpen(false)}>Cancel</Button><Button variant="danger" onClick={confirmDelete}>Delete family</Button></>}
      />
    </>
  )
}

/** Family name: plain text for core roles, click-to-edit for custom families */
function FamilyName({ family }: { family: ColorFamily }) {
  const { updateActive } = useDesignSystem()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(family.name)
  if (family.role !== 'custom') return <h2 className="truncate text-[13.5px] font-semibold leading-5 text-ink">{family.name}</h2>

  const commit = () => {
    const name = draft.trim()
    if (name && name !== family.name) updateActive((d) => updateFamily(d, family.id, (f) => ({ ...f, name })))
    else setDraft(family.name)
    setEditing(false)
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') commit()
    if (e.key === 'Escape') { setDraft(family.name); setEditing(false) }
  }
  if (editing) {
    return <Input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={onKey} inputSize="sm" aria-label="Family name" className="w-36 font-semibold" />
  }
  return (
    <button
      type="button"
      onClick={() => { setDraft(family.name); setEditing(true) }}
      className="group -ml-1.5 inline-flex h-6 max-w-full items-center gap-1.5 self-start rounded-[6px] px-1.5 text-[13.5px] font-semibold leading-5 text-ink hover:bg-slate-100"
      aria-label={`Rename ${family.name}`}
    >
      <span className="truncate">{family.name}</span>
      <Pencil size={11} aria-hidden className="shrink-0 text-ink-4 group-hover:text-ink-2" />
    </button>
  )
}
