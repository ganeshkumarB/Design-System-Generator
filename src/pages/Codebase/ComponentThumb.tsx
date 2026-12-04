/**
 * A small picture of a scanned component for the inventory. Product code is never run, so the
 * picture is the matching library component drawn with the colours, radius, padding and font
 * size found in the component's own styles: an approximation, labelled as one. Components with
 * no library match get a plain placeholder. Thumbnails render only once they scroll near the
 * viewport, so a page of a hundred rows stays light.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Code2 } from 'lucide-react'
import type { ComponentSlotKey, DesignSystem } from '../../types/designSystem'
import { styleKey, type ScannedComponent, type StyleState } from '../../codebase/types'
import type { Classification } from '../../codebase/classify'
import { findComponent } from '../../components/ui-library'
import { catalogTypeOf, colourHex, SLOT_ORDER, SLOT_PROPS } from '../../engine/componentDetect'
import { contrastRatio } from '../../engine/color'
import { varsFor } from '../Components/imported/libraryVars'
import { cx } from '../../utils/format'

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

function detectedVars(c: ScannedComponent, catalog: string): Record<string, string> {
  const map = varsFor(catalog)
  const found: Partial<Record<ComponentSlotKey, string>> = {}
  for (const key of SLOT_ORDER) {
    for (const [state, prop] of SLOT_PROPS[key]) {
      const v = c.style?.decls[state]?.[prop]?.find((x) => ownValue(c, state, prop, x) && cleanValue(key, x))
      if (v) { found[key] = cleanValue(key, v); break }
    }
  }
  // Text that would be unreadable on the detected background most likely belongs to another element
  if (found.text && found.background && contrastRatio(found.text, found.background) < 3) delete found.text
  const out: Record<string, string> = {}
  for (const key of SLOT_ORDER) if (found[key]) for (const v of map[key] ?? []) out[v] = found[key]!
  return out
}

function useNearViewport<T extends Element>() {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    const el = ref.current
    if (!el || seen) return
    const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect() } }, { rootMargin: '300px' })
    io.observe(el)
    return () => io.disconnect()
  }, [seen])
  return { ref, seen }
}

const noop = () => {}

const SIZE = { row: { w: 112, h: 44 }, card: { w: 0, h: 104 } }

export function ComponentThumb({ c, k, ds, vars, size = 'row', className }: { c: ScannedComponent; k: Classification | undefined; ds: DesignSystem; vars: CSSProperties; size?: 'row' | 'card'; className?: string }) {
  const { ref, seen } = useNearViewport<HTMLDivElement>()
  const inner = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const catalog = catalogTypeOf(c, k)
  const def = findComponent(catalog)
  const box = SIZE[size]

  // Shrink the drawing to fit the box, and again if fonts or layout change its size
  useLayoutEffect(() => {
    const el = inner.current
    const outer = ref.current
    if (!el || !outer) return
    const fit = () => {
      const w = box.w || outer.clientWidth
      const s = Math.min(1, (w - 8) / Math.max(1, el.scrollWidth), (box.h - 8) / Math.max(1, el.scrollHeight))
      setScale((p) => (Math.abs(p - s) > 0.01 ? s : p))
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [seen, def, box.w, box.h, ref])

  const frame = cx('relative flex shrink-0 items-center justify-center overflow-hidden rounded-[6px] border', size === 'row' ? 'w-[112px]' : 'w-full', className)
  const height = { height: box.h }

  if (!def || !catalog) {
    return (
      <div ref={ref} aria-hidden title="No library match, so no preview" className={cx(frame, 'border-dashed border-line bg-surface-2 text-ink-3')} style={height}>
        <Code2 size={size === 'row' ? 14 : 18} />
      </div>
    )
  }
  const P = def.Preview
  return (
    <div
      ref={ref}
      aria-hidden
      title={`Approximation: the library ${def.name.toLowerCase()} drawn with the styles found in the code`}
      className={cx(frame, 'ds-preview pointer-events-none border-line')}
      style={{ ...vars, ...detectedVars(c, catalog), ...height }}
    >
      {seen && (
        <div ref={inner} inert className="flex w-max shrink-0 items-center justify-center" style={{ transform: `scale(${scale})`, transformOrigin: 'center' }}>
          <P props={{ ...def.defaults }} set={noop} ds={ds} />
        </div>
      )}
    </div>
  )
}
