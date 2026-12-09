import { Fragment, type ReactNode } from 'react'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { routeHref } from '../../hooks/useHashRoute'
import { navItem, navTarget, type NavItem } from './navigation'
import { MODES, SETTINGS_ROUTES, WORKSPACE_ROUTES, itemEntry, itemOf, type SidebarItem } from './workflow'
import { systemStats } from '../../engine/systemStats'
import { cx } from '../../utils/format'
import { useDesignSystem } from '../../store/designSystemStore'

/** Imported components waiting for review, shown on the Components item */
function useReviewCount(): number {
  const { active } = useDesignSystem()
  return (active.components ?? []).filter((c) => c.status === 'review').length
}

const ring = 'outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas'

/** Name shown beside an icon-only control on hover and keyboard focus, unlike a title attribute */
function Tip({ children }: { children: ReactNode }) {
  return (
    <span role="presentation" className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 hidden -translate-y-1/2 whitespace-nowrap rounded-[8px] bg-ink px-2.5 py-1.5 text-[12px] font-medium text-on-ink shadow-pop group-hover/link:block group-focus-visible/link:block">
      {children}
    </span>
  )
}

function Link({ to, onNavigate, current, label, className, children }: { to: RouteId; onNavigate: (id: RouteId) => void; current?: 'page' | 'step'; label?: string; className?: string; children: ReactNode }) {
  return (
    <a href={routeHref(to)} onClick={(e) => { e.preventDefault(); onNavigate(to) }} aria-current={current} aria-label={label} className={cx('group/link relative', ring, className)}>
      {children}
    </a>
  )
}

const CountBadge = ({ n }: { n: number }) => (
  <span aria-hidden className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-900 tabular">{n}</span>
)

/** A page with its own icon: the workspace pages and settings */
function IconLink({ item, current, labelled, onNavigate }: { item: NavItem; current: boolean; labelled: boolean; onNavigate: (id: RouteId) => void }) {
  const Icon = item.icon
  return (
    <Link
      to={item.id}
      onNavigate={onNavigate}
      current={current ? 'page' : undefined}
      label={labelled ? undefined : item.label}
      className={cx(
        'flex h-8 items-center gap-2.5 rounded-control text-[13px] transition-colors',
        labelled ? 'px-2.5' : 'w-9 justify-center',
        current ? 'bg-accent-50 font-medium text-accent-800' : 'text-ink-2 hover:bg-slate-200/50 hover:text-ink',
      )}
    >
      <Icon size={16} strokeWidth={1.75} aria-hidden className={cx('shrink-0', current ? 'text-accent-600 dark:text-accent-500' : 'text-ink-3 group-hover/link:text-ink-2')} />
      {labelled ? <span className="min-w-0 flex-1 truncate">{item.label}</span> : <Tip>{item.label}</Tip>}
    </Link>
  )
}

/**
 * One sidebar item: an icon and a name, with a count when something needs attention. An item that owns
 * several pages opens the one last visited; its pages show as tabs on the page, not here.
 */
