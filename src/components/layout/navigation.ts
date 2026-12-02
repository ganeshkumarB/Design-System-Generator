import type { LucideIcon } from 'lucide-react'
import { Accessibility, Activity, ArrowLeftRight, FolderCog, House, Settings, SwatchBook, Blocks, BookOpen, Boxes, Braces, Brain, Code2, Component, Database, FileCode2, FileInput, FileJson2, FileOutput, FlaskConical, Gauge, GitCompareArrows, Globe, History, ImageUp, Layers, LayoutDashboard, LayoutTemplate, Library, Package, Palette, PenTool, Ruler, ScanSearch, ScrollText, Sparkles, SunMoon, Type, Variable, Wand2, Wind } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'

export interface NavItem { id: RouteId; label: string; icon: LucideIcon; description: string }
export interface NavGroup { id: string; label: string; items: NavItem[]; /** Collapsed until the user opens it or lands on one of its pages */ collapsedByDefault?: boolean }

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'home',
    label: 'Home',
    items: [
      { id: 'home', label: 'Home', icon: House, description: 'Projects, recent work and quick actions' },
      { id: 'templates', label: 'Templates', icon: SwatchBook, description: 'Start a design system from a configured template' },
      { id: 'activity', label: 'Activity', icon: Activity, description: 'Timeline of what changed in this workspace' },
    ],
  },
  {
    id: 'workspace',
    label: 'Design system',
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
    id: 'analyzer',
    label: 'Reference Analyzer',
    collapsedByDefault: true,
    items: [
      { id: 'analyze-web', label: 'Analyze Website', icon: Globe, description: 'Read permitted HTML and CSS from a URL' },
      { id: 'analyze-image', label: 'Analyze Screenshot', icon: ImageUp, description: 'Extract colours, type, layout and components from screenshots' },
      { id: 'analyses', label: 'Analysis History', icon: History, description: 'Reopen or delete previous analyses' },
      { id: 'extracted', label: 'Extracted Systems', icon: Layers, description: 'Design systems generated from analyses' },
    ],
  },
  {
    id: 'generator',
    label: 'Component Generator',
    collapsedByDefault: true,
    items: [
      { id: 'cg-builder', label: 'Component Builder', icon: Component, description: 'Build a component visually from tokens' },
      { id: 'cg-library', label: 'My Components', icon: Library, description: 'Saved custom components' },
      { id: 'cg-templates', label: 'Component Templates', icon: LayoutTemplate, description: 'Start from a template' },
      { id: 'cg-composition', label: 'Composition Builder', icon: Boxes, description: 'Combine components into larger ones' },
      { id: 'cg-export', label: 'Code Export', icon: FileOutput, description: 'React, CSS and HTML for custom components' },
    ],
  },
  {
    id: 'figma',
    label: 'Figma Workflow',
    collapsedByDefault: true,
    items: [
      { id: 'figma-overview', label: 'Overview', icon: PenTool, description: 'Connection status and workflow' },
      { id: 'figma-import', label: 'Import Tokens', icon: FileInput, description: 'Review and apply token JSON' },
      { id: 'figma-export', label: 'Export Tokens', icon: FileJson2, description: 'W3C, Tokens Studio, JSON and CSS' },
      { id: 'figma-variables', label: 'Variable Mapping', icon: Variable, description: 'Tokens to Figma variables' },
      { id: 'figma-components', label: 'Component Mapping', icon: ArrowLeftRight, description: 'Components to Figma definitions' },
      { id: 'figma-sync', label: 'Sync Manager', icon: GitCompareArrows, description: 'Compare local with an imported snapshot' },
      { id: 'figma-history', label: 'Change History', icon: ScrollText, description: 'Token changes and snapshots' },
      { id: 'figma-handoff', label: 'Developer Handoff', icon: Gauge, description: 'Specs and references for engineers' },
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
      { id: 'project', label: 'Project settings', icon: FolderCog, description: 'Name, description, status and metadata of the active project' },
      { id: 'settings', label: 'Settings', icon: Settings, description: 'Defaults, export preferences and local data' },
    ],
  },
]

export const NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items)
/** Routes reachable without a sidebar entry */
const HIDDEN_ITEMS: NavItem[] = [{ id: 'analysis', label: 'Analysis results', icon: ScanSearch, description: 'Results of one reference analysis' }]
export const navItem = (id: RouteId) => NAV_ITEMS.find((i) => i.id === id) ?? HIDDEN_ITEMS.find((i) => i.id === id) ?? NAV_ITEMS[0]

/** The group a route belongs to; routes without a sidebar entry map to their parent's group */
export function groupOf(route: RouteId): string | undefined {
  const id = route === 'analysis' ? 'analyses' : route
  return NAV_GROUPS.find((g) => g.items.some((i) => i.id === id))?.id
}
