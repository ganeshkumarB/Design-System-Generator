import { useId } from 'react'
import { BarChart3, ChevronDown, ChevronLeft, ChevronRight, Copy, FolderKanban, Home, Pencil, Settings, Share2, Trash2, Users } from 'lucide-react'
import type { ComponentDef, PreviewProps, PreviewState } from './types'
import { BODY_FONT_TOKENS, bool, cx, num, state, stateClass, stateOption, str, tok } from './shared'

const NAV_STATES: PreviewState[] = ['default', 'hover', 'focus', 'disabled']
const TAB_LABELS = ['Overview', 'Members', 'Billing', 'Integrations', 'Audit log', 'Settings']

export function DsTabs({ variant = 'underline', count, active, state: s = 'default', onChange }: { variant?: string; count: number; active: number; state?: PreviewState; onChange: (i: number) => void }) {
  const id = useId()
  const items = TAB_LABELS.slice(0, Math.max(2, Math.min(count, TAB_LABELS.length)))
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let next = active
    if (e.key === 'ArrowRight') next = (active + 1) % items.length
    else if (e.key === 'ArrowLeft') next = (active - 1 + items.length) % items.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = items.length - 1
    else return
    e.preventDefault()
    onChange(next)
    e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus()
  }
  return (
    <div role="tablist" aria-label="Sections" className={cx('ds-tabs', variant === 'pills' && 'ds-tabs--pills')} onKeyDown={onKey}>
      {items.map((label, i) => (
        <button key={label} type="button" role="tab" id={`${id}-${i}`} aria-selected={i === active} tabIndex={i === active ? 0 : -1} className={cx('ds-tab', i === 0 && s !== 'default' && stateClass(s))} disabled={s === 'disabled' && i === 0} onClick={() => onChange(i)}>
          {label}
        </button>
      ))}
    </div>
  )
}

function TabsPreview({ props, set }: PreviewProps) {
  return <DsTabs variant={str(props, 'variant', 'underline')} count={num(props, 'count', 4)} active={num(props, 'active', 0)} state={state(props)} onChange={(i) => set('active', i)} />
}

const CRUMBS = ['Home', 'Projects', 'Acme Analytics', 'Settings', 'Members']

