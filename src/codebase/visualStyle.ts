/**
 * Visual style identification from the declarations a component's source actually carries
 * (`ScannedComponent.style`), never from its name. Traits (radius, fill, border, shadow, glass,
 * states) are read first; family labels (a pill button, an underline tab bar, an elevated card)
 * follow from the traits plus the component's structure and props. Each label lists the
 * declarations or facts it rests on.
 */
import type { Classification } from './classify'
import { isIconPackage } from './classify'
import type { DeclValues, ScannedComponent, StyleSourceKind, StyleState } from './types'

export type StyleFamily = 'button' | 'dropdown' | 'navigation' | 'card'

export interface StyleLabel { id: string; label: string; evidence: string[] }

export interface StyleTraits {
  radius?: { px: number | null; shape: 'square' | 'rectangle' | 'rounded' | 'large' | 'pill'; raw: string }
  fill: 'solid' | 'translucent' | 'transparent' | 'gradient' | 'none'
  border: boolean
  shadow: 'none' | 'subtle' | 'elevated' | 'glow'
  glass: boolean
  /** Interaction states the source styles, and which properties change */
  states: Partial<Record<Exclude<StyleState, 'base'>, string[]>>
  padding?: string
  height?: string
  fontSize?: string
  fontWeight?: string
  /** How much of the look the source explains */
  coverage: 'styled' | 'partial' | 'none'
}

export interface VisualStyle {
  family?: StyleFamily
  traits: StyleTraits
  labels: StyleLabel[]
  /** How much to trust the labels, from where the declarations came from */
  confidence: 'high' | 'medium' | 'low'
  /** Why there is little or nothing to go on */
  gaps: string[]
}

const FIRST = (d: DeclValues | undefined, ...props: string[]): string | undefined => { for (const p of props) if (d?.[p]?.length) return d[p][0]; return undefined }
const ALL = (d: DeclValues | undefined, ...props: string[]): string[] => props.flatMap((p) => d?.[p] ?? [])

/** `12px`, `0.5rem`, `9999px`, `50%` → pixels; null when it cannot be read */
export function toPx(value: string): number | null {
  const first = value.trim().split(/\s+/)[0]
  const m = /^(-?[\d.]+)(px|rem|em|%)?$/.exec(first)
  if (!m) return null
  const n = parseFloat(m[1])
  if (m[2] === 'rem' || m[2] === 'em') return n * 16
  if (m[2] === '%') return n >= 50 ? 9999 : null
  return n
}

