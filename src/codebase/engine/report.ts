/** Comparison between two scans and the inventory exports (JSON, CSV, Markdown) */
import type { ComponentChange, ScanDiff, ScanResult, ScannedComponent } from '../types'

const names = (list: Array<{ name: string }>): string => list.map((x) => x.name).join(', ')

function componentChanges(a: ScannedComponent, b: ScannedComponent): string[] {
  const changes: string[] = []
  if (a.kind !== b.kind) changes.push(`Kind changed from ${a.kind} to ${b.kind}`)
  if (a.exported !== b.exported) changes.push(b.exported ? 'Now exported' : 'No longer exported')
  else if (a.exportName !== b.exportName) changes.push(`Export name changed from ${a.exportName ?? 'none'} to ${b.exportName ?? 'none'}`)
  if (a.module !== b.module) changes.push(`Moved from module ${a.module} to ${b.module}`)
  const before = new Map(a.props.map((p) => [p.name, p]))
  const after = new Map(b.props.map((p) => [p.name, p]))
  const added = b.props.filter((p) => !before.has(p.name))
  const removed = a.props.filter((p) => !after.has(p.name))
  if (added.length) changes.push(`Props added: ${names(added)}`)
  if (removed.length) changes.push(`Props removed: ${names(removed)}`)
  for (const [name, p] of after) {
    const old = before.get(name)
    if (!old) continue
    if ((old.type ?? '') !== (p.type ?? '')) changes.push(`Prop ${name} type changed from ${old.type ?? 'untyped'} to ${p.type ?? 'untyped'}`)
    if (old.required !== p.required) changes.push(`Prop ${name} is now ${p.required ? 'required' : 'optional'}`)
    if ((old.defaultValue ?? '') !== (p.defaultValue ?? '')) changes.push(`Prop ${name} default changed from ${old.defaultValue ?? 'none'} to ${p.defaultValue ?? 'none'}`)
  }
  const variantsBefore = new Map(a.variants.map((v) => [v.prop, v.values.join(' | ')]))
  const variantsAfter = new Map(b.variants.map((v) => [v.prop, v.values.join(' | ')]))
  for (const [prop, values] of variantsAfter) {
    if (!variantsBefore.has(prop)) changes.push(`Variant added: ${prop} (${values})`)
    else if (variantsBefore.get(prop) !== values) changes.push(`Variant ${prop} values changed from ${variantsBefore.get(prop)} to ${values}`)
  }
  for (const prop of variantsBefore.keys()) if (!variantsAfter.has(prop)) changes.push(`Variant removed: ${prop}`)
  const depsAdded = b.dependencies.filter((d) => !a.dependencies.includes(d))
  const depsRemoved = a.dependencies.filter((d) => !b.dependencies.includes(d))
  if (depsAdded.length) changes.push(`Now renders: ${depsAdded.map((d) => d.slice(d.indexOf('#') + 1)).join(', ')}`)
  if (depsRemoved.length) changes.push(`No longer renders: ${depsRemoved.map((d) => d.slice(d.indexOf('#') + 1)).join(', ')}`)
  if (a.fingerprint !== b.fingerprint) changes.push('JSX structure changed')
  if (a.status !== b.status) changes.push(`Analysis status changed from ${a.status} to ${b.status}`)
  return changes
}

export function diffScans(before: ScanResult, after: ScanResult): ScanDiff {
  const old = new Map(before.components.map((c) => [c.id, c]))
  const next = new Map(after.components.map((c) => [c.id, c]))
  const changed: ComponentChange[] = []
  const usageChanges: ScanDiff['usageChanges'] = []
  for (const [id, c] of next) {
    const prev = old.get(id)
    if (!prev) continue
    const changes = componentChanges(prev, c)
    if (changes.length) changed.push({ id, name: c.name, file: c.file, changes })
    if (prev.usageCount !== c.usageCount) usageChanges.push({ id, name: c.name, before: prev.usageCount, after: c.usageCount })
  }
  usageChanges.sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before) || (a.id < b.id ? -1 : 1))
  const oldFiles = new Map(before.files.map((f) => [f.path, f.hash]))
  const nextFiles = new Map(after.files.map((f) => [f.path, f.hash]))
  let filesAdded = 0, filesRemoved = 0, filesChanged = 0
  for (const [path, hash] of nextFiles) {
    if (!oldFiles.has(path)) filesAdded++
    else if (oldFiles.get(path) !== hash) filesChanged++
  }
  for (const path of oldFiles.keys()) if (!nextFiles.has(path)) filesRemoved++
  return {
    from: before.id,
    to: after.id,
    added: after.components.filter((c) => !old.has(c.id)),
    removed: before.components.filter((c) => !next.has(c.id)),
    changed,
    usageChanges,
    filesAdded,
    filesRemoved,
    filesChanged,
  }
}

export function inventoryJson(scan: ScanResult): string {
  return JSON.stringify({
    $format: 'dsg-inventory',
    version: 1,
    scan: { id: scan.id, createdAt: scan.createdAt, source: scan.source, stats: scan.stats },
    components: scan.components,
    modules: scan.modules,
    duplicates: scan.duplicates,
    unused: scan.unused,
  }, null, 2)
}

