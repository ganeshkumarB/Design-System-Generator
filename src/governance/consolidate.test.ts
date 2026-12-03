import { describe, expect, it } from 'vitest'
import { flattenTokens } from '../engine/resolve'
import { analyzeGovernance } from './analyze'
import {
  buildConsolidation, buildFamilyReport, collectEntries, distance, groupEntries, hueOf, planCsv, planJson, planMarkdown, suggestTarget, systemTargets, targetKey,
  THRESHOLD, type ConsolidationDecisions,
} from './consolidate'
import { file, fixtureRules, scanProduct, system } from './fixture.test-helpers'
import type { HardcodedValue, ProductToken, TokenIntelligence } from './tokens'

const hard = (family: HardcodedValue['family'], value: string, count: number, over: Partial<HardcodedValue> = {}): HardcodedValue => ({
  id: `${family}|${value}`, family, value, example: value, spellings: [value], count, components: [`c:${value}`], files: [`src/${value}.vue`], modules: ['m'], props: ['color'], ...over,
})
const variable = (name: string, value: string, references: number, family: ProductToken['family'] = 'color'): ProductToken => ({
  name, kind: name.startsWith('$') ? 'scss-var' : 'css-var', definitions: [{ name, value, file: 'src/vars.scss', line: 1, kind: 'scss-var', selector: '' }],
  value, resolved: value, family, references, users: [], modules: [],
})
const ti = (hardcoded: HardcodedValue[], product: ProductToken[] = []): TokenIntelligence => ({
  product, system: [], hardcoded, definitionsAvailable: true,
  summary: { productTokens: product.length, undefinedReferences: 0, unusedProductTokens: 0, systemTokensReferenced: 0, tokenisedValues: 0, literalValues: 0, mappable: 0 },
})
const balanced = (over: Partial<ConsolidationDecisions> = {}): ConsolidationDecisions => ({ strictness: 'balanced', separate: [], targets: {}, ...over })

// The product's real error reds (from a scan of a Vue portal), with their use counts
const REDS = [['#dd1c1c', 7], ['#ff4e4e', 5], ['#e42527', 2], ['#f25049', 2], ['#d23131', 1], ['#ef5350', 1], ['#ff6060', 1], ['#bd2363', 2]] as const
const reds = () => ti(REDS.map(([v, n]) => hard('color', v, n)))

