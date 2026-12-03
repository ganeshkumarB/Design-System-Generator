/**
 * Static accessibility checks on generated components: the saved custom
 * components (node trees) and the built-in generated library (registry
 * metadata only). Nothing is rendered; each rule reads the definition the
 * renderer and the code generator read, and records a pass as well as a
 * problem so the workspace can show what was checked.
 *
 * Missing-label, missing-focus-state and removed-focus-indicator decisions come
 * from the component validator, and styles are layered by the renderer's own
 * `effectiveStyle`, so the builder and this workspace never disagree.
 */
import type { DesignSystem, Theme } from '../types/designSystem'
import { contrastRatio } from '../engine/color'
import { componentCatalog, type CatalogEntry } from '../engine/componentCatalog'
import { validateComponent } from '../component-generator/engine/componentValidator'
import { isInteractiveKind } from '../component-generator/engine/componentComposer'
import { effectiveStyle } from '../component-generator/engine/responsiveEngine'
import { resolveTokenValue } from '../component-generator/utils/tokenResolver'
import type { ComponentDefinition, ComponentNode, NodeKind, StyleProps } from '../component-generator/types/component.types'
import type { CategoryId, Outcome, WcagRef, WorkspaceFinding } from './types'
import { wcag } from './wcag'

const FIELD_KINDS: NodeKind[] = ['input', 'textarea', 'select', 'checkbox', 'radio', 'toggle']
const NAMED_CONTROLS: NodeKind[] = ['button', 'icon-button', 'link']
/** Kinds whose own `color` paints text the user reads */
const TEXT_KINDS: NodeKind[] = ['button', 'link', 'text', 'heading', 'badge', 'avatar', 'alert', 'toast', 'input', 'textarea', 'select', 'checkbox', 'radio', 'toggle', 'menu', 'tabs', 'breadcrumb', 'pagination']
const INTERACTIVE_ROLES = ['button', 'link', 'checkbox', 'switch', 'tab', 'menuitem', 'option', 'radio', 'textbox', 'combobox', 'slider']
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const nodeName = (n: ComponentNode) => text(n.name) || n.kind

interface Visit { node: ComponentNode; parent: ComponentNode | null; isRoot: boolean }
function visit(root: ComponentNode): Visit[] {
  const out: Visit[] = []
  const walk = (node: ComponentNode, parent: ComponentNode | null) => { out.push({ node, parent, isRoot: parent === null }); for (const c of node.children ?? []) walk(c, node) }
  walk(root, null)
  return out
}

interface RuleDef { rule: string; ruleName: string; category: CategoryId; wcag: WcagRef; alsoWcag?: WcagRef[] }
const R = {
  controlName: { rule: 'cmp-control-name', ruleName: 'Buttons and links have an accessible name', category: 'accessible-names', wcag: wcag('4.1.2') },
  formLabel: { rule: 'cmp-form-label', ruleName: 'Form fields have a label', category: 'form-labels', wcag: wcag('3.3.2'), alsoWcag: [wcag('1.3.1'), wcag('4.1.2')] },
  imageAlt: { rule: 'cmp-image-alt', ruleName: 'Images have alternative text', category: 'image-alt', wcag: wcag('1.1.1') },
  dialogName: { rule: 'cmp-dialog-name', ruleName: 'Dialogs have a title', category: 'dialog-semantics', wcag: wcag('4.1.2') },
  headingOrder: { rule: 'cmp-heading-order', ruleName: 'Heading levels do not skip', category: 'heading-hierarchy', wcag: wcag('1.3.1') },
  clickTarget: { rule: 'cmp-click-target', ruleName: 'Actions sit on keyboard-operable elements', category: 'keyboard', wcag: wcag('2.1.1'), alsoWcag: [wcag('4.1.2')] },
  role: { rule: 'cmp-role-semantics', ruleName: 'Interactive roles sit on native controls', category: 'interactive-semantics', wcag: wcag('4.1.2') },
  linkHref: { rule: 'cmp-link-href', ruleName: 'Links have a destination', category: 'interactive-semantics', wcag: wcag('4.1.2') },
  focusState: { rule: 'cmp-focus-state', ruleName: 'Interactive parts define a focus state', category: 'focus-visibility', wcag: wcag('2.4.7') },
  focusIndicator: { rule: 'cmp-focus-indicator', ruleName: 'Focus styles keep a visible indicator', category: 'focus-visibility', wcag: wcag('2.4.7') },
  errorText: { rule: 'cmp-error-text', ruleName: 'Errors are described in text', category: 'error-messaging', wcag: wcag('3.3.1') },
  errorAssociation: { rule: 'cmp-error-association', ruleName: 'Error text is tied to its field', category: 'error-messaging', wcag: wcag('3.3.1'), alsoWcag: [wcag('1.3.1')] },
  contrast: { rule: 'cmp-text-contrast', ruleName: 'Text contrast in variants and states', category: 'color-contrast', wcag: wcag('1.4.3') },
} satisfies Record<string, RuleDef>

