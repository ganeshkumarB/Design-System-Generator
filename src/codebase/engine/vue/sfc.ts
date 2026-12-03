/**
 * Vue single-file component reading without a compiler: splits a `.vue` file into its top-level blocks and
 * walks the template's tags. Text only; nothing is evaluated. Positions are offsets into the original file,
 * so line and column numbers match the source.
 */

export interface Attr { name: string; value?: string; start: number }

export interface Tag {
  name: string
  attrs: Attr[]
  start: number
  /** Offset just past `>` */
  end: number
  selfClosing: boolean
}

export interface Block {
  type: string
  attrs: Record<string, string | true>
  /** Content between the opening and closing tag */
  start: number
  end: number
  /** Offset of the opening `<` */
  tagStart: number
}

const NAME_START = /[A-Za-z]/
const isSpace = (c: string | undefined) => c === ' ' || c === '\n' || c === '\t' || c === '\r' || c === '\f'

/** Reads a tag whose `<` is at `at`. Returns undefined when the text there is not a well-formed opening tag. */
export function readTag(src: string, at: number): Tag | undefined {
  if (src[at] !== '<' || !NAME_START.test(src[at + 1] ?? '')) return undefined
  let i = at + 1
  while (i < src.length && !isSpace(src[i]) && src[i] !== '>' && src[i] !== '/') i++
  const name = src.slice(at + 1, i)
  const attrs: Attr[] = []
  while (i < src.length) {
    while (isSpace(src[i])) i++
    const c = src[i]
    if (c === undefined) return undefined
    if (c === '>') return { name, attrs, start: at, end: i + 1, selfClosing: false }
    if (c === '/' && src[i + 1] === '>') return { name, attrs, start: at, end: i + 2, selfClosing: true }
    if (c === '/') { i++; continue }
    const nameStart = i
    while (i < src.length && !isSpace(src[i]) && src[i] !== '=' && src[i] !== '>' && !(src[i] === '/' && src[i + 1] === '>')) i++
    const attrName = src.slice(nameStart, i)
    let j = i
    while (isSpace(src[j])) j++
    if (src[j] !== '=') { attrs.push({ name: attrName, start: nameStart }); continue }
    j++
    while (isSpace(src[j])) j++
    const q = src[j]
    let value: string
    if (q === '"' || q === "'") {
      const close = src.indexOf(q, j + 1)
      if (close < 0) return undefined
      value = src.slice(j + 1, close)
      i = close + 1
    } else {
      const vs = j
      while (j < src.length && !isSpace(src[j]) && src[j] !== '>') j++
      value = src.slice(vs, j)
      i = j
    }
    attrs.push({ name: attrName, value, start: nameStart })
  }
  return undefined
}

/** Index just past the closing `</name>` that matches an opening tag ending at `from`, counting nested tags of the same name */
function matchingClose(src: string, name: string, from: number): { contentEnd: number; end: number } | undefined {
  const lower = name.toLowerCase()
  let depth = 1
  let i = from
  while (i < src.length) {
    const lt = src.indexOf('<', i)
    if (lt < 0) return undefined
    if (src.startsWith('<!--', lt)) { const e = src.indexOf('-->', lt + 4); i = e < 0 ? src.length : e + 3; continue }
    if (src[lt + 1] === '/') {
      const gt = src.indexOf('>', lt)
      if (gt < 0) return undefined
      if (src.slice(lt + 2, gt).trim().toLowerCase() === lower && --depth === 0) return { contentEnd: lt, end: gt + 1 }
      i = gt + 1
      continue
    }
    const tag = readTag(src, lt)
    if (!tag) { i = lt + 1; continue }
    if (tag.name.toLowerCase() === lower && !tag.selfClosing) depth++
    i = tag.end
  }
  return undefined
}

