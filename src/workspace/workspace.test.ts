import { beforeEach, describe, expect, it, vi } from 'vitest'

/** In-memory localStorage with an optional character budget, installed before the modules under test load */
function installStorage(limit = Infinity) {
  const data = new Map<string, string>()
  const storage = {
    get length() { return data.size },
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      const used = [...data].reduce((n, [key, val]) => n + (key === k ? 0 : key.length + val.length), 0)
      if (used + k.length + v.length > limit) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e }
      data.set(k, v)
    },
    removeItem: (k: string) => { data.delete(k) },
    clear: () => data.clear(),
  }
  vi.stubGlobal('localStorage', storage)
  return { data, storage }
}

async function load() {
  vi.resetModules()
  const storage = await import('./storage')
  const prefs = await import('./prefs')
  const activity = await import('./activity')
  const backup = await import('./backup')
  const projects = await import('./projects')
  const generator = await import('../engine/generator')
  const exportConfig = await import('../engine/exportConfig')
  return { storage, prefs, activity, backup, projects, generator, exportConfig }
}

beforeEach(() => { vi.unstubAllGlobals() })

describe('guarded storage', () => {
  it('reports quota failures instead of throwing', async () => {
    installStorage(40)
    const { storage } = await load()
    expect(storage.writeText('dsg.a', 'short').ok).toBe(true)
    const res = storage.writeText('dsg.b', 'x'.repeat(200))
    expect(res).toMatchObject({ ok: false, reason: 'quota' })
    expect(storage.readText('dsg.a')).toBe('short')
  })

  it('reports an unavailable store and reads fall back', async () => {
    vi.stubGlobal('localStorage', undefined)
    const { storage } = await load()
    expect(storage.writeText('dsg.a', '1')).toMatchObject({ ok: false, reason: 'unavailable' })
    expect(storage.readJson('dsg.a', 'fallback')).toBe('fallback')
  })

  it('lists only the keys the app owns, with sizes', async () => {
    const { data } = installStorage()
    data.set('dsg.systems.v1', '[]')
    data.set('other.app', 'x')
    const { storage } = await load()
    expect(storage.storageUsage()).toEqual([{ key: 'dsg.systems.v1', bytes: ('dsg.systems.v1'.length + 2) * 2 }])
  })

  it('stamps new installs without a pre-upgrade copy', async () => {
    const { data } = installStorage()
    const { storage } = await load()
    expect(storage.ensureSchema('dsg.systems.v1')).toMatchObject({ upgraded: false, newer: false })
    expect(data.get(storage.SCHEMA_KEY)).toBe(String(storage.SCHEMA_VERSION))
    expect(data.has(storage.PRE_UPGRADE_KEY)).toBe(false)
  })

  it('copies version 1 data aside before stamping it as upgraded', async () => {
    const { data } = installStorage()
    data.set('dsg.systems.v1', '[{"id":"a"}]')
    const { storage } = await load()
    expect(storage.ensureSchema('dsg.systems.v1')).toMatchObject({ from: 1, upgraded: true })
    expect(JSON.parse(data.get(storage.PRE_UPGRADE_KEY)!)).toMatchObject({ schema: 1, systems: '[{"id":"a"}]' })
    // A second load is a no-op
    expect(storage.ensureSchema('dsg.systems.v1')).toMatchObject({ upgraded: false })
  })

  it('flags data from a newer version without rewriting the stamp', async () => {
    const { data } = installStorage()
    data.set('dsg.schema', '99')
    data.set('dsg.systems.v1', '[]')
    const { storage } = await load()
    expect(storage.ensureSchema('dsg.systems.v1').newer).toBe(true)
    expect(data.get('dsg.schema')).toBe('99')
    expect(storage.storageHealth.get()?.reason).toBe('newer-schema')
  })

  it('sets unreadable data aside so it is not overwritten', async () => {
    const { data } = installStorage()
    const { storage } = await load()
    storage.setAsideUnreadable('dsg.systems.v1', '{broken')
    expect(JSON.parse(data.get(storage.RECOVERY_KEY)!).raw).toBe('{broken')
    expect(storage.storageHealth.get()?.reason).toBe('corrupt')
    storage.storageHealth.resolveWrites()
    expect(storage.storageHealth.get()?.reason).toBe('corrupt')
  })
})

