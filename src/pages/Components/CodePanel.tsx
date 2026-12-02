import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Card, CodeBlock, Tabs } from '../../components/common'
import { pascalCase, type ComponentDef, type PlayProps } from '../../components/ui-library'
import { useDesignSystem } from '../../store/designSystemStore'
import { useComponentCode } from './useComponentCode'

export type CodeTab = 'html' | 'css' | 'react'

const DESCRIPTIONS: Record<CodeTab, string> = {
  html: 'Markup for the current configuration. Classes map to the CSS tab and to the exported stylesheet.',
  css: 'Only the rules this component uses, cut from the same stylesheet the preview renders with, plus the variables they read.',
  react: 'A static React component for the current configuration. Swap the inline SVG for your icon set.',
}

export function CodePanel({ def, props, defaultTab = 'html' }: { def: ComponentDef; props: PlayProps; defaultTab?: CodeTab }) {
  const { activeTheme } = useDesignSystem()
  const [tab, setTab] = useState<CodeTab>(defaultTab)
  const code = useComponentCode(def, props)

  const file = tab === 'html' ? { name: `${def.id}.html`, mime: 'text/html', lang: 'html' } : tab === 'css' ? { name: `${def.id}.css`, mime: 'text/css', lang: 'css' } : { name: `${pascalCase(def.name)}.tsx`, mime: 'text/plain', lang: 'tsx' }
  const text = code === null ? null : tab === 'html' ? code.html : tab === 'css' ? code.css.css : code.react

  return (
    <Card
      title="Code"
      description={tab === 'css' ? `${DESCRIPTIONS.css} Values resolved for the ${activeTheme.name} theme.` : DESCRIPTIONS[tab]}
      actions={<Tabs ariaLabel="Code format" variant="pills" value={tab} onChange={setTab} items={[{ id: 'html', label: 'HTML' }, { id: 'css', label: 'CSS' }, { id: 'react', label: 'React' }]} />}
      padded={false}
    >
      {text === null ? (
        <div className="flex h-24 items-center justify-center gap-2 text-[12.5px] text-ink-3" role="status"><Loader2 size={14} className="animate-spin" aria-hidden />Rendering code</div>
      ) : (
        <div className="p-4">
          <CodeBlock code={text} language={file.lang} filename={file.name} mime={file.mime} maxHeight={460} />
          {tab === 'css' && code && code.css.missing.length > 0 && (
            <p className="mt-2 text-[12px] text-ink-3">Not defined in this system, so the fallback in each rule applies: <span className="font-mono">{code.css.missing.join(', ')}</span></p>
          )}
        </div>
      )}
    </Card>
  )
}
