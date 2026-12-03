/**
 * Minimal ZIP reader for source archives. Reads the central directory, then
 * inflates only the entries the caller asks for, using the platform's
 * DecompressionStream. Nothing in the archive is executed or written to disk.
 */

export interface ZipEntry {
  /** Path inside the archive, POSIX separators */
  path: string
  compressedSize: number
  size: number
  /** 0 = stored, 8 = deflate */
  method: number
  directory: boolean
  /** Offset of the entry's local header */
  offset: number
}

export class ZipError extends Error {}

const EOCD = 0x06054b50
const CENTRAL = 0x02014b50
const LOCAL = 0x04034b50

/** Entries of the archive, from its central directory */
export function listZip(buffer: ArrayBuffer): ZipEntry[] {
  const view = new DataView(buffer)
  const bytes = new Uint8Array(buffer)
  if (buffer.byteLength < 22) throw new ZipError('This file is not a ZIP archive.')
  // The end-of-central-directory record sits at the end, before an optional comment of up to 64 KB
  let eocd = -1
  for (let i = buffer.byteLength - 22, stop = Math.max(0, buffer.byteLength - 22 - 0xffff); i >= stop; i--) {
    if (view.getUint32(i, true) === EOCD) { eocd = i; break }
  }
  if (eocd < 0) throw new ZipError('This file is not a ZIP archive.')
  const total = view.getUint16(eocd + 10, true)
  const dirSize = view.getUint32(eocd + 12, true)
  const dirOffset = view.getUint32(eocd + 16, true)
  if (total === 0xffff || dirOffset === 0xffffffff || dirSize === 0xffffffff) throw new ZipError('ZIP64 archives are not supported. Use the local scanner for very large projects.')
  const decoder = new TextDecoder('utf-8')
  const entries: ZipEntry[] = []
  let p = dirOffset
  for (let n = 0; n < total; n++) {
    if (p + 46 > buffer.byteLength || view.getUint32(p, true) !== CENTRAL) throw new ZipError('The ZIP archive is damaged.')
    const flags = view.getUint16(p + 8, true)
    const method = view.getUint16(p + 10, true)
    const compressedSize = view.getUint32(p + 20, true)
    const size = view.getUint32(p + 24, true)
    const nameLen = view.getUint16(p + 28, true)
    const extraLen = view.getUint16(p + 30, true)
    const commentLen = view.getUint16(p + 32, true)
    const offset = view.getUint32(p + 42, true)
    const path = decoder.decode(bytes.subarray(p + 46, p + 46 + nameLen)).replace(/\\/g, '/')
    if (flags & 1) throw new ZipError('Encrypted ZIP archives are not supported.')
    entries.push({ path, compressedSize, size, method, directory: path.endsWith('/'), offset })
    p += 46 + nameLen + extraLen + commentLen
  }
  return entries
}

/** Decompressed bytes of one entry */
export async function readZipEntry(buffer: ArrayBuffer, entry: ZipEntry): Promise<Uint8Array> {
  const view = new DataView(buffer)
  if (entry.offset + 30 > buffer.byteLength || view.getUint32(entry.offset, true) !== LOCAL) throw new ZipError(`The ZIP archive is damaged at ${entry.path}.`)
  const start = entry.offset + 30 + view.getUint16(entry.offset + 26, true) + view.getUint16(entry.offset + 28, true)
  const data = new Uint8Array(buffer, start, entry.compressedSize)
  if (entry.method === 0) return data
  if (entry.method !== 8) throw new ZipError(`${entry.path} uses a compression method that is not supported.`)
  if (typeof DecompressionStream === 'undefined') throw new ZipError('This browser cannot read compressed archives. Use the local scanner instead.')
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/**
 * Archives downloaded from GitHub and most "compress folder" tools wrap
 * everything in one top-level folder; paths are reported without it.
 */
export function commonRoot(paths: string[]): string {
  if (!paths.length) return ''
  const first = paths[0].split('/')[0]
  if (!first || paths.some((p) => !p.startsWith(`${first}/`))) return ''
  return `${first}/`
}
