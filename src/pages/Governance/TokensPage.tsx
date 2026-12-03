import { useDeferredValue, useMemo, useState } from 'react'
import type { PageProps } from '../../App'
import { FAMILY_LABEL, type ValueFamily } from '../../governance/collect'
import type { HardcodedValue, ProductToken, SystemTokenUse } from '../../governance/tokens'
import { Badge, SearchInput, Select, Tabs } from '../../components/common'
import { readQueryParamOnce } from '../../hooks/useQueryParam'
import { ComponentLink, Fact, FilePath, GoLink, Pager } from '../Codebase/codebaseUi'
import { pageSlice, plural } from '../Codebase/helpers'
import { GovernanceGate, GovernanceHeader, Note, ValueText, type ReadyContext } from './governanceUi'
import { gvHref } from './shared'

const HEADER = {
  title: 'Token usage',
  description: 'Which tokens the product defines and uses, where each is used, which design system tokens it references, and hard-coded values an existing token could replace.',
}
type Tab = 'product' | 'system' | 'hardcoded'
const TABS: Tab[] = ['product', 'system', 'hardcoded']
const PER_PAGE = 50
type Props = { ctx: ReadyContext; onGo: PageProps['onGo']; query: string }

function Users({ ids, ctx, onGo }: { ids: string[]; ctx: ReadyContext; onGo: PageProps['onGo'] }) {
  const byId = new Map(ctx.scan.components.map((c) => [c.id, c]))
  if (!ids.length) return <span className="text-ink-3">None</span>
  return <span className="flex flex-wrap gap-x-2 gap-y-0.5">{ids.slice(0, 5).map((id) => { const c = byId.get(id); return c ? <ComponentLink key={id} component={c} onGo={onGo} /> : null })}{ids.length > 5 && <span className="tabular text-ink-3">+{ids.length - 5}</span>}</span>
}

const matches = (terms: string[], hay: string) => terms.every((t) => hay.toLowerCase().includes(t))

