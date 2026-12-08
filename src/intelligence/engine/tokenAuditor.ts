/**
 * Token-level checks across tiers: usage, broken references, collapsed text
 * hierarchy, naming and literals that should be references.
 */
import { SHADE_KEYS } from '../../types/designSystem'
import { generateComponentTokens } from '../../engine/tokens'
import { isReference, parseReference, resolveTokenValue } from '../../engine/resolve'
import { parseBraceReference, type TokenEntry } from '../../engine/tokenModel'
import type { AuditContext, AuditFinding, Fix, Severity } from '../types/audit.types'
import { normalizedHex } from '../utils/colorContrast'
import { finding, list, theme as themeItem, token } from '../utils/issue'
import { styleUsedInCss } from '../utils/tokenUsage'

/** Primitive heads with a visible consumer; the rest have none in the preview stylesheet and are not judged */
const USAGE_JUDGED_HEADS = new Set(['spacing', 'radius', 'shadow', 'sizing', 'text'])

export function auditTokens(ctx: AuditContext): AuditFinding[] {
  const { ds } = ctx
  const out: AuditFinding[] = []
  const primaryTheme = ds.themes.find((t) => t.id === ds.activeThemeId) ?? ds.themes[0]
  const primaryIndex = ctx.indexes.get(primaryTheme.id) ?? []

  const unused = ctx.rule('tokens.unused')
  if (unused) {
    const primitiveSeverity = (unused.params.primitiveSeverity as Severity | undefined) ?? 'suggestion'
    const groups: { label: string; tier: string; severity?: Severity; entries: TokenEntry[] }[] = [
      { label: 'semantic', tier: 'semantic', entries: [] },
      { label: 'component', tier: 'component', entries: [] },
      { label: 'custom', tier: 'custom', entries: [] },
      { label: 'primitive', tier: 'primitive', severity: primitiveSeverity, entries: [] },
    ]
    const seenStyles = new Set<string>()
    for (const e of primaryIndex) {
      if ((ctx.usage.get(e.path)?.count ?? 0) > 0) continue
      if (e.tier === 'primitive') {
        const head = e.path.split('.')[0]
        if (!USAGE_JUDGED_HEADS.has(head) || head === 'spacing') continue
        if (head === 'text') {
          const styleId = e.path.split('.')[1]
          if (seenStyles.has(styleId) || styleUsedInCss(styleId, ctx.css) || usedByStyle(ctx, styleId)) continue
          seenStyles.add(styleId)
          groups[3].entries.push({ ...e, path: `text.${styleId}` })
          continue
        }
      }
      groups.find((g) => g.tier === e.tier)?.entries.push(e)
    }
    for (const g of groups) {
      if (!g.entries.length) continue
      const names = g.entries.map((e) => e.path.replace(/^color\./, ''))
      out.push(finding(unused, {
        affected: g.entries.map((e) => token(e.path, e.path.replace(/^color\./, ''))),
        severity: g.severity,
        title: `Unused ${g.label} tokens`,
        description: `${g.entries.length} ${g.label} token${g.entries.length > 1 ? 's are' : ' is'} not read by the component stylesheet, any component or another token: ${names.join(', ')}.`,
        recommendation: g.tier === 'primitive' ? 'Confirm product usage; retire or document the ones nothing reads.' : 'Wire the tokens into the components that should use them, or remove them from the contract.',
        expectedImprovement: 'Every token in the system has a known consumer.',
        evidence: { count: g.entries.length, tier: g.tier },
      }))
    }
  }

  const broken = ctx.rule('tokens.broken-reference')
  if (broken) {
    for (const theme of ds.themes) {
      for (const [name, raw] of Object.entries(theme.semantic)) {
        const ref = parseReference(raw)
        if (!ref || ds.colors.some((c) => c.id === ref.family)) continue
        out.push(finding(broken, {
          affected: [token(`color.${name}`, name), themeItem(theme.id, theme.name)],
          themeId: theme.id,
          description: `${name} references ${raw} but no colour family is called "${ref.family}" (${theme.name} theme).`,
          recommendation: 'Point the token at an existing family, or add the family.',
          expectedImprovement: 'The token resolves to a real colour.',
          evidence: { value: raw, themeId: theme.id },
        }))
      }
    }
    const defaults = new Map(generateComponentTokens().map((t) => [t.name, t.value]))
    const exists = (path: string) => primaryIndex.some((e) => e.path === path) || ds.themes.some((t) => (ctx.indexes.get(t.id) ?? []).some((e) => e.path === path))
    for (const c of ds.componentTokens) {
      const ref = parseBraceReference(c.value)
      if (!ref || exists(ref)) continue
      const def = defaults.get(c.name)
      const defRef = def ? parseBraceReference(def) : null
      const fix: Fix | undefined = def && defRef && exists(defRef) && def !== c.value ? { kind: 'set-component-token', id: c.id, from: c.value, to: def } : undefined
      out.push(finding(broken, {
        affected: [token(c.name), token(ref)],
        description: `${c.name} references {${ref}}, which does not exist.`,
        recommendation: fix ? `Restore the generator default ${def}.` : 'Point the alias at an existing token.',
        expectedImprovement: 'The component variable resolves again in every theme and export.',
        evidence: { value: c.value, target: ref },
        fix,
      }))
    }
    for (const c of ds.customTokens) {
      const ref = parseBraceReference(c.value)
      if (!ref || exists(ref)) continue
      out.push(finding(broken, {
        affected: [token(c.name), token(ref)],
        description: `${c.name} references {${ref}}, which does not exist.`,
        recommendation: 'Point the alias at an existing token or give it a literal value.',
        expectedImprovement: 'The custom token resolves in every export.',
        evidence: { value: c.value, target: ref },
      }))
    }
  }

  const textDup = ctx.rule('tokens.duplicate-text-mapping')
  if (textDup) {
    const names = list(textDup.params.tokens, ['text.primary', 'text.secondary', 'text.tertiary', 'text.disabled'])
    for (const theme of ds.themes) {
      const byHex = new Map<string, string[]>()
      for (const n of names) {
        const raw = theme.semantic[n]
        if (raw === undefined) continue
        const hex = normalizedHex(resolveTokenValue(raw, ds.colors))
        if (!hex) continue
        byHex.set(hex, [...(byHex.get(hex) ?? []), n])
      }
      for (const [hex, group] of byHex) {
        if (group.length < 2) continue
        out.push(finding(textDup, {
          affected: [...group.map((n) => token(`color.${n}`, n)), themeItem(theme.id, theme.name)],
          themeId: theme.id,
          description: `${group.join(' and ')} all resolve to ${hex} in the ${theme.name} theme.`,
          recommendation: 'Give each level its own neutral shade (for example 900 / 600 / 500 in light, 50 / 300 / 400 in dark).',
          expectedImprovement: 'Primary, secondary and tertiary text rank information again.',
          evidence: { hex, count: group.length, themeId: theme.id },
        }))
      }
    }
  }

  const naming = ctx.rule('tokens.naming')
  if (naming) {
    const pattern = new RegExp(typeof naming.params.pattern === 'string' ? naming.params.pattern : '^[a-z0-9]+(?:-[a-z0-9]+)*(?:\\.[a-z0-9]+(?:-[a-z0-9]+)*)+$')
    const offenders = [...ds.componentTokens.map((c) => ({ name: c.name, tier: 'component' })), ...ds.customTokens.map((c) => ({ name: c.name, tier: 'custom' }))].filter((c) => !pattern.test(c.name))
    if (offenders.length) {
      out.push(finding(naming, {
        affected: offenders.map((o) => token(o.name)),
        description: `${offenders.length} token name${offenders.length > 1 ? 's do' : ' does'} not follow lower-case kebab-case dot paths: ${offenders.map((o) => o.name).join(', ')}.`,
        recommendation: 'Rename to `group.role-modifier` form (for example brand.hero-gradient).',
        expectedImprovement: 'One spelling per token in CSS variables and exports.',
        evidence: { count: offenders.length },
      }))
    }
  }

  const hard = ctx.rule('tokens.hardcoded-value')
  if (hard) {
    const shadeByHex = new Map<string, string>()
    for (const f of ds.colors) for (const k of SHADE_KEYS) { const h = normalizedHex(f.scale[k]); if (h && !shadeByHex.has(h)) shadeByHex.set(h, `${f.id}.${k}`) }
    for (const theme of ds.themes) {
      for (const [name, raw] of Object.entries(theme.semantic)) {
        if (isReference(raw)) continue
        const hex = normalizedHex(raw)
        const match = hex ? shadeByHex.get(hex) : undefined
        if (!match) continue
        out.push(finding(hard, {
          affected: [token(`color.${name}`, name), themeItem(theme.id, theme.name)],
          themeId: theme.id,
          description: `${name} stores the literal ${raw} in the ${theme.name} theme; ${match} is the same colour.`,
          recommendation: `Reference ${match} instead of the literal.`,
          expectedImprovement: 'The token follows the palette when the shade changes.',
          evidence: { literal: raw, match, themeId: theme.id },
          fix: { kind: 'set-semantic', themeId: theme.id, token: name, from: raw, to: match },
        }))
      }
    }
    const primitives = primaryIndex.filter((e) => e.tier === 'primitive')
    const findPrimitive = (name: string, value: string): TokenEntry | undefined => {
      const hex = normalizedHex(value)
      if (hex) { const m = shadeByHex.get(hex); return m ? primitives.find((e) => e.path === `color.${m}`) : undefined }
      const candidates = primitives.filter((e) => e.resolved === value.trim())
      if (!candidates.length) return undefined
      const leaf = name.split('.').pop() ?? ''
      const prefer = /radius/.test(leaf) ? 'radius' : /height|row-height|size/.test(leaf) ? 'sizing' : /padding|gap|inset|margin/.test(leaf) ? 'spacing' : /shadow/.test(leaf) ? 'shadow' : /width/.test(leaf) ? 'border' : null
      return (prefer && candidates.find((e) => e.path.startsWith(`${prefer}.`))) ?? candidates[0]
    }
    for (const c of [...ds.componentTokens.map((c) => ({ ...c, tier: 'component' as const })), ...ds.customTokens.map((c) => ({ ...c, tier: 'custom' as const }))]) {
      if (parseBraceReference(c.value)) continue
      const match = findPrimitive(c.name, c.value)
      if (!match) continue
      const fix: Fix = c.tier === 'component' ? { kind: 'set-component-token', id: c.id, from: c.value, to: `{${match.path}}` } : { kind: 'set-custom-token', id: c.id, from: c.value, to: `{${match.path}}` }
      out.push(finding(hard, {
        affected: [token(c.name), token(match.path)],
        description: `${c.name} stores the literal ${c.value}; ${match.path} has the same value.`,
        recommendation: `Reference {${match.path}} instead of the literal.`,
        expectedImprovement: 'One source of truth: the alias follows the core value.',
        evidence: { literal: c.value, match: match.path },
        fix,
      }))
    }
  }
  return out
}

/** Any of the style's four properties referenced by a component or alias token */
function usedByStyle(ctx: AuditContext, styleId: string): boolean {
  for (const prop of ['size', 'weight', 'line-height', 'letter-spacing']) if ((ctx.usage.get(`text.${styleId}.${prop}`)?.count ?? 0) > 0) return true
  return false
}
