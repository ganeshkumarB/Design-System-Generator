import { useMemo, useState, type ReactNode } from 'react'
import { Link2, Network } from 'lucide-react'
import type { PageProps } from '../../App'
import type { ScanResult, ScannedComponent, TokenRefKind, UsageSite } from '../../codebase/types'
import { Badge, Button, CopyButton, Dialog } from '../../components/common'
import { Chip, ComponentLink, GoLink, SourceRef, StatusBadge } from './codebaseUi'
import { CategorySection, VisualStyleSection } from './ClassificationPanel'
import type { Classification } from '../../codebase/classify'
import { ComponentThumb } from './ComponentThumb'
import { previewPlan } from './previewPlan'
import { SLOT_LABEL } from '../../engine/componentDetect'
import { useDesignSystem } from '../../store/designSystemStore'
import { useDsStyle } from '../../components/common/previewTheme'
import { useFontLoader } from '../../hooks/useFontLoader'
import { KIND_LABEL, STATUS_HELP, TOKEN_KIND_LABEL, cbHref, elementList, exportLabel, groupUsages, moduleName, plural, type ScanIndex } from './helpers'

const SITES_PER_MODULE = 25
const EMPTY_IDS = new Set<string>()
const TOKEN_ORDER: TokenRefKind[] = ['hex-literal', 'css-var', 'theme-path', 'tailwind-class']

function Section({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="border-t border-line py-4">
      <h3 className="mb-2.5 text-[13px] font-semibold text-ink">{title}{count !== undefined && <span className="tabular ml-1.5 font-normal text-ink-3">{count.toLocaleString()}</span>}</h3>
      {children}
    </section>
  )
}

const None = ({ children }: { children: ReactNode }) => <p className="text-[12.5px] text-ink-2">{children}</p>

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11.5px] font-medium text-ink-3">{label}</dt>
      <dd className="mt-0.5 text-[12.5px] text-ink [overflow-wrap:anywhere]">{children}</dd>
    </div>
  )
}

