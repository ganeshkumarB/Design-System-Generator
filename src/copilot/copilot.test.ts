import { beforeAll, describe, expect, it } from 'vitest'
import { analyzeGovernance } from '../governance/analyze'
import { fixtureRules, scanProduct, system } from '../governance/fixture.test-helpers'
import { buildIntelligence } from '../codebase/intelligence'
import type { ScanResult } from '../codebase/types'
import { validateComponent } from '../component-generator/engine/componentValidator'
import { flatten } from '../component-generator/engine/componentComposer'
import { templateById } from '../component-generator/templates'
import type { DesignSystem } from '../types/designSystem'
import { answerCodebaseQuestion } from './codebase'
import { applyModifications, buildComponent, componentChanges, componentTokenDependencies, parseComponentPrompt, parseModification } from './component'
import { respond, suggestedPrompts } from './engine'
import { contextSummary, localProvider, modelProvider, type ModelAdapter } from './provider'
import { buildRecommendations } from './recommend'
import { answerSystemQuestion } from './system'
import { affectedComponents, applyTokenOperation, contrastShifts, diffSystems, parseTokenPrompt, validateOperation } from './tokens'
import type { CopilotContext } from './types'

let ds: DesignSystem
let scan: ScanResult
let ctx: CopilotContext
beforeAll(async () => {
  ds = system()
  scan = await scanProduct()
  const governance = analyzeGovernance({ scan, ds, theme: ds.themes[0], rules: fixtureRules(ds) })
  const intelligence = buildIntelligence(scan, [], ds, ds.themes[0])
  ctx = { ds, theme: ds.themes[0], library: [], scan, governance, intelligence, decisions: {}, mappings: {}, switches: { tokens: true, components: true, codebase: true }, focus: null }
})

describe('prompt to component', () => {
  it('reads the brief example into a structured spec, with the words each field came from', () => {
    const spec = parseComponentPrompt('Create a rounded dropdown with search, multi-select and a clear button.')!
    expect(spec).toMatchObject({ base: 'dropdown', category: 'inputs', shape: 'rounded', features: expect.arrayContaining(['search', 'multi-select', 'clear']), baseCertain: true })
    expect(spec.evidence).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'Component', phrase: 'dropdown' }), expect.objectContaining({ field: 'Shape', phrase: 'rounded' })]))
    expect(spec.unused).toEqual([])
  })

  it('builds an editable, valid dropdown: trigger, hidden panel, search, checkbox options and a clear action', () => {
    const spec = parseComponentPrompt('Create a rounded dropdown with search, multi-select and a clear button.')!
    const { def } = buildComponent(spec, ds)
    const nodes = flatten(def.root)
    const trigger = nodes.find((n) => n.name === 'Trigger')!
    const panel = nodes.find((n) => n.name === 'Panel')!
    expect(panel.hidden).toBe(true)
    expect(trigger.interactions).toEqual([expect.objectContaining({ type: 'open-dropdown', target: panel.id })])
    expect(trigger.style?.base?.radius).toBe('{radius.lg}')
    expect(nodes.filter((n) => n.kind === 'checkbox').length).toBeGreaterThanOrEqual(3)
    expect(nodes.find((n) => n.name === 'Search')?.kind).toBe('input')
    const clear = nodes.find((n) => n.name === 'Clear')!
    expect(clear.interactions?.[0]).toMatchObject({ type: 'set-value', target: nodes.find((n) => n.name === 'Search')!.id })
    expect(validateComponent(def, ds).errors).toBe(0)
    const deps = componentTokenDependencies(def, ds)
    expect(deps.length).toBeGreaterThan(5)
    expect(deps.filter((d) => !d.known)).toEqual([])
  })

  it('maps variants, sizes, states, label and shape onto the template it starts from', () => {
    const spec = parseComponentPrompt('Make a pill button labelled "Save draft" with primary, secondary and danger variants, small, medium and large sizes, and a loading state')!
    expect(spec).toMatchObject({ base: 'button', shape: 'pill', variants: ['primary', 'secondary', 'danger'], sizes: ['sm', 'md', 'lg'], states: ['loading'], label: 'Save draft' })
    const { def, from } = buildComponent(spec, ds)
    expect(from).toMatch(/Rounded \(pill\)/)
    expect(def.variants.map((v) => v.name)).toHaveLength(3)
    expect(def.sizes.map((s) => s.name)).toEqual(['sm', 'md', 'lg'])
    expect(def.states).toContain('loading')
    expect(def.root.content.label).toBe('Save draft')
    expect(validateComponent(def, ds).errors).toBe(0)
  })

  it('starts from the matching template and reports what it could not honour', () => {
    const spec = parseComponentPrompt('Create an elevated card with search')!
    const { def, notes, from } = buildComponent(spec, ds)
    expect(from).toMatch(/Elevated/)
    expect(def.category).toBe('cards')
    expect(notes.some((n) => n.kind === 'limit' && /Search/.test(n.text))).toBe(true)
  })

  it('returns null for text that names no component', () => {
    expect(parseComponentPrompt('Increase spacing throughout the design system')).toBeNull()
  })

  it('lists words it did not use instead of pretending to understand them', () => {
    expect(parseComponentPrompt('Create a holographic button')!.unused).toContain('holographic')
  })
})

