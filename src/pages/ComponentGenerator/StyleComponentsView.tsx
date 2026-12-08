import { useMemo, useRef, useState } from 'react'
import { ArrowRight, Check, Moon, Pencil, Sun } from 'lucide-react'
import type { ComponentStyleChoice, Theme } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { Button, PageHeader, SegmentedControl } from '../../components/common'
import { usePreviewTheme } from '../../components/common'
import { galleryItemById, galleryPreview, type GalleryItem } from '../../component-generator/gallery'
import { catalogEntry } from '../../studio/catalog'
import { useComponentSelection } from '../../studio/useComponentSelection'
import { stylesForComponent, useComponentStyles } from '../../studio/useComponentStyles'
import { slugify } from '../../utils/id'
import { cx } from '../../utils/format'
import { GalleryCard } from './GalleryCard'

type Filter = 'todo' | 'all'
interface Row { id: string; name: string; styles: GalleryItem[]; choice?: ComponentStyleChoice }
interface LastChange { id: string; name: string; before?: ComponentStyleChoice; label: string }

/** The chosen style and variant in words, e.g. "Rounded (pill) · Primary" */
function describe(choice: ComponentStyleChoice): string {
  const item = galleryItemById(choice.galleryId)
  if (!item) return 'Default'
  const variant = galleryPreview(item).variants.find((v) => slugify(v.name) === choice.variant)?.name
  return variant ? `${item.name} · ${variant}` : item.name
}

/**
 * The components step's styling screen: every component chosen in Build Components either gets a
 * gallery style or knowingly keeps the default. The list is the to-do list; the right side shows the
 * styles for one component, and "Use this style" records the choice without leaving the page.
 */
