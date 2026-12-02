/**
 * Component checks from the registry (`COMPONENTS`) and the component
 * stylesheet. The registry declares which tokens, states, sizes and variants a
 * component has; the stylesheet shows which literals bypass tokens.
 */
import { COMPONENTS, type ComponentDef } from '../../components/ui-library/registry'
import type { AuditContext, AuditFinding } from '../types/audit.types'
import { componentTokenToPath } from '../utils/tokenUsage'
import { component, finding, list, token } from '../utils/issue'

/** `.ds-btn` → the component defs that render that block */
const BLOCK_COMPONENTS: Record<string, string[]> = {
  'ds-btn': ['primary-button', 'secondary-button', 'tertiary-button', 'destructive-button', 'ghost-button', 'icon-button'],
  'ds-field': ['text-input', 'search-input', 'textarea', 'select', 'date-input'],
  'ds-input': ['text-input', 'search-input', 'textarea', 'select', 'date-input'],
  'ds-select': ['select'],
  'ds-check': ['checkbox', 'radio'],
  'ds-toggle': ['toggle'],
  'ds-tabs': ['tabs'], 'ds-tab': ['tabs'],
  'ds-breadcrumb': ['breadcrumb'],
  'ds-pagination': ['pagination'],
  'ds-sidenav': ['sidebar-navigation'],
  'ds-menu': ['dropdown-menu'],
  'ds-card': ['card'], 'ds-badge': ['badge'], 'ds-avatar': ['avatar'], 'ds-avatar-group': ['avatar'], 'ds-table': ['table'], 'ds-tooltip': ['tooltip'],
  'ds-alert': ['alert'], 'ds-toast': ['toast'], 'ds-dialog': ['dialog', 'modal'], 'ds-backdrop': ['dialog', 'modal'], 'ds-progress': ['progress-bar'], 'ds-skeleton': ['skeleton'],
}

function componentsForBlock(block: string, defs: ComponentDef[]): ComponentDef[] {
  const ids = BLOCK_COMPONENTS[block] ?? defs.filter((d) => block === `ds-${d.id}` || block.startsWith(`ds-${d.id.split('-')[0]}`)).map((d) => d.id)
  return ids.map((id) => defs.find((d) => d.id === id)).filter((d): d is ComponentDef => Boolean(d))
}

