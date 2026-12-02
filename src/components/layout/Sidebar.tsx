import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { routeHref } from '../../hooks/useHashRoute'
import { NAV_GROUPS, groupOf } from './navigation'
import { BrandMark } from './BrandMark'
import { cx } from '../../utils/format'
import { useProfile } from '../../hooks/useProfile'
import { readJson, writeJson } from '../../workspace/storage'

const GROUPS_KEY = 'dsg.nav.groups'

/** Open or closed by the user; groups without an entry follow their default */
function useGroupState(route: RouteId) {
  const [stored, setStored] = useState<Record<string, boolean>>(() => readJson<Record<string, boolean>>(GROUPS_KEY, {}))
  const current = groupOf(route)
  const isOpen = (id: string, collapsedByDefault?: boolean) => id === current || (stored[id] ?? !collapsedByDefault)
  const toggle = (id: string, collapsedByDefault?: boolean) => {
    const next = { ...stored, [id]: !(stored[id] ?? !collapsedByDefault) }
    setStored(next)
    writeJson(GROUPS_KEY, next)
  }
  return { isOpen, toggle, current }
}

export function Sidebar({ route, onNavigate, collapsed, onOpenProfile, drawer }: {
  route: RouteId
  onNavigate: (id: RouteId) => void
  collapsed: boolean
  onOpenProfile: () => void
  /** Rendered inside the mobile drawer: always expanded and full height */
  drawer?: boolean
}) {
  const { profile } = useProfile()
  const groups = useGroupState(route)
  const initials = profile.name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase() || 'ME'
  return (
    <aside
      aria-label="Primary"
      className={cx(
        'flex h-full shrink-0 flex-col text-ink-2',
        drawer ? 'w-full bg-surface' : 'border-r border-line bg-surface/70 backdrop-blur transition-[width] duration-200',
        !drawer && (collapsed ? 'w-[64px]' : 'w-[240px]'),
      )}
    >
      <div className={cx('flex h-16 shrink-0 items-center gap-2.5 px-4', collapsed && 'justify-center px-0')}>
        <BrandMark size={32} className="shrink-0" />
        {!collapsed && (
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[13.5px] font-semibold text-ink">Design System</span>
            <span className="block text-[11px] text-ink-3">Generator</span>
          </span>
        )}
      </div>

      <nav aria-label="Pages" className="scrollbar-thin flex-1 overflow-y-auto px-3 py-2">
        {NAV_GROUPS.map((group) => {
          // The icon rail has no room for group headers, so every group shows there
          const open = collapsed || groups.isOpen(group.id, group.collapsedByDefault)
          const listId = `nav-group-${group.id}`
          return (
            <div key={group.id} className={cx(collapsed ? 'mb-2 border-b border-line pb-2 last:border-0' : 'mb-3')}>
              {!collapsed && (
                <h2>
                  <button
                    type="button"
                    onClick={() => groups.toggle(group.id, group.collapsedByDefault)}
                    aria-expanded={open}
                    aria-controls={listId}
                    disabled={group.id === groups.current}
                    title={group.id === groups.current ? 'Open because it contains the current page' : undefined}
                    className="mb-1 flex h-7 w-full items-center justify-between rounded-full px-3 text-left text-[10.5px] font-semibold uppercase tracking-[0.1em] text-ink-3 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-500 disabled:cursor-default disabled:hover:text-ink-3"
                  >
                    <span>{group.label}</span>
                    {group.id !== groups.current && <ChevronDown size={13} aria-hidden className={cx('shrink-0 transition-transform duration-150', !open && '-rotate-90')} />}
                  </button>
                </h2>
              )}
              <ul id={listId} hidden={!open} className="flex flex-col gap-0.5">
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
                        aria-label={collapsed ? item.label : undefined}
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
          )
        })}
      </nav>

      <div className="shrink-0 border-t border-line p-3">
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
              <span className="block truncate text-[11px] text-ink-3">{profile.role} · Local workspace</span>
            </span>
          )}
        </button>
      </div>
    </aside>
  )
}
