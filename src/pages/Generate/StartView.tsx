import type { ReactNode } from 'react'
import { ArrowRight, Pencil } from 'lucide-react'
import type { DesignSystem } from '../../types/designSystem'
import { DENSITIES, STYLES } from '../../engine/generator'
import { useDesignSystem } from '../../store/designSystemStore'
import { Button, PageHeader } from '../../components/common'
import { cx, formatRelative } from '../../utils/format'
import type { StartKind } from './startInput'

type StartOption = { id: StartKind | 'template'; title: string; desc: string; art: ReactNode }

/** Small drawings of each starting point, in the Studio's own neutrals so they never compete with a system's colours */
const Bar = ({ w, className }: { w: string; className?: string }) => <span className={cx('block h-[7px] rounded-full bg-slate-200', className)} style={{ width: w }} />

const OPTIONS: StartOption[] = [
  {
    id: 'prompt', title: 'Describe it', desc: 'A sentence about the product, audience and mood',
    art: <span className="flex w-[64%] flex-col gap-1.5"><Bar w="100%" /><Bar w="84%" /><Bar w="58%" /><span className="mt-1.5 flex gap-1"><span className="h-4 w-11 rounded-full bg-accent-100" /><span className="h-4 w-9 rounded-full bg-accent-100" /></span></span>,
  },
  {
    id: 'brand', title: 'Brand colour & logo', desc: 'A name, a colour and an optional logo',
    art: <span className="flex items-center gap-2.5"><span className="grid h-11 w-11 place-items-center rounded-[12px] bg-accent-600 text-[18px] font-bold text-white">N</span><span className="flex flex-col gap-1"><span className="h-3 w-14 rounded-[4px] bg-accent-600" /><span className="h-3 w-14 rounded-[4px] bg-accent-300" /><span className="h-3 w-14 rounded-[4px] bg-accent-100" /></span></span>,
  },
  {
    id: 'screenshot', title: 'Screenshot', desc: 'Colours read from an image of your product',
    art: <span className="relative grid h-[60%] w-[66%] grid-cols-[26%_1fr] overflow-hidden rounded-[7px] bg-white ring-1 ring-line dark:bg-slate-100"><span className="bg-slate-700" /><span className="flex flex-col gap-1.5 p-2"><Bar w="60%" /><span className="h-5 rounded-[4px] bg-slate-100 dark:bg-slate-200" /><span className="h-2.5 w-[40%] rounded-[3px] bg-orange-500" /></span><span className="absolute bottom-1.5 right-1.5 flex gap-0.5"><span className="h-3 w-3 rounded-full bg-slate-700 ring-2 ring-white dark:ring-slate-100" /><span className="h-3 w-3 rounded-full bg-orange-500 ring-2 ring-white dark:ring-slate-100" /></span></span>,
  },
  {
    id: 'template', title: 'Template', desc: 'A ready system for a kind of product',
    art: <span className="grid w-[68%] grid-cols-2 gap-1.5">{['border-t-emerald-700 bg-white dark:bg-slate-100', 'border-t-violet-600 bg-white dark:bg-slate-100', 'border-t-orange-700 bg-white dark:bg-slate-100', 'border-t-sky-400 bg-slate-800 dark:bg-canvas'].map((c) => <span key={c} className={cx('h-9 rounded-[6px] border-t-[6px] ring-1 ring-line', c)} />)}</span>,
  },
  {
    id: 'scratch', title: 'Blank', desc: 'Neutral defaults to shape yourself',
    art: <span className="h-14 w-14 rounded-[12px] border-[1.5px] border-dashed border-slate-300 dark:border-line-strong" />,
  },
]

const themeName = (ds: DesignSystem) => (ds.input.themePreference === 'dark' ? 'Dark first' : 'Light first')
const facts = (ds: DesignSystem) =>
  [STYLES.find((s) => s.id === ds.input.style)?.name, DENSITIES.find((d) => d.id === ds.input.density)?.name, themeName(ds), `edited ${formatRelative(ds.updatedAt)}`].filter(Boolean).join(' · ')