/** Findings for one saved component. `library` (by id) lets the validator resolve references. */
export function componentFindings(def: ComponentDefinition, ds: DesignSystem, library: Record<string, ComponentDefinition> = {}): WorkspaceFinding[] {
  const out: WorkspaceFinding[] = []
  const href = `#/cg-builder?id=${encodeURIComponent(def.id)}`
  const push = (r: RuleDef, key: string, outcome: Outcome, title: string, explanation: string, suggestion?: string, extra: Partial<WorkspaceFinding> = {}) => {
    out.push({
      id: `gc:${def.id}:${r.rule}:${key}`, source: 'generated-component', category: r.category, rule: r.rule, ruleName: r.ruleName, wcag: r.wcag, alsoWcag: r.alsoWcag,
      outcome, title, explanation, suggestion: outcome === 'pass' ? undefined : suggestion,
      affected: { kind: 'component', label: def.name, href, componentId: def.id, componentName: def.name },
      ...extra,
    })
  }

  const issues = validateComponent(def, ds, { ...library, [def.id]: def }).issues
  const missingLabel = new Set(issues.filter((i) => i.id.startsWith('a11y-missing-label:')).map((i) => i.id.slice('a11y-missing-label:'.length)))
  const missingFocus = new Set(issues.filter((i) => i.id.startsWith('focus-state-missing:')).map((i) => i.id.slice('focus-state-missing:'.length)))
  const indicatorRemoved = new Set(issues.filter((i) => i.id.startsWith('focus-indicator-removed:')).map((i) => i.id.slice('focus-indicator-removed:'.length)))
  const nodes = visit(def.root)

  for (const { node: n, isRoot } of nodes) {
    const name = nodeName(n)
    const ariaLabel = text(n.a11y?.label)
    const visible = text(n.content.label)

    if (NAMED_CONTROLS.includes(n.kind)) {
      const unnamed = missingLabel.has(n.id) || (n.kind !== 'icon-button' && !visible && !ariaLabel)
      const what = n.kind === 'link' ? 'link' : 'button'
      push(R.controlName, n.id, unnamed ? 'failure' : 'pass', unnamed ? `"${name}" has no accessible name` : `"${name}" has an accessible name`,
        unnamed ? `Screen readers announce this ${what} only as "${what}", so people who cannot see the icon do not know what it does. Voice-control users cannot say its name to press it.`
          : `This ${what} is announced as "${visible || ariaLabel}".`,
        `Give the ${what} a visible label, or set an accessible label that names the action, for example "Delete invoice".`, { snippet: unnamed ? `aria-label="Describe the action"` : undefined })
    }

    if (FIELD_KINDS.includes(n.kind)) {
      const placeholder = text(n.content.placeholder)
      if (missingLabel.has(n.id)) {
        push(R.formLabel, n.id, 'failure', `"${name}" has no label`,
          `Nothing tells a screen reader user what this ${n.kind} is for.${placeholder ? ' Its placeholder is not a label: it disappears as soon as someone types, and many assistive tools do not announce it.' : ''}`,
          'Add a visible label to the field. Keep placeholder text for an example of the format only.')
      } else if (!visible) {
        push(R.formLabel, n.id, 'warning', `"${name}" has no visible label`,
          `The field is named "${ariaLabel}" for assistive technology, but sighted users see no label. People with cognitive or memory difficulties lose track of what the field asks for once it has a value.`,
          'Show the label next to the field. Use an accessible label alone only where the purpose is obvious from context, such as a search box with a search button.')
      } else {
        push(R.formLabel, n.id, 'pass', `"${name}" is labelled "${visible}"`, 'The field has a visible label that is also its accessible name.')
      }
    }

    if (n.kind === 'image') {
      const alt = text(n.content.alt) || ariaLabel
      const generic = /^(image description|image|photo|picture|img|graphic|icon)$/i.test(alt) || /\.(png|jpe?g|gif|svg|webp|avif)$/i.test(alt)
      if (missingLabel.has(n.id) || !alt) {
        push(R.imageAlt, n.id, 'failure', `"${name}" has no alternative text`, 'Screen reader users get nothing, or hear the file name, in place of this image. If the image carries information, that information is lost to them.',
          'Describe what the image shows or does in a short sentence. If it is purely decorative, mark it so in the generated code with an empty alt attribute.', { snippet: 'alt="What the image shows"' })
      } else if (generic) {
        push(R.imageAlt, n.id, 'warning', `"${name}" has placeholder alternative text`, `The alternative text is "${alt}", which describes nothing. A screen reader user hears those words and learns nothing about the image.`,
          'Replace it with a description of what this image shows in its context.')
      } else {
        push(R.imageAlt, n.id, 'pass', `"${name}" has alternative text`, `The image is described as "${alt}". Whether that description is accurate and useful needs a human check.`)
      }
    }

    if (n.kind === 'dialog') {
      const title = text(n.content.title) || ariaLabel
      push(R.dialogName, n.id, title ? 'pass' : 'failure', title ? `"${name}" is titled "${title}"` : `"${name}" has no title`,
        title ? 'The dialog is announced with its title when it opens.' : 'When this dialog opens, a screen reader announces only "dialog". The user does not know what just appeared or why.',
        'Give the dialog a title, or an accessible label when a visible title does not fit the design.')
    }

    const actions = (n.interactions ?? []).filter((ix) => ix.type !== 'none' && (ix.trigger === 'click' || ix.trigger === 'keydown-enter'))
    if (actions.length) {
      const native = isInteractiveKind(n.kind)
      push(R.clickTarget, n.id, native ? 'pass' : 'failure', native ? `"${name}" runs its action from a native control` : `"${name}" has an action but is not a control`,
        native ? `The ${n.kind} takes keyboard focus and responds to Enter or Space on its own.`
          : `A ${actions[0].trigger === 'click' ? 'click' : 'key'} action (${actions.map((a) => a.type).join(', ')}) is attached to a ${n.kind}, which the generated code renders as a plain element. It cannot be reached with Tab and does not respond to Enter or Space, so keyboard and switch users cannot use it.`,
        'Move the interaction to a button (or a link when it navigates), or wrap this content in one.')
    }

    const role = text(n.a11y?.role).toLowerCase()
    if (role && INTERACTIVE_ROLES.includes(role)) {
      const native = isInteractiveKind(n.kind)
      push(R.role, n.id, native ? 'pass' : 'warning', native ? `"${name}" uses role "${role}" on a native control` : `"${name}" uses role "${role}" on a ${n.kind}`,
        native ? 'The role refines an element that already takes focus and keyboard input.'
          : `The role tells assistive technology this is a ${role}, but a ${n.kind} gets no keyboard focus or key handling from the role. Users are told they can operate something that does not respond.`,
        `Use a ${role === 'link' ? 'link' : 'button'} node instead of a role on a ${n.kind}.`)
    }

    if (n.kind === 'link') {
      const target = text(n.content.href)
      const real = target !== '' && target !== '#'
      push(R.linkHref, n.id, real ? 'pass' : 'warning', real ? `"${name}" links to ${target}` : `"${name}" has no destination`,
        real ? 'The link has a destination, so it is announced as a link and follows on Enter.'
          : `The link points at "${target || '(nothing)'}". Screen reader users are told it goes somewhere, and it does not. If it triggers an action it should be a button, which also responds to Space.`,
        'Set the destination, bind it to a prop, or change the node to a button if it performs an action.')
    }

    // Focus state: the root takes its states from each variant; nested nodes carry their own
    const focusable = isInteractiveKind(n.kind) || actions.length > 0
    if (focusable && !isRoot) {
      const has = Boolean(n.states?.focus)
      push(R.focusState, n.id, has ? 'pass' : 'warning', has ? `"${name}" defines a focus state` : n.states?.hover ? `"${name}" has a hover state but no focus state` : `"${name}" defines no focus state`,
        has ? 'A designed focus style exists for keyboard users.' : 'Without a designed focus state the only indicator is the browser default outline, which may be hard to see on this fill. Keyboard users then lose track of where they are.',
        'Add a focus state using the focus ring tokens (focus.ring and focus.ring-offset).')
    }
    if (n.states?.focus) pushFocusIndicator(n.states.focus, `node.${n.id}.states.focus`, `node:${n.id}`, `"${name}"`)

    if ((n.kind === 'alert' || n.kind === 'toast' || n.kind === 'badge' || n.kind === 'text') && n.content.tone === 'error') {
      const words = text(n.content.title) || text(n.content.description) || visible
      push(R.errorText, n.id, words ? 'pass' : 'failure', words ? `"${name}" describes the error in text` : `"${name}" signals an error without text`,
        words ? `The error reads "${words.length > 80 ? `${words.slice(0, 77)}...` : words}". Whether it names the field and explains the fix needs a human check.`
          : 'The error is shown by colour or icon alone. People who cannot see colour, and screen reader users, are not told that something went wrong or what.',
        'Add a message that says what is wrong and how to fix it.')
    }
  }

  /** `site` is the validator's path for this focus override; the validator decides whether the indicator was removed */
  function pushFocusIndicator(style: StyleProps, site: string, key: string, label: string) {
    const off = (v: unknown) => /^(none|0|0px)$/i.test(text(v))
    const bad = indicatorRemoved.has(site)
    const ring = text(style.shadow) !== '' && !off(style.shadow)
    const ownOutline = text(style.outline) !== '' && !off(style.outline)
    push(R.focusIndicator, key, bad ? 'failure' : 'pass', bad ? `${label} removes the focus outline` : `${label} keeps a focus indicator`,
      bad ? 'The focus state switches the outline off and puts no ring or border change in its place. A keyboard user sees no difference when this element has focus.'
        : ring ? 'The focus state draws a ring with a shadow.' : ownOutline ? 'The focus state draws its own outline.' : style.borderColor !== undefined ? 'The focus state changes the border colour. Check by eye that the change is easy to notice.' : 'The focus state keeps the browser default outline.',
      'Use the focus ring shadow, or an outline in the focus ring colour. The builder offers "Add focus ring" as a one-step fix.',
      { snippet: bad ? 'shadow: 0 0 0 2px {color.focus.ring-offset}, 0 0 0 4px {color.focus.ring}' : undefined })
  }

  // Root focus state per variant
  const rootActions = (def.root.interactions ?? []).some((ix) => ix.type !== 'none')
  if (isInteractiveKind(def.root.kind) || rootActions) {
    for (const v of def.variants) {
      const has = Boolean(v.states.focus || def.root.states?.focus) && !missingFocus.has(v.id)
      const hover = Boolean(v.states.hover || def.root.states?.hover)
      push(R.focusState, `variant:${v.id}`, has ? 'pass' : 'warning', has ? `Variant "${v.name}" defines a focus state` : hover ? `Variant "${v.name}" has a hover state but no focus state` : `Variant "${v.name}" defines no focus state`,
        has ? 'A designed focus style exists for keyboard users.' : 'Mouse users get feedback and keyboard users get only the browser default outline, which may be hard to see on this fill. Keyboard users then lose track of where they are.',
        'Add a focus state to the variant. The builder offers "Add focus ring" as a one-step fix.')
    }
  }
  for (const v of def.variants) if (v.states.focus) pushFocusIndicator(v.states.focus, `variants.${v.id}.states.focus`, `variant:${v.id}`, `Variant "${v.name}"`)

  // Heading order, in document order
  const headings = nodes.filter((x) => x.node.kind === 'heading').map((x) => ({ node: x.node, level: x.node.content.level ?? 3 }))
  if (headings.length >= 2) {
    const skips: string[] = []
    for (let i = 1; i < headings.length; i++) if (headings[i].level > headings[i - 1].level + 1) skips.push(`"${nodeName(headings[i].node)}" is level ${headings[i].level} after level ${headings[i - 1].level}`)
    push(R.headingOrder, 'order', skips.length ? 'warning' : 'pass', skips.length ? `Heading levels skip in ${def.name}` : `Heading levels are in order in ${def.name}`,
      skips.length ? `${skips.join('; ')}. Screen reader users move through a page by heading level; a skipped level reads as a missing section. Levels also depend on where the component is placed, which only a page-level check can confirm.`
        : `The ${headings.length} headings step down one level at a time. Their levels still have to fit the page the component is placed in.`,
      'Lower the heading by one level at a time, or expose the level as a prop so each page can set it.')
  }

  // Error text tied to a field
  const fields = nodes.filter((x) => FIELD_KINDS.includes(x.node.kind))
  const errors = nodes.filter((x) => x.node.content.tone === 'error' && ['alert', 'toast', 'badge', 'text'].includes(x.node.kind))
  if (fields.length && errors.length) {
    const tied = fields.some((x) => text(x.node.a11y?.describedBy))
    push(R.errorAssociation, 'association', tied ? 'pass' : 'warning', tied ? `Error text is referenced by a field in ${def.name}` : `Error text is not tied to a field in ${def.name}`,
      tied ? 'At least one field points at descriptive text with describedBy. Check that the reference matches the error element in the generated code.'
        : 'The component has form fields and an error message, but no field references the message. A screen reader user who lands on the field does not hear that it is in error or why.',
      'Set describedBy on the field to the id of its error message.', { snippet: tied ? undefined : 'aria-describedby="field-error" aria-invalid="true"' })
  }

  out.push(...contrastFindings(def, ds, href))
  return out
}