export function DsBreadcrumb({ depth, state: s = 'default' }: { depth: number; state?: PreviewState }) {
  const items = CRUMBS.slice(0, Math.max(2, Math.min(depth, CRUMBS.length)))
  return (
    <nav aria-label="Breadcrumb">
      <ol className="ds-breadcrumb">
        {items.map((label, i) => {
          const last = i === items.length - 1
          return (
            <li key={label} className="ds-row" style={{ gap: 6 }}>
              {last ? <span aria-current="page">{label}</span> : <a href="#" onClick={(e) => e.preventDefault()} className={cx(i === 0 && stateClass(s))}>{label}</a>}
              {!last && <ChevronRight size={14} className="ds-breadcrumb__sep" aria-hidden />}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

function BreadcrumbPreview({ props }: PreviewProps) {
  return <DsBreadcrumb depth={num(props, 'depth', 3)} state={state(props)} />
}

function pageList(total: number, current: number): (number | 'gap')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const out: (number | 'gap')[] = [1]
  const lo = Math.max(2, current - 1), hi = Math.min(total - 1, current + 1)
  if (lo > 2) out.push('gap')
  for (let p = lo; p <= hi; p++) out.push(p)
  if (hi < total - 1) out.push('gap')
  out.push(total)
  return out
}

export function DsPagination({ total, page, showEdges, state: s = 'default', onChange }: { total: number; page: number; showEdges: boolean; state?: PreviewState; onChange: (p: number) => void }) {
  const current = Math.min(Math.max(1, page), total)
  return (
    <nav aria-label="Pagination">
      <ul className="ds-pagination">
        {showEdges && <li><button type="button" className="ds-page" aria-label="Previous page" disabled={current === 1} onClick={() => onChange(current - 1)}><ChevronLeft size={16} aria-hidden /></button></li>}
        {pageList(total, current).map((p, i) =>
          p === 'gap' ? (
            <li key={`gap-${i}`} className="ds-page" aria-hidden style={{ cursor: 'default' }}>…</li>
          ) : (
            <li key={p}>
              <button type="button" className={cx('ds-page', p === 2 && stateClass(s))} aria-current={p === current ? 'page' : undefined} aria-label={`Page ${p}`} disabled={s === 'disabled' && p === 2} onClick={() => onChange(p)}>{p}</button>
            </li>
          ),
        )}
        {showEdges && <li><button type="button" className="ds-page" aria-label="Next page" disabled={current === total} onClick={() => onChange(current + 1)}><ChevronRight size={16} aria-hidden /></button></li>}
      </ul>
    </nav>
  )
}

function PaginationPreview({ props, set }: PreviewProps) {
  return <DsPagination total={num(props, 'total', 12)} page={num(props, 'page', 3)} showEdges={bool(props, 'showEdges', true)} state={state(props)} onChange={(p) => set('page', p)} />
}

const SIDENAV_ITEMS = [
  { label: 'Home', Icon: Home },
  { label: 'Projects', Icon: FolderKanban, badge: '12' },
  { label: 'Reports', Icon: BarChart3 },
  { label: 'Members', Icon: Users, badge: '3' },
  { label: 'Settings', Icon: Settings },
]

export function DsSidenav({ active, showBadges, showGroup, state: s = 'default', onChange }: { active: number; showBadges: boolean; showGroup: boolean; state?: PreviewState; onChange: (i: number) => void }) {
  return (
    <nav className="ds-sidenav" aria-label="Workspace">
      {showGroup && <p className="ds-sidenav__group">Workspace</p>}
      {SIDENAV_ITEMS.map(({ label, Icon, badge }, i) => (
        <button key={label} type="button" className={cx('ds-sidenav__item', i === 2 && stateClass(s))} aria-current={i === active ? 'page' : undefined} disabled={s === 'disabled' && i === 2} onClick={() => onChange(i)}>
          <Icon aria-hidden />
          {label}
          {showBadges && badge && <span className="ds-badge ds-badge--neutral ds-sidenav__badge">{badge}</span>}
        </button>
      ))}
    </nav>
  )
}

function SidenavPreview({ props, set }: PreviewProps) {
  return <DsSidenav active={num(props, 'active', 1)} showBadges={bool(props, 'showBadges', true)} showGroup={bool(props, 'showGroup', true)} state={state(props)} onChange={(i) => set('active', i)} />
}

const MENU_ITEMS = [
  { label: 'Rename', Icon: Pencil, shortcut: 'R' },
  { label: 'Duplicate', Icon: Copy, shortcut: '⌘D' },
  { label: 'Share', Icon: Share2, shortcut: '⌘S' },
]

/** Static open dropdown so the panel can be reviewed without hovering; the trigger is a real button */
export function DsMenu({ showIcons, showShortcuts, showLabel, danger, state: s = 'default' }: { showIcons: boolean; showShortcuts: boolean; showLabel: boolean; danger: boolean; state?: PreviewState }) {
  const id = useId()
  return (
    <div className="ds-stack" style={{ alignItems: 'flex-start', gap: 6 }}>
      <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm" aria-haspopup="menu" aria-expanded="true" aria-controls={id}>
        Actions <ChevronDown size={14} aria-hidden />
      </button>
      <div id={id} role="menu" aria-label="Actions" className="ds-menu">
        {showLabel && <p className="ds-menu__label" role="presentation">Project</p>}
        {MENU_ITEMS.map(({ label, Icon, shortcut }, i) => (
          <button key={label} type="button" role="menuitem" className={cx('ds-menu__item', i === 1 && stateClass(s))} disabled={s === 'disabled' && i === 1} tabIndex={i === 0 ? 0 : -1}>
            {showIcons && <Icon aria-hidden />}
            {label}
            {showShortcuts && <kbd className="ds-menu__shortcut">{shortcut}</kbd>}
          </button>
        ))}
        {danger && (
          <>
            <div className="ds-menu__separator" role="separator" />
            <button type="button" role="menuitem" className="ds-menu__item ds-menu__item--danger" tabIndex={-1}>
              {showIcons && <Trash2 aria-hidden />}
              Delete project
              {showShortcuts && <kbd className="ds-menu__shortcut">⌫</kbd>}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

function MenuPreview({ props }: PreviewProps) {
  return <DsMenu showIcons={bool(props, 'showIcons', true)} showShortcuts={bool(props, 'showShortcuts', true)} showLabel={bool(props, 'showLabel')} danger={bool(props, 'danger', true)} state={state(props)} />
}

const NAV_SHARED = [tok('text.secondary', 'Resting label'), tok('text.primary', 'Hover label'), tok('text.link', 'Selected label'), tok('focus.ring', 'Keyboard focus ring'), ...BODY_FONT_TOKENS]

export const NAVIGATION_DEFS: ComponentDef[] = [
  {
    id: 'tabs', name: 'Tabs', category: 'navigation', description: 'Switch between peer views of one object; arrow keys move between tabs.',
    tokens: [...NAV_SHARED, tok('interactive.primary', 'Selected underline'), tok('border.default', 'Baseline'), tok('background.muted', 'Pill track'), tok('surface.default', 'Selected pill'), tok('text.label.size', 'Label size', 'typography'), tok('control.h.md', 'Tab height', 'dimension'), tok('radius.md', 'Pill track radius', 'dimension')],
    options: [{ type: 'segmented', key: 'variant', label: 'Variant', options: [{ value: 'underline', label: 'Underline' }, { value: 'pills', label: 'Pills' }] }, stateOption(NAV_STATES), { type: 'number', key: 'count', label: 'Tabs', min: 2, max: 6 }, { type: 'number', key: 'active', label: 'Selected index', min: 0, max: 5 }],
    defaults: { variant: 'underline', state: 'default', count: 4, active: 0 }, variantKey: 'variant', states: NAV_STATES, Preview: TabsPreview,
  },
  {
    id: 'breadcrumb', name: 'Breadcrumb', category: 'navigation', description: 'Shows where the user is in a hierarchy and lets them jump back up.',
    tokens: [...NAV_SHARED, tok('text.tertiary', 'Separators and current page tint'), tok('border.strong', 'Separator icon'), tok('text.body-sm.size', 'Text size', 'typography')],
    options: [{ type: 'number', key: 'depth', label: 'Depth', min: 2, max: 5 }, stateOption(['default', 'hover', 'focus'])],
    defaults: { depth: 3, state: 'default' }, states: ['default', 'hover', 'focus'], Preview: BreadcrumbPreview,
  },
  {
    id: 'pagination', name: 'Pagination', category: 'navigation', description: 'Moves through long result sets one page at a time; the current page is announced.',
    tokens: [...NAV_SHARED, tok('interactive.primary-subtle', 'Current page fill'), tok('interactive.neutral', 'Hover fill'), tok('disabled.text', 'Disabled arrows'), tok('radius.sm', 'Page radius', 'dimension'), tok('control.h.sm', 'Page size', 'dimension')],
    options: [{ type: 'number', key: 'total', label: 'Pages', min: 1, max: 99 }, { type: 'number', key: 'page', label: 'Current page', min: 1, max: 99 }, { type: 'switch', key: 'showEdges', label: 'Previous and next arrows' }, stateOption(NAV_STATES)],
    defaults: { total: 12, page: 3, showEdges: true, state: 'default' }, states: NAV_STATES, Preview: PaginationPreview,
  },
  {
    id: 'sidebar-navigation', name: 'Sidebar navigation', category: 'navigation', description: 'Primary product navigation for a workspace; one item is current per page.',
    tokens: [...NAV_SHARED, tok('background.subtle', 'Rail fill'), tok('border.default', 'Rail border'), tok('interactive.primary-subtle', 'Current item fill'), tok('interactive.neutral', 'Hover fill'), tok('text.tertiary', 'Group heading and icons'), tok('radius.lg', 'Rail radius', 'dimension'), tok('radius.sm', 'Item radius', 'dimension'), tok('control.h.sm', 'Item height', 'dimension')],
    options: [{ type: 'number', key: 'active', label: 'Current index', min: 0, max: 4 }, { type: 'switch', key: 'showBadges', label: 'Count badges' }, { type: 'switch', key: 'showGroup', label: 'Group heading' }, stateOption(NAV_STATES)],
    defaults: { active: 1, showBadges: true, showGroup: true, state: 'default' }, states: NAV_STATES, Preview: SidenavPreview,
  },
  {
    id: 'dropdown-menu', name: 'Dropdown menu', category: 'navigation', description: 'Short list of actions anchored to a trigger; arrow keys move between items.',
    tokens: [...NAV_SHARED, tok('surface.raised', 'Panel fill'), tok('border.default', 'Panel border'), tok('interactive.neutral', 'Hover item'), tok('text.error', 'Destructive item'), tok('text.tertiary', 'Icons, shortcuts and group label'), tok('border.subtle', 'Separator'), tok('radius.md', 'Panel radius', 'dimension'), tok('radius.sm', 'Item radius', 'dimension'), tok('shadow.lg', 'Panel shadow', 'shadow'), tok('control.h.sm', 'Item height', 'dimension'), tok('font.mono', 'Shortcut hints', 'font')],
    options: [stateOption(NAV_STATES), { type: 'switch', key: 'showIcons', label: 'Icons' }, { type: 'switch', key: 'showShortcuts', label: 'Keyboard shortcuts' }, { type: 'switch', key: 'showLabel', label: 'Group label' }, { type: 'switch', key: 'danger', label: 'Destructive item' }],
    defaults: { state: 'default', showIcons: true, showShortcuts: true, showLabel: false, danger: true }, states: NAV_STATES, Preview: MenuPreview,
  },
]