function Swatches({ ds }: { ds: DesignSystem }) {
  const scale = ds.colors.find((c) => c.role === 'primary')?.scale
  const shades = scale ? [scale['500'], scale['300'], scale['200'], scale['700']] : []
  return (
    <span aria-hidden className="grid h-10 w-10 shrink-0 grid-cols-2 gap-[3px] rounded-[10px] bg-slate-50 p-1.5 ring-1 ring-line">
      {shades.map((c, i) => <span key={i} className="rounded-[3px]" style={{ background: c }} />)}
    </span>
  )
}

/**
 * Setup, screen one: say what you have. Each starting point opens the tune screen with its source filled in;
 * changing an existing system is a separate door, so creating and replacing never share a button.
 */
export function StartView({ onStart, onTemplates, onEdit, onAllSystems }: { onStart: (s: StartKind) => void; onTemplates: () => void; onEdit: (id: string) => void; onAllSystems: () => void }) {
  const { systems, active } = useDesignSystem()
  const mine = systems
    .filter((s) => !s.meta?.archivedAt)
    .sort((a, b) => (a.id === active.id ? -1 : b.id === active.id ? 1 : b.updatedAt.localeCompare(a.updatedAt)))
  const shown = mine.slice(0, 4)

  return (
    <div className="flex flex-col">
      <PageHeader title="Start a design system" description="Pick what you have. Everything can be changed afterwards." />

      <ul aria-label="Starting points" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {OPTIONS.map((o) => (
          <li key={o.id} className="min-w-0">
            <button
              type="button"
              onClick={() => (o.id === 'template' ? onTemplates() : onStart(o.id))}
              className="group flex h-full w-full flex-row items-center gap-3 rounded-[14px] border border-line bg-surface p-2.5 text-left outline-none transition-[border-color,box-shadow] duration-150 hover:border-line-strong hover:shadow-card focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas sm:flex-col sm:items-stretch sm:gap-0"
            >
              <span aria-hidden className="grid h-16 w-20 shrink-0 place-items-center overflow-hidden rounded-[10px] bg-surface-2 [&>*]:scale-[0.55] sm:h-[150px] sm:w-auto sm:[&>*]:scale-100">{o.art}</span>
              <span className="flex min-w-0 flex-col sm:px-1.5 sm:pb-1.5 sm:pt-3">
                <span className="flex items-center gap-1.5 text-[14px] font-semibold text-ink">
                  {o.title}
                  <ArrowRight size={14} aria-hidden className="text-ink-4 opacity-0 motion-safe:transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                </span>
                <span className="text-[12.5px] leading-[1.45] text-ink-3">{o.desc}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      {shown.length > 0 && (
        <section aria-labelledby="start-mine" className="mt-10">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 id="start-mine" className="text-[13px] font-semibold text-ink-2">Or change one of yours</h2>
            {mine.length > shown.length && <Button variant="ghost" size="sm" onClick={onAllSystems}>All systems ({mine.length})</Button>}
          </div>
          <ul className="flex flex-col overflow-hidden rounded-card border border-line bg-surface">
            {shown.map((ds) => (
              <li key={ds.id} className="flex items-center gap-3 border-b border-line px-3.5 py-3 last:border-b-0 sm:px-4">
                <Swatches ds={ds} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-[13.5px] font-semibold text-ink">{ds.name}</span>
                    {ds.id === active.id && <span className="shrink-0 rounded-[6px] bg-accent-50 px-1.5 text-[11px] font-medium text-accent-700">Active</span>}
                  </span>
                  <span className="block truncate text-[12.5px] text-ink-3">{facts(ds)}</span>
                </span>
                <Button size="sm" icon={<Pencil size={13} aria-hidden />} onClick={() => onEdit(ds.id)} aria-label={`Change settings of ${ds.name}`}>
                  <span className="hidden sm:inline">Change settings</span><span className="sm:hidden">Change</span>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