describe('changing a saved component', () => {
  it('turns "make it pill shaped and add a danger variant" into a reviewed change on a copy', () => {
    const original = templateById('primary-button')!.build()
    const trimmed = { ...original, variants: original.variants.slice(0, 1), defaultVariantId: original.variants[0].id }
    const mods = parseModification('Make it pill shaped and add a danger variant')
    expect(mods.map((m) => m.kind)).toEqual(['shape', 'add-variant'])
    const { def } = applyModifications(trimmed, mods, ds)
    expect(trimmed.variants).toHaveLength(1)
    expect(def.variants.map((v) => v.name)).toEqual([trimmed.variants[0].name, 'Danger'])
    const rows = componentChanges(trimmed, def)
    expect(rows).toEqual(expect.arrayContaining([expect.objectContaining({ what: 'Variants' }), expect.objectContaining({ after: '{radius.full}' })]))
  })
})

describe('token assistant', () => {
  it('reads the brief examples into operations', () => {
    expect(parseTokenPrompt('Create a neutral color palette', ds)?.op).toEqual({ kind: 'neutral-palette', tint: 'brand' })
    expect(parseTokenPrompt('Increase spacing throughout the design system', ds)?.op).toEqual({ kind: 'scale-spacing', factor: 1.25 })
    expect(parseTokenPrompt('Reduce spacing by 20%', ds)?.op).toEqual({ kind: 'scale-spacing', factor: 0.8 })
    expect(parseTokenPrompt('Create a dark theme', ds)?.op.kind).toBe('dark-theme')
    expect(parseTokenPrompt('Update primary color to #0D9488', ds)?.op).toEqual({ kind: 'set-colour', role: 'primary', hex: '#0d9488', regenerateThemes: false })
    expect(parseTokenPrompt('Change the accent colour to teal', ds)?.op).toMatchObject({ kind: 'set-colour', role: 'secondary' })
    expect(parseTokenPrompt('Generate typography scales with a perfect fourth ratio', ds)?.op).toEqual({ kind: 'type-scale', ratio: 1.333, baseSize: ds.typography.baseSize })
    expect(parseTokenPrompt('Make the corners rounder', ds)?.op).toEqual({ kind: 'scale-radius', factor: 1.25 })
    expect(parseTokenPrompt('Update primary color', ds)).toBeNull()
  })

  it('applies deterministically without touching the input', () => {
    const before = JSON.stringify(ds)
    const after = applyTokenOperation(ds, { kind: 'scale-spacing', factor: 1.5 })
    expect(JSON.stringify(ds)).toBe(before)
    expect(after.spacing.map((s) => s.value)).toEqual(ds.spacing.map((s) => (s.value === 0 ? 0 : Math.max(1, Math.round(s.value * 1.5)))))
    expect(applyTokenOperation(ds, { kind: 'scale-spacing', factor: 1.5 })).toEqual(after)
  })

  it('separates direct changes from dependent ones and finds the components that read them', () => {
    const after = applyTokenOperation(ds, { kind: 'set-colour', role: 'primary', hex: '#0d9488', regenerateThemes: false })
    const rows = diffSystems(ds, after)
    expect(rows.some((r) => r.path === 'color.primary.500' && r.how === 'direct')).toBe(true)
    const dependent = rows.filter((r) => r.how === 'dependent')
    expect(dependent.some((r) => r.path === 'color.interactive.primary')).toBe(true)
    expect(dependent.find((r) => r.path === 'color.interactive.primary')!.via[0]).toMatch(/^color\.primary\./)
    const affected = affectedComponents(rows, [templateById('primary-button')!.build()])
    expect(affected.system.length).toBeGreaterThan(0)
    expect(affected.saved).toHaveLength(1)
  })

  it('adds a dark theme when there is none and reports its contrast', () => {
    const light = { ...ds, themes: ds.themes.filter((t) => t.mode === 'light') }
    const after = applyTokenOperation(light, { kind: 'dark-theme', regenerate: false })
    expect(after.themes.filter((t) => t.mode === 'dark')).toHaveLength(1)
    expect(diffSystems(light, after).some((r) => r.kind === 'added' && r.theme)).toBe(true)
    const shifts = contrastShifts(light, after)
    expect(shifts.counts.after.pass).toBeGreaterThan(shifts.counts.before.pass)
  })

  it('validates edited parameters', () => {
    expect(validateOperation({ kind: 'scale-spacing', factor: 9 })).toMatch(/factor/)
    expect(validateOperation({ kind: 'set-colour', role: 'primary', hex: 'teal', regenerateThemes: false })).toMatch(/hex/)
    expect(validateOperation({ kind: 'type-scale', ratio: 1.25, baseSize: 16 })).toBeNull()
  })
})

