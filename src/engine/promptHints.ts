import type { DesignStyle, Density, GeneratorInput, ProductCategory, ThemePreference, TypographyPreference } from '../types/designSystem'
import { isValidHex, normalizeHex } from './color'

export interface PromptHint {
  field: keyof GeneratorInput
  value: string
  matched: string
  label: string
}

const COLOR_WORDS: Record<string, string> = {
  navy: '#1e3a8a', blue: '#2563eb', indigo: '#4f46e5', violet: '#7c3aed', purple: '#7c3aed', lavender: '#8b5cf6',
  pink: '#db2777', magenta: '#c026d3', red: '#dc2626', crimson: '#b91c1c', coral: '#f05d5e', orange: '#ea580c',
  amber: '#d97706', yellow: '#ca8a04', gold: '#b45309', lime: '#65a30d', green: '#16a34a', emerald: '#059669',
  mint: '#10b981', teal: '#0d9488', turquoise: '#0d9488', cyan: '#0891b2', sky: '#0284c7', slate: '#475569',
  charcoal: '#334155', black: '#111827', monochrome: '#111827', brown: '#92400e', terracotta: '#c2410c',
  olive: '#4d7c0f', forest: '#166534', burgundy: '#881337', plum: '#6b21a8', rose: '#e11d48',
}

const CATEGORY_WORDS: Record<ProductCategory, string[]> = {
  fintech: ['fintech', 'bank', 'banking', 'payment', 'payments', 'finance', 'financial', 'invoice', 'invoicing', 'wallet', 'trading', 'insurance'],
  healthcare: ['health', 'healthcare', 'medical', 'clinic', 'patient', 'hospital', 'telehealth', 'wellness'],
  ecommerce: ['ecommerce', 'e-commerce', 'shop', 'store', 'retail', 'checkout', 'marketplace', 'cart'],
  'developer-tools': ['developer', 'devtool', 'devtools', 'api', 'sdk', 'cli', 'infrastructure', 'observability', 'database', 'deploy', 'engineering'],
  education: ['education', 'learning', 'school', 'course', 'courses', 'students', 'lms', 'edtech', 'teacher'],
  media: ['media', 'news', 'publishing', 'magazine', 'blog', 'streaming', 'podcast', 'video'],
  productivity: ['productivity', 'tasks', 'notes', 'calendar', 'project management', 'collaboration', 'docs', 'workflow'],
  consumer: ['consumer', 'social', 'lifestyle', 'fitness', 'travel', 'dating', 'food', 'mobile app'],
  saas: ['saas', 'dashboard', 'analytics', 'b2b', 'enterprise', 'crm', 'erp', 'admin', 'platform', 'hr', 'logistics'],
}

const STYLE_WORDS: Record<DesignStyle, string[]> = {
  minimal: ['minimal', 'minimalist', 'clean', 'calm', 'quiet', 'understated', 'simple'],
  corporate: ['corporate', 'enterprise', 'professional', 'trustworthy', 'serious', 'conservative', 'formal'],
  modern: ['modern', 'contemporary', 'sleek', 'fresh', 'startup'],
  bold: ['bold', 'confident', 'striking', 'high contrast', 'punchy', 'strong', 'energetic'],
  playful: ['playful', 'fun', 'friendly', 'warm', 'approachable', 'rounded', 'cheerful', 'joyful'],
  editorial: ['editorial', 'magazine', 'literary', 'serif', 'elegant', 'refined', 'luxury', 'premium'],
}

const TYPO_WORDS: Record<TypographyPreference, string[]> = {
  'editorial-serif': ['serif', 'editorial', 'elegant', 'literary', 'luxury'],
  'geometric-sans': ['geometric', 'rounded type', 'friendly type', 'manrope'],
  'humanist-sans': ['humanist', 'readable', 'accessible type', 'warm type'],
  'technical-mono': ['monospace', 'mono', 'technical', 'developer', 'terminal', 'code'],
  'neutral-sans': ['neutral', 'inter', 'system font', 'sans'],
}

const DENSITY_WORDS: Record<Density, string[]> = {
  compact: ['compact', 'dense', 'data-heavy', 'data heavy', 'tables', 'power users', 'information dense'],
  spacious: ['spacious', 'airy', 'roomy', 'generous whitespace', 'relaxed', 'marketing'],
  comfortable: ['comfortable', 'balanced'],
}

function findWord(text: string, words: string[]): string | null {
  for (const w of words) {
    const re = new RegExp(`(^|[^a-z])${w.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}([^a-z]|$)`, 'i')
    if (re.test(text)) return w
  }
  return null
}

/**
 * Deterministic keyword extraction. This is pattern matching, not AI, and the UI
 * presents results as suggestions the user confirms, never as analysis.
 */
export function extractPromptHints(prompt: string): PromptHint[] {
  const text = prompt.toLowerCase()
  const hints: PromptHint[] = []
  if (!text.trim()) return hints

  const hex = prompt.match(/#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/i)
  if (hex && isValidHex(hex[0])) {
    hints.push({ field: 'primaryColor', value: normalizeHex(hex[0]), matched: hex[0], label: 'Primary colour' })
  } else {
    for (const [word, value] of Object.entries(COLOR_WORDS)) {
      if (findWord(text, [word])) { hints.push({ field: 'primaryColor', value, matched: word, label: 'Primary colour' }); break }
    }
  }

  for (const [cat, words] of Object.entries(CATEGORY_WORDS) as [ProductCategory, string[]][]) {
    const m = findWord(text, words)
    if (m) { hints.push({ field: 'category', value: cat, matched: m, label: 'Category' }); break }
  }
  for (const [style, words] of Object.entries(STYLE_WORDS) as [DesignStyle, string[]][]) {
    const m = findWord(text, words)
    if (m) { hints.push({ field: 'style', value: style, matched: m, label: 'Style' }); break }
  }
  for (const [pref, words] of Object.entries(TYPO_WORDS) as [TypographyPreference, string[]][]) {
    const m = findWord(text, words)
    if (m) { hints.push({ field: 'typography', value: pref, matched: m, label: 'Typography' }); break }
  }
  for (const [density, words] of Object.entries(DENSITY_WORDS) as [Density, string[]][]) {
    const m = findWord(text, words)
    if (m) { hints.push({ field: 'density', value: density, matched: m, label: 'Density' }); break }
  }
  const darkWord = findWord(text, ['dark mode', 'dark theme', 'dark ui', 'dark-first'])
  if (darkWord) hints.push({ field: 'themePreference', value: 'dark' satisfies ThemePreference, matched: darkWord, label: 'Theme' })
  const a11y = findWord(text, ['aaa', 'wcag aaa', 'highest contrast', 'maximum contrast'])
  if (a11y) hints.push({ field: 'accessibility', value: 'aaa', matched: a11y, label: 'Accessibility' })

  return hints
}

export function applyHints(input: GeneratorInput, hints: PromptHint[]): GeneratorInput {
  const next = { ...input }
  for (const h of hints) (next as unknown as Record<string, string>)[h.field] = h.value
  return next
}
