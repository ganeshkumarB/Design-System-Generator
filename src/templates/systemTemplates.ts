/**
 * Design-system templates. Each one is real configuration: generator input for
 * the palette, type and density, plus explicit radius, elevation, grid,
 * component-token and semantic overrides. `buildTemplateSystem` turns a template
 * into a complete system with light and dark themes through the same generator
 * every other system uses, so templates can never drift from the engine.
 */
import type { DesignStyle, DesignSystem, GeneratorInput, ProductCategory } from '../types/designSystem'
import { DEFAULT_INPUT, generateDesignSystem } from '../engine/generator'
import { generateGuidelines } from '../engine/guidelines'
import { generateShadows } from '../engine/tokens'

export type Elevation = 'subtle' | 'standard' | 'pronounced'

export interface SystemTemplate {
  id: string
  name: string
  summary: string
  /** What the configuration is tuned for, shown on the card */
  bestFor: string[]
  input: GeneratorInput
  /** px for sm, md, lg, xl. `none` is 0 and `full` is 9999 in every system. */
  radius: [number, number, number, number]
  elevation: Elevation
  layout: { gridColumns: number; gutter: number; margin: number }
  /** Component token overrides by token name, e.g. `card.padding` */
  components: Record<string, string>
  /** Semantic colour overrides per theme mode; values are `family.shade` or literals */
  semantic?: { light?: Record<string, string>; dark?: Record<string, string> }
  /** Saved by the user from a built-in template */
  custom?: boolean
  baseId?: string
}

const input = (over: Partial<GeneratorInput> & Pick<GeneratorInput, 'primaryColor' | 'category' | 'style' | 'typography' | 'density'>): GeneratorInput => ({ ...DEFAULT_INPUT, mode: 'scratch', ...over })

