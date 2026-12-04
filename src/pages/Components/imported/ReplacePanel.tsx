/**
 * "Replace <Name>": keep and edit the component, replace it with one of the user's components or a
 * library component, or replace it with pasted code. A replace changes the system only: it is saved
 * to Systems history first, can be undone here, and never changes product code.
 */
import { useId, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, FileUp, RotateCcw, Search, SlidersHorizontal, Undo2 } from 'lucide-react'
import type { DesignSystem, ImportedComponent } from '../../../types/designSystem'
import { Badge, Button, Card, Input, Select, Textarea } from '../../../components/common'
import { useDesignSystem } from '../../../store/designSystemStore'
import { useToast } from '../../../hooks/useToast'
import { markForReview, markReady, replaceComponent, revertReplacement } from '../../../engine/importedComponents'
import { SURFACE_SLOTS, usageLabel } from '../../../engine/componentDetect'
import { cx } from '../../../utils/format'
import { CustomSummary, ImportedPreview, LibraryPreview } from './importedUi'
import { candidates, matchProps, parseManual, replacementFor, replacementSlots, type Candidate, type ManualParse } from './replaceSources'

type Mode = 'keep' | 'mine' | 'manual'

/** The replacement as the system now draws it: its library look with the slot values it brought */
export function ReplacementPreview({ c, ds }: { c: ImportedComponent; ds: DesignSystem }) {
  const r = c.replacement
  if (!r) return null
  if (!r.catalogType) return <CustomSummary c={{ name: r.name, kind: undefined, propNames: Object.keys(r.propMap), sourceFile: r.ref, catalogType: null, reasons: [] }} />
  // With none of the component's own surface values, the replacement is simply the library component
  if (!c.slots.some((s) => SURFACE_SLOTS.has(s.key))) return <LibraryPreview id={r.catalogType} ds={ds} />
  return <ImportedPreview c={{ ...c, catalogType: r.catalogType }} ds={ds} />
}

function Option({ value, mode, setMode, title, hint, children, name }: { value: Mode; mode: Mode; setMode: (m: Mode) => void; title: string; hint: string; children?: ReactNode; name: string }) {
  const id = `${name}-${value}`
  const on = mode === value
  return (
    <div className={cx('rounded-control border', on ? 'border-accent-300 bg-accent-50/40' : 'border-line')}>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-2.5 px-3 py-2.5">
        <input id={id} type="radio" name={name} value={value} checked={on} onChange={() => setMode(value)} className="mt-[3px] h-4 w-4 accent-[var(--color-accent-600)]" />
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold text-ink">{title}</span>
          <span className="block text-[12px] leading-[1.45] text-ink-3">{hint}</span>
        </span>
      </label>
      {on && children && <div className="flex flex-col gap-3 border-t border-line px-3 py-3">{children}</div>}
    </div>
  )
}

