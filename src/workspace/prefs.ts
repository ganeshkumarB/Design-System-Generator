/**
 * Application preferences, persisted locally. Each setting is read by a real
 * consumer (routing, the generator defaults, the exporters, the dashboard);
 * nothing here is decorative.
 */
import { useSyncExternalStore } from 'react'
import type { Density, DesignStyle, TypographyPreference } from '../types/designSystem'
import { DEFAULT_EXPORT_CONFIG, setExportConfig, type ExportConfig } from '../engine/exportConfig'
import { activityLog } from './activity'
import { readJson, writeJson } from './storage'

export const PREFS_KEY = 'dsg.prefs.v1'

export type LandingPage = 'home' | 'generate' | 'overview' | 'last'
export type ProjectOpenView = 'overview' | 'colors' | 'tokens' | 'components' | 'themes'
export type DefaultExportFormat = 'bundle' | 'css' | 'json' | 'tailwind' | 'markdown'
export type ProjectSort = 'opened' | 'modified' | 'created' | 'name'

export interface Prefs {
  general: {
    landing: LandingPage
    /** Light or dark for this app's own interface; `system` follows the operating system */
    appearance: 'system' | 'light' | 'dark'
    /** Theme a newly created system opens in */
    defaultTheme: 'light' | 'dark'
    density: 'comfortable' | 'compact'
    motion: 'system' | 'reduce'
  }
  designSystem: {
    typography: TypographyPreference
    density: Density
    /** `style` follows the chosen style; anything else overrides the radius scale of new systems */
    radius: 'style' | DesignStyle
    tokenCase: ExportConfig['jsonKeyCase']
    componentFileCase: ExportConfig['componentFileCase']
  }
  export: {
    defaultFormat: DefaultExportFormat
    utilityPrefix: string
    utilities: boolean
    jsonFormat: 'w3c' | 'app'
    jsonIndent: ExportConfig['jsonIndent']
    filePrefix: boolean
    logExports: boolean
  }
  workspace: {
    view: 'grid' | 'list'
    sort: ProjectSort
    openView: ProjectOpenView
    showRecent: boolean
    recentCount: 3 | 4 | 6 | 8
  }
  onboarding: { completedAt: string | null; skipped: boolean }
}

export const DEFAULT_PREFS: Prefs = {
  general: { landing: 'home', appearance: 'system', defaultTheme: 'light', density: 'comfortable', motion: 'system' },
  designSystem: { typography: 'neutral-sans', density: 'comfortable', radius: 'style', tokenCase: DEFAULT_EXPORT_CONFIG.jsonKeyCase, componentFileCase: DEFAULT_EXPORT_CONFIG.componentFileCase },
  export: { defaultFormat: 'bundle', utilityPrefix: DEFAULT_EXPORT_CONFIG.utilityPrefix, utilities: DEFAULT_EXPORT_CONFIG.utilities, jsonFormat: 'w3c', jsonIndent: DEFAULT_EXPORT_CONFIG.jsonIndent, filePrefix: DEFAULT_EXPORT_CONFIG.filePrefix, logExports: true },
  workspace: { view: 'grid', sort: 'opened', openView: 'overview', showRecent: true, recentCount: 4 },
  onboarding: { completedAt: null, skipped: false },
}

type Section = keyof Prefs

/** Allowed values for the settings that are choices; anything else falls back to the default */
const CHOICES: { [S in Section]?: Partial<Record<keyof Prefs[S], readonly unknown[]>> } = {
  general: { landing: ['home', 'generate', 'overview', 'last'], appearance: ['system', 'light', 'dark'], defaultTheme: ['light', 'dark'], density: ['comfortable', 'compact'], motion: ['system', 'reduce'] },
  designSystem: {
    typography: ['neutral-sans', 'geometric-sans', 'humanist-sans', 'editorial-serif', 'technical-mono'],
    density: ['compact', 'comfortable', 'spacious'],
    radius: ['style', 'minimal', 'corporate', 'modern', 'bold', 'playful', 'editorial'],
    tokenCase: ['kebab', 'camel'],
    componentFileCase: ['pascal', 'kebab'],
  },
  export: { defaultFormat: ['bundle', 'css', 'json', 'tailwind', 'markdown'], jsonFormat: ['w3c', 'app'], jsonIndent: [2, 4, 'tab'] },
  workspace: { view: ['grid', 'list'], sort: ['opened', 'modified', 'created', 'name'], openView: ['overview', 'colors', 'tokens', 'components', 'themes'], recentCount: [3, 4, 6, 8] },
}

