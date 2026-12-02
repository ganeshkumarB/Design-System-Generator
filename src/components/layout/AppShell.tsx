import { useEffect, useState, type ReactNode } from 'react'
import type { RouteId } from '../../hooks/useHashRoute'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'
import { SystemsDialog } from './SystemsDialog'
import { ProfileDialog } from './ProfileDialog'

const SIDEBAR_KEY = 'dsg.sidebarCollapsed'

export function AppShell({ route, onNavigate, children }: { route: RouteId; onNavigate: (id: RouteId) => void; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(SIDEBAR_KEY) === '1' || window.innerWidth < 1100)
  const [systemsOpen, setSystemsOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  useEffect(() => { localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0') }, [collapsed])

  return (
    <div className="flex h-screen w-screen overflow-hidden">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[200] focus:rounded focus:bg-surface focus:px-3 focus:py-2 focus:text-[13px] focus:shadow-pop">Skip to content</a>
      <Sidebar route={route} onNavigate={onNavigate} collapsed={collapsed} onOpenProfile={() => setProfileOpen(true)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar route={route} onNavigate={onNavigate} collapsed={collapsed} onToggleSidebar={() => setCollapsed((v) => !v)} onOpenSystems={() => setSystemsOpen(true)} onOpenProfile={() => setProfileOpen(true)} />
        <main id="main" className="scrollbar-thin min-h-0 flex-1 overflow-y-auto" tabIndex={-1}>
          <div className="mx-auto w-full max-w-[1400px] px-6 pb-10 pt-2 lg:px-8">{children}</div>
        </main>
      </div>
      <SystemsDialog open={systemsOpen} onClose={() => setSystemsOpen(false)} onNavigate={onNavigate} />
      <ProfileDialog open={profileOpen} onClose={() => setProfileOpen(false)} />
    </div>
  )
}
