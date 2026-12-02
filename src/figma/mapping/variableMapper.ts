/**
 * Plans Figma variable collections from the token index. Three collections:
 * `Primitives` (one `Value` mode) for colour scales, spacing, sizing, radius,
 * borders, opacity, z-index, breakpoints, layout and typography numbers;
 * `Semantic` (one mode per theme) for semantic colours, aliasing the primitive
 * shade they reference; `Components` (one `Value` mode) for component aliases.
 *
 * Limits: Figma variables have no shadow or composite typography type, so
 * shadows and the `typography.*` composites are listed as unsupported.
 * Letter-spacing in em is converted to px at a 16px base (flagged
 * `needs-review`). `aliasOf` in the contract is a single id, so for semantic
 * variables it carries the base theme's alias; per-mode aliases are described
 * in `note`.
 */
import type { DesignSystem } from '../../types/designSystem'
import { isReference } from '../../engine/resolve'
import { buildTokenIndex, parseBraceReference, type TokenEntry } from '../../engine/tokenModel'
import type { FigmaCollectionDef, FigmaVariableMapping, FigmaVariableType, MappingStatus, NamingConvention, VariableMappingPlan } from '../types/figma.types'

export const COLLECTION = { primitives: 'Primitives', semantic: 'Semantic', components: 'Components' } as const

const SEP: Record<NamingConvention, string> = { slash: '/', dot: '.', kebab: '-' }

/** `color.primary.500` → `color/primary/500` (slash), `color.primary.500` (dot), `color-primary-500` (kebab) */
export const figmaName = (path: string, convention: NamingConvention) => path.split('.').join(SEP[convention])

export const variableId = (path: string) => `var:${path}`

const baseThemeOf = (ds: DesignSystem) => ds.themes.find((t) => t.mode === 'light') ?? ds.themes[0]

const num = (v: string) => Number.parseFloat(v)

