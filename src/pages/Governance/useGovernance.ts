import { useMemo } from 'react'
import { useCategoryOverrides } from '../../codebase/categoryStore'
import { sourceKey } from '../../codebase/store'
import type { ScanResult } from '../../codebase/types'
import { analyzeGovernance, type Governance } from '../../governance/analyze'
import type { Deprecations } from '../../governance/health'
import { rulesFromSystem, type GovernanceRules } from '../../governance/rules'
import { useDeprecations, useMappings, useStoredRules } from '../../governance/store'
import type { DuplicateMappings } from '../../governance/duplicates'
import { useDesignSystem } from '../../store/designSystemStore'
import type { DesignSystem, Theme } from '../../types/designSystem'
import { useCodebase } from '../Codebase/useCodebase'

/** Rules derived from a system, kept per system object so every page reads the same instance */
const derived = new WeakMap<DesignSystem, GovernanceRules>()
export function defaultRules(ds: DesignSystem, theme: Theme): GovernanceRules {
  let r = derived.get(ds)
  if (!r) { r = rulesFromSystem(ds, theme); derived.set(ds, r) }
  return r
}

/** The last analysis, so moving between governance pages does not analyse the same scan again */
let last: { scan: ScanResult | null; ds: DesignSystem; theme: Theme; rules: GovernanceRules; deprecations: Deprecations; overrides: object; result: Governance } | null = null
function analyse(scan: ScanResult | null, ds: DesignSystem, theme: Theme, rules: GovernanceRules, deprecations: Deprecations, overrides: Record<string, never> | ReturnType<typeof useCategoryOverrides>): Governance {
  if (last && last.scan === scan && last.ds === ds && last.theme === theme && last.rules === rules && last.deprecations === deprecations && last.overrides === overrides) return last.result
  const result = analyzeGovernance({ scan, ds, theme, rules, deprecations, categoryOverrides: overrides })
  last = { scan, ds, theme, rules, deprecations, overrides, result }
  return result
}

export interface GovernanceContext {
  ds: DesignSystem
  theme: Theme
  rules: GovernanceRules
  /** True when the rules were edited and saved, false when they are the defaults read from the system */
  customRules: boolean
  scan: ScanResult | null
  source: string
  mappings: DuplicateMappings
  deprecations: Deprecations
  g: Governance
}

/** The active design system, the scan in view and the governance analysis of the two */
export function useGovernance() {
  const { active: ds, activeTheme: theme } = useDesignSystem()
  const codebase = useCodebase()
  const scan = codebase.state === 'ready' ? codebase.scan : null
  const source = scan ? sourceKey(scan) : ''
  const stored = useStoredRules(ds.id)
  const rules = stored ?? defaultRules(ds, theme)
  const deprecations = useDeprecations(source)
  const mappings = useMappings(source)
  const overrides = useCategoryOverrides(source)
  const g = useMemo(() => analyse(scan, ds, theme, rules, deprecations, overrides), [scan, ds, theme, rules, deprecations, overrides])
  const ctx: GovernanceContext = { ds, theme, rules, customRules: !!stored, scan, source, mappings, deprecations, g }
  return { ctx, codebase }
}
