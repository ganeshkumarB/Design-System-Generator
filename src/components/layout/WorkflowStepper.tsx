import { ChevronRight } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { routeHref } from '../../hooks/useHashRoute'
import { cx } from '../../utils/format'
import { WORKFLOW, stageOf } from './workflow'

export function WorkflowStepper({ route, onNavigate }: { route: RouteId; onNavigate: (id: RouteId) => void }) {
  const current = stageOf(route)
  if (current < 0) return null
  return (
    <nav aria-label="Design system workflow" className="scrollbar-none -mx-1 mb-7 overflow-x-auto px-1">
      <ol className="flex min-w-max items-center gap-1 rounded-card border border-line bg-surface p-1.5 shadow-xs">
        {WORKFLOW.map((s, i) => {
          const on = i === current
          return (
            <li key={s.id} className="flex items-center gap-1">
              {i > 0 && <ChevronRight size={14} aria-hidden className="shrink-0 text-ink-4" />}
              <a
                href={routeHref(s.routes[0])}
                onClick={(e) => { e.preventDefault(); onNavigate(s.routes[0]) }}
                aria-current={on ? 'step' : undefined}
                title={on ? undefined : s.label}
                className={cx(
                  'flex h-9 items-center gap-2 rounded-control px-2.5 text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent-500',
                  on ? 'bg-accent-50 font-semibold text-accent-800' : 'text-ink-2 hover:bg-slate-100 hover:text-ink',
                )}
              >
                <span aria-hidden className={cx('tabular flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full text-[11.5px] font-semibold', on ? 'bg-accent-600 text-white' : 'border border-line-strong text-ink-3')}>{i + 1}</span>
                <span className={on ? undefined : 'hidden xl:inline'}><span className="sr-only">Step {i + 1}: </span>{s.label}</span>
              </a>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
