import { ChevronRight, Info, TriangleAlert } from 'lucide-react'
import type { PageProps } from '../../App'
import { Badge, Button, ColorSwatch } from '../../components/common'
import type { CopilotRecommendation } from '../../copilot/recommend'
import { SOURCE_LABEL } from '../../copilot/recommend'
import { INTENT_LABEL, type Block, type Interpretation } from '../../copilot/types'
import type { CodebaseAnswer } from '../../copilot/codebase'
import type { SystemAnswer } from '../../copilot/system'
import { cx } from '../../utils/format'
import { FilePath, GoLink } from '../Codebase/codebaseUi'

export function InterpretationView({ i }: { i: Interpretation }) {
  return (
    <details className="group rounded-control border border-line bg-slate-50/60 text-[12px] text-ink-2">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-1.5 [&::-webkit-details-marker]:hidden">
        <ChevronRight size={12} aria-hidden className="transition-transform group-open:rotate-90 motion-reduce:transition-none" />
        <span className="shrink-0 whitespace-nowrap font-medium text-ink">{INTENT_LABEL[i.intent]}</span>
        <span className="min-w-0 truncate text-ink-3">· read by rules: {i.reason}</span>
      </summary>
      <div className="space-y-2 border-t border-line px-3 py-2">
        {i.evidence.length > 0 && (
          <div>
            <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-4">Matched</p>
            <ul className="flex flex-wrap gap-1.5">
              {i.evidence.map((e, n) => <li key={n} className="rounded-[6px] border border-line bg-surface px-2 py-0.5"><span className="text-ink-3">{e.field}:</span> <span className="text-ink">{e.value}</span> <span className="text-ink-4">from “{e.phrase}”</span></li>)}
            </ul>
          </div>
        )}
        {i.assumptions.length > 0 && <div><p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-4">Assumed</p><ul className="list-disc space-y-0.5 pl-4">{i.assumptions.map((a) => <li key={a}>{a}</li>)}</ul></div>}
        {i.unused.length > 0 && <p><span className="text-ink-3">Not used by any rule:</span> {i.unused.map((w) => <code key={w} className="mr-1 rounded bg-slate-100 px-1">{w}</code>)}</p>}
        <p className="text-ink-4">The copilot matches keywords and phrases; it is not a language model.</p>
      </div>
    </details>
  )
}

function AnswerView({ answer, scope, onGo }: { answer: CodebaseAnswer | SystemAnswer; scope: 'codebase' | 'system'; onGo: PageProps['onGo'] }) {
  return (
    <div className="rounded-control border border-line bg-surface">
      <div className="border-b border-line px-3 py-2">
        <div className="flex flex-wrap items-center gap-2"><h3 className="text-[13.5px] font-semibold text-ink">{answer.title}</h3><Badge tone={scope === 'codebase' ? 'accent' : 'neutral'}>{scope === 'codebase' ? 'From the scan' : 'From the design system'}</Badge></div>
        <p className="mt-1 text-[13px] text-ink-2">{answer.summary}</p>
      </div>
      {answer.items.length > 0 && (
        <ul className="divide-y divide-line">
          {answer.items.map((it, n) => (
            <li key={`${it.label}-${n}`} className="flex flex-wrap items-start gap-x-3 gap-y-1 px-3 py-2 text-[12.5px]">
              {it.swatch && <ColorSwatch color={it.swatch} size={16} />}
              <div className="min-w-0 flex-1">
                {it.href ? <GoLink href={it.href} onGo={onGo} className="font-medium text-ink hover:underline">{it.label}</GoLink> : <span className="font-medium text-ink">{it.label}</span>}
                {it.detail && <p className="text-ink-3">{it.detail}</p>}
              </div>
              {it.sources.length > 0 && <div className="flex max-w-full flex-col items-start gap-0.5">{it.sources.slice(0, 3).map((s, k) => <FilePath key={k} path={s.file} line={s.line} max={48} />)}</div>}
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-0.5 border-t border-line bg-slate-50/60 px-3 py-2 text-[11.5px] text-ink-3">
        <p><span className="font-medium text-ink-2">How:</span> {answer.method}</p>
        {answer.caveats.map((c) => <p key={c}>{c}</p>)}
      </div>
    </div>
  )
}

const PRIORITY_TONE = { high: 'danger', medium: 'warning', low: 'neutral' } as const

function RecommendationsView({ items, onGo, onPropose }: { items: CopilotRecommendation[]; onGo: PageProps['onGo']; onPropose: (r: CopilotRecommendation) => void }) {
  return (
    <ol className="space-y-2">
      {items.map((r, n) => (
        <li key={r.id} className="rounded-control border border-line bg-surface p-3">
          <div className="flex flex-wrap items-start gap-2">
            <span className="mt-0.5 font-mono text-[11px] text-ink-4">{n + 1}</span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5"><h3 className="text-[13.5px] font-semibold text-ink">{r.title}</h3><Badge tone={PRIORITY_TONE[r.priority]}>{r.priority}</Badge><Badge>{SOURCE_LABEL[r.source]}</Badge></div>
              <p className="mt-1 text-[12.5px] text-ink-2"><span className="font-medium text-ink">Why:</span> {r.reasoning}</p>
              <details className="mt-1 text-[12px] text-ink-3">
                <summary className="cursor-pointer text-ink-2">Evidence ({r.evidence.length})</summary>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 font-mono text-[11.5px]">{r.evidence.map((e) => <li key={e} className="break-words">{e}</li>)}</ul>
              </details>
              <div className="mt-2 flex flex-wrap gap-2">
                {r.operation && <Button size="xs" variant="subtle" onClick={() => onPropose(r)}>Prepare the change</Button>}
                {r.href && <GoLink href={r.href} onGo={onGo} className="inline-flex h-7 items-center rounded-[6px] px-2.5 text-[12px] text-ink-2 hover:bg-slate-100">Open {SOURCE_LABEL[r.source]}</GoLink>}
              </div>
            </div>
          </div>
        </li>
      ))}
    </ol>
  )
}

export function BlockView({ block, onGo, onPrompt, onPropose, renderProposal }: { block: Block; onGo: PageProps['onGo']; onPrompt: (p: string) => void; onPropose: (r: CopilotRecommendation) => void; renderProposal: (id: string) => React.ReactNode }) {
  switch (block.type) {
    case 'text': return <p className="whitespace-pre-line text-[13.5px] leading-[1.55] text-ink">{block.text}</p>
    case 'interpretation': return <InterpretationView i={block.interpretation} />
    case 'answer': return <AnswerView answer={block.answer} scope={block.scope} onGo={onGo} />
    case 'recommendations': return <RecommendationsView items={block.items} onGo={onGo} onPropose={onPropose} />
    case 'proposal': return <>{renderProposal(block.proposalId)}</>
    case 'suggestions': return <PromptChips prompts={block.prompts} onPrompt={onPrompt} />
    case 'notice': return (
      <p className={cx('flex items-start gap-2 rounded-control border px-3 py-2 text-[12.5px]', block.tone === 'warning' ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-line bg-slate-50 text-ink-2')}>
        {block.tone === 'warning' ? <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden /> : <Info size={14} className="mt-0.5 shrink-0" aria-hidden />}{block.text}
      </p>
    )
  }
}

export function PromptChips({ prompts, onPrompt, label = 'Try', row }: { prompts: string[]; onPrompt: (p: string) => void; label?: string; /** One line that scrolls sideways, for the composer */ row?: boolean }) {
  return (
    <div className={cx('flex items-center gap-1.5', row ? 'flex-nowrap overflow-x-auto pb-0.5' : 'flex-wrap')} role="group" aria-label="Suggested prompts">
      <span className="shrink-0 text-[11.5px] text-ink-4">{label}</span>
      {prompts.map((p) => <button key={p} type="button" onClick={() => onPrompt(p)} className={cx('rounded-full border border-line bg-surface px-2.5 py-1 text-left text-[12px] text-ink-2 hover:border-line-strong hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-500', row && 'shrink-0 whitespace-nowrap')}>{p}</button>)}
    </div>
  )
}
