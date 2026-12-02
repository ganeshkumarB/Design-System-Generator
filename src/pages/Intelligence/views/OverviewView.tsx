import { ArrowRight } from 'lucide-react'
import type { RouteId } from '../../../hooks/useHashRoute'
import { Badge, Button, Card, KeyValue } from '../../../components/common'
import type { AuditApi, View } from '../IntelligencePage'
import { ScoreBar, ScoreRing, scoreLabel } from '../ScoreVisuals'
import { CATEGORIES, CATEGORY_LABEL, SEVERITY_LABEL, SEVERITY_TONE, StatTile } from '../shared'
import { NoAudit } from './NoAudit'
import { formatRelative } from '../../../utils/format'

export function OverviewView({ audit, onView, onNavigate }: { audit: AuditApi; onView: (v: View) => void; onNavigate: (id: RouteId) => void }) {
  const r = audit.result
  if (!r) return <NoAudit audit={audit} what="the dashboard" />
  const top = audit.visibleRecommendations.slice(0, 5)
  const maxCat = Math.max(1, ...CATEGORIES.map((c) => r.counts.byCategory[c] ?? 0))
  return (
    <div className="grid grid-cols-12 gap-4">
      <Card className="col-span-12 lg:col-span-4" title="Overall health" description={`${scoreLabel(r.scores.overall)} · computed from ${r.issues.length} finding${r.issues.length === 1 ? '' : 's'}`}>
        <div className="flex items-center gap-5">
          <ScoreRing score={r.scores.overall} label="Overall health" />
          <dl className="flex-1 divide-y divide-line">
            <KeyValue label="Critical" value={<span className="text-red-700">{r.counts.critical}</span>} mono />
            <KeyValue label="Warnings" value={<span className="text-amber-700">{r.counts.warning}</span>} mono />
            <KeyValue label="Suggestions" value={r.counts.suggestion} mono />
            <KeyValue label="Last audit" value={formatRelative(r.at)} />
          </dl>
        </div>
        <p className="mt-3 text-[11.5px] leading-[1.5] text-ink-4">{r.scores.formula}</p>
      </Card>

      <Card className="col-span-12 lg:col-span-8" title="Category scores" description="Each bar explains its own calculation on hover." actions={<Button size="xs" variant="ghost" iconRight={<ArrowRight size={12} />} onClick={() => onView('report')}>Full report</Button>}>
        <div className="grid grid-cols-1 gap-x-8 gap-y-3 md:grid-cols-2">
          {r.scores.categories.map((c) => <ScoreBar key={c.category} score={c.score} label={c.label} detail={c.detail} />)}
        </div>
      </Card>

      <Card className="col-span-12 lg:col-span-5" title="Issues detected" description="Click a count to filter the audit results." padded>
        <div className="mb-4 grid grid-cols-3 gap-2">
          {(['critical', 'warning', 'suggestion'] as const).map((s) => <StatTile key={s} label={SEVERITY_LABEL[s]} value={r.counts[s]} tone={SEVERITY_TONE[s]} onClick={() => { window.location.hash = `#/intelligence?v=issues&severity=${s}`; onView('issues') }} />)}
        </div>
        <ul className="flex flex-col gap-1.5" aria-label="Issues by category">
          {CATEGORIES.map((c) => {
            const n = r.counts.byCategory[c] ?? 0
            return (
              <li key={c} className="flex items-center gap-3 text-[12.5px]">
                <span className="w-[150px] shrink-0 text-ink-2">{CATEGORY_LABEL[c]}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-accent-500" style={{ width: `${(n / maxCat) * 100}%` }} /></span>
                <span className="w-6 text-right font-mono tabular text-ink">{n}</span>
              </li>
            )
          })}
        </ul>
      </Card>

      <Card className="col-span-12 lg:col-span-7" title="Improvement opportunities" description={`${audit.visibleRecommendations.length} open recommendation${audit.visibleRecommendations.length === 1 ? '' : 's'}; ${audit.visibleRecommendations.filter((x) => x.fix).length} can be applied in one click.`} actions={<Button size="xs" variant="ghost" iconRight={<ArrowRight size={12} />} onClick={() => onView('recommendations')}>All recommendations</Button>} padded={false}>
        {top.length === 0 ? <p className="px-5 py-6 text-[12.5px] text-ink-3">Nothing open. Re-run after edits to keep it that way.</p> : (
          <ul>
            {top.map((x) => (
              <li key={x.id} className="flex items-start gap-3 border-b border-line px-5 py-2.5 last:border-b-0">
                <Badge tone={SEVERITY_TONE[x.severity]} className="mt-0.5 shrink-0">{SEVERITY_LABEL[x.severity]}</Badge>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-ink">{x.title}</p>
                  <p className="truncate text-[12px] text-ink-3">{x.summary}</p>
                </div>
                <span className="shrink-0 text-[11.5px] text-ink-4">{x.impact} impact · {x.effort} effort{x.fix ? ' · auto-fix' : ''}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="col-span-12" title="Token statistics" description="From the token consistency analysis; open the table to inspect each token.">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
          <StatTile label="Total" value={r.tokenStats.total} onClick={() => onView('tokens')} />
          <StatTile label="Active" value={r.tokenStats.active} tone="success" onClick={() => onView('tokens')} />
          <StatTile label="Unused" value={r.tokenStats.unused} tone={r.tokenStats.unused ? 'warning' : 'neutral'} onClick={() => onView('tokens')} />
          <StatTile label="Duplicates" value={r.tokenStats.duplicates} tone={r.tokenStats.duplicates ? 'warning' : 'neutral'} onClick={() => onView('tokens')} />
          <StatTile label="Broken refs" value={r.tokenStats.brokenReferences} tone={r.tokenStats.brokenReferences ? 'danger' : 'neutral'} onClick={() => onView('tokens')} />
          <StatTile label="Hard-coded" value={r.tokenStats.hardcodedValues} tone={r.tokenStats.hardcodedValues ? 'warning' : 'neutral'} onClick={() => onView('tokens')} />
          <StatTile label="Naming" value={r.tokenStats.namingInconsistencies} tone={r.tokenStats.namingInconsistencies ? 'info' : 'neutral'} onClick={() => onView('tokens')} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="xs" variant="ghost" iconRight={<ArrowRight size={12} />} onClick={() => onNavigate('tokens')}>Token Explorer</Button>
          <Button size="xs" variant="ghost" iconRight={<ArrowRight size={12} />} onClick={() => onNavigate('accessibility')}>Accessibility audit</Button>
          <Button size="xs" variant="ghost" iconRight={<ArrowRight size={12} />} onClick={() => onNavigate('components')}>Component Studio</Button>
        </div>
      </Card>
    </div>
  )
}