function UsageModule({ scan, index, module, sites }: { scan: ScanResult; index: ScanIndex; module: string; sites: UsageSite[] }) {
  const [all, setAll] = useState(false)
  const shown = all ? sites : sites.slice(0, SITES_PER_MODULE)
  return (
    <li>
      <h4 className="flex items-baseline gap-2 text-[12.5px] font-semibold text-ink">
        {moduleName(index, module)}
        <span className="tabular font-normal text-ink-3">{plural(sites.length, 'usage')}</span>
      </h4>
      <ul className="mt-1 divide-y divide-line rounded-[10px] border border-line">
        {shown.map((u, i) => {
          const inside = u.inComponent ? index.byId.get(u.inComponent) : undefined
          return (
            <li key={`${u.file}:${u.line}:${u.column}:${i}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 px-2.5 py-1">
              <SourceRef source={scan.source} file={u.file} line={u.line} max={64} />
              <span className="text-[11.5px] text-ink-3">
                {inside ? <>in {inside.name}</> : null}
                {u.props.length > 0 && <>{inside ? ', ' : ''}props: <span className="font-mono text-[11px]">{u.props.join(', ')}</span></>}
              </span>
            </li>
          )
        })}
      </ul>
      {sites.length > SITES_PER_MODULE && (
        <Button size="xs" variant="ghost" className="mt-1" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? `Show first ${SITES_PER_MODULE}` : `Show all ${sites.length.toLocaleString()} in ${moduleName(index, module)}`}
        </Button>
      )}
    </li>
  )
}

/**
 * A picture of the component when the code supports one, and an account of where each value in
 * it came from, so a difference from the real screen can be traced. When the code does not
 * support a picture, the reason is shown instead of a generic library component.
 */
function PreviewSection({ c, classification }: { c: ScannedComponent; classification?: Classification }) {
  const { active } = useDesignSystem()
  const vars = useDsStyle(active)
  useFontLoader(active.typography)
  const plan = useMemo(() => previewPlan(c, classification), [c, classification])
  const short = (f: string) => f.split('/').pop()
  return (
    <section className="border-t border-line py-4">
      <h3 className="mb-2.5 text-[13px] font-semibold text-ink">Preview</h3>
      {plan.draw ? (
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_260px]">
          <ComponentThumb c={c} k={classification} ds={active} vars={vars} size="detail" />
          <div className="flex min-w-0 flex-col gap-3 text-[12.5px]">
            <p className="leading-[1.5] text-ink-2">An approximation: the library {plan.name.toLowerCase()} drawn with values from this component's own styles. The code is never run, so its content, icons and layout are not shown.</p>
            <dl className="flex flex-col gap-2">
              <div>
                <dt className="text-[11.5px] font-medium text-ink-3">From the code</dt>
                <dd className="mt-1 flex flex-col gap-1">
                  {plan.fromCode.map((f) => (
                    <span key={f.key} className="flex min-w-0 items-baseline gap-1.5">
                      <span className="shrink-0 text-ink-2">{SLOT_LABEL[f.key]}</span>
                      <span className="inline-flex items-center gap-1 font-mono text-[11.5px] text-ink">
                        {/^#/.test(f.value) && <span aria-hidden className="inline-block size-3 rounded-[3px] border border-line" style={{ background: f.value }} />}
                        {f.value}
                      </span>
                      <span className="min-w-0 truncate font-mono text-[11px] text-ink-3" title={f.file}>{short(f.file)}</span>
                    </span>
                  ))}
                </dd>
              </div>
              {plan.fromSystem.length > 0 && (
                <div>
                  <dt className="text-[11.5px] font-medium text-ink-3">From the active system</dt>
                  <dd className="mt-1 text-ink-2">{plan.fromSystem.map((k) => SLOT_LABEL[k]).join(', ')}: not found in its own styles</dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      ) : (
        <p className="rounded-[10px] border border-dashed border-line-strong bg-surface-2 px-4 py-5 text-[12.5px] leading-[1.5] text-ink-2">
          <span className="font-medium text-ink">No preview.</span> {plan.reason}
        </p>
      )}
    </section>
  )
}

function Detail({ scan, index, component: c, classification, iconIds, onGo, onSelect }: { scan: ScanResult; index: ScanIndex; component: ScannedComponent; classification?: Classification; iconIds: Set<string>; onGo: PageProps['onGo']; onSelect: (id: string) => void }) {
  const usageGroups = useMemo(() => groupUsages(c.usages), [c])
  const tokens = useMemo(() => TOKEN_ORDER.map((kind) => ({ kind, refs: c.tokenRefs.filter((t) => t.kind === kind).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)) })).filter((g) => g.refs.length), [c])
  const deps = c.dependencies.map((id) => index.byId.get(id)).filter((d): d is ScannedComponent => !!d)
  const unresolvedDeps = c.dependencies.length - deps.length
  const usedBy = (index.dependents.get(c.id) ?? []).map((id) => index.byId.get(id)).filter((d): d is ScannedComponent => !!d)
  const elements = elementList(c)
  const unused = scan.unused.find((u) => u.id === c.id)
  const link = `${window.location.origin}${window.location.pathname}${cbHref.inventory({ c: c.id })}`

  return (
    <div className="pb-3">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SourceRef source={scan.source} file={c.file} line={c.line} max={72} />
        <span className="flex-1" />
        <GoLink href={cbHref.dependencies({ c: c.id })} onGo={onGo} className="inline-flex items-center gap-1 text-[12.5px] font-medium"><Network size={13} aria-hidden />Dependency graph</GoLink>
        <CopyButton size="xs" value={link} label="Copy link" />
      </div>

      {(c.status !== 'analyzed' || c.notes.length > 0) && (
        <div className={c.status === 'analyzed' ? 'mb-4 rounded-[12px] border border-line bg-surface-2 px-3.5 py-2.5' : 'mb-4 rounded-[12px] border border-amber-200 bg-amber-50 px-3.5 py-2.5'}>
          <p className="text-[12.5px] font-semibold text-ink">{c.status === 'analyzed' ? 'Notes from the scan' : STATUS_HELP[c.status]}</p>
          {c.notes.length > 0
            ? <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[12.5px] leading-[1.5] text-ink-2">{c.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
            : <p className="mt-0.5 text-[12.5px] text-ink-2">The scan did not record a reason.</p>}
        </div>
      )}

      <dl className="grid grid-cols-2 gap-x-5 gap-y-3 pb-4 sm:grid-cols-3 lg:grid-cols-6">
        <Item label="Status"><StatusBadge status={c.status} notes={c.notes} /></Item>
        <Item label="Type">{KIND_LABEL[c.kind]}</Item>
        <Item label="Export">{exportLabel(c)}{c.exported && c.exportName && c.exportName !== 'default' && <span className="font-mono text-[11.5px] text-ink-2"> {c.exportName}</span>}</Item>
        <Item label="Defined in module"><GoLink href={cbHref.modules({ m: c.module })} onGo={onGo}>{moduleName(index, c.module)}</GoLink></Item>
        <Item label="Usages"><span className="tabular">{c.usageCount.toLocaleString()}</span>{unused && <Badge tone="warning" className="ml-1.5">Unused</Badge>}</Item>
        <Item label="Lines"><span className="tabular">{c.loc.toLocaleString()}</span></Item>
      </dl>
      {unused && <p className="-mt-1 mb-4 text-[12.5px] text-ink-2">Reported as unused ({unused.confidence} confidence): {unused.reason}</p>}

      <PreviewSection c={c} classification={classification} />
      <CategorySection scan={scan} component={c} classification={classification} />
      <VisualStyleSection scan={scan} component={c} classification={classification} iconIds={iconIds} />

      <Section title="Renders" count={elements.length}>
        {elements.length === 0
          ? <None>No HTML elements are rendered directly by this component.</None>
          : <ul className="flex flex-wrap gap-1.5" aria-label="HTML elements rendered directly">{elements.map(([tag, n]) => <li key={tag}><Chip mono>{`<${tag}>`}{n > 1 && <span className="tabular ml-1 text-ink-3">×{n}</span>}</Chip></li>)}</ul>}
        <p className="mt-2 text-[11.5px] text-ink-3">Elements found in the source. The component is not rendered, because the app never runs your code.</p>
      </Section>

      <Section title="Props" count={c.props.length}>
        {c.props.length === 0 ? <None>No props were found in the source.</None> : (
          <div className="scrollbar-thin overflow-x-auto rounded-[10px] border border-line">
            <table className="w-full min-w-[620px] border-collapse text-left text-[12.5px]">
              <thead className="bg-surface-2 text-[11.5px] text-ink-2">
                <tr>{['Name', 'Type', 'Required', 'Default', 'Values'].map((h) => <th key={h} scope="col" className="border-b border-line px-2.5 py-1.5 font-semibold">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {c.props.map((p) => (
                  <tr key={p.name} className="align-top">
                    <th scope="row" className="px-2.5 py-1.5 font-mono text-[12px] font-medium text-ink" title={p.description}>{p.name}{p.description && <span className="mt-0.5 block font-sans text-[11.5px] font-normal text-ink-3">{p.description}</span>}</th>
                    <td className="max-w-[260px] px-2.5 py-1.5 font-mono text-[11.5px] text-ink-2 [overflow-wrap:anywhere]">{p.type ?? <span className="font-sans text-ink-3">Not typed</span>}</td>
                    <td className="px-2.5 py-1.5 text-ink-2">{p.required ? 'Required' : 'Optional'}</td>
                    <td className="px-2.5 py-1.5 font-mono text-[11.5px] text-ink-2 [overflow-wrap:anywhere]">{p.defaultValue ?? <span className="font-sans text-ink-3">None</span>}</td>
                    <td className="px-2.5 py-1.5">{p.values?.length ? <span className="flex flex-wrap gap-1">{p.values.map((v) => <Chip key={v} mono>{v}</Chip>)}</span> : <span className="text-ink-3">Not a literal union</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Variants" count={c.variants.length}>
        {c.variants.length === 0 ? <None>No variant props were found. Variants are only listed when they are declared in source.</None> : (
          <dl className="space-y-2">
            {c.variants.map((v) => (
              <div key={v.prop} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <dt className="font-mono text-[12px] font-medium text-ink">{v.prop}</dt>
                <dd className="flex flex-wrap items-center gap-1">
                  {v.values.map((x) => <Chip key={x} mono>{x}</Chip>)}
                  <span className="ml-1 text-[11.5px] text-ink-3">from {{ 'union-type': 'a union type', cva: 'a cva definition', 'object-map': 'an object map', enum: 'an enum', validator: 'a prop validator' }[v.source]}</span>
                </dd>
              </div>
            ))}
          </dl>
        )}
      </Section>

      <Section title="Token references" count={c.tokenRefs.length}>
        {tokens.length === 0 ? <None>No design token references or colour literals were found.</None> : (
          <div className="space-y-3">
            {tokens.map((g) => (
              <div key={g.kind}>
                <h4 className="mb-1 flex items-center gap-2 text-[12px] font-semibold text-ink-2">
                  {TOKEN_KIND_LABEL[g.kind]} <span className="tabular font-normal text-ink-3">{g.refs.length}</span>
                  {g.kind === 'hex-literal' && <Badge tone="warning">Hard-coded colour</Badge>}
                </h4>
                <ul className="flex flex-wrap gap-1.5">
                  {g.refs.map((t) => <li key={t.value}><Chip mono>{t.value}{t.count > 1 && <span className="tabular ml-1 text-ink-3">×{t.count}</span>}</Chip></li>)}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Dependencies" count={c.dependencies.length + c.externalDependencies.length}>
        {c.dependencies.length + c.externalDependencies.length === 0 ? <None>This component renders no other components.</None> : (
          <div className="space-y-2.5 text-[12.5px]">
            {deps.length > 0 && (
              <div>
                <h4 className="mb-1 text-[12px] font-semibold text-ink-2">Project components</h4>
                <ul className="flex flex-wrap gap-x-4 gap-y-1">{deps.map((d) => <li key={d.id}><ComponentLink component={d} onGo={onGo} onSelect={onSelect} /></li>)}</ul>
              </div>
            )}
            {unresolvedDeps > 0 && <p className="text-ink-2">{plural(unresolvedDeps, 'dependency', 'dependencies')} could not be matched to a component in this scan.</p>}
            {c.externalDependencies.length > 0 && (
              <div>
                <h4 className="mb-1 text-[12px] font-semibold text-ink-2">From packages</h4>
                <ul className="flex flex-wrap gap-1.5">{c.externalDependencies.map((e) => <li key={`${e.from}:${e.name}`}><Chip>{e.name}<span className="ml-1 font-mono text-[11px] text-ink-3">{e.from}</span></Chip></li>)}</ul>
              </div>
            )}
          </div>
        )}
        {(c.hooks.length > 0 || c.styleFiles.length > 0) && (
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            {c.hooks.length > 0 && <Item label={`Hooks (${c.hooks.length})`}><span className="flex flex-wrap gap-1">{c.hooks.map((h) => <Chip key={h} mono>{h}</Chip>)}</span></Item>}
            {c.styleFiles.length > 0 && <Item label={`Style files (${c.styleFiles.length})`}><span className="flex flex-col gap-0.5">{c.styleFiles.map((f) => <SourceRef key={f} source={scan.source} file={f} max={56} />)}</span></Item>}
          </dl>
        )}
      </Section>

      <Section title="Used by" count={usedBy.length}>
        {usedBy.length === 0 ? <None>No component in this scan renders it.</None> : <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px]">{usedBy.map((d) => <li key={d.id}><ComponentLink component={d} onGo={onGo} onSelect={onSelect} /></li>)}</ul>}
      </Section>

      <Section title="Usage locations" count={c.usages.length}>
        {c.usages.length === 0
          ? <None>No usage was found in the scanned code.</None>
          : <ul className="space-y-3">{usageGroups.map((g) => <UsageModule key={g.module} scan={scan} index={index} module={g.module} sites={g.sites} />)}</ul>}
        {c.usages.length !== c.usageCount && <p className="mt-2 text-[12px] text-ink-2">The scan counts {c.usageCount.toLocaleString()} usages and recorded the location of {c.usages.length.toLocaleString()}.</p>}
      </Section>
    </div>
  )
}

/** Component detail in the app's dialog: focus is trapped, Escape closes it and focus returns to the control that opened it */
export function ComponentDetailDialog({ scan, index, component, classification, iconIds = EMPTY_IDS, onClose, onGo, onSelect }: { scan: ScanResult; index: ScanIndex; component: ScannedComponent | null; classification?: Classification; iconIds?: Set<string>; onClose: () => void; onGo: PageProps['onGo']; onSelect: (id: string) => void }) {
  return (
    <Dialog
      open={!!component}
      onClose={onClose}
      width="xl"
      title={component ? <span className="flex flex-wrap items-center gap-2"><Link2 size={15} aria-hidden className="text-ink-3" /><span className="[overflow-wrap:anywhere]">{component.name}</span></span> : ''}
      description={component ? `${KIND_LABEL[component.kind]} component, ${plural(component.usageCount, 'usage')} in ${plural(component.modules.length, 'module')}` : undefined}
    >
      {component && <Detail key={component.id} scan={scan} index={index} component={component} classification={classification} iconIds={iconIds} onGo={onGo} onSelect={onSelect} />}
    </Dialog>
  )
}
