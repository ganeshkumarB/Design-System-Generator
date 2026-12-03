/**
 * Static accessibility checks over JSX, oriented at WCAG 2.2 AA. Only what is decidable from one file is
 * reported as `fail` or `warn`; where props are spread or content is computed the check stays silent or
 * reports `manual`, because the source alone cannot settle it.
 */
import type { A11ySeverity } from '../../types'
import type { FileA11y } from '../analysis'
import { collapse } from '../util'
import { keyName, stringValue, unwrap, type N } from './ast'

export interface JsxFrame {
  /** HTML tag for elements, tag text for components */
  tag: string
  html: boolean
  attrs: Map<string, N>
  spread: boolean
  routePath?: string
}

export interface A11yState {
  src: string
  findings: FileA11y[]
  /** Static `htmlFor` ids and the source text of dynamic ones */
  labelIds: Set<string>
  labelExprs: Set<string>
  pendingControls: Array<{ el: N; tag: string; comp: number; id?: string; idExpr?: string; placeholder: boolean; finding?: { severity: A11ySeverity; message: string; suggestion: string } }>
  /** Last heading level seen, per component index (-1 for module level) */
  lastHeading: Map<number, number>
}

export function newA11yState(src: string): A11yState {
  return { src, findings: [], labelIds: new Set(), labelExprs: new Set(), pendingControls: [], lastHeading: new Map() }
}

export const DYNAMIC = Symbol('dynamic')
type Static = string | number | boolean | typeof DYNAMIC | undefined

/** Value of a JSX attribute when it is a literal; DYNAMIC for expressions; undefined when absent */
export function staticAttr(attr: N | undefined): Static {
  if (!attr) return undefined
  const v = attr.value
  if (v == null) return true
  if (v.type === 'StringLiteral') return v.value
  if (v.type === 'JSXExpressionContainer') {
    const e = unwrap(v.expression)
    const s = stringValue(e)
    if (s !== undefined) return s
    if (e.type === 'NumericLiteral' || e.type === 'BooleanLiteral') return e.value
    if (e.type === 'UnaryExpression' && e.operator === '-' && e.argument.type === 'NumericLiteral') return -e.argument.value
    if (e.type === 'NullLiteral' || (e.type === 'Identifier' && e.name === 'undefined')) return undefined
  }
  return DYNAMIC
}

function report(s: A11yState, el: N, comp: number, rule: string, wcag: string, severity: A11ySeverity, message: string, suggestion: string) {
  const open: N = el.openingElement ?? el
  const finding: FileA11y = {
    rule, wcag, severity, line: open.loc.start.line, column: open.loc.start.column + 1, message, suggestion,
    snippet: collapse(s.src.slice(open.start, open.end), 160),
  }
  if (comp >= 0) finding.comp = comp
  s.findings.push(finding)
}

const present = (f: JsxFrame, name: string): boolean => {
  const v = staticAttr(f.attrs.get(name))
  return v !== undefined && v !== '' && v !== false
}
const hasName = (f: JsxFrame): boolean => present(f, 'aria-label') || present(f, 'aria-labelledby') || present(f, 'title')

interface Content { text: boolean; unknown: boolean; component: string }

function attrsOf(open: N): { attrs: Map<string, N>; spread: boolean } {
  const attrs = new Map<string, N>()
  let spread = false
  for (const a of open.attributes) {
    if (a.type === 'JSXSpreadAttribute') spread = true
    else if (a.name?.type === 'JSXIdentifier') attrs.set(a.name.name, a)
    else if (a.name?.type === 'JSXNamespacedName') attrs.set(`${a.name.namespace.name}:${a.name.name.name}`, a)
  }
  return { attrs, spread }
}

