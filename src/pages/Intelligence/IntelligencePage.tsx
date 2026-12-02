import { Clock, Play, RefreshCw, Undo2 } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useQueryParam } from '../../hooks/useQueryParam'
import { useDesignSystem } from '../../store/designSystemStore'
import { Badge, Button, PageHeader, Tabs } from '../../components/common'
import { formatRelative } from '../../utils/format'
import { useAudit } from './useAudit'
import { OverviewView } from './views/OverviewView'
import { IssuesView } from './views/IssuesView'
import { TokensView } from './views/TokensView'
import { ColorView } from './views/ColorView'
import { TypographyView } from './views/TypographyView'
import { ComponentsView } from './views/ComponentsView'
import { RecommendationsView } from './views/RecommendationsView'
import { ReportView } from './views/ReportView'

export const VIEWS = ['overview', 'issues', 'tokens', 'color', 'typography', 'components', 'recommendations', 'report'] as const
export type View = (typeof VIEWS)[number]
const VIEW_LABEL: Record<View, string> = { overview: 'Overview', issues: 'Audit results', tokens: 'Token consistency', color: 'Colour', typography: 'Typography', components: 'Components', recommendations: 'Recommendations', report: 'Health report' }

export type AuditApi = ReturnType<typeof useAudit>

export default function IntelligencePage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const { active } = useDesignSystem()
  const audit = useAudit()
  const [view, setView] = useQueryParam<View>('intelligence', 'v', 'overview', VIEWS)
  const { result, stale, running, run, lastApplied, undo } = audit

  const counts = result ? { issues: result.issues.length, recs: audit.visibleRecommendations.length } : null

  return (
    <>
      <PageHeader
        eyebrow="Design Intelligence"
        title={`${active.name} audit`}
        description="Deterministic checks over the stored tokens, themes and component registry. Every score is derived from the findings below; every recommendation explains what it would change and why."
        actions={
          <>
            {result && (
              <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-3">
                <Clock size={13} aria-hidden />
                <time dateTime={result.at} title={new Date(result.at).toLocaleString()}>Audited {formatRelative(result.at)}</time>
                {stale && <Badge tone="warning">System changed since</Badge>}
              </span>
            )}
            {lastApplied && <Button variant="secondary" icon={<Undo2 size={14} />} onClick={undo} title={`Undo “${lastApplied.recommendation.title}”`}>Undo last fix</Button>}
            <Button variant="primary" icon={result ? <RefreshCw size={14} className={running ? 'animate-spin' : undefined} /> : <Play size={14} />} onClick={run} loading={running}>{result ? 'Re-run audit' : 'Run audit'}</Button>
          </>
        }
      />
      <Tabs
        ariaLabel="Intelligence views"
        value={view}
        onChange={setView}
        className="mb-5 overflow-x-auto"
        items={VIEWS.map((v) => ({ id: v, label: VIEW_LABEL[v], count: v === 'issues' ? counts?.issues : v === 'recommendations' ? counts?.recs : undefined }))}
      />
      {view === 'overview' && <OverviewView audit={audit} onView={setView} onNavigate={onNavigate} />}
      {view === 'issues' && <IssuesView audit={audit} />}
      {view === 'tokens' && <TokensView audit={audit} />}
      {view === 'color' && <ColorView audit={audit} />}
      {view === 'typography' && <TypographyView audit={audit} />}
      {view === 'components' && <ComponentsView audit={audit} />}
      {view === 'recommendations' && <RecommendationsView audit={audit} />}
      {view === 'report' && <ReportView audit={audit} />}
    </>
  )
}