export function auditComponents(ctx: AuditContext, defs: ComponentDef[] = COMPONENTS): AuditFinding[] {
  const out: AuditFinding[] = []
  const anyIndex = [...ctx.indexes.values()]
  const exists = (path: string) => anyIndex.some((idx) => idx.some((e) => e.path === path))

  const hard = ctx.rule('component.hardcoded-color')
  if (hard) {
    const seen = new Set<string>()
    for (const h of ctx.css.hardcoded) {
      const key = `${h.selector}|${h.property}|${h.literal}`
      if (seen.has(key)) continue
      seen.add(key)
      const comps = componentsForBlock(h.block, defs)
      const affected = comps.length ? comps.map((c) => component(c.id, c.name)) : [component(h.block, h.block)]
      out.push(finding(hard, {
        affected: [...affected, token(`css:${h.selector} ${h.property}`, `${h.selector} { ${h.property} }`)],
        description: `\`${h.selector}\` sets \`${h.property}: ${h.literal}\` instead of a token.`,
        recommendation: h.property === 'color' ? 'Use var(--ds-color-text-on-primary) (or the on-fill token for that surface) so the label follows the theme.' : 'Use var(--ds-color-surface-default) or another semantic surface token.',
        expectedImprovement: 'The rule follows theme changes like every other component colour.',
        evidence: { selector: h.selector, property: h.property, literal: h.literal },
      }))
    }
  }

  const variants = ctx.rule('component.missing-variants')
  if (variants) {
    const cats = list(variants.params.categoriesWithVariants, ['buttons']), ids = list(variants.params.idsWithVariants, ['badge', 'alert', 'card'])
    for (const d of defs) {
      if (d.variantKey) continue
      if (!cats.includes(d.category) && !ids.includes(d.id)) continue
      out.push(finding(variants, {
        affected: [component(d.id, d.name)],
        description: `${d.name} (${d.category}) declares no variant key.`,
        recommendation: 'Add a variant option (for example emphasis or tone) and wire it to the preview.',
        expectedImprovement: 'Teams pick a variant instead of forking the component.',
        evidence: { component: d.id, category: d.category },
      }))
    }
  }

  const states = ctx.rule('component.missing-states')
  if (states) {
    const cats = list(states.params.interactiveCategories, ['buttons', 'inputs', 'navigation'])
    const required = list(states.params.required, ['disabled', 'focus'])
    const exempt = list(states.params.disabledExempt, [])
    for (const d of defs) {
      if (!cats.includes(d.category)) continue
      const missing = required.filter((s) => !(d.states as string[]).includes(s) && !(s === 'disabled' && exempt.includes(d.id)))
      if (!missing.length) continue
      out.push(finding(states, {
        affected: [component(d.id, d.name)],
        description: `${d.name} declares states ${d.states.join(', ') || 'none'}; missing ${missing.join(' and ')}.`,
        recommendation: `Add the ${missing.join(' and ')} state${missing.length > 1 ? 's' : ''} and map ${missing.includes('focus') ? 'focus.ring' : 'disabled.*'} tokens to it.`,
        expectedImprovement: 'Keyboard users can see focus; disabled controls explain themselves.',
        evidence: { component: d.id, missing: missing.join(', ') },
      }))
    }
  }

  const sizes = ctx.rule('component.inconsistent-sizes')
  if (sizes) {
    const allowed = list(sizes.params.allowedSizes, ['sm', 'md', 'lg'])
    for (const d of defs) {
      const odd = (d.sizes ?? []).map((s) => s.value).filter((v) => !allowed.includes(v))
      if (!odd.length) continue
      out.push(finding(sizes, {
        affected: [component(d.id, d.name)],
        description: `${d.name} declares sizes ${odd.join(', ')} outside ${allowed.join('/')}.`,
        recommendation: `Rename the sizes to ${allowed.join('/')}.`,
        expectedImprovement: 'A size prop means the same thing on every component.',
        evidence: { component: d.id, sizes: odd.join(', ') },
      }))
    }
  }

  const heights = ctx.rule('component.inconsistent-input-heights')
  if (heights) {
    const inputs = defs.filter((d) => d.category === 'inputs')
    const byHeight = new Map<string, string[]>()
    for (const d of inputs) for (const t of d.tokens) if (/^control\.h\./.test(t.token)) byHeight.set(t.token, [...(byHeight.get(t.token) ?? []), d.id])
    if (byHeight.size > 1) {
      out.push(finding(heights, {
        affected: inputs.filter((d) => d.tokens.some((t) => /^control\.h\./.test(t.token))).map((d) => component(d.id, d.name)),
        description: `Inputs reference ${byHeight.size} different control heights: ${[...byHeight].map(([t, ids]) => `${t} (${ids.join(', ')})`).join('; ')}.`,
        recommendation: 'Align every text-like input on control.h.md.',
        expectedImprovement: 'Inputs line up with buttons in toolbars and forms.',
        evidence: { heights: [...byHeight.keys()].join(', ') },
      }))
    }
  }

  const ring = ctx.rule('component.focus-ring-undeclared')
  if (ring) {
    const cats = list(ring.params.interactiveCategories, ['buttons', 'inputs', 'navigation'])
    for (const d of defs) {
      if (!cats.includes(d.category) || d.tokens.some((t) => t.token === 'focus.ring')) continue
      out.push(finding(ring, {
        affected: [component(d.id, d.name)],
        description: `${d.name} does not list focus.ring among its tokens.`,
        recommendation: 'Declare focus.ring (and focus.ring-offset) and render the ring on :focus-visible.',
        expectedImprovement: 'A visible focus indicator is part of the component contract.',
        evidence: { component: d.id },
      }))
    }
  }

  const broken = ctx.rule('component.broken-token')
  if (broken) {
    for (const d of defs) {
      const seenTok = new Set<string>()
      const missing = d.tokens.filter((t) => !seenTok.has(t.token) && seenTok.add(t.token) && !exists(componentTokenToPath(t.token, t.kind)))
      if (!missing.length) continue
      out.push(finding(broken, {
        affected: [component(d.id, d.name), ...missing.map((t) => token(componentTokenToPath(t.token, t.kind), t.token))],
        description: `${d.name} reads ${missing.map((t) => t.token).join(', ')}, which ${missing.length > 1 ? 'do' : 'does'} not exist in this system.`,
        recommendation: 'Define the missing tokens or repoint the component at tokens the system has.',
        expectedImprovement: 'The component resolves every variable it reads.',
        evidence: { component: d.id, missing: missing.map((t) => t.token).join(', ') },
      }))
    }
  }
  return out
}
