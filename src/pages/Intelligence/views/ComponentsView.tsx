import { useMemo } from 'react'
import { ExternalLink, FlaskConical } from 'lucide-react'
import { componentCatalog } from '../../../engine/componentCatalog'
import { Badge, Card } from '../../../components/common'
import type { AuditApi } from '../IntelligencePage'
import { IssueCard, SEVERITY_TONE } from '../shared'
import { NoAudit } from './NoAudit'

export function ComponentsView({ audit }: { audit: AuditApi }) {
  const r = audit.result
  const catalog = useMemo(() => componentCatalog(), [])
  if (!r) return <NoAudit audit={audit} what="the component audit" />
  const componentIssues = r.issues.filter((i) => i.category === 'components' || i.affected.some((a) => a.kind === 'component'))
  const byComponent = catalog.map((c) => ({ c, issues: componentIssues.filter((i) => i.affected.some((a) => a.kind === 'component' && a.id === c.id)) }))
  const flagged = byComponent.filter((x) => x.issues.length)
  const clean = byComponent.filter((x) => !x.issues.length)
  const general = componentIssues.filter((i) => !i.affected.some((a) => a.kind === 'component'))

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[12.5px] text-ink-3">{catalog.length} components in the registry · {flagged.length} with findings · {general.length} stylesheet-level finding{general.length === 1 ? '' : 's'}. Each card links to the component's configuration in the studio.</p>
      {flagged.length === 0 && general.length === 0 && <Card><p className="text-[13px] text-ink-2">Every component declares its variants, sizes, focus and disabled states and reads only tokens that exist. <Badge tone="success">Clean</Badge></p></Card>}
      {flagged.map(({ c, issues }) => (
        <Card key={c.id} title={<span className="inline-flex items-center gap-2">{c.name}<span className="text-[12px] font-normal text-ink-3">{c.category}</span>{(['critical', 'warning', 'suggestion'] as const).map((s) => { const n = issues.filter((i) => i.severity === s).length; return n ? <Badge key={s} tone={SEVERITY_TONE[s]}>{n} {s}</Badge> : null })}</span>} description={`${c.variants.length || 'no'} variants · ${c.sizes.length || 'no'} sizes · states: ${c.states.join(', ') || 'none'}`} actions={<><a href={`#/components?c=${c.id}`} className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-line bg-surface px-2.5 text-[12px] text-ink-2 hover:bg-slate-50">Studio<ExternalLink size={11} aria-hidden /></a><a href={`#/playground?c=${c.id}`} className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-line bg-surface px-2.5 text-[12px] text-ink-2 hover:bg-slate-50"><FlaskConical size={11} aria-hidden />Playground</a></>} padded={false}>
          <ul className="flex flex-col gap-2 p-3">{issues.map((i) => <IssueCard key={i.id} issue={i} />)}</ul>
        </Card>
      ))}
      {general.length > 0 && (
        <Card title="Component stylesheet" description="Findings in the shared component CSS rather than one component." padded={false}>
          <ul className="flex flex-col gap-2 p-3">{general.map((i) => <IssueCard key={i.id} issue={i} />)}</ul>
        </Card>
      )}
      {clean.length > 0 && (
        <Card title={`${clean.length} components without findings`} padded>
          <ul className="flex flex-wrap gap-1.5">{clean.map(({ c }) => <li key={c.id}><a href={`#/components?c=${c.id}`} className="inline-flex items-center gap-1 rounded-[6px] border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[12px] text-emerald-800 hover:bg-emerald-100">{c.name}</a></li>)}</ul>
        </Card>
      )}
    </div>
  )
}