describe('preferences', () => {
  it('falls back to defaults for missing, mistyped and unknown values', async () => {
    installStorage()
    const { prefs } = await load()
    const p = prefs.normalizePrefs({ general: { landing: 'nowhere', density: 'compact' }, export: { utilityPrefix: 'DS_ 9x-', jsonIndent: 3, utilities: 'yes' }, workspace: { recentCount: 6 }, bogus: true })
    expect(p.general.landing).toBe('home')
    expect(p.general.density).toBe('compact')
    expect(p.export.jsonIndent).toBe(2)
    expect(p.export.utilities).toBe(true)
    expect(p.export.utilityPrefix).toBe('ds9x-')
    expect(p.workspace.recentCount).toBe(6)
  })

  it('keeps a valid app appearance and resolves an explicit choice', async () => {
    installStorage()
    const { prefs } = await load()
    expect(prefs.normalizePrefs({ general: { appearance: 'dim' } }).general.appearance).toBe('system')
    expect(prefs.normalizePrefs({ general: { appearance: 'dark' } }).general.appearance).toBe('dark')
    prefs.prefsStore.update('general', { appearance: 'dark' })
    expect(prefs.resolvedAppearance()).toBe('dark')
    prefs.prefsStore.update('general', { appearance: 'light' })
    expect(prefs.resolvedAppearance()).toBe('light')
    expect(prefs.resolvedAppearance(prefs.normalizePrefs({}))).toBe('light') // system, and no matchMedia here
  })

  it('persists updates and pushes export settings into the engine', async () => {
    const { data } = installStorage()
    const { prefs, exportConfig } = await load()
    expect(prefs.prefsStore.update('designSystem', { tokenCase: 'camel' })).toBe(true)
    expect(prefs.prefsStore.update('export', { utilityPrefix: 'ds-', jsonIndent: 'tab' })).toBe(true)
    expect(exportConfig.exportConfig()).toMatchObject({ jsonKeyCase: 'camel', utilityPrefix: 'ds-', jsonIndent: 'tab' })
    expect(JSON.parse(data.get(prefs.PREFS_KEY)!).designSystem.tokenCase).toBe('camel')
  })

  it('keeps onboarding state when settings are reset', async () => {
    installStorage()
    const { prefs } = await load()
    prefs.prefsStore.update('onboarding', { completedAt: '2026-01-01T00:00:00.000Z' })
    prefs.prefsStore.update('general', { density: 'compact' })
    prefs.prefsStore.reset()
    expect(prefs.prefsStore.get().general.density).toBe('comfortable')
    expect(prefs.prefsStore.get().onboarding.completedAt).toBe('2026-01-01T00:00:00.000Z')
  })
})

describe('activity log', () => {
  it('records events newest first and attributes them to the current project', async () => {
    installStorage()
    const { activity } = await load()
    activity.activityLog.setContext({ systemId: 'ds_1', systemName: 'Acme' })
    activity.logActivity({ kind: 'export', title: 'Exported tokens.css' })
    activity.logActivity({ kind: 'audit', title: 'Audit scored 90 out of 100', systemId: 'ds_2', systemName: 'Other' })
    const list = activity.activityLog.list()
    expect(list.map((e) => e.title)).toEqual(['Audit scored 90 out of 100', 'Exported tokens.css'])
    expect(list[1]).toMatchObject({ systemId: 'ds_1', systemName: 'Acme' })
    expect(list[0]).toMatchObject({ systemId: 'ds_2' })
  })

  it('folds a burst of the same group into one entry with a running count', async () => {
    installStorage()
    const { activity } = await load()
    const input = { kind: 'tokens' as const, title: '', group: 'tokens:local', foldWithin: 60_000, foldTitle: (c: number) => `${c} token changes`, systemId: 'ds_1' }
    activity.logActivity({ ...input, count: 2 })
    activity.logActivity({ ...input, count: 3 })
    activity.logActivity({ ...input, count: 1, systemId: 'ds_2' })
    const list = activity.activityLog.list()
    expect(list).toHaveLength(2)
    expect(list[1]).toMatchObject({ title: '5 token changes', count: 5 })
    expect(list[0]).toMatchObject({ title: '1 token changes', systemId: 'ds_2' })
  })

  it('respects the switch for a kind, caps the list and survives a reload', async () => {
    const { data } = installStorage()
    const { activity } = await load()
    activity.activityLog.setEnabled('export', false)
    expect(activity.logActivity({ kind: 'export', title: 'x' })).toBeNull()
    for (let i = 0; i < activity.MAX_EVENTS + 20; i++) activity.logActivity({ kind: 'project', title: `Created ${i}` })
    expect(activity.activityLog.list()).toHaveLength(activity.MAX_EVENTS)
    activity.activityLog.flush()
    expect(JSON.parse(data.get(activity.ACTIVITY_KEY)!)).toHaveLength(activity.MAX_EVENTS)
    data.set(activity.ACTIVITY_KEY, JSON.stringify([{ id: 'a', at: '2026-01-01T00:00:00.000Z', kind: 'project', title: 'Kept' }, { nope: true }]))
    activity.activityLog.reload()
    expect(activity.activityLog.list().map((e) => e.title)).toEqual(['Kept'])
  })
})

