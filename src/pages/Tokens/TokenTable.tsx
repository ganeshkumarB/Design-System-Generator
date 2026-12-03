import { ArrowLeftRight, Pencil } from 'lucide-react'
import type { TokenType } from '../../types/designSystem'
import { Badge, ColorSwatch, CopyButton } from '../../components/common'
import { TYPE_LABEL, type TokenEntry, type TokenTier } from '../../engine/tokenModel'
import { cx } from '../../utils/format'

export { TYPE_LABEL }

const TYPE_TONE: Record<TokenType, 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info'> = {
  color: 'accent', dimension: 'info', fontFamily: 'neutral', fontWeight: 'neutral', number: 'neutral', shadow: 'warning', typography: 'neutral', opacity: 'neutral', zIndex: 'neutral', border: 'info',
}

export const TIER_LABEL: Record<TokenTier, string> = { primitive: 'Primitive', semantic: 'Semantic', component: 'Component', custom: 'Custom' }
const TIER_TONE: Record<TokenTier, 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info'> = { primitive: 'neutral', semantic: 'accent', component: 'info', custom: 'success' }

export function ResolvedValue({ token, compact }: { token: TokenEntry; compact?: boolean }) {
  switch (token.type) {
    case 'color':
      return (
        <span className="inline-flex items-center gap-2">
          <ColorSwatch color={token.resolved} size={16} rounded={4} />
          <span className="font-mono text-[12px] uppercase text-ink">{token.resolved}</span>
        </span>
      )
    case 'shadow':
      return (
        <span className="inline-flex items-center gap-2.5">
          <span aria-hidden className="inline-block h-5 w-8 shrink-0 rounded-[4px] border border-line bg-surface" style={{ boxShadow: token.resolved }} />
          <span className={cx('truncate font-mono text-[11.5px] text-ink-2', compact ? 'max-w-[160px]' : 'max-w-[260px]')} title={token.resolved}>{token.resolved}</span>
        </span>
      )
    case 'fontFamily':
      return <span className="max-w-[220px] truncate text-[12.5px] text-ink" style={{ fontFamily: token.resolved }} title={token.resolved}>{token.resolved.split(',')[0].replace(/["']/g, '')}</span>
    default:
      return <span className="font-mono text-[12px] tabular text-ink">{token.resolved}</span>
  }
}

export function TokenTable({ tokens, selected, onSelect, changed }: { tokens: TokenEntry[]; selected: string | null; onSelect: (path: string) => void; changed: ReadonlySet<string> }) {
  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
      <div className="scrollbar-thin max-h-[calc(100vh-330px)] min-h-[240px] overflow-auto">
        <table className="w-full border-collapse text-[12.5px]">
          <thead className="sticky top-0 z-10 bg-slate-50 shadow-[inset_0_-1px_0_var(--color-line)]">
            <tr className="text-left text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-3">
              <th scope="col" className="h-9 px-4 font-semibold">Token</th>
              <th scope="col" className="h-9 px-3 font-semibold">Tier</th>
              <th scope="col" className="h-9 px-3 font-semibold">Value</th>
              <th scope="col" className="h-9 px-3 font-semibold">Resolved</th>
              <th scope="col" className="h-9 px-3 font-semibold">Type</th>
              <th scope="col" className="h-9 px-3 font-semibold"><span className="inline-flex items-center gap-1"><ArrowLeftRight size={11} aria-hidden />Refs</span></th>
              <th scope="col" className="h-9 px-3 font-semibold"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {tokens.map((t) => {
              const isSel = t.path === selected
              return (
                <tr
                  key={t.path}
                  onClick={() => onSelect(t.path)}
                  className={cx('h-9 cursor-pointer border-b border-line last:border-b-0', isSel ? 'bg-accent-50/70' : 'hover:bg-slate-50/70')}
                  aria-selected={isSel}
                >
                  <td className="max-w-[320px] whitespace-nowrap px-4">
                    <button type="button" onClick={(e) => { e.stopPropagation(); onSelect(t.path) }} className="flex max-w-full flex-col items-start text-left outline-none focus-visible:ring-2 focus-visible:ring-accent-500">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate font-mono text-[12px] text-ink">{t.path}</span>
                        {changed.has(t.path) && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-500" title="Differs from the generated default" />}
                      </span>
                      {t.description && <span className="truncate text-[11px] text-ink-4">{t.description}</span>}
                    </button>
                  </td>
                  <td className="whitespace-nowrap px-3"><Badge tone={TIER_TONE[t.tier]}>{TIER_LABEL[t.tier]}</Badge></td>
                  <td className="whitespace-nowrap px-3">
                    {t.references.length > 0 ? (
                      <span className="inline-flex h-5 items-center rounded-[6px] border border-accent-200 bg-accent-50 px-2 font-mono text-[11px] text-accent-700" title={`References ${t.references.join(', ')}`}>{t.value}</span>
                    ) : (
                      <span className="inline-block max-w-[200px] truncate align-middle font-mono text-[12px] text-ink-2" title={t.value}>{t.value}</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3"><ResolvedValue token={t} compact /></td>
                  <td className="whitespace-nowrap px-3"><Badge tone={TYPE_TONE[t.type]}>{TYPE_LABEL[t.type]}</Badge></td>
                  <td className="whitespace-nowrap px-3 font-mono text-[11.5px] tabular text-ink-3">
                    {t.references.length > 0 && <span title={`Points at ${t.references.join(', ')}`}>→ {t.references.length}</span>}
                    {t.references.length > 0 && t.referencedBy.length > 0 && ' · '}
                    {t.referencedBy.length > 0 && <span title={`Referenced by ${t.referencedBy.length} token${t.referencedBy.length === 1 ? '' : 's'}`}>← {t.referencedBy.length}</span>}
                    {t.references.length === 0 && t.referencedBy.length === 0 && <span className="text-ink-4">—</span>}
                  </td>
                  <td className="whitespace-nowrap px-3" onClick={(e) => e.stopPropagation()}>
                    <span className="inline-flex items-center gap-0.5">
                      <CopyButton value={t.resolved} label={`Copy ${t.resolved}`} compact size="xs" />
                      <button type="button" onClick={() => onSelect(t.path)} aria-label={`Edit ${t.path}`} title="Edit" className="inline-flex h-6 w-6 items-center justify-center rounded-full text-ink-3 hover:bg-slate-100 hover:text-ink"><Pencil size={13} /></button>
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
