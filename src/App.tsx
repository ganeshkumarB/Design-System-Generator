import { lazy, Suspense } from 'react'
import { Loader2 } from 'lucide-react'
import { DesignSystemProvider } from './store/designSystemStore'
import { ToastProvider } from './hooks/useToast'
import { useHashRoute, type RouteId } from './hooks/useHashRoute'
import { AppShell } from './components/layout/AppShell'

const pages: Record<RouteId, React.LazyExoticComponent<React.ComponentType<{ onNavigate: (id: RouteId) => void }>>> = {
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
  'cg-builder': lazy(() => import('./pages/ComponentGenerator/ComponentBuilderPage')),
  'cg-library': lazy(() => import('./pages/ComponentGenerator/MyComponentsPage')),
  'cg-templates': lazy(() => import('./pages/ComponentGenerator/ComponentTemplatesPage')),
  'cg-composition': lazy(() => import('./pages/ComponentGenerator/CompositionBuilderPage')),
  'cg-export': lazy(() => import('./pages/ComponentGenerator/CodeExportPage')),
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
  const { route, navigate } = useHashRoute()
  const Page = pages[route]
  return (
    <AppShell route={route} onNavigate={navigate}>
      <Suspense fallback={<div className="flex h-[40vh] items-center justify-center text-ink-3" role="status" aria-live="polite"><Loader2 className="animate-spin" size={20} aria-hidden /><span className="sr-only">Loading</span></div>}>
        <Page key={route} onNavigate={navigate} />
      </Suspense>
    </AppShell>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <DesignSystemProvider>
        <Router />
      </DesignSystemProvider>
    </ToastProvider>
  )
}