/** Figma type and raw value for a resolved token, or null when Figma has no matching type */
function figmaValue(entry: TokenEntry): { type: FigmaVariableType; value: string | number; note?: string } | null {
  const v = entry.resolved.trim()
  switch (entry.type) {
    case 'color': return /^#[0-9a-f]{6}$/i.test(v) ? { type: 'COLOR', value: v.toLowerCase() } : v === 'transparent' ? { type: 'COLOR', value: '#00000000', note: 'transparent → fully transparent black' } : null
    case 'fontFamily': return { type: 'STRING', value: v.split(',')[0].replace(/["']/g, '').trim() }
    case 'fontWeight': case 'number': case 'opacity': case 'zIndex': return Number.isFinite(num(v)) ? { type: 'FLOAT', value: num(v) } : null
    case 'dimension': case 'border': {
      const m = /^(-?\d*\.?\d+)(px|rem|em|%)?$/.exec(v)
      if (!m) return null
      const n = num(m[1])
      if (m[2] === 'em' || m[2] === 'rem') return { type: 'FLOAT', value: Math.round(n * 16 * 100) / 100, note: `${v} converted to px at a 16px base` }
      if (m[2] === '%') return null
      return { type: 'FLOAT', value: n }
    }
    default: return null
  }
}

/** Build the plan for every theme-independent and semantic token in the system */
export function planVariables(ds: DesignSystem, convention: NamingConvention = 'slash'): VariableMappingPlan {
  const base = baseThemeOf(ds)
  const perTheme = new Map(ds.themes.map((t) => [t.id, new Map(buildTokenIndex(ds, t).map((e) => [e.path, e]))]))
  const baseIndex = buildTokenIndex(ds, base)
  const variables: FigmaVariableMapping[] = []
  const unsupported: VariableMappingPlan['unsupported'] = []
  const collections: FigmaCollectionDef[] = [
    { id: 'col:primitives', name: COLLECTION.primitives, modes: ['Value'], variableIds: [], description: 'Raw values: colour scales, spacing, sizing, radius, borders, opacity, z-index, breakpoints, layout, typography numbers' },
    { id: 'col:semantic', name: COLLECTION.semantic, modes: ds.themes.map((t) => t.name), variableIds: [], description: 'Semantic colours with one mode per theme; alias the primitive shade where the theme references one' },
    { id: 'col:components', name: COLLECTION.components, modes: ['Value'], variableIds: [], description: 'Component tokens aliasing primitives or semantic colours' },
  ]
  const byName = new Map(collections.map((c) => [c.name, c]))
  const push = (v: FigmaVariableMapping) => { variables.push(v); byName.get(v.collection)!.variableIds.push(v.id) }

  for (const e of baseIndex) {
    if (e.type === 'shadow') { unsupported.push({ path: e.path, reason: 'Figma variables have no shadow type; use an effect style' }); continue }
    if (e.type === 'typography') { unsupported.push({ path: e.path, reason: 'Composite typography is not a variable type; size, weight and line-height are exported as numbers' }); continue }

    if (e.tier === 'semantic') {
      const modes: Record<string, string | number> = {}
      const aliasTargets: string[] = []
      let ok = true
      for (const t of ds.themes) {
        const te = perTheme.get(t.id)!.get(e.path)
        const fv = te ? figmaValue(te) : null
        if (!fv) { ok = false; break }
        modes[t.name] = fv.value
        if (te && isReference(te.value)) aliasTargets.push(`${t.name} → ${figmaName(`color.${te.value}`, convention)}`)
      }
      if (!ok) { unsupported.push({ path: e.path, reason: 'Semantic value is not a hex colour in every theme' }); continue }
      const baseRef = isReference(e.value) ? variableId(`color.${e.value}`) : undefined
      push({ id: variableId(e.path), sourcePath: e.path, figmaName: figmaName(e.path, convention), type: 'COLOR', collection: COLLECTION.semantic, modes, aliasOf: baseRef, status: baseRef ? 'alias' : 'mapped', note: aliasTargets.length ? `Alias per mode: ${aliasTargets.join('; ')}` : undefined })
      continue
    }

    const fv = figmaValue(e)
    if (!fv) { unsupported.push({ path: e.path, reason: `No Figma variable type for ${e.type} value "${e.resolved}"` }); continue }

    if (e.tier === 'component') {
      const ref = parseBraceReference(e.value)
      const aliasOf = ref && variables.some((v) => v.sourcePath === ref) ? variableId(ref) : undefined
      push({ id: variableId(e.path), sourcePath: e.path, figmaName: figmaName(e.path, convention), type: fv.type, collection: COLLECTION.components, modes: { Value: fv.value }, aliasOf, status: aliasOf ? 'alias' : ref ? 'needs-review' : 'mapped', note: aliasOf ? undefined : ref ? `References ${ref}, which has no variable (unsupported or missing)` : fv.note })
      continue
    }

    const status: MappingStatus = e.tier === 'custom' ? 'needs-review' : fv.note ? 'needs-review' : 'mapped'
    const ref = e.tier === 'custom' ? parseBraceReference(e.value) : null
    const aliasOf = ref && variables.some((v) => v.sourcePath === ref) ? variableId(ref) : undefined
    push({ id: variableId(e.path), sourcePath: e.path, figmaName: figmaName(e.path, convention), type: fv.type, collection: COLLECTION.primitives, modes: { Value: fv.value }, aliasOf, status: aliasOf ? 'alias' : status, note: fv.note ?? (e.tier === 'custom' ? 'Custom token: confirm the collection' : undefined) })
  }

  // Shade variables are created in scale order so semantic aliases can resolve; verify every alias target exists
  const ids = new Set(variables.map((v) => v.id))
  for (const v of variables) if (v.aliasOf && !ids.has(v.aliasOf)) { v.status = 'needs-review'; v.note = `Alias target ${v.aliasOf} is not in the plan`; v.aliasOf = undefined }

  const counts: Record<FigmaVariableType, number> = { COLOR: 0, FLOAT: 0, STRING: 0, BOOLEAN: 0 }
  for (const v of variables) counts[v.type]++
  return { convention, collections, variables, unsupported, counts }
}

/** Rename one variable (returns a new plan) */
export function renameVariable(plan: VariableMappingPlan, id: string, name: string): VariableMappingPlan {
  return { ...plan, variables: plan.variables.map((v) => (v.id === id ? { ...v, figmaName: name.trim() || v.figmaName } : v)) }
}

/** Move a variable to another collection, creating the collection with a `Value` mode when it does not exist */
export function moveToCollection(plan: VariableMappingPlan, id: string, collection: string): VariableMappingPlan {
  const v = plan.variables.find((x) => x.id === id)
  if (!v || v.collection === collection) return plan
  let collections = plan.collections.map((c) => (c.variableIds.includes(id) ? { ...c, variableIds: c.variableIds.filter((x) => x !== id) } : c))
  if (!collections.some((c) => c.name === collection)) collections = [...collections, { id: `col:${collection.toLowerCase().replace(/\s+/g, '-')}`, name: collection, modes: ['Value'], variableIds: [], description: 'User-defined collection' }]
  collections = collections.map((c) => (c.name === collection ? { ...c, variableIds: [...c.variableIds, id] } : c))
  const target = collections.find((c) => c.name === collection)!
  const modes = Object.fromEntries(target.modes.map((m) => [m, v.modes[m] ?? Object.values(v.modes)[0]]))
  return { ...plan, collections, variables: plan.variables.map((x) => (x.id === id ? { ...x, collection, modes, status: x.status === 'unsupported' ? x.status : 'manual' } : x)) }
}

/** Set the review status (and optional note) of a variable */
export function setStatus(plan: VariableMappingPlan, id: string, status: MappingStatus, note?: string): VariableMappingPlan {
  return { ...plan, variables: plan.variables.map((v) => (v.id === id ? { ...v, status, ...(note !== undefined ? { note } : {}) } : v)) }
}
