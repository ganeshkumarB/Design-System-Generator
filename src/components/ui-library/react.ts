/**
 * Turns the static markup of a preview into a React function component. The
 * conversion is mechanical (attribute names, style objects, self-closing tags),
 * so the example always matches what the studio renders.
 */

const ATTR_MAP: Record<string, string> = {
  class: 'className', for: 'htmlFor', tabindex: 'tabIndex', readonly: 'readOnly', maxlength: 'maxLength', minlength: 'minLength',
  autocomplete: 'autoComplete', autofocus: 'autoFocus', colspan: 'colSpan', rowspan: 'rowSpan', cellpadding: 'cellPadding', cellspacing: 'cellSpacing',
  crossorigin: 'crossOrigin', datetime: 'dateTime', enctype: 'encType', frameborder: 'frameBorder', novalidate: 'noValidate', spellcheck: 'spellCheck',
  srcset: 'srcSet', usemap: 'useMap', accesskey: 'accessKey', contenteditable: 'contentEditable', inputmode: 'inputMode', viewbox: 'viewBox',
}
const BOOLEAN = new Set(['disabled', 'checked', 'readonly', 'required', 'hidden', 'autofocus', 'multiple', 'selected', 'open', 'novalidate'])
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])

const camel = (s: string) => s.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())

function attrName(name: string, inSvg: boolean): string {
  const lower = name.toLowerCase()
  if (lower.startsWith('aria-') || lower.startsWith('data-')) return lower
  if (lower in ATTR_MAP) return ATTR_MAP[lower]
  if (inSvg && lower.includes('-')) return camel(lower)
  return name
}

function styleObject(style: string): string {
  const pairs = style.split(';').map((s) => s.trim()).filter(Boolean).map((decl) => {
    const idx = decl.indexOf(':')
    const prop = decl.slice(0, idx).trim(), value = decl.slice(idx + 1).trim()
    const key = prop.startsWith('--') ? `'${prop}'` : camel(prop)
    return `${key}: ${JSON.stringify(value)}`
  })
  return `{{ ${pairs.join(', ')} }}`
}

function jsxText(text: string): string {
  const t = text.replace(/\s+/g, ' ')
  if (!t.trim()) return ''
  return /[{}<>]/.test(t) ? `{${JSON.stringify(t)}}` : t
}

function element(el: Element, indent: string, inSvg: boolean): string {
  const tag = el.tagName.toLowerCase()
  const svg = inSvg || tag === 'svg'
  const attrs: string[] = []
  for (const a of Array.from(el.attributes)) {
    if (a.name === 'class' && !a.value.trim()) continue
    const name = attrName(a.name, svg)
    if (a.name === 'style') { attrs.push(`style=${styleObject(a.value)}`); continue }
    if (BOOLEAN.has(a.name.toLowerCase())) { attrs.push(name); continue }
    // Static examples should not become controlled inputs
    if ((tag === 'input' || tag === 'select' || tag === 'textarea') && a.name === 'value') { attrs.push(`defaultValue=${JSON.stringify(a.value)}`); continue }
    attrs.push(`${name}=${JSON.stringify(a.value)}`)
  }
  const open = `<${tag}${attrs.length ? ' ' + attrs.join(' ') : ''}`
  const children = Array.from(el.childNodes).filter((n) => n.nodeType === Node.ELEMENT_NODE || (n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim()))
  if (VOID.has(tag) || children.length === 0) return `${indent}${open} />`
  const onlyText = children.every((n) => n.nodeType === Node.TEXT_NODE)
  if (onlyText) return `${indent}${open}>${jsxText(children.map((n) => n.textContent ?? '').join(''))}</${tag}>`
  const inner = children.map((n) => (n.nodeType === Node.ELEMENT_NODE ? element(n as Element, indent + '  ', svg) : `${indent}  ${jsxText(n.textContent ?? '')}`)).join('\n')
  return `${indent}${open}>\n${inner}\n${indent}</${tag}>`
}

export const pascalCase = (s: string) => s.replace(/[^a-zA-Z0-9]+(.)?/g, (_, c: string) => (c ? c.toUpperCase() : '')).replace(/^./, (c) => c.toUpperCase())

/** A self-contained `.tsx` example for the current configuration */
export function toReactComponent(html: string, componentName: string, systemName: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
  const roots = Array.from(doc.body.childNodes).filter((n) => n.nodeType === Node.ELEMENT_NODE) as Element[]
  const name = pascalCase(componentName) || 'Component'
  const body = roots.length === 1
    ? element(roots[0], '    ', false)
    : `    <>\n${roots.map((r) => element(r, '      ', false)).join('\n')}\n    </>`
  return [
    `// ${name}.tsx · ${systemName}`,
    `// Styles come from the component CSS (Copy CSS) or the exported tokens; icons are inline SVG.`,
    `export function ${name}() {`,
    '  return (',
    body,
    '  )',
    '}',
    '',
  ].join('\n')
}
