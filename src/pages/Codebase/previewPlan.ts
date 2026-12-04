/**
 * Whether a scanned component can be previewed, and with which values. Product code is never run,
 * so a preview is the matching library component drawn with values from the component's own
 * styles. It is drawn only when that says something true about the component.
 */
import type { ComponentSlotKey } from '../../types/designSystem'
import { styleKey, type ScannedComponent, type StyleState } from '../../codebase/types'
import type { Classification } from '../../codebase/classify'
import { findComponent } from '../../components/ui-library'
import { catalogTypeOf, colourHex, SLOT_ORDER, SLOT_PROPS } from '../../engine/componentDetect'
import { contrastRatio } from '../../engine/color'
import { varsFor } from '../Components/imported/libraryVars'

const COLOUR_SLOTS = new Set<ComponentSlotKey>(['background', 'text', 'border', 'hover'])
const LENGTHS = /^-?\d*\.?\d+(px|rem|em)?( -?\d*\.?\d+(px|rem|em)?){0,3}$/

/**
 * A detected value only when it is clearly the right kind: a colour for colour slots, a plain
 * length for sizes, a shadow without product variables. Large components carry styles of inner
 * elements too, so anything doubtful falls back to the system's value instead of guessing.
 */
function cleanValue(key: ComponentSlotKey, raw: string): string | undefined {
  if (/var\(|url\(|gradient\(|^tw:|\$|@/.test(raw)) return undefined
  if (COLOUR_SLOTS.has(key)) return colourHex(raw)
  if (key === 'shadow') return raw
  return LENGTHS.test(raw.trim()) ? raw.trim() : undefined
}

/**
 * Values from shared global utility classes (`.posrel`, `.clr8`, an icon's background) describe
 * whatever element in the component happens to use them, not the component itself, so only the
 * component's own styles, the stylesheets it imports and inline styles are used.
 */
function ownValue(c: ScannedComponent, state: StyleState, prop: string, value: string): boolean {
  const at = c.style?.origins?.[styleKey(state, prop, value)]
  return at === undefined || c.style?.sources[at]?.kind !== 'global-class'
}

export interface Found { key: ComponentSlotKey; value: string; file: string }

function detectedValues(c: ScannedComponent): Found[] {
  const found: Found[] = []
  for (const key of SLOT_ORDER) {
    for (const [state, prop] of SLOT_PROPS[key]) {
      const raw = c.style?.decls[state]?.[prop]?.find((x) => ownValue(c, state, prop, x) && cleanValue(key, x))
      if (!raw) continue
      const at = c.style?.origins?.[styleKey(state, prop, raw)]
      found.push({ key, value: cleanValue(key, raw)!, file: (at !== undefined ? c.style?.sources[at]?.file : undefined) ?? c.file })
      break
    }
  }
  // Text that would be unreadable on the detected background most likely belongs to another element
  const bg = found.find((f) => f.key === 'background')?.value
  const text = found.find((f) => f.key === 'text')?.value
  return bg && text && contrastRatio(text, bg) < 3 ? found.filter((f) => f.key !== 'text') : found
}

/** Slots that describe a component's surface; padding or font size alone would draw the system's own component */
const SURFACE_SLOTS = new Set<ComponentSlotKey>(['background', 'text', 'border', 'radius', 'shadow'])

export type PreviewPlan =
  | { draw: true; catalog: string; name: string; vars: Record<string, string>; fromCode: Found[]; fromSystem: ComponentSlotKey[] }
  | { draw: false; reason: string }

/**
 * Whether a preview would show this component or only a library component that shares its
 * category. A picture is drawn only when the type is known with some confidence and the
 * component's own styles describe its surface; otherwise the reason is given instead.
 */
export function previewPlan(c: ScannedComponent, k: Classification | undefined): PreviewPlan {
  const catalog = catalogTypeOf(c, k)
  const def = findComponent(catalog)
  if (!catalog || !def) return { draw: false, reason: k?.kind ? `There is no library component for ${/^[aeiou]/i.test(k.kind) ? 'an' : 'a'} ${k.kind.toLowerCase()}, so there is nothing faithful to draw.` : 'No library component matches it, so there is nothing faithful to draw.' }
  if (k && k.confidence.label === 'low' && !k.manual) return { draw: false, reason: `Its category is a low-confidence guess (${Math.round(k.confidence.score * 100)}%), so a library ${def.name.toLowerCase()} could look nothing like it. Set the category to draw one.` }
  const fromCode = detectedValues(c)
  if (!fromCode.some((f) => SURFACE_SLOTS.has(f.key))) return { draw: false, reason: 'Its own styles do not describe its surface: its look comes from global classes or the components it renders, which a preview cannot reproduce.' }
  const map = varsFor(catalog)
  const vars: Record<string, string> = {}
  for (const f of fromCode) for (const v of map[f.key] ?? []) vars[v] = f.value
  const fromSystem = SLOT_ORDER.filter((key) => map[key]?.length && !fromCode.some((f) => f.key === key))
  return { draw: true, catalog, name: def.name, vars, fromCode, fromSystem }
}