const TRANSPARENT = /^(transparent|none|inherit|initial|unset|tw:transparent|rgba\([^)]*,\s*0\)|#0000(0000)?|hsla?\([^)]*\/\s*0\))$/i
/** Alpha of a colour value when it is clearly below 0.7: `rgba(255,255,255,.12)`, `tw:white/10`, `#ffffff1f` */
function translucent(v: string): boolean {
  let m = /\/\s*(\d{1,3})$/.exec(v) ?? /\/\[(0?\.\d+)\]$/.exec(v)
  if (m) { const a = parseFloat(m[1]); return (a <= 1 ? a : a / 100) < 0.7 }
  m = /rgba?\([^)]*,\s*(0?\.\d+|0)\s*\)/.exec(v) ?? /\/\s*(0?\.\d+)\s*\)/.exec(v)
  if (m) return parseFloat(m[1]) < 0.7
  m = /^#[0-9a-f]{6}([0-9a-f]{2})$/i.exec(v)
  if (m) return parseInt(m[1], 16) / 255 < 0.7
  return false
}
const hasBorder = (v: string) => !/^(none|0|0px|hidden)(\s|$)/.test(v.trim()) && !/^0(px)?\s+(none|solid)/.test(v.trim())
const NEUTRAL_SHADOW = /(rgba?\(\s*0\s*,\s*0\s*,\s*0|rgba?\(\s*(1[0-9]|2[0-9]|[0-9])\s*,\s*(1[0-9]|2[0-9]|[0-9])\s*,|#000|black|hsla?\([^)]*0%\s*\/|tw:(black|gray|slate|zinc|neutral|stone)|var\(--shadow)/

function shadowKind(values: string[], colours: string[]): StyleTraits['shadow'] {
  let kind: StyleTraits['shadow'] = 'none'
  const rank = { none: 0, subtle: 1, elevated: 2, glow: 3 }
  const take = (k: StyleTraits['shadow']) => { if (rank[k] > rank[kind]) kind = k }
  for (const raw of values) {
    const v = raw.trim()
    if (/^(none|0|tw:shadow-none)$/.test(v)) continue
    if (v.startsWith('tw:')) { take(/(lg|xl|2xl)$/.test(v) ? 'elevated' : 'subtle'); continue }
    for (const layer of v.split(/,(?![^(]*\))/)) {
      const nums = [...layer.matchAll(/(-?[\d.]+)(px|rem)?/g)].map((m) => parseFloat(m[1]) * (m[2] === 'rem' ? 16 : 1))
      const [x = 0, y = 0, blur = 0] = nums
      const coloured = !NEUTRAL_SHADOW.test(layer) && /(#|rgb|hsl|oklch|tw:|var\()/.test(layer) && !/inset/.test(layer)
      if (coloured && Math.abs(x) <= 1 && Math.abs(y) <= 2 && blur >= 6) take('glow')
      else if (/inset/.test(layer)) take('subtle')
      else take(blur >= 12 || Math.abs(y) >= 6 ? 'elevated' : 'subtle')
    }
  }
  if (colours.some((c) => !/(black|gray|slate|zinc|neutral|stone)/.test(c))) take('glow')
  return kind
}

export function styleTraits(c: Pick<ScannedComponent, 'style'>): StyleTraits {
  const d = c.style?.decls ?? {}
  const base = d.base
  const radiusRaw = FIRST(base, 'border-radius')
  let radius: StyleTraits['radius']
  if (radiusRaw) {
    const px = Math.max(...ALL(base, 'border-radius').map(toPx).filter((n): n is number => n !== null), -1)
    const val = px < 0 ? null : px
    const shape = val === null ? 'rounded' : val >= 999 ? 'pill' : val === 0 ? 'square' : val <= 3 ? 'rectangle' : val <= 12 ? 'rounded' : 'large'
    radius = { px: val, shape, raw: radiusRaw }
  }
  const bgs = ALL(base, 'background-color')
  const gradient = ALL(base, 'background-image').some((v) => /gradient/.test(v))
  const fill: StyleTraits['fill'] = gradient ? 'gradient'
    : !bgs.length ? 'none'
    : bgs.some((v) => !TRANSPARENT.test(v) && !translucent(v)) ? 'solid'
    : bgs.some((v) => translucent(v)) ? 'translucent'
    : 'transparent'
  const border = ALL(base, 'border', 'border-width').some(hasBorder) || (!!FIRST(base, 'border-color') && !ALL(base, 'border-style').includes('none') && !!FIRST(base, 'border', 'border-width'))
  const shadow = shadowKind(ALL(base, 'box-shadow'), ALL(base, 'box-shadow-color'))
  const glass = ALL(base, 'backdrop-filter').some((v) => /blur/.test(v)) && (fill === 'translucent' || fill === 'none' || fill === 'transparent')
  const states: StyleTraits['states'] = {}
  for (const s of ['hover', 'focus', 'active', 'disabled'] as const) if (d[s] && Object.keys(d[s]!).length) states[s] = Object.keys(d[s]!)
  const sources = c.style?.sources ?? []
  const count = sources.reduce((n, s) => n + s.count, 0)
  return {
    ...(radius ? { radius } : {}),
    fill, border, shadow: glass && shadow === 'glow' ? 'subtle' : shadow, glass, states,
    ...(FIRST(base, 'padding', 'padding-x') ? { padding: [FIRST(base, 'padding'), FIRST(base, 'padding-y'), FIRST(base, 'padding-x')].filter(Boolean).join(' / ') } : {}),
    ...(FIRST(base, 'height', 'min-height') ? { height: FIRST(base, 'height', 'min-height')! } : {}),
    ...(FIRST(base, 'font-size') ? { fontSize: FIRST(base, 'font-size')! } : {}),
    ...(FIRST(base, 'font-weight') ? { fontWeight: FIRST(base, 'font-weight')! } : {}),
    coverage: count === 0 ? 'none' : count < 3 || (c.style?.unmatched?.length ?? 0) > 2 ? 'partial' : 'styled',
  }
}

const decl = (prop: string, values: string[] | undefined, state?: StyleState) => values?.length ? `${state && state !== 'base' ? `${state}: ` : ''}${prop}: ${values.slice(0, 3).join(' | ')}` : undefined
const ev = (...items: Array<string | undefined | false>) => items.filter((x): x is string => !!x)

/** Which label set applies, from the classification and the component's structure */
export function styleFamily(k: Classification | undefined): StyleFamily | undefined {
  const kind = k?.kind ?? ''
  if (k?.category === 'action') return 'button'
  if (k?.category === 'overlay' && kind === 'Dropdown') return 'dropdown'
  if (k?.category === 'form' && (kind === 'Select' || kind === 'Combobox')) return 'dropdown'
  if (k?.category === 'navigation') return 'navigation'
  if (k?.category === 'data-display' && kind === 'Card') return 'card'
  return undefined
}

/** Prop names by their lower-case form (without a leading @), so evidence can quote them as written */
const props = (c: ScannedComponent): Map<string, string> => new Map(c.props.map((p) => [p.name.replace(/^@/, '').toLowerCase(), p.name]))
const named = (p: Map<string, string>, names: string[]) => names.filter((n) => p.has(n)).map((n) => p.get(n)!)

function rendersIcon(c: ScannedComponent, iconIds: Set<string>): string | undefined {
  const pkg = c.externalDependencies.find((d) => isIconPackage(d.from))
  if (pkg) return `Renders ${pkg.name} from ${pkg.from}`
  const own = c.dependencies.find((id) => iconIds.has(id))
  if (own) return `Renders the icon component ${own.split('#')[1] ?? own}`
  if (c.elements.svg) return 'Renders an inline <svg>'
  return undefined
}

function common(t: StyleTraits, d: NonNullable<ScannedComponent['style']>['decls']): StyleLabel[] {
  const base = d.base
  const out: StyleLabel[] = []
  if (t.fill === 'gradient') out.push({ id: 'gradient', label: 'Gradient', evidence: ev(decl('background-image', base?.['background-image'])) })
  if (t.glass) out.push({ id: 'glass', label: 'Glass', evidence: ev(decl('backdrop-filter', base?.['backdrop-filter']), decl('background-color', base?.['background-color'])) })
  if (t.shadow === 'glow') out.push({ id: 'glow', label: 'Glow', evidence: ev(decl('box-shadow', base?.['box-shadow']), decl('shadow colour', base?.['box-shadow-color'])) })
  return out
}

function buttonLabels(c: ScannedComponent, t: StyleTraits, iconIds: Set<string>): StyleLabel[] {
  const d = c.style?.decls ?? {}
  const base = d.base
  const out: StyleLabel[] = []
  const r = t.radius
  if (r?.shape === 'pill') out.push({ id: 'pill', label: 'Pill', evidence: ev(decl('border-radius', base?.['border-radius'])) })
  else if (r && (r.shape === 'rounded' || r.shape === 'large')) out.push({ id: 'rounded', label: 'Rounded', evidence: ev(decl('border-radius', base?.['border-radius'])) })
  else if (r) out.push({ id: 'rectangle', label: 'Rectangle', evidence: ev(decl('border-radius', base?.['border-radius'])) })
  if (t.fill === 'solid') out.push({ id: 'filled', label: 'Filled', evidence: ev(decl('background-color', base?.['background-color'])) })
  if (t.border && t.fill !== 'solid') out.push({ id: 'outlined', label: 'Outlined', evidence: ev(decl('border', [...(base?.border ?? []), ...(base?.['border-width'] ?? [])]), decl('background-color', base?.['background-color'])) })
  const hoverBg = d.hover?.['background-color'] ?? d.hover?.['background-image']
  if ((t.fill === 'transparent' || t.fill === 'none') && !t.border && hoverBg) out.push({ id: 'ghost', label: 'Ghost', evidence: ev(decl('background-color', base?.['background-color']) ?? 'No background in the base state', decl('background-color', hoverBg, 'hover')) })
  else if ((t.fill === 'transparent' || t.fill === 'none') && !t.border && t.shadow === 'none' && t.coverage !== 'none') out.push({ id: 'minimal', label: 'Minimal', evidence: ['No background, border or shadow is declared'] })
  out.push(...common(t, d))
  const p = props(c)
  const icon = rendersIcon(c, iconIds)
  const textual = ['children', 'default', 'label', 'text', 'title'].some((n) => p.has(n))
  const square = (!!base?.width && !!base?.height && base.width[0] === base.height[0]) || (!!base?.padding?.length && /^\S+$/.test(base.padding[0]) && !base['padding-x'])
  if (icon && (!textual || square)) out.push({ id: 'icon-only', label: 'Icon-only', evidence: ev(icon, !textual && 'Takes no label or children', square && 'Equal width and height, or one padding value') })
  return out
}

function dropdownLabels(c: ScannedComponent, t: StyleTraits): StyleLabel[] {
  const d = c.style?.decls ?? {}
  const base = d.base
  const p = props(c)
  const out: StyleLabel[] = []
  const search = named(p, ['searchable', 'filterable', 'search', 'onsearch', 'query', 'filter', 'filteroption', 'remote', 'remotemethod'])
  if (search.length || (c.elements.input && (c.semantics ?? []).some((s) => /role=(listbox|combobox)/.test(s)))) out.push({ id: 'searchable', label: 'Searchable', evidence: ev(search.length > 0 && `Props: ${search.join(', ')}`, !!c.elements.input && 'Renders an <input> with a listbox') })
  const multi = named(p, ['multiple', 'multi', 'ismulti', 'multiselect'])
  if (multi.length) out.push({ id: 'multi-select', label: 'Multi-select', evidence: [`Props: ${multi.join(', ')}`] })
  const floating = c.externalDependencies.find((x) => /(floating-ui|popper|tippy|headlessui|radix-ui)/.test(x.from))
  const positioned = (base?.position ?? []).some((v) => v === 'absolute' || v === 'fixed')
  if ((c.semantics ?? []).includes('portal') || floating || (positioned && t.shadow !== 'none')) out.push({ id: 'floating', label: 'Floating', evidence: ev((c.semantics ?? []).includes('portal') && 'Renders into a portal', floating && `Uses ${floating.from}`, positioned && decl('position', base?.position)) })
  if (t.border) out.push({ id: 'outlined', label: 'Outlined', evidence: ev(decl('border', [...(base?.border ?? []), ...(base?.['border-width'] ?? [])])) })
  else if ((t.fill === 'none' || t.fill === 'transparent') && t.shadow === 'none' && t.coverage !== 'none') out.push({ id: 'minimal', label: 'Minimal', evidence: ['No border, background or shadow is declared'] })
  if (c.elements.select) out.push({ id: 'standard', label: 'Standard', evidence: ['Renders a native <select>'] })
  else if (c.elements.ul || c.elements.li || (c.semantics ?? []).some((s) => /role=(listbox|option|menu)/.test(s)) || c.dependencies.length) out.push({ id: 'custom', label: 'Custom', evidence: ['Builds its own list instead of a native <select>'] })
  out.push(...common(t, d))
  return out
}

function navigationLabels(c: ScannedComponent, t: StyleTraits, k: Classification | undefined): StyleLabel[] {
  const d = c.style?.decls ?? {}
  const base = d.base
  const p = props(c)
  const out: StyleLabel[] = []
  const dir = base?.['flex-direction'] ?? []
  const orientation = c.props.find((x) => x.name === 'orientation' || x.name === 'direction' || x.name === 'vertical')
  if (dir.some((v) => v.startsWith('column')) || (k?.kind === 'Sidebar')) out.push({ id: 'vertical', label: 'Vertical', evidence: ev(decl('flex-direction', dir), k?.kind === 'Sidebar' && 'Classified as a sidebar') })
  else if (dir.some((v) => v.startsWith('row')) || (base?.display ?? []).some((v) => /flex/.test(v))) out.push({ id: 'horizontal', label: 'Horizontal', evidence: ev(decl('display', base?.display), decl('flex-direction', dir)) })
  if (orientation) out.push({ id: 'orientation', label: 'Either orientation', evidence: [`Prop ${orientation.name}${orientation.values ? `: ${orientation.values.join(', ')}` : ''}`] })
  const fixed = (base?.position ?? []).some((v) => v === 'fixed' || v === 'sticky')
  if (fixed && (t.shadow !== 'none' || (t.radius && t.radius.shape !== 'square'))) out.push({ id: 'floating', label: 'Floating', evidence: ev(decl('position', base?.position), decl('box-shadow', base?.['box-shadow']), decl('border-radius', base?.['border-radius'])) })
  const active = d.active
  const bb = base?.['border-bottom']
  const clear = (vs: string[] | undefined) => (vs ?? []).some((v) => /transparent/.test(v))
  const underline = !!active?.['border-bottom'] || !!active?.['text-decoration'] || (!!bb && (!!active?.['border-color'] || clear(bb) || clear(base?.['border-color'])))
  if (underline) out.push({ id: 'underline', label: 'Underline tabs', evidence: ev(decl('border-bottom', bb), decl('border-color', base?.['border-color']), decl('border-bottom', active?.['border-bottom'], 'active'), decl('border-color', active?.['border-color'], 'active'), decl('text-decoration', active?.['text-decoration'], 'active')) })
  const activeBg = active?.['background-color']
  if (activeBg && t.radius?.shape === 'pill') out.push({ id: 'pill', label: 'Pill', evidence: ev(decl('background-color', activeBg, 'active'), decl('border-radius', base?.['border-radius'])) })
  if (k?.kind === 'Segmented control' || ((c.semantics ?? []).includes('role=radiogroup') && activeBg) || (activeBg && t.fill === 'solid' && !underline && t.radius && t.radius.shape !== 'pill')) out.push({ id: 'segmented', label: 'Segmented', evidence: ev(decl('background-color', activeBg, 'active'), decl('background-color', base?.['background-color'])) })
  const collapse = named(p, ['collapsed', 'collapsible', 'iscollapsed', 'expanded', 'mini', 'rail', 'update:collapsed'])
  if (collapse.length || (c.semantics ?? []).includes('aria-expanded')) out.push({ id: 'collapsible', label: 'Collapsible', evidence: ev(collapse.length > 0 && `Props: ${collapse.join(', ')}`, (c.semantics ?? []).includes('aria-expanded') && 'Uses aria-expanded') })
  out.push(...common(t, d))
  return out
}

function cardLabels(c: ScannedComponent, t: StyleTraits): StyleLabel[] {
  const d = c.style?.decls ?? {}
  const base = d.base
  const p = props(c)
  const out: StyleLabel[] = []
  if (t.border) out.push({ id: 'bordered', label: 'Bordered', evidence: ev(decl('border', [...(base?.border ?? []), ...(base?.['border-width'] ?? [])])) })
  if (t.shadow === 'elevated' || t.shadow === 'subtle') out.push({ id: 'elevated', label: 'Elevated', evidence: ev(decl('box-shadow', base?.['box-shadow'])) })
  out.push(...common(t, d))
  const hover = d.hover ? Object.keys(d.hover).filter((x) => /shadow|transform|border|background/.test(x)) : []
  const clickable = named(p, ['onclick', 'click', 'href', 'to', 'selectable', 'clickable', 'hoverable'])
  if (hover.length || clickable.length || (base?.cursor ?? []).includes('pointer')) out.push({ id: 'interactive', label: 'Interactive', evidence: ev(hover.length > 0 && `hover changes ${hover.join(', ')}`, clickable.length > 0 && `Props: ${clickable.join(', ')}`, (base?.cursor ?? []).includes('pointer') && 'cursor: pointer') })
  if (!t.border && t.shadow === 'none' && !t.glass && t.fill !== 'gradient' && t.coverage !== 'none') out.push({ id: 'minimal', label: 'Minimal', evidence: ['No border or shadow is declared'] })
  return out
}

const TRUST: Record<StyleSourceKind, number> = { styled: 3, inline: 3, 'sfc-style': 3, 'css-module': 3, tailwind: 3, stylesheet: 2, 'global-class': 1 }

export function visualStyle(c: ScannedComponent, k: Classification | undefined, iconIds: Set<string> = new Set()): VisualStyle {
  const traits = styleTraits(c)
  const family = styleFamily(k)
  const gaps: string[] = []
  if (!c.style) gaps.push('No class names, styles or stylesheet rules were found for this component in the source.')
  if (c.style?.unmatched?.length) gaps.push(`${c.style.unmatched.length === 20 ? '20 or more' : c.style.unmatched.length} class name${c.style.unmatched.length === 1 ? ' is' : 's are'} not defined in any scanned stylesheet (${c.style.unmatched.slice(0, 5).join(', ')}${c.style.unmatched.length > 5 ? ', …' : ''}); they may come from a UI library or global CSS outside the scan.`)
  const external = c.externalDependencies.filter((x) => !isIconPackage(x.from))
  if (traits.coverage !== 'styled' && external.length) gaps.push(`It renders ${external.slice(0, 3).map((x) => `${x.name} from ${x.from}`).join(', ')}, whose styles are not in the scan.`)
  if (traits.coverage !== 'styled' && !external.length && c.dependencies.length) gaps.push('Much of its look may come from the project components it renders.')
  const unresolved = Object.values(c.style?.decls ?? {}).some((b) => Object.values(b ?? {}).some((vs) => vs.some((v) => /var\(--|\$[\w-]/.test(v))))
  if (unresolved) gaps.push('Some values use variables that are not defined in the scanned stylesheets, so their exact values are unknown.')
  const labels = family === 'button' ? buttonLabels(c, traits, iconIds)
    : family === 'dropdown' ? dropdownLabels(c, traits)
    : family === 'navigation' ? navigationLabels(c, traits, k)
    : family === 'card' ? cardLabels(c, traits)
    : common(traits, c.style?.decls ?? {})
  const trust = Math.min(...(c.style?.sources ?? []).map((s) => TRUST[s.kind]), 3)
  const confidence: VisualStyle['confidence'] = traits.coverage === 'none' ? 'low' : traits.coverage === 'partial' || trust === 1 || unresolved ? 'medium' : trust >= 3 ? 'high' : 'medium'
  return { ...(family ? { family } : {}), traits, labels: labels.filter((l) => l.evidence.length || l.id === 'minimal'), confidence, gaps }
}

export const FAMILY_LABEL: Record<StyleFamily, string> = { button: 'Button styles', dropdown: 'Dropdown styles', navigation: 'Navigation styles', card: 'Card styles' }
