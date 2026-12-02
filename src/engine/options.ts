import type { DesignStyle, Density, ProductCategory, TypographyPreference } from '../types/designSystem'

export const CATEGORIES: { id: ProductCategory; name: string; hint: string }[] = [
  { id: 'saas', name: 'B2B SaaS', hint: 'Dashboards, admin tools, workflows' },
  { id: 'fintech', name: 'Fintech', hint: 'Payments, banking, accounting' },
  { id: 'healthcare', name: 'Healthcare', hint: 'Clinical, patient and wellness products' },
  { id: 'ecommerce', name: 'E-commerce', hint: 'Storefronts, checkout, marketplaces' },
  { id: 'developer-tools', name: 'Developer tools', hint: 'Consoles, APIs, infrastructure' },
  { id: 'education', name: 'Education', hint: 'Learning platforms and courseware' },
  { id: 'media', name: 'Media & publishing', hint: 'Reading, news, streaming' },
  { id: 'productivity', name: 'Productivity', hint: 'Tasks, docs, collaboration' },
  { id: 'consumer', name: 'Consumer app', hint: 'Lifestyle, social, mobile-first' },
]

export const STYLES: { id: DesignStyle; name: string; description: string }[] = [
  { id: 'minimal', name: 'Minimal', description: 'Quiet colour, tight radii, light shadows' },
  { id: 'corporate', name: 'Corporate', description: 'Restrained, trustworthy, conventional' },
  { id: 'modern', name: 'Modern', description: 'Balanced contrast and softly rounded' },
  { id: 'bold', name: 'Bold', description: 'High chroma, complementary accent, strong type' },
  { id: 'playful', name: 'Playful', description: 'Generous radii, lively accents' },
  { id: 'editorial', name: 'Editorial', description: 'Serif headings, sharp corners, muted accents' },
]

export const TYPOGRAPHY_PREFS: { id: TypographyPreference; name: string; description: string }[] = [
  { id: 'neutral-sans', name: 'Neutral sans', description: 'Inter throughout' },
  { id: 'geometric-sans', name: 'Geometric sans', description: 'Manrope headings, DM Sans body' },
  { id: 'humanist-sans', name: 'Humanist sans', description: 'Source Sans 3 throughout' },
  { id: 'editorial-serif', name: 'Editorial serif', description: 'Fraunces headings, Inter body' },
  { id: 'technical-mono', name: 'Technical', description: 'Space Grotesk headings, IBM Plex body and mono' },
]

export const DENSITIES: { id: Density; name: string; description: string }[] = [
  { id: 'compact', name: 'Compact', description: '14px base, 32px controls. Data-heavy tools.' },
  { id: 'comfortable', name: 'Comfortable', description: '16px base, 40px controls. Most products.' },
  { id: 'spacious', name: 'Spacious', description: '16px base, 44px controls, more air.' },
]

export const EXAMPLE_PROMPTS: string[] = [
  'A fintech dashboard for small business accounting. Trustworthy navy primary, compact data tables, dark mode support.',
  'Playful education platform for teenagers. Warm coral primary, rounded corners, friendly geometric type.',
  'Developer observability tool. Monochrome with an electric violet accent, technical typography, dense layouts.',
  'Editorial reading app. Forest green accent, serif headings, spacious and calm.',
  'Healthcare patient portal. Calm teal, AAA contrast, comfortable density.',
]

