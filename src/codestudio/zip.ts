/**
 * Minimal ZIP writer for export packages: stored entries (no compression), CRC-32 checked,
 * fixed timestamps so the same files always give the same archive. Read back with
 * `codebase/zip.ts`.
 */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export interface ZipInput { path: string; content: string | Uint8Array }

// 1980-01-01 00:00, the DOS epoch
const DOS_TIME = 0
const DOS_DATE = (0 << 9) | (1 << 5) | 1

export function createZip(files: ZipInput[]): Uint8Array {
  const enc = new TextEncoder()
  const seen = new Set<string>()
  const prepared = files.map((f) => {
    const path = f.path.replace(/^\/+/, '')
    if (!path || path.includes('..') || path.includes('\\')) throw new Error(`Invalid path in archive: ${f.path}`)
    if (seen.has(path)) throw new Error(`Duplicate path in archive: ${path}`)
    seen.add(path)
    const data = typeof f.content === 'string' ? enc.encode(f.content) : f.content
    return { name: enc.encode(path), data, crc: crc32(data) }
  })
  const localSize = prepared.reduce((n, f) => n + 30 + f.name.length + f.data.length, 0)
  const centralSize = prepared.reduce((n, f) => n + 46 + f.name.length, 0)
  const out = new Uint8Array(localSize + centralSize + 22)
  const view = new DataView(out.buffer)
  let p = 0
  const offsets: number[] = []
  for (const f of prepared) {
    offsets.push(p)
    view.setUint32(p, 0x04034b50, true); view.setUint16(p + 4, 20, true); view.setUint16(p + 6, 0x0800, true) // UTF-8 names
    view.setUint16(p + 8, 0, true); view.setUint16(p + 10, DOS_TIME, true); view.setUint16(p + 12, DOS_DATE, true)
    view.setUint32(p + 14, f.crc, true); view.setUint32(p + 18, f.data.length, true); view.setUint32(p + 22, f.data.length, true)
    view.setUint16(p + 26, f.name.length, true); view.setUint16(p + 28, 0, true)
    out.set(f.name, p + 30); out.set(f.data, p + 30 + f.name.length)
    p += 30 + f.name.length + f.data.length
  }
  const centralStart = p
  prepared.forEach((f, i) => {
    view.setUint32(p, 0x02014b50, true); view.setUint16(p + 4, 20, true); view.setUint16(p + 6, 20, true); view.setUint16(p + 8, 0x0800, true)
    view.setUint16(p + 10, 0, true); view.setUint16(p + 12, DOS_TIME, true); view.setUint16(p + 14, DOS_DATE, true)
    view.setUint32(p + 16, f.crc, true); view.setUint32(p + 20, f.data.length, true); view.setUint32(p + 24, f.data.length, true)
    view.setUint16(p + 28, f.name.length, true); view.setUint16(p + 30, 0, true); view.setUint16(p + 32, 0, true)
    view.setUint16(p + 34, 0, true); view.setUint16(p + 36, 0, true); view.setUint32(p + 38, 0, true); view.setUint32(p + 42, offsets[i], true)
    out.set(f.name, p + 46)
    p += 46 + f.name.length
  })
  view.setUint32(p, 0x06054b50, true); view.setUint16(p + 4, 0, true); view.setUint16(p + 6, 0, true)
  view.setUint16(p + 8, prepared.length, true); view.setUint16(p + 10, prepared.length, true)
  view.setUint32(p + 12, p - centralStart, true); view.setUint32(p + 16, centralStart, true); view.setUint16(p + 20, 0, true)
  return out
}