/** Merge stored preferences over the defaults section by section, dropping values of the wrong type */
export function normalizePrefs(raw: unknown): Prefs {
  const out = structuredClone(DEFAULT_PREFS) as Prefs
  if (!raw || typeof raw !== 'object') return out
  for (const section of Object.keys(DEFAULT_PREFS) as Section[]) {
    const stored = (raw as Record<string, unknown>)[section]
    if (!stored || typeof stored !== 'object') continue
    const target = out[section] as Record<string, unknown>
    for (const [k, def] of Object.entries(DEFAULT_PREFS[section])) {
      const v = (stored as Record<string, unknown>)[k]
      if (v === undefined) continue
      const choices = (CHOICES[section] as Record<string, readonly unknown[]> | undefined)?.[k]
      if (choices) { if (choices.includes(v)) target[k] = v; continue }
      if (def === null ? (v === null || typeof v === 'string') : typeof v === typeof def) target[k] = v
    }
  }
  out.export.utilityPrefix = sanitizeClassPrefix(out.export.utilityPrefix)
  return out
}

/** Class prefixes must be valid CSS identifiers: lowercase letters, digits and hyphens, starting with a letter */
export function sanitizeClassPrefix(value: string): string {
  const cleaned = value.toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/^[^a-z]+/, '').slice(0, 16)
  return cleaned
}

let prefs: Prefs = normalizePrefs(readJson<unknown>(PREFS_KEY, null))
const listeners = new Set<() => void>()

const darkQuery = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null

/** The theme the interface actually shows: an explicit choice, or the operating system's when set to `system` */
export function resolvedAppearance(p: Prefs = prefs): 'light' | 'dark' {
  if (p.general.appearance !== 'system') return p.general.appearance
  return darkQuery?.matches ? 'dark' : 'light'
}

function applyDocument(p: Prefs) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.dataset.density = p.general.density
  root.dataset.motion = p.general.motion
  const theme = resolvedAppearance(p)
  if (root.dataset.theme && root.dataset.theme !== theme) {
    // Switch every colour at once: without this, elements with colour transitions fade while the rest snap
    root.dataset.themeSwitching = ''
    requestAnimationFrame(() => requestAnimationFrame(() => { delete root.dataset.themeSwitching }))
  }
  root.dataset.theme = theme
}

function applyEngine(p: Prefs) {
  setExportConfig({
    jsonKeyCase: p.designSystem.tokenCase,
    componentFileCase: p.designSystem.componentFileCase,
    jsonIndent: p.export.jsonIndent,
    utilities: p.export.utilities,
    utilityPrefix: p.export.utilityPrefix,
    filePrefix: p.export.filePrefix,
  })
  activityLog.setEnabled('export', p.export.logExports)
}

applyEngine(prefs)
applyDocument(prefs)
// Following the system: switch with it while the app is open
darkQuery?.addEventListener?.('change', () => {
  if (prefs.general.appearance !== 'system') return
  prefs = { ...prefs } // a new snapshot, so components showing the current theme re-render
  applyDocument(prefs)
  listeners.forEach((l) => l())
})

export const prefsStore = {
  get: () => prefs,
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l) } },
  /** Returns false when the browser refused to store the change (it still applies for this session) */
  update<S extends Section>(section: S, patch: Partial<Prefs[S]>): boolean {
    prefs = normalizePrefs({ ...prefs, [section]: { ...prefs[section], ...patch } })
    applyEngine(prefs)
    applyDocument(prefs)
    listeners.forEach((l) => l())
    return writeJson(PREFS_KEY, prefs).ok
  },
  reset(): boolean {
    const onboarding = prefs.onboarding
    prefs = { ...structuredClone(DEFAULT_PREFS), onboarding }
    applyEngine(prefs)
    applyDocument(prefs)
    listeners.forEach((l) => l())
    return writeJson(PREFS_KEY, prefs).ok
  },
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(prefsStore.subscribe, prefsStore.get, prefsStore.get)
}
