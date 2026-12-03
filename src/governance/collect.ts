/**
 * The style values governance looks at, read once from a scan: every declaration value of every
 * component with the property family it belongs to, where it came from and whether it was written
 * through a variable. Drift, token usage and the health monitor all start here.
 */
import type { ScanResult, ScannedComponent, StyleSourceKind, StyleState } from '../codebase/types'
import { styleKey } from '../codebase/types'
import { colourInShorthand, splitOutside } from './values'

export type ValueFamily = 'color' | 'spacing' | 'radius' | 'font-size' | 'font-weight' | 'font-family' | 'shadow'

export const FAMILY_LABEL: Record<ValueFamily, string> = {
  color: 'Colour', spacing: 'Spacing', radius: 'Radius', 'font-size': 'Font size', 'font-weight': 'Font weight', 'font-family': 'Font family', shadow: 'Shadow',
}

const FAMILY_OF: Record<string, ValueFamily> = {
  color: 'color', 'background-color': 'color', 'border-color': 'color', 'ring-color': 'color', 'box-shadow-color': 'color',
  padding: 'spacing', 'padding-x': 'spacing', 'padding-y': 'spacing', margin: 'spacing', 'margin-x': 'spacing', 'margin-y': 'spacing', gap: 'spacing', 'row-gap': 'spacing', 'column-gap': 'spacing',
  'border-radius': 'radius', 'font-size': 'font-size', 'font-weight': 'font-weight', 'font-family': 'font-family', 'box-shadow': 'shadow',
}
/** Shorthands whose colour part is checked against the palette */
const COLOUR_SHORTHANDS = new Set(['border', 'border-top', 'border-right', 'border-bottom', 'border-left', 'outline'])
/** Shorthands whose parts are each a length on the scale */
const MULTI = new Set(['padding', 'margin', 'padding-x', 'padding-y', 'margin-x', 'margin-y', 'border-radius', 'gap'])

export interface StyleValue {
  component: ScannedComponent
  state: StyleState
  /** Property as recorded by the scan (`padding-x` stands for left and right) */
  prop: string
  family: ValueFamily
  /** One value; shorthands are split into their parts */
  value: string
  /** The whole declaration value, when `value` is one part of it */
  whole?: string
  /** Variable the value was written through (`--radius-lg`); the value is then the variable's definition */
  via?: string
  sourceKind?: StyleSourceKind
  /** Written as a Tailwind arbitrary value (`p-[13px]`), so no Tailwind config can change it */
  arbitrary?: boolean
  /** File the declaration was found in: the component's own file or a stylesheet */
  file: string
  /** Line, when the declaration sits in the component's own file */
  line?: number
}

export function familyOf(prop: string): ValueFamily | undefined {
  return Object.hasOwn(FAMILY_OF, prop) ? FAMILY_OF[prop] : COLOUR_SHORTHANDS.has(prop) ? 'color' : undefined
}

/** Every governed style value of a component */
export function componentValues(c: ScannedComponent): StyleValue[] {
  const out: StyleValue[] = []
  const style = c.style
  if (!style) return out
  for (const [state, bucket] of Object.entries(style.decls) as Array<[StyleState, Record<string, string[]> | undefined]>) {
    for (const [prop, values] of Object.entries(bucket ?? {})) {
      const family = familyOf(prop)
      if (!family) continue
      for (const raw of values) {
        const k = styleKey(state, prop, raw)
        // `text-[#ff00ff]` reaches the scan as `tw:[#ff00ff]`: its value is the literal inside the brackets
        const bracket = /^tw:\[(.+)\]$/.exec(raw)
        const v = bracket ? bracket[1].replace(/_/g, ' ') : raw
        const src = style.origins && Object.hasOwn(style.origins, k) ? style.sources[style.origins[k]] : undefined
        const file = src?.file ?? c.file
        const base: Omit<StyleValue, 'value'> = {
          component: c, state, prop, family,
          ...(style.viaToken && Object.hasOwn(style.viaToken, k) ? { via: style.viaToken[k] } : {}),
          ...(src ? { sourceKind: src.kind } : {}),
          ...(bracket || (src?.kind === 'tailwind' && src.detail?.includes(`[${v.replace(/ /g, '_')}]`)) ? { arbitrary: true } : {}),
          file,
          ...(file === c.file ? { line: c.line } : {}),
        }
        if (COLOUR_SHORTHANDS.has(prop)) {
          const part = colourInShorthand(v)?.part ?? (v.startsWith('tw:') ? v : splitOutside(v).find((p) => /^(var\(|\$|tw:)/.test(p)))
          if (part) out.push({ ...base, value: part, whole: v })
          continue
        }
        if (MULTI.has(prop)) {
          const parts = splitOutside(v.replace(/\s*\/\s*/g, ' '))
          if (parts.length > 1) { for (const p of new Set(parts)) out.push({ ...base, value: p, whole: v }); continue }
        }
        if (family === 'shadow' && v.startsWith('tw:shadow')) { out.push({ ...base, value: v }); continue }
        out.push({ ...base, value: v })
      }
    }
  }
  return out
}

/** Modules a component touches: where it is defined and where it is used */
export const modulesOf = (c: ScannedComponent): string[] => [...new Set([c.module, ...c.modules])]

/** Hex literals in component source outside style declarations (chart colours, theme objects), which the style facts do not cover */
export function sourceHexLiterals(c: ScannedComponent): Array<{ value: string; count: number }> {
  return c.tokenRefs.filter((t) => t.kind === 'hex-literal').map((t) => ({ value: t.value, count: t.count }))
}

/** True when a file in the scan configures Tailwind's theme, so its default scale may not apply */
export const hasTailwindConfig = (scan: Pick<ScanResult, 'files'>): boolean => scan.files.some((f) => /(^|\/)tailwind\.config\.(js|cjs|mjs|ts|cts|mts)$/.test(f.path))