describe('backup and restore', () => {
  it('round-trips every owned key and leaves safety copies out', async () => {
    const { data } = installStorage()
    const { backup, generator, storage } = await load()
    const system = generator.createExampleSystem()
    data.set('dsg.systems.v1', JSON.stringify([system]))
    data.set('dsg.prefs.v1', '{"general":{"density":"compact"}}')
    data.set(storage.PRE_UPGRADE_KEY, 'old')
    data.set('unrelated', 'x')
    const file = backup.createBackup()
    expect(Object.keys(file.data).sort()).toEqual(['dsg.prefs.v1', 'dsg.systems.v1'])
    const parsed = backup.parseBackup(JSON.stringify(file))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.summary.projects).toEqual([{ id: system.id, name: system.name, archived: false }])

    data.set('dsg.systems.v1', '[]')
    data.set('dsg.activity.v1', '[1]')
    expect(backup.restoreBackup(parsed.file)).toEqual({ ok: true })
    expect(JSON.parse(data.get('dsg.systems.v1')!)[0].id).toBe(system.id)
    expect(data.has('dsg.activity.v1')).toBe(false)
    expect(data.get('unrelated')).toBe('x')
    expect(data.get(storage.PRE_UPGRADE_KEY)).toBe('old')
    expect(storage.persistence.suspended).toBe(true)
  })

  it('rejects files that are not backups, are from a newer app, or hold no systems', async () => {
    installStorage()
    const { backup } = await load()
    expect(backup.parseBackup('{nope')).toMatchObject({ ok: false })
    expect(backup.parseBackup('[]')).toMatchObject({ ok: false })
    const single = backup.parseBackup(JSON.stringify({ $format: 'dsg-system', system: {} }))
    expect(single.ok === false && single.error).toMatch(/single design system/)
    expect(backup.parseBackup(JSON.stringify({ $format: 'dsg-backup', $formatVersion: 9, data: {} }))).toMatchObject({ ok: false })
    expect(backup.parseBackup(JSON.stringify({ $format: 'dsg-backup', $formatVersion: 1, schema: 99, data: {} }))).toMatchObject({ ok: false })
    expect(backup.parseBackup(JSON.stringify({ $format: 'dsg-backup', $formatVersion: 1, schema: 2, data: { 'dsg.systems.v1': '[]' } }))).toMatchObject({ ok: false })
  })

  it('drops foreign keys and damaged sections with a warning', async () => {
    installStorage()
    const { backup, generator } = await load()
    const system = generator.createExampleSystem()
    const parsed = backup.parseBackup(JSON.stringify({ $format: 'dsg-backup', $formatVersion: 1, schema: 2, exportedAt: 'now', data: { 'dsg.systems.v1': JSON.stringify([system, { id: 'broken' }]), 'dsg.versions.v1': '{not json', 'evil.key': 'x', 'dsg.num': 5 } }))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(Object.keys(parsed.file.data)).toEqual(['dsg.systems.v1'])
    expect(parsed.summary.projects).toHaveLength(1)
    expect(parsed.warnings).toHaveLength(4)
  })

  it('puts the previous data back when the restore runs out of room', async () => {
    const { data } = installStorage(400)
    const { backup, storage } = await load()
    data.set('dsg.systems.v1', '[{"mine":1}]')
    data.set('dsg.prefs.v1', '{}')
    const file = { $format: 'dsg-backup' as const, $formatVersion: 1, app: 'x', schema: 2, exportedAt: '', data: { 'dsg.prefs.v1': '{"a":1}', 'dsg.systems.v1': 'y'.repeat(1000) } }
    expect(backup.restoreBackup(file)).toMatchObject({ ok: false, reason: 'quota' })
    expect(data.get('dsg.systems.v1')).toBe('[{"mine":1}]')
    expect(data.get('dsg.prefs.v1')).toBe('{}')
    expect(storage.persistence.suspended).toBe(false)
  })
})

