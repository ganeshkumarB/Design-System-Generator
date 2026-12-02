import { useMemo } from 'react'
import { ArrowRight, FileInput, FileJson2, GitCompareArrows, ScrollText, Variable } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { Button, Card, KeyValue, PageHeader } from '../../components/common'
import { buildTokenIndex } from '../../engine/tokenModel'
import { planVariables } from '../../figma'
import { changeLog } from '../../store/changeTracking'
import { ConnectionStatus } from './figmaShared'
import { formatRelative } from '../../utils/format'

export default function FigmaOverviewPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  const { active, activeTheme } = useDesignSystem()
  const tokens = useMemo(() => buildTokenIndex(active, activeTheme).length, [active, activeTheme])
  const plan = useMemo(() => planVariables(active), [active])
  const changes = changeLog.load(active.id)
  const snapshots = changeLog.snapshots(active.id)
  const steps: Array<{ icon: React.ReactNode; title: string; text: string; route: RouteId; cta: string }> = [
    { icon: <FileJson2 size={16} />, title: 'Export tokens', text: 'W3C or Tokens Studio JSON of the selected categories and themes.', route: 'figma-export', cta: 'Export' },
    { icon: <Variable size={16} />, title: 'Plan variables', text: `${plan.variables.length} variables across ${plan.collections.length} collections, with aliases for semantic colours.`, route: 'figma-variables', cta: 'Review mapping' },
    { icon: <FileInput size={16} />, title: 'Import changes', text: 'Bring token JSON back from Figma or Tokens Studio through a review step.', route: 'figma-import', cta: 'Import' },
    { icon: <GitCompareArrows size={16} />, title: 'Sync', text: `${snapshots.length} snapshot${snapshots.length === 1 ? '' : 's'} to compare against the local system.`, route: 'figma-sync', cta: 'Compare' },
  ]
  return (
    <>
      <PageHeader title="Figma workflow" description="A design-to-development loop built on files: export tokens for Figma, create native variables with the plugin, import what designers change, review differences and keep a history." />
      <div className="mb-5"><ConnectionStatus /></div>
      <div className="grid grid-cols-12 gap-4">
        {steps.map((s, i) => (
          <Card key={s.title} className="col-span-12 md:col-span-6 xl:col-span-3" title={<span className="inline-flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent-50 text-accent-700">{i + 1}</span>{s.title}</span>}>
            <p className="mb-3 text-[12.5px] leading-[1.5] text-ink-2">{s.text}</p>
            <Button size="sm" iconRight={<ArrowRight size={12} />} onClick={() => onNavigate(s.route)}>{s.cta}</Button>
          </Card>
        ))}
        <Card className="col-span-12 lg:col-span-6" title="System snapshot" description={active.name}>
          <dl className="divide-y divide-line">
            <KeyValue label="Tokens (active theme)" value={tokens} mono />
            <KeyValue label="Themes" value={active.themes.map((t) => t.name).join(', ')} />
            <KeyValue label="Variables plannable" value={`${plan.variables.length} (${plan.unsupported.length} unsupported)`} mono />
            <KeyValue label="Collections" value={plan.collections.map((c) => c.name).join(', ')} />
          </dl>
        </Card>
        <Card className="col-span-12 lg:col-span-6" title="Recent changes" description={`${changes.length} recorded for this system`} actions={<Button size="xs" variant="ghost" iconRight={<ArrowRight size={12} />} onClick={() => onNavigate('figma-history')}>History</Button>}>
          {changes.length === 0 ? <p className="text-[12.5px] text-ink-3">Token edits, imports and syncs appear here with before and after values.</p> : (
            <ul className="divide-y divide-line text-[12.5px]">{changes.slice(-6).reverse().map((c) => <li key={c.id} className="flex items-center justify-between gap-3 py-1.5"><span className="inline-flex items-center gap-2 truncate"><ScrollText size={12} className="text-ink-4" aria-hidden /><span className="truncate font-mono text-[12px]">{c.path}</span></span><span className="shrink-0 text-ink-3">{formatRelative(c.at)}</span></li>)}</ul>
          )}
        </Card>
      </div>
    </>
  )
}
