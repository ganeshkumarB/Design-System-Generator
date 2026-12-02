/**
 * Spacing, radius and elevation scale checks. Spacing is judged against the
 * base grid and its own progression; radius against duplication and spread;
 * shadows by parsing the px numbers of each layer so the ramp must grow.
 */
import type { AuditContext, AuditFinding, Fix } from '../types/audit.types'
import { numericDuplicates } from '../utils/duplicateDetection'
import { finding, num, px, token } from '../utils/issue'

const spacingPath = (name: string) => `spacing.${name}`
const radiusPath = (id: string) => `radius.${id}`
const shadowPath = (id: string) => `shadow.${id}`

export function auditSpacing(ctx: AuditContext): AuditFinding[] {
  return [...auditSpacingScale(ctx), ...auditRadius(ctx), ...auditElevation(ctx)]
}

function auditSpacingScale(ctx: AuditContext): AuditFinding[] {
  const { ds } = ctx
  const out: AuditFinding[] = []
  const spacing = ds.spacing
  const values = new Set(spacing.map((s) => s.value))

  const grid = ctx.rule('spacing.off-grid')
  if (grid) {
    const g = num(grid.params.gridPx, 4)
    for (const s of spacing) {
      if (s.value <= 0 || s.value % g === 0) continue
      const nearest = Math.max(g, Math.round(s.value / g) * g)
      const fix: Fix = values.has(nearest) ? { kind: 'remove-spacing', id: s.id, value: s.value } : { kind: 'set-spacing', id: s.id, from: s.value, to: nearest }
      out.push(finding(grid, {
        affected: [token(spacingPath(s.name), `spacing.${s.name}`)],
        description: `spacing.${s.name} is ${px(s.value)}, not a multiple of the ${g}px grid.`,
        recommendation: fix.kind === 'remove-spacing' ? `Remove it; ${px(nearest)} already exists in the scale.` : `Snap it to ${px(nearest)}.`,
        expectedImprovement: 'Every gap aligns to the grid.',
        evidence: { value: s.value, grid: g, nearest },
        fix,
      }))
    }
  }

  const dup = ctx.rule('spacing.duplicate')
  if (dup) {
    for (const g of numericDuplicates(spacing.map((s) => ({ id: s.id, value: s.value })))) {
      const toks = g.map((i) => spacing.find((s) => s.id === i.id)!)
      out.push(finding(dup, {
        affected: toks.map((s) => token(spacingPath(s.name), `spacing.${s.name}`)),
        description: `${toks.map((s) => `spacing.${s.name}`).join(' and ')} are both ${px(g[0].value)}.`,
        recommendation: `Remove spacing.${toks[toks.length - 1].name} and point its users at spacing.${toks[0].name}.`,
        expectedImprovement: 'One name per value in the spacing scale.',
        evidence: { value: g[0].value, count: g.length },
        fix: { kind: 'remove-spacing', id: toks[toks.length - 1].id, value: toks[toks.length - 1].value },
      }))
    }
  }

  const unused = ctx.rule('spacing.unused')
  if (unused) {
    const idle = spacing.filter((s) => (ctx.usage.get(spacingPath(s.name))?.count ?? 0) === 0)
    if (idle.length) {
      out.push(finding(unused, {
        affected: idle.map((s) => token(spacingPath(s.name), `spacing.${s.name}`)),
        description: `${idle.length} of ${spacing.length} spacing tokens are not read by the component stylesheet or any component token: ${idle.map((s) => `${s.name} (${px(s.value)})`).join(', ')}.`,
        recommendation: 'Confirm whether product code uses them; retire the ones nothing reads.',
        expectedImprovement: 'A spacing scale that reflects what is actually used.',
        evidence: { unused: idle.length, total: spacing.length },
      }))
    }
  }

  const sorted = [...spacing].sort((a, b) => a.value - b.value)
  const breaks = progressionBreaks(sorted.map((s) => s.value))
  if (breaks.length) {
    const culprits = new Set<number>()
    for (const i of breaks) for (const c of [i - 1, i, i + 1]) if (c >= 0 && c < sorted.length && progressionBreaks(sorted.filter((_, j) => j !== c).map((s) => s.value)).length < breaks.length) culprits.add(c)
    const arbitrary = ctx.rule('spacing.arbitrary-value')
    if (arbitrary && culprits.size) {
      for (const c of [...culprits].sort((a, b) => a - b)) {
        const s = sorted[c]
        out.push(finding(arbitrary, {
          affected: [token(spacingPath(s.name), `spacing.${s.name}`)],
          description: `spacing.${s.name} (${px(s.value)}) sits between ${c > 0 ? px(sorted[c - 1].value) : 'the start'} and ${c < sorted.length - 1 ? px(sorted[c + 1].value) : 'the end'} and breaks the step progression of the scale.`,
          recommendation: 'Remove it, or move it onto the progression the rest of the scale follows.',
          expectedImprovement: 'Steps grow predictably along the scale.',
          evidence: { value: s.value, previous: c > 0 ? sorted[c - 1].value : 0, next: c < sorted.length - 1 ? sorted[c + 1].value : 0 },
          fix: { kind: 'remove-spacing', id: s.id, value: s.value },
        }))
      }
    }
    const inconsistent = ctx.rule('spacing.inconsistent-progression')
    if (inconsistent && !culprits.size) {
      out.push(finding(inconsistent, {
        affected: sorted.map((s) => token(spacingPath(s.name), `spacing.${s.name}`)),
        description: `Step sizes along the scale are ${diffs(sorted.map((s) => s.value)).join(', ')}px; they shrink after growing at ${breaks.length} point${breaks.length > 1 ? 's' : ''}.`,
        recommendation: 'Rebuild the scale on a 4px base with steps that never shrink (for example 4, 8, 12, 16, 24, 32, 48, 64).',
        expectedImprovement: 'A progression designers can extend without guessing.',
        evidence: { breaks: breaks.length, steps: sorted.length },
      }))
    }
  }

  const minScale = ctx.rule('spacing.missing-scale')
  if (minScale) {
    const min = num(minScale.params.minSteps, 6)
    if (spacing.length < min) {
      out.push(finding(minScale, {
        affected: sorted.map((s) => token(spacingPath(s.name), `spacing.${s.name}`)),
        description: `Only ${spacing.length} spacing steps are defined; ${min} is the minimum.`,
        recommendation: 'Add the missing steps so layouts do not need hard-coded gaps.',
        expectedImprovement: 'Common gaps all have a token.',
        evidence: { steps: spacing.length, min },
      }))
    }
  }
  return out
}

