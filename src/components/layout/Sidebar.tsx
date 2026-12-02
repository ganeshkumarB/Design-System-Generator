import { useState } from 'react'
import { ChevronDown, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { routeHref } from '../../hooks/useHashRoute'
import { NAV_GROUPS, areaOf, navTarget, type NavGroup, type NavItem } from './navigation'
import { cx } from '../../utils/format'
import { readJson, writeJson } from '../../workspace/storage'

const GROUPS_KEY = 'dsg.nav.areas'

function RailLink({ item, active, labelled, onNavigate }: { item: NavItem; active: boolean; labelled: boolean; onNavigate: (id: RouteId) => void }) {
  const Icon = item.icon
  return (
    <a
      href={routeHref(item.id)}
      onClick={(e) => { e.preventDefault(); onNavigate(item.id) }}
      aria-current={active ? 'page' : undefined}
      aria-label={labelled ? undefined : item.label}
      className={cx(
        'group/link relative flex h-10 items-center gap-2.5 rounded-[12px] text-[13px] font-medium outline-none transition-colors',
        'focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
        labelled ? 'px-3' : 'w-10 justify-center',
        active ? 'bg-accent-100 text-accent-800' : 'text-ink-2 hover:bg-white hover:text-ink hover:shadow-xs',
      )}
    >
      <Icon size={18} strokeWidth={1.75} aria-hidden className={cx('shrink-0', active ? 'text-accent-700' : 'text-ink-3 group-hover/link:text-ink')} />
      {labelled ? (
        <span className="truncate">{item.label}</span>
      ) : (
        // Visible on hover and on keyboard focus, unlike a title attribute
        <span role="presentation" className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 hidden -translate-y-1/2 whitespace-nowrap rounded-[8px] bg-ink px-2.5 py-1.5 text-[12px] font-medium text-white shadow-pop group-hover/link:block group-focus-visible/link:block">
          {item.label}
        </span>
      )}
    </a>
  )
}

function SectionLabel({ children, labelled }: { children: string; labelled: boolean }) {
  return labelled
    ? <li role="presentation" className="px-3 pb-1 pt-4 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-ink-3">{children}</li>
    : <li role="presentation" aria-hidden className="mx-auto my-2 h-px w-6 bg-line-strong" />
}

/** Pages of the current area. Icons only by default, like a tool rail; the toggle at the bottom shows labels. */
export function Sidebar({ route, onNavigate, expanded, onToggle }: {
  route: RouteId
  onNavigate: (id: RouteId) => void
  expanded: boolean
  onToggle: () => void
}) {
  const area = areaOf(route)
  const current = navTarget(route)
  return (
    <div className={cx('flex h-full shrink-0 flex-col pb-3 pl-3 pr-2 pt-1 transition-[width] duration-200', expanded ? 'w-[224px]' : 'w-[68px]')}>
      {/* Icon mode cannot scroll: a scroll container would clip the tooltips that sit outside the rail */}
      <nav aria-label={`${area.label} pages`} className={cx('min-h-0 flex-1', expanded && 'scrollbar-thin overflow-y-auto')}>
        {expanded && <p className="px-3 pb-2 pt-1 text-[12px] font-semibold text-ink">{area.label}</p>}
        <ul className={cx('flex flex-col gap-1', !expanded && 'items-center')}>
          {area.items.map((item) => (
            <RailItem key={item.id} item={item} active={item.id === current} labelled={expanded} onNavigate={onNavigate} />
          ))}
        </ul>
      </nav>
      <div className={cx('shrink-0 pt-2', !expanded && 'flex justify-center')}>
        <button
          type="button"
          onClick={onToggle}
          aria-label={expanded ? 'Hide page names' : 'Show page names'}
          aria-expanded={expanded}
          className={cx('flex h-10 items-center gap-2.5 rounded-[12px] text-[12.5px] text-ink-3 outline-none hover:bg-white hover:text-ink hover:shadow-xs focus-visible:ring-2 focus-visible:ring-accent-500', expanded ? 'w-full px-3' : 'w-10 justify-center')}
        >
          {expanded ? <PanelLeftClose size={17} aria-hidden /> : <PanelLeftOpen size={17} aria-hidden />}
          {expanded && <span>Hide page names</span>}
        </button>
      </div>
    </div>
  )
}

function RailItem(props: { item: NavItem; active: boolean; labelled: boolean; onNavigate: (id: RouteId) => void }) {
  return (
    <>
      {props.item.section && <SectionLabel labelled={props.labelled}>{props.item.section}</SectionLabel>}
      <li className={props.labelled ? 'w-full' : undefined}><RailLink {...props} /></li>
    </>
  )
}

/** Every area and page, for the mobile drawer. The current area is open; others open on request. */
export function NavDrawerContent({ route, onNavigate }: { route: RouteId; onNavigate: (id: RouteId) => void }) {
  const area = areaOf(route)
  const current = navTarget(route)
  const [open, setOpen] = useState<Record<string, boolean>>(() => readJson<Record<string, boolean>>(GROUPS_KEY, {}))
  const isOpen = (g: NavGroup) => g.id === area.id || !!open[g.id]
  const toggle = (g: NavGroup) => { const next = { ...open, [g.id]: !isOpen(g) }; setOpen(next); writeJson(GROUPS_KEY, next) }
  return (
    <nav aria-label="All pages" className="scrollbar-thin h-full overflow-y-auto px-3 pb-6 pt-16">
      {NAV_GROUPS.map((g) => {
        const expanded = isOpen(g)
        const AreaIcon = g.icon
        return (
          <div key={g.id} className="mb-1">
            <h2>
              <button
                type="button"
                onClick={() => toggle(g)}
                aria-expanded={expanded}
                aria-controls={`drawer-${g.id}`}
                disabled={g.id === area.id}
                className={cx('flex h-10 w-full items-center gap-2.5 rounded-[12px] px-3 text-left text-[13.5px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-accent-500', g.id === area.id ? 'text-accent-800' : 'text-ink hover:bg-slate-100')}
              >
                <AreaIcon size={17} aria-hidden className={g.id === area.id ? 'text-accent-700' : 'text-ink-3'} />
                <span className="flex-1">{g.label}</span>
                {g.id !== area.id && <ChevronDown size={15} aria-hidden className={cx('text-ink-3 transition-transform', !expanded && '-rotate-90')} />}
              </button>
            </h2>
            <ul id={`drawer-${g.id}`} hidden={!expanded} className="mb-2 ml-4 flex flex-col gap-0.5 border-l border-line pl-2">
              {g.items.map((item) => <RailItem key={item.id} item={item} active={item.id === current} labelled onNavigate={onNavigate} />)}
            </ul>
          </div>
        )
      })}
    </nav>
  )
}