describe('codebase assistant', () => {
  it('names the most used button with its file', () => {
    const a = answerCodebaseQuestion('Which button is used most frequently?', { scan, governance: ctx.governance, intelligence: ctx.intelligence, decisions: {} })!
    expect(a.question).toBe('most-used')
    const top = [...scan.components].filter((c) => /button/i.test(c.name)).sort((x, y) => y.usageCount - x.usageCount)[0]
    expect(a.items[0]).toMatchObject({ label: top.name, sources: [{ file: top.file, line: top.line }] })
  })

  it('scopes a question to a module named in it', () => {
    const a = answerCodebaseQuestion('Which button is used in the home page?', { scan, governance: ctx.governance, intelligence: ctx.intelligence, decisions: {} })!
    expect(a.question).toBe('in-module')
    expect(a.items.map((i) => i.label)).toContain('Button')
    expect(a.items.flatMap((i) => i.sources.map((s) => s.file))).toContain('src/pages/Home.tsx')
  })

  it('answers duplicates, hard-coded colours, unmapped, deprecated and where-used from the scan', () => {
    const q = (s: string) => answerCodebaseQuestion(s, { scan, governance: ctx.governance, intelligence: ctx.intelligence, decisions: {} })!
    expect(q('Where are duplicate components?').items.some((i) => /Card/.test(i.label) && /CardCopy/.test(i.label))).toBe(true)
    const hard = q('Which modules use hardcoded colors?')
    expect(hard.items.length).toBeGreaterThan(0)
    expect(hard.items[0].sources.every((s) => scan.files.some((f) => f.path === s.file))).toBe(true)
    const unmapped = q('Which components are not mapped to the design system?')
    expect(unmapped.question).toBe('unmapped')
    expect(unmapped.items.length).toBe(ctx.intelligence!.recommendations.length > 15 ? 15 : ctx.intelligence!.recommendations.length)
    expect(q('Which components are deprecated?').items.map((i) => i.label)).toContain('OldButton')
    const where = q('Where is Button used?')
    expect(where.question).toBe('where-used')
    expect(where.items.map((i) => i.label)).toContain('src/pages/Home.tsx')
  })

  it('cites only files of the module for hard-coded colours', () => {
    const a = answerCodebaseQuestion('Which modules use hardcoded colors?', { scan, governance: ctx.governance, intelligence: ctx.intelligence, decisions: {} })!
    const moduleByName = new Map(scan.modules.map((m) => [m.name, m.id]))
    for (const item of a.items) {
      const id = moduleByName.get(item.label)
      if (!id) continue
      for (const s of item.sources) expect(scan.components.filter((c) => c.file === s.file).some((c) => c.module === id)).toBe(true)
    }
  })

  it('says when a place in the question matches no module, and falls back to file paths', () => {
    const q = (s: string) => answerCodebaseQuestion(s, { scan, governance: ctx.governance, intelligence: ctx.intelligence, decisions: {} })!
    const none = q('Which button is used in the checkout?')
    expect(none.caveats.some((c) => c.includes('Nothing in the scan matched “checkout”'))).toBe(true)
    const byPath = q('Which button is used in the actionbutton?')
    expect(byPath.question).toBe('in-module')
    expect(byPath.title).toContain('files matching “actionbutton”')
    expect(byPath.items.map((i) => i.label)).toContain('ActionButton')
  })

  it('treats an accepted mapping as mapped', () => {
    const first = ctx.intelligence!.recommendations[0]
    const a = answerCodebaseQuestion('Which components are not mapped?', { scan, governance: ctx.governance, intelligence: ctx.intelligence, decisions: { [first.id]: 'accepted' } })!
    expect(a.items.map((i) => i.label)).not.toContain(first.name)
  })
})

