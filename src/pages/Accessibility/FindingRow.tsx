import { memo } from 'react'
import { ArrowRight, ChevronRight, ExternalLink, Wand2 } from 'lucide-react'
import { CATEGORY_NAME, SOURCE_LABEL, githubBlobUrl, wcagLabel, type WorkspaceFinding } from '../../accessibility'
import type { ScanResult } from '../../codebase/types'
import { Button, ColorSwatch, CopyButton } from '../../components/common'
import { cx } from '../../utils/format'
import { findingButtonId, findingDomId } from './constants'
import { OutcomeBadge } from './ui'

export interface FindingActions {
  scan: ScanResult | null
  onApplyFix: (f: WorkspaceFinding) => void
  onOpenTheme: (themeId: string, token: string) => void
}

const linkClass = 'inline-flex items-center gap-1 rounded text-[12.5px] font-medium text-accent-700 underline decoration-accent-200 underline-offset-[3px] hover:decoration-accent-700'

function Where({ f }: { f: WorkspaceFinding }) {
  const a = f.affected
  if (a.kind === 'source') return <span className="break-all font-mono text-[11.5px] text-ink-2">{a.label}{a.componentName && <span className="font-sans text-ink-3"> in {a.componentName}</span>}</span>
  if (a.kind === 'component') return <span className="text-ink-2">{a.label}{a.themeName && <span className="text-ink-3"> · {a.themeName}</span>}</span>
  // Token findings are usually titled by the pair itself; do not print it twice
  if (a.label === f.title) return <span className="text-ink-3">{a.themeName ?? 'All themes'}</span>
  return <span className="break-all font-mono text-[11.5px] text-ink-2">{a.label}{a.themeName && <span className="font-sans text-ink-3"> · {a.themeName}</span>}</span>
}

function Ratio({ value }: { value: number | null }) {
  return <span className="font-mono text-[12px] tabular text-ink">{value === null ? 'not measurable' : `${value.toFixed(2)}:1`}</span>
}

function FixReview({ f, onApply }: { f: WorkspaceFinding; onApply: () => void }) {
  const fix = f.fix!
  const side = (label: string, raw: string, hex: string, ratio: number | null) => (
    <div className="min-w-0">
      <dt className="text-[11.5px] font-medium text-ink-3">{label}</dt>
      <dd className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
        <ColorSwatch color={hex} size={18} rounded={4} />
        <span className="break-all font-mono text-[12px] text-ink">{raw || hex}</span>
        <span className="font-mono text-[11.5px] text-ink-3">{hex}</span>
        <Ratio value={ratio} />
      </dd>
    </div>
  )
  return (
    <section aria-label="Suggested fix" className="rounded-[10px] border border-line bg-slate-50 p-3">
      <h4 className="text-[12px] font-semibold text-ink">Suggested fix: <span className="font-mono font-medium">{fix.token}</span> in {fix.themeName}</h4>
      <dl className="mt-2 grid grid-cols-1 items-start gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        {side('Now', fix.before, fix.beforeResolved, fix.beforeRatio)}
        <ArrowRight size={14} aria-hidden className="mt-6 hidden text-ink-3 sm:block" />
        {side('After', fix.value, fix.resolved, fix.ratio)}
      </dl>
      <p className="mt-2 text-[12px] leading-[1.5] text-ink-2">Ratios are against <span className="font-mono">{fix.against}</span>; the floor is {f.contrast?.required ?? ''}:1. Every pair that uses <span className="font-mono">{fix.token}</span> in this theme changes with it and is checked again. Review the result by eye.</p>
      <div className="mt-2.5">
        <Button size="xs" variant="primary" icon={<Wand2 size={12} aria-hidden />} onClick={onApply}>Apply to {fix.themeName}</Button>
      </div>
    </section>
  )
}