function ProductTable({ ctx, onGo, query }: Props) {
  const [state, setState] = useState<'all' | 'used' | 'unused' | 'undefined'>('all')
  const [page, setPage] = useState(1)
  const moduleName = new Map(ctx.scan.modules.map((m) => [m.id, m.name]))
  const rows = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
    return ctx.g.tokens!.product.filter((t) => (state === 'all' || (state === 'undefined' ? t.undefined : state === 'unused' ? !t.undefined && !t.users.length : t.users.length > 0)) && matches(terms, `${t.name} ${t.value} ${t.resolved}`))
  }, [ctx.g.tokens, state, query])
  const slice = pageSlice(rows, page, PER_PAGE)
  if (!ctx.g.tokens!.definitionsAvailable) return <Note tone="warning">This scan was made before token definitions were recorded. Scan the project again from Sources to see the tokens it defines; references are still counted below.</Note>
  return (
    <div className="rounded-card border border-line bg-surface shadow-card">
      {ctx.g.standards.tailwindConfig && <p className="border-b border-line px-4 py-2.5 text-[12px] text-ink-2">The project has a tailwind.config, which the scan does not read. Tokens listed as not used may be used through it, for example <code className="font-mono text-[11px]">hsl(var(--accent))</code> behind a <code className="font-mono text-[11px]">bg-accent</code> class.</p>}
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
        <Select aria-label="Show" selectSize="sm" className="w-[200px]" value={state} onChange={(e) => { setState(e.target.value as typeof state); setPage(1) }} options={[{ value: 'all', label: 'All product tokens' }, { value: 'used', label: 'Used by components' }, { value: 'unused', label: 'Defined, not used' }, { value: 'undefined', label: 'Used, not defined' }]} />
        <span className="tabular text-[12px] text-ink-3">{plural(rows.length, 'token')}</span>
      </div>
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-[12.5px]">
            <thead className="border-b border-line text-[11.5px] text-ink-3"><tr>
              <th scope="col" className="px-4 py-2 font-medium">Token</th><th scope="col" className="px-4 py-2 font-medium">Value</th><th scope="col" className="px-4 py-2 font-medium">Defined in</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">References</th><th scope="col" className="px-4 py-2 font-medium">Components</th><th scope="col" className="px-4 py-2 font-medium">Modules</th><th scope="col" className="px-4 py-2 font-medium">Design token</th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {slice.items.map((t: ProductToken) => (
                <tr key={t.name}>
                  <th scope="row" className="px-4 py-2 align-top font-mono text-[11.5px] font-medium text-ink">{t.name}{t.undefined && <span className="ml-2 font-sans"><Badge tone="danger">Not defined</Badge></span>}{!t.undefined && !t.users.length && <span className="ml-2 font-sans"><Badge>Unused</Badge></span>}</th>
                  <td className="max-w-[200px] px-4 py-2 align-top">{t.undefined ? <span className="text-ink-3">–</span> : <><ValueText value={t.value} />{t.resolved !== t.value && <span className="block text-[11px] text-ink-3">→ <ValueText value={t.resolved} /></span>}</>}</td>
                  <td className="max-w-[260px] px-4 py-2 align-top">{t.definitions.slice(0, 3).map((d, i) => <span key={i} className="block"><FilePath path={d.file} line={d.line} max={30} /> <span className="font-mono text-[11px] text-ink-3">{d.selector || 'top level'}</span></span>)}{t.definitions.length > 3 && <span className="text-[11px] text-ink-3">+{t.definitions.length - 3} more</span>}</td>
                  <td className="tabular px-4 py-2 text-right align-top">{t.references.toLocaleString()}</td>
                  <td className="max-w-[240px] px-4 py-2 align-top"><Users ids={t.users.map((u) => u.componentId)} ctx={ctx} onGo={onGo} /></td>
                  <td className="max-w-[160px] px-4 py-2 align-top text-ink-2">{t.modules.map((m) => moduleName.get(m) ?? m).slice(0, 3).join(', ') || '–'}{t.modules.length > 3 && ` +${t.modules.length - 3}`}</td>
                  <td className="px-4 py-2 align-top">{t.mapsTo ? <span className="font-mono text-[11.5px]">{t.mapsTo.path}{t.mapsTo.match === 'close' && <span className="ml-1 font-sans text-ink-3">(close)</span>}</span> : <span className="text-ink-3">No match</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="px-4 py-8 text-center text-[12.5px] text-ink-2">No product tokens match.</p>}
      <Pager {...slice} total={rows.length} noun="Tokens" onPage={setPage} />
    </div>
  )
}

