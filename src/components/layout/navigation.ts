import type { LucideIcon } from 'lucide-react'
import { Accessibility, Blocks, BookOpen, Braces, Brain, Code2, Database, FileCode2, FileJson2, FlaskConical, LayoutDashboard, Package, Palette, Ruler, Sparkles, SunMoon, Type, Wand2, Wind } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'

export interface NavItem { id: RouteId; label: string; icon: LucideIcon; description: string }
export interface NavGroup { id: string; label: string; items: NavItem[] }

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'workspace',
    label: 'Workspace',
    items: [
      { id: 'generate', label: 'Generate', icon: Wand2, description: 'Create a system from a prompt, brand or reference' },
      { id: 'overview', label: 'Overview', icon: LayoutDashboard, description: 'Summary of the active system' },
      { id: 'colors', label: 'Colors', icon: Palette, description: 'Palette, shades and semantic usage' },
      { id: 'typography', label: 'Typography', icon: Type, description: 'Families, scale and type styles' },
      { id: 'spacing', label: 'Spacing & Layout', icon: Ruler, description: 'Spacing, grid, radius and elevation' },
      { id: 'components', label: 'Components', icon: Blocks, description: 'Live component library' },
      { id: 'playground', label: 'Playground', icon: FlaskConical, description: 'Configure one component live, edit its colours and copy the code' },
      { id: 'themes', label: 'Themes', icon: SunMoon, description: 'Light, dark and custom themes' },
      { id: 'guidelines', label: 'Guidelines', icon: BookOpen, description: 'Generated documentation' },
    ],
  },
  {
    id: 'quality',
    label: 'Quality',
    items: [
      { id: 'accessibility', label: 'Accessibility', icon: Accessibility, description: 'Contrast, focus and state checks per theme' },
      { id: 'intelligence', label: 'Design Intelligence', icon: Brain, description: 'Audit scores, issues and recommendations' },
    ],
  },
  {
    id: 'developer',
    label: 'Developer',
    items: [
      { id: 'handoff', label: 'Handoff', icon: Package, description: 'Totals, audit summary and every export' },
      { id: 'tokens', label: 'Token Explorer', icon: Braces, description: 'Every token across tiers, editable' },
      { id: 'css', label: 'CSS Variables', icon: FileCode2, description: 'Custom properties for every theme' },
      { id: 'json', label: 'JSON Export', icon: FileJson2, description: 'W3C design tokens and app format' },
      { id: 'tailwind', label: 'Tailwind', icon: Wind, description: 'Tailwind v4 theme stylesheet' },
      { id: 'code', label: 'Component Code', icon: Code2, description: 'React component sources' },
      { id: 'docs', label: 'Documentation', icon: Sparkles, description: 'Markdown documentation export' },
    ],
  },
  {
    id: 'manage',
    label: 'Manage',
    items: [
      { id: 'systems', label: 'Systems', icon: Database, description: 'Create, import, export and version systems' },
    ],
  },
]

export const NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items)
export const navItem = (id: RouteId) => NAV_ITEMS.find((i) => i.id === id) ?? NAV_ITEMS[0]
