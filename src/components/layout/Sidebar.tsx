import { Layers3, Settings2 } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { routeHref } from '../../hooks/useHashRoute'
import { NAV_GROUPS } from './navigation'
import { cx } from '../../utils/format'
import { useProfile } from '../../hooks/useProfile'

export function Sidebar({ route, onNavigate, collapsed, onOpenProfile }: { route: RouteId; onNavigate: (id: RouteId) => void; collapsed: boolean; onOpenProfile: () => void }) {
  const { profile } = useProfile()
  const initials = profile.name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase() || 'ME'
  return (
    <aside
      aria-label="Primary"
      className={cx('flex h-full shrink-0 flex-col border-r border-line bg-surface/70 text-ink-2 backdrop-blur transition-[width] duration-200', collapsed ? 'w-[64px]' : 'w-[240px]')}
    >
      <div className={cx('flex h-16 items-center gap-2.5 px-4', collapsed && 'justify-center px-0')}>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-ink text-white">
          <Layers3 size={16} aria-hidden />
        </span>
        {!collapsed && (
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[13.5px] font-semibold text-ink">Design System</span>
            <span className="block text-[11px] text-ink-3">Generator</span>
          </span>
        )}
      </div>

      <nav className="scrollbar-thin flex-1 overflow-y-auto px-3 py-2">
        {NAV_GROUPS.map((group) => (
          <div key={group.id} className="mb-4">
            {!collapsed && <p className="mb-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-ink-4">{group.label}</p>}
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                // Routes without their own entry light up their parent (analysis results live under History)
                const active = item.id === route || (route === 'analysis' && item.id === 'analyses')
                const Icon = item.icon
                return (
                  <li key={item.id}>
                    <a
                      href={routeHref(item.id)}
                      onClick={(e) => { e.preventDefault(); onNavigate(item.id) }}
                      aria-current={active ? 'page' : undefined}
                      title={collapsed ? item.label : undefined}
                      className={cx(
                        'group relative flex h-9 items-center gap-2.5 rounded-full px-3 text-[13px] font-medium outline-none transition-colors',
                        'focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2',
                        active ? 'bg-ink text-white' : 'text-ink-2 hover:bg-slate-200/60 hover:text-ink',
                        collapsed && 'justify-center px-0',
                      )}
                    >
                      <Icon size={16} aria-hidden className={cx('shrink-0', active ? 'text-accent-300' : 'text-ink-3 group-hover:text-ink')} />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </a>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-line p-3">
        {!collapsed && (
          <div className="mb-2 flex items-center gap-2.5 rounded-[12px] border border-line bg-surface px-3 py-2">
            <Settings2 size={14} aria-hidden className="shrink-0 text-accent-600" />
            <div className="min-w-0 leading-tight">
              <p className="truncate text-[12px] font-medium text-ink">Product Design OS</p>
              <p className="truncate text-[11px] text-ink-3">Local workspace · v1.0</p>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={onOpenProfile}
          className={cx('flex w-full items-center gap-2.5 rounded-full px-2.5 py-2 text-left outline-none transition-colors hover:bg-slate-200/60 focus-visible:ring-2 focus-visible:ring-accent-500', collapsed && 'justify-center px-0')}
          aria-label="Edit profile"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-100 text-[11px] font-semibold text-accent-800">{initials}</span>
          {!collapsed && (
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[12.5px] font-medium text-ink">{profile.name}</span>
              <span className="block truncate text-[11px] text-ink-3">{profile.role}</span>
            </span>
          )}
        </button>
      </div>
    </aside>
  )
}