interface Paint { fg: string | null; bg: string | null; typography?: string }
const VIEWPORT = 1280

/**
 * Text contrast of every text-bearing node, per theme, variant and colour-changing state. Styles are
 * layered by the renderer's `effectiveStyle` at a desktop width. A pair is measured only when both
 * sides resolve to solid colours: gradients, translucent colours and reduced opacity are skipped,
 * as is the disabled state, which WCAG exempts.
 */
function contrastFindings(def: ComponentDefinition, ds: DesignSystem, href: string): WorkspaceFinding[] {
  const out: WorkspaceFinding[] = []
  const textMin = ds.input.accessibility === 'aaa' ? 7 : 4.5
  const criterion = wcag(textMin === 7 ? '1.4.6' : '1.4.3')
  const seen = new Set<string>()

  const colour = (theme: Theme, value: string | undefined, inherited: string | null): string | null => {
    const v = text(value)
    if (!v || /^(currentcolor|inherit|transparent|none)$/i.test(v)) return inherited
    const resolved = resolveTokenValue(ds, theme, v).trim()
    // A value that is set but not a plain hex (alpha, colour function, unknown token) cannot be measured, and neither can anything drawn over it
    return HEX.test(resolved) ? resolved : null
  }
  const translucent = (theme: Theme, style: StyleProps) => { const o = text(style.opacity); return o !== '' && Number.parseFloat(resolveTokenValue(ds, theme, o)) < 1 }
  const paint = (theme: Theme, style: StyleProps, inherited: Paint): Paint => (translucent(theme, style)
    ? { fg: null, bg: null, typography: style.typography ?? inherited.typography }
    : { fg: colour(theme, style.color, inherited.fg), bg: style.backgroundGradient ? null : colour(theme, style.background, inherited.bg), typography: style.typography ?? inherited.typography })
  const isLarge = (typography: string | undefined): boolean | null => {
    const s = typography ? ds.typography.styles.find((x) => x.id === typography) : undefined
    return s ? s.fontSize >= 24 || (s.fontSize >= 18.66 && s.fontWeight >= 700) : null
  }
  const hasText = (n: ComponentNode) => FIELD_KINDS.includes(n.kind) || Boolean(text(n.content.label) || text(n.content.title) || text(n.content.description) || text(n.content.initials) || n.content.items?.length)
  const alternative = (theme: Theme, bg: string, min: number): string | null => {
    for (const token of ['text.primary', 'text.secondary', 'text.on-primary', 'text.inverse']) {
      const hex = colour(theme, `{color.${token}}`, null)
      if (hex && contrastRatio(hex, bg) >= min) return `{color.${token}} (${hex}, ${contrastRatio(hex, bg).toFixed(2)}:1 on this background)`
    }
    return null
  }
  const paintKey = (s: StyleProps) => JSON.stringify([s.color, s.background, s.backgroundGradient, s.opacity])

  for (const theme of ds.themes) for (const variant of def.variants) {
    const styleOf = (node: ComponentNode, state: 'default' | 'hover' | 'focus' | 'active') => effectiveStyle(def, node, { variantId: variant.id, sizeId: def.defaultSizeId, state, viewportWidth: VIEWPORT }, ds)
    const walk = (node: ComponentNode, inherited: Paint) => {
      const base = styleOf(node, 'default')
      if (TEXT_KINDS.includes(node.kind) && hasText(node)) {
        const states: Array<[string, StyleProps]> = [['default', base]]
        for (const state of ['hover', 'focus', 'active'] as const) {
          const style = styleOf(node, state)
          if (paintKey(style) !== paintKey(base)) states.push([state, style])
        }
        for (const [state, style] of states) {
          const p = paint(theme, style, inherited)
          if (!p.fg || !p.bg) continue
          const signature = `${theme.id}:${node.id}:${state}:${p.fg}:${p.bg}`.toLowerCase()
          if (seen.has(signature)) continue
          seen.add(signature)
          const large = isLarge(p.typography)
          const min = large ? (textMin === 7 ? 4.5 : 3) : textMin
          const ratio = Math.round(contrastRatio(p.fg, p.bg) * 100) / 100
          // Below the floor is a failure when the type style is known; when it is not, text between 3:1 and the floor could still be large text
          const outcome: Outcome = ratio >= min ? 'pass' : large === null && ratio >= 3 ? 'warning' : 'failure'
          const where = `${nodeName(node)} in variant "${variant.name}"${state === 'default' ? '' : `, ${state} state`}`
          const alt = outcome === 'pass' ? null : alternative(theme, p.bg, min)
          const measured = `Text ${p.fg} on ${p.bg} measures ${ratio.toFixed(2)}:1 in ${theme.name}; the floor is ${min}:1${large ? ' for large text' : ''}.`
          out.push({
            id: `gc:${def.id}:${R.contrast.rule}:${variant.id}:${state}:${node.id}:${theme.id}`, source: 'generated-component', category: 'color-contrast', rule: R.contrast.rule, ruleName: R.contrast.ruleName, wcag: criterion,
            outcome, title: `${where}: ${ratio.toFixed(2)}:1`,
            explanation: outcome === 'pass' ? measured
              : `${measured}${outcome === 'warning' ? ' The type style of this text is not set, so it passes only if it is rendered as large text (24px, or 19px bold).' : ''} People with low vision cannot read text this faint${state === 'default' ? '' : `, and the ${state} state is when they are acting on the control`}.`,
            suggestion: outcome === 'pass' ? undefined : alt ? `Set the text colour${state === 'default' ? '' : ` in the ${state} state`} to ${alt}, or change the background until the pair reaches ${min}:1.` : `Change the text or background token${state === 'default' ? '' : ` in the ${state} state`} until the pair reaches ${min}:1.`,
            affected: { kind: 'component', label: def.name, href, componentId: def.id, componentName: def.name, themeId: theme.id, themeName: theme.name },
            contrast: { fg: p.fg, bg: p.bg, ratio, required: min },
          })
        }
      }
      const rest = paint(theme, base, inherited)
      for (const child of node.children ?? []) walk(child, rest)
    }
    walk(def.root, { fg: null, bg: null })
  }
  return out
}

