/**
 * New-system defaults from Settings. The generator stays a pure function of its
 * input; these helpers supply the input defaults and apply the two overrides the
 * input cannot express (radius scale, opening theme).
 */
import type { DesignSystem, GeneratorInput } from '../types/designSystem'
import { DEFAULT_INPUT, createBlankSystem, generateDesignSystem, regenerateSystem } from '../engine/generator'
import { generateRadius } from '../engine/tokens'
import { prefsStore, type Prefs } from './prefs'

export function defaultInput(prefs: Prefs = prefsStore.get()): GeneratorInput {
  return { ...DEFAULT_INPUT, typography: prefs.designSystem.typography, density: prefs.designSystem.density }
}

function applyDefaults(ds: DesignSystem, prefs: Prefs): DesignSystem {
  const next = { ...ds }
  if (prefs.designSystem.radius !== 'style') next.radius = generateRadius(prefs.designSystem.radius)
  // An explicit light or dark preference on the input wins; "both" opens in the preferred theme
  if (ds.input.themePreference === 'both' && next.themes.some((t) => t.id === prefs.general.defaultTheme)) next.activeThemeId = prefs.general.defaultTheme
  return next
}

export function generateWithDefaults(input: GeneratorInput, prefs: Prefs = prefsStore.get()): DesignSystem {
  return applyDefaults(generateDesignSystem(input), prefs)
}

export function regenerateWithDefaults(ds: DesignSystem, input: GeneratorInput, prefs: Prefs = prefsStore.get()): DesignSystem {
  return applyDefaults(regenerateSystem(ds, input), prefs)
}

/** "Start from scratch" with the typography, density, radius and theme defaults from Settings */
export function blankWithDefaults(name?: string, prefs: Prefs = prefsStore.get()): DesignSystem {
  const blank = createBlankSystem(name)
  const input: GeneratorInput = { ...blank.input, typography: prefs.designSystem.typography, density: prefs.designSystem.density }
  const ds = applyDefaults(generateDesignSystem(input, blank), prefs)
  return { ...ds, name: blank.name, description: blank.description }
}
