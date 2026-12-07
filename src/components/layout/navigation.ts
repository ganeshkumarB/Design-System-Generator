import type { LucideIcon } from 'lucide-react'
import { Archive, Blend, CopyCheck, Diff, FileChartColumn, GitPullRequestArrow, HeartPulse, ListChecks, MessagesSquare, Radar, ShieldCheck, Tags, Combine, Copy, FolderGit2, GitFork, Grid3x3, Network, Rows3, GalleryHorizontalEnd, Accessibility, Activity, ArrowLeftRight, FolderCog, House, Settings, SwatchBook, Blocks, BookOpen, Boxes, Braces, Brain, Code2, Component, Database, FileCode2, FileInput, FileJson2, FileOutput, FlaskConical, Gauge, GitCompareArrows, Globe, History, ImageUp, Layers, LayoutDashboard, Library, Package, Palette, PenTool, Ruler, ScanSearch, ScrollText, Sparkles, SquareCode, SunMoon, Type, Variable, Wand2, Wind } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'

export interface NavItem {
  id: RouteId
  label: string
  icon: LucideIcon
  description: string
  /** Starts a labelled sub-section of the area's rail */
  section?: string
}
/**
 * One top-level area of the app. Areas are the sidebar's top-level items; the current
 * area opens to list its pages.
 */
export interface NavGroup { id: string; label: string; icon: LucideIcon; items: NavItem[] }

/** The Design System Studio: the areas shown in the sidebar, in workflow order */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'home',
    label: 'Home',
    icon: House,
    items: [
      { id: 'home', label: 'Home', icon: House, description: 'Projects, recent work and quick actions' },
      { id: 'overview', label: 'Overview', icon: LayoutDashboard, description: 'Summary of the active system' },
      { id: 'activity', label: 'Activity', icon: Activity, description: 'Timeline of what changed in this workspace' },
      { id: 'systems', label: 'Versions & Import', icon: Database, description: 'Create, import, export and version systems' },
      { id: 'project', label: 'Project settings', icon: FolderCog, description: 'Name, description, status and metadata of the active project', section: 'Settings' },
      { id: 'settings', label: 'Workspace settings', icon: Settings, description: 'Defaults, export preferences and local data' },
    ],
  },
  {
    id: 'studio',
    label: 'Studio',
    icon: Wand2,
    items: [
      { id: 'generate', label: 'Canvas Studio', icon: Wand2, description: 'Create a system from a prompt, brand or reference' },
      { id: 'templates', label: 'Templates', icon: SwatchBook, description: 'Start a design system from a configured template' },
      { id: 'analyze-web', label: 'Analyze Website', icon: Globe, description: 'Read permitted HTML and CSS from a URL', section: 'Reference Analyzer' },
      { id: 'analyze-image', label: 'Analyze Screenshot', icon: ImageUp, description: 'Extract colours, type, layout and components from screenshots' },
      { id: 'analyses', label: 'Analysis History', icon: History, description: 'Reopen or delete previous analyses' },
      { id: 'extracted', label: 'Extracted Systems', icon: Layers, description: 'Design systems generated from analyses' },
    ],
  },
  {
    id: 'foundations',
    label: 'Foundations',
    icon: Palette,
    items: [
      { id: 'colors', label: 'Colors', icon: Palette, description: 'Palette, shades and semantic usage' },
      { id: 'typography', label: 'Typography', icon: Type, description: 'Families, scale and type styles' },
      { id: 'spacing', label: 'Spacing & Layout', icon: Ruler, description: 'Spacing, grid, radius and elevation' },
    ],
  },
  {
    id: 'tokens',
    label: 'Tokens',
    icon: Braces,
    items: [
      { id: 'tokens', label: 'Token Explorer', icon: Braces, description: 'Every token across tiers, editable' },
    ],
  },
  {
    id: 'components',
    label: 'Components',
    icon: Blocks,
    items: [
      { id: 'components', label: 'Build Components', icon: Blocks, description: 'Choose the components your design system includes' },
      { id: 'cg-gallery', label: 'Discovery Gallery', icon: GalleryHorizontalEnd, description: 'Browse rendered component styles, then customize one', section: 'Component Generator' },
      { id: 'cg-builder', label: 'Component Builder', icon: Component, description: 'Build a component visually from tokens' },
      { id: 'cg-library', label: 'My Components', icon: Library, description: 'Saved custom components' },
      { id: 'cg-composition', label: 'Composition Builder', icon: Boxes, description: 'Combine components into larger ones' },
      { id: 'cg-export', label: 'Code Export', icon: FileOutput, description: 'React, CSS and HTML for custom components' },
    ],
  },
  {
    id: 'themes',
    label: 'Themes',
    icon: SunMoon,
    items: [
      { id: 'themes', label: 'Themes', icon: SunMoon, description: 'Light, dark and custom themes' },
    ],
  },
  {
    id: 'playground',
    label: 'Playground',
    icon: FlaskConical,
    items: [
      { id: 'playground', label: 'Playground', icon: FlaskConical, description: 'Configure one component live, edit its colours and copy the code' },
    ],
  },
  {
    id: 'documentation',
    label: 'Documentation',
    icon: BookOpen,
    items: [
      { id: 'guidelines', label: 'Guidelines', icon: BookOpen, description: 'Generated documentation' },
      { id: 'accessibility', label: 'Accessibility', icon: Accessibility, description: 'Contrast, focus and state checks per theme', section: 'Quality' },
      { id: 'intelligence', label: 'Design Intelligence', icon: Brain, description: 'Audit scores, issues and recommendations' },
    ],
  },
  {
    id: 'export',
    label: 'Export',
    icon: Package,
    items: [
      { id: 'handoff', label: 'Handoff', icon: Package, description: 'Totals, audit summary and every export' },
      { id: 'code-studio', label: 'Code Studio', icon: SquareCode, description: 'Generate, preview, check and export component code and tokens' },
      { id: 'css', label: 'CSS Variables', icon: FileCode2, description: 'Custom properties for every theme', section: 'Formats' },
      { id: 'json', label: 'JSON Export', icon: FileJson2, description: 'W3C design tokens and app format' },
      { id: 'tailwind', label: 'Tailwind', icon: Wind, description: 'Tailwind v4 theme stylesheet' },
      { id: 'code', label: 'Component Code', icon: Code2, description: 'React component sources' },
      { id: 'docs', label: 'Documentation', icon: Sparkles, description: 'Markdown documentation export' },
    ],
  },
]