describe('system questions', () => {
  it('answers about a token, with the components that read it', () => {
    const a = answerSystemQuestion('Which components use color.interactive.primary?', { ds, theme: ds.themes[0], library: [templateById('primary-button')!.build()], scan: null, governance: null })!
    expect(a.title).toBe('color.interactive.primary')
    expect(a.items.some((i) => /saved component/i.test(i.detail ?? ''))).toBe(true)
  })
  it('answers colour and spacing questions from the system', () => {
    const c = answerSystemQuestion('What is the primary colour?', { ds, theme: ds.themes[0], library: [], scan: null, governance: null })!
    expect(c.summary).toContain(ds.colors.find((f) => f.role === 'primary')!.base)
    expect(answerSystemQuestion('Show the spacing scale', { ds, theme: ds.themes[0], library: [], scan: null, governance: null })!.items).toHaveLength(ds.spacing.length)
  })
})

describe('recommendations', () => {
  it('ranks by priority, explains each one and keeps the source engine\'s evidence', () => {
    const recs = buildRecommendations({ ds, scan, governance: ctx.governance, mappings: {}, intelligence: ctx.intelligence, decisions: {} })
    expect(recs.length).toBeGreaterThan(0)
    for (const r of recs) { expect(r.reasoning.length).toBeGreaterThan(20); expect(r.evidence.length).toBeGreaterThan(0) }
    const order = { high: 0, medium: 1, low: 2 }
    expect(recs.map((r) => order[r.priority])).toEqual([...recs.map((r) => order[r.priority])].sort())
    expect(recs.some((r) => r.source === 'drift')).toBe(true)
  })
  it('offers contrast fixes as an operation when the audit has passing shades', () => {
    const broken = { ...ds, themes: ds.themes.map((t, i) => (i === 0 ? { ...t, semantic: { ...t.semantic, 'text.secondary': 'neutral.300' } } : t)) }
    const rec = buildRecommendations({ ds: broken, scan: null, governance: null, mappings: {}, intelligence: null, decisions: {} }).find((r) => r.id === 'a11y-contrast')!
    expect(rec.operation?.kind).toBe('contrast-fixes')
    const fixed = applyTokenOperation(broken, rec.operation!)
    expect(contrastShifts(broken, fixed).better.length).toBeGreaterThan(0)
  })
  it('does not repeat contrast findings, puts accessibility first and keeps unused cleanup below high', () => {
    const broken = { ...ds, themes: ds.themes.map((t, i) => (i === 0 ? { ...t, semantic: { ...t.semantic, 'text.secondary': 'neutral.300' } } : t)) }
    const recs = buildRecommendations({ ds: broken, scan, governance: ctx.governance, mappings: {}, intelligence: ctx.intelligence, decisions: {} })
    expect(recs.filter((r) => r.source === 'design-audit' && /contrast/i.test(r.title))).toEqual([])
    expect(recs[0].source).toBe('accessibility')
    expect(recs.find((r) => r.id === 'gov-unused')?.priority ?? 'medium').toBe('medium')
    expect(new Set(recs.map((r) => r.title)).size).toBe(recs.length)
  })
})