export function StyleComponentsView({ onGo, onBrowse }: { onGo: (href: string) => void; onBrowse: () => void }) {
  const { active, activeTheme } = useDesignSystem()
  const { ids } = useComponentSelection()
  const { choices, choose } = useComponentStyles()
  const [filter, setFilter] = useState<Filter>('todo')
  const startTheme = usePreviewTheme(active, activeTheme)
  const [themeId, setThemeId] = useState(startTheme.id)
  const theme: Theme = active.themes.find((t) => t.id === themeId) ?? activeTheme
  const [last, setLast] = useState<LastChange | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  const rows = useMemo<Row[]>(() => ids.map((id) => ({ id, name: catalogEntry(id)?.name ?? id, styles: stylesForComponent(id), choice: choices[id] })), [ids, choices])
  const styleable = rows.filter((r) => r.styles.length > 0)
  const styled = styleable.filter((r) => r.choice)
  const noStyles = rows.filter((r) => r.styles.length === 0)
  const left = styleable.length - styled.length
  const firstTodo = styleable.find((r) => !r.choice)
  const [currentId, setCurrentId] = useState<string | undefined>(() => firstTodo?.id ?? rows[0]?.id)
  const current = rows.find((r) => r.id === currentId) ?? rows[0]
  const shown = filter === 'all' ? rows : rows.filter((r) => (r.styles.length > 0 && !r.choice) || r.id === current?.id)
  const nextTodo = styleable.find((r) => !r.choice && r.id !== current?.id)

  const open = (id: string) => { setCurrentId(id); setLast(null); requestAnimationFrame(() => headingRef.current?.focus()) }
  const use = (row: Row, item: GalleryItem, variantName: string) => {
    const choice = { galleryId: item.id, variant: slugify(variantName) }
    setLast({ id: row.id, name: row.name, before: row.choice, label: `${row.name} now uses ${item.name}, ${variantName}` })
    choose(row.id, choice)
  }
  const undo = () => { if (!last) return; choose(last.id, last.before); setCurrentId(last.id); setLast(null) }
  const customize = (item: GalleryItem, variantName: string) => onGo(`#/cg-builder?gallery=${item.id}&variant=${slugify(variantName)}`)

  const progress = left === 0
    ? <><span className="font-semibold text-ink">All {rows.length} set</span> · {styled.length} styled, {noStyles.length} on the default</>
    : <><span className="tabular font-semibold text-ink">{left}</span> left to style · <span className="tabular">{styled.length}</span> styled · <span className="tabular">{noStyles.length}</span> on the default</>
  const settled = rows.length ? (styled.length + noStyles.length) / rows.length : 0

  return (
    <>
      <PageHeader
        title="Style your components"
        description="Pick a style for each component you chose. Anything you skip uses the default style, built from your tokens."
        actions={
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex min-w-[220px] flex-col gap-1.5">
              <p className="text-[12.5px] text-ink-2" aria-live="polite">{progress}</p>
              <div aria-hidden className="h-1 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-emerald-500 motion-safe:transition-[width] motion-safe:duration-300" style={{ width: `${settled * 100}%` }} /></div>
            </div>
            <Button variant="primary" size="sm" iconRight={<ArrowRight size={14} aria-hidden />} onClick={() => onGo('#/playground')}>Continue to Playground</Button>
          </div>
        }
      />

      <div className="mb-3 flex min-h-9 items-center" role="status">
        {last && (
          <p className="inline-flex flex-wrap items-center gap-2 rounded-[9px] bg-emerald-50 py-1 pl-3 pr-1 text-[13px] text-ink">
            <Check size={14} className="text-emerald-700" aria-hidden />{last.label}
            <Button variant="ghost" size="xs" onClick={undo}>Undo</Button>
            {nextTodo && <Button variant="secondary" size="xs" iconRight={<ArrowRight size={12} aria-hidden />} onClick={() => open(nextTodo.id)}>Next: {nextTodo.name}</Button>}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-7 lg:grid-cols-[260px_minmax(0,1fr)]">
        <nav aria-label="Your components" className="lg:border-r lg:border-line lg:pr-5">
          <SegmentedControl<Filter> size="sm" ariaLabel="Show components" value={filter} onChange={setFilter} options={[
            { value: 'todo', label: <>To style <span className="tabular font-normal text-ink-3">{left}</span></> },
            { value: 'all', label: <>All <span className="tabular font-normal text-ink-3">{rows.length}</span></> },
          ]} className="mb-2.5" />
          <ul className="flex flex-col gap-px">
            {shown.map((r) => {
              const status = r.styles.length === 0 ? 'Default · no styles yet' : r.choice ? describe(r.choice) : `Default · ${r.styles.length} ${r.styles.length === 1 ? 'style' : 'styles'} to choose from`
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => open(r.id)}
                    aria-current={r.id === current?.id ? 'true' : undefined}
                    className={cx('flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent-500', r.id === current?.id ? 'bg-accent-50' : 'hover:bg-slate-100')}
                  >
                    <span aria-hidden className={cx('grid h-4 w-4 shrink-0 place-items-center rounded-full', r.choice ? 'bg-emerald-600 text-surface' : r.styles.length ? 'border-[1.5px] border-dashed border-ink-4' : 'border-[1.5px] border-line-strong')}>
                      {r.choice && <Check size={10} strokeWidth={3.2} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-ink">{r.name}</span>
                      <span className={cx('block truncate text-[11.5px]', r.choice ? 'text-emerald-700' : 'text-ink-3')}>{status}</span>
                    </span>
                  </button>
                </li>
              )
            })}
            {shown.length === 0 && <li className="px-2.5 py-2 text-[12.5px] text-ink-3">Every component has a style. Switch to All to change one.</li>}
          </ul>
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3 text-[12px] text-ink-3">
            <span>{noStyles.length ? `${noStyles.length} ${noStyles.length === 1 ? 'has' : 'have'} no styles yet` : ''}</span>
            <a href="#/components" className="inline-flex items-center gap-1 rounded-control px-1.5 py-0.5 font-medium text-ink-2 outline-none hover:bg-slate-100 hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-500"><Pencil size={12} aria-hidden />Edit selection</a>
          </div>
        </nav>

        {current && (
          <section aria-labelledby="style-current" className="min-w-0">
            <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="min-w-0">
                <h2 id="style-current" ref={headingRef} tabIndex={-1} className="text-[17px] font-semibold text-ink outline-none">{current.name}</h2>
                <p className="text-[12.5px] text-ink-3">
                  {current.choice ? <>Using <span className="font-medium text-ink-2">{describe(current.choice)}</span></> : current.styles.length ? <>Using the <span className="font-medium text-ink-2">default</span> style · {current.styles.length} {current.styles.length === 1 ? 'style' : 'styles'} to choose from</> : <>Using the <span className="font-medium text-ink-2">default</span> style</>}
                  {current.choice && <> · <button type="button" onClick={() => { setLast({ id: current.id, name: current.name, before: current.choice, label: `${current.name} is back on the default style` }); choose(current.id, undefined) }} className="rounded font-medium text-ink-2 underline-offset-2 outline-none hover:text-ink hover:underline focus-visible:ring-2 focus-visible:ring-accent-500">Use the default instead</button></>}
                </p>
              </div>
              {active.themes.length > 1 && (
                <div className="ml-auto flex items-center gap-2">
                  <span className="text-[12px] text-ink-3" aria-hidden>Preview</span>
                  <SegmentedControl size="sm" ariaLabel="Preview theme" value={theme.id} onChange={setThemeId} options={active.themes.map((t) => ({ value: t.id, label: <>{t.mode === 'dark' ? <Moon size={12} aria-hidden /> : <Sun size={12} aria-hidden />}{t.name}</> }))} />
                </div>
              )}
            </div>

            {current.styles.length === 0 ? (
              <div className="rounded-card border border-dashed border-line-strong px-6 py-10 text-center">
                <p className="text-[14px] font-semibold text-ink">No ready-made styles for {current.name} yet</p>
                <p className="mx-auto mt-1 max-w-[440px] text-[13px] text-ink-3">It uses the default {current.name.toLowerCase()}, built from your tokens, so it already matches the rest of the system.</p>
                {nextTodo && <div className="mt-4"><Button size="sm" iconRight={<ArrowRight size={13} aria-hidden />} onClick={() => open(nextTodo.id)}>Next: {nextTodo.name}</Button></div>}
              </div>
            ) : (
              <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
                {current.styles.map((item) => (
                  <li key={`${current.id}:${item.id}`} className="min-w-0">
                    <GalleryCard
                      item={item} ds={active} theme={theme} forName={current.name}
                      onCustomize={customize}
                      onUse={(i, v) => use(current, i, v)}
                      inUseVariant={current.choice?.galleryId === item.id ? current.choice.variant : null}
                    />
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-5 text-[12.5px] text-ink-3">Looking for something else? <button type="button" onClick={onBrowse} className="rounded font-medium text-ink-2 underline underline-offset-2 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-500">Browse all styles</button></p>
          </section>
        )}
      </div>
    </>
  )
}
