import { useState, type ReactNode } from 'react'
import { ChevronDown, ExternalLink, Moon, Sun } from 'lucide-react'
import type { AffectedItem, AuditCategory, AuditIssue, Severity } from '../../intelligence'
import { Badge } from '../../components/common'
import { CATEGORY_LABEL, SEVERITY_LABEL } from '../../intelligence/report'
import { cx } from '../../utils/format'

export { CATEGORY_LABEL, SEVERITY_LABEL }

export const SEVERITY_TONE: Record<Severity, 'danger' | 'warning' | 'info'> = { critical: 'danger', warning: 'warning', suggestion: 'info' }
export const SEVERITIES: Severity[] = ['critical', 'warning', 'suggestion']
export const CATEGORIES: AuditCategory[] = ['accessibility', 'color', 'typography', 'spacing', 'radius-elevation', 'components', 'tokens']

export function affectedHref(a: AffectedItem): string {
  if (a.kind === 'component') return `#/components?c=${encodeURIComponent(a.id)}`
  if (a.kind === 'theme') return '#/themes'
  return `#/tokens?t=${encodeURIComponent(a.id)}`
}

export function AffectedChips({ items, max = 6 }: { items: AffectedItem[]; max?: number }) {
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, max)
  return (
    <ul className="flex flex-wrap items-center gap-1" aria-label="Affected">
      {shown.map((a) => (
        <li key={`${a.kind}-${a.id}`}>
          <a href={affectedHref(a)} className={cx('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] hover:bg-slate-100', a.kind === 'component' ? 'border-sky-200 bg-sky-50 text-sky-800' : a.kind === 'theme' ? 'border-line bg-slate-50 text-ink-2' : 'border-accent-200 bg-accent-50 text-accent-700')}>
            {a.kind === 'theme' && (a.id === 'dark' ? <Moon size={10} aria-hidden /> : <Sun size={10} aria-hidden />)}
            {a.label}
            <ExternalLink size={9} aria-hidden className="opacity-60" />
          </a>
        </li>
      ))}
      {items.length > max && !all && <li><button type="button" onClick={() => setAll(true)} className="rounded-[6px] px-2 py-0.5 text-[11px] text-ink-3 hover:bg-slate-100">+{items.length - max} more</button></li>}
    </ul>
  )
}

export function IssueCard({ issue, actions, defaultOpen = false }: { issue: AuditIssue; actions?: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <li className="rounded-card border border-line bg-surface">
      <div className="flex items-start gap-3 px-4 py-3">
        <Badge tone={SEVERITY_TONE[issue.severity]} className="mt-0.5 w-[88px] shrink-0 justify-center">{SEVERITY_LABEL[issue.severity]}</Badge>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-[13.5px] font-semibold text-ink">{issue.title}</h3>
            <span className="text-[11.5px] text-ink-4">{CATEGORY_LABEL[issue.category]}{issue.themeId ? ` · ${issue.themeId} theme` : ''}</span>
          </div>
          <p className="mt-0.5 text-[12.5px] leading-[1.5] text-ink-2">{issue.description}</p>
          {issue.affected.length > 0 && <div className="mt-2"><AffectedChips items={issue.affected} /></div>}
          {open && (
            <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 border-t border-line pt-3 text-[12.5px] md:grid-cols-3">
              <div><dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">Why it matters</dt><dd className="mt-0.5 leading-[1.5] text-ink-2">{issue.whyItMatters}</dd></div>
              <div><dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">Recommended solution</dt><dd className="mt-0.5 leading-[1.5] text-ink-2">{issue.recommendation}</dd></div>
              <div><dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">Expected improvement</dt><dd className="mt-0.5 leading-[1.5] text-ink-2">{issue.expectedImprovement}</dd></div>
              {issue.evidence && <div className="md:col-span-3"><dt className="sr-only">Evidence</dt><dd className="font-mono text-[11.5px] text-ink-3">{Object.entries(issue.evidence).map(([k, v]) => `${k}: ${v}`).join(' · ')}</dd></div>}
            </dl>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {actions}
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={open ? 'Hide details' : 'Show details'} className="inline-flex h-7 w-7 items-center justify-center rounded-full text-ink-3 hover:bg-slate-100 hover:text-ink">
            <ChevronDown size={14} className={cx('transition-transform', open && 'rotate-180')} />
          </button>
        </div>
      </div>
    </li>
  )
}

export function StatTile({ label, value, tone, onClick, active }: { label: string; value: number | string; tone?: 'danger' | 'warning' | 'info' | 'neutral' | 'success'; onClick?: () => void; active?: boolean }) {
  const color = tone === 'danger' ? 'text-red-700' : tone === 'warning' ? 'text-amber-700' : tone === 'info' ? 'text-sky-700' : tone === 'success' ? 'text-emerald-700' : 'text-ink'
  const inner = (
    <>
      <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">{label}</span>
      <span className={cx('text-[24px] font-semibold leading-8 tabular', color)}>{value}</span>
    </>
  )
  if (onClick) return <button type="button" onClick={onClick} aria-pressed={active} className={cx('flex flex-col items-start rounded-control border px-3.5 py-2.5 text-left transition-colors', active ? 'border-ink bg-slate-50' : 'border-line bg-surface hover:bg-slate-50')}>{inner}</button>
  return <div className="flex flex-col items-start rounded-control border border-line bg-surface px-3.5 py-2.5">{inner}</div>
}
