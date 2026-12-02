import type { LucideIcon } from 'lucide-react'
import { Blocks, BookOpen, Braces, FileCode2, FileJson2, FlaskConical, LayoutDashboard, Palette, Ruler, Sparkles, SunMoon, Type, Wand2 } from 'lucide-react'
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
    id: 'developer',
    label: 'Developer',
    items: [
      { id: 'tokens', label: 'Design Tokens', icon: Braces, description: 'Every token in one table' },
      { id: 'css', label: 'CSS Variables', icon: FileCode2, description: 'Custom properties for both themes' },
      { id: 'json', label: 'JSON Export', icon: FileJson2, description: 'W3C design tokens and Tailwind config' },
      { id: 'docs', label: 'Documentation', icon: Sparkles, description: 'Markdown documentation export' },
    ],
  },
]

export const NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items)
export const navItem = (id: RouteId) => NAV_ITEMS.find((i) => i.id === id) ?? NAV_ITEMS[0]
