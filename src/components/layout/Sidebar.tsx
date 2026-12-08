import type { ReactNode } from 'react'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { routeHref } from '../../hooks/useHashRoute'
import { navItem, navTarget, type NavItem } from './navigation'
import { SETTINGS_ROUTES, WORKFLOW, WORKSPACE_ROUTES, stageOf, stepEntry, stepPages } from './workflow'
import { cx } from '../../utils/format'
import { useDesignSystem } from '../../store/designSystemStore'

/** Imported components waiting for review, shown on Build Components (or its step while that step is closed) */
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

/** The number disc that marks a step; filled for the step you are in */
const StepNumber = ({ n, on }: { n: number; on: boolean }) => (
  <span aria-hidden className={cx('tabular flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10.5px] font-semibold', on ? 'bg-accent-600 text-white' : 'bg-surface text-ink-3 ring-1 ring-line-strong')}>{n}</span>
)

/**
 * The build steps in order. The step you are in lists its pages under it, on a guide line, so pages never read as
 * steps. A step opens the page you last had open in it.
 */
function Steps({ route, labelled, onNavigate }: { route: RouteId; labelled: boolean; onNavigate: (id: RouteId) => void }) {
  const current = navTarget(route)
  const open = stageOf(route)
  const review = useReviewCount()
  return (
    <ol aria-label="Build steps" className={cx('flex flex-col', labelled ? 'gap-px' : 'items-center gap-1')}>
      {WORKFLOW.map((s, i) => {
        const on = i === open
        const pages = stepPages(i)
        const single = pages.length === 1
        const hasReview = s.id === 'components' && review > 0
        const name = `Step ${i + 1}: ${s.label}`
        return (
          <li key={s.id} className={labelled ? undefined : 'flex flex-col items-center gap-1'}>
            <Link
              to={stepEntry(i)}
              onNavigate={onNavigate}
              current={on ? (single ? 'page' : 'step') : undefined}
              label={labelled ? (hasReview && !on ? `${name}, ${review} to review` : undefined) : `${name}${hasReview ? `, ${review} to review` : ''}`}
              className={cx(
                'flex h-8 items-center gap-2.5 rounded-control text-[13px] transition-colors',
                labelled ? 'px-2' : 'w-9 justify-center',
                on ? 'font-semibold text-ink' : 'text-ink-2 hover:bg-slate-200/50 hover:text-ink',
                on && single && labelled && 'bg-accent-50',
              )}
            >
              <StepNumber n={i + 1} on={on} />
              {labelled ? (
                <>
                  <span className="min-w-0 flex-1 truncate"><span className="sr-only">Step {i + 1}: </span>{s.label}</span>
                  {hasReview && !on ? <CountBadge n={review} /> : !on && !single && <span aria-hidden className="text-[11px] tabular text-ink-4">{pages.length}</span>}
                </>
              ) : (
                <>
                  <Tip>{s.label}{hasReview ? ` · ${review} to review` : ''}</Tip>
                  {hasReview && <span aria-hidden className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-canvas" />}
                </>
              )}
            </Link>
            {on && !single && (
              labelled ? (
                <ul aria-label={`${s.label} pages`} className="relative mb-1.5 mt-px flex flex-col gap-px before:pointer-events-none before:absolute before:bottom-1 before:left-[17px] before:top-1 before:z-10 before:w-px before:bg-line-strong">
                  {pages.map((p) => (
                    <PageLink key={p.id} item={p} current={p.id === current} badge={p.id === 'components' ? review : 0} onNavigate={onNavigate} />
                  ))}
                </ul>
              ) : (
                // Icon mode: the step's pages as icons on a tinted strip under the number, smaller than the steps
                <ul aria-label={`${s.label} pages`} className="mb-1 flex flex-col items-center gap-0.5 rounded-[10px] bg-slate-200/40 p-0.5">
                  {pages.map((p) => {
                    const Icon = p.icon
                    const here = p.id === current
                    return (
                      <li key={p.id}>
                        <Link to={p.id} onNavigate={onNavigate} current={here ? 'page' : undefined} label={p.label} className={cx('flex h-7 w-8 items-center justify-center rounded-[7px] transition-colors', here ? 'bg-surface text-accent-600 shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-black/[0.06]' : 'text-ink-3 hover:bg-slate-200/60 hover:text-ink-2')}>
                          <Icon size={15} strokeWidth={1.75} aria-hidden />
                          <Tip>{p.label}</Tip>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              )
            )}
          </li>
        )
      })}
    </ol>
  )
}

function PageLink({ item, current, badge, onNavigate }: { item: NavItem; current: boolean; badge: number; onNavigate: (id: RouteId) => void }) {
  return (
    <>
      {item.section && <li role="presentation" className="pb-0.5 pl-[30px] pt-2.5 text-[11px] font-medium text-ink-3">{item.section}</li>}
      <li className="relative">
        {/* The open page marks the guide line */}
        {current && <span aria-hidden className="pointer-events-none absolute left-[16px] top-1/2 z-20 h-4 w-[3px] -translate-y-1/2 rounded-full bg-accent-600" />}
        <Link
          to={item.id}
          onNavigate={onNavigate}
          current={current ? 'page' : undefined}
          label={badge ? `${item.label}, ${badge} to review` : undefined}
          className={cx('flex h-[30px] items-center gap-2 rounded-control pl-[30px] pr-2.5 text-[12.5px] transition-colors', current ? 'bg-accent-50 font-medium text-accent-800' : 'text-ink-2 hover:bg-slate-200/50 hover:text-ink')}
        >
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          {badge > 0 && <CountBadge n={badge} />}
        </Link>
      </li>
    </>
  )
}

const GroupLabel = ({ children, aside }: { children: ReactNode; aside?: ReactNode }) => (
  <p className="flex items-baseline justify-between px-2.5 pb-1 pt-4 text-[11px] font-semibold text-ink-3 first:pt-0">
    {children}
    {aside && <span className="font-normal text-ink-4">{aside}</span>}
  </p>
)

/** Workspace pages, then the seven build steps. Shared by the sidebar and the mobile drawer. */
function StudioNav({ route, onNavigate, labelled }: { route: RouteId; onNavigate: (id: RouteId) => void; labelled: boolean }) {
  const current = navTarget(route)
  return (
    <>
      {labelled && <GroupLabel>Workspace</GroupLabel>}
      <ul aria-label="Workspace" className={cx('flex flex-col gap-px', !labelled && 'items-center gap-1')}>
        {WORKSPACE_ROUTES.map((id) => <li key={id}><IconLink item={navItem(id)} current={current === id} labelled={labelled} onNavigate={onNavigate} /></li>)}
      </ul>
      {labelled ? <GroupLabel aside={`${WORKFLOW.length} steps`}>Build</GroupLabel> : <span aria-hidden className="mx-auto my-3 block h-px w-7 bg-line" />}
      <Steps route={route} labelled={labelled} onNavigate={onNavigate} />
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

/** The workspace pages and build steps, with settings at the foot. The toggle at the bottom hides the names. */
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