/** Top-level blocks: `template`, `script` (one plain and one `setup`), `style` and custom blocks */
export function splitBlocks(src: string): Block[] {
  const blocks: Block[] = []
  let i = 0
  while (i < src.length) {
    const lt = src.indexOf('<', i)
    if (lt < 0) break
    if (src.startsWith('<!--', lt)) { const e = src.indexOf('-->', lt + 4); i = e < 0 ? src.length : e + 3; continue }
    const tag = readTag(src, lt)
    if (!tag) { i = lt + 1; continue }
    const attrs: Record<string, string | true> = {}
    for (const a of tag.attrs) attrs[a.name.toLowerCase()] = a.value ?? true
    const type = tag.name.toLowerCase()
    if (tag.selfClosing) { blocks.push({ type, attrs, start: tag.end, end: tag.end, tagStart: lt }); i = tag.end; continue }
    let close: { contentEnd: number; end: number } | undefined
    if (type === 'template') close = matchingClose(src, 'template', tag.end)
    else {
      // Raw-text blocks: the content ends at the first closing tag of the same name
      const re = new RegExp(`</${type}\\s*>`, 'ig')
      re.lastIndex = tag.end
      const m = re.exec(src)
      if (m) close = { contentEnd: m.index, end: m.index + m[0].length }
    }
    if (!close) { blocks.push({ type, attrs, start: tag.end, end: src.length, tagStart: lt }); break }
    blocks.push({ type, attrs, start: tag.end, end: close.contentEnd, tagStart: lt })
    i = close.end
  }
  return blocks
}

/** Same length as `src`, with every character outside the given ranges blanked to a space (newlines kept), so offsets, lines and columns survive */
export function maskOutside(src: string, ranges: Array<{ start: number; end: number }>): string {
  const keep = new Uint8Array(src.length)
  for (const r of ranges) keep.fill(1, r.start, r.end)
  let out = ''
  let run = 0
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (keep[i] || c === '\n' || c === '\r') { if (run) { out += ' '.repeat(run); run = 0 } out += c }
    else run++
  }
  return out + ' '.repeat(run)
}

export type TemplateEvent =
  | { type: 'open'; tag: Tag }
  | { type: 'close'; name: string; start: number }

/** Walks the tags of a template's content range: comments, mustache interpolations and raw-text elements are skipped */
export function walkTemplate(src: string, start: number, end: number, cb: (e: TemplateEvent) => void): void {
  let i = start
  while (i < end) {
    const lt = src.indexOf('<', i)
    const mustache = src.indexOf('{{', i)
    if (mustache >= 0 && mustache < end && (lt < 0 || mustache < lt)) {
      const close = src.indexOf('}}', mustache + 2)
      i = close < 0 || close > end ? end : close + 2
      continue
    }
    if (lt < 0 || lt >= end) break
    if (src.startsWith('<!--', lt)) { const e = src.indexOf('-->', lt + 4); i = e < 0 ? end : e + 3; continue }
    if (src[lt + 1] === '/') {
      const gt = src.indexOf('>', lt)
      if (gt < 0 || gt > end) break
      cb({ type: 'close', name: src.slice(lt + 2, gt).trim(), start: lt })
      i = gt + 1
      continue
    }
    const tag = readTag(src, lt)
    if (!tag || tag.end > end) { i = lt + 1; continue }
    cb({ type: 'open', tag })
    i = tag.end
    const lower = tag.name.toLowerCase()
    if (!tag.selfClosing && (lower === 'script' || lower === 'style')) {
      const re = new RegExp(`</${lower}\\s*>`, 'ig')
      re.lastIndex = i
      const m = re.exec(src)
      if (!m || m.index >= end) break
      cb({ type: 'close', name: tag.name, start: m.index })
      i = m.index + m[0].length
    }
  }
}

/** Line (1-based) and column (1-based) of an offset; `lineStarts` from `lineIndex` */
export function lineIndex(src: string): number[] {
  const starts = [0]
  for (let i = 0; i < src.length; i++) if (src[i] === '\n') starts.push(i + 1)
  return starts
}

export function position(starts: number[], offset: number): { line: number; column: number } {
  let lo = 0
  let hi = starts.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (starts[mid] <= offset) lo = mid
    else hi = mid - 1
  }
  return { line: lo + 1, column: offset - starts[lo] + 1 }
}
