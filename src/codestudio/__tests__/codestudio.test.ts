import { beforeAll, describe, expect, it } from 'vitest'
import { GALLERY, galleryPreview } from '../../component-generator/gallery'
import { TEMPLATES } from '../../component-generator/templates'
import { generateCode, resolveRefs } from '../../component-generator/engine'
import type { ComponentDefinition } from '../../component-generator/types/component.types'
import { createExampleSystem } from '../../engine/generator'
import { validateCss } from '../../engine/exporters'
import { buildTokenIndex } from '../../engine/tokenModel'
import { listZip, readZipEntry } from '../../codebase/zip'
import { classLiteralsInReact } from '../classNames'
import { classesInCss, cssVarsDefined, cssVarsUsed, parseCss, specificity } from '../css'
import { diffLines } from '../diff'
import { generateComponent, rootGroups, settingsSupport } from '../generate'
import { buildComponentPackage, buildSystemPackage } from '../package'
import { previewDocument } from '../preview'
import { withStableIds } from '../stableIds'
import { compareWithSnapshot, normalizeSettings, settingsKey } from '../store'
import { declarationsFor, parseJs, parseTs, stripTypes, StripError } from '../strip'
import { TAILWIND_STATES, convertToTailwind, overlaps, target } from '../tailwind'
import { loadTailwind, type TailwindRuntime } from '../tailwindRuntime'
import { baseTheme, exportLinkedCss, exportTokensTs, tokensUsedBy } from '../tokens'
import type { StudioSettings } from '../types'
import { htmlBalance, validateFiles } from '../validate'
import { createZip, crc32 } from '../zip'

const ds = createExampleSystem()
const DEFS: ComponentDefinition[] = [...GALLERY.map(galleryPreview), ...TEMPLATES.map((t) => t.build())]
const COMBOS: StudioSettings[] = [
  { framework: 'react', language: 'ts', styling: 'css' },
  { framework: 'react', language: 'js', styling: 'css' },
  { framework: 'react', language: 'ts', styling: 'css-modules' },
  { framework: 'react', language: 'js', styling: 'css-modules' },
  { framework: 'react', language: 'ts', styling: 'tailwind' },
  { framework: 'react', language: 'js', styling: 'tailwind' },
  { framework: 'html', language: 'ts', styling: 'css' },
  { framework: 'html', language: 'ts', styling: 'tailwind' },
]
const nonA11y = (issues: Array<{ check: string; severity: string }>) => issues.filter((i) => i.check !== 'accessibility' && i.check !== 'unsupported' && i.severity === 'error')

let tw: TailwindRuntime
beforeAll(async () => { tw = await loadTailwind() })

describe('TypeScript → JavaScript', () => {
  it.each(DEFS.map((d) => [d.slug, d] as const))('%s strips to JavaScript that parses without the TypeScript plugin', (_s, def) => {
    const ts = generateCode(def, ds).react
    const js = stripTypes(ts)
    expect(() => parseJs(js)).not.toThrow()
    expect(js).not.toMatch(/\binterface\s|export type |import type |useState<|useRef<[A-Z]|querySelectorAll<|: KeyboardEvent/)
    // Behaviour-bearing code survives: the same hooks, handlers and JSX tags
    for (const token of ['export function', 'return (', ...(ts.includes('useState') ? ['useState('] : []), ...(ts.includes('onKeyDown') ? ['onKeyDown'] : [])]) expect(js).toContain(token)
    expect(() => parseTs(declarationsFor(ts))).not.toThrow()
  })

  it('removes annotations, generics, non-null and as-casts but keeps values', () => {
    const js = stripTypes(`import type { A } from 'a'\nexport interface P { a?: string }\nexport type V = 'x' | 'y'\nexport function F({ a = 'x' }: P): number {\n  const r = useRef<HTMLDivElement>(null)\n  const n = (r.current! as unknown as number) satisfies number\n  return n\n}\nexport const c = { a: 1 } as const\n`)
    expect(js).toBe(`export function F({ a = 'x' }) {\n  const r = useRef(null)\n  const n = (r.current)\n  return n\n}\nexport const c = { a: 1 }\n`)
  })

  it('refuses constructs it cannot translate instead of guessing', () => {
    expect(() => stripTypes('enum E { A }\n')).toThrow(StripError)
    expect(() => stripTypes('function f(a?: string) { return a }\n')).toThrow(StripError)
  })
})