/** What a control's children can contribute to its accessible name */
function contentOf(children: N[], out: Content): void {
  for (const child of children) {
    if (out.text) return
    switch (child.type) {
      case 'JSXText': if (child.value.trim()) out.text = true; break
      case 'JSXSpreadChild': out.unknown = true; break
      case 'JSXFragment': contentOf(child.children, out); break
      case 'JSXExpressionContainer': expressionContent(child.expression, out); break
      case 'JSXElement': elementContent(child, out); break
    }
  }
}

function expressionContent(expr: N, out: Content): void {
  const e = unwrap(expr)
  switch (e.type) {
    case 'JSXEmptyExpression': case 'NullLiteral': case 'BooleanLiteral': return
    case 'NumericLiteral': out.text = true; return
    case 'JSXElement': elementContent(e, out); return
    case 'JSXFragment': contentOf(e.children, out); return
    case 'ConditionalExpression': expressionContent(e.consequent, out); expressionContent(e.alternate, out); return
    case 'LogicalExpression': expressionContent(e.right, out); return
    default: {
      const s = stringValue(e)
      if (s !== undefined) { if (s.trim()) out.text = true }
      else out.unknown = true
    }
  }
}

function elementContent(el: N, out: Content): void {
  const open = el.openingElement
  const { attrs, spread } = attrsOf(open)
  const frame: JsxFrame = { tag: '', html: false, attrs, spread }
  const name = open.name
  const html = name.type === 'JSXIdentifier' && /^[a-z]/.test(name.name)
  if (staticAttr(attrs.get('aria-hidden')) === true || staticAttr(attrs.get('aria-hidden')) === 'true') return
  if (spread) { out.unknown = true; return }
  if (html) {
    const tag: string = name.name
    if (present(frame, 'aria-label') || present(frame, 'aria-labelledby')) { out.text = true; return }
    if (tag === 'img') { if (present(frame, 'alt')) out.text = true; return }
    if (tag === 'svg') {
      if (present(frame, 'title') || el.children.some((c: N) => c.type === 'JSXElement' && c.openingElement.name.name === 'title')) out.text = true
      return
    }
    contentOf(el.children, out)
    return
  }
  // A component: its output is not visible here
  if (hasName(frame) || present(frame, 'alt') || present(frame, 'label')) { out.text = true; return }
  if (el.children.length) contentOf(el.children, out)
  if (!out.text && !out.component) out.component = nameText(name)
}

function nameText(name: N): string {
  if (name.type === 'JSXIdentifier') return name.name
  if (name.type === 'JSXMemberExpression') return `${nameText(name.object)}.${name.property.name}`
  return 'component'
}

const NON_INTERACTIVE_EXEMPT = new Set([
  'button', 'a', 'input', 'select', 'textarea', 'summary', 'details', 'option', 'label', 'video', 'audio', 'area', 'dialog', 'form',
  'iframe', 'embed', 'object', 'html', 'body', 'menuitem', 'fieldset',
])

/** True for handlers that only stop or prevent the event: `onClick={(e) => e.stopPropagation()}` */
function isEventPlumbing(attr: N | undefined): boolean {
  const e = attr?.value?.type === 'JSXExpressionContainer' ? unwrap(attr.value.expression) : undefined
  if (!e || (e.type !== 'ArrowFunctionExpression' && e.type !== 'FunctionExpression')) return false
  const calls: N[] = e.body.type === 'BlockStatement' ? e.body.body.map((st: N) => (st.type === 'ExpressionStatement' ? st.expression : st)) : [e.body]
  return calls.length > 0 && calls.every((c) => (c.type === 'CallExpression' || c.type === 'OptionalCallExpression') && /^(stopPropagation|preventDefault|stopImmediatePropagation)$/.test(c.callee?.property?.name ?? ''))
}

