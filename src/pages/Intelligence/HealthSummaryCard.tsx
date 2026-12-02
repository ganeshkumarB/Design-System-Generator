import { ArrowRight, Play } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { Badge, Button, Card } from '../../components/common'
import { formatRelative } from '../../utils/format'
import { useAudit } from './useAudit'
import { ScoreBar, ScoreRing, scoreLabel } from './ScoreVisuals'

/** Health score summary for the handoff dashboard; runs the audit on demand */
export function HealthSummaryCard({ className, onNavigate }: { className?: string; onNavigate: (id: RouteId) => void }) {
  const { result, stale, run, running } = useAudit()
  return (
    <Card
      className={className}
      title="System health"
      description={result ? <>Design Intelligence audit · {formatRelative(result.at)}{stale && <> · <Badge tone="warning">system changed since</Badge></>}</> : 'Design Intelligence audit has not run for this system yet.'}
      actions={<><Button size="xs" variant="ghost" icon={<Play size={12} />} onClick={run} loading={running}>{result ? 'Re-run' : 'Run audit'}</Button><Button size="xs" variant="ghost" iconRight={<ArrowRight size={12} />} onClick={() => onNavigate('intelligence')}>Open</Button></>}
    >
      {result ? (
        <div className="flex flex-wrap items-center gap-6">
          <ScoreRing score={result.scores.overall} size={104} label="Overall health" />
          <div className="min-w-[220px] flex-1">
            <p className="mb-2 text-[13px] text-ink-2"><span className="font-semibold text-ink">{scoreLabel(result.scores.overall)}.</span> {result.counts.critical} critical · {result.counts.warning} warnings · {result.counts.suggestion} suggestions</p>
            <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
              {result.scores.categories.map((c) => <ScoreBar key={c.category} score={c.score} label={c.label} detail={c.detail} />)}
            </div>
          </div>
        </div>
      ) : (
        <p className="text-[12.5px] text-ink-3">Scores for token consistency, colour accessibility, typography, components, reusability and coverage, all derived from deterministic checks.</p>
      )}
    </Card>
  )
}
