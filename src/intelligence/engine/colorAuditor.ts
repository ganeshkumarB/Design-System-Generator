/**
 * Colour checks: palette hygiene (duplicates, scale order), semantic contract
 * (missing tokens, suspicious mappings, flat interactive states, brand usage)
 * and WCAG contrast for every semantic token in every theme.
 */
import { SHADE_KEYS, type ColorFamily, type ShadeKey, type Theme } from '../../types/designSystem'
import { SEMANTIC_TOKEN_DEFS, shadeStep } from '../../engine/themes'
import { parseReference, resolveTokenValue } from '../../engine/resolve'
import { describeHue } from '../../engine/color'
import { counterpartFor } from '../../components/tokens/contrast'
import type { AuditContext, AuditFinding, Fix, Severity } from '../types/audit.types'
import { exactColorDuplicates, nearColorDuplicates, type ColorItem } from '../utils/duplicateDetection'
import { formatRatio, isLight, lightness, nearestPassingShade, normalizedHex, ratio } from '../utils/colorContrast'
import { finding, num, theme as themeItem, token } from '../utils/issue'

const semanticPath = (name: string) => `color.${name}`
const shadeItems = (families: ColorFamily[]): ColorItem[] => families.flatMap((f) => SHADE_KEYS.map((k) => ({ id: `color.${f.id}.${k}`, hex: f.scale[k] })))

export function auditColors(ctx: AuditContext): AuditFinding[] {
  const { ds } = ctx
  const out: AuditFinding[] = []
  const items = shadeItems(ds.colors)

  const dup = ctx.rule('color.duplicate-shade')
  if (dup) {
    for (const group of exactColorDuplicates(items)) {
      const hex = normalizedHex(group[0].hex)!
      out.push(finding(dup, {
        affected: group.map((g) => token(g.id)),
        description: `${group.map((g) => g.id.replace(/^color\./, '')).join(', ')} are all ${hex}.`,
        recommendation: group.length > 2 || group.some((g) => g.id.split('.')[1] !== group[0].id.split('.')[1])
          ? 'Keep one shade per family distinct: adjust the duplicate shade so the two ramps diverge, or point the semantic tokens that need this colour at a single family.'
          : 'Re-generate the ramp or hand-adjust one of the two shades so each step is distinct.',
        expectedImprovement: 'A palette where every named shade is a distinct colour.',
        evidence: { hex, count: group.length },
      }))
    }
  }

  const near = ctx.rule('color.near-duplicate-shade')
  if (near) {
    const threshold = num(near.params.threshold, 0.012)
    // Within a family only: the 50 shades of different hues are expected to converge on near-white
    const pairs = ds.colors.flatMap((f) => nearColorDuplicates(shadeItems([f]), threshold))
    for (const pair of pairs) {
      out.push(finding(near, {
        affected: [token(pair.a.id), token(pair.b.id)],
        description: `${pair.a.id.replace(/^color\./, '')} (${pair.a.hex}) and ${pair.b.id.replace(/^color\./, '')} (${pair.b.hex}) are ${pair.distance.toFixed(4)} apart in OKLab (threshold ${threshold}).`,
        recommendation: 'Move one shade further along the ramp or remove the redundant step so each shade is visibly different.',
        expectedImprovement: 'Every shade in the scale is distinguishable, so states that step one shade apart remain visible.',
        evidence: { distance: Number(pair.distance.toFixed(4)), threshold, a: pair.a.hex, b: pair.b.hex },
      }))
    }
  }

  const mono = ctx.rule('color.scale-not-monotonic')
  if (mono) {
    const tol = num(mono.params.tolerance, 0.005)
    for (const f of ds.colors) {
      const inversions: string[] = []
      for (let i = 1; i < SHADE_KEYS.length; i++) {
        const prev = f.scale[SHADE_KEYS[i - 1]], cur = f.scale[SHADE_KEYS[i]]
        if (!normalizedHex(prev) || !normalizedHex(cur)) continue
        if (lightness(cur) > lightness(prev) + tol) inversions.push(`${SHADE_KEYS[i]} (${cur}, L ${lightness(cur).toFixed(3)}) is lighter than ${SHADE_KEYS[i - 1]} (${prev}, L ${lightness(prev).toFixed(3)})`)
      }
      if (inversions.length) {
        out.push(finding(mono, {
          affected: [token(`color.${f.id}`, f.name)],
          description: `In the ${f.name} family, ${inversions.join('; ')}.`,
          recommendation: 'Re-order or re-generate the ramp so lightness falls steadily from 50 to 950.',
          expectedImprovement: 'Shade numbers predict relative lightness again, so hover/active steps move in one direction.',
          evidence: { family: f.id, inversions: inversions.length },
        }))
      }
    }
  }

  for (const theme of ds.themes) out.push(...auditTheme(ctx, theme))
  return out
}