function PropMapping({ product, target, map, onChange, targetName }: { product: string[]; target: string[]; map: Record<string, string | null>; onChange: (p: string, t: string | null) => void; targetName: string }) {
  if (!product.length) return <p className="text-[12px] text-ink-3">The product component has no props to map.</p>
  return (
    <table className="w-full text-[12px]">
      <caption className="sr-only">Prop mapping from the product component to {targetName}</caption>
      <thead><tr className="text-left text-ink-3"><th scope="col" className="pb-1 font-medium">Found</th><th scope="col" className="pb-1 font-medium">{targetName}</th></tr></thead>
      <tbody>
        {product.map((p) => (
          <tr key={p}>
            <th scope="row" className="py-1 pr-2 text-left font-mono font-normal text-ink">{p}</th>
            <td className="py-1">
              <Select selectSize="sm" aria-label={`${targetName} prop for ${p}`} value={map[p] ?? ''} onChange={(e) => onChange(p, e.target.value || null)} options={[{ value: '', label: 'Not supported' }, ...target.map((t) => ({ value: t, label: t }))]} className={map[p] ? undefined : '[&_select]:border-amber-300 [&_select]:bg-amber-50'} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function ReplacePanel({ c, onEditTokens }: { c: ImportedComponent; onEditTokens: () => void }) {
  const { active, systems, updateActive, saveVersion } = useDesignSystem()
  const { toast } = useToast()
  const name = useId()
  const [mode, setMode] = useState<Mode>('keep')
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<Candidate | null>(null)
  const [map, setMap] = useState<Record<string, string | null>>({})
  const [code, setCode] = useState('')
  const [fileName, setFileName] = useState('')
  const [parsed, setParsed] = useState<ManualParse | null>(null)
  const [parsing, setParsing] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const all = useMemo(() => candidates(active, systems), [active, systems])
  const ranked = useMemo(() => {
    const q = query.trim().toLowerCase()
    return all
      .filter((x) => !q || x.name.toLowerCase().includes(q) || x.from.toLowerCase().includes(q))
      .map((x) => ({ x, score: matchProps(c.propNames, x.props), same: !!c.catalogType && x.catalogType === c.catalogType }))
      .sort((a, b) => Number(b.same) - Number(a.same) || b.score.matched - a.score.matched || a.x.name.localeCompare(b.x.name))
      .slice(0, 12)
  }, [all, query, c.propNames, c.catalogType])

  const pick = (x: Candidate) => { setPicked(x); setMap(matchProps(c.propNames, x.props).map) }
  const unsupported = Object.values(map).filter((v) => v === null).length

  const commit = (label: string, apply: (ds: DesignSystem) => DesignSystem) => {
    saveVersion(active.id, `Before replacing ${c.name} with ${label}`)
    updateActive(apply)
    toast({ title: `${c.name} replaced with ${label}`, description: 'Saved to Systems history first. Undo it here at any time. Product code was not changed.' })
  }
  const replaceWithPicked = () => {
    if (!picked) return
    commit(picked.name, (ds) => replaceComponent(ds, c.id, replacementFor(picked, map), replacementSlots(picked, c, ds, systems)))
    setPicked(null)
  }
  const readCode = async (text: string, file: string) => {
    setParsing(true)
    try { const p = await parseManual(text, file || `${c.name}Replacement.tsx`, active); setParsed(p); setMap(matchProps(c.propNames, p.props).map) } finally { setParsing(false) }
  }
  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const text = await f.text()
    setCode(text); setFileName(f.name)
    void readCode(text, f.name)
  }
  const replaceManually = () => {
    if (!parsed) return
    const label = parsed.problem ? `${fileName || 'pasted code'} (Custom)` : parsed.name
    commit(label, (ds) => replaceComponent(ds, c.id, { kind: 'manual', ref: fileName || 'Pasted code', name: parsed.name, from: fileName ? `Uploaded ${fileName}` : 'Pasted code', catalogType: parsed.problem ? null : parsed.catalogType, propMap: parsed.problem ? Object.fromEntries(c.propNames.map((p) => [p, null])) : map, code, at: new Date().toISOString() }, parsed.problem ? {} : parsed.slots))
    setParsed(null)
  }

  return (
    <aside aria-labelledby={`${name}-title`} className="xl:sticky xl:top-2">
      <Card title={<span id={`${name}-title`}>Replace {c.name}</span>} description={`Changes the system only. ${usageLabel(c)[0].toUpperCase()}${usageLabel(c).slice(1)}; product code is never changed.`}>
        {c.replacement && (
          <div className="mb-3 flex flex-col gap-2 rounded-control border border-accent-200 bg-accent-50 px-3 py-2.5 text-[12.5px] text-ink-2">
            <p><span className="font-semibold text-ink">Replaced with {c.replacement.name}</span> from {c.replacement.from}, {new Date(c.replacement.at).toLocaleString()}.</p>
            <Button size="sm" icon={<Undo2 size={13} aria-hidden />} className="self-start" onClick={() => { updateActive((ds) => revertReplacement(ds, c.id)); toast({ title: `Replace undone`, description: `${c.name} is back as it was imported.` }) }}>Undo replace</Button>
          </div>
        )}
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">How to handle {c.name}</legend>
          <Option name={name} value="keep" mode={mode} setMode={setMode} title="Keep and edit" hint="Keep the component; adjust its tokens and props.">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" icon={<SlidersHorizontal size={13} aria-hidden />} onClick={onEditTokens}>Edit tokens</Button>
              {c.status === 'review' && <Button size="sm" variant="primary" icon={<CheckCircle2 size={13} aria-hidden />} onClick={() => { updateActive((ds) => markReady(ds, c.id)); toast({ title: `${c.name} marked ready` }) }}>Mark as ready</Button>}
              {c.status === 'ready' && <Button size="sm" variant="ghost" icon={<RotateCcw size={13} aria-hidden />} onClick={() => updateActive((ds) => markForReview(ds, c.id))}>Send back to review</Button>}
            </div>
          </Option>

          <Option name={name} value="mine" mode={mode} setMode={setMode} title="Replace from my components" hint="Components imported into your other systems, and the built-in library.">
            <div className="relative">
              <Search size={14} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
              <Input inputSize="sm" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search components" aria-label="Search replacement components" className="pl-8" />
            </div>
            <ul aria-label="Replacement candidates" className="scrollbar-thin flex max-h-[340px] flex-col gap-1.5 overflow-y-auto">
              {ranked.map(({ x, score, same }) => (
                <li key={x.key}>
                  <button type="button" aria-pressed={picked?.key === x.key} onClick={() => pick(x)} className={cx('flex w-full items-center gap-2.5 rounded-control border p-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent-500', picked?.key === x.key ? 'border-accent-300 bg-accent-50' : 'border-line hover:border-line-strong')}>
                    <span className="w-[88px] shrink-0">{x.component ? <ImportedPreview c={x.component} ds={systems.find((s) => s.id === x.systemId) ?? active} fit className="h-[56px]" /> : x.catalogType ? <LibraryPreview id={x.catalogType} ds={active} fit className="h-[56px]" /> : null}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-medium text-ink">{x.name}</span>
                      <span className="block truncate text-[11.5px] text-ink-3">{x.from}{same ? ' · same type' : ''}</span>
                    </span>
                    <Badge tone={score.total && score.matched === score.total ? 'success' : score.matched ? 'neutral' : 'warning'}>{score.matched}/{score.total} props</Badge>
                  </button>
                </li>
              ))}
              {!ranked.length && <li className="px-1 py-3 text-[12px] text-ink-3">No component matches "{query}".</li>}
            </ul>
            {picked && (
              <div className="flex flex-col gap-2 border-t border-line pt-3">
                <PropMapping product={c.propNames} target={picked.props} map={map} onChange={(p, t) => setMap((m) => ({ ...m, [p]: t }))} targetName={picked.name} />
                {unsupported > 0 && <p className="flex items-start gap-1.5 text-[12px] text-amber-800"><AlertTriangle size={13} aria-hidden className="mt-px shrink-0" />{unsupported} {unsupported === 1 ? 'prop is' : 'props are'} not supported by {picked.name}. Usages that pass {unsupported === 1 ? 'it' : 'them'} need a decision in code.</p>}
                <Button variant="primary" size="sm" onClick={replaceWithPicked}>Replace in system · {usageLabel(c)}</Button>
              </div>
            )}
          </Option>

          <Option name={name} value="manual" mode={mode} setMode={setMode} title="Replace manually" hint="Paste a component or upload a file. It is parsed for props and tokens, never run.">
            <Textarea value={code} onChange={(e) => { setCode(e.target.value); setParsed(null) }} rows={7} spellCheck={false} aria-label="Replacement component code" placeholder={'export function Button({ variant, children }) {\n  return <button className="btn">{children}</button>\n}'} className="font-mono text-[12px]" />
            <div className="flex flex-wrap items-center gap-2">
              <input ref={fileInput} type="file" accept=".tsx,.jsx,.vue,.ts,.js" className="sr-only" onChange={(e) => void onFile(e)} tabIndex={-1} aria-hidden />
              <Button size="sm" icon={<FileUp size={13} aria-hidden />} onClick={() => fileInput.current?.click()}>Upload file</Button>
              <Button size="sm" loading={parsing} disabled={!code.trim()} onClick={() => void readCode(code, fileName)}>Read code</Button>
              {fileName && <span className="truncate font-mono text-[11.5px] text-ink-3">{fileName}</span>}
            </div>
            {parsed && (
              <div className="flex flex-col gap-2 border-t border-line pt-3">
                {parsed.problem ? (
                  <p role="status" className="text-[12px] text-amber-800">{parsed.problem} It can still replace {c.name} as a Custom component with the code attached.</p>
                ) : (
                  <>
                    <p role="status" className="text-[12px] text-ink-2">Found <span className="font-semibold">{parsed.name}</span>{parsed.catalogType ? `, drawn as the library ${parsed.catalogType.replace(/-/g, ' ')}` : ', a Custom component'}: {parsed.props.length} props, {Object.keys(parsed.slots).length} style values.</p>
                    <PropMapping product={c.propNames} target={parsed.props} map={map} onChange={(p, t) => setMap((m) => ({ ...m, [p]: t }))} targetName={parsed.name} />
                  </>
                )}
                <Button variant="primary" size="sm" onClick={replaceManually}>Replace in system · {usageLabel(c)}</Button>
              </div>
            )}
          </Option>
        </fieldset>
      </Card>
    </aside>
  )
}
