import { memo, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { ArrowRight, Check } from 'lucide-react'
import type { DesignSystem, Theme } from '../../types/designSystem'
import { Button, DsPreview } from '../../components/common'
import type { RenderContext } from '../../component-generator/types/component.types'
import { galleryPreview, type GalleryItem } from '../../component-generator/gallery'
import { ComponentRenderer } from '../../component-generator/render/ComponentRenderer'
import { slugify } from '../../utils/id'
import { cx } from '../../utils/format'

const NO_LIBRARY = {}

interface CardProps {
  item: GalleryItem
  ds: DesignSystem
  theme: Theme
  /** Open the style in the builder with the chosen variant */
  onCustomize: (item: GalleryItem, variantName: string) => void
  /** Choosing mode: record this style (and variant) for the component being styled */
  onUse?: (item: GalleryItem, variantName: string) => void
  /** Variant slug when this style is the one in use for that component */
  inUseVariant?: string | null
  /** The component being styled, for button labels */
  forName?: string
}

/**
 * One style: live preview, name, description, the variant it starts from and its actions. Variant state is
 * local, so pointing at a chip re-renders this card only. The variant picker is a radio group with one tab stop.
 */
export const GalleryCard = memo(function GalleryCard({ item, ds, theme, onCustomize, onUse, inUseVariant, forName }: CardProps) {
  const def = useMemo(() => galleryPreview(item), [item])
  const inUse = inUseVariant != null
  const [selectedId, setSelectedId] = useState(() => (inUse && def.variants.find((v) => slugify(v.name) === inUseVariant)?.id) || def.defaultVariantId)
  const [peekId, setPeekId] = useState<string | null>(null)
  const titleId = useId()
  const chips = useRef<HTMLDivElement>(null)
  const shownId = peekId ?? selectedId
  const shown = def.variants.find((v) => v.id === shownId) ?? def.variants[0]
  const selected = def.variants.find((v) => v.id === selectedId) ?? def.variants[0]
  const state = item.previewState ?? 'default'
  const ctx = useMemo<RenderContext>(() => ({ variantId: shown.id, sizeId: def.defaultSizeId, state, viewportWidth: 600, library: NO_LIBRARY }), [shown.id, def.defaultSizeId, state])
  const selectedInUse = inUse && slugify(selected.name) === inUseVariant

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = def.variants.findIndex((v) => v.id === selectedId)
    const n = def.variants.length
    const next = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % n : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (next < 0) return
    e.preventDefault()
    setSelectedId(def.variants[next].id)
    setPeekId(null)
    chips.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus()
  }

  return (
    <article aria-labelledby={titleId} className={cx('flex h-full min-w-0 flex-col overflow-hidden rounded-card border bg-surface shadow-card', inUse ? 'border-emerald-600 ring-1 ring-emerald-600' : 'border-line')}>
      <DsPreview ds={ds} theme={theme} pinned className={cx('relative flex min-h-[156px] items-center justify-center overflow-hidden px-5 py-7', item.backdrop === 'mesh' && 'cg-backdrop-mesh')}>
        {/* The theme is set once for the page; only a held state needs saying on the card */}
        {state !== 'default' && <p className="absolute left-2.5 top-2 text-[10.5px] font-medium capitalize" style={{ color: 'var(--ds-color-text-secondary)' }}>{state}</p>}
        {inUse && <span className="absolute right-2.5 top-2.5 inline-flex h-[22px] items-center gap-1 rounded-full bg-surface px-2 text-[11.5px] font-semibold text-emerald-700 shadow-xs ring-1 ring-emerald-200"><Check size={11} strokeWidth={3} aria-hidden />In use</span>}
        {/* The renderer root is a full-width centring row, so roots sized in percent get a definite width */}
        <ComponentRenderer def={def} ds={ds} theme={theme} ctx={ctx} className="flex w-full min-w-0 items-center justify-center" />
      </DsPreview>

      <div className="flex flex-1 flex-col gap-3 border-t border-line px-4 pb-3.5 pt-3">
        <div className="min-w-0">
          <h3 id={titleId} className="text-[13.5px] font-semibold text-ink">{item.name}</h3>
          <p className="mt-0.5 truncate text-[12.5px] text-ink-3" title={item.description}>{item.description}</p>
        </div>

        {def.variants.length > 1 && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="text-[11.5px] text-ink-3" aria-hidden>Starting variant</span>
            <div ref={chips} role="radiogroup" aria-label={`Starting variant of ${item.name}`} className="flex flex-wrap gap-1" onKeyDown={onKeyDown} onMouseLeave={() => setPeekId(null)}>
              {def.variants.map((v) => {
                const isSelected = v.id === selectedId
                return (
                  <button
                    key={v.id} type="button" role="radio" aria-checked={isSelected} tabIndex={isSelected ? 0 : -1} title={v.description}
                    onClick={() => { setSelectedId(v.id); setPeekId(null) }} onMouseEnter={() => setPeekId(v.id)} onFocus={() => setPeekId(null)}
                    className={cx('inline-flex h-6 items-center rounded-[6px] border px-2 text-[11.5px] outline-none motion-safe:transition-colors focus-visible:ring-2 focus-visible:ring-accent-500', isSelected ? 'border-line-strong bg-slate-100 font-medium text-ink' : 'border-line bg-surface text-ink-3 hover:border-line-strong hover:text-ink')}
                  >
                    {v.name}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {onUse ? (
          <div className="mt-auto flex items-center gap-2 pt-1">
            {selectedInUse
              ? <span className="inline-flex h-8 items-center gap-1.5 text-[12.5px] font-medium text-emerald-700"><Check size={14} aria-hidden />In use</span>
              : <Button variant="primary" size="sm" onClick={() => onUse(item, selected.name)} aria-label={`Use ${item.name}, ${selected.name}${forName ? `, for ${forName}` : ''}`}>{inUse ? `Use ${selected.name}` : 'Use this style'}</Button>}
            <Button variant="ghost" size="sm" className="ml-auto" iconRight={<ArrowRight size={13} aria-hidden />} onClick={() => onCustomize(item, selected.name)} aria-label={`Customize ${item.name}, ${selected.name} variant`}>Customize</Button>
          </div>
        ) : (
          <div className="mt-auto flex items-center gap-3 pt-1">
            <p className="min-w-0 flex-1 truncate text-[11.5px] text-ink-3" title={item.previewNote}>
              {peekId && peekId !== selectedId ? `Previewing ${shown.name}` : `${def.sizes.length} ${def.sizes.length === 1 ? 'size' : 'sizes'}`}
            </p>
            <Button variant="secondary" size="sm" iconRight={<ArrowRight size={13} aria-hidden />} onClick={() => onCustomize(item, selected.name)} aria-label={`Customize ${item.name}, ${selected.name} variant`}>Customize</Button>
          </div>
        )}
      </div>
    </article>
  )
})
