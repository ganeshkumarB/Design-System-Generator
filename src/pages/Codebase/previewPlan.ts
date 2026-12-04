/**
 * Whether a scanned component can be previewed, and with which values. Product code is never run,
 * so a preview is the matching library component drawn with values from the component's own
 * styles. It is drawn only when that says something true about the component.
 */
import type { ComponentSlotKey } from '../../types/designSystem'
import { styleKey, type ScannedComponent } from '../../codebase/types'
import type { Classification } from '../../codebase/classify'
import { findComponent } from '../../components/ui-library'
import { catalogTypeOf, colourHex, ownSlotValues, SLOT_ORDER, SURFACE_SLOTS } from '../../engine/componentDetect'
import { varsFor } from '../Components/imported/libraryVars'

export interface Found { key: ComponentSlotKey; value: string; file: string }

/** The component's own values (see ownSlotValues), in a form a browser can paint: Tailwind sizes and names are not */
function detectedValues(c: ScannedComponent): Found[] {
  const out: Found[] = []
  for (const v of ownSlotValues(c)) {
    const colour = v.key === 'background' || v.key === 'text' || v.key === 'border' || v.key === 'hover'
    const value = colour ? colourHex(v.raw) : v.raw.startsWith('tw:') ? undefined : v.raw.trim()
    if (!value) continue
    const at = c.style?.origins?.[styleKey(v.state, v.prop, v.raw)]
    out.push({ key: v.key, value, file: (at !== undefined ? c.style?.sources[at]?.file : undefined) ?? c.file })
  }
  return out
}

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

