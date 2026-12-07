import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { routeHref } from '../../hooks/useHashRoute'
import { NAV_GROUPS, areaOf, navTarget, type NavGroup, type NavItem } from './navigation'
import { cx } from '../../utils/format'
import { useDesignSystem } from '../../store/designSystemStore'

/** Imported components waiting for review, shown on the Components library item */
function useBadge(item: NavItem): number {
  const { active } = useDesignSystem()
  return item.id === 'components' ? (active.components ?? []).filter((c) => c.status === 'review').length : 0
}

function RailLink({ item, active, labelled, onNavigate, sub, noBadge, inArea }: {
  item: NavItem
  active: boolean
  labelled: boolean
  onNavigate: (id: RouteId) => void
  /** A page under the open area: indented, no icon */
  sub?: boolean
  noBadge?: boolean
  /** An area row whose page is open below it: emphasised, without the chip the page itself carries */
  inArea?: boolean
}) {
  const Icon = item.icon
  const count = useBadge(item)
  const badge = noBadge ? 0 : count
  const badgeText = badge ? `${badge} to review` : ''
  return (
    <a
      href={routeHref(item.id)}
      onClick={(e) => { e.preventDefault(); onNavigate(item.id) }}
      aria-current={active ? 'page' : undefined}
      aria-label={labelled ? (badge ? `${item.label}, ${badgeText}` : undefined) : badge ? `${item.label}, ${badgeText}` : item.label}
      className={cx(
        'group/link relative flex items-center gap-2.5 rounded-control outline-none transition-colors',
        'focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
        sub ? 'h-8 pl-9 pr-2.5 text-[13px]' : 'h-9 text-[13.5px] font-medium',
        !sub && (labelled ? 'px-2.5' : 'w-9 justify-center'),
        active ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(0_0_0/0.05)] ring-1 ring-black/[0.07]' : inArea ? 'text-ink hover:bg-slate-200/50' : 'text-ink-2 hover:bg-slate-200/50 hover:text-ink',
        sub && active && 'font-medium',
      )}
    >
      {!sub && <Icon size={17} strokeWidth={1.75} aria-hidden className={cx('shrink-0', active || inArea ? 'text-accent-600' : 'text-ink-3 group-hover/link:text-ink-2')} />}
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

/** The area row: its own icon and name, opening the area's first page */
const areaItem = (g: NavGroup): NavItem => ({ ...g.items[0], label: g.label, icon: g.icon })

/**
 * Every Studio area as one list. The open area lists its pages under it; areas with a
 * single page are that page. Shared by the sidebar and the mobile drawer.
 */
function StudioNav({ route, onNavigate, labelled }: { route: RouteId; onNavigate: (id: RouteId) => void; labelled: boolean }) {
  const current = navTarget(route)
  const open = areaOf(route)
  return (
    <ul className={cx('flex flex-col gap-0.5', !labelled && 'items-center gap-1')}>
      {NAV_GROUPS.map((g) => {
        const isOpen = g.id === open.id
        const single = g.items.length === 1
        return (
          <li key={g.id} className={labelled ? 'w-full' : 'flex flex-col items-center gap-1'}>
            <RailLink item={areaItem(g)} active={single && isOpen && g.items[0].id === current} inArea={isOpen && !single} noBadge={isOpen && !single} labelled={labelled} onNavigate={onNavigate} />
            {isOpen && !single && (
              labelled ? (
                <ul aria-label={`${g.label} pages`} className="mb-2 mt-0.5 flex flex-col gap-px">
                  {g.items.map((item) => (
                    <SubItem key={item.id} item={item} active={item.id === current} onNavigate={onNavigate} />
                  ))}
                </ul>
              ) : (
                <ul aria-label={`${g.label} pages`} className="mb-1 flex flex-col items-center gap-1 rounded-[10px] bg-slate-200/40 p-0.5">
                  {g.items.map((item) => <li key={item.id}><RailLink item={item} active={item.id === current} labelled={false} onNavigate={onNavigate} /></li>)}
                </ul>
              )
            )}
          </li>
        )
      })}
    </ul>
  )
}

function SubItem({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate: (id: RouteId) => void }) {
  return (
    <>
      {item.section && <li role="presentation" className="pb-1 pl-9 pt-3 text-[11.5px] font-medium text-ink-3">{item.section}</li>}
      <li><RailLink item={item} active={active} sub labelled onNavigate={onNavigate} /></li>
    </>
  )
}

/** The Studio areas, with the open area's pages. The toggle at the bottom hides the names. */
export function Sidebar({ route, onNavigate, expanded, onToggle }: {
  route: RouteId
  onNavigate: (id: RouteId) => void
  expanded: boolean
  onToggle: () => void
}) {
  const toggleLabel = expanded ? 'Hide page names' : 'Show page names'
  return (
    <div className={cx('flex h-full shrink-0 flex-col border-r border-line motion-safe:transition-[width] motion-safe:duration-200', expanded ? 'w-[240px]' : 'w-[60px]')}>
      {/* Icon mode cannot scroll: a scroll container would clip the tooltips that sit outside the rail */}
      <nav aria-label="Design System Studio" className={cx('min-h-0 flex-1 pb-4 pt-4', expanded ? 'scrollbar-thin overflow-y-auto px-3' : 'px-2')}>
        <StudioNav route={route} onNavigate={onNavigate} labelled={expanded} />
      </nav>
      <div className={cx('shrink-0 border-t border-line py-2', expanded ? 'px-3' : 'flex justify-center px-2')}>
        <button
          type="button"
          onClick={onToggle}
          aria-label={toggleLabel}
          aria-expanded={expanded}
          title={toggleLabel}
          className={cx('flex h-8 items-center gap-2.5 rounded-control text-[12.5px] text-ink-3 outline-none hover:bg-slate-200/60 hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-500', expanded ? 'w-full px-2.5' : 'w-9 justify-center')}
        >
          {expanded ? <PanelLeftClose size={16} strokeWidth={1.75} aria-hidden /> : <PanelLeftOpen size={16} strokeWidth={1.75} aria-hidden />}
          {expanded && <span>Collapse</span>}
        </button>
      </div>
    </div>
  )
}

/** The same list for the mobile drawer */
export function NavDrawerContent({ route, onNavigate }: { route: RouteId; onNavigate: (id: RouteId) => void }) {
  return (
    <nav aria-label="Design System Studio" className="scrollbar-thin h-full overflow-y-auto px-3 pb-6 pt-16">
      <StudioNav route={route} onNavigate={onNavigate} labelled />
    </nav>
  )
}