describe('project list', () => {
  it('filters by scope, status and text, and sorts with favourites first', async () => {
    installStorage()
    const { projects, generator } = await load()
    const make = (name: string, meta: object, updatedAt: string) => ({ ...generator.createBlankSystem(name), id: name, updatedAt, createdAt: updatedAt, meta })
    const a = make('Alpha', { status: 'published' }, '2026-01-03T00:00:00.000Z')
    const b = make('Beta', { favorite: true }, '2026-01-01T00:00:00.000Z')
    const c = make('Gamma', { archivedAt: '2026-01-02T00:00:00.000Z' }, '2026-01-02T00:00:00.000Z')
    const all = [a, b, c]
    expect(projects.filterProjects(all, { query: '', scope: 'open', status: 'any' }).map((s) => s.name)).toEqual(['Alpha', 'Beta'])
    expect(projects.filterProjects(all, { query: '', scope: 'archived', status: 'published' }).map((s) => s.name)).toEqual(['Gamma'])
    expect(projects.filterProjects(all, { query: '', scope: 'favorites', status: 'any' }).map((s) => s.name)).toEqual(['Beta'])
    expect(projects.filterProjects(all, { query: 'alp', scope: 'open', status: 'published' }).map((s) => s.name)).toEqual(['Alpha'])
    expect(projects.filterProjects(all, { query: '', scope: 'open', status: 'draft' }).map((s) => s.name)).toEqual(['Beta'])
    expect(projects.sortProjects([a, b], 'modified').map((s) => s.name)).toEqual(['Beta', 'Alpha'])
    expect(projects.sortProjects([a, { ...b, meta: {} }], 'modified').map((s) => s.name)).toEqual(['Alpha', 'Beta'])
    expect(projects.projectStatus(c).id).toBe('archived')
    expect(projects.projectStatus(a).label).toBe('Published')
    expect(projects.tokenCount(a)).toBeGreaterThan(100)
    expect(projects.isSemver('1.2.3')).toBe(true)
    expect(projects.isSemver('1.2')).toBe(false)
  })
})