/** Runs every element-level rule. `stack` holds the JSX ancestors, innermost last. */
export function checkElement(s: A11yState, el: N, f: JsxFrame, stack: JsxFrame[], comp: number): void {
  const { attrs, spread } = f
  const tag = f.html ? f.tag : ''

  const tabIndex = staticAttr(attrs.get('tabIndex') ?? attrs.get('tabindex'))
  const tabNumber = typeof tabIndex === 'number' ? tabIndex : typeof tabIndex === 'string' && /^-?\d+$/.test(tabIndex) ? Number(tabIndex) : undefined
  if (tabNumber !== undefined && tabNumber > 0) {
    report(s, el, comp, 'positive-tabindex', '2.4.3', 'warn', `tabIndex ${tabNumber} takes this element out of the natural focus order.`, 'Use tabIndex 0 (or -1 for programmatic focus) and order the elements in the DOM instead.')
  }
  if (attrs.has('autoFocus') && staticAttr(attrs.get('autoFocus')) !== false) {
    report(s, el, comp, 'autofocus', '3.2.1', 'warn', 'autoFocus moves focus as soon as this renders, which can disorient keyboard and screen reader users.', 'Keep it only where focus is expected to move (a dialog the user just opened, a search page); otherwise remove it.')
  }

  const htmlFor = attrs.get('htmlFor') ?? attrs.get('for')
  if (htmlFor) {
    const v = staticAttr(htmlFor)
    if (typeof v === 'string') s.labelIds.add(v)
    else if (v === DYNAMIC && htmlFor.value?.type === 'JSXExpressionContainer') s.labelExprs.add(collapse(s.src.slice(htmlFor.value.expression.start, htmlFor.value.expression.end), 200))
  }

  const role = staticAttr(attrs.get('role'))
  if (!spread && (role === 'dialog' || role === 'alertdialog' || tag === 'dialog')) {
    const missing: string[] = []
    if (tag !== 'dialog' && !attrs.has('aria-modal')) missing.push('aria-modal')
    if (!present(f, 'aria-label') && !present(f, 'aria-labelledby')) missing.push('an accessible name (aria-labelledby or aria-label)')
    if (missing.length) {
      report(s, el, comp, 'dialog-semantics', '4.1.2', 'warn', `Dialog is missing ${missing.join(' and ')}.`, 'Add aria-modal="true" for a modal dialog and point aria-labelledby at its heading.')
    }
  }

  if (!f.html) return

  if (tag === 'img' && !spread && !attrs.has('alt') && !hasName(f)) {
    const hidden = staticAttr(attrs.get('aria-hidden'))
    if (hidden !== true && hidden !== 'true' && role !== 'presentation' && role !== 'none') {
      report(s, el, comp, 'img-alt', '1.1.1', 'fail', 'Image has no alt attribute, so screen readers announce the file name or nothing.', 'Add alt text that conveys the image, or alt="" when it is decorative.')
    }
  }

  if ((tag === 'button' || tag === 'a') && !spread && !hasName(f) && !attrs.has('children') && !attrs.has('dangerouslySetInnerHTML')) {
    const hidden = staticAttr(attrs.get('aria-hidden'))
    if (hidden !== true && hidden !== 'true') {
      const content: Content = { text: false, unknown: false, component: '' }
      contentOf(el.children, content)
      if (!content.text && !content.unknown) {
        const what = tag === 'button' ? 'Button' : 'Link'
        const finding = content.component
          ? { severity: 'warn' as const, message: `${what} contains only <${content.component}>, which may render an icon with no text, leaving the control without an accessible name.`, suggestion: 'Add aria-label describing the action, or visible or visually hidden text.' }
          : { severity: 'fail' as const, message: `${what} has no text, aria-label, aria-labelledby or title, so it has no accessible name.`, suggestion: 'Add visible text, or aria-label when the control only shows an icon.' }
        // A <button> is labelable: a <label htmlFor> or a wrapping <label> names it. Decided once the whole file is read.
        const idAttr = attrs.get('id')
        const id = staticAttr(idAttr)
        const labelable = tag === 'button'
        if (labelable && stack.some((a) => a.html && a.tag === 'label')) return
        if (labelable && (typeof id === 'string' || id === DYNAMIC)) {
          s.pendingControls.push({
            el, tag, comp, placeholder: false, finding,
            id: typeof id === 'string' && id ? id : undefined,
            idExpr: id === DYNAMIC && idAttr?.value?.type === 'JSXExpressionContainer' ? collapse(s.src.slice(idAttr.value.expression.start, idAttr.value.expression.end), 200) : undefined,
          })
        } else report(s, el, comp, 'control-name', '4.1.2', finding.severity, finding.message, finding.suggestion)
      }
    }
  }

  if (tag === 'a' && !spread) {
    const href = staticAttr(attrs.get('href'))
    if (href === undefined && attrs.has('onClick') && role === undefined) {
      report(s, el, comp, 'link-href', '2.1.1', 'warn', 'Anchor without href is used as a button: it is not focusable and is not announced as a link or a button.', 'Use <button type="button"> for actions, or give the anchor a real href.')
    } else if (typeof href === 'string' && (href === '#' || /^javascript:/i.test(href)) && attrs.has('onClick')) {
      report(s, el, comp, 'link-href', '2.1.1', 'warn', `Anchor with href="${href}" and a click handler behaves as a button.`, 'Use <button type="button"> for actions that do not navigate.')
    }
  }

  if (tag === 'input' || tag === 'select' || tag === 'textarea') {
    const type = staticAttr(attrs.get('type'))
    const invalid = staticAttr(attrs.get('aria-invalid'))
    if (!spread && attrs.has('aria-invalid') && invalid !== false && invalid !== 'false' && !attrs.has('aria-describedby') && !attrs.has('aria-errormessage')) {
      report(s, el, comp, 'error-message', '3.3.1', 'warn', 'Field sets aria-invalid but does not reference an error message, so the error is not announced with the field.', 'Point aria-describedby (or aria-errormessage) at the element that shows the error text.')
    }
    const ariaHidden = staticAttr(attrs.get('aria-hidden'))
    const exempt = (typeof type === 'string' && /^(hidden|submit|button|reset|image)$/.test(type)) || (attrs.has('hidden') && staticAttr(attrs.get('hidden')) !== false) || ariaHidden === true || ariaHidden === 'true'
    if (!spread && !exempt && !hasName(f)) {
      const wrapped = stack.some((a) => (a.html ? a.tag === 'label' : /label|field|form(item|control|group|row)/i.test(a.tag)))
      if (!wrapped) {
        const idAttr = attrs.get('id')
        const id = staticAttr(idAttr)
        s.pendingControls.push({
          el, tag, comp, placeholder: attrs.has('placeholder'),
          id: typeof id === 'string' && id ? id : undefined,
          idExpr: id === DYNAMIC && idAttr?.value?.type === 'JSXExpressionContainer' ? collapse(s.src.slice(idAttr.value.expression.start, idAttr.value.expression.end), 200) : undefined,
        })
      }
    }
  }

  if (/^h[1-6]$/.test(tag)) {
    const level = Number(tag[1])
    const prev = s.lastHeading.get(comp)
    if (prev !== undefined && level > prev + 1) {
      report(s, el, comp, 'heading-order', '1.3.1', 'warn', `Heading level jumps from h${prev} to h${level} within this component.`, `Use h${prev + 1} here, or restructure so levels do not skip.`)
    }
    s.lastHeading.set(comp, level)
  }

  if (attrs.has('onClick') && !spread && !NON_INTERACTIVE_EXEMPT.has(tag) && role !== 'presentation' && role !== 'none' && !isEventPlumbing(attrs.get('onClick'))) {
    const hasRole = attrs.has('role')
    const hasTab = attrs.has('tabIndex') || attrs.has('tabindex')
    const hasKey = attrs.has('onKeyDown') || attrs.has('onKeyUp') || attrs.has('onKeyPress')
    if (!hasRole && !hasTab) {
      report(s, el, comp, 'interactive-semantics', '4.1.2', 'fail', `Click handler on <${tag}> with no role and no tabIndex: keyboard and screen reader users cannot reach or identify it.`, 'Use a <button> (or <a href>) instead, or add role, tabIndex={0} and a key handler.')
    } else {
      if (!hasRole) report(s, el, comp, 'interactive-semantics', '4.1.2', 'warn', `Clickable <${tag}> is focusable but has no role, so assistive technology does not announce it as a control.`, 'Use a <button>, or add an appropriate role such as role="button".')
      else if (!hasTab) report(s, el, comp, 'interactive-semantics', '2.1.1', 'warn', `Clickable <${tag}> has a role but no tabIndex, so it cannot receive keyboard focus.`, 'Use a <button>, or add tabIndex={0}.')
      if (!hasKey) report(s, el, comp, 'keyboard-handler', '2.1.1', 'warn', `Clickable <${tag}> has no keyboard handler, so Enter and Space do nothing.`, 'Use a <button>, or handle Enter and Space in onKeyDown.')
    }
  }

  const style = attrs.get('style')
  if (style?.value?.type === 'JSXExpressionContainer') {
    const obj = unwrap(style.value.expression)
    if (obj.type === 'ObjectExpression') {
      for (const p of obj.properties) {
        if (p.type !== 'ObjectProperty') continue
        const k = keyName(p)
        const v = stringValue(unwrap(p.value)) ?? (p.value.type === 'NumericLiteral' ? String(p.value.value) : undefined)
        if ((k === 'outline' && v !== undefined && /^(none|0)\b/.test(v.trim())) || (k === 'outlineStyle' && v === 'none') || (k === 'outlineWidth' && v !== undefined && /^0(px)?$/.test(v.trim()))) {
          report(s, el, comp, 'focus-visible', '2.4.7', 'manual', 'Inline style removes the focus outline; whether another visible focus indicator exists cannot be decided from this file.', 'Check that the element shows a clear focus style (for example a :focus-visible rule), or remove the inline outline override.')
          break
        }
      }
    }
  }
}

