/**
 * Small environment-agnostic helpers: content hashing and POSIX path handling.
 * Nothing here touches the filesystem, the DOM or Node built-ins.
 */

/** Fast non-cryptographic content hash: two independent 32-bit passes (FNV-1a and a multiplicative mix), 16 hex characters */
export function hashContent(text: string): string {
  let a = 0x811c9dc5
  let b = 0x9e3779b1
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 0x01000193)
    b = Math.imul(b ^ c, 0x85ebca6b)
    b = (b << 13) | (b >>> 19)
  }
  b = Math.imul(b ^ text.length, 0xc2b2ae35)
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0')
}

/** UTF-8 byte length without allocating */
export function utf8Length(text: string): number {
  let n = 0
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    if (c < 0x80) n += 1
    else if (c < 0x800) n += 2
    else if (c >= 0xd800 && c <= 0xdbff) { n += 4; i++ }
    else n += 3
  }
  return n
}

/** Normalise separators, drop `.` segments, resolve `..` where possible, strip leading `./` and `/` */
export function normalizePath(path: string): string {
  const out: string[] = []
  for (const seg of path.replace(/\\/g, '/').split('/')) {
    if (seg === '' || seg === '.') continue
    if (seg === '..') { if (out.length && out[out.length - 1] !== '..') out.pop(); else out.push('..') }
    else out.push(seg)
  }
  return out.join('/')
}

export function dirname(path: string): string {
  const i = path.lastIndexOf('/')
  return i < 0 ? '' : path.slice(0, i)
}

export function basename(path: string): string {
  const i = path.lastIndexOf('/')
  return i < 0 ? path : path.slice(i + 1)
}

/** Last extension including the dot, lower-cased; '' when there is none */
export function extname(path: string): string {
  const base = basename(path)
  const i = base.lastIndexOf('.')
  return i <= 0 ? '' : base.slice(i).toLowerCase()
}

export function joinPath(...parts: string[]): string {
  return normalizePath(parts.filter(Boolean).join('/'))
}

/** `user-management`, `userManagement`, `user_management`, `[userId]` → `User Management`, `User Id` */
export function humanize(name: string): string {
  const words = name
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[[\](){}@.]/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[\s\-_]+/)
    .filter(Boolean)
  if (!words.length) return name
  return words.map((w) => (w.length > 1 && w === w.toUpperCase() ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ')
}

/** Vue tag and registration names compare without case or separators, as Vue's resolver does: `<my-button>` matches `MyButton` */
export const normTag = (name: string): string => name.replace(/[-_]/g, '').toLowerCase()

/** `user-card` → `UserCard` */
export function pascalCase(name: string): string {
  return humanize(name).replace(/[^A-Za-z0-9]+/g, '')
}

export function collapse(text: string, max: number): string {
  const s = text.replace(/\s+/g, ' ').trim()
  return s.length > max ? s.slice(0, max - 1) + '…' : s
}

const tagText = (block: string): string | undefined => {
  const m = /@deprecated\b([^@]*)/.exec(block)
  if (!m) return undefined
  return collapse(m[1].replace(/\*\/[\s\S]*$/, '').replace(/^\s*\*+ ?/gm, ''), 160) || 'Marked @deprecated'
}

/**
 * Text of an `@deprecated` tag in the JSDoc block directly above a declaration (1-based `line`).
 * Blank lines and decorators may sit between the comment and the declaration; anything else ends the search.
 */
export function deprecatedAbove(lines: string[], line: number): string | undefined {
  const own = lines[line - 1] ?? ''
  const inline = /\/\*\*([\s\S]*?)\*\//.exec(own)
  if (inline && inline.index < own.search(/\S/) + 1 + inline[0].length) { const t = tagText(inline[1]); if (t) return t }
  let i = line - 2
  for (let guard = 0; i >= 0 && guard < 8 && /^\s*(@[\w.]+.*)?$/.test(lines[i]); guard++) i--
  if (i < 0 || !/\*\/\s*$/.test(lines[i])) return undefined
  const end = i
  while (i >= 0 && end - i < 60 && !lines[i].includes('/**')) i--
  if (i < 0) return undefined
  return tagText(lines.slice(i, end + 1).join('\n'))
}

/** Yield to the event loop so a worker can post progress and a UI thread stays responsive */
export function nextTick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}