function auditTheme(ctx: AuditContext, theme: Theme): AuditFinding[] {
  const { ds } = ctx
  const out: AuditFinding[] = []
  const resolved = (name: string): string | undefined => {
    const raw = theme.semantic[name]
    return raw === undefined ? undefined : resolveTokenValue(raw, ds.colors)
  }
  const familyOf = (name: string): ColorFamily | undefined => {
    const ref = parseReference(theme.semantic[name] ?? '')
    return ref ? ds.colors.find((c) => c.id === ref.family) : undefined
  }

  const missing = ctx.rule('color.missing-semantic-token')
  if (missing) {
    const absent = SEMANTIC_TOKEN_DEFS.filter((d) => theme.semantic[d.name] === undefined)
    if (absent.length) {
      out.push(finding(missing, {
        affected: [...absent.map((d) => token(semanticPath(d.name), d.name)), themeItem(theme.id, theme.name)],
        themeId: theme.id,
        description: `${theme.name} theme lacks ${absent.length} contract token${absent.length > 1 ? 's' : ''}: ${absent.map((d) => d.name).join(', ')}.`,
        recommendation: 'Add the missing tokens to the theme; the generator can supply defaults for the theme mode.',
        expectedImprovement: 'Every component variable resolves in this theme.',
        evidence: { missing: absent.length, themeId: theme.id },
      }))
    }
  }

  const mapping = ctx.rule('color.semantic-mapping')
  if (mapping) {
    const text = resolved('text.primary'), canvas = resolved('background.canvas')
    if (text && canvas && normalizedHex(text) && normalizedHex(canvas)) {
      const textL = lightness(text), canvasL = lightness(canvas)
      const wrong = theme.mode === 'light' ? textL > canvasL : textL < canvasL
      if (wrong) {
        out.push(finding(mapping, {
          affected: [token(semanticPath('text.primary'), 'text.primary'), token(semanticPath('background.canvas'), 'background.canvas'), themeItem(theme.id, theme.name)],
          themeId: theme.id,
          description: `In the ${theme.name} (${theme.mode}) theme text.primary (${text}, L ${textL.toFixed(2)}) is ${theme.mode === 'light' ? 'lighter' : 'darker'} than background.canvas (${canvas}, L ${canvasL.toFixed(2)}).`,
          recommendation: theme.mode === 'light' ? 'Map text.primary to a dark neutral (800–950) and the canvas to a light one (50–100).' : 'Map text.primary to a light neutral (50–200) and the canvas to a dark one (900–950).',
          expectedImprovement: 'Body text is darker than the page in light mode and lighter in dark mode, as every component assumes.',
          evidence: { textL: Number(textL.toFixed(3)), canvasL: Number(canvasL.toFixed(3)), themeId: theme.id },
        }))
      }
    }
    const STATUS: { status: 'success' | 'warning' | 'error' | 'info'; hues: [number, number][] }[] = [
      { status: 'error', hues: [[330, 360], [0, 50]] },
      { status: 'success', hues: [[100, 180]] },
      { status: 'warning', hues: [[40, 100]] },
      { status: 'info', hues: [[200, 290]] },
    ]
    for (const { status, hues } of STATUS) {
      for (const name of [`feedback.${status}`, `text.${status}`]) {
        const raw = theme.semantic[name]
        const hex = resolved(name)
        if (!raw || !hex || !normalizedHex(hex)) continue
        const fam = familyOf(name)
        const roleOk = fam ? fam.role === status : false
        if (roleOk) continue
        const h = hueOf(hex)
        const hueOk = h !== null && hues.some(([a, b]) => h >= a && h <= b)
        if (hueOk) continue
        out.push(finding(mapping, {
          affected: [token(semanticPath(name), name), themeItem(theme.id, theme.name)],
          themeId: theme.id,
          description: `${name} maps to ${raw}${raw !== hex ? ` (${hex})` : ''}, which is ${fam ? `from the ${fam.name} family (role ${fam.role})` : `a ${describeHue(hex)} literal`}, not a ${status} colour.`,
          recommendation: `Map ${name} to a shade of the family with role "${status}".`,
          expectedImprovement: 'Status colours match the meaning users have learned for them.',
          evidence: { value: raw, resolved: hex, themeId: theme.id },
        }))
      }
    }
  }

  const contrast = ctx.rule('color.contrast')
  if (contrast) {
    const uiSeverity = (contrast.params.uiSeverity as Severity | undefined) ?? 'warning'
    const seen = new Set<string>()
    for (const def of SEMANTIC_TOKEN_DEFS) {
      const cp = counterpartFor(def.name)
      if (cp.min <= 0) continue
      const key = [def.name, cp.token].sort().join('|') + `@${cp.min}`
      if (seen.has(key)) continue
      seen.add(key)
      const fgRaw = theme.semantic[def.name], bgRaw = theme.semantic[cp.token]
      if (fgRaw === undefined || bgRaw === undefined) continue
      const fg = resolveTokenValue(fgRaw, ds.colors), bg = resolveTokenValue(bgRaw, ds.colors)
      const r = ratio(fg, bg)
      if (r === null || r >= cp.min) continue
      const fam = familyOf(def.name)
      let fix: Fix | undefined
      let suggestion = ''
      if (fam) {
        const shade = nearestPassingShade(fam, bg, cp.min, fg)
        if (shade && `${fam.id}.${shade}` !== fgRaw) {
          fix = { kind: 'set-semantic', themeId: theme.id, token: def.name, from: fgRaw, to: `${fam.id}.${shade}` }
          suggestion = ` Use ${fam.id}.${shade} (${fam.scale[shade]}, ${formatRatio(ratio(fam.scale[shade], bg)!)}) instead.`
        } else suggestion = ` No shade of ${fam.name} passes against ${cp.token}; change ${cp.token} or pick another family.`
      } else suggestion = ` ${def.name} is a literal; choose a value that reaches ${cp.min}:1 against ${bg}.`
      const textLevel = cp.min >= num(contrast.params.textMin, 4.5)
      out.push(finding(contrast, {
        affected: [token(semanticPath(def.name), def.name), token(semanticPath(cp.token), cp.token), themeItem(theme.id, theme.name)],
        themeId: theme.id,
        severity: textLevel ? undefined : uiSeverity,
        title: textLevel ? 'Text contrast below WCAG AA' : 'UI contrast below 3:1',
        description: `${def.name} (${fgRaw}${fgRaw !== fg ? ` → ${fg}` : ''}) on ${cp.token} (${bgRaw}${bgRaw !== bg ? ` → ${bg}` : ''}) is ${formatRatio(r)} in the ${theme.name} theme; ${cp.min}:1 is required.`,
        recommendation: `Raise the contrast of ${def.name} against ${cp.token} to at least ${cp.min}:1.${suggestion}`,
        expectedImprovement: `The pair meets WCAG ${cp.min >= 4.5 ? '1.4.3 (AA text)' : '1.4.11 (non-text)'} in the ${theme.name} theme.`,
        evidence: { ratio: Number(r.toFixed(2)), required: cp.min, fg, bg, themeId: theme.id },
        fix,
      }))
    }
  }

  const states = ctx.rule('color.missing-interactive-state')
  if (states) {
    const PAIRS: [string, string][] = [
      ['interactive.primary-hover', 'interactive.primary'], ['interactive.primary-active', 'interactive.primary'],
      ['interactive.primary-subtle-hover', 'interactive.primary-subtle'], ['interactive.secondary-hover', 'interactive.secondary'],
      ['interactive.neutral-hover', 'interactive.neutral'], ['feedback.error-hover', 'feedback.error'],
    ]
    for (const [state, base] of PAIRS) {
      const s = resolved(state), b = resolved(base)
      if (!s || !b || normalizedHex(s) !== normalizedHex(b)) continue
      const ref = parseReference(theme.semantic[base])
      let fix: Extract<Fix, { kind: 'set-semantic' }> | undefined
      let dirWord = 'darker'
      if (ref) {
        const fam = ds.colors.find((c) => c.id === ref.family)
        const dir = fam && isLight(fam.scale[ref.shade]) ? 1 : -1
        dirWord = dir === 1 ? 'darker' : 'lighter'
        const next: ShadeKey = shadeStep(ref.shade, dir)
        if (fam && next !== ref.shade) fix = { kind: 'set-semantic', themeId: theme.id, token: state, from: theme.semantic[state], to: `${fam.id}.${next}` }
      }
      out.push(finding(states, {
        affected: [token(semanticPath(state), state), token(semanticPath(base), base), themeItem(theme.id, theme.name)],
        themeId: theme.id,
        description: `${state} and ${base} both resolve to ${normalizedHex(s)} in the ${theme.name} theme.`,
        recommendation: fix ? `Step ${state} one shade ${dirWord} (${fix.to}).` : `Give ${state} a value one shade away from ${base}.`,
        expectedImprovement: 'Hover and pressed states become visible on every component using the token.',
        evidence: { hex: normalizedHex(s) ?? s, themeId: theme.id },
        fix,
      }))
    }
  }

  const brand = ctx.rule('color.brand-unused')
  if (brand) {
    const primary = ds.colors.find((c) => c.role === 'primary')
    if (primary) {
      const users = Object.entries(theme.semantic).filter(([name, raw]) => !name.startsWith('focus.') && parseReference(raw)?.family === primary.id).map(([name]) => name)
      if (!users.length) {
        out.push(finding(brand, {
          affected: [token(`color.${primary.id}`, primary.name), themeItem(theme.id, theme.name)],
          themeId: theme.id,
          description: `No semantic token in the ${theme.name} theme maps to the ${primary.name} family except the focus ring.`,
          recommendation: 'Map interactive.primary, text.link and background.brand to the primary family.',
          expectedImprovement: 'The brand colour appears on primary actions and links in this theme.',
          evidence: { themeId: theme.id },
        }))
      }
    }
  }
  return out
}

/** HSL hue in degrees for status-family range checks; null for neutrals (no measurable hue) */
function hueOf(hex: string): number | null {
  const n = normalizedHex(hex)
  if (!n || describeHue(n) === 'neutral') return null
  const r = parseInt(n.slice(1, 3), 16) / 255, g = parseInt(n.slice(3, 5), 16) / 255, b = parseInt(n.slice(5, 7), 16) / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  if (max === min) return null
  const d = max - min
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return h * 60
}