function ItemLink({ item, current, count, countLabel, labelled, onNavigate }: { item: SidebarItem; current: boolean; count: number; countLabel: string; labelled: boolean; onNavigate: (id: RouteId) => void }) {
  const Icon = item.icon
  const name = count > 0 ? `${item.label}, ${count} ${countLabel}` : item.label
  return (
    <Link
      to={itemEntry(item)}
      onNavigate={onNavigate}
      current={current ? 'page' : undefined}
      label={labelled ? (count > 0 ? name : undefined) : name}
      className={cx(
        'flex h-8 items-center gap-2.5 rounded-control text-[13px] transition-colors',
        labelled ? 'px-2.5' : 'w-9 justify-center',
        current ? 'bg-accent-50 font-medium text-accent-800' : 'text-ink-2 hover:bg-slate-200/50 hover:text-ink',
      )}
    >
      <Icon size={16} strokeWidth={1.75} aria-hidden className={cx('shrink-0', current ? 'text-accent-600 dark:text-accent-500' : 'text-ink-3 group-hover/link:text-ink-2')} />
      {labelled ? (
        <>
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          {count > 0 && <CountBadge n={count} />}
        </>
      ) : (
        <>
          <Tip>{item.label}{count > 0 ? ` · ${count} ${countLabel}` : ''}</Tip>
          {count > 0 && <span aria-hidden className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-canvas" />}
        </>
      )}
    </Link>
  )
}

/** Refine and Ship: ten flat items, exactly one current at a time */
function Modes({ route, labelled, onNavigate }: { route: RouteId; labelled: boolean; onNavigate: (id: RouteId) => void }) {
  const { active } = useDesignSystem()
  const here = itemOf(route)
  const review = useReviewCount()
  const issues = systemStats(active).issues
  return (
    <>
      {MODES.map((m) => (
        <Fragment key={m.id}>
          {labelled ? <GroupLabel>{m.label}</GroupLabel> : <span aria-hidden className="mx-auto my-3 block h-px w-7 bg-line" />}
          <ul aria-label={m.label} className={cx('flex flex-col gap-px', !labelled && 'items-center gap-1')}>
            {m.items.map((item) => {
              const isIssues = item.issues && issues > 0
              const count = isIssues ? issues : item.id === 'components' ? review : 0
              return (
                <li key={item.id}>
                  <ItemLink item={item} current={item === here} count={count} countLabel={isIssues ? (issues === 1 ? 'issue' : 'issues') : 'to review'} labelled={labelled} onNavigate={onNavigate} />
                </li>
              )
            })}
          </ul>
        </Fragment>
      ))}
    </>
  )
}

const GroupLabel = ({ children, aside }: { children: ReactNode; aside?: ReactNode }) => (
  <p className="flex items-baseline justify-between px-2.5 pb-1 pt-4 text-[11px] font-semibold text-ink-3 first:pt-0">
    {children}
    {aside && <span className="font-normal text-ink-4">{aside}</span>}
  </p>
)

/** Home, then Refine and Ship. Shared by the sidebar and the mobile drawer. */
function StudioNav({ route, onNavigate, labelled }: { route: RouteId; onNavigate: (id: RouteId) => void; labelled: boolean }) {
  const current = navTarget(route)
  return (
    <>
      <ul aria-label="Workspace" className={cx('flex flex-col gap-px', !labelled && 'items-center gap-1')}>
        {WORKSPACE_ROUTES.map((id) => <li key={id}><IconLink item={navItem(id)} current={current === id} labelled={labelled} onNavigate={onNavigate} /></li>)}
      </ul>
      <Modes route={route} labelled={labelled} onNavigate={onNavigate} />
    </>
  )
}

function SettingsLinks({ route, onNavigate, labelled }: { route: RouteId; onNavigate: (id: RouteId) => void; labelled: boolean }) {
  const current = navTarget(route)
  return (
    <ul aria-label="Settings" className={cx('flex flex-col gap-px', !labelled && 'items-center gap-1')}>
      {SETTINGS_ROUTES.map((id) => <li key={id}><IconLink item={navItem(id)} current={current === id} labelled={labelled} onNavigate={onNavigate} /></li>)}
    </ul>
  )
}

/** Home, Refine and Ship, with settings at the foot. The toggle at the bottom hides the names. */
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
      <nav aria-label="Design System Studio" className={cx('flex min-h-0 flex-1 flex-col', expanded ? 'scrollbar-thin overflow-y-auto px-3 pb-4 pt-4' : 'px-2 pb-4 pt-4')}>
        <StudioNav route={route} onNavigate={onNavigate} labelled={expanded} />
      </nav>
      <div className={cx('flex shrink-0 flex-col gap-px border-t border-line py-2', expanded ? 'px-3' : 'items-center gap-1 px-2')}>
        <SettingsLinks route={route} onNavigate={onNavigate} labelled={expanded} />
        <button
          type="button"
          onClick={onToggle}
          aria-label={toggleLabel}
          aria-expanded={expanded}
          title={toggleLabel}
          className={cx('flex h-8 items-center gap-2.5 rounded-control text-[13px] text-ink-3 outline-none hover:bg-slate-200/60 hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-500', expanded ? 'w-full px-2.5' : 'w-9 justify-center')}
        >
          {expanded ? <PanelLeftClose size={16} strokeWidth={1.75} aria-hidden /> : <PanelLeftOpen size={16} strokeWidth={1.75} aria-hidden />}
          {expanded && <span>Collapse</span>}
        </button>
      </div>
    </div>
  )
}

/** The same nav for the mobile drawer, with settings at the end */
export function NavDrawerContent({ route, onNavigate }: { route: RouteId; onNavigate: (id: RouteId) => void }) {
  return (
    <nav aria-label="Design System Studio" className="scrollbar-thin h-full overflow-y-auto px-3 pb-6 pt-16">
      <StudioNav route={route} onNavigate={onNavigate} labelled />
      <GroupLabel>Settings</GroupLabel>
      <SettingsLinks route={route} onNavigate={onNavigate} labelled />
    </nav>
  )
}
