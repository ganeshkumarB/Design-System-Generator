import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, ExternalLink, RotateCcw, Trash2, X } from 'lucide-react'
import type { DesignSystem, Theme } from '../../types/designSystem'
import { Badge, Button, ColorInput, CopyButton, Field, IconButton, Input, KeyValue, NumberInput, Select } from '../../components/common'
import { TokenValuePicker, type PickerCounterpart } from '../../components/tokens/TokenValuePicker'
import { counterpartFor } from '../../components/tokens/contrast'
import { isValidHex, normalizeHex } from '../../engine/color'
import { semanticColor } from '../../engine/resolve'
import { SEMANTIC_TOKEN_DEFS } from '../../engine/themes'
import { TOKEN_CATEGORIES, type TokenEntry } from '../../engine/tokenModel'
import { validateTokenName, validateTokenValue } from '../../engine/tokenEdits'
import type { UsingComponent } from '../../components/ui-library'
import { ResolvedValue, TIER_LABEL, TYPE_LABEL } from './TokenTable'

export interface InspectorProps {
  ds: DesignSystem
  theme: Theme
  entry: TokenEntry
  generatedValue: string | undefined
  usedBy: UsingComponent[]
  referencable: string[]
  onClose: () => void
  onSelect: (path: string) => void
  onSetValue: (entry: TokenEntry, value: string) => void
  onReset: (entry: TokenEntry) => void
  onRename: (entry: TokenEntry, name: string, category: string, description: string) => void
  onDelete: (entry: TokenEntry) => void
}

const NUMERIC_SOURCES = new Set(['spacing', 'radius', 'sizing', 'border', 'breakpoint', 'container', 'grid', 'opacity', 'zIndex', 'typeStyle'])

function unitFor(entry: TokenEntry): string | undefined {
  if (entry.source.kind === 'typeStyle') return entry.source.prop === 'fontSize' ? 'px' : entry.source.prop === 'letterSpacing' ? 'em' : undefined
  if (entry.source.kind === 'opacity' || entry.source.kind === 'zIndex' || (entry.source.kind === 'grid' && entry.source.prop === 'gridColumns')) return undefined
  return 'px'
}