export const SYSTEM_TEMPLATES: SystemTemplate[] = [
  {
    id: 'enterprise-saas',
    name: 'Enterprise SaaS',
    summary: 'Restrained blue, conventional controls and a 12-column grid for admin consoles with many roles and long forms.',
    bestFor: ['Admin consoles', 'Settings and permissions', 'Long forms'],
    input: input({ primaryColor: '#2f5bea', secondaryColor: '#0f766e', category: 'saas', style: 'corporate', typography: 'neutral-sans', density: 'comfortable' }),
    radius: [2, 6, 8, 12],
    elevation: 'subtle',
    layout: { gridColumns: 12, gutter: 24, margin: 32 },
    components: { 'card.shadow': '{shadow.xs}', 'card.padding': '{spacing.6}', 'dialog.radius': '{radius.lg}', 'table.radius': '{radius.md}' },
  },
  {
    id: 'analytics-dashboard',
    name: 'Analytics Dashboard',
    summary: 'Compact density, small radii and flat cards so charts and tables carry the page. Opens with a dark theme ready for wall displays.',
    bestFor: ['Dense tables', 'Charts and KPIs', 'Monitoring'],
    input: input({ primaryColor: '#4f46e5', secondaryColor: '#0891b2', category: 'saas', style: 'modern', typography: 'neutral-sans', density: 'compact' }),
    radius: [2, 4, 8, 12],
    elevation: 'subtle',
    layout: { gridColumns: 12, gutter: 16, margin: 24 },
    components: { 'card.padding': '{spacing.4}', 'card.shadow': '{shadow.xs}', 'card.radius': '{radius.md}', 'table.row-height': '{sizing.control-sm}', 'table.radius': '{radius.md}' },
  },
  {
    id: 'crm-platform',
    name: 'CRM Platform',
    summary: 'Teal primary with a warm secondary for pipelines and records. Comfortable rows that stay readable through a full working day.',
    bestFor: ['Record pages', 'Pipelines', 'Activity feeds'],
    input: input({ primaryColor: '#0d9488', secondaryColor: '#c2410c', category: 'saas', style: 'modern', typography: 'humanist-sans', density: 'comfortable' }),
    radius: [4, 8, 12, 16],
    elevation: 'standard',
    layout: { gridColumns: 12, gutter: 24, margin: 24 },
    components: { 'card.padding': '{spacing.5}', 'badge.radius': '{radius.sm}', 'table.row-height': '{sizing.control-md}' },
  },
  {
    id: 'customer-support',
    name: 'Customer Support Platform',
    summary: 'Friendly violet, generous radii and clear status colours for inboxes, conversations and help centres.',
    bestFor: ['Ticket inbox', 'Conversations', 'Help centre'],
    input: input({ primaryColor: '#7c3aed', secondaryColor: '#0284c7', category: 'saas', style: 'playful', typography: 'geometric-sans', density: 'comfortable' }),
    radius: [6, 10, 14, 20],
    elevation: 'standard',
    layout: { gridColumns: 12, gutter: 20, margin: 24 },
    components: { 'card.radius': '{radius.lg}', 'button.radius': '{radius.full}', 'input.radius': '{radius.md}', 'menu.radius': '{radius.lg}' },
  },
  {
    id: 'fintech',
    name: 'Fintech Application',
    summary: 'Deep green with a navy secondary, tight radii and AAA text contrast for balances, transfers and statements.',
    bestFor: ['Balances and ledgers', 'Transfers', 'Statements'],
    input: input({ primaryColor: '#047857', secondaryColor: '#1e3a8a', category: 'fintech', style: 'corporate', typography: 'neutral-sans', density: 'comfortable', accessibility: 'aaa' }),
    radius: [2, 4, 8, 10],
    elevation: 'subtle',
    layout: { gridColumns: 12, gutter: 24, margin: 32 },
    components: { 'card.shadow': '{shadow.xs}', 'button.radius': '{radius.md}', 'dialog.radius': '{radius.lg}', 'table.row-height': '{sizing.control-lg}' },
  },
  {
    id: 'ecommerce',
    name: 'E-commerce Platform',
    summary: 'High-chroma orange call to action, spacious product cards and pronounced elevation for storefront and checkout.',
    bestFor: ['Product grids', 'Cart and checkout', 'Promotions'],
    input: input({ primaryColor: '#ea580c', secondaryColor: '#0f172a', category: 'ecommerce', style: 'bold', typography: 'geometric-sans', density: 'spacious' }),
    radius: [4, 8, 12, 20],
    elevation: 'pronounced',
    layout: { gridColumns: 12, gutter: 24, margin: 24 },
    components: { 'card.padding': '{spacing.4}', 'card.shadow': '{shadow.md}', 'button.height-md': '{sizing.control-lg}', 'badge.radius': '{radius.sm}' },
  },
  {
    id: 'healthcare',
    name: 'Healthcare Application',
    summary: 'Calm blue, large controls, humanist type and AAA text contrast for clinical and patient-facing screens.',
    bestFor: ['Patient records', 'Scheduling', 'Forms used under pressure'],
    input: input({ primaryColor: '#0369a1', secondaryColor: '#0f766e', category: 'healthcare', style: 'minimal', typography: 'humanist-sans', density: 'spacious', accessibility: 'aaa' }),
    radius: [4, 8, 12, 16],
    elevation: 'subtle',
    layout: { gridColumns: 12, gutter: 24, margin: 32 },
    components: { 'card.padding': '{spacing.6}', 'card.shadow': '{shadow.xs}', 'input.height-md': '{sizing.control-lg}', 'button.height-md': '{sizing.control-lg}' },
  },
  {
    id: 'developer-tools',
    name: 'Developer Tools',
    summary: 'Dark by default with monospace details, compact rows and sharp corners for consoles, logs and API explorers.',
    bestFor: ['Consoles and logs', 'API explorers', 'Config editors'],
    input: input({ primaryColor: '#16a34a', secondaryColor: '#7c3aed', category: 'developer-tools', style: 'minimal', typography: 'technical-mono', density: 'compact', themePreference: 'dark' }),
    radius: [2, 4, 6, 8],
    elevation: 'subtle',
    layout: { gridColumns: 12, gutter: 16, margin: 24 },
    components: { 'card.radius': '{radius.md}', 'card.padding': '{spacing.4}', 'card.shadow': '{shadow.xs}', 'badge.radius': '{radius.sm}', 'table.row-height': '{sizing.control-sm}', 'tooltip.radius': '{radius.sm}' },
  },
  {
    id: 'productivity',
    name: 'Productivity Application',
    summary: 'Quiet neutral surfaces with one blue accent and soft corners for documents, tasks and boards that stay open all day.',
    bestFor: ['Documents', 'Task lists and boards', 'Collaboration'],
    input: input({ primaryColor: '#2563eb', secondaryColor: '#9333ea', category: 'productivity', style: 'minimal', typography: 'neutral-sans', density: 'comfortable' }),
    radius: [4, 6, 10, 14],
    elevation: 'standard',
    layout: { gridColumns: 12, gutter: 20, margin: 24 },
    components: { 'card.shadow': '{shadow.xs}', 'menu.radius': '{radius.lg}', 'menu.shadow': '{shadow.md}', 'dialog.radius': '{radius.xl}' },
  },
  {
    id: 'marketing-website',
    name: 'Marketing Website',
    summary: 'Serif headlines, a saturated rose accent, wide margins and large buttons for landing pages and editorial content.',
    bestFor: ['Landing pages', 'Pricing', 'Editorial content'],
    input: input({ primaryColor: '#e11d48', secondaryColor: '#1d4ed8', category: 'media', style: 'bold', typography: 'editorial-serif', density: 'spacious' }),
    radius: [4, 8, 16, 24],
    elevation: 'pronounced',
    layout: { gridColumns: 12, gutter: 32, margin: 40 },
    components: { 'button.radius': '{radius.full}', 'button.height-md': '{sizing.control-lg}', 'card.radius': '{radius.xl}', 'card.padding': '{spacing.6}', 'card.shadow': '{shadow.md}' },
  },
]

