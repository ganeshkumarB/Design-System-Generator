/**
 * Link phase: runs over every file analysis on each scan (cheap, no parsing). Resolves imports and
 * re-exports, turns JSX uses into usage sites, derives modules, dependencies, duplicates and unused
 * components. Anything that cannot be resolved is reported, never guessed.
 */
import type {
  CodeA11yFinding, CodeToken, DuplicateGroup, ModuleInfo, PackageDependency, PropInfo, ScannedComponent, UnusedComponent, UsageSite, VariantInfo,
} from '../types'
import type { ComponentAnalysis, FileAnalysis, ImportRecord, JsxUse, StyleFacts } from './analysis'
import { findDuplicates, type DupInput } from './duplicates'
import { moduleOf, type ModuleRef } from './modules'
import { mergeRefs } from './react/tokens'
import { Resolver, type ConfigFile } from './resolve'
import { basename, dirname, joinPath, normTag } from './util'
import { resolveStyle, StyleIndex, type Sheet } from './styleLink'

export interface LinkFile { path: string; analysis: FileAnalysis; isTest: boolean }

export interface LinkResult {
  components: ScannedComponent[]
  modules: ModuleInfo[]
  duplicates: DuplicateGroup[]
  unused: UnusedComponent[]
  a11y: CodeA11yFinding[]
  warnings: string[]
  /** Variables defined in the scanned stylesheets, test files excluded */
  tokens: CodeToken[]
  packages: PackageDependency[]
}

/** Token definitions kept per scan */
export const MAX_CODE_TOKENS = 6000

function tokensOf(files: LinkFile[]): CodeToken[] {
  const out: CodeToken[] = []
  for (const f of [...files].sort((a, b) => (a.path < b.path ? -1 : 1))) {
    if (f.isTest || !f.analysis.tokenDefs) continue
    for (const d of f.analysis.tokenDefs) {
      if (out.length >= MAX_CODE_TOKENS) return out
      out.push({ name: d.name, value: d.value, file: f.path, line: d.line, kind: d.name.startsWith('$') ? 'scss-var' : 'css-var', selector: d.selector })
    }
  }
  return out
}

function packagesOf(configs: ConfigFile[]): PackageDependency[] {
  const out: PackageDependency[] = []
  for (const c of configs) {
    if (basename(c.path) !== 'package.json') continue
    let json: Record<string, unknown>
    try { json = JSON.parse(c.content) as Record<string, unknown> } catch { continue }
    for (const [field, dev] of [['dependencies', false], ['peerDependencies', false], ['devDependencies', true]] as const) {
      const d = json[field]
      if (!d || typeof d !== 'object') continue
      for (const [name, version] of Object.entries(d as Record<string, unknown>)) out.push({ name, version: typeof version === 'string' ? version : String(version), file: c.path, dev })
    }
  }
  return out.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.file < b.file ? -1 : 1))
}

type Target = { file: string; local: string } | { external: string } | null

interface Comp {
  out: ScannedComponent
  a: ComponentAnalysis
  file: LinkFile
  test: boolean
  deps: Set<string>
  moduleCounts: Map<string, number>
  testUses: number
  valueRefs: number
  dynamic: boolean
  importers: Set<string>
}

interface FileInfo {
  file: LinkFile
  locals: Map<string, Comp>
  exportMap: Map<string, { local?: string; from?: string; imported?: string }>
  stars: string[]
  imports: Map<string, ImportRecord>
  module: ModuleRef
}

const NODE_BUILTINS = new Set(['fs', 'path', 'url', 'crypto', 'os', 'child_process', 'util', 'events', 'stream', 'http', 'https', 'zlib', 'buffer', 'assert', 'module', 'worker_threads', 'process', 'readline', 'net', 'tls', 'vm', 'perf_hooks', 'querystring', 'timers', 'string_decoder', 'dns', 'cluster', 'v8', 'tty'])
const NEXT_APP_FILES = /^(page|layout|loading|error|not-found|template|default|global-error|route)$/
const ENTRY_STEMS = /^(main|index|App|app|_app|_document|root|entry-client|entry-server|entry)$/

const stemOf = (path: string): string => basename(path).replace(/\.[^.]+$/, '')

