/** Design-to-Code Studio: output settings, generated files and validation issues */

export type Framework = 'react' | 'html'
export type Language = 'ts' | 'js'
export type Styling = 'css' | 'css-modules' | 'tailwind'

export interface StudioSettings {
  framework: Framework
  /** React only; HTML output has no script */
  language: Language
  styling: Styling
}

export const DEFAULT_SETTINGS: StudioSettings = { framework: 'react', language: 'ts', styling: 'css' }

export type FileLanguage = 'tsx' | 'jsx' | 'ts' | 'js' | 'css' | 'html' | 'markdown' | 'json'
export type FileRole = 'source' | 'styles' | 'types' | 'tokens' | 'docs' | 'definition' | 'meta' | 'utility'

export interface StudioFile {
  /** POSIX path inside the package, no leading slash */
  path: string
  language: FileLanguage
  role: FileRole
  content: string
}

export type CheckId = 'syntax' | 'imports' | 'tokens' | 'dependencies' | 'unsupported' | 'accessibility'

export interface StudioIssue {
  id: string
  severity: 'error' | 'warning' | 'info'
  check: CheckId
  message: string
  file?: string
}

export const CHECK_LABEL: Record<CheckId, string> = {
  syntax: 'Syntax',
  imports: 'Imports',
  tokens: 'Tokens',
  dependencies: 'Dependencies',
  unsupported: 'Support',
  accessibility: 'Accessibility',
}

export const FRAMEWORK_LABEL: Record<Framework, string> = { react: 'React', html: 'HTML' }
export const LANGUAGE_LABEL: Record<Language, string> = { ts: 'TypeScript', js: 'JavaScript' }
export const STYLING_LABEL: Record<Styling, string> = { css: 'CSS', 'css-modules': 'CSS Modules', tailwind: 'Tailwind' }

export const TAILWIND_STATES_FILE = 'cg-states.css'

/** Versions written into package metadata; they match the majors this app is built and tested with */
export const DEPENDENCY_VERSIONS: Record<string, string> = { react: '^19.0.0', 'react-dom': '^19.0.0', 'lucide-react': '^1.0.0', tailwindcss: '^4.0.0' }

export const stylingNote = (s: StudioSettings) => `${s.framework === 'react' ? `React · ${LANGUAGE_LABEL[s.language]}` : 'HTML'} · ${STYLING_LABEL[s.styling]}`
