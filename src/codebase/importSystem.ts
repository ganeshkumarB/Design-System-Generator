/**
 * Builds a design system from a codebase scan. The scan's values decide the brand colours, the
 * font family, the radius steps and the elevation scale; the generator fills in what code cannot
 * say (full colour scales, themes, the type scale, guidelines). Every token whose value matches a
 * value in the code records where that value was found, and the scanned components become the
 * system's imported components. Product code is read from the scan only and never run.
 */
import type { DesignSystem, GeneratorInput, ImportedComponent, RadiusToken, TokenSource } from '../types/designSystem'
import type { CodeToken, ScanResult } from './types'
import { DEFAULT_INPUT, generateDesignSystem } from '../engine/generator'
import { completeShadowScale } from '../engine/shadowScale'
import { colourHex, detectComponents, lengthPx, mapValue, tokenIndex } from '../engine/componentDetect'
import { componentValues, type ValueFamily } from '../governance/collect'
import { hueOf } from '../governance/consolidate'
import { primaryFamily } from '../governance/values'
import { classifyScan } from './classify'

export interface ImportResult {
  system: DesignSystem
  /** What the import could not take from the code, or changed, in plain language */
  notes: string[]
}

/** Provenance entries kept per token; enough to find the definition without bloating storage */
const MAX_SOURCES = 5

const count = <T,>(items: T[]) => { const m = new Map<T, number>(); for (const i of items) m.set(i, (m.get(i) ?? 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1]) }