export const templateById = (id: string, extra: SystemTemplate[] = []) => [...SYSTEM_TEMPLATES, ...extra].find((t) => t.id === id)

/** Elevation is expressed through the generator's own shadow intensities so templates and generated systems share one ramp */
const ELEVATION_STYLE: Record<Elevation, DesignStyle> = { subtle: 'minimal', standard: 'modern', pronounced: 'bold' }
const RADIUS_IDS = ['sm', 'md', 'lg', 'xl'] as const

export interface TemplateOptions {
  name?: string
  /** Replaces the template's primary; its hand-picked secondary is then derived from the new colour instead */
  primaryColor?: string
  density?: GeneratorInput['density']
}

export function buildTemplateSystem(tpl: SystemTemplate, opts: TemplateOptions = {}): DesignSystem {
  const name = opts.name?.trim() || tpl.name
  const recoloured = !!opts.primaryColor && opts.primaryColor.toLowerCase() !== tpl.input.primaryColor.toLowerCase()
  const genInput: GeneratorInput = {
    ...tpl.input,
    brandName: name,
    primaryColor: opts.primaryColor ?? tpl.input.primaryColor,
    secondaryColor: recoloured ? undefined : tpl.input.secondaryColor,
    density: opts.density ?? tpl.input.density,
  }
  const base = generateDesignSystem(genInput)
  const neutral = base.colors.find((c) => c.role === 'neutral')!
  const ds: DesignSystem = {
    ...base,
    name,
    description: tpl.summary,
    radius: base.radius.map((r) => { const i = RADIUS_IDS.indexOf(r.id as (typeof RADIUS_IDS)[number]); return i < 0 ? r : { ...r, value: tpl.radius[i] } }),
    shadows: generateShadows(neutral.scale['950'], ELEVATION_STYLE[tpl.elevation]),
    layout: { ...base.layout, ...tpl.layout },
    componentTokens: base.componentTokens.map((c) => (tpl.components[c.name] ? { ...c, value: tpl.components[c.name] } : c)),
    themes: base.themes.map((t) => { const over = tpl.semantic?.[t.mode as 'light' | 'dark']; return over ? { ...t, semantic: { ...t.semantic, ...over } } : t }),
    meta: { templateId: tpl.baseId ?? tpl.id },
  }
  // Guidelines quote token values, so they are written after the overrides
  return { ...ds, guidelines: generateGuidelines({ ...ds, guidelines: [] }) }
}

/** Product categories that have at least one template, for the gallery filter */
export function templateCategories(templates: SystemTemplate[]): ProductCategory[] {
  return [...new Set(templates.map((t) => t.input.category))]
}