/**
 * Modules switched off while the app focuses on the Studio. Their pages still open from links and
 * bookmarks, so nothing breaks, but they are left out of the sidebar and search. Move a group back
 * into NAV_GROUPS to switch it on again.
 */
export const DISABLED_GROUPS: NavGroup[] = [
  {
    id: 'copilot',
    label: 'Copilot',
    icon: MessagesSquare,
    items: [
      { id: 'copilot', label: 'Design Copilot', icon: MessagesSquare, description: 'Ask about the project and prepare reviewable component and token changes' },
    ],
  },
  {
    id: 'codebase',
    label: 'Codebase',
    icon: FolderGit2,
    items: [
      { id: 'cb-sources', label: 'Sources & Scans', icon: FolderGit2, description: 'Connect a product codebase by ZIP, GitHub or the local scanner' },
      { id: 'cb-inventory', label: 'Component Inventory', icon: Rows3, description: 'Every component found in the product code, with usage' },
      { id: 'cb-modules', label: 'Module Usage Map', icon: Grid3x3, description: 'Which product modules use which components' },
      { id: 'cb-dependencies', label: 'Dependencies', icon: Network, description: 'What each component renders and what renders it' },
      { id: 'cb-reports', label: 'Duplicates & Unused', icon: Copy, description: 'Candidate duplicate and unused components' },
      { id: 'cb-compare', label: 'Compare Scans', icon: GitFork, description: 'What changed between two scans' },
      { id: 'cb-intelligence', label: 'Design System Match', icon: Combine, description: 'Product components beside their design system equivalents', section: 'Intelligence' },
    ],
  },
  {
    id: 'governance',
    label: 'Governance',
    icon: ShieldCheck,
    items: [
      { id: 'gv-health', label: 'Component Health', icon: HeartPulse, description: 'Shared, duplicate, unused, untokenised and deprecated components' },
      { id: 'gv-drift', label: 'Design Drift', icon: Diff, description: 'Product styles that differ from the approved system' },
      { id: 'gv-tokens', label: 'Token Usage', icon: Tags, description: 'Where tokens are defined and used, and literals a token could replace' },
      { id: 'gv-consolidate', label: 'Value Consolidation', icon: Blend, description: 'How many colours and font sizes are used, duplicates, and what near-duplicates could merge into' },
      { id: 'gv-duplicates', label: 'Duplicate Management', icon: CopyCheck, description: 'Evidence for duplicates and which shared component to use' },
      { id: 'gv-impact', label: 'Change Impact', icon: Radar, description: 'What a token or component change reaches before it is approved' },
      { id: 'gv-changes', label: 'Repository Changes', icon: GitPullRequestArrow, description: 'Components, dependencies, tokens and drift between two scans', section: 'Over time' },
      { id: 'gv-versions', label: 'Versions & History', icon: Archive, description: 'Snapshots, comparison, restore and the governance change log' },
      { id: 'gv-rules', label: 'Rules', icon: ListChecks, description: 'Approved palette, scales, variants and naming', section: 'Setup' },
      { id: 'gv-reports', label: 'Reports', icon: FileChartColumn, description: 'JSON, CSV and Markdown with recommendations' },
    ],
  },
  {
    id: 'figma',
    label: 'Figma',
    icon: PenTool,
    items: [
      { id: 'figma-overview', label: 'Figma Overview', icon: PenTool, description: 'Connection status and workflow' },
      { id: 'figma-import', label: 'Import Tokens', icon: FileInput, description: 'Review and apply token JSON' },
      { id: 'figma-export', label: 'Export Tokens', icon: FileJson2, description: 'W3C, Tokens Studio, JSON and CSS' },
      { id: 'figma-variables', label: 'Variable Mapping', icon: Variable, description: 'Tokens to Figma variables' },
      { id: 'figma-components', label: 'Component Mapping', icon: ArrowLeftRight, description: 'Components to Figma definitions' },
      { id: 'figma-sync', label: 'Sync Manager', icon: GitCompareArrows, description: 'Compare local with an imported snapshot' },
      { id: 'figma-history', label: 'Change History', icon: ScrollText, description: 'Token changes and snapshots' },
      { id: 'figma-handoff', label: 'Developer Handoff', icon: Gauge, description: 'Specs and references for engineers' },
    ],
  },
]

