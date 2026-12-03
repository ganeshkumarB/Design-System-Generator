/**
 * Component documentation for an export: the generator's documentation (description, usage,
 * variants, sizes, states, props, accessibility, tokens), plus what depends on the chosen output:
 * files, installation, dependencies and an example in the chosen framework. Every line comes from
 * the definition or the generated files; nothing is written by a model.
 */
import type { DesignSystem } from '../types/designSystem'
import { buildTokenIndex } from '../engine/tokenModel'
import { slugify } from '../utils/id'
import type { ComponentOutput } from './generate'
import { DEPENDENCY_VERSIONS, TAILWIND_STATES_FILE, stylingNote } from './types'
import { baseTheme } from './tokens'

const FILE_PURPOSE: Record<string, string> = {
  source: 'Component source',
  styles: 'Styles (token variables only)',
  types: 'Type declarations',
  utility: 'Tailwind state variants, imported once',
  definition: 'Definition, to re-import into Design System Generator',
}

function example(out: ComponentOutput, original: string): string {
  const { def, pascal, settings } = out
  if (settings.framework === 'html') {
    const html = out.files.find((f) => f.path === out.entry)!.content
    return ['```html', ...html.trim().split('\n'), '```'].join('\n')
  }
  const firstBlock = original.split('\n\n')[0]?.trim()
  const usage = firstBlock && firstBlock.includes(`<${pascal}`) ? firstBlock : `<${pascal} variant="${slugify(def.variants.find((v) => v.id === def.defaultVariantId)?.name ?? def.variants[0].name)}" />`
  const lang = settings.language === 'ts' ? 'tsx' : 'jsx'
  return ['```' + lang, `import { ${pascal} } from './${out.entry.replace(/\.(tsx|jsx)$/, '')}'`, '', ...usage.split('\n'), '```'].join('\n')
}

function section(md: string, heading: string): string | null {
  const re = new RegExp(`(^|\\n)## ${heading}\\n[\\s\\S]*?(?=\\n## |$)`)
  const m = re.exec(md)
  return m ? m[0].replace(/^\n/, '') : null
}

export function buildDocs(out: ComponentOutput, generatorDocs: string, ds: DesignSystem): string {
  const { def, settings } = out
  const top = generatorDocs.split('\n## ')[0].trim()
  const keep = ['Usage', 'Variants', 'Sizes', 'States', 'Props', 'Accessibility'].map((h) => section(generatorDocs, h)).filter(Boolean) as string[]
  const files = out.files.filter((f) => f.role !== 'docs').map((f) => `| \`${f.path}\` | ${FILE_PURPOSE[f.role] ?? f.role} |`)
  const install: string[] = []
  if (out.dependencies.length) install.push('```bash', `npm install ${out.dependencies.filter((d) => d !== 'tailwindcss').map((d) => `${d}@${DEPENDENCY_VERSIONS[d] ?? 'latest'}`).join(' ')}`.trim(), ...(out.dependencies.includes('tailwindcss') ? [`npm install -D tailwindcss@${DEPENDENCY_VERSIONS.tailwindcss}`] : []), '```', '')
  install.push(`1. Copy the files above next to each other in your project.`)
  install.push(`2. Load \`tokens.css\` once, before the component's styles (it defines every \`var(--…)\` the component uses).`)
  if (settings.styling === 'css' && settings.framework === 'react') install.push(`3. The component imports \`./${def.slug}.css\` itself; your bundler must handle CSS imports (Vite, Next.js and webpack do).`)
  if (settings.styling === 'css' && settings.framework === 'html') install.push(`3. Link \`${def.slug}.css\` after \`tokens.css\`.`)
  if (settings.styling === 'css-modules') install.push(`3. Your bundler must support CSS Modules (\`*.module.css\`); Vite, Next.js and webpack do.${settings.language === 'ts' ? ' TypeScript needs a `*.module.css` declaration; Vite provides it in `vite/client`.' : ''}`)
  if (settings.styling === 'tailwind') install.push(`3. Tailwind v4: in your entry stylesheet, after \`@import "tailwindcss";\`, add \`@import "./${TAILWIND_STATES_FILE}";\`. Tailwind must scan this component's file for its classes (automatic for files inside your project).`)
  const tokenIndex = new Map(buildTokenIndex(ds, baseTheme(ds)).map((e) => [e.path, e]))
  const tokenRows = [...out.tokens].sort().map((p) => tokenIndex.get(p)).filter(Boolean).map((e) => `| \`${e!.path}\` | \`${e!.cssVar}\` | ${e!.tier} | ${e!.references[0] ? `→ \`${e!.references[0]}\`` : `\`${e!.resolved}\``} |`)
  return [
    top, '',
    `_${stylingNote(settings)}. Generated from templates by Design System Generator; edit the definition and regenerate rather than editing these files, or treat them as your own copy._`, '',
    ...keep.flatMap((s) => [s.trim(), '']),
    '## Files', '', '| File | Purpose |', '| --- | --- |', ...files, '',
    '## Installation', '', ...install, '',
    '## Dependencies', '',
    out.dependencies.length ? out.dependencies.map((d) => `- \`${d}\` ${DEPENDENCY_VERSIONS[d] ?? ''}${d === 'react' ? ' (peer)' : ''}`.trimEnd()).join('\n') : '- None beyond the files above.',
    ...(out.tokens.size ? ['', `Design tokens (${out.tokens.size}, aliases included):`, '', '| Token | Variable | Tier | Value |', '| --- | --- | --- | --- |', ...tokenRows] : ['', 'This component uses no design tokens.']),
    '',
    '## Example', '', example(out, def.docs.examples), '',
  ].join('\n')
}