function Detail({ f, actions }: { f: WorkspaceFinding; actions: FindingActions }) {
  const a = f.affected
  const github = a.kind === 'source' ? githubBlobUrl(actions.scan, a.file, a.line) : null
  return (
    <div className="flex flex-col gap-3 border-t border-line bg-surface px-4 pb-4 pt-3 sm:pl-[52px]">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="min-w-0">
          <h4 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-3">Why it matters</h4>
          <p className="mt-1 max-w-[68ch] text-[13px] leading-[1.55] text-ink">{f.explanation}</p>
          {f.advisory && <p className="mt-1.5 text-[12.5px] leading-[1.5] text-ink-2">Advisory: this goes beyond what WCAG requires here, so it is never counted as a failure.</p>}
        </div>
        {(f.suggestion || f.snippet) && (
          <div className="min-w-0">
            <h4 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-3">{f.outcome === 'manual' ? 'What to check' : 'Suggested correction'}</h4>
            {f.suggestion && <p className="mt-1 max-w-[68ch] text-[13px] leading-[1.55] text-ink">{f.suggestion}</p>}
            {f.snippet && (
              <div className="mt-1.5 flex items-start gap-1.5">
                <pre tabIndex={0} aria-label={f.source === 'codebase' ? 'Source at this location' : 'Example'} className="scrollbar-thin min-w-0 flex-1 overflow-x-auto rounded-[8px] border border-line bg-slate-50 px-2.5 py-1.5 font-mono text-[12px] leading-[1.5] text-ink"><code>{f.snippet}</code></pre>
                <CopyButton compact size="xs" value={f.snippet} label="Copy code" />
              </div>
            )}
          </div>
        )}
      </div>

      {f.contrast && !f.fix && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-ink-2">
          <ColorSwatch color={f.contrast.fg} size={16} rounded={4} /><span className="font-mono text-[12px]">{f.contrast.fg}</span>
          <span>on</span>
          <ColorSwatch color={f.contrast.bg} size={16} rounded={4} /><span className="font-mono text-[12px]">{f.contrast.bg}</span>
          <span>measures</span><Ratio value={f.contrast.ratio} /><span>against a floor of {f.contrast.required}:1</span>
        </p>
      )}
      {f.fix && <FixReview f={f} onApply={() => actions.onApplyFix(f)} />}

      <dl className="flex flex-wrap gap-x-6 gap-y-1.5 text-[12.5px]">
        <div className="flex gap-1.5"><dt className="text-ink-3">Criterion</dt><dd className="text-ink">{wcagLabel(f.wcag)}{f.alsoWcag?.length ? `; also ${f.alsoWcag.map((c) => c.id).join(', ')}` : ''}</dd></div>
        <div className="flex gap-1.5"><dt className="text-ink-3">Category</dt><dd className="text-ink">{CATEGORY_NAME[f.category]}</dd></div>
        <div className="flex gap-1.5"><dt className="text-ink-3">Source</dt><dd className="text-ink">{SOURCE_LABEL[f.source]}{a.builtIn ? ', built-in library' : ''}</dd></div>
        <div className="flex gap-1.5"><dt className="text-ink-3">Rule</dt><dd className="font-mono text-[12px] text-ink">{f.rule}</dd></div>
      </dl>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {a.kind === 'source' && (
          <span className="inline-flex min-w-0 items-center gap-1">
            <span className="break-all font-mono text-[12px] text-ink">{a.file}:{a.line}{a.column ? `:${a.column}` : ''}</span>
            <CopyButton compact size="xs" value={`${a.file}:${a.line}`} label="Copy file and line" />
          </span>
        )}
        {github && <a href={github} target="_blank" rel="noreferrer" className={linkClass}>View on GitHub<ExternalLink size={11} aria-hidden /><span className="sr-only"> (opens in a new tab)</span></a>}
        {a.href && <a href={a.href} className={linkClass}>{a.kind === 'source' ? `Open ${a.componentName ?? 'component'} in the inventory` : a.kind === 'component' ? (a.builtIn ? `Open ${a.label} in Components` : `Open ${a.label} in the builder`) : `Open ${a.token ?? a.label} in Tokens`}</a>}
        {a.kind === 'token-pair' && a.themeId && a.token && <Button size="xs" variant="secondary" onClick={() => actions.onOpenTheme(a.themeId!, a.token!)}>Edit in Theme Builder ({a.themeName})</Button>}
      </div>
    </div>
  )
}

/** One finding: a disclosure button with outcome, title and location; the panel holds the explanation, correction and links */
export const FindingRow = memo(function FindingRow({ f, open, onToggle, actions, showSource }: { f: WorkspaceFinding; open: boolean; onToggle: (id: string) => void; actions: FindingActions; showSource?: boolean }) {
  const id = findingDomId(f.id)
  return (
    <li className="border-b border-line last:border-b-0">
      <button
        type="button"
        id={findingButtonId(f.id)}
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={() => onToggle(f.id)}
        className={cx('flex w-full items-start gap-2.5 px-4 py-2 text-left motion-safe:transition-colors hover:bg-slate-50', open && 'bg-slate-50')}
      >
        <ChevronRight size={14} aria-hidden className={cx('mt-1 shrink-0 text-ink-3 motion-safe:transition-transform', open && 'rotate-90')} />
        <span className="flex min-w-0 flex-1 flex-col gap-x-3 gap-y-1 sm:flex-row sm:items-start">
          <OutcomeBadge outcome={f.outcome} advisory={f.advisory} className="self-start sm:w-[104px] sm:justify-start" />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-medium leading-5 text-ink">{f.title}</span>
            <span className="block text-[12px] leading-[1.45]"><Where f={f} />{showSource && <span className="text-ink-3"> · {SOURCE_LABEL[f.source]}</span>}</span>
          </span>
          <span className="shrink-0 whitespace-nowrap font-mono text-[11.5px] text-ink-3 sm:pt-0.5"><span className="sr-only">WCAG </span>{f.wcag.id}</span>
        </span>
      </button>
      {open && <div id={`${id}-panel`} role="region" aria-labelledby={findingButtonId(f.id)}><Detail f={f} actions={actions} /></div>}
    </li>
  )
})
