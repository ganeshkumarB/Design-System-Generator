/**
 * What an imported component can be replaced with, and how well it fits: components imported into
 * the user's other systems, the built-in library, or code pasted by hand (parsed with the scan
 * engine, never run). Prop names are matched by name and common synonyms; the score is how many of
 * the product component's props the replacement can take.
 */
import type { ComponentReplacement, ComponentSlotKey, DesignSystem, ImportedComponent } from '../../../types/designSystem'
import { COMPONENTS, findComponent } from '../../../components/ui-library'
import { flattenTokens, getTheme, toVarName } from '../../../engine/resolve'
import { resolveValue } from '../../../engine/tokenModel'
import { catalogTypeOf, mapValue, SLOT_ORDER, tokenIndex } from '../../../engine/componentDetect'
import { slotValue } from '../../../engine/importedComponents'
import { scanFiles } from '../../../codebase/engine'
import { classifyScan } from '../../../codebase/classify'
import type { StyleState } from '../../../codebase/types'
import { varsFor } from './libraryVars'

export interface Candidate {
  key: string
  kind: 'library' | 'system'
  name: string
  /** "Built-in library" or the system's name */
  from: string
  catalogType: string | null
  props: string[]
  systemId?: string
  component?: ImportedComponent
}

const PREVIEW_ONLY = new Set(['state', 'iconName', 'iconRight', 'search'])
const BUTTONISH = /button$/

/** Props a library component takes, as its generated React code would */
export function libraryProps(id: string): string[] {
  const def = findComponent(id)
  if (!def) return []
  const keys = new Set([...def.options.map((o) => o.key), ...Object.keys(def.defaults)].filter((k) => !PREVIEW_ONLY.has(k)))
  keys.add('disabled'); keys.add('className')
  if (BUTTONISH.test(id)) { keys.add('onClick'); keys.add('children') } else if (def.category === 'inputs') keys.add('onChange')
  return [...keys]
}

export function candidates(active: DesignSystem, systems: DesignSystem[]): Candidate[] {
  const mine: Candidate[] = systems
    .filter((s) => s.id !== active.id && !s.meta?.archivedAt)
    .flatMap((s) => (s.components ?? []).map((c): Candidate => ({ key: `${s.id}:${c.id}`, kind: 'system', name: c.name, from: s.name, catalogType: c.catalogType, props: c.propNames, systemId: s.id, component: c })))
  const library: Candidate[] = COMPONENTS.map((d) => ({ key: `library:${d.id}`, kind: 'library', name: d.name, from: 'Built-in library', catalogType: d.id, props: libraryProps(d.id) }))
  return [...mine, ...library]
}

/** Names that mean the same prop across component libraries */
const CANON: Record<string, string> = {
  children: 'content', label: 'content', text: 'content',
  isdisabled: 'disabled', onpress: 'onclick', onvaluechange: 'onchange',
  kind: 'variant', type: 'variant', appearance: 'variant', tone: 'variant', intent: 'variant', color: 'variant',
  ischecked: 'checked', isloading: 'loading', busy: 'loading', pending: 'loading', isopen: 'open',
  rows: 'data', items: 'data', records: 'data', datasource: 'data',
  helpertext: 'hint', description: 'hint', error: 'errormessage', errortext: 'errormessage',
}
const canon = (p: string) => { const k = p.toLowerCase(); return CANON[k] ?? k }

export interface PropMatch { map: Record<string, string | null>; matched: number; total: number }

export function matchProps(product: string[], target: string[]): PropMatch {
  const map: Record<string, string | null> = {}
  const used = new Set<string>()
  for (const p of product) {
    const exact = target.find((t) => t.toLowerCase() === p.toLowerCase() && !used.has(t))
    const syn = exact ?? target.find((t) => canon(t) === canon(p) && !used.has(t))
    map[p] = syn ?? null
    if (syn) used.add(syn)
  }
  return { map, matched: Object.values(map).filter(Boolean).length, total: product.length }
}

/** `--ds-<path>` → `{path}` for every token the system exports */
function varToAlias(ds: DesignSystem): Map<string, string> {
  return new Map(flattenTokens(ds, getTheme(ds)).map((t) => [`--ds-${toVarName(t.path)}`, `{${t.path}}`]))
}