/** Resolves form controls against the labels found in the whole file */
export function finishA11y(s: A11yState): void {
  for (const c of s.pendingControls) {
    if (c.finding) {
      const labelled = c.id !== undefined ? s.labelIds.has(c.id) : c.idExpr !== undefined && s.labelExprs.has(c.idExpr)
      if (!labelled) report(s, c.el, c.comp, 'control-name', '4.1.2', c.finding.severity, c.finding.message, c.finding.suggestion)
      continue
    }
    const hint = c.placeholder ? ' A placeholder is not a label.' : ''
    if (c.id !== undefined) {
      if (s.labelIds.has(c.id)) continue
      report(s, c.el, c.comp, 'form-label', '1.3.1', 'warn', `<${c.tag} id="${c.id}"> has no <label htmlFor="${c.id}"> in this file and no aria-label.${hint}`, 'Confirm a label elsewhere points at this id, or add a <label htmlFor> or aria-label here.')
    } else if (c.idExpr !== undefined) {
      if (s.labelExprs.has(c.idExpr)) continue
      report(s, c.el, c.comp, 'form-label', '1.3.1', 'warn', `<${c.tag}> has a dynamic id and no label in this file refers to the same expression.${hint}`, 'Confirm a <label htmlFor> uses the same id, or add aria-label or aria-labelledby.')
    } else {
      report(s, c.el, c.comp, 'form-label', '1.3.1', 'fail', `<${c.tag}> has no label: no wrapping <label>, no id for a <label htmlFor>, no aria-label or aria-labelledby.${hint}`, 'Wrap the field in a <label>, or add an id with a matching <label htmlFor>, or an aria-label.')
    }
  }
  s.pendingControls.length = 0
  s.findings.sort((a, b) => a.line - b.line || a.column - b.column)
}

export { attrsOf }