describe('CSS Modules', () => {
  it.each(DEFS.map((d) => [d.slug, d] as const))('%s routes every class name through the module', (_s, def) => {
    const out = generateComponent(def, ds, {}, COMBOS[2])
    const src = out.files.find((f) => f.path === out.entry)!.content
    expect(src).toContain(`import styles from './${def.slug}.module.css'`)
    expect(src).not.toMatch(/className="/)
    expect(src).not.toMatch(/className=\{(?!m\()/)
    // Every class the stylesheet styles is one the component can produce
    const css = out.files.find((f) => f.role === 'styles')!.content
    const lit = classLiteralsInReact(src)
    for (const cls of classesInCss(css)) expect(lit.exact.includes(cls) || lit.prefixes.some((p) => cls.startsWith(p)), `${cls} is never produced`).toBe(true)
  })
})

// Shape of a compiled or original rule with the target class replaced by `&`, quotes and media normalised
const norm = (s: string) => s.replace(/\*::/g, '::').replace(/["']/g, '').replace(/\s+/g, ' ').replace(/\s*([>+~,])\s*/g, '$1').trim()
const normMedia = (m: string | undefined) => (!m ? '' : /prefers-reduced-motion/.test(m) ? 'motion' : `min:${/(\d+(?:\.\d+)?)px/.exec(m)?.[1]}`)
const normValue = (v: string) => v.replace(/\s*,\s*/g, ', ').replace(/\s+/g, ' ').trim()
const esc = (c: string) => c.replace(/[^a-zA-Z0-9_-]/g, (ch) => `\\${ch}`)

describe('Tailwind', () => {
  const results = new Map<string, ReturnType<typeof convertToTailwind>>()

  it.each(DEFS.map((d) => [d.slug, d] as const))('%s converts faithfully or says why not', (_s, def) => {
    const expanded = resolveRefs(def, {})
    const css = generateCode(def, ds).css
    const groups = rootGroups(expanded)
    const conv = convertToTailwind(css, groups, tw.order)
    results.set(def.slug, conv)
    if (conv.issues.length) { expect(conv.issues.every((i) => i.message.length > 10)).toBe(true); return }
    expect(tw.compile(conv.candidates).invalid).toEqual([])

    // What Tailwind generates, per class name: [shape, media, prop, value]
    const compiled = new Map<string, Set<string>>()
    for (const [key, classes] of Object.entries(conv.map)) {
      const set = new Set<string>()
      for (const cand of classes.split(' ')) {
        if (cand === key) continue
        for (const r of parseCss(tw.compile([cand]).css).rules) for (const sel of r.selectors) for (const d of r.decls) set.add(`${norm(sel.replace(`.${esc(cand)}`, '&'))}|${normMedia(r.media)}|${d.prop}|${normValue(d.value)}${d.important ? '!' : ''}`)
      }
      compiled.set(key, set)
    }
    // What the stylesheet declares, per target class; the root, variant and size classes are compared by effect below
    const isRootGroup = (k: string) => k === groups.root || groups.variants.includes(k) || groups.sizes.includes(k)
    const expected = new Map<string, Set<string>>()
    const rootDecls: Array<{ key: string; slot: string; value: string; order: number }> = []
    for (const r of parseCss(css).rules) r.selectors.forEach((sel) => {
      const t = target(sel)!
      expect(t, sel).not.toBeNull()
      r.decls.forEach((d, n) => {
        const shape = norm(t.arb || '&')
        const row = `${shape}|${normMedia(r.media)}|${d.prop}|${normValue(d.value)}${d.important ? '!' : ''}`
        if (isRootGroup(t.key)) rootDecls.push({ key: t.key, slot: `${shape}|${normMedia(r.media)}|${d.prop}`, value: row, order: r.order * 1000 + n })
        else (expected.get(t.key) ?? expected.set(t.key, new Set()).get(t.key)!).add(row)
      })
    })
    for (const [key, rows] of expected) expect([...(compiled.get(key) ?? [])].sort(), key).toEqual([...rows].sort())
    // Root element: for every variant × size, the winning value of each slot matches
    const sizes = groups.sizes.length ? groups.sizes : ['']
    for (const v of groups.variants) for (const z of sizes) {
      const want = new Map<string, string>()
      for (const d of [...rootDecls].sort((a, b) => (rank(a.key) - rank(b.key)) || a.order - b.order)) if (d.key === groups.root || d.key === v || d.key === z) want.set(d.slot, d.value)
      const got = new Map<string, string[]>()
      for (const k of [groups.root, v, z]) for (const row of compiled.get(k) ?? []) { const slot = row.split('|').slice(0, 3).join('|'); (got.get(slot) ?? got.set(slot, []).get(slot)!).push(row) }
      for (const [slot, rows] of got) expect(rows.length, `${v} ${z}: ${slot} set twice`).toBe(1)
      expect(new Map([...got].map(([k, r]) => [k, r[0]])), `${v} × ${z}`).toEqual(want)
    }
    function rank(k: string) { return k === groups.root ? 0 : groups.variants.includes(k) ? 1 : 2 }
  })

  it('converts most of the catalogue and names the reason for the rest', () => {
    const refused = [...results].filter(([, r]) => r.issues.length)
    expect(results.size).toBe(new Set(DEFS.map((d) => d.slug)).size)
    // 7 of 75 today: a shorthand and its longhand Tailwind reorders, or two states that can apply together
    expect(refused.map(([k]) => k).sort()).toEqual(['floating-labels', 'gradient', 'numbered-pagination', 'pagination', 'segmented-tabs', 'tabs', 'underline-tabs'])
    for (const [, r] of refused) expect(r.issues[0].message).toMatch(/different order/)
  })

  it('registers state variants in the order the stylesheet writes states', () => {
    expect(TAILWIND_STATES.map((s) => s.state)).toEqual(['hover', 'focus', 'active', 'loading', 'disabled'])
    const order = tw.order(TAILWIND_STATES.map((s) => `${s.name}:[color:red]`)).map(([, o]) => o!)
    for (let i = 1; i < order.length; i++) expect(order[i] > order[i - 1]).toBe(true)
  })

  it('knows which shorthands reset which longhands', () => {
    expect(overlaps('border', 'border-bottom-color')).toBe(true)
    expect(overlaps('border', 'border-radius')).toBe(false)
    expect(overlaps('padding', 'padding-left')).toBe(true)
    expect(overlaps('inset', 'top')).toBe(true)
    expect(overlaps('font', 'line-height')).toBe(true)
    expect(overlaps('color', 'color-scheme')).toBe(false)
  })

  it('without Tailwind’s sort, unconfirmed shorthand orderings are refused rather than assumed', () => {
    const conv = convertToTailwind('.cg-x { border: 0; border-bottom: 1px solid red; }', { root: 'cg-x', variants: ['cg-x--a'], sizes: [] })
    expect(conv.issues.some((i) => /could not be confirmed/.test(i.message))).toBe(true)
    const withOrder = convertToTailwind('.cg-x { border: 0; border-bottom: 1px solid red; }', { root: 'cg-x', variants: ['cg-x--a'], sizes: [] }, tw.order)
    expect(withOrder.issues.map((i) => i.message).join()).toMatch(/different order/)
  })

  it('moves root values into the variants that do not override them', () => {
    const conv = convertToTailwind('.cg-x { color: red; padding: 1px; }\n.cg-x--a { color: blue; }\n.cg-x--b { padding: 2px; }', { root: 'cg-x', variants: ['cg-x--a', 'cg-x--b'], sizes: [] }, tw.order)
    expect(conv.issues).toEqual([])
    expect(conv.map['cg-x--a']).toBe('[padding:1px] [color:blue]')
    expect(conv.map['cg-x--b']).toBe('[color:red] [padding:2px]')
    expect(conv.map['cg-x']).toBeUndefined()
  })
})

describe('specificity', () => {
  it('counts like the CSS spec for the selectors the generator writes', () => {
    expect(specificity('.a')).toEqual([0, 1, 0])
    expect(specificity('.a:hover')).toEqual([0, 2, 0])
    expect(specificity('.a [role="tab"][aria-selected="true"]')).toEqual([0, 3, 0])
    expect(specificity('.a button:hover')).toEqual([0, 2, 1])
    expect(specificity('.a *::before')).toEqual([0, 1, 1])
    expect(specificity('.a:not(:placeholder-shown) + .b')).toEqual([0, 3, 0])
    expect(specificity(':where(.a) .b')).toEqual([0, 1, 0])
  })
})

describe('tokens', () => {
  it('linked CSS keeps aliases as var() links, covers every theme and is self-contained', () => {
    const css = exportLinkedCss(ds)
    expect(validateCss(css).valid).toBe(true)
    expect(css).toMatch(/--color-text-primary: var\(--color-[a-z]+-\d+\);/)
    for (const t of ds.themes) if (t.id !== baseTheme(ds).id) expect(css).toContain(`[data-theme="${t.id}"]`)
    const defined = new Set(cssVarsDefined(css))
    for (const v of cssVarsUsed(css)) expect(defined.has(v), v).toBe(true)
    // Every token of every category is there
    for (const e of buildTokenIndex(ds, baseTheme(ds))) expect(css).toContain(`${e.cssVar}:`)
  })

  it('the TypeScript object parses, strips to JavaScript and carries resolved values', () => {
    const ts = exportTokensTs(ds)
    expect(() => parseTs(ts)).not.toThrow()
    expect(() => parseJs(stripTypes(ts))).not.toThrow()
    const e = buildTokenIndex(ds, baseTheme(ds)).find((x) => x.path === 'color.text.primary')!
    expect(ts).toContain(`"color.text.primary": ${JSON.stringify(e.references[0])}`)
    expect(ts).toContain(`primary: ${JSON.stringify(e.resolved)}`)
    expect(ts).toMatch(/breakpoint: \{/)
  })

  it.each(DEFS.slice(0, 20).map((d) => [d.slug, d] as const))('%s: its token subset defines every variable its CSS uses', (_s, def) => {
    const css = generateCode(def, ds).css
    const subset = exportLinkedCss(ds, { only: tokensUsedBy(ds, css) })
    const defined = new Set(cssVarsDefined(subset))
    for (const m of css.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)\s*(,)?/g)) if (!m[2]) expect(defined.has(m[1]), m[1]).toBe(true)
    for (const v of cssVarsUsed(subset)) expect(defined.has(v), `${v} inside the subset`).toBe(true)
  })
})

describe('stable ids', () => {
  const builds = [...GALLERY.map((g) => [g.id, () => g.build()] as const), ...TEMPLATES.map((t) => [t.id, () => t.build()] as const)]
  it.each(builds)('%s exports the same files from two separate builds', (_id, build) => {
    const a = withStableIds(build())
    const b = withStableIds(build())
    expect(JSON.stringify(a)).toEqual(JSON.stringify(b))
    expect(a.variants.some((v) => v.id === a.defaultVariantId)).toBe(true)
    expect(a.sizes.some((z) => z.id === a.defaultSizeId)).toBe(true)
    const ids: string[] = []
    const walk = (v: unknown) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (k === 'id' && typeof x === 'string') ids.push(x); walk(x) } }
    walk(a)
    expect(new Set(ids).size).toBe(ids.length)
    const files = (d: ComponentDefinition) => generateComponent(d, ds, {}, COMBOS[0], {}).files.map((f) => f.content).join('\n')
    expect(files(a)).toEqual(files(b))
  })
})

describe('preview documents', () => {
  it('paint the page with tokens the export defines, in every theme', () => {
    const defined = new Set(cssVarsDefined(exportLinkedCss(ds)))
    const pkg = buildComponentPackage(DEFS[0], ds, {}, COMBOS[0], {})
    const page = pkg.files.find((f) => f.path.endsWith('/preview.html'))!.content
    for (const theme of ds.themes) {
      const doc = previewDocument({ ds, themeId: theme.id, body: '<p>x</p>', styles: [exportLinkedCss(ds)] })
      for (const html of [doc, page]) {
        const bg = /background:var\((--[a-z0-9-]+)/.exec(html)![1]
        expect(defined.has(bg), bg).toBe(true)
      }
    }
  })
})

describe('packages', () => {
  it.each(COMBOS.filter((c) => c.framework === 'react').map((c) => [settingsKey(c), c] as const))('React sources open with their header comment as %s', (_k, settings) => {
    for (const def of DEFS) {
      const out = generateComponent(def, ds, {}, settings, { tailwindOrder: tw.order })
      if (!out.supported) continue
      const src = out.files.find((f) => f.role === 'source')!.content
      expect(src.trimStart().startsWith('/**'), def.slug).toBe(true)
    }
  })

  it.each(COMBOS.map((c) => [settingsKey(c), c] as const))('every catalogue component packages cleanly as %s', (_k, settings) => {
    for (const def of DEFS) {
      const pkg = buildComponentPackage(def, ds, {}, settings, { tailwindOrder: tw.order })
      expect(nonA11y(pkg.issues), `${def.slug}: ${nonA11y(pkg.issues).map((i) => (i as { message?: string }).message).join(' | ')}`).toEqual([])
      expect(pkg.files.every((f) => f.path.startsWith(`${def.slug}/`))).toBe(true)
      expect(pkg.files.some((f) => f.path === `${def.slug}/README.md`)).toBe(true)
      expect(pkg.files.some((f) => f.path === `${def.slug}/tokens/tokens.css`)).toBe(true)
      if (settings.framework === 'react' && settings.language === 'js') expect(pkg.files.some((f) => f.path.endsWith('.d.ts'))).toBe(true)
    }
  })

  it.each(COMBOS.map((c) => [settingsKey(c), c] as const))('the full system packages cleanly as %s and survives a ZIP round trip', async (_k, settings) => {
    const unique = DEFS.filter((d, i) => DEFS.findIndex((x) => x.slug === d.slug) === i)
    const supported = unique.filter((d) => generateComponent(d, ds, {}, settings, { tailwindOrder: tw.order }).supported)
    const pkg = buildSystemPackage(ds, supported, {}, settings, { tailwindOrder: tw.order })
    expect(nonA11y(pkg.issues)).toEqual([])
    const json = JSON.parse(pkg.files.find((f) => f.path.endsWith('/package.json'))!.content)
    expect(json.private).toBe(true)
    if (settings.framework === 'react') { expect(json.peerDependencies.react).toBeDefined(); expect(json.dependencies?.['lucide-react']).toBeDefined() }
    if (settings.styling === 'tailwind') expect(json.peerDependencies.tailwindcss).toBeDefined()
    for (const target of Object.values(json.exports as Record<string, string>)) expect(pkg.files.some((f) => f.path === `${pkg.root}/${target.slice(2)}`), target).toBe(true)
    const zip = createZip(pkg.files.map((f) => ({ path: f.path, content: f.content })))
    const buf = zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) as ArrayBuffer
    const entries = listZip(buf)
    expect(entries.length).toBe(pkg.files.length)
    const dec = new TextDecoder()
    for (const f of pkg.files.slice(0, 40)) expect(dec.decode(await readZipEntry(buf, entries.find((e) => e.path === f.path)!))).toBe(f.content)
  })

  it('can leave out components the settings cannot express, and says which', () => {
    const tailwind = COMBOS[4]
    const pkg = buildSystemPackage(ds, DEFS.filter((d) => ['tabs', 'basic-card'].includes(d.slug)), {}, tailwind, { tailwindOrder: tw.order, skipUnsupported: true })
    expect(pkg.outputs.map((o) => o.def.slug)).toEqual(['basic-card'])
    expect(pkg.issues.find((i) => i.id.startsWith('left-out:'))?.message).toMatch(/^Tabs is left out: Tailwind/)
    expect(nonA11y(pkg.issues)).toEqual([])
  })

  it('a system with no components still exports tokens, theme and docs, and says so', () => {
    const pkg = buildSystemPackage(ds, [], {}, COMBOS[0])
    expect(pkg.issues.map((i) => i.id)).toContain('no-components')
    expect(pkg.files.map((f) => f.path.slice(pkg.root.length + 1))).toEqual(expect.arrayContaining(['tokens/tokens.css', 'tokens/tokens.json', 'tokens/tailwind.css', 'tokens/tokens.ts', 'theme/theme.ts', 'package.json', 'README.md', 'docs/tokens.md']))
  })

  it('carries the definition’s accessibility findings', () => {
    const def = DEFS.find((d) => d.root.kind === 'icon-button')!
    const broken: ComponentDefinition = { ...def, root: { ...def.root, content: { ...def.root.content, label: '', tooltip: '' }, a11y: {} } }
    const pkg = buildComponentPackage(broken, ds, {}, COMBOS[0])
    expect(pkg.issues.some((i) => i.check === 'accessibility')).toBe(true)
  })

  it('refuses two components with one slug instead of overwriting files', () => {
    const pkg = buildSystemPackage(ds, [DEFS[0], { ...DEFS[1], slug: DEFS[0].slug }], {}, COMBOS[0])
    expect(pkg.issues.some((i) => i.id.startsWith('duplicate:') && i.severity === 'error')).toBe(true)
    expect(new Set(pkg.files.map((f) => f.path)).size).toBe(pkg.files.length)
  })

  it('is deterministic', () => {
    const a = buildSystemPackage(ds, DEFS.slice(0, 8), {}, COMBOS[3]).files
    const b = buildSystemPackage(ds, DEFS.slice(0, 8), {}, COMBOS[3]).files
    expect(a).toEqual(b)
  })
})

describe('validation', () => {
  it('reports broken syntax, unresolved imports, undeclared packages and undefined tokens', () => {
    const issues = validateFiles([
      { path: 'a/X.tsx', language: 'tsx', role: 'source', content: "import { y } from './missing'\nimport z from 'left-pad'\nexport const X = () => <div style={{ color: 'var(--nope)' }}>{y}{z}</div>\n" },
      { path: 'a/x.css', language: 'css', role: 'styles', content: '.x { color: var(--undefined-token); padding: var(--local, 2px); transition: color 1s }\n' },
      { path: 'a/bad.jsx', language: 'jsx', role: 'source', content: 'const a: number = 1\n' },
      { path: 'a/p.json', language: 'json', role: 'meta', content: '{ nope' },
    ], { declaredDependencies: ['react'] })
    const by = (check: string) => issues.filter((i) => i.check === check).map((i) => i.message).join(' | ')
    expect(by('imports')).toMatch(/missing/)
    expect(by('dependencies')).toMatch(/left-pad/)
    expect(by('tokens')).toMatch(/--undefined-token/)
    expect(by('tokens')).toMatch(/--nope/)
    expect(by('tokens')).not.toMatch(/--local/)
    expect(by('syntax')).toMatch(/Does not parse/)
    expect(issues.filter((i) => i.check === 'syntax').length).toBe(2)
    expect(by('accessibility')).toMatch(/prefers-reduced-motion/)
  })

  it('finds unbalanced HTML', () => {
    expect(htmlBalance('<div><span></div>')).not.toEqual([])
    expect(htmlBalance('<div><img src="a" alt=""><br><input /></div>')).toEqual([])
  })

  it('refuses HTML with CSS Modules', () => {
    expect(settingsSupport({ framework: 'html', language: 'ts', styling: 'css-modules' }).ok).toBe(false)
    expect(generateComponent(DEFS[0], ds, {}, { framework: 'html', language: 'ts', styling: 'css-modules' }).supported).toBe(false)
  })
})

describe('zip, diff and settings', () => {
  it('writes archives that the reader accepts, with correct CRCs', async () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
    const zip = createZip([{ path: 'a/ä.txt', content: 'hello ✓' }, { path: 'a/b.css', content: '' }])
    const buf = zip.buffer as ArrayBuffer
    const entries = listZip(buf)
    expect(entries.map((e) => e.path)).toEqual(['a/ä.txt', 'a/b.css'])
    expect(new TextDecoder().decode(await readZipEntry(buf, entries[0]))).toBe('hello ✓')
    expect(() => createZip([{ path: '../x', content: '' }])).toThrow()
    expect(() => createZip([{ path: 'x', content: '' }, { path: 'x', content: '' }])).toThrow()
  })

  it('diffs lines with context', () => {
    const d = diffLines('a\nb\nc\nd\ne\nf\ng\nh', 'a\nb\nc\nD\ne\nf\ng\nh\ni')
    expect([d.added, d.removed]).toEqual([2, 1])
    expect(d.hunks.length).toBe(1) // changes four lines apart share a hunk at 3 lines of context
    const far = diffLines(Array.from({ length: 30 }, (_, i) => `l${i}`).join('\n'), Array.from({ length: 30 }, (_, i) => (i === 2 || i === 25 ? `x${i}` : `l${i}`)).join('\n'))
    expect(far.hunks.length).toBe(2)
    expect(far.hunks[1].oldStart).toBe(23)
    expect(diffLines('same', 'same').identical).toBe(true)
  })

  it('compares a generation with the last export by file', () => {
    const changes = compareWithSnapshot({ key: 'k', label: 'l', exportedAt: '', files: [{ path: 'a', content: '1' }, { path: 'gone', content: 'x' }] }, [{ path: 'a', language: 'css', role: 'styles', content: '2' }, { path: 'new', language: 'css', role: 'styles', content: '' }])!
    expect(changes.map((c) => `${c.path}:${c.status}`)).toEqual(['a:changed', 'gone:removed', 'new:added'])
    expect(compareWithSnapshot(undefined, [])).toBeNull()
  })

  it('normalises stored settings', () => {
    expect(normalizeSettings({ framework: 'vue' as never, styling: 'tailwind' })).toEqual({ framework: 'react', language: 'ts', styling: 'tailwind' })
  })
})
