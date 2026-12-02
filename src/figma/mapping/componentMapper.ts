/**
 * Proposes Figma component names, variant properties and token dependencies
 * for the studio components (`COMPONENTS` registry) and user-built components
 * (`ComponentDefinition`). Consistency checks flag names that break the set's
 * dominant casing, duplicate Figma names and size sets without `md`; generated
 * components with no variants or no states are `missing`.
 *
 * Limits: this is a mapping proposal; nothing is created in Figma (the plugin
 * does not create components).
 */
import type { DesignSystem } from '../../types/designSystem'
import type { ComponentDef as StudioComponent } from '../../components/ui-library/types'
import { CATEGORIES } from '../../components/ui-library/types'
import { GEN_CATEGORIES, type ComponentDefinition, type ComponentNode, type StyleProps } from '../../component-generator/types/component.types'
import type { ComponentMappingRow } from '../types/figma.types'

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)
const categoryLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.name ?? GEN_CATEGORIES.find((c) => c.id === id)?.name ?? cap(id)

/** Studio token usage → full token path (`interactive.primary` → `color.interactive.primary`) */
const tokenPath = (token: string, kind: string) => (kind === 'color' && !token.startsWith('color.') ? `color.${token}` : token)

const isTitleCase = (name: string) => name.split(/\s+/).every((w) => /^[A-Z0-9]/.test(w))
const isSentenceCase = (name: string) => /^[A-Z0-9]/.test(name) && name.split(/\s+/).slice(1).every((w) => /^[a-z0-9(]/.test(w) || w.length <= 2)

function rowForStudio(c: StudioComponent): ComponentMappingRow {
  const variantProperties: Record<string, string[]> = {}
  for (const o of c.options) {
    if ((o.type === 'select' || o.type === 'segmented') && (o.key === c.variantKey || o.key === 'size')) variantProperties[cap(o.key)] = o.options.map((x) => x.value)
  }
  if (c.sizes?.length && !variantProperties.Size) variantProperties.Size = c.sizes.map((s) => s.value)
  if (c.states.length) variantProperties.State = [...c.states]
  return {
    componentId: c.id,
    name: c.name,
    figmaName: `${categoryLabel(c.category)}/${c.name}`,
    category: c.category,
    variantProperties,
    sizes: c.sizes?.map((s) => s.value) ?? [],
    states: [...c.states],
    tokenDependencies: [...new Set(c.tokens.map((t) => tokenPath(t.token, t.kind)))],
    status: 'mapped',
    issues: [],
    origin: 'studio',
  }
}

const BRACE = /\{([a-z0-9.-]+)\}/gi

function collectRefs(style: StyleProps | undefined, out: Set<string>) {
  if (!style) return
  for (const v of Object.values(style)) if (typeof v === 'string') for (const m of v.matchAll(BRACE)) out.add(m[1])
}
function walkNode(node: ComponentNode, out: Set<string>) {
  if (node.style) for (const layer of Object.values(node.style)) collectRefs(layer as StyleProps, out)
  if (node.states) for (const s of Object.values(node.states)) collectRefs(s, out)
  if (node.style?.base?.typography) out.add(`text.${node.style.base.typography}.size`)
  for (const child of node.children ?? []) walkNode(child, out)
}

/** Every `{path}` reference a generated component uses, across variants, sizes, states and nodes */
export function generatedTokenDependencies(def: ComponentDefinition): string[] {
  const out = new Set<string>()
  for (const v of def.variants) { for (const layer of Object.values(v.style)) collectRefs(layer, out); for (const s of Object.values(v.states)) collectRefs(s, out) }
  for (const s of def.sizes) collectRefs(s.style, out)
  walkNode(def.root, out)
  return [...out].sort()
}

function rowForGenerated(def: ComponentDefinition): ComponentMappingRow {
  const variantProperties: Record<string, string[]> = {}
  if (def.variants.length) variantProperties.Variant = def.variants.map((v) => v.name)
  if (def.sizes.length) variantProperties.Size = def.sizes.map((s) => s.name)
  if (def.states.length) variantProperties.State = [...def.states]
  const issues: string[] = []
  if (def.variants.length === 0) issues.push('No variants defined')
  if (def.states.length === 0) issues.push('No states defined')
  return {
    componentId: def.id,
    name: def.name,
    figmaName: `${categoryLabel(def.category)}/${def.name}`,
    category: def.category,
    variantProperties,
    sizes: def.sizes.map((s) => s.id),
    states: [...def.states],
    tokenDependencies: generatedTokenDependencies(def),
    status: issues.length ? 'missing' : 'mapped',
    issues,
    origin: 'generator',
  }
}

/**
 * Map studio and generated components to Figma component proposals. `ds` is
 * used to flag token dependencies that no longer exist in the system.
 */
export function mapComponents(studio: StudioComponent[], generated: ComponentDefinition[], ds: DesignSystem): ComponentMappingRow[] {
  const rows = [...studio.map(rowForStudio), ...generated.map(rowForGenerated)]
  const known = knownPaths(ds)

  // Dominant casing across the multi-word names decides what "consistent" means (single words fit both)
  const multi = rows.filter((r) => /\s/.test(r.name.trim()))
  const title = multi.filter((r) => isTitleCase(r.name)).length
  const sentence = multi.filter((r) => isSentenceCase(r.name) && !isTitleCase(r.name)).length
  const dominant: 'title' | 'sentence' = title > sentence ? 'title' : 'sentence'
  const nameCounts = new Map<string, number>()
  for (const r of rows) nameCounts.set(r.figmaName.toLowerCase(), (nameCounts.get(r.figmaName.toLowerCase()) ?? 0) + 1)

  for (const r of rows) {
    const follows = dominant === 'title' ? isTitleCase(r.name) : isSentenceCase(r.name) || isTitleCase(r.name) && !/\s/.test(r.name.trim())
    if (!follows) r.issues.push(`Name casing differs from the rest of the set (${dominant} case)`)
    if (/\s{2,}|^\s|\s$/.test(r.name)) r.issues.push('Name has stray whitespace')
    if ((nameCounts.get(r.figmaName.toLowerCase()) ?? 0) > 1) r.issues.push(`Duplicate Figma name ${r.figmaName}`)
    if (r.sizes.length && !r.sizes.includes('md')) r.issues.push('Sizes do not include md')
    const missing = r.tokenDependencies.filter((p) => !known.has(p))
    if (missing.length) r.issues.push(`Unknown tokens: ${missing.slice(0, 4).join(', ')}${missing.length > 4 ? ` +${missing.length - 4}` : ''}`)
    if (r.status === 'mapped' && r.issues.length) r.status = 'inconsistent'
  }
  return rows
}

function knownPaths(ds: DesignSystem): Set<string> {
  const out = new Set<string>()
  for (const f of ds.colors) for (const k of ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950']) out.add(`color.${f.id}.${k}`)
  for (const t of ds.themes) for (const name of Object.keys(t.semantic)) out.add(`color.${name}`)
  for (const slot of ['heading', 'body', 'mono']) out.add(`font.${slot}`)
  for (const s of ds.typography.styles) for (const p of ['size', 'weight', 'line-height', 'letter-spacing']) out.add(`text.${s.id}.${p}`)
  for (const s of ds.spacing) out.add(`spacing.${s.name}`)
  for (const r of ds.radius) out.add(`radius.${r.id}`)
  for (const s of ds.shadows) out.add(`shadow.${s.id}`)
  for (const s of ds.sizing) { out.add(`sizing.${s.id}`); out.add(`control.h.${s.id.replace(/^control-/, '')}`) }
  for (const b of ds.borders) out.add(`border.${b.id}`)
  for (const o of ds.opacity) out.add(`opacity.${o.id}`)
  for (const z of ds.zIndex) out.add(`z.${z.id}`)
  for (const b of ds.layout.breakpoints) out.add(`breakpoint.${b.name}`)
  for (const c of ds.layout.containers) out.add(`container.${c.name}`)
  for (const c of ds.componentTokens) out.add(c.name)
  for (const c of ds.customTokens) out.add(c.name)
  return out
}
