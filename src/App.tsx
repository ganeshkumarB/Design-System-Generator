import { lazy, Suspense } from 'react'
import { Loader2 } from 'lucide-react'
import { DesignSystemProvider } from './store/designSystemStore'
import { ToastProvider } from './hooks/useToast'
import { useHashRoute, type RouteId } from './hooks/useHashRoute'
import { AppShell } from './components/layout/AppShell'
import { ErrorBoundary } from './components/common/ErrorBoundary'
import { navItem } from './components/layout/navigation'

export interface PageProps {
  onNavigate: (id: RouteId) => void
  /** Follow a full hash link, e.g. `#/tokens?t=color.primary.500` */
  onGo: (href: string) => void
}

const pages: Record<RouteId, React.LazyExoticComponent<React.ComponentType<PageProps>>> = {
  home: lazy(() => import('./pages/Home/HomePage')),
  templates: lazy(() => import('./pages/Templates/TemplatesPage')),
  activity: lazy(() => import('./pages/Activity/ActivityPage')),
  project: lazy(() => import('./pages/Project/ProjectSettingsPage')),
  settings: lazy(() => import('./pages/Settings/SettingsPage')),
  generate: lazy(() => import('./pages/Generate/GeneratePage')),
  overview: lazy(() => import('./pages/Overview/OverviewPage')),
  colors: lazy(() => import('./pages/Colors/ColorsPage')),
  typography: lazy(() => import('./pages/Typography/TypographyPage')),
  spacing: lazy(() => import('./pages/Spacing/SpacingPage')),
  components: lazy(() => import('./pages/Components/ComponentsPage')),
  playground: lazy(() => import('./pages/Playground/PlaygroundPage')),
  themes: lazy(() => import('./pages/Themes/ThemesPage')),
  guidelines: lazy(() => import('./pages/Guidelines/GuidelinesPage')),
  accessibility: lazy(() => import('./pages/Accessibility/AccessibilityPage')),
  intelligence: lazy(() => import('./pages/Intelligence/IntelligencePage')),
  handoff: lazy(() => import('./pages/Handoff/HandoffPage')),
  systems: lazy(() => import('./pages/Systems/SystemsPage')),
  'analyze-web': lazy(() => import('./pages/Analyzer/AnalyzeWebsitePage')),
  'analyze-image': lazy(() => import('./pages/Analyzer/AnalyzeScreenshotPage')),
  analysis: lazy(() => import('./pages/Analyzer/AnalysisResultsPage')),
  analyses: lazy(() => import('./pages/Analyzer/AnalysisHistoryPage')),
  extracted: lazy(() => import('./pages/Analyzer/ExtractedSystemsPage')),
  'cg-gallery': lazy(() => import('./pages/ComponentGenerator/ComponentGalleryPage')),
  'cb-sources': lazy(() => import('./pages/Codebase/SourcesPage')),
  'cb-inventory': lazy(() => import('./pages/Codebase/InventoryPage')),
  'cb-modules': lazy(() => import('./pages/Codebase/ModulesPage')),
  'cb-dependencies': lazy(() => import('./pages/Codebase/DependenciesPage')),
  'cb-reports': lazy(() => import('./pages/Codebase/ReportsPage')),
  'cb-compare': lazy(() => import('./pages/Codebase/ComparePage')),
  'cb-intelligence': lazy(() => import('./pages/Codebase/IntelligencePage')),
  'gv-health': lazy(() => import('./pages/Governance/HealthPage')),
  'gv-drift': lazy(() => import('./pages/Governance/DriftPage')),
  'gv-tokens': lazy(() => import('./pages/Governance/TokensPage')),
  'gv-consolidate': lazy(() => import('./pages/Governance/ConsolidationPage')),
  'gv-duplicates': lazy(() => import('./pages/Governance/DuplicatesPage')),
  'gv-impact': lazy(() => import('./pages/Governance/ImpactPage')),
  'gv-rules': lazy(() => import('./pages/Governance/RulesPage')),
  'gv-versions': lazy(() => import('./pages/Governance/VersionsPage')),
  'gv-changes': lazy(() => import('./pages/Governance/ChangesPage')),
  'gv-reports': lazy(() => import('./pages/Governance/ReportsPage')),
  copilot: lazy(() => import('./pages/Copilot/CopilotPage')),
  'cg-builder': lazy(() => import('./pages/ComponentGenerator/ComponentBuilderPage')),
  'cg-library': lazy(() => import('./pages/ComponentGenerator/MyComponentsPage')),
  'cg-templates': lazy(() => import('./pages/ComponentGenerator/ComponentTemplatesPage')),
  'cg-composition': lazy(() => import('./pages/ComponentGenerator/CompositionBuilderPage')),
  'cg-export': lazy(() => import('./pages/ComponentGenerator/CodeExportPage')),
  'code-studio': lazy(() => import('./pages/CodeStudio/CodeStudioPage')),
  'figma-overview': lazy(() => import('./pages/Figma/FigmaOverviewPage')),
  'figma-import': lazy(() => import('./pages/Figma/FigmaImportPage')),
  'figma-export': lazy(() => import('./pages/Figma/FigmaExportPage')),
  'figma-variables': lazy(() => import('./pages/Figma/VariableMappingPage')),
  'figma-components': lazy(() => import('./pages/Figma/ComponentMappingPage')),
  'figma-sync': lazy(() => import('./pages/Figma/SyncManagerPage')),
  'figma-history': lazy(() => import('./pages/Figma/ChangeHistoryPage')),
  'figma-handoff': lazy(() => import('./pages/Figma/FigmaHandoffPage')),
  tokens: lazy(() => import('./pages/Tokens/TokensPage')),
  css: lazy(() => import('./pages/Export/CssPage')),
  json: lazy(() => import('./pages/Export/JsonPage')),
  tailwind: lazy(() => import('./pages/Export/TailwindPage')),
  code: lazy(() => import('./pages/Export/CodePage')),
  docs: lazy(() => import('./pages/Export/DocsPage')),
}

function Router() {
  const { route, navigate, go, visit } = useHashRoute()
  const Page = pages[route]
  return (
    <AppShell route={route} onNavigate={navigate} onGo={go}>
      {/* Keyed by route so an error on one page clears when the user moves to another */}
      <ErrorBoundary key={route} scope="page" label={navItem(route).label}>
        <Suspense fallback={<div className="flex h-[40vh] items-center justify-center text-ink-3" role="status" aria-live="polite"><Loader2 className="animate-spin" size={20} aria-hidden /><span className="sr-only">Loading</span></div>}>
          <Page key={`${route}:${visit}`} onNavigate={navigate} onGo={go} />
        </Suspense>
      </ErrorBoundary>
    </AppShell>
  )
}

export default function App() {
  return (
    <ErrorBoundary scope="app" label="The app">
      <ToastProvider>
        <DesignSystemProvider>
          <Router />
        </DesignSystemProvider>
      </ToastProvider>
    </ErrorBoundary>
  )
}
