import { describe, expect, it } from 'vitest'
import { ZipError, commonRoot, listZip, readZipEntry } from './zip'
import { parseGithubInput, githubBlobUrl } from './github'
import { validateScan } from './ingest'

const enc = new TextEncoder()

async function deflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** Builds a real archive: local headers, central directory and end record */
async function makeZip(files: Array<{ path: string; text: string; store?: boolean }>): Promise<ArrayBuffer> {
  const parts: Uint8Array[] = []
  const central: Uint8Array[] = []
  let offset = 0
  for (const f of files) {
    const name = enc.encode(f.path)
    const raw = enc.encode(f.text)
    const data = f.store ? raw : await deflate(raw)
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true); local.setUint16(8, f.store ? 0 : 8, true)
    local.setUint32(18, data.length, true); local.setUint32(22, raw.length, true); local.setUint16(26, name.length, true)
    const dir = new DataView(new ArrayBuffer(46))
    dir.setUint32(0, 0x02014b50, true); dir.setUint16(10, f.store ? 0 : 8, true)
    dir.setUint32(20, data.length, true); dir.setUint32(24, raw.length, true); dir.setUint16(28, name.length, true); dir.setUint32(42, offset, true)
    parts.push(new Uint8Array(local.buffer), name, data)
    central.push(new Uint8Array(dir.buffer), name)
    offset += 30 + name.length + data.length
  }
  const dirSize = central.reduce((n, c) => n + c.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, dirSize, true); end.setUint32(16, offset, true)
  const all = [...parts, ...central, new Uint8Array(end.buffer)]
  const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0))
  let p = 0
  for (const c of all) { out.set(c, p); p += c.length }
  return out.buffer
}

describe('zip reader', () => {
  it('lists and inflates stored and deflated entries', async () => {
    const source = 'export const Button = () => <button>Save</button>\n'.repeat(40)
    const buffer = await makeZip([{ path: 'app-main/src/Button.tsx', text: source }, { path: 'app-main/README.md', text: 'hello', store: true }])
    const entries = listZip(buffer)
    expect(entries.map((e) => e.path)).toEqual(['app-main/src/Button.tsx', 'app-main/README.md'])
    expect(entries[0].compressedSize).toBeLessThan(entries[0].size)
    expect(new TextDecoder().decode(await readZipEntry(buffer, entries[0]))).toBe(source)
    expect(new TextDecoder().decode(await readZipEntry(buffer, entries[1]))).toBe('hello')
  })

  it('rejects files that are not archives', () => {
    expect(() => listZip(enc.encode('not a zip at all, just some text here').buffer as ArrayBuffer)).toThrow(ZipError)
    expect(() => listZip(new ArrayBuffer(4))).toThrow(ZipError)
  })

  it('finds the single wrapping folder and nothing when files sit at the root', () => {
    expect(commonRoot(['repo-main/src/a.ts', 'repo-main/package.json'])).toBe('repo-main/')
    expect(commonRoot(['src/a.ts', 'package.json'])).toBe('')
    expect(commonRoot([])).toBe('')
  })
})

describe('github input', () => {
  it('accepts slugs, branches and addresses', () => {
    expect(parseGithubInput('facebook/react')).toEqual({ owner: 'facebook', name: 'react', ref: undefined })
    expect(parseGithubInput(' vercel/next.js#canary ')).toEqual({ owner: 'vercel', name: 'next.js', ref: 'canary' })
    expect(parseGithubInput('https://github.com/shadcn-ui/ui')).toEqual({ owner: 'shadcn-ui', name: 'ui', ref: undefined })
    expect(parseGithubInput('https://github.com/acme/app.git')).toEqual({ owner: 'acme', name: 'app', ref: undefined })
    expect(parseGithubInput('github.com/acme/app/tree/release/2.x')).toEqual({ owner: 'acme', name: 'app', ref: 'release/2.x' })
  })
  it('rejects anything that is not a repository', () => {
    for (const bad of ['', 'react', 'a/b/c', 'https://gitlab.com/a/b', 'acme/app#../../etc', 'ac me/app', 'javascript:alert(1)']) expect(parseGithubInput(bad)).toBeNull()
  })
  it('builds links to a line at the scanned commit', () => {
    expect(githubBlobUrl({ owner: 'acme', name: 'app', ref: 'main', sha: 'abc123' }, 'src/ui/Button Group.tsx', 12)).toBe('https://github.com/acme/app/blob/abc123/src/ui/Button%20Group.tsx#L12')
    expect(githubBlobUrl({ owner: 'acme', name: 'app', ref: 'main' }, 'src/a.ts')).toBe('https://github.com/acme/app/blob/main/src/a.ts')
  })
})

describe('scan file validation', () => {
  const ok = { $format: 'dsg-scan', version: 1, id: 's1', createdAt: '2026-12-03T00:00:00Z', source: { kind: 'agent', label: 'app' }, stats: {}, files: [], components: [{ id: 'a#A', name: 'A', file: 'a', usages: [], props: [] }], modules: [], duplicates: [], unused: [], a11y: [], unsupported: [], warnings: [] }
  it('accepts a well-formed scan', () => { expect(validateScan(ok).id).toBe('s1') })
  it('rejects other JSON, newer versions and malformed components', () => {
    expect(() => validateScan({ hello: 1 })).toThrow(/not a scan file/)
    expect(() => validateScan({ ...ok, version: 2 })).toThrow(/newer scanner/)
    expect(() => validateScan({ ...ok, modules: undefined })).toThrow(/modules/)
    expect(() => validateScan({ ...ok, components: [{ id: 1 }] })).toThrow(/malformed/)
  })
})