/** Findings for every saved component */
export function customComponentFindings(defs: ComponentDefinition[], ds: DesignSystem): WorkspaceFinding[] {
  const library = Object.fromEntries(defs.map((d) => [d.id, d]))
  return defs.flatMap((d) => componentFindings(d, ds, library))
}

/**
 * Built-in generated library. Only registry metadata is inspectable (declared
 * states and tokens), so these two checks say whether a focus state and the
 * focus ring token are declared, not how the rendered component behaves.
 */
export function builtInLibraryFindings(catalog: CatalogEntry[] = componentCatalog()): WorkspaceFinding[] {
  const out: WorkspaceFinding[] = []
  for (const c of catalog) {
    if (!['Buttons', 'Inputs', 'Navigation'].includes(c.category)) continue
    const affected = { kind: 'component' as const, label: c.name, href: `#/components?c=${encodeURIComponent(c.id)}`, componentId: c.id, componentName: c.name, builtIn: true }
    const base = { source: 'generated-component' as const, category: 'focus-visibility' as const, wcag: wcag('2.4.7'), affected }
    const state = c.states.includes('Focus')
    out.push({
      ...base, id: `lib:${c.id}:focus-state`, rule: 'lib-focus-state', ruleName: 'Library components expose a focus state', outcome: state ? 'pass' : 'warning',
      title: state ? `${c.name} exposes a focus state` : `${c.name} exposes no focus state for review`,
      explanation: state ? 'The component declares a focus state in the studio, so its focus style can be reviewed. This is read from the registry, not from the rendered component.'
        : 'The registry declares no focus state for this interactive component, so nobody can review what keyboard users see when it has focus. This is read from the registry, not from the rendered component.',
      suggestion: state ? undefined : 'Open the component, tab to it and confirm a focus ring appears. Add the manual result to the review checklist.',
    })
    const token = c.tokens.includes('focus.ring')
    out.push({
      ...base, id: `lib:${c.id}:focus-token`, rule: 'lib-focus-token', ruleName: 'Library components read the focus ring token', outcome: token ? 'pass' : 'warning',
      title: token ? `${c.name} reads focus.ring` : `${c.name} does not declare focus.ring`,
      explanation: token ? 'The component lists focus.ring among the tokens it reads, so the contrast checks on that token apply to it.'
        : 'The component does not list focus.ring among the tokens it reads. Its focus indicator may use another colour that the contrast checks on focus.ring do not cover.',
      suggestion: token ? undefined : 'Check which colour the focus indicator of this component uses and compare it with the surfaces it sits on (3:1).',
    })
  }
  return out
}