export const NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items)
/** Routes reachable without a sidebar entry */
const HIDDEN_ITEMS: NavItem[] = [...DISABLED_GROUPS.flatMap((g) => g.items), { id: 'analysis', label: 'Analysis results', icon: ScanSearch, description: 'Results of one reference analysis' }]
export const navItem = (id: RouteId) => NAV_ITEMS.find((i) => i.id === id) ?? HIDDEN_ITEMS.find((i) => i.id === id) ?? NAV_ITEMS[0]

/** Routes without their own entry light up their parent (analysis results live under History) */
export const navTarget = (route: RouteId): RouteId => (route === 'analysis' ? 'analyses' : route)

/** The area a route belongs to */
export function areaOf(route: RouteId): NavGroup {
  const id = navTarget(route)
  const inGroup = (g: NavGroup) => g.items.some((i) => i.id === id)
  // A switched-off module's page still belongs to its own area, which the sidebar does not show
  return NAV_GROUPS.find(inGroup) ?? DISABLED_GROUPS.find(inGroup) ?? NAV_GROUPS[0]
}

/** Last page visited in each area for this tab, so an area pill returns to where the user was */
const lastInArea = new Map<string, RouteId>()
export function rememberRoute(route: RouteId) { lastInArea.set(areaOf(route).id, route) }
export function areaEntry(area: NavGroup): RouteId { return lastInArea.get(area.id) ?? area.items[0].id }