/**
 * Values the replacement brings for the product component's slots. A library component brings
 * the system's own tokens for those slots; another system's component brings its slot values,
 * kept as aliases when this system has the same token and resolved to literals otherwise.
 */
export function replacementSlots(cand: Candidate, c: ImportedComponent, ds: DesignSystem, systems: DesignSystem[]): Partial<Record<ComponentSlotKey, string>> {
  const out: Partial<Record<ComponentSlotKey, string>> = {}
  if (cand.kind === 'library' && cand.catalogType) {
    const vars = varsFor(cand.catalogType)
    const alias = varToAlias(ds)
    for (const s of c.slots) {
      const hit = (vars[s.key] ?? []).map((v) => alias.get(v)).find(Boolean)
      if (hit) out[s.key] = hit
    }
    return out
  }
  const src = systems.find((s) => s.id === cand.systemId)
  if (!src || !cand.component) return out
  const theme = getTheme(ds)
  const srcTheme = getTheme(src)
  for (const s of c.slots) {
    const theirs = cand.component.slots.find((x) => x.key === s.key)
    if (!theirs) continue
    const value = slotValue(src, theirs.token) ?? theirs.detected
    const known = /^\{.+\}$/.test(value) && resolveValue(ds, theme, value) !== null
    out[s.key] = known ? value : String(resolveValue(src, srcTheme, value)?.resolved ?? value)
  }
  return out
}

export function replacementFor(cand: Candidate, propMap: Record<string, string | null>, now = new Date().toISOString()): ComponentReplacement {
  return { kind: cand.kind, ref: cand.kind === 'library' ? cand.catalogType! : cand.key, name: cand.name, from: cand.from, catalogType: cand.catalogType, propMap, at: now }
}

export interface ManualParse {
  name: string
  catalogType: string | null
  props: string[]
  slots: Partial<Record<ComponentSlotKey, string>>
  /** Set when the code could not be read as a component; it is then kept as Custom with the code attached */
  problem?: string
}

const SLOT_SOURCES: Record<ComponentSlotKey, Array<[StyleState, string]>> = {
  background: [['base', 'background-color'], ['base', 'background']], text: [['base', 'color']], border: [['base', 'border-color'], ['base', 'border']],
  hover: [['hover', 'background-color'], ['hover', 'background']], padding: [['base', 'padding-x'], ['base', 'padding']], radius: [['base', 'border-radius']],
  shadow: [['base', 'box-shadow']], 'font-size': [['base', 'font-size']],
}

/** Reads pasted or uploaded component code with the scan engine. The code is parsed, never run. */
export async function parseManual(code: string, fileName: string, ds: DesignSystem): Promise<ManualParse> {
  const path = /\.(tsx|jsx|vue)$/.test(fileName) ? fileName : `${fileName.replace(/\.[a-z]+$/i, '') || 'Replacement'}.tsx`
  const base = path.split('/').pop()!.replace(/\.[a-z]+$/i, '')
  let result
  try {
    result = (await scanFiles([{ path: `src/${path.split('/').pop()}`, content: code }], { source: { kind: 'sample', label: 'replacement' } })).result
  } catch (err) {
    return { name: base, catalogType: null, props: [], slots: {}, problem: err instanceof Error ? err.message : 'The code could not be parsed.' }
  }
  const comp = result.components.find((c) => c.exported) ?? result.components[0]
  if (!comp) return { name: base, catalogType: null, props: [], slots: {}, problem: result.files[0]?.error ? `The code could not be parsed: ${result.files[0].error}` : 'No component was found in the code.' }
  const classes = classifyScan(result)
  const idx = tokenIndex(ds)
  const slots: Partial<Record<ComponentSlotKey, string>> = {}
  for (const key of SLOT_ORDER) {
    const raw = SLOT_SOURCES[key].map(([st, prop]) => comp.style?.decls[st]?.[prop]?.[0]).find((v) => v !== undefined)
    if (raw) slots[key] = mapValue(key, raw, idx).value
  }
  return { name: comp.name, catalogType: catalogTypeOf(comp, classes.get(comp.id)), props: comp.props.map((p) => p.name), slots }
}
