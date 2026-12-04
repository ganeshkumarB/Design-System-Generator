import { useState } from 'react'
import { ChevronDown, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { routeHref } from '../../hooks/useHashRoute'
import { NAV_GROUPS, areaOf, navTarget, type NavGroup, type NavItem } from './navigation'
import { cx } from '../../utils/format'
import { readJson, writeJson } from '../../workspace/storage'
import { useDesignSystem } from '../../store/designSystemStore'

const GROUPS_KEY = 'dsg.nav.areas'

/** Imported components waiting for review, shown on the Components library item */
function useBadge(item: NavItem): number {
  const { active } = useDesignSystem()
  return item.id === 'components' ? (active.components ?? []).filter((c) => c.status === 'review').length : 0
}

function RailLink({ item, active, labelled, onNavigate }: { item: NavItem; active: boolean; labelled: boolean; onNavigate: (id: RouteId) => void }) {
  const Icon = item.icon
  const badge = useBadge(item)
  const badgeText = badge ? `${badge} to review` : ''
  return (
    <a
      href={routeHref(item.id)}
      onClick={(e) => { e.preventDefault(); onNavigate(item.id) }}
      aria-current={active ? 'page' : undefined}
      aria-label={labelled ? (badge ? `${item.label}, ${badgeText}` : undefined) : badge ? `${item.label}, ${badgeText}` : item.label}
      className={cx(
        'group/link relative flex h-8 items-center gap-2.5 rounded-control text-[13px] font-medium outline-none transition-colors',
        'focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
        labelled ? 'px-2.5' : 'h-9 w-9 justify-center',
        active ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(0_0_0/0.05)] ring-1 ring-black/[0.07]' : 'text-ink-2 hover:bg-slate-200/50 hover:text-ink',
      )}
    >
      <Icon size={16} strokeWidth={1.75} aria-hidden className={cx('shrink-0', active ? 'text-accent-600' : 'text-ink-3 group-hover/link:text-ink-2')} />
      {labelled ? (
        <>
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          {badge > 0 && <span aria-hidden className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-900 tabular">{badge}</span>}
        </>
      ) : (
        // Visible on hover and on keyboard focus, unlike a title attribute
        <span role="presentation" className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 hidden -translate-y-1/2 whitespace-nowrap rounded-[8px] bg-ink px-2.5 py-1.5 text-[12px] font-medium text-white shadow-pop group-hover/link:block group-focus-visible/link:block">
          {item.label}{badge ? ` · ${badgeText}` : ''}
        </span>
      )}
      {!labelled && badge > 0 && <span aria-hidden className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-canvas" />}
    </a>
  )
}

function SectionLabel({ children, labelled }: { children: string; labelled: boolean }) {
  return labelled
    ? <li role="presentation" className="px-2.5 pb-1.5 pt-5 text-[11.5px] font-medium text-ink-3">{children}</li>
    : <li role="presentation" aria-hidden className="mx-auto my-2.5 h-px w-5 bg-line-strong" />
}

/** Pages of the current area. The area names the rail; the toggle beside it hides page names. */
export function Sidebar({ route, onNavigate, expanded, onToggle }: {
  route: RouteId
  onNavigate: (id: RouteId) => void
  expanded: boolean
  onToggle: () => void
}) {
  const area = areaOf(route)
  const current = navTarget(route)
  const AreaIcon = area.icon
  const toggleLabel = expanded ? 'Hide page names' : 'Show page names'
  return (
    <div className={cx('flex h-full shrink-0 flex-col border-r border-line motion-safe:transition-[width] motion-safe:duration-200', expanded ? 'w-[240px]' : 'w-[60px]')}>
      <div className={cx('flex h-14 shrink-0 items-center', expanded ? 'gap-2.5 pl-5 pr-3' : 'justify-center')}>
        {expanded && (
          <>
            <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-surface text-ink-2 ring-1 ring-line-strong"><AreaIcon size={14} strokeWidth={1.75} /></span>
            <p className="min-w-0 flex-1 truncate text-[13.5px] font-semibold tracking-[-0.005em] text-ink">{area.label}</p>
          </>
        )}
        <button
          type="button"
          onClick={onToggle}
          aria-label={toggleLabel}
          aria-expanded={expanded}
          title={toggleLabel}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] text-ink-3 outline-none hover:bg-slate-200/60 hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-500"
        >
          {expanded ? <PanelLeftClose size={16} strokeWidth={1.75} aria-hidden /> : <PanelLeftOpen size={16} strokeWidth={1.75} aria-hidden />}
        </button>
      </div>
      {/* Icon mode cannot scroll: a scroll container would clip the tooltips that sit outside the rail */}
      <nav aria-label={`${area.label} pages`} className={cx('min-h-0 flex-1 pb-4', expanded ? 'scrollbar-thin overflow-y-auto px-3' : 'px-2')}>
        <ul className={cx('flex flex-col gap-px', !expanded && 'items-center gap-1')}>
          {area.items.map((item) => (
            <RailItem key={item.id} item={item} active={item.id === current} labelled={expanded} onNavigate={onNavigate} />
          ))}
        </ul>
      </nav>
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
                className={cx('flex h-10 w-full items-center gap-2.5 rounded-control px-3 text-left text-[13.5px] font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent-500', g.id !== area.id && 'hover:bg-slate-100')}
              >
                <AreaIcon size={16} strokeWidth={1.75} aria-hidden className={g.id === area.id ? 'text-accent-600' : 'text-ink-3'} />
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