function SystemTable({ ctx, onGo, query }: Props) {
  const [state, setState] = useState<'referenced' | 'copied' | 'all'>('referenced')
  const [page, setPage] = useState(1)
  const rows = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
    return ctx.g.tokens!.system.filter((t) => (state === 'all' || (state === 'referenced' ? t.references > 0 : t.copies > 0)) && matches(terms, `${t.path} ${t.cssVar} ${t.value}`))
      .sort((a, b) => b.references - a.references || b.copies - a.copies || a.path.localeCompare(b.path))
  }, [ctx.g.tokens, state, query])
  const slice = pageSlice(rows, page, PER_PAGE)
  return (
    <div className="rounded-card border border-line bg-surface shadow-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
        <Select aria-label="Show" selectSize="sm" className="w-[240px]" value={state} onChange={(e) => { setState(e.target.value as typeof state); setPage(1) }} options={[{ value: 'referenced', label: 'Referenced by the product' }, { value: 'copied', label: 'Value copied as a literal' }, { value: 'all', label: `Every token in ${ctx.ds.name}` }]} />
        <span className="tabular text-[12px] text-ink-3">{plural(rows.length, 'token')}</span>
      </div>
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[12.5px]">
            <thead className="border-b border-line text-[11.5px] text-ink-3"><tr>
              <th scope="col" className="px-4 py-2 font-medium">Design token</th><th scope="col" className="px-4 py-2 font-medium">Value</th><th scope="col" className="px-4 py-2 text-right font-medium">References</th>
              <th scope="col" className="px-4 py-2 font-medium">Components</th><th scope="col" className="px-4 py-2 text-right font-medium">Literal copies</th><th scope="col" className="px-4 py-2 font-medium">Same value in product tokens</th><th scope="col" className="px-4 py-2"><span className="sr-only">Impact</span></th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {slice.items.map((t: SystemTokenUse) => (
                <tr key={t.path}>
                  <th scope="row" className="px-4 py-2 align-top"><span className="block font-mono text-[11.5px] font-medium text-ink">{t.path}</span><span className="block font-mono text-[11px] text-ink-3">{t.cssVar}</span></th>
                  <td className="px-4 py-2 align-top"><ValueText value={t.value} /></td>
                  <td className="tabular px-4 py-2 text-right align-top">{t.references.toLocaleString()}</td>
                  <td className="max-w-[240px] px-4 py-2 align-top"><Users ids={t.users} ctx={ctx} onGo={onGo} /></td>
                  <td className="tabular px-4 py-2 text-right align-top">{t.copies.toLocaleString()}</td>
                  <td className="max-w-[200px] px-4 py-2 align-top font-mono text-[11px] text-ink-2">{t.productTokens.slice(0, 4).join(', ') || <span className="font-sans text-ink-3">–</span>}</td>
                  <td className="px-4 py-2 align-top"><GoLink href={gvHref.impact({ t: t.path })} onGo={onGo}>Impact</GoLink></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="px-4 py-8 text-center text-[12.5px] text-ink-2">{state === 'referenced' ? `The product does not reference ${ctx.ds.name}'s CSS variables by name. Its own tokens and literal values are compared with the system on the other tabs.` : 'No tokens match.'}</p>}
      <Pager {...slice} total={rows.length} noun="Tokens" onPage={setPage} />
    </div>
  )
}

function HardcodedTable({ ctx, onGo, query }: Props) {
  const [family, setFamily] = useState<ValueFamily | 'all'>('all')
  const [mappable, setMappable] = useState<'all' | 'mappable' | 'none'>('mappable')
  const [page, setPage] = useState(1)
  const families = useMemo(() => [...new Set(ctx.g.tokens!.hardcoded.map((h) => h.family))], [ctx.g.tokens])
  const rows = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
    return ctx.g.tokens!.hardcoded.filter((h) => (family === 'all' || h.family === family) && (mappable === 'all' || (mappable === 'mappable' ? !!h.suggestion : !h.suggestion)) && matches(terms, `${h.value} ${h.example} ${h.suggestion?.name ?? ''} ${h.files.join(' ')}`))
  }, [ctx.g.tokens, family, mappable, query])
  const slice = pageSlice(rows, page, PER_PAGE)
  return (
    <div className="rounded-card border border-line bg-surface shadow-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
        <Select aria-label="Value type" selectSize="sm" className="w-[170px]" value={family} onChange={(e) => { setFamily(e.target.value as ValueFamily | 'all'); setPage(1) }} options={[{ value: 'all', label: 'All value types' }, ...families.map((f) => ({ value: f, label: FAMILY_LABEL[f] }))]} />
        <Select aria-label="Token match" selectSize="sm" className="w-[220px]" value={mappable} onChange={(e) => { setMappable(e.target.value as typeof mappable); setPage(1) }} options={[{ value: 'mappable', label: 'A token holds this value' }, { value: 'none', label: 'No token holds it' }, { value: 'all', label: 'All hard-coded values' }]} />
        <span className="tabular text-[12px] text-ink-3">{plural(rows.length, 'distinct value')}</span>
      </div>
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[12.5px]">
            <thead className="border-b border-line text-[11.5px] text-ink-3"><tr>
              <th scope="col" className="px-4 py-2 font-medium">Value</th><th scope="col" className="px-4 py-2 text-right font-medium">Times</th><th scope="col" className="px-4 py-2 font-medium">Properties</th>
              <th scope="col" className="px-4 py-2 font-medium">Components</th><th scope="col" className="px-4 py-2 font-medium">Files</th><th scope="col" className="px-4 py-2 font-medium">Could use</th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {slice.items.map((h: HardcodedValue) => (
                <tr key={h.id}>
                  <th scope="row" className="max-w-[220px] px-4 py-2 align-top font-normal"><ValueText value={h.example} /><span className="block text-[11px] text-ink-3">{FAMILY_LABEL[h.family]}</span></th>
                  <td className="tabular px-4 py-2 text-right align-top">{h.count.toLocaleString()}</td>
                  <td className="max-w-[160px] px-4 py-2 align-top font-mono text-[11px] text-ink-2">{h.props.slice(0, 4).join(', ')}</td>
                  <td className="max-w-[240px] px-4 py-2 align-top"><Users ids={h.components} ctx={ctx} onGo={onGo} /></td>
                  <td className="max-w-[220px] px-4 py-2 align-top">{h.files.slice(0, 2).map((f) => <span key={f} className="block"><FilePath path={f} max={30} /></span>)}{h.files.length > 2 && <span className="text-[11px] text-ink-3">+{h.files.length - 2} more</span>}</td>
                  <td className="px-4 py-2 align-top">{h.suggestion ? <><span className="block font-mono text-[11.5px] text-ink">{h.suggestion.name}</span><span className="block text-[11px] text-ink-3">{h.suggestion.source === 'product' ? 'Product token' : 'Design token'} · {h.suggestion.match === 'exact' ? 'same value' : `close: ${h.suggestion.value}`}</span></> : <span className="text-ink-3">No token holds it</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="px-4 py-8 text-center text-[12.5px] text-ink-2">No hard-coded values match.</p>}
      <Pager {...slice} total={rows.length} noun="Values" onPage={setPage} />
    </div>
  )
}

function Body({ ctx, onGo }: { ctx: ReadyContext; onGo: PageProps['onGo'] }) {
  const [tab, setTab] = useState<Tab>(() => { const t = readQueryParamOnce('tab'); return TABS.includes(t as Tab) ? (t as Tab) : 'product' })
  const [query, setQuery] = useState('')
  const deferred = useDeferredValue(query)
  const s = ctx.g.tokens!.summary
  return (
    <>
      <dl className="mb-4 grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(170px, 100%), 1fr))' }}>
        <Fact label="Product tokens" value={s.productTokens.toLocaleString()} note={`${s.unusedProductTokens.toLocaleString()} not used by a component`} />
        <Fact label="Used, not defined" value={s.undefinedReferences.toLocaleString()} note="Referenced, defined nowhere in the scan" />
        <Fact label="Design tokens referenced" value={s.systemTokensReferenced.toLocaleString()} note={`By ${ctx.ds.name} CSS variable name`} />
        <Fact label="Values through tokens" value={s.tokenisedValues.toLocaleString()} note={`${s.literalValues.toLocaleString()} written as literals`} />
        <Fact label="Literals a token could replace" value={s.mappable.toLocaleString()} note="Distinct values with an exact or close token" />
      </dl>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <Tabs ariaLabel="Token views" value={tab} onChange={setTab} items={[{ id: 'product', label: 'Product tokens', count: s.productTokens }, { id: 'system', label: 'Design system tokens', count: s.systemTokensReferenced }, { id: 'hardcoded', label: 'Hard-coded values', count: ctx.g.tokens!.hardcoded.length }]} />
        <SearchInput className="w-[260px] max-w-full" value={query} onChange={setQuery} placeholder="Search tokens and values" ariaLabel="Search tokens and values" />
      </div>
      {tab === 'product' && <ProductTable ctx={ctx} onGo={onGo} query={deferred} />}
      {tab === 'system' && <SystemTable ctx={ctx} onGo={onGo} query={deferred} />}
      {tab === 'hardcoded' && <HardcodedTable ctx={ctx} onGo={onGo} query={deferred} />}
    </>
  )
}

export default function TokensPage({ onNavigate, onGo }: PageProps) {
  return (
    <GovernanceGate header={HEADER} onNavigate={onNavigate}>
      {(ctx) => (
        <>
          <GovernanceHeader header={HEADER} ctx={ctx} onGo={onGo} summaries={ctx.summaries} />
          <Body ctx={ctx} onGo={onGo} />
          <div className="mt-6"><Note>Tokens are CSS custom properties and SCSS variables defined in the scanned files. A hard-coded value is matched to a token when the values are equal after normalising (hex case, rem at the rules' base size); "close" means within a small colour distance or half a pixel. Suggestions are not applied: the code is never changed.</Note></div>
        </>
      )}
    </GovernanceGate>
  )
}