const diffs = (values: number[]) => values.slice(1).map((v, i) => v - values[i])

/** Indices i (into the diff list) where step i is smaller than step i-1 */
function progressionBreaks(values: number[]): number[] {
  const d = diffs(values)
  const out: number[] = []
  for (let i = 1; i < d.length; i++) if (d[i] < d[i - 1]) out.push(i)
  return out
}

function auditRadius(ctx: AuditContext): AuditFinding[] {
  const { ds } = ctx
  const out: AuditFinding[] = []
  const dup = ctx.rule('radius.duplicate')
  if (dup) {
    for (const g of numericDuplicates(ds.radius.map((r) => ({ id: r.id, value: r.value })))) {
      const toks = g.map((i) => ds.radius.find((r) => r.id === i.id)!)
      out.push(finding(dup, {
        affected: toks.map((r) => token(radiusPath(r.id), `radius.${r.id}`)),
        description: `${toks.map((r) => `radius.${r.id}`).join(' and ')} are both ${px(g[0].value)}.`,
        recommendation: `Keep radius.${toks[0].id}; repoint component tokens that use radius.${toks.slice(1).map((r) => r.id).join('/')} and remove it.`,
        expectedImprovement: 'One name per radius value.',
        evidence: { value: g[0].value, count: g.length },
      }))
    }
  }
  const variation = ctx.rule('radius.excessive-variation')
  if (variation) {
    const pill = num(variation.params.pillValue, 9999), max = num(variation.params.maxDistinct, 7)
    const distinct = [...new Set(ds.radius.filter((r) => r.value < pill).map((r) => r.value))].sort((a, b) => a - b)
    if (distinct.length > max) {
      out.push(finding(variation, {
        affected: ds.radius.filter((r) => r.value < pill).map((r) => token(radiusPath(r.id), `radius.${r.id}`)),
        description: `${distinct.length} distinct radii (${distinct.map(px).join(', ')}) exceed the limit of ${max}.`,
        recommendation: 'Consolidate to none, sm, md, lg, xl and full.',
        expectedImprovement: 'A shape language with a few recognisable corner sizes.',
        evidence: { distinct: distinct.length, max },
      }))
    }
  }
  return out
}

/** Largest blur and y-offset across the layers of a box-shadow value */
export function shadowMetrics(value: string): { blur: number; offsetY: number } {
  let blur = 0, offsetY = 0
  for (const layer of value.split(/,(?![^(]*\))/)) {
    const nums = [...layer.matchAll(/(-?\d*\.?\d+)px/g)].map((m) => Number(m[1]))
    if (nums.length >= 3) { offsetY = Math.max(offsetY, Math.abs(nums[1])); blur = Math.max(blur, nums[2]) }
  }
  return { blur, offsetY }
}

function auditElevation(ctx: AuditContext): AuditFinding[] {
  const { ds } = ctx
  const out: AuditFinding[] = []
  const grow = ctx.rule('shadow.not-increasing')
  if (grow) {
    for (let i = 1; i < ds.shadows.length; i++) {
      const prev = ds.shadows[i - 1], cur = ds.shadows[i]
      const a = shadowMetrics(prev.value), b = shadowMetrics(cur.value)
      if (b.blur > a.blur || b.offsetY > a.offsetY) continue
      out.push(finding(grow, {
        affected: [token(shadowPath(prev.id), `shadow.${prev.id}`), token(shadowPath(cur.id), `shadow.${cur.id}`)],
        description: `shadow.${cur.id} (blur ${b.blur}px, y ${b.offsetY}px) is not larger than shadow.${prev.id} (blur ${a.blur}px, y ${a.offsetY}px).`,
        recommendation: `Increase the blur or offset of shadow.${cur.id} so each level is visibly higher than the last.`,
        expectedImprovement: 'Each elevation reads as higher than the one below it.',
        evidence: { prevBlur: a.blur, prevOffsetY: a.offsetY, blur: b.blur, offsetY: b.offsetY },
      }))
    }
  }
  const levels = ctx.rule('shadow.missing-hierarchy')
  if (levels) {
    const min = num(levels.params.minLevels, 3)
    if (ds.shadows.length < min) {
      out.push(finding(levels, {
        affected: ds.shadows.map((s) => token(shadowPath(s.id), `shadow.${s.id}`)),
        description: `Only ${ds.shadows.length} shadow level${ds.shadows.length === 1 ? '' : 's'} defined; ${min} are needed for resting, raised and overlay surfaces.`,
        recommendation: 'Add shadow levels for raised cards, menus and dialogs.',
        expectedImprovement: 'Layering is legible across cards, popovers and modals.',
        evidence: { levels: ds.shadows.length, min },
      }))
    }
  }
  return out
}