/** Definitions that apply to the light, default theme */
const GLOBAL_SELECTOR = /^(|:root|html|:host|body|\[data-theme=["']?light["']?\]|\.light|:root\.light)$/i
const DARK = /dark|night/i
const BRAND_NAME = /(primary|brand)/i
/** Names that describe a surface, text or a part rather than the brand colour itself */
const NOT_BRAND = /(bg|background|text|font|border|logo|icon|page|hover|active|inactive|disabled|focus|shadow|light|dark|muted|subtle|placeholder|img|gradient)/i

/**
 * The variable that holds the brand colour, scored rather than taken by first match: large
 * codebases define dozens of "primary" and "brand" variables for seasonal themes, dark mode,
 * page backgrounds and text. Favours variables defined for the default theme, named for the
 * brand colour itself, and used widely across components.
 */
export function pickBrandToken(scan: ScanResult): { token: CodeToken; hex: string; uses: number } | undefined {
  const uses = new Map<string, number>()
  for (const c of scan.components) for (const r of c.tokenRefs) if (r.kind === 'css-var' || r.kind === 'theme-path') uses.set(r.value, (uses.get(r.value) ?? 0) + r.count)
  let best: { token: CodeToken; hex: string; uses: number; score: number } | undefined
  for (const t of scan.tokens ?? []) {
    if (!/(primary|brand|accent)/i.test(t.name) || DARK.test(t.selector)) continue
    const hex = colourHex(t.value)
    if (!hex || hueOf(hex) === 'neutral') continue
    const n = uses.get(t.name) ?? 0
    const score = (GLOBAL_SELECTOR.test(t.selector.trim()) ? 3 : -2) + (BRAND_NAME.test(t.name) ? 3 : 1) + (NOT_BRAND.test(t.name.replace(/^--|^\$/, '')) ? -4 : 0) + 2 * Math.log2(1 + n)
    if (!best || score > best.score) best = { token: t, hex, uses: n, score }
  }
  return best && best.score > 0 ? { token: best.token, hex: best.hex, uses: best.uses } : undefined
}

export function buildSystemFromScan(scan: ScanResult, opts: { now?: string; input?: Partial<GeneratorInput> } = {}): ImportResult {
  const now = opts.now ?? new Date().toISOString()
  const notes: string[] = []
  const classes = classifyScan(scan)
  const values = scan.components.flatMap(componentValues)
  const byFamily = (f: ValueFamily) => values.filter((v) => v.family === f)

  // Brand colours: a variable named for the brand, then what primary buttons are painted with, then the most used colour
  const colourHexes = byFamily('color').map((v) => colourHex(v.value)).filter((h): h is string => !!h && hueOf(h) !== 'neutral')
  const brand = pickBrandToken(scan)
  const named = brand?.hex
  const buttonFill = scan.components
    .filter((c) => classes.get(c.id)?.kind === 'Button')
    .map((c) => c.style?.decls.base?.['background-color']?.[0] ?? c.style?.decls.base?.background?.[0])
    .map((v) => (v ? colourHex(v) : undefined))
    .find((h) => h && hueOf(h) !== 'neutral')
  const ranked = count(colourHexes).map(([h]) => h)
  const primary = named ?? buttonFill ?? ranked[0]
  const secondary = primary ? ranked.find((h) => hueOf(h) !== hueOf(primary)) : undefined
  if (!primary) notes.push('No brand colour was found in the code, so the default primary colour is used.')
  else if (brand) notes.push(`Primary colour ${brand.hex} is ${brand.token.name} (${brand.token.file.split('/').pop()}), used ${brand.uses} ${brand.uses === 1 ? 'time' : 'times'}.`)
  else if (primary === buttonFill) notes.push(`Primary colour ${primary} is the fill of the primary button; no brand variable was found.`)
  else notes.push(`Primary colour ${primary} is the most used colour; no brand variable or button fill was found.`)

  const input: GeneratorInput = {
    ...DEFAULT_INPUT,
    mode: 'scratch',
    brandName: scan.source.label,
    prompt: '',
    reference: scan.source.label,
    ...(primary ? { primaryColor: primary } : {}),
    ...(secondary ? { secondaryColor: secondary } : {}),
    ...opts.input,
  }
  const base = generateDesignSystem(input)
  const ds: DesignSystem = { ...base, name: scan.source.label, createdAt: now, updatedAt: now }

  // Font family: the most used named family
  const family = count(byFamily('font-family').map((v) => primaryFamily(v.value.replace(/^tw:/, ''))).filter((f): f is string => !!f))[0]?.[0]
  if (family) {
    const choice = { family, stack: `"${family}", system-ui, sans-serif`, category: 'sans-serif' as const }
    ds.typography = { ...ds.typography, body: choice, heading: choice }
  } else notes.push('No font family was found in the code; the generated fonts are kept.')

  // Type sizes: each size the code uses moves the closest style of the generated scale onto it (within 2px)
  const sizes = count(byFamily('font-size').map((v) => lengthPx(v.value)).filter((n): n is number => n !== undefined && n >= 10 && n <= 72)).map(([px]) => px)
  if (sizes.length) {
    const styles = ds.typography.styles.map((st) => ({ ...st }))
    const taken = new Set<string>()
    for (const px of sizes) {
      if (styles.some((st) => st.fontSize === px)) continue
      const near = styles.filter((st) => !taken.has(st.id) && Math.abs(st.fontSize - px) <= 2).sort((a, b) => Math.abs(a.fontSize - px) - Math.abs(b.fontSize - px))[0]
      if (near) { near.fontSize = px; taken.add(near.id) }
    }
    ds.typography = { ...ds.typography, styles }
  }

  // Radius: the radii the code uses, placed on the nearest steps of the generated scale in order
  const radii = [...new Set(byFamily('radius').map((v) => lengthPx(v.value)).filter((n): n is number => n !== undefined && n > 0 && n < 999))].sort((a, b) => a - b)
  const steps = ds.radius.filter((r) => r.value > 0 && r.value < 999)
  if (radii.length) {
    const placed = new Map<string, number>()
    let from = 0
    radii.slice(0, steps.length).forEach((px, i, list) => {
      const last = steps.length - (list.length - i)
      let best = from
      for (let k = from; k <= last; k++) if (Math.abs(steps[k].value - px) < Math.abs(steps[best].value - px)) best = k
      placed.set(steps[best].id, px)
      from = best + 1
    })
    ds.radius = ds.radius.map((r): RadiusToken => (placed.has(r.id) ? { ...r, value: placed.get(r.id)! } : r))
    if (radii.length > steps.length) notes.push(`${radii.length} different radii are used; the ${steps.length} steps of the scale hold the smallest ones, so review the rest.`)
  }

  // Elevation: resting shadows (a focus ring is a shadow too, but not elevation) on xs–lg, missing steps generated and marked
  const shadows = completeShadowScale(count(byFamily('shadow').filter((v) => v.state === 'base').map((v) => v.whole ?? v.value).filter((v) => !v.startsWith('tw:'))).map(([value, n]) => ({ value, count: n })), ds.shadows)
  ds.shadows = shadows.tokens
  const generatedSteps = shadows.tokens.filter((s) => s.generated && ['xs', 'sm', 'md', 'lg'].includes(s.id)).length
  if (generatedSteps) notes.push(`${generatedSteps} of 4 elevation steps were not found in the code and were generated.`)
  if (shadows.dropped.length) notes.push(`${shadows.dropped.length} more shadows are used than the scale holds; they are listed in Governance, Value Consolidation.`)

  // Components and their tokens
  const detected = detectComponents(scan, ds, classes)
  ds.componentTokens = [...ds.componentTokens, ...detected.tokens]
  ds.components = detected.components
  if (detected.skipped.pages) notes.push(`${detected.skipped.pages} page components were left out: they are screens, not system components.`)

  // Where each token's value was found
  const idx = tokenIndex(ds)
  const provenance: Record<string, TokenSource[]> = {}
  const add = (path: string, src: TokenSource) => {
    const list = (provenance[path] ??= [])
    if (list.length < MAX_SOURCES && !list.some((s) => s.file === src.file && s.line === src.line)) list.push(src)
  }
  const SLOT_FOR: Partial<Record<ValueFamily, Parameters<typeof mapValue>[0]>> = { color: 'background', spacing: 'padding', radius: 'radius', 'font-size': 'font-size', shadow: 'shadow' }
  for (const v of values) {
    const slot = SLOT_FOR[v.family]
    if (!slot) continue
    const m = mapValue(slot, v.family === 'shadow' ? (v.whole ?? v.value) : v.value, idx)
    if (m.mapped && m.value.startsWith('{')) add(m.value.slice(1, -1), { file: v.file, ...(v.line ? { line: v.line } : {}) })
  }
  for (const t of scan.tokens ?? []) {
    const slot = colourHex(t.value) ? 'background' : /shadow/i.test(t.name) ? 'shadow' : /radius|rounded/i.test(t.name) ? 'radius' : /(space|spacing|gap)/i.test(t.name) ? 'padding' : undefined
    if (!slot) continue
    const m = mapValue(slot, t.value, idx)
    if (m.mapped && m.value.startsWith('{')) add(m.value.slice(1, -1), { file: t.file, line: t.line })
  }
  if (family) for (const v of byFamily('font-family')) if (primaryFamily(v.value) === family) { add('font.body', { file: v.file, ...(v.line ? { line: v.line } : {}) }); add('font.heading', { file: v.file, ...(v.line ? { line: v.line } : {}) }) }
  for (const s of detected.components.flatMap((c) => c.slots)) if (s.source) add(s.token, s.source)

  ds.provenance = provenance
  ds.origin = { kind: 'codebase', scanId: scan.id, source: scan.source.label, files: scan.files.map((f) => ({ name: f.path, hash: f.hash })), importedAt: now, notes }
  const ready = detected.components.filter((c) => c.status === 'ready').length
  ds.description = `Generated from ${scan.source.label}: ${detected.components.length} components from ${scan.stats.files} files, ${ready} ready and ${detected.components.length - ready} to review.`
  return { system: ds, notes }
}

/** Components waiting for a decision, in queue order */
export const reviewQueue = (ds: Pick<DesignSystem, 'components'>): ImportedComponent[] => (ds.components ?? []).filter((c) => c.status === 'review')
