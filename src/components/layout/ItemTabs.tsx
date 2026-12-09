import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { routeHref } from '../../hooks/useHashRoute'
import { cx } from '../../utils/format'
import { navTarget } from './navigation'
import { itemOf, stepFrom, stepLabel, type SidebarTab } from './workflow'

/** Link styles matching the shared Button variants, since these navigate and must be links */
const link = {
  base: 'inline-flex shrink-0 items-center whitespace-nowrap font-medium transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
  primary: 'h-9 gap-2 rounded-control bg-ink px-3.5 text-[13px] text-on-ink hover:bg-ink-hover active:bg-ink-active',
  secondary: 'h-8 gap-1.5 rounded-control border border-line-strong bg-surface px-3 text-[13px] text-ink shadow-xs hover:bg-surface-2',
  ghost: 'h-9 gap-2 rounded-control px-2.5 text-[13px] text-ink-2 hover:bg-slate-100 hover:text-ink',
}

function StepLink({ tab, dir, onNavigate, variant }: { tab: SidebarTab; dir: 1 | -1; onNavigate: (id: RouteId) => void; variant: 'primary' | 'secondary' | 'ghost' }) {
  return (
    <a
      href={routeHref(tab.route)}
      onClick={(e) => { e.preventDefault(); onNavigate(tab.route) }}
      className={cx(link.base, link[variant])}
    >
      {dir === -1 && <ArrowLeft size={15} aria-hidden />}
      <span><span className="opacity-70">{dir === 1 ? 'Next: ' : 'Back: '}</span>{stepLabel(tab)}</span>
      {dir === 1 && <ArrowRight size={15} aria-hidden />}
    </a>
  )
}

/**
 * The top of every Refine and Ship page: the item's pages as tabs (Colours · Themes, Choose · Style ·
 * Playground, Accessibility · Audit) and, on the right, the next page, so the way forward is visible
 * without scrolling. The tabs are links between pages, so they are a nav with aria-current, not an
 * ARIA tablist; Tab moves through them like any links.
 */
export function ItemTabs({ route, onNavigate }: { route: RouteId; onNavigate: (id: RouteId) => void }) {
  const item = itemOf(route)
  if (!item) return null
  const current = navTarget(route)
  const next = stepFrom(route, 1)
  const tabs = item.tabs.length > 1
  if (!tabs && !next) return null
  return (
    <div className={cx('-mt-2 mb-6 flex items-center justify-between gap-4 sm:-mt-3', tabs && 'border-b border-line')}>
      {tabs ? (
        <nav aria-label={`${item.label} pages`} className="scrollbar-none flex min-w-0 gap-1 self-end overflow-x-auto">
          {item.tabs.map((t) => {
            const on = t.route === current
            return (
              <a
                key={t.route}
                href={routeHref(t.route)}
                onClick={(e) => { e.preventDefault(); onNavigate(t.route) }}
                aria-current={on ? 'page' : undefined}
                className={cx(
                  '-mb-px inline-flex items-center whitespace-nowrap rounded-t-[6px] border-b-2 px-2.5 py-2 text-[13px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-500',
                  on ? 'border-ink text-ink' : 'border-transparent text-ink-3 hover:border-line-strong hover:text-ink',
                )}
              >
                {t.label}
              </a>
            )
          })}
        </nav>
      ) : <span />}
      {next && (
        <div className={cx('hidden sm:block', tabs && 'pb-1.5')}>
          <StepLink tab={next} dir={1} onNavigate={onNavigate} variant="secondary" />
        </div>
      )}
    </div>
  )
}

/** The foot of every Refine and Ship page: where the user came from and where to go next. */
export function StepPager({ route, onNavigate }: { route: RouteId; onNavigate: (id: RouteId) => void }) {
  if (!itemOf(route)) return null
  const back = stepFrom(route, -1)
  const next = stepFrom(route, 1)
  if (!back && !next) return null
  return (
    <nav aria-label="Back and next" className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
      {back ? <StepLink tab={back} dir={-1} onNavigate={onNavigate} variant="ghost" /> : <span />}
      {next && <StepLink tab={next} dir={1} onNavigate={onNavigate} variant="primary" />}
    </nav>
  )
}
