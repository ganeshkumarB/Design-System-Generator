/**
 * One entry point for governance: the approved standards, token usage, drift, health and duplicate
 * candidates for a scan and the active design system. Pure: the same inputs give the same result,
 * and nothing is written anywhere.
 */
import type { ScanResult } from '../codebase/types'
import { classifyScan, withOverrides, type CategoryOverrides, type Classification } from '../codebase/classify'
import type { DesignSystem, Theme } from '../types/designSystem'
import { hasTailwindConfig } from './collect'
import { detectDrift, type DriftReport } from './drift'
import { duplicateCandidates, type DuplicateCandidate } from './duplicates'
import { buildHealth, type Deprecations, type HealthReport } from './health'
import type { GovernanceRules } from './rules'
import { buildStandards, type Standards } from './standards'
import { buildTokenIntelligence, productTokenValues, type TokenIntelligence } from './tokens'

export interface GovernanceInput {
  scan: ScanResult | null
  ds: DesignSystem
  theme: Theme
  rules: GovernanceRules
  deprecations?: Deprecations
  categoryOverrides?: CategoryOverrides
}

export interface Governance {
  standards: Standards
  classes: Map<string, Classification>
  tokens: TokenIntelligence | null
  drift: DriftReport | null
  health: HealthReport | null
  duplicates: DuplicateCandidate[]
}

export function analyzeGovernance({ scan, ds, theme, rules, deprecations = {}, categoryOverrides = {} }: GovernanceInput): Governance {
  const standards = buildStandards(rules, ds, theme, productTokenValues(scan?.tokens), scan ? hasTailwindConfig(scan) : false)
  if (!scan) return { standards, classes: new Map(), tokens: null, drift: null, health: null, duplicates: [] }
  const classes = withOverrides(classifyScan(scan), categoryOverrides)
  const tokens = buildTokenIntelligence(scan, ds, theme, standards)
  const drift = detectDrift(scan, standards, tokens, classes)
  const health = buildHealth(scan, drift, tokens, deprecations)
  const duplicates = duplicateCandidates(scan, classes)
  return { standards, classes, tokens, drift, health, duplicates }
}