describe('routing and proposals', () => {
  it('routes each brief example to the right intent and only proposes, never applies', () => {
    const intent = (p: string, c = ctx) => respond(p, c).blocks.find((b) => b.type === 'interpretation')
    const of = (p: string) => { const b = intent(p); return b?.type === 'interpretation' ? b.interpretation.intent : null }
    expect(of('Create a rounded dropdown with search, multi-select and a clear button.')).toBe('create-component')
    expect(of('Create a neutral color palette.')).toBe('token-operation')
    expect(of('Increase spacing throughout the design system.')).toBe('token-operation')
    expect(of('Create a dark theme.')).toBe('token-operation')
    expect(of('Update primary color.')).toBe('clarify')
    expect(of('Generate typography scales.')).toBe('token-operation')
    expect(of('Which dropdown is used in the dashboard?')).toBe('codebase-question')
    expect(of('Which button is used most frequently?')).toBe('codebase-question')
    expect(of('Where are duplicate components?')).toBe('codebase-question')
    expect(of('Which modules use hardcoded colors?')).toBe('codebase-question')
    expect(of('Which components are not mapped to the design system?')).toBe('codebase-question')
    expect(of('What should we fix first?')).toBe('recommendations')
    expect(of('Which components use color.interactive.primary?')).toBe('system-question')
    expect(of('blorp the wibble')).toBe('unknown')
    const before = JSON.stringify(ctx.ds)
    const reply = respond('Increase spacing by 10%', ctx)
    expect(reply.proposals).toEqual([expect.objectContaining({ kind: 'tokens', status: 'pending', op: { kind: 'scale-spacing', factor: 1.1 }, baseUpdatedAt: ctx.ds.updatedAt })])
    expect(JSON.stringify(ctx.ds)).toBe(before)
  })

  it('refuses codebase questions without a scan, and when the codebase context is off', () => {
    const none = respond('Which button is used most frequently?', { ...ctx, scan: null, governance: null, intelligence: null })
    expect(none.blocks.some((b) => b.type === 'notice' && /No codebase scan/.test(b.text))).toBe(true)
    const off = respond('Which button is used most frequently?', { ...ctx, switches: { ...ctx.switches, codebase: false } })
    expect(off.blocks.some((b) => b.type === 'notice' && /Codebase context is off/.test(b.text))).toBe(true)
  })

  it('changes a focused saved component through a proposal, and refuses to change product code', () => {
    const saved = templateById('primary-button')!.build()
    const reply = respond('Make it pill shaped', { ...ctx, library: [saved], focus: { kind: 'saved', id: saved.id } })
    expect(reply.proposals[0]).toMatchObject({ kind: 'modify-component', componentId: saved.id })
    const product = respond('Make it pill shaped', { ...ctx, focus: { kind: 'product', id: scan.components[0].id } })
    expect(product.proposals).toEqual([])
    expect(product.blocks.some((b) => b.type === 'text' && /never edits imported code/.test(b.text))).toBe(true)
  })

  it('suggests prompts that fit the context', () => {
    expect(suggestedPrompts(ctx)).toContain('Which button is used most frequently?')
    expect(suggestedPrompts({ ...ctx, scan: null })).not.toContain('Which button is used most frequently?')
  })
})

describe('providers', () => {
  it('the local provider is rule based', async () => {
    expect(localProvider.kind).toBe('rules')
    const reply = await localProvider.respond({ prompt: 'Create a dark theme', context: ctx })
    expect(reply.proposals).toHaveLength(1)
  })
  it('a model adapter only picks a tool; the local tools still build the proposal', async () => {
    const adapter: ModelAdapter = { id: 'fake', name: 'Fake model', decide: async () => ({ tool: 'token_operation', argument: 'increase spacing by 50%' }) }
    const reply = await modelProvider(adapter).respond({ prompt: 'give me more breathing room', context: ctx })
    expect(reply.blocks[0]).toMatchObject({ type: 'notice', text: expect.stringContaining('token_operation') })
    expect(reply.proposals[0]).toMatchObject({ kind: 'tokens', status: 'pending', op: { kind: 'scale-spacing', factor: 1.5 } })
    const unknown = await modelProvider({ ...adapter, decide: async () => ({ tool: 'rm_rf', argument: '/' }) }).respond({ prompt: 'x', context: ctx })
    expect(unknown.proposals).toEqual([])
  })
  it('sends a model a summary, not source code', () => {
    const s = contextSummary(ctx)
    expect(s).toContain(`${scan.components.length} components`)
    expect(s).not.toContain('export function')
  })
})
