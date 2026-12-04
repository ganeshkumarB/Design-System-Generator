/**
 * A small picture of a scanned component for the inventory. Product code is never run, so the
 * picture is the matching library component drawn with the colours, radius, padding and font
 * size found in the component's own styles: an approximation, labelled as one. Components with
 * no library match get a plain placeholder. Thumbnails render only once they scroll near the
 * viewport, so a page of a hundred rows stays light.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Code2 } from 'lucide-react'
import type { DesignSystem } from '../../types/designSystem'
import type { ScannedComponent } from '../../codebase/types'
import type { Classification } from '../../codebase/classify'
import { findComponent } from '../../components/ui-library'
import { previewPlan } from './previewPlan'
import { cx } from '../../utils/format'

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

const SIZE = { row: { w: 112, h: 44 }, card: { w: 0, h: 104 }, detail: { w: 0, h: 200 } }

export function ComponentThumb({ c, k, ds, vars, size = 'row', className }: { c: ScannedComponent; k: Classification | undefined; ds: DesignSystem; vars: CSSProperties; size?: keyof typeof SIZE; className?: string }) {
  const { ref, seen } = useNearViewport<HTMLDivElement>()
  const inner = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const plan = useMemo(() => previewPlan(c, k), [c, k])
  const def = plan.draw ? findComponent(plan.catalog) : undefined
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

  const frame = cx('relative flex shrink-0 items-center justify-center overflow-hidden rounded-[6px] border', size === 'row' ? 'w-[112px]' : 'w-full', size === 'detail' && 'rounded-[10px]', className)
  const height = { height: box.h }

  if (!plan.draw || !def) {
    return (
      <div ref={ref} aria-hidden title={plan.draw ? undefined : `No preview. ${plan.reason}`} className={cx(frame, 'border-dashed border-line bg-surface-2 text-ink-3')} style={height}>
        <Code2 size={size === 'row' ? 14 : 20} />
      </div>
    )
  }
  const P = def.Preview
  return (
    <div
      ref={ref}
      aria-hidden
      title={`Approximation: the library ${def.name.toLowerCase()} drawn with ${plan.fromCode.length} ${plan.fromCode.length === 1 ? 'value' : 'values'} from this component's own styles`}
      className={cx(frame, 'ds-preview pointer-events-none border-line')}
      style={{ ...vars, ...plan.vars, ...height }}
    >
      {seen && (
        <div ref={inner} inert className="flex w-max shrink-0 items-center justify-center" style={{ transform: `scale(${scale})`, transformOrigin: 'center' }}>
          <P props={{ ...def.defaults }} set={noop} ds={ds} />
        </div>
      )}
    </div>
  )
}
