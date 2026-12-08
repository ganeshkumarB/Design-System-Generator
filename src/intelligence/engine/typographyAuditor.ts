/**
 * Typography checks: hierarchy order, adherence to the modular scale, line
 * heights, weight discipline, duplicate styles and body/caption readability.
 */
import type { TypeStyle } from '../../types/designSystem'
import { TYPE_STEPS } from '../../engine/typography'
import { ratioFor, scaleSize, snap4, lineHeightPx, typeIssues } from '../../engine/typeScale'
import type { AuditContext, AuditFinding } from '../types/audit.types'
import { finding, list, num, token } from '../utils/issue'

const stylePath = (s: TypeStyle, prop: 'size' | 'weight' | 'line-height' | 'letter-spacing' = 'size') => `text.${s.id}.${prop}`
const HEADING_IDS = new Set(['display', 'h1', 'h2', 'h3', 'h4'])

export function auditTypography(ctx: AuditContext): AuditFinding[] {
  const { typography: t } = ctx.ds
  const styles = t.styles
  const byId = new Map(styles.map((s) => [s.id, s]))
  const out: AuditFinding[] = []

  const hier = ctx.rule('type.hierarchy-inversion')
  if (hier) {
    const order = list(hier.params.order, ['display', 'h1', 'h2', 'h3', 'h4', 'body-lg', 'body']).map((id) => byId.get(id)).filter((s): s is TypeStyle => Boolean(s))
    for (let i = 1; i < order.length; i++) {
      const big = order[i - 1], small = order[i]
      if (big.fontSize > small.fontSize) continue
      out.push(finding(hier, {
        affected: [token(stylePath(big), big.name), token(stylePath(small), small.name)],
        description: `${big.name} is ${big.fontSize}px but ${small.name}, the level below it, is ${small.fontSize}px.`,
        recommendation: `Make ${big.name} larger than ${small.name}, or move ${small.name} down the scale.`,
        expectedImprovement: 'Each level of the hierarchy is visibly larger than the next.',
        evidence: { [big.id]: big.fontSize, [small.id]: small.fontSize },
      }))
    }
  }

  const scale = ctx.rule('type.off-scale-size')
  if (scale) {
    const tol = num(scale.params.tolerancePx, 1)
    for (const s of styles) {
      const step = s.step ?? TYPE_STEPS.find((d) => d.id === s.id)?.step
      let expected: number
      // Sizes set by hand are deliberate and show an Override badge on the Typography page
      if (s.overrides?.includes('fontSize')) continue
      if (step !== undefined) expected = scaleSize(t, step)
      else {
        let best = Infinity
        expected = s.fontSize
        for (let k = -4; k <= 10; k++) {
          const v = t.baseSize * Math.pow(t.scaleRatio, k)
          if (Math.abs(v - s.fontSize) < best) { best = Math.abs(v - s.fontSize); expected = Math.round(v) }
        }
      }
      const diff = Math.abs(expected - s.fontSize)
      if (diff <= tol + 1e-9) continue
      out.push(finding(scale, {
        affected: [token(stylePath(s), s.name)],
        description: `${s.name} is ${s.fontSize}px; the ${t.baseSize}px × ${t.scaleRatio} scale puts ${step !== undefined ? `step ${step}` : 'the nearest step'} at ${expected}px (off by ${diff.toFixed(1)}px).`,
        recommendation: `Set ${s.name} to ${expected}px, or change the base size or ratio if the whole scale should move.`,
        expectedImprovement: 'Sizes sit on one modular scale and keep vertical rhythm.',
        evidence: { actual: s.fontSize, expected, baseSize: t.baseSize, ratio: t.scaleRatio },
        fix: { kind: 'set-type-style', styleId: s.id, prop: 'fontSize', from: s.fontSize, to: expected },
      }))
    }
  }

  const lh = ctx.rule('type.missing-line-height')
  if (lh) {
    for (const s of styles) {
      if (Number.isFinite(s.lineHeight) && s.lineHeight > 0) continue
      const to = HEADING_IDS.has(s.id) || s.font === 'heading' ? num(lh.params.headingDefault, 1.2) : num(lh.params.bodyDefault, 1.5)
      out.push(finding(lh, {
        affected: [token(stylePath(s, 'line-height'), s.name)],
        description: `${s.name} has line height ${String(s.lineHeight)}.`,
        recommendation: `Set the line height to ${to}.`,
        expectedImprovement: 'Wrapped lines no longer overlap; the style renders legibly.',
        evidence: { lineHeight: Number.isFinite(s.lineHeight) ? s.lineHeight : 'missing', suggested: to },
        fix: { kind: 'set-type-style', styleId: s.id, prop: 'lineHeight', from: Number.isFinite(s.lineHeight) ? s.lineHeight : 0, to },
      }))
    }
  }

  const weights = ctx.rule('type.weight-inconsistency')
  if (weights) {
    const max = num(weights.params.maxDistinctWeights, 4)
    const distinct = [...new Set(styles.map((s) => s.fontWeight))].sort((a, b) => a - b)
    if (distinct.length > max) {
      out.push(finding(weights, {
        affected: styles.map((s) => token(stylePath(s, 'weight'), s.name)),
        description: `${distinct.length} distinct weights are in use (${distinct.join(', ')}); the limit is ${max}.`,
        recommendation: 'Consolidate to regular, medium, semibold and bold (or fewer).',
        expectedImprovement: 'Fewer font files to load and a clearer emphasis system.',
        evidence: { distinct: distinct.length, max, weights: distinct.join(', ') },
      }))
    }
    const body = byId.get('body')
    if (body) {
      for (const s of styles) {
        if (!HEADING_IDS.has(s.id) || s.fontWeight >= body.fontWeight) continue
        out.push(finding(weights, {
          affected: [token(stylePath(s, 'weight'), s.name), token(stylePath(body, 'weight'), body.name)],
          description: `${s.name} is weight ${s.fontWeight}, lighter than body text at ${body.fontWeight}.`,
          recommendation: `Give ${s.name} a weight of at least ${body.fontWeight}.`,
          expectedImprovement: 'Headings carry at least as much weight as the text they introduce.',
          evidence: { heading: s.fontWeight, body: body.fontWeight },
          fix: { kind: 'set-type-style', styleId: s.id, prop: 'fontWeight', from: s.fontWeight, to: body.fontWeight },
        }))
      }
    }
  }

  const dupRule = ctx.rule('type.duplicate-style')
  if (dupRule) {
    const groups = new Map<string, TypeStyle[]>()
    for (const s of styles) {
      const key = `${s.fontSize}|${s.fontWeight}|${s.lineHeight}`
      groups.set(key, [...(groups.get(key) ?? []), s])
    }
    for (const g of groups.values()) {
      if (g.length < 2) continue
      out.push(finding(dupRule, {
        affected: g.map((s) => token(stylePath(s), s.name)),
        description: `${g.map((s) => s.name).join(' and ')} share ${g[0].fontSize}px / ${g[0].fontWeight} / ${g[0].lineHeight}.`,
        recommendation: 'Merge them or give one a distinct size, weight or line height.',
        expectedImprovement: 'One appearance has one name, so components pick the same style.',
        evidence: { fontSize: g[0].fontSize, fontWeight: g[0].fontWeight, lineHeight: g[0].lineHeight },
      }))
    }
  }

  const read = ctx.rule('type.body-readability')
  if (read) {
    const minBody = num(read.params.minBodyPx, 14), minLh = num(read.params.minBodyLineHeight, 1.4), minCaption = num(read.params.minCaptionPx, 11)
    const body = byId.get('body')
    if (body && body.fontSize < minBody) {
      out.push(finding(read, {
        affected: [token(stylePath(body), body.name)],
        description: `Body text is ${body.fontSize}px; ${minBody}px is the minimum for sustained reading.`,
        recommendation: `Raise the body size to ${minBody}px.`,
        expectedImprovement: 'Body copy is legible in dense screens without zooming.',
        evidence: { fontSize: body.fontSize, min: minBody },
        fix: { kind: 'set-type-style', styleId: body.id, prop: 'fontSize', from: body.fontSize, to: minBody },
      }))
    }
    if (body && body.lineHeight > 0 && body.lineHeight < minLh) {
      out.push(finding(read, {
        affected: [token(stylePath(body, 'line-height'), body.name)],
        description: `Body line height is ${body.lineHeight}; ${minLh} is the minimum for paragraphs.`,
        recommendation: `Raise the body line height to ${minLh}.`,
        expectedImprovement: 'Paragraphs breathe enough for comfortable reading.',
        evidence: { lineHeight: body.lineHeight, min: minLh },
        fix: { kind: 'set-type-style', styleId: body.id, prop: 'lineHeight', from: body.lineHeight, to: minLh },
      }))
    }
    const caption = byId.get('caption')
    if (caption && caption.fontSize < minCaption) {
      out.push(finding(read, {
        affected: [token(stylePath(caption), caption.name)],
        description: `Caption text is ${caption.fontSize}px; ${minCaption}px is the legibility floor.`,
        recommendation: `Raise the caption size to ${minCaption}px.`,
        expectedImprovement: 'Metadata and hints stay readable.',
        evidence: { fontSize: caption.fontSize, min: minCaption },
        fix: { kind: 'set-type-style', styleId: caption.id, prop: 'fontSize', from: caption.fontSize, to: minCaption },
      }))
    }
  }
  // Grid, weight and hierarchy checks come from typeIssues so this audit and the Typography page agree
  const issues = typeIssues(t)
  const grid = ctx.rule('type.line-height-grid')
  if (grid) {
    for (const i of issues.filter((x) => x.kind === 'off-grid')) {
      const s = byId.get(i.styleId!)!
      const to = ratioFor(snap4(lineHeightPx(s), s.fontSize), s.fontSize)
      out.push(finding(grid, {
        affected: [token(stylePath(s, 'line-height'), s.name)],
        description: i.message,
        recommendation: `Set the line height to ${snap4(lineHeightPx(s), s.fontSize)}px (${to}).`,
        expectedImprovement: 'Text sits on the same 4px rhythm as spacing.',
        evidence: { lineBoxPx: lineHeightPx(s), suggestedPx: snap4(lineHeightPx(s), s.fontSize) },
        fix: { kind: 'set-type-style', styleId: s.id, prop: 'lineHeight', from: s.lineHeight, to },
      }))
    }
  }
  const weight = ctx.rule('type.missing-weight')
  if (weight) {
    for (const i of issues.filter((x) => x.kind === 'missing-weight')) {
      const s = byId.get(i.styleId!)!
      out.push(finding(weight, {
        affected: [token(stylePath(s, 'weight'), s.name)],
        description: i.message,
        recommendation: `Pick a weight ${t[s.font].family} ships, or another family for this slot.`,
        expectedImprovement: 'Text renders in a real cut of the font, as designed.',
        evidence: { weight: s.fontWeight, family: t[s.font].family },
      }))
    }
  }
  const step = ctx.rule('type.heading-step')
  if (step) {
    for (const i of issues.filter((x) => x.kind === 'flat-hierarchy')) {
      const s = byId.get(i.styleId!)!
      out.push(finding(step, {
        affected: [token(stylePath(s), s.name)],
        description: i.message,
        recommendation: `Move ${s.name} up a step, or reset it to the scale.`,
        expectedImprovement: 'Each heading level is visibly distinct from the next.',
        evidence: { fontSize: s.fontSize },
      }))
    }
  }
  return out
}
