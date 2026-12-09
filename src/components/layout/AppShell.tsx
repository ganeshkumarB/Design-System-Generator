import { Suspense, lazy, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { TriangleAlert, X } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { NavDrawerContent, Sidebar } from './Sidebar'
import { rememberRoute } from './navigation'
import { TopBar } from './TopBar'
import { ItemTabs, StepPager } from './ItemTabs'
import { rememberStep } from './workflow'
import { SystemsDialog } from './SystemsDialog'
import { ProfileDialog } from './ProfileDialog'
import { Button, IconButton } from '../common'
import { useDesignSystem } from '../../store/designSystemStore'
import { usePrefs } from '../../workspace/prefs'
import { FIRST_RUN, readText, storageHealth, useStorageProblem, writeText } from '../../workspace/storage'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useOnboardingRequest } from '../../workspace/onboardingControl'

// Both are used rarely and pull in the generator, templates and the search index, so they load on demand
const CommandPalette = lazy(() => import('../../search/CommandPalette').then((m) => ({ default: m.CommandPalette })))
const Onboarding = lazy(() => import('../onboarding/Onboarding').then((m) => ({ default: m.Onboarding })))

// v2: page names became the default in the 2026-12 refresh, so earlier choices start fresh
const SIDEBAR_KEY = 'dsg.sidebarCollapsed.v2'

export function AppShell({ route, onNavigate, onGo, children }: { route: RouteId; onNavigate: (id: RouteId) => void; onGo: (href: string) => void; children: ReactNode }) {
  // The rail shows icons until the user asks for page names; the stored value is only ever their own choice
  // Page names show by default: an icon-only rail makes people hover to learn where things are
  const [collapsed, setCollapsed] = useState(() => readText(SIDEBAR_KEY) === '1')
  const [systemsOpen, setSystemsOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  // Below this width a persistent sidebar leaves too little room for content, so it becomes a drawer
  const mobile = useMediaQuery('(max-width: 767px)')
  const drawerRef = useRef<HTMLDialogElement>(null)
  const { setActive, saveNow } = useDesignSystem()
  const prefs = usePrefs()
  const problem = useStorageProblem()
  const onboardingRequests = useOnboardingRequest()
  // First run only, or when Settings asks for it again; once mounted it manages its own open state
  const [paletteUsed, setPaletteUsed] = useState(false)
  const wantsOnboarding = onboardingRequests > 0 || (FIRST_RUN && !prefs.onboarding.completedAt && !prefs.onboarding.skipped)
  const [onboardingMounted, setOnboardingMounted] = useState(wantsOnboarding)
  if (wantsOnboarding && !onboardingMounted) setOnboardingMounted(true)
  if (paletteOpen && !paletteUsed) setPaletteUsed(true)

  const toggleSidebar = () => setCollapsed((v) => { writeText(SIDEBAR_KEY, v ? '0' : '1'); return !v })
  useEffect(() => { rememberRoute(route); rememberStep(route) }, [route])

  // Cmd/Ctrl+K opens search from anywhere, including while typing in a field
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaletteOpen((v) => !v) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const el = drawerRef.current
    if (!el) return
    const show = drawerOpen && mobile
    if (show && !el.open) el.showModal()
    if (!show && el.open) el.close()
  }, [drawerOpen, mobile])

  const navigateFromDrawer = useCallback((id: RouteId) => { setDrawerOpen(false); onNavigate(id) }, [onNavigate])
  const openProject = useCallback((id: string) => { setActive(id); onNavigate(prefs.workspace.openView) }, [setActive, onNavigate, prefs.workspace.openView])

  return (
    <div className="flex h-dvh w-screen flex-col overflow-hidden">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[200] focus:rounded focus:bg-surface focus:px-3 focus:py-2 focus:text-[13px] focus:shadow-pop">Skip to content</a>
      <TopBar
        route={route}
        onNavigate={onNavigate}
        mobile={mobile}
        onOpenDrawer={() => setDrawerOpen(true)}
        onOpenSystems={() => setSystemsOpen(true)}
        onOpenProfile={() => setProfileOpen(true)}
        onOpenSearch={() => setPaletteOpen(true)}
      />
      <dialog
        ref={drawerRef}
        aria-label="Navigation"
        onClose={() => setDrawerOpen(false)}
        onClick={(e) => { if (e.target === drawerRef.current) setDrawerOpen(false) }}
        className="m-0 h-dvh max-h-none w-[min(300px,86vw)] max-w-none border-r border-line bg-surface p-0 text-ink shadow-pop backdrop:bg-navy-950/40 open:motion-safe:animate-[drawer-in_180ms_ease-out]"
      >
        {drawerOpen && mobile && (
          <div className="relative h-full">
            <IconButton label="Close navigation" onClick={() => setDrawerOpen(false)} className="absolute right-3 top-4 z-10"><X size={16} /></IconButton>
            <NavDrawerContent route={route} onNavigate={navigateFromDrawer} />
          </div>
        )}
      </dialog>
      {problem && (
        <div role="alert" className="mx-4 mb-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[12px] border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-[12.5px] text-amber-900 sm:mx-6 lg:mx-8">
          <TriangleAlert size={16} aria-hidden className="shrink-0 text-amber-600" />
          <p className="min-w-0 flex-1 basis-[240px] leading-[1.45]">{problem.message}</p>
          <div className="flex shrink-0 items-center gap-1.5">
            {(problem.reason === 'quota' || problem.reason === 'unknown' || problem.reason === 'unavailable') && <Button size="xs" onClick={() => saveNow()}>Retry saving</Button>}
            <Button size="xs" onClick={() => onGo('#/settings?s=data')}>Open Data settings</Button>
            <IconButton label="Dismiss this message" size="xs" onClick={() => storageHealth.dismiss()}><X size={14} /></IconButton>
          </div>
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        {!mobile && <Sidebar route={route} onNavigate={onNavigate} expanded={!collapsed} onToggle={toggleSidebar} />}
        <main id="main" className="scrollbar-thin min-h-0 min-w-0 flex-1 overflow-y-auto" tabIndex={-1}>
          <div className={`mx-auto w-full max-w-[1360px] px-4 pb-16 pt-6 sm:px-6 sm:pt-8 ${mobile ? '' : 'lg:pl-8 lg:pr-10'}`}><ItemTabs route={route} onNavigate={onNavigate} />{children}<StepPager route={route} onNavigate={onNavigate} /></div>
        </main>
      </div>
      <SystemsDialog open={systemsOpen} onClose={() => setSystemsOpen(false)} onNavigate={onNavigate} />
      <ProfileDialog open={profileOpen} onClose={() => setProfileOpen(false)} />
      <Suspense fallback={null}>
        {paletteUsed && <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} onGo={onGo} onOpenProject={openProject} />}
        {onboardingMounted && <Onboarding onNavigate={onNavigate} />}
      </Suspense>
    </div>
  )
}