describe('export settings', () => {
  it('leave output unchanged by default and apply naming, prefix and indent when set', async () => {
    installStorage()
    const { generator, exportConfig } = await load()
    const exporters = await import('../engine/exporters')
    const ds = generator.createExampleSystem()
    const before = exporters.exportJson(ds)
    expect(before).toContain('"on-primary"')
    expect(exporters.exportCss(ds)).toContain('.text-h1 {')

    exportConfig.setExportConfig({ jsonKeyCase: 'camel', jsonIndent: 4, utilityPrefix: 'ds-', filePrefix: false })
    const camel = exporters.exportJson(ds)
    expect(camel).toContain('"onPrimary"')
    expect(camel).not.toContain('"on-primary"')
    expect(camel).toMatch(/\n {4}"/)
    const check = exporters.validateTokensJson(camel)
    expect(check.problems).toEqual([])
    expect(check.tokenCount).toBe(exporters.validateTokensJson(before).tokenCount)
    // Every alias still points at a token that exists under the new naming
    const parsed = JSON.parse(camel) as Record<string, unknown>
    const has = (path: string) => path.split('.').reduce<unknown>((n, k) => (n && typeof n === 'object' ? (n as Record<string, unknown>)[k] : undefined), parsed) !== undefined
    const aliases = [...camel.matchAll(/"\{([^}]+)\}"/g)].map((m) => m[1])
    expect(aliases.length).toBeGreaterThan(20)
    expect(aliases.filter((a) => !has(a))).toEqual([])
    const app = JSON.parse(exporters.exportAppJson(ds)) as { tokens: { name: string; references: string[] }[] }
    const names = new Set(app.tokens.map((t) => t.name))
    expect(app.tokens.flatMap((t) => t.references).filter((r) => !names.has(r))).toEqual([])

    expect(exporters.exportCss(ds)).toContain('.ds-text-h1 {')
    expect(exporters.validateCss(exporters.exportCss(ds)).problems).toEqual([])
    expect(exporters.slugFilename(ds, 'tokens.css')).toBe('tokens.css')
    exportConfig.resetExportConfig()
    expect(exporters.exportJson(ds)).toBe(before)
  })
})

describe('timeline entries for token changes', () => {
  it('separates token edits from theme edits and files imports as imports', async () => {
    installStorage()
    const { generator } = await load()
    const { timelineEntries } = await import('../store/changeTracking')
    const { diffSystems } = await import('../figma')
    const before = generator.createExampleSystem()
    const after = structuredClone(before)
    after.spacing[0] = { ...after.spacing[0], value: after.spacing[0].value + 1 }
    after.themes[1] = { ...after.themes[1], semantic: { ...after.themes[1].semantic, 'text.link': 'primary.200' } }
    const records = diffSystems(before, after, 'local-edit', 'Edited in the app')
    const local = timelineEntries(after, records, { source: 'local-edit', action: 'Edited in the app' })
    expect(local.map((e) => e.kind)).toEqual(['tokens', 'theme'])
    expect(local[0]).toMatchObject({ count: 1, detail: 'spacing.1', href: '#/tokens?t=spacing.1', systemId: after.id })
    expect(local[0].foldTitle?.(3)).toBe('3 token changes')
    expect(local[1]).toMatchObject({ count: 1, href: '#/themes' })
    expect(local[1].foldTitle?.(1)).toBe('1 theme value change')
    const imported = timelineEntries(after, records, { source: 'import', action: 'Imported tokens.json' })
    expect(imported.map((e) => e.kind)).toEqual(['import', 'import'])
    expect(imported[0].foldTitle?.(2)).toBe('Imported tokens.json: 2 token changes')
    expect(timelineEntries(after, [], { source: 'local-edit', action: '' })).toEqual([])
  })
})

describe('new-system defaults from settings', () => {
  it('feeds typography and density into new inputs and applies the radius and theme overrides', async () => {
    installStorage()
    const { prefs, generator } = await load()
    const defaults = await import('./defaults')
    const tokens = await import('../engine/tokens')
    expect(defaults.defaultInput()).toMatchObject({ typography: 'neutral-sans', density: 'comfortable' })
    const plain = defaults.generateWithDefaults({ ...generator.DEFAULT_INPUT, style: 'modern' })
    expect(plain.radius).toEqual(tokens.generateRadius('modern'))
    expect(plain.activeThemeId).toBe('light')

    prefs.prefsStore.update('designSystem', { typography: 'editorial-serif', density: 'compact', radius: 'playful' })
    prefs.prefsStore.update('general', { defaultTheme: 'dark' })
    expect(defaults.defaultInput()).toMatchObject({ typography: 'editorial-serif', density: 'compact' })
    const tuned = defaults.generateWithDefaults({ ...generator.DEFAULT_INPUT, style: 'modern' })
    expect(tuned.radius).toEqual(tokens.generateRadius('playful'))
    expect(tuned.activeThemeId).toBe('dark')
    // An explicit light preference on the input is not overridden by the setting
    expect(defaults.generateWithDefaults({ ...generator.DEFAULT_INPUT, themePreference: 'light' }).activeThemeId).toBe('light')
    const regenerated = defaults.regenerateWithDefaults(plain, plain.input)
    expect(regenerated.id).toBe(plain.id)
    expect(regenerated.radius).toEqual(tokens.generateRadius('playful'))
    const blank = defaults.blankWithDefaults('Fresh')
    expect(blank).toMatchObject({ name: 'Fresh', activeThemeId: 'dark' })
    expect(blank.input).toMatchObject({ typography: 'editorial-serif', density: 'compact', mode: 'scratch' })
  })

  it('names component files as configured and keeps the index in step', async () => {
    installStorage()
    const { exportConfig } = await load()
    const cg = await import('../component-generator/engine/codeGenerator')
    const { TEMPLATES } = await import('../component-generator/templates')
    const def = TEMPLATES[0].build()
    const pascal = cg.generateCode(def).files.find((f) => f.language === 'tsx')!.filename
    expect(pascal).toMatch(/^[A-Z][A-Za-z0-9]*\.tsx$/)
    exportConfig.setExportConfig({ componentFileCase: 'kebab' })
    expect(cg.generateCode(def).files.find((f) => f.language === 'tsx')!.filename).toBe(`${def.slug}.tsx`)
    expect(cg.generateLibraryIndex([def])).toContain(`from './${def.slug}'`)
    exportConfig.resetExportConfig()
  })
})