export function TokenInspector({ ds, theme, entry, generatedValue, usedBy, referencable, onClose, onSelect, onSetValue, onReset, onRename, onDelete }: InspectorProps) {
  const [draft, setDraft] = useState(entry.value)
  const [picking, setPicking] = useState(false)
  const [name, setName] = useState(entry.path)
  const [category, setCategory] = useState(entry.group)
  const [description, setDescription] = useState(entry.description ?? '')
  useEffect(() => { setDraft(entry.value); setName(entry.path); setCategory(entry.group); setDescription(entry.description ?? ''); setPicking(false) }, [entry])

  const differs = generatedValue !== undefined && generatedValue !== entry.value
  const isNumeric = NUMERIC_SOURCES.has(entry.source.kind)
  const valueError = !isNumeric && draft !== entry.value ? validateTokenValue(draft, entry.type, ds, theme) : null
  const nameError = entry.tier === 'custom' && name !== entry.path ? validateTokenName(name, referencable.concat(ds.customTokens.map((c) => c.name)), entry.source.kind === 'custom' ? entry.source.id : undefined, ds) : null

  const counterpart: PickerCounterpart | null = useMemo(() => {
    if (entry.source.kind !== 'semantic') return null
    const cp = counterpartFor(entry.source.name)
    if (theme.semantic[cp.token] === undefined) return null
    return { token: cp.token, hex: semanticColor(ds, cp.token, theme.id), min: cp.min }
  }, [entry, ds, theme])

  const numericValue = Number.parseFloat(entry.value)
  const unit = unitFor(entry)

  const applyDraft = () => { if (!valueError && draft.trim() !== entry.value) onSetValue(entry, draft) }

  return (
    <aside className="flex flex-col rounded-card border border-line bg-surface shadow-card" aria-label={`Token ${entry.path}`}>
      <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <p className="break-all font-mono text-[13px] font-medium text-ink">{entry.path}</p>
          <p className="mt-1 flex flex-wrap items-center gap-1.5">
            <Badge tone={entry.tier === 'semantic' ? 'accent' : entry.tier === 'component' ? 'info' : entry.tier === 'custom' ? 'success' : 'neutral'}>{TIER_LABEL[entry.tier]}</Badge>
            <Badge>{entry.category}</Badge>
            <Badge>{TYPE_LABEL[entry.type]}</Badge>
          </p>
        </div>
        <IconButton label="Close inspector" onClick={onClose}><X size={14} /></IconButton>
      </header>

      <div className="scrollbar-thin flex max-h-[calc(100vh-300px)] flex-col gap-4 overflow-y-auto px-4 py-3">
        {entry.description && <p className="text-[12.5px] leading-[1.5] text-ink-2">{entry.description}</p>}

        <div className="rounded-control border border-line bg-slate-50 px-3 py-2">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">Resolved{entry.themeDependent ? ` · ${theme.name}` : ''}</p>
          <ResolvedValue token={entry} />
        </div>

        <section aria-labelledby="insp-edit">
          <h3 id="insp-edit" className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">Value</h3>
          {entry.source.kind === 'shade' && (
            <div className="flex items-center gap-2">
              <ColorInput value={isValidHex(entry.value) ? normalizeHex(entry.value) : '#000000'} onChange={(hex) => onSetValue(entry, hex)} label={`Pick ${entry.path}`} />
              <Input mono value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={applyDraft} onKeyDown={(e) => { if (e.key === 'Enter') applyDraft() }} aria-label="Hex value" aria-invalid={valueError ? true : undefined} spellCheck={false} />
            </div>
          )}
          {entry.source.kind === 'semantic' && (
            <Button variant="secondary" className="w-full justify-between" iconRight={<ArrowRight size={13} />} onClick={() => setPicking(true)}>
              <span className="font-mono text-[12px]">{entry.value}</span>
            </Button>
          )}
          {isNumeric && (
            <NumberInput
              value={Number.isFinite(numericValue) ? numericValue : 0}
              unit={unit}
              step={entry.source.kind === 'opacity' ? 0.05 : entry.source.kind === 'typeStyle' && entry.source.prop !== 'fontSize' && entry.source.prop !== 'fontWeight' ? 0.05 : 1}
              min={entry.source.kind === 'opacity' ? 0 : undefined}
              max={entry.source.kind === 'opacity' ? 1 : undefined}
              onChange={(v) => onSetValue(entry, String(v))}
              aria-label={`${entry.path} value`}
            />
          )}
          {(entry.source.kind === 'component' || entry.source.kind === 'custom' || entry.source.kind === 'shadow' || entry.source.kind === 'font') && (
            <Field error={valueError ?? undefined} hint={entry.source.kind === 'component' || entry.source.kind === 'custom' ? 'A literal, or {group.name} to reference another token.' : undefined}>
              <div className="flex items-center gap-2">
                <Input mono list="token-paths" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') applyDraft() }} aria-label={`${entry.path} value`} aria-invalid={valueError ? true : undefined} spellCheck={false} autoComplete="off" />
                <Button size="sm" variant="primary" onClick={applyDraft} disabled={!!valueError || draft.trim() === entry.value}>Apply</Button>
              </div>
              <datalist id="token-paths">{referencable.map((p) => <option key={p} value={`{${p}}`} />)}</datalist>
            </Field>
          )}
          {differs && (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-control bg-accent-50 px-2.5 py-1.5 text-[12px] text-accent-800">
              <span>Generated: <span className="font-mono">{generatedValue}</span></span>
              <Button size="xs" variant="ghost" icon={<RotateCcw size={12} />} onClick={() => onReset(entry)}>Reset</Button>
            </div>
          )}
        </section>

        <section aria-labelledby="insp-rel">
          <h3 id="insp-rel" className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">Relationships</h3>
          <dl className="divide-y divide-line">
            <KeyValue label="CSS variable" value={<span className="inline-flex items-center gap-1"><span className="font-mono text-[12px]">{entry.cssVar}</span><CopyButton value={`var(${entry.cssVar})`} label="Copy var()" compact size="xs" /></span>} />
            <div className="py-1.5 text-[12.5px]">
              <dt className="text-ink-3">References</dt>
              <dd className="mt-1">{entry.references.length === 0 ? <span className="text-ink-4">Literal value</span> : <ul className="flex flex-wrap gap-1">{entry.references.map((p) => <li key={p}><button type="button" onClick={() => onSelect(p)} className="rounded-[6px] border border-accent-200 bg-accent-50 px-2 py-0.5 font-mono text-[11px] text-accent-700 hover:bg-accent-100">{p}</button></li>)}</ul>}</dd>
            </div>
            <div className="py-1.5 text-[12.5px]">
              <dt className="text-ink-3">Referenced by</dt>
              <dd className="mt-1">{entry.referencedBy.length === 0 ? <span className="text-ink-4">Nothing points here</span> : <ul className="flex flex-wrap gap-1">{entry.referencedBy.map((p) => <li key={p}><button type="button" onClick={() => onSelect(p)} className="rounded-[6px] border border-line bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-ink-2 hover:bg-slate-100">{p}</button></li>)}</ul>}</dd>
            </div>
            <div className="py-1.5 text-[12.5px]">
              <dt className="text-ink-3">Used by components</dt>
              <dd className="mt-1">{usedBy.length === 0 ? <span className="text-ink-4">Not read directly by a studio component</span> : <ul className="flex flex-wrap gap-1">{usedBy.map((c) => <li key={c.id}><a href={`#/components?c=${c.id}`} className="inline-flex items-center gap-1 rounded-[6px] border border-line bg-slate-50 px-2 py-0.5 text-[11px] text-ink-2 hover:bg-slate-100">{c.name}<ExternalLink size={10} aria-hidden /></a></li>)}</ul>}</dd>
            </div>
          </dl>
        </section>

        {ds.origin?.kind === 'codebase' && (
          <section aria-labelledby="insp-src">
            <h3 id="insp-src" className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">Found in code</h3>
            {ds.provenance?.[entry.path]?.length ? (
              <ul className="flex flex-col gap-1">
                {ds.provenance[entry.path].map((s) => <li key={`${s.file}:${s.line ?? ''}`} className="font-mono text-[11.5px] text-ink-2 [overflow-wrap:anywhere]">{s.file}{s.line ? `:${s.line}` : ''}</li>)}
              </ul>
            ) : (
              <p className="text-[12px] text-ink-4">Not found in the code: the value was generated to complete the system.</p>
            )}
          </section>
        )}

        {entry.tier === 'custom' && (
          <section aria-labelledby="insp-custom" className="flex flex-col gap-3 border-t border-line pt-3">
            <h3 id="insp-custom" className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">Custom token</h3>
            <Field label="Name (dot path)" htmlFor="insp-name" error={nameError ?? undefined}>
              <Input id="insp-name" mono value={name} onChange={(e) => setName(e.target.value)} spellCheck={false} aria-invalid={nameError ? true : undefined} />
            </Field>
            <Field label="Category" htmlFor="insp-cat">
              <Select id="insp-cat" value={category} onChange={(e) => setCategory(e.target.value)} options={TOKEN_CATEGORIES.filter((c) => c !== 'Components').map((c) => ({ value: c, label: c }))} />
            </Field>
            <Field label="Description" htmlFor="insp-desc">
              <Input id="insp-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
            <div className="flex items-center justify-between gap-2">
              <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} className="text-red-700 hover:bg-red-50" onClick={() => onDelete(entry)}>Delete</Button>
              <Button size="sm" variant="primary" disabled={!!nameError || (name === entry.path && category === entry.group && description === (entry.description ?? ''))} onClick={() => onRename(entry, name.trim(), category, description.trim())}>Save details</Button>
            </div>
          </section>
        )}
        {entry.tier !== 'custom' && (
          <p className="border-t border-line pt-3 text-[11.5px] leading-[1.5] text-ink-4">Generated token keys are fixed because components and exports reference them. To expose this value under another name, add a custom token that references <span className="font-mono">{`{${entry.path}}`}</span>.</p>
        )}
      </div>

      {picking && entry.source.kind === 'semantic' && (
        <TokenValuePicker
          open
          onClose={() => setPicking(false)}
          tokenName={entry.source.name}
          description={SEMANTIC_TOKEN_DEFS.find((d) => entry.source.kind === 'semantic' && d.name === entry.source.name)?.description}
          value={entry.value}
          colors={ds.colors}
          counterpart={counterpart}
          onChange={(v) => onSetValue(entry, v)}
        />
      )}
    </aside>
  )
}