describe('value inventory', () => {
  it('counts a value once however it is written or defined, and says when it is defined more than one way', () => {
    const t = ti([hard('color', '#ffffff', 10, { spellings: ['#fff', '#FFFFFF', 'white'], props: ['background-color'] })], [variable('$white', '#fff', 4), variable('--surface-bg', '#ffffff', 3)])
    const [e] = collectEntries(t, 'color')
    expect(e.value).toBe('#ffffff')
    expect(e.uses).toBe(17)
    expect(e.literalUses).toBe(10)
    expect(e.variables.map((v) => v.name)).toEqual(['$white', '--surface-bg'])
    expect(e.spellings).toEqual(['#fff', '#FFFFFF', 'white', '#ffffff'])
    expect(e.roles).toEqual(['background'])
    const r = buildFamilyReport(t, [], 'color')
    expect(r.summary).toMatchObject({ uses: 17, distinct: 1, sameValueManyWays: 1, mergeableGroups: 0, after: 1 })
  })

  it('reads roles from variable names', () => {
    const [e] = collectEntries(ti([], [variable('$color-error-text', '#dd1c1c', 2)]), 'color')
    expect(e.roles).toEqual(expect.arrayContaining(['error', 'text']))
  })

  it('names hue families', () => {
    expect(['#dd1c1c', '#ff8800', '#facc15', '#16a34a', '#0d9488', '#3081f6', '#7c3aed', '#db2777', '#bd2363', '#cccccc'].map(hueOf)).toEqual(['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'pink', 'neutral'])
  })
})

describe('grouping', () => {
  it('turns the product reds into a few groups, each within the limit of its leader', () => {
    const r = buildFamilyReport(reds(), [], 'color', balanced())
    const groups = r.groups.map((g) => g.members.map((m) => m.value))
    expect(groups).toContainEqual(['#dd1c1c', '#e42527', '#d23131'])
    expect(groups).toContainEqual(['#ff4e4e', '#f25049', '#ef5350', '#ff6060'])
    expect(groups).toContainEqual(['#bd2363'])
    for (const g of r.groups) for (const m of g.members) expect(distance('color', g.members[0], m)).toBeLessThanOrEqual(THRESHOLD.balanced.color)
    expect(r.summary).toMatchObject({ distinct: 8, mergeableGroups: 2, valuesInMergeable: 7, after: 3 })
  })

  it('merges less when strict and more when broad', () => {
    const after = (s: ConsolidationDecisions['strictness']) => buildFamilyReport(reds(), [], 'color', balanced({ strictness: s })).summary.after
    expect(after('strict')).toBeGreaterThan(after('balanced'))
    expect(after('broad')).toBeLessThanOrEqual(after('balanced'))
  })

  it('never merges colours of different opacity', () => {
    expect(distance('color', '#dd1c1c', '#dd1c1c/0.5')).toBe(Infinity)
    const r = buildFamilyReport(ti([hard('color', '#dd1c1c', 3), hard('color', '#dd1c1c/0.5', 1)]), [], 'color')
    expect(r.summary.after).toBe(2)
  })

  it('never merges a grey with a pale tint, or tints of different hue, however close they measure', () => {
    // Values from a real product: light greys beside error, info and warning backgrounds
    const t = ti([hard('color', '#eeeeee', 12), hard('color', '#f0f0f0', 7), hard('color', '#f5f5f5', 7), hard('color', '#f2f4f7', 7), hard('color', '#fef2f2', 4), hard('color', '#ffeaea', 2), hard('color', '#e2f7ff', 3), hard('color', '#f0f8ff', 2), hard('color', '#ffebde', 3)])
    expect(distance('color', '#eeeeee', '#fef2f2')).toBe(Infinity)
    expect(distance('color', '#fef2f2', '#e2f7ff')).toBe(Infinity)
    const r = buildFamilyReport(t, [], 'color', balanced())
    const groupOf = (v: string) => r.groups.find((g) => g.members.some((m) => m.value === v))!.members.map((m) => m.value)
    expect(groupOf('#eeeeee')).toEqual(['#eeeeee', '#f0f0f0', '#f2f4f7', '#f5f5f5'])
    expect(groupOf('#fef2f2')).toEqual(['#fef2f2', '#ffeaea'])
    expect(groupOf('#e2f7ff')).toEqual(['#e2f7ff', '#f0f8ff'])
    expect(groupOf('#ffebde')).toEqual(['#ffebde'])
    expect(['#fef2f2', '#e2f7ff', '#ffebde', '#eeeeee'].map(hueOf)).toEqual(['red', 'blue', 'orange', 'neutral'])
  })

  it('keeps a value apart when the person says so, and the rest regroup without it', () => {
    const r = buildFamilyReport(reds(), [], 'color', balanced({ separate: ['color|#e42527'] }))
    expect(r.groups.find((g) => g.members.some((m) => m.value === '#e42527'))!.members).toHaveLength(1)
    expect(r.groups.find((g) => g.id === 'color|#dd1c1c')!.members.map((m) => m.value)).toEqual(['#dd1c1c', '#d23131'])
  })

  it('groups fractional font sizes with their neighbour, keeps whole steps apart unless broad, and is the same for every run', () => {
    const t = ti([hard('font-size', '13px', 20), hard('font-size', '13.5px', 3), hard('font-size', '12px', 9), hard('font-size', '14px', 30), hard('font-size', '15px', 2)])
    const r = buildFamilyReport(t, [], 'font-size', balanced())
    expect(r.groups.map((g) => g.members.map((m) => m.value))).toEqual([['14px', '13.5px'], ['13px'], ['12px'], ['15px']])
    expect(buildFamilyReport(t, [], 'font-size', balanced({ strictness: 'broad' })).groups.map((g) => g.members.map((m) => m.value))).toEqual([['14px', '13px', '13.5px', '15px'], ['12px']])
    expect(JSON.stringify(buildFamilyReport(t, [], 'font-size', balanced()))).toEqual(JSON.stringify(r))
  })

  it('does not merge different font families', () => {
    const t = ti([hard('font-family', 'lato', 5), hard('font-family', 'roboto', 2)])
    expect(groupEntries(collectEntries(t, 'font-family'), 'font-family', 'broad')).toHaveLength(2)
  })
})

describe('targets', () => {
  const ds = system()
  const flat = flattenTokens(ds, ds.themes[0])

  it('prefers a design token with the same value, then a close one, then the product variable, then the most used value', () => {
    const sys = systemTargets(flat, 'color')
    const exact = sys[0]
    const withExact = collectEntries(ti([hard('color', exact.norm, 1), hard('color', '#123456', 50)]), 'color')
    expect(suggestTarget('color', withExact, sys, 'broad').target).toMatchObject({ kind: 'system', match: 'exact', token: exact.token })

    const lone = collectEntries(ti([hard('color', '#123456', 5)], [variable('$navy', '#123456', 9)]), 'color')
    expect(suggestTarget('color', lone, [], 'balanced').target).toEqual({ kind: 'variable', name: '$navy', value: '#123456' })
    expect(suggestTarget('color', collectEntries(ti([hard('color', '#123456', 5)]), 'color'), [], 'balanced').target).toEqual({ kind: 'value', value: '#123456' })
  })

  it('lists semantic tokens before primitives, at most three per value', () => {
    const sys = systemTargets(flat, 'color')
    const perValue = new Map<string, number>()
    for (const s of sys) perValue.set(s.norm, (perValue.get(s.norm) ?? 0) + 1)
    expect(Math.max(...perValue.values())).toBeLessThanOrEqual(3)
    expect(sys[0].token.startsWith('color.')).toBe(true)
    expect(systemTargets(flat, 'font-size').map((s) => s.norm)).toContain('16px')
    expect(systemTargets(flat, 'font-weight').map((s) => s.norm)).toEqual(expect.arrayContaining(['400', '700']))
    expect(systemTargets(flat, 'font-family').length).toBeGreaterThan(0)
  })

  it('picks the token named for how the value is used when several hold it', () => {
    const sys = systemTargets(flat, 'color')
    const white = sys.filter((s) => s.norm === '#ffffff')
    expect(white.length).toBeGreaterThan(1)
    const asBackground = collectEntries(ti([{ ...hard('color', '#ffffff', 9), props: ['background-color'] }]), 'color')
    const t = suggestTarget('color', asBackground, sys, 'balanced').target
    expect(t.kind === 'system' && /background|surface|canvas/.test(t.token)).toBe(true)
  })

  it('applies the chosen target, and ignores a choice that is no longer on offer', () => {
    const base = buildFamilyReport(reds(), [], 'color', balanced())
    const g = base.groups.find((x) => x.id === 'color|#dd1c1c')!
    const pick = g.options.find((o) => o.kind === 'value' && o.value === '#e42527')!
    const chosen = buildFamilyReport(reds(), [], 'color', balanced({ targets: { [g.id]: targetKey(pick) } }))
    expect(chosen.groups.find((x) => x.id === g.id)!.target).toEqual(pick)
    expect(chosen.groups.find((x) => x.id === g.id)!.suggested).toEqual(g.target)
    const stale = buildFamilyReport(reds(), [], 'color', balanced({ targets: { [g.id]: 'value:#000000' } }))
    expect(stale.groups.find((x) => x.id === g.id)!.target).toEqual(g.target)
  })
})

describe('plan exports', () => {
  const reports = buildConsolidation(reds(), [], { color: balanced() })
  const meta = { scan: { id: 's1', label: 'portal', createdAt: '2026-12-03T10:00:00Z' }, system: { id: 'd1', name: 'Harbor' } }
  it('writes a JSON plan, CSV and Markdown that agree', () => {
    const json = JSON.parse(planJson(reports, meta))
    expect(json.$format).toBe('dsg-consolidation')
    const colour = json.families.find((f: { family: string }) => f.family === 'color')
    expect(colour.groups).toHaveLength(2)
    expect(colour.groups[0].members[0]).toMatchObject({ value: expect.any(String), spellings: expect.any(Array), files: expect.any(Array) })
    const csv = planCsv(reports).trim().split('\n')
    expect(csv[0]).toBe('family,group,target,value,written as,uses,variables,files')
    expect(csv).toHaveLength(1 + REDS.length)
    expect(planMarkdown(reports, meta)).toContain('| Colours | 21 | 8 | 0 | 2 (7 values) | 3 |')
    expect(planJson(reports, meta)).toEqual(planJson(buildConsolidation(reds(), [], { color: balanced() }), meta))
  })
})

describe('on a scanned product', () => {
  it('finds colours and font sizes from Vue styles and SCSS variables, with the same value defined twice', async () => {
    const files = [
      file('package.json', JSON.stringify({ name: 'portal', dependencies: { vue: '^3.4.0' } })),
      file('src/styles/vars.scss', '$error-red: #dd1c1c;\n$danger: #DD1C1C;\n$text-muted: #666666;\n'),
      file('src/components/ErrorText.vue', '<template><p class="err">{{ msg }}</p></template>\n<script>\nexport default { name: "ErrorText", props: { msg: String } }\n</script>\n<style lang="scss" scoped>\n.err { color: #e42527; font-size: 13px; font-weight: 600; }\n</style>\n'),
      file('src/components/Alert.vue', '<template><div class="alert"><slot /></div></template>\n<script>\nexport default { name: "Alert" }\n</script>\n<style scoped>\n.alert { color: #d23131; background-color: #ffffff; font-size: 13.5px; }\n</style>\n'),
      file('src/App.vue', '<template><div><ErrorText msg="x" /><Alert>y</Alert></div></template>\n<script>\nimport ErrorText from "./components/ErrorText.vue"\nimport Alert from "./components/Alert.vue"\nexport default { components: { ErrorText, Alert } }\n</script>\n'),
    ]
    const scan = await scanProduct(files, 'portal')
    const ds = system()
    const g = analyzeGovernance({ scan, ds, theme: ds.themes[0], rules: fixtureRules(ds) })
    const r = buildConsolidation(g.tokens!, flattenTokens(ds, ds.themes[0]))
    const colours = r.color
    const red = colours.entries.find((e) => e.value === '#dd1c1c')
    expect(red?.variables.map((v) => v.name).sort()).toEqual(['$danger', '$error-red'])
    expect(red?.roles).toContain('error')
    expect(colours.summary.sameValueManyWays).toBeGreaterThanOrEqual(1)
    const redGroup = colours.groups.find((x) => x.members.some((m) => m.value === '#e42527'))!
    expect(redGroup.members.map((m) => m.value)).toEqual(expect.arrayContaining(['#dd1c1c', '#e42527', '#d23131']))
    expect(r['font-size'].groups.find((x) => x.members.length > 1)!.members.map((m) => m.value).sort()).toEqual(['13.5px', '13px'])
    expect(r['font-weight'].entries.map((e) => e.value)).toContain('600')
  })
})
