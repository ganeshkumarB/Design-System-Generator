import type { ReactNode } from 'react'
import type { DesignSystem, GuidelineSection } from '../../types/designSystem'
import { auditAccessibility } from '../../engine/a11y'
import { componentCatalog } from '../../engine/componentCatalog'
import { CATEGORIES, STYLES } from '../../engine/generator'
import { parseMarkdown } from '../../utils/markdown'
import {
  AccessibilityArt, BrandArt, ColorArt, ComponentsArt, DeveloperArt, DosDontsArt, ElevationArt,
  IntroArt, PrinciplesArt, SpacingArt, ThemesArt, TypeArt, VariantsArt,
} from './GuidelineArt'

/** A picture of a guideline section drawn from its tokens, plus a one-line summary */
export interface SectionArt {
  art: ReactNode
  caption?: string
  /** The picture shows the whole section, so there is no extra text to open */
  complete?: boolean
}

const primaryBase = (ds: DesignSystem) => (ds.colors.find((c) => c.role === 'primary') ?? ds.colors[0]).base

/* Principles: read from the section's numbered list, so edits show here too */
function principlesFrom(content: string): { title: string; body: string }[] {
  const list = parseMarkdown(content).find((b) => b.kind === 'list' && b.ordered)
  if (!list || list.kind !== 'list') return []
  return list.items.slice(0, 6).map((item) => {
    const m = item.match(/^\*\*(.+?)\*\*\s*:?\s*(.*)$/)
    return m ? { title: m[1].replace(/[.:]$/, ''), body: m[2] } : { title: item.replace(/\*\*/g, ''), body: '' }
  })
}

/* Do's and don'ts: read from the section's two lists, so edits show here too */
function dosDontsFrom(content: string): { dos: string[]; donts: string[] } | null {
  const blocks = parseMarkdown(content)
  let mode: 'do' | 'dont' | null = null
  const dos: string[] = [], donts: string[] = []
  for (const b of blocks) {
    if (b.kind === 'heading') mode = /^don'?t/i.test(b.text.trim()) ? 'dont' : /^do\b/i.test(b.text.trim()) ? 'do' : null
    else if (b.kind === 'list' && mode) (mode === 'do' ? dos : donts).push(...b.items)
    else if (b.kind !== 'list') return null // other prose would be lost; show the text instead
  }
  return dos.length && donts.length ? { dos, donts } : null
}

export function sectionArt(section: GuidelineSection, ds: DesignSystem, onJump: (id: string) => void): SectionArt | null {
  const style = STYLES.find((s) => s.id === ds.input.style)?.name ?? 'Modern'
  const category = CATEGORIES.find((c) => c.id === ds.input.category)?.name ?? 'product'
  const semantic = Object.keys(ds.themes[0]?.semantic ?? {}).length
  switch (section.id) {
    case 'introduction':
      return { art: <IntroArt ds={ds} onJump={onJump} />, caption: `${style} system for ${category} products · version ${ds.version}` }
    case 'principles': {
      const items = principlesFrom(section.content)
      return items.length ? { art: <PrinciplesArt items={items} ds={ds} />, caption: `${items.length} principles for every design decision` } : null
    }
    case 'brand':
      return { art: <BrandArt ds={ds} />, caption: `${ds.typography.heading.family} type · ${primaryBase(ds)} primary` }
    case 'color':
      return { art: <ColorArt ds={ds} />, caption: `${ds.colors.length} families × 11 shades · primary for actions, neutrals for surfaces` }
    case 'typography':
      return { art: <TypeArt ds={ds} />, caption: `${ds.typography.styles.length} styles · ${ds.typography.baseSize}px base · ×${ds.typography.scaleRatio} scale` }
    case 'spacing':
      return { art: <SpacingArt ds={ds} />, caption: `${ds.spacing.length} steps on a 4px grid` }
    case 'elevation':
      return { art: <ElevationArt ds={ds} />, caption: `${ds.radius.length} radii · ${ds.shadows.length} shadow levels` }
    case 'components':
      return { art: <ComponentsArt ds={ds} />, caption: 'Components read tokens only, so a token edit reaches every screen' }
    case 'component-variants':
      return { art: <VariantsArt ds={ds} />, caption: `${componentCatalog().length} components with their variants, sizes and states` }
    case 'accessibility': {
      const { counts } = auditAccessibility(ds)
      const total = counts.pass + counts.warn + counts.fail
      return { art: <AccessibilityArt ds={ds} />, caption: `${counts.pass} of ${total} contrast checks pass · target ${ds.input.accessibility.toUpperCase()}` }
    }
    case 'themes':
      return { art: <ThemesArt ds={ds} />, caption: `${ds.themes.map((t) => t.name).join(' and ')} · ${semantic} semantic tokens each` }
    case 'developer':
      return { art: <DeveloperArt ds={ds} />, caption: 'Five export files · every token as a CSS variable' }
    case 'dos-donts': {
      const parsed = dosDontsFrom(section.content)
      return parsed ? { art: <DosDontsArt {...parsed} />, complete: true } : null
    }
    default:
      return null
  }
}