export function link(files: LinkFile[], configs: ConfigFile[]): LinkResult {
  const warnings: string[] = []
  const resolver = new Resolver(files.map((f) => f.path), configs)
  warnings.push(...resolver.warnings)

  // ── Index files and components ───────────────────────────────────────────────
  const infos = new Map<string, FileInfo>()
  const comps: Comp[] = []
  const ids = new Set<string>()
  for (const file of files) {
    const a = file.analysis
    const module = moduleOf(file.path)
    const info: FileInfo = { file, locals: new Map(), exportMap: new Map(), stars: [], imports: new Map(), module }
    for (const x of a.exports) {
      if (x.name === '*') { if (x.from) info.stars.push(x.from) }
      else if (!info.exportMap.has(x.name)) info.exportMap.set(x.name, x)
    }
    for (const imp of a.imports) if (!info.imports.has(imp.local)) info.imports.set(imp.local, imp)
    for (const ca of a.components) {
      let id = `${file.path}#${ca.name}`
      if (ids.has(id)) id = `${id}:${ca.line}`
      ids.add(id)
      const exportNames: string[] = []
      for (const [name, rec] of info.exportMap) if (!rec.from && rec.local && (rec.local === ca.name || ca.aliases?.includes(rec.local))) exportNames.push(name)
      const exportName = exportNames.includes(ca.name) ? ca.name : exportNames.find((nm) => nm !== 'default') ?? exportNames[0]
      const out: ScannedComponent = {
        id, name: ca.name, file: file.path, line: ca.line, kind: ca.kind, exported: exportNames.length > 0,
        ...(exportName ? { exportName } : {}),
        module: module.id,
        props: ca.props.map((p) => ({ ...p })), variants: ca.variants.map((v) => ({ ...v })),
        dependencies: [], externalDependencies: [], styleFiles: [], tokenRefs: ca.tokens.map((t) => ({ ...t })),
        usages: [], usageCount: 0, modules: [], hooks: [...ca.hooks], elements: { ...ca.elements }, loc: ca.loc,
        fingerprint: ca.fingerprint, status: ca.status, notes: [...ca.notes],
      }
      const comp: Comp = { out, a: ca, file, test: file.isTest, deps: new Set(), moduleCounts: new Map(), testUses: 0, valueRefs: 0, dynamic: false, importers: new Set() }
      comps.push(comp)
      if (!info.locals.has(ca.name)) info.locals.set(ca.name, comp)
      for (const alias of ca.aliases ?? []) if (!info.locals.has(alias)) info.locals.set(alias, comp)
    }
    infos.set(file.path, info)
  }

  // ── Resolution ───────────────────────────────────────────────────────────────
  const exportMemo = new Map<string, Target>()
  const unresolvedNames = new Map<string, string>()
  const unresolvedSources = new Set<string>()

  const isKnownExternal = (spec: string, pkg: string): boolean => {
    if (spec.includes(':') || NODE_BUILTINS.has(pkg)) return true
    if (!resolver.hasPackageJson) return true
    return resolver.declaredDeps.has(pkg) || resolver.declaredDeps.has(`@types/${pkg}`)
  }

  function resolveExport(path: string, name: string, seen: Set<string>): Target {
    const key = `${path}\n${name}`
    const memo = exportMemo.get(key)
    if (memo !== undefined) return memo
    if (seen.has(key)) return null
    seen.add(key)
    const info = infos.get(path)
    let result: Target = null
    if (info) {
      const rec = info.exportMap.get(name)
      if (rec) {
        if (rec.from) {
          const r = resolver.resolve(path, rec.from)
          if (r.kind === 'file') result = rec.imported === '*' ? { file: r.path, local: '*' } : resolveExport(r.path, rec.imported ?? name, seen)
          else if (r.kind === 'external') result = { external: rec.from }
        } else if (rec.local) result = resolveLocal(path, rec.local, seen)
      } else if (name !== 'default') {
        for (const star of info.stars) {
          const r = resolver.resolve(path, star)
          if (r.kind !== 'file') continue
          const t = resolveExport(r.path, name, seen)
          if (t) { result = t; break }
        }
      }
    }
    seen.delete(key)
    exportMemo.set(key, result)
    return result
  }

  function resolveImport(path: string, imp: { source: string; kind: string; imported?: string; local?: string }, seen: Set<string>): Target {
    const r = resolver.resolve(path, imp.source)
    if (r.kind === 'external') {
      if (!isKnownExternal(imp.source, r.pkg)) {
        unresolvedSources.add(imp.source)
        unresolvedNames.set(imp.kind === 'named' ? imp.imported! : imp.local ?? '', imp.source)
      }
      return { external: imp.source }
    }
    if (r.kind === 'missing') {
      unresolvedSources.add(imp.source)
      unresolvedNames.set(imp.kind === 'named' ? imp.imported! : imp.local ?? '', imp.source)
      return null
    }
    if (imp.kind === 'namespace') return { file: r.path, local: '*' }
    if (imp.kind === 'named') return resolveExport(r.path, imp.imported!, seen)
    // Default import; CommonJS-style modules without a default fall back to the namespace
    return resolveExport(r.path, 'default', seen) ?? (infos.get(r.path)?.exportMap.has('default') ? null : { file: r.path, local: '*' })
  }

  function resolveLazy(path: string, lazy: { source: string; named?: string }, seen: Set<string>): Target {
    const r = resolver.resolve(path, lazy.source)
    if (r.kind === 'file') return resolveExport(r.path, lazy.named ?? 'default', seen)
    if (r.kind === 'missing') { unresolvedSources.add(lazy.source); return null }
    return { external: lazy.source }
  }

  /** A local name in a file: a component, an import, a lazy binding or a plain binding */
  function resolveLocal(path: string, local: string, seen: Set<string>): Target {
    const info = infos.get(path)
    if (!info) return null
    if (info.locals.has(local)) return { file: path, local }
    const lazy = local ? info.file.analysis.lazy.find((l) => l.local === local) : undefined
    if (lazy) return resolveLazy(path, lazy, seen)
    const imp = info.imports.get(local)
    if (imp) return resolveImport(path, imp, seen)
    return { file: path, local }
  }

  function resolveUse(path: string, root: string, members: string[]): Target {
    const info = infos.get(path)
    if (!info) return null
    const known = info.locals.has(root) || info.imports.has(root) || root in info.file.analysis.members || info.file.analysis.lazy.some((l) => l.local === root)
    if (!known) return null
    let t = resolveLocal(path, root, new Set())
    for (const m of members) {
      if (!t || 'external' in t) return t
      if (t.local === '*') { t = resolveExport(t.file, m, new Set()); continue }
      const owner = infos.get(t.file)
      if (!owner) return null
      const comp = owner.locals.get(t.local)
      const names = comp ? [comp.a.name, ...(comp.a.aliases ?? []), t.local] : [t.local]
      let next: string | undefined
      for (const nm of names) { next = owner.file.analysis.members[nm]?.[m]; if (next) break }
      if (!next) return null
      t = resolveLocal(t.file, next, new Set())
    }
    return t
  }

  const compOf = (t: Target): Comp | undefined => (t && 'file' in t ? infos.get(t.file)?.locals.get(t.local) : undefined)

  // Vue global registrations: a template tag with no local binding resolves through `app.component('Name', Local)` anywhere in the project
  const globals = new Map<string, { file: string; local: string }>()
  for (const info of infos.values()) {
    for (const r of info.file.analysis.registrations ?? []) {
      const key = normTag(r.name)
      if (!globals.has(key)) globals.set(key, { file: info.file.path, local: r.local })
    }
  }
  /** Tags rendered by a component that resolved to nothing: likely registered by a plugin (`app.use(ElementPlus)`) */
  const unregistered = new Map<Comp, Set<string>>()

  // ── Usages ───────────────────────────────────────────────────────────────────
  const moduleUses = new Map<string, Set<string>>()
  const addUsage = (info: FileInfo, use: { line: number; column: number; props: string[]; tag: string }, target: Comp, from?: Comp) => {
    if (target === from || target.test) return
    if (info.file.isTest) { target.testUses++; return }
    const site: UsageSite = { file: info.file.path, line: use.line, column: use.column, module: info.module.id, props: use.props }
    if (from) { site.inComponent = from.out.id; from.deps.add(target.out.id) }
    target.out.usages.push(site)
    target.moduleCounts.set(info.module.id, (target.moduleCounts.get(info.module.id) ?? 0) + 1)
    let set = moduleUses.get(info.module.id)
    if (!set) { set = new Set(); moduleUses.set(info.module.id, set) }
    set.add(target.out.id)
  }
  const handleUse = (info: FileInfo, use: JsxUse, from?: Comp) => {
    let t: Target
    if (use.via === 'global') {
      const g = globals.get(normTag(use.root))
      t = g ? resolveLocal(g.file, g.local, new Set()) : null
      if (!t) {
        if (from) { let set = unregistered.get(from); if (!set) { set = new Set(); unregistered.set(from, set) } set.add(use.tag) }
        return
      }
    } else t = resolveUse(info.file.path, use.root, use.members)
    if (!t) return
    if ('external' in t) {
      if (from && !from.out.externalDependencies.some((d) => d.name === use.tag && d.from === t.external)) from.out.externalDependencies.push({ name: use.tag, from: t.external })
      return
    }
    const target = compOf(t)
    if (target) addUsage(info, use, target, from)
  }

  for (const info of infos.values()) {
    const a = info.file.analysis
    const rendered = new Set<string>()
    for (const use of a.jsx) { rendered.add(use.root); handleUse(info, use) }
    for (const ca of a.components) {
      const from = info.locals.get(ca.name)
      for (const use of ca.jsx) { rendered.add(use.root); handleUse(info, use, from) }
    }
    // A lazy binding that is never rendered in its own file still mounts the target (route tables, wrappers)
    for (const lazy of a.lazy) {
      if (lazy.local && rendered.has(lazy.local)) continue
      const target = compOf(resolveLazy(info.file.path, lazy, new Set()))
      if (target) addUsage(info, { line: lazy.line, column: lazy.column, props: [], tag: lazy.local }, target)
    }
    for (const name of a.valueRefs) {
      const target = compOf(resolveUse(info.file.path, name, []))
      if (!target) continue
      if (info.file.isTest) target.testUses++
      else target.valueRefs++
    }
    for (const spec of a.dynamicImports) {
      const r = resolver.resolve(info.file.path, spec)
      if (r.kind !== 'file') continue
      const def = compOf(resolveExport(r.path, 'default', new Set()))
      if (def) def.dynamic = true
      else for (const c of infos.get(r.path)?.locals.values() ?? []) if (c.out.exported) c.dynamic = true
    }
    for (const imp of a.imports) {
      if (imp.typeOnly) continue
      const target = compOf(resolveImport(info.file.path, imp, new Set()))
      if (target && !info.file.isTest) target.importers.add(info.file.path)
    }
  }
  for (const [comp, tags] of unregistered) {
    const list = [...tags].sort()
    comp.out.notes.push(`${list.length === 1 ? 'Renders' : `Renders ${list.length} tags`} ${list.slice(0, 6).map((t) => `<${t}>`).join(', ')}${list.length > 6 ? ', …' : ''} that ${list.length === 1 ? 'is' : 'are'} not registered anywhere in the scanned code; ${list.length === 1 ? 'it probably comes' : 'they probably come'} from a plugin such as a UI library, so ${list.length === 1 ? 'it is' : 'they are'} not counted`)
  }

  // ── Vue mixins: props declared in `mixins: [A]` / `extends: B`, followed across files ──
  /**
   * Vue merges a mixin's props under the component's own, so the component's declarations win and mixin
   * props are appended. Mixins of mixins are followed a few levels deep; cycles are ignored.
   */
  function mergeMixins(
    comp: Comp,
    addVariant: (v: VariantInfo) => void,
    applyValueRefs: (path: string, props: PropInfo[], refs: Record<string, string> | undefined) => void,
  ) {
    const out = comp.out
    const merged: string[] = []
    const missing: string[] = []
    const external: string[] = []
    const seen = new Set<string>()
    const visit = (path: string, names: string[], depth: number) => {
      for (const name of names) {
        const t = resolveLocal(path, name, new Set())
        if (t && 'external' in t) { if (depth === 0) external.push(`${name} (${t.external})`); continue }
        const opts = t && 'file' in t ? infos.get(t.file)?.file.analysis.vueOptions?.[t.local] : undefined
        if (!t || !('file' in t) || !opts) { if (depth === 0) missing.push(name); continue }
        const key = `${t.file}#${t.local}`
        if (seen.has(key)) continue
        seen.add(key)
        if (depth === 0) merged.push(name)
        const added: PropInfo[] = []
        for (const p of opts.props) {
          if (out.props.some((q) => q.name === p.name)) continue
          const copy = { ...p }
          // Keep events (@name) at the end of the list
          const firstEvent = out.props.findIndex((q) => q.name.startsWith('@'))
          if (firstEvent < 0) out.props.push(copy)
          else out.props.splice(firstEvent, 0, copy)
          added.push(copy)
        }
        applyValueRefs(t.file, added, opts.propTypeRefs)
        for (const p of added) if (p.values && p.values.length > 1) addVariant({ prop: p.name, values: p.values, source: opts.validator?.includes(p.name) ? 'validator' : 'union-type' })
        for (const n of opts.notes) if (!out.notes.includes(n)) out.notes.push(n)
        if (opts.partial && out.status === 'analyzed') out.status = 'partial'
        if (opts.mixins?.length && depth < 4) visit(t.file, opts.mixins, depth + 1)
      }
    }
    visit(comp.file.path, comp.a.mixins ?? [], 0)
    if (merged.length) out.notes.push(`Includes props from ${merged.length === 1 ? 'the mixin' : 'mixins'} ${merged.join(', ')}`)
    if (missing.length) {
      out.notes.push(`${missing.length === 1 ? 'Mixin' : 'Mixins'} ${missing.join(', ')} could not be resolved to an options object in the scanned code; ${missing.length === 1 ? 'its' : 'their'} props are not listed`)
      if (out.status === 'analyzed') out.status = 'partial'
    }
    if (external.length) {
      out.notes.push(`${external.length === 1 ? 'Mixin' : 'Mixins'} ${external.join(', ')} ${external.length === 1 ? 'comes' : 'come'} from a package and ${external.length === 1 ? 'is' : 'are'} not read; ${external.length === 1 ? 'its' : 'their'} props are not listed`)
      if (out.status === 'analyzed') out.status = 'partial'
    }
  }

  // ── Props and variants that live in other files; style files ─────────────────
  const sheets: Sheet[] = []
  for (const f of files) if (!f.isTest && (f.analysis.classRules || f.analysis.customProps)) sheets.push({ path: f.path, rules: f.analysis.classRules, vars: f.analysis.customProps, bare: f.analysis.classRulesBare })
  const sheetByPath = new Map(sheets.map((s) => [s.path, s]))
  const UTILITY_DEPS = ['tailwindcss', '@tailwindcss/vite', '@tailwindcss/postcss', 'unocss', '@unocss/vite', 'windicss', 'twind']
  const styleIndex = new StyleIndex(sheets, !resolver.hasPackageJson || UTILITY_DEPS.some((d) => resolver.declaredDeps.has(d)))
  for (const comp of comps) {
    if (comp.test) continue
    const info = infos.get(comp.file.path)!
    const out = comp.out
    const addVariant = (v: VariantInfo) => { if (!out.variants.some((x) => x.prop === v.prop)) out.variants.push(v) }
    const applyValueRefs = (path: string, props: PropInfo[], refs: Record<string, string> | undefined) => {
      for (const [prop, typeName] of Object.entries(refs ?? {})) {
        const t = resolveLocal(path, typeName, new Set())
        const values = t && 'file' in t ? infos.get(t.file)?.file.analysis.typeValues[t.local] : undefined
        const target = props.find((p) => p.name === prop)
        if (values && target && values.values.length > 1) {
          target.values = values.values
          addVariant({ prop, values: values.values, source: values.kind === 'enum' ? 'enum' : 'union-type' })
        }
      }
    }
    applyValueRefs(comp.file.path, out.props, comp.a.propTypeRefs)
    for (const ref of comp.a.propsRefs ?? []) {
      const t = resolveLocal(comp.file.path, ref, new Set())
      const source = info.imports.get(ref)?.source
      if (t && 'external' in t) {
        out.status = out.status === 'analyzed' ? 'partial' : out.status
        out.notes.push(`Props type ${ref} comes from the package ${t.external} and is not listed`)
        continue
      }
      const entry = t && 'file' in t ? infos.get(t.file)?.file.analysis.propTypes[t.local] : undefined
      if (!entry || !t || !('file' in t)) {
        out.status = out.status === 'analyzed' ? 'partial' : out.status
        out.notes.push(`Props type ${ref}${source ? ` (imported from ${source})` : ''} could not be resolved; the props listed may be incomplete`)
        continue
      }
      const added: PropInfo[] = []
      for (const p of entry.props) {
        const existing = out.props.find((q) => q.name === p.name)
        if (!existing) { const copy = { ...p }; out.props.push(copy); added.push(copy) }
        else if (existing.type === undefined) { existing.type = p.type; existing.required = p.required; if (p.values) existing.values = p.values; if (p.description) existing.description = p.description; added.push(existing) }
      }
      applyValueRefs(t.file, added, entry.propTypeRefs)
      for (const p of added) if (p.values && p.values.length > 1) addVariant({ prop: p.name, values: p.values, source: 'union-type' })
      for (const note of entry.notes) if (!out.notes.includes(note)) out.notes.push(note)
      if (entry.partial && out.status === 'analyzed') out.status = 'partial'
    }
    if (comp.a.mixins?.length) mergeMixins(comp, addVariant, applyValueRefs)
    for (const spec of comp.file.analysis.styleImports) {
      const r = resolver.resolve(comp.file.path, spec)
      const path = r.kind === 'file' ? r.path : spec.startsWith('.') ? joinPath(dirname(comp.file.path), spec) : spec
      if (!out.styleFiles.includes(path)) out.styleFiles.push(path)
      if (r.kind === 'file') out.tokenRefs = mergeRefs(out.tokenRefs, infos.get(r.path)?.file.analysis.tokens ?? [])
    }
    const bindings = comp.file.analysis.styleBindings ?? {}
    const moduleSheets: Record<string, Sheet> = {}
    const moduleSources = new Set(Object.values(bindings))
    for (const [binding, spec] of Object.entries(bindings)) {
      const r = resolver.resolve(comp.file.path, spec)
      if (r.kind === 'file') moduleSheets[binding] = sheetByPath.get(r.path) ?? { path: r.path }
    }
    const imported: Sheet[] = []
    for (const spec of comp.file.analysis.styleImports) {
      if (moduleSources.has(spec)) continue
      const r = resolver.resolve(comp.file.path, spec)
      const sheet = r.kind === 'file' ? sheetByPath.get(r.path) : undefined
      if (sheet) imported.push(sheet)
    }
    const style = resolveStyle(withPropClasses(comp.a.style, out.props), comp.file.path, imported, moduleSheets, styleIndex)
    if (style) out.style = style
    if (comp.a.semantics?.length) out.semantics = [...comp.a.semantics]
    if (comp.a.deprecated) out.deprecated = comp.a.deprecated
    out.dependencies = [...comp.deps].sort()
    out.usages.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line || a.column - b.column))
    out.usageCount = out.usages.length
    out.modules = [...comp.moduleCounts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([m]) => m)
  }

  const product = comps.filter((c) => !c.test)
  product.sort((a, b) => (a.out.file < b.out.file ? -1 : a.out.file > b.out.file ? 1 : a.out.line - b.out.line))

  // ── Modules and routes ───────────────────────────────────────────────────────
  const modules = new Map<string, ModuleInfo & { fallback?: boolean }>()
  const moduleFor = (ref: ModuleRef) => {
    let m = modules.get(ref.id)
    if (!m) { m = { id: ref.id, name: ref.name, path: ref.path, kind: ref.kind, files: 0, components: [], uses: [], routes: [], fallback: ref.fallback }; modules.set(ref.id, m) }
    return m
  }
  const inNextRoot = (path: string): string | undefined => resolver.nextRoots.find((r) => r === '' || path.startsWith(r + '/'))
  for (const info of infos.values()) {
    if (info.file.isTest) continue
    const m = moduleFor(info.module)
    m.files++
    for (const route of info.file.analysis.routes) {
      const target = route.target ? compOf(resolveUse(info.file.path, route.target.root, route.target.members)) : undefined
      const owner = target && !target.test ? moduleFor(infos.get(target.file.path)!.module) : m
      if (!owner.routes.includes(route.path)) owner.routes.push(route.path)
    }
    const fsRoute = fileSystemRoute(info.file.path, inNextRoot(info.file.path))
    if (fsRoute !== undefined && info.file.analysis.components.length && !m.routes.includes(fsRoute)) m.routes.push(fsRoute)
  }
  for (const comp of product) moduleFor(infos.get(comp.file.path)!.module).components.push(comp.out.id)
  for (const m of modules.values()) {
    m.uses = [...(moduleUses.get(m.id) ?? [])].sort()
    m.routes.sort()
    if (m.fallback && m.routes.length) m.kind = 'route'
    delete m.fallback
  }
  const kindOrder = { route: 0, feature: 1, shared: 2, root: 3 }
  const moduleList = [...modules.values()].sort((a, b) => kindOrder[a.kind] - kindOrder[b.kind] || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))

  // ── Duplicates ───────────────────────────────────────────────────────────────
  const dupInput: DupInput[] = product.map((c) => {
    const features: string[] = []
    for (const el of Object.keys(c.out.elements)) features.push(`el:${el}`)
    for (const p of c.out.props) features.push(`prop:${p.name}`)
    for (const u of c.a.jsx) { const f = `dep:${u.tag}`; if (!features.includes(f)) features.push(f) }
    const conventional = NEXT_APP_FILES.test(stemOf(c.out.file)) && /(^|\/)app\//.test(c.out.file)
    return { id: c.out.id, name: c.out.name, file: c.out.file, fingerprint: c.out.fingerprint, jsxCount: c.a.jsxCount, features, conventionalName: conventional }
  })
  const dup = findDuplicates(dupInput)
  warnings.push(...dup.warnings)

  // ── Unused ───────────────────────────────────────────────────────────────────
  const entryExported = new Map<Comp, string>()
  const enumerate = (path: string, seen: Set<string>): string[] => {
    if (seen.has(path)) return []
    seen.add(path)
    const info = infos.get(path)
    if (!info) return []
    const names = [...info.exportMap.keys()]
    for (const star of info.stars) {
      const r = resolver.resolve(path, star)
      if (r.kind === 'file') for (const nm of enumerate(r.path, seen)) if (nm !== 'default') names.push(nm)
    }
    return names
  }
  for (const info of infos.values()) {
    const path = info.file.path
    if (info.file.isTest || !/^index\.(ts|tsx|js|jsx|mjs|mts)$/.test(basename(path))) continue
    const dir = dirname(path)
    const parent = dir.endsWith('/src') ? dir.slice(0, -4) : dir === 'src' ? '' : dir
    const isRoot = dir === '' || dir === 'src' || dir.endsWith('/src') || resolver.packageDirs.has(dir) || /^(packages|libs)\/[^/]+$/.test(parent)
    if (!isRoot) continue
    // An index that renders (an app bootstrap) is an entry point, not a barrel
    if (!info.exportMap.size && !info.stars.length) continue
    for (const name of enumerate(path, new Set())) {
      const c = compOf(resolveExport(path, name, new Set()))
      if (c && !entryExported.has(c)) entryExported.set(c, path)
    }
  }
  // A Next.js route file often only re-exports its page (`export { DashboardPage as default } from '…'`).
  // The framework still renders that component, so it is an entry, not dead code.
  const routeRendered = new Map<Comp, string>()
  for (const info of infos.values()) {
    const path = info.file.path
    if (info.file.isTest) continue
    const root = inNextRoot(path)
    if (root === undefined) continue
    const rel = root ? path.slice(root.length + 1) : path
    const isRouteFile = /^(src\/)?pages\//.test(rel) || (/(^|\/)app\//.test(path) && NEXT_APP_FILES.test(stemOf(path)))
    if (!isRouteFile || !info.exportMap.has('default')) continue
    const c = compOf(resolveExport(path, 'default', new Set()))
    if (c && c.out.file !== path && !routeRendered.has(c)) routeRendered.set(c, path)
  }
  const unused: UnusedComponent[] = []
  for (const c of product) {
    if (c.out.usageCount > 0) continue
    const path = c.out.file
    const stem = stemOf(path)
    const nextRoot = inNextRoot(path)
    const rel = nextRoot === undefined ? undefined : nextRoot ? path.slice(nextRoot.length + 1) : path
    const isDefault = infos.get(path)!.exportMap.get('default')?.local !== undefined && compOf(resolveExport(path, 'default', new Set())) === c
    let entry: string | undefined
    if (/(^|\/)app\//.test(path) && NEXT_APP_FILES.test(stem) && isDefault) entry = `Looks like a Next.js app router file (${basename(path)}); the framework renders it`
    else if (rel !== undefined && /^(src\/)?pages\//.test(rel) && isDefault) entry = 'Next.js page; the framework renders it by file path'
    else if (c.out.name === 'App' || (ENTRY_STEMS.test(stem) && infos.get(path)!.module.kind === 'root' && isDefault)) entry = 'Application entry component; mounted by the app bootstrap or the framework'
    const viaRoute = routeRendered.get(c)
    if (!entry && viaRoute) entry = `Re-exported as the default export of the Next.js route file ${viaRoute}; the framework renders it`
    const barrel = entryExported.get(c)
    const unresolved = unresolvedNames.get(c.out.name) ?? (c.out.exportName && c.out.exportName !== 'default' ? unresolvedNames.get(c.out.exportName) : undefined)
    let item: UnusedComponent
    if (entry) item = { id: c.out.id, confidence: 'low', reason: entry }
    else if (barrel) item = { id: c.out.id, confidence: 'low', reason: `Exported from the entry barrel ${barrel}; it may be used outside the scanned code` }
    else if (c.valueRefs > 0) item = { id: c.out.id, confidence: 'medium', reason: `Never rendered as JSX, but referenced as a value in ${c.valueRefs} file${c.valueRefs === 1 ? '' : 's'} (passed as a prop, stored in a map or configuration)` }
    else if (c.dynamic) item = { id: c.out.id, confidence: 'medium', reason: 'Its file is loaded with a dynamic import(), so it may be rendered in a way the scan cannot follow' }
    else if (c.testUses > 0) item = { id: c.out.id, confidence: 'medium', reason: `Only used in tests or stories (${c.testUses} reference${c.testUses === 1 ? '' : 's'}); no product code renders it` }
    else if (unresolved) item = { id: c.out.id, confidence: 'medium', reason: `An import of ${c.out.name} from "${unresolved}" could not be resolved to a file; it may refer to this component` }
    else if (!c.out.exported) item = { id: c.out.id, confidence: 'high', reason: 'Not exported and never rendered in its own file' }
    else if (c.importers.size === 0) item = { id: c.out.id, confidence: 'high', reason: 'Exported but never imported or rendered in the scanned code' }
    else item = { id: c.out.id, confidence: 'high', reason: `Imported in ${c.importers.size} file${c.importers.size === 1 ? '' : 's'} but never rendered or referenced` }
    unused.push(item)
  }

  // ── Accessibility findings ───────────────────────────────────────────────────
  const a11y: CodeA11yFinding[] = []
  for (const info of infos.values()) {
    if (info.file.isTest) continue
    const a = info.file.analysis
    for (const f of a.a11y) {
      const comp = f.comp !== undefined ? info.locals.get(a.components[f.comp]?.name) : undefined
      a11y.push({
        id: `${f.rule}:${info.file.path}:${f.line}:${f.column}`, rule: f.rule, wcag: f.wcag, severity: f.severity,
        file: info.file.path, line: f.line, column: f.column, ...(comp ? { component: comp.out.id } : {}),
        message: f.message, suggestion: f.suggestion, snippet: f.snippet,
      })
    }
  }
  const sev = { fail: 0, warn: 1, manual: 2 }
  a11y.sort((x, y) => sev[x.severity] - sev[y.severity] || (x.file < y.file ? -1 : x.file > y.file ? 1 : x.line - y.line || x.column - y.column))

  if (unresolvedSources.size) {
    const sample = [...unresolvedSources].slice(0, 5).map((s) => `"${s}"`).join(', ')
    warnings.push(`${unresolvedSources.size} import source${unresolvedSources.size === 1 ? '' : 's'} could not be matched to a scanned file or a declared dependency (${sample}${unresolvedSources.size > 5 ? ', …' : ''}); usages through them are not counted.`)
  }
  if (resolver.conventionHits) {
    warnings.push('Some imports were resolved by convention ("@/…", bare project paths mapped to the source folder, or "@name/…" mapped to a folder called name) because no tsconfig/jsconfig paths entry matched them.')
  }
  return { components: product.map((c) => c.out), modules: moduleList, duplicates: dup.groups, unused, a11y, warnings, tokens: tokensOf(files), packages: packagesOf(configs) }
}

/** Next.js file-system routes, only inside a detected Next.js app */
function fileSystemRoute(path: string, nextRoot: string | undefined): string | undefined {
  if (nextRoot === undefined) return undefined
  const rel = (nextRoot ? path.slice(nextRoot.length + 1) : path).replace(/^src\//, '')
  const app = /^app\/(?:(.*)\/)?page\.(tsx|jsx|js|ts)$/.exec(rel)
  if (app) {
    const segs = (app[1] ?? '').split('/').filter((s) => s && !/^\(.*\)$/.test(s) && !s.startsWith('@'))
    return '/' + segs.join('/')
  }
  const pages = /^pages\/(.*)\.(tsx|jsx|js|ts)$/.exec(rel)
  if (pages) {
    if (/^(_app|_document|_error|404|500)$/.test(pages[1]) || pages[1].startsWith('api/')) return undefined
    const p = pages[1].replace(/(^|\/)index$/, '')
    return '/' + p
  }
  return undefined
}

/**
 * Classes a component gets from its own props: `:class="[className]"` with `className` defaulting to
 * `'siq-btn'` renders `siq-btn`. Mixin props count, as they are merged by now.
 */
function withPropClasses(facts: StyleFacts | undefined, props: PropInfo[]): StyleFacts | undefined {
  if (!facts?.classProps?.length) return facts
  const defaults = (names: string[] | undefined) => (names ?? []).flatMap((n) => {
    const d = props.find((p) => p.name === n)?.defaultValue?.trim()
    const m = d ? /^(['"`])([\w\s-]*)\1$/.exec(d) : null
    return m ? m[2].split(/\s+/).filter(Boolean) : []
  })
  const all = defaults(facts.classProps)
  if (!all.length) return facts
  const root = defaults(facts.rootClassProps)
  const near = defaults(facts.nearClassProps)
  return {
    ...facts,
    classes: [...new Set([...facts.classes, ...all])],
    ...(facts.rootClasses ? { rootClasses: [...new Set([...facts.rootClasses, ...root])] } : {}),
    ...(near.length ? { nearClasses: [...new Set([...(facts.nearClasses ?? []), ...near])] } : {}),
  }
}
