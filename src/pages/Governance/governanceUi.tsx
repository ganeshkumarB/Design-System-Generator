import type { ReactNode } from 'react'
import { ChevronDown, CircleHelp, ShieldCheck, TriangleAlert } from 'lucide-react'
import type { PageProps } from '../../App'
import type { Certainty } from '../../governance/drift'
import type { Severity } from '../../governance/rules'
import { parseColour } from '../../governance/values'
import { Badge, PageHeader } from '../../components/common'
import { cx } from '../../utils/format'
import { GoLink, ScanBar, ScanGate, type HeaderText } from '../Codebase/codebaseUi'
import { useGovernance, type GovernanceContext } from './useGovernance'
import { CERTAINTY_HELP, CERTAINTY_LABEL, gvHref } from './shared'
import type { ScanResult, ScanSummary } from '../../codebase/types'


export type ReadyContext = GovernanceContext & { scan: ScanResult; summaries: ScanSummary[] }

/** Pages that need a scan: the codebase's loading, empty and error states, then the page with governance context */
export function GovernanceGate({ header, onNavigate, children }: { header: HeaderText; onNavigate: PageProps['onNavigate']; children: (ctx: ReadyContext) => ReactNode }) {
  const { ctx, codebase } = useGovernance()
  return (
    <ScanGate header={header} onNavigate={onNavigate}>
      {() => (ctx.scan ? <>{children({ ...ctx, scan: ctx.scan, summaries: codebase.summaries })}</> : null)}
    </ScanGate>
  )
}

/** What every number is measured against: the active system and whether the rules are its defaults */
export function StandardLine({ ctx, onGo, className }: { ctx: GovernanceContext; onGo: PageProps['onGo']; className?: string }) {
  return (
    <p className={cx('mb-6 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] leading-5 text-ink-3', className)}>
      <ShieldCheck size={13} aria-hidden className="shrink-0" />
      <span>Compared with <span className="font-medium text-ink-2">{ctx.ds.name}</span> · {ctx.theme.name} · {ctx.customRules ? 'your rules' : 'default rules'}</span>
      <GoLink href={gvHref.rules()} onGo={onGo}>{ctx.customRules ? 'Review' : 'Edit'}</GoLink>
    </p>
  )
}

export function GovernanceHeader({ header, ctx, onGo, summaries, actions }: { header: HeaderText; ctx: ReadyContext; onGo: PageProps['onGo']; summaries: ScanSummary[]; actions?: ReactNode }) {
  return (
    <>
      <PageHeader title={header.title} description={header.description} actions={actions} />
      <ScanBar scan={ctx.scan} summaries={summaries} className="mb-2" />
      {!ctx.scan.tokens && (
        <p role="note" title="Token definitions, package dependencies, @deprecated tags and where each style value came from are missing from scans made before governance data was recorded."
          className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] leading-5 text-amber-900">
          <TriangleAlert size={14} aria-hidden className="shrink-0 text-amber-600" />
          <span className="min-w-0 flex-1">Older scan: some results are incomplete.</span>
          <GoLink href="#/cb-sources" onGo={onGo}>Scan again</GoLink>
        </p>
      )}
      <StandardLine ctx={ctx} onGo={onGo} />
    </>
  )
}

export function CertaintyBadge({ certainty, severity }: { certainty: Certainty; severity?: Severity }) {
  const tone = certainty === 'possible' ? 'info' : severity === 'warning' ? 'warning' : 'danger'
  return <span title={CERTAINTY_HELP[certainty]}><Badge tone={tone}>{CERTAINTY_LABEL[certainty]}</Badge></span>
}

/** A value, with a swatch when it is a colour */
export function ValueText({ value, className }: { value: string; className?: string }) {
  const colour = parseColour(value)
  return (
    <span className={cx('inline-flex min-w-0 max-w-full items-center gap-1.5 font-mono text-[11.5px] [overflow-wrap:anywhere]', className)}>
      {colour && <span aria-hidden className="h-3 w-3 shrink-0 rounded-[3px] border border-line-strong" style={{ background: colour.hex, opacity: colour.alpha ?? 1 }} />}
      {value}
    </span>
  )
}

/** A horizontal bar; the number beside it carries the meaning, the bar only helps compare rows */
export function Bar({ value, tone = 'accent', label }: { value: number; tone?: 'accent' | 'danger' | 'warning' | 'neutral'; label: string }) {
  const fill = tone === 'danger' ? 'bg-red-500' : tone === 'warning' ? 'bg-amber-500' : tone === 'neutral' ? 'bg-ink-3' : 'bg-accent-600'
  return (
    <span role="img" aria-label={label} className="block h-1.5 w-full overflow-hidden rounded-full bg-line">
      <span className={cx('block h-full rounded-full', fill)} style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` }} />
    </span>
  )
}


/** Short explainer box at the top of a page section */
export function Note({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'warning' }) {
  return <p className={cx('rounded-card border px-4 py-3 text-[12.5px] leading-[1.55]', tone === 'warning' ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-line bg-surface-2 text-ink-2')}>{children}</p>
}

/** The fine print of a page, closed until someone asks: "How this works" */
export function HowItWorks({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <details className={cx('group mt-10 border-t border-line pt-4 text-[12.5px] leading-[1.6] text-ink-3', className)}>
      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-control px-1 py-0.5 font-medium text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
        <CircleHelp size={14} aria-hidden />How this works<ChevronDown size={13} aria-hidden className="motion-safe:transition-transform group-open:rotate-180" />
      </summary>
      <div className="mt-2 max-w-[720px] space-y-2">{children}</div>
    </details>
  )
}
