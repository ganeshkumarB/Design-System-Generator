import type { RouteId } from '../../hooks/useHashRoute'
import { routeHref } from '../../hooks/useHashRoute'
import { cx } from '../../utils/format'
import { WORKFLOW, stageOf } from './workflow'

export function WorkflowStepper({ route, onNavigate }: { route: RouteId; onNavigate: (id: RouteId) => void }) {
  const current = stageOf(route)
  if (current < 0) return null
  return (
    <nav aria-label="Design system workflow" className="scrollbar-none -mx-1 mb-8 overflow-x-auto border-b border-line px-1 pb-3">
      <ol className="flex min-w-max items-center gap-1">
        {WORKFLOW.map((s, i) => {
          const on = i === current
          return (
            <li key={s.id} className="flex items-center gap-1">
              {i > 0 && <span aria-hidden className="h-px w-3 shrink-0 bg-line-strong xl:w-4" />}
              <a
                href={routeHref(s.routes[0])}
                onClick={(e) => { e.preventDefault(); onNavigate(s.routes[0]) }}
                aria-current={on ? 'step' : undefined}
                title={on ? undefined : s.label}
                className={cx(
                  'flex h-8 items-center gap-2 rounded-control px-2 text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent-500',
                  on ? 'font-semibold text-ink' : 'text-ink-3 hover:bg-slate-100 hover:text-ink',
                )}
              >
                <span aria-hidden className={cx('tabular flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold', on ? 'bg-accent-600 text-white' : 'border border-line-strong text-ink-3')}>{i + 1}</span>
                <span className={on ? undefined : 'hidden xl:inline'}><span className="sr-only">Step {i + 1}: </span>{s.label}</span>
              </a>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