/** RFC 4180 field: quoted when it contains a comma, quote or line break. Cells that a spreadsheet would run as a formula get a leading apostrophe. */
function csvField(value: string | number | boolean): string {
  let s = String(value)
  if (/^[=+@\t\r]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function inventoryCsv(scan: ScanResult): string {
  const moduleName = new Map(scan.modules.map((m) => [m.id, m.name]))
  const header = ['id', 'name', 'file', 'line', 'kind', 'module', 'exported', 'exportName', 'usageCount', 'usedInModules', 'props', 'requiredProps', 'variants', 'dependencies', 'externalDependencies', 'hooks', 'styleFiles', 'tokenRefs', 'loc', 'status', 'notes']
  const rows = [header.join(',')]
  for (const c of scan.components) {
    rows.push([
      c.id, c.name, c.file, c.line, c.kind, moduleName.get(c.module) ?? c.module, c.exported, c.exportName ?? '', c.usageCount,
      c.modules.map((m) => moduleName.get(m) ?? m).join('; '),
      c.props.map((p) => p.name).join('; '),
      c.props.filter((p) => p.required).map((p) => p.name).join('; '),
      c.variants.map((v) => `${v.prop}: ${v.values.join(' | ')}`).join('; '),
      c.dependencies.map((d) => d.slice(d.indexOf('#') + 1)).join('; '),
      c.externalDependencies.map((d) => `${d.name} (${d.from})`).join('; '),
      c.hooks.join('; '), c.styleFiles.join('; '), c.tokenRefs.length, c.loc, c.status, c.notes.join(' | '),
    ].map(csvField).join(','))
  }
  return rows.join('\r\n') + '\r\n'
}

const cell = (value: string | number): string => String(value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')

export function inventoryMarkdown(scan: ScanResult): string {
  const byId = new Map(scan.components.map((c) => [c.id, c]))
  const moduleName = new Map(scan.modules.map((m) => [m.id, m.name]))
  const label = (id: string): string => { const c = byId.get(id); return c ? `${c.name} (\`${c.file}\`)` : id }
  const s = scan.stats
  const lines: string[] = []
  lines.push(`# Component inventory: ${scan.source.label}`, '')
  lines.push(`Scanned ${scan.createdAt} from ${scan.source.kind} source. Static analysis only; no project code was executed.`, '')
  lines.push('## Summary', '')
  lines.push('| Metric | Value |', '| --- | ---: |')
  lines.push(`| Files analysed | ${s.parsedFiles} of ${s.files} |`, `| Files skipped | ${s.skippedFiles} |`, `| Components | ${s.components} |`, `| Exported components | ${s.exportedComponents} |`)
  lines.push(`| Usages | ${s.usages} |`, `| Modules | ${s.modules} |`, `| Duplicate groups | ${s.duplicateGroups} |`, `| Unused components | ${s.unused} |`, `| Accessibility findings | ${scan.a11y.length} |`, '')
  if (scan.warnings.length) {
    lines.push('### Warnings', '')
    for (const w of scan.warnings) lines.push(`- ${w}`)
    lines.push('')
  }
  lines.push('## Inventory', '')
  lines.push('| Component | File | Kind | Module | Usages | Props | Variants | Status |', '| --- | --- | --- | --- | ---: | ---: | --- | --- |')
  for (const c of scan.components) {
    lines.push(`| ${cell(c.name)} | \`${cell(c.file)}:${c.line}\` | ${c.kind} | ${cell(moduleName.get(c.module) ?? c.module)} | ${c.usageCount} | ${c.props.length} | ${cell(c.variants.map((v) => `${v.prop} (${v.values.join(', ')})`).join('; ') || '–')} | ${c.status} |`)
  }
  lines.push('', '## Module usage map', '')
  if (!scan.modules.length) lines.push('No modules were detected.', '')
  for (const m of scan.modules) {
    lines.push(`### ${m.name} (${m.kind})`, '')
    lines.push(`Path \`${m.path || '.'}\`, ${m.files} file${m.files === 1 ? '' : 's'}, ${m.components.length} component${m.components.length === 1 ? '' : 's'} defined${m.routes.length ? `, routes: ${m.routes.map((r) => `\`${r}\``).join(', ')}` : ''}.`, '')
    if (m.uses.length) {
      lines.push('| Uses | Defined in | Usages in this module |', '| --- | --- | ---: |')
      for (const id of m.uses) {
        const c = byId.get(id)
        if (!c) continue
        lines.push(`| ${cell(c.name)} | ${cell(moduleName.get(c.module) ?? c.module)} | ${c.usages.filter((u) => u.module === m.id).length} |`)
      }
    } else lines.push('Uses no scanned components.')
    lines.push('')
  }
  lines.push('## Duplicates', '')
  if (!scan.duplicates.length) lines.push('No duplicate components were detected.', '')
  for (const d of scan.duplicates) {
    lines.push(`- **${d.reason}** (similarity ${Math.round(d.similarity * 100)}%): ${d.explanation}`)
    for (const id of d.components) lines.push(`  - ${label(id)}`)
  }
  if (scan.duplicates.length) lines.push('')
  lines.push('## Unused components', '')
  if (!scan.unused.length) lines.push('Every component is rendered at least once in the scanned code.', '')
  else {
    lines.push('| Component | File | Confidence | Reason |', '| --- | --- | --- | --- |')
    for (const u of scan.unused) {
      const c = byId.get(u.id)
      lines.push(`| ${cell(c?.name ?? u.id)} | \`${cell(c?.file ?? '')}\` | ${u.confidence} | ${cell(u.reason)} |`)
    }
    lines.push('')
  }
  if (scan.unsupported.length) {
    lines.push('## Not analysed', '')
    for (const u of scan.unsupported) lines.push(`- \`${u.path}\`: ${u.reason}`)
    lines.push('')
  }
  return lines.join('\n')
}
