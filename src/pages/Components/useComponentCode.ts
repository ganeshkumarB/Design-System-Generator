import { useEffect, useMemo, useState } from 'react'
import { componentCss, formatMarkup, renderStatic, toReactComponent, type ComponentCss, type ComponentDef, type PlayProps } from '../../components/ui-library'
import { useDesignSystem } from '../../store/designSystemStore'

export interface ComponentCode { html: string; css: ComponentCss; react: string }

/** HTML, CSS and React output for one configuration; null until the static render has finished */
export function useComponentCode(def: ComponentDef, props: PlayProps): ComponentCode | null {
  const { active, activeTheme } = useDesignSystem()
  const [raw, setRaw] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    renderStatic(def, props, active).then((html) => { if (!cancelled) setRaw(html) })
    return () => { cancelled = true }
  }, [def, props, active])

  return useMemo(() => {
    if (raw === null) return null
    return { html: formatMarkup(raw), css: componentCss(raw, active, activeTheme, def.name), react: toReactComponent(raw, def.name, active.name) }
  }, [raw, active, activeTheme, def])
}
