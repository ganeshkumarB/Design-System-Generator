/**
 * Shared pieces for imported codebase components: status badges and the previews.
 *
 * The app never runs product code, so the "current" preview is the matching library component
 * styled with the values the scan detected (through the component's own tokens). It is labelled
 * as an approximation wherever it appears. Custom components have no library match and show a
 * summary of their source instead of a preview.
 */
import type { CSSProperties, ReactNode } from 'react'
import { Code2 } from 'lucide-react'
import type { DesignSystem, ImportedComponent, ImportedStatus } from '../../../types/designSystem'
import { Badge, DsPreview } from '../../../components/common'
import { findComponent, type ComponentDef, type PlayProps } from '../../../components/ui-library'
import { toVarName } from '../../../engine/resolve'
import { SURFACE_SLOTS } from '../../../engine/componentDetect'
import { varsFor } from './libraryVars'
import { cx } from '../../../utils/format'

export const STATUS_LABEL: Record<ImportedStatus, string> = { ready: 'Ready', review: 'Needs review', replaced: 'Replaced' }
const STATUS_TONE: Record<ImportedStatus, 'success' | 'warning' | 'accent'> = { ready: 'success', review: 'warning', replaced: 'accent' }

export function StatusBadge({ status }: { status: ImportedStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>
}

export const importedHref = (id: string) => `#/components?imported=${encodeURIComponent(id)}`

/** CSS variables that paint a library component with an imported component's own tokens */
export function slotStyle(c: Pick<ImportedComponent, 'catalogType' | 'slots'>, values?: Record<string, string>): CSSProperties {
  if (!c.catalogType) return {}
  const map = varsFor(c.catalogType)
  const style: Record<string, string> = {}
  for (const s of c.slots) {
    // `values` paints with given token values (an alias becomes its variable) instead of the live tokens
    const given = values?.[s.token]
    const css = given === undefined ? `var(--ds-${toVarName(s.token)})` : /^\{(.+)\}$/.test(given) ? `var(--ds-${toVarName(given.slice(1, -1))})` : given
    for (const v of map[s.key] ?? []) style[v] = css
  }
  return style as CSSProperties
}

const noop = () => {}

function LibraryRender({ def, ds, style, props }: { def: ComponentDef; ds: DesignSystem; style?: CSSProperties; props?: PlayProps }) {
  const P = def.Preview
  return <div style={style} className="flex w-full items-center justify-center"><P props={{ ...def.defaults, ...props }} set={noop} ds={ds} /></div>
}

/**
 * A preview stage. `fit` shrinks the content for grid thumbnails; it is then inert and hidden from
 * assistive technology, since the card around it carries the name and status.
 */
function Stage({ ds, fit, children, className }: { ds: DesignSystem; fit?: boolean; children: ReactNode; className?: string }) {
  if (fit) {
    return (
      <DsPreview ds={ds} themeId="light" aria-hidden className={cx('pointer-events-none relative flex h-[132px] items-center justify-center overflow-hidden rounded-control border border-line', className)}>
        <div inert className="flex w-[420px] shrink-0 origin-center scale-[0.62] items-center justify-center">{children}</div>
      </DsPreview>
    )
  }
  return <DsPreview ds={ds} className={cx('flex min-h-[180px] items-center justify-center overflow-auto rounded-control border border-line p-6', className)}>{children}</DsPreview>
}

/** The imported component as the system would draw it, from its detected values */
export function ImportedPreview({ c, ds, fit, className, values }: { c: ImportedComponent; ds: DesignSystem; fit?: boolean; className?: string; values?: Record<string, string> }) {
  const def = findComponent(c.catalogType)
  // Without its own fill, text, border, radius or shadow the drawing would be the system's component, not this one
  if (!def || !c.catalogType || !c.slots.some((s) => SURFACE_SLOTS.has(s.key))) return <CustomSummary c={c} fit={fit} className={className} />
  return <Stage ds={ds} fit={fit} className={className}><LibraryRender def={def} ds={ds} style={slotStyle(c, values)} /></Stage>
}

/** A library component drawn with the system's own tokens, for the replacement side of a comparison */
export function LibraryPreview({ id, ds, fit, className }: { id: string; ds: DesignSystem; fit?: boolean; className?: string }) {
  const def = findComponent(id)
  if (!def) return null
  return <Stage ds={ds} fit={fit} className={className}><LibraryRender def={def} ds={ds} /></Stage>
}

function noPreviewReason(c: Pick<ImportedComponent, 'catalogType' | 'reasons'>): string {
  if (c.catalogType) return 'Its own styles do not describe its surface, so no preview.'
  if (c.reasons.some((r) => r.startsWith('Its type is a low-confidence guess'))) return 'Its type is uncertain, so no preview.'
  return 'No library match, so no preview.'
}

export function CustomSummary({ c, fit, className }: { c: Pick<ImportedComponent, 'name' | 'kind' | 'propNames' | 'sourceFile' | 'catalogType' | 'reasons'>; fit?: boolean; className?: string }) {
  return (
    <div className={cx('flex flex-col items-center justify-center gap-1.5 rounded-control border border-dashed border-line-strong bg-surface-2 px-4 text-center', fit ? 'h-[132px]' : 'min-h-[180px] py-6', className)}>
      <Code2 size={18} aria-hidden className="text-ink-3" />
      <p className="text-[12.5px] font-medium text-ink-2">{c.catalogType ? (findComponent(c.catalogType)?.name ?? 'Component') : c.kind ? `Custom ${c.kind.toLowerCase()}` : 'Custom component'}</p>
      <p className="text-[11.5px] text-ink-3">{noPreviewReason(c)} {c.propNames.length} {c.propNames.length === 1 ? 'prop' : 'props'}.</p>
    </div>
  )
}

export const APPROXIMATION_NOTE = 'Approximation from detected styles: the library component drawn with the values found in the code. Product code is never run.'
