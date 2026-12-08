/**
 * Which components use each type style, read from the component stylesheet the previews and exports share.
 * A rule that sets `--ds-text-<style>-size` counts as a use by the component its first `.ds-*` class names.
 */
import previewCss from '../../styles/preview.css?raw'

const TYPE_CLASSES = new Set(['display', 'h1', 'h2', 'h3', 'h4', 'body-lg', 'body', 'body-sm', 'caption', 'label', 'mono', 'text', 'preview', 'row', 'stack'])

const NAMES: Record<string, string> = {
  btn: 'Button', input: 'Input', field: 'Field', select: 'Select', card: 'Card', badge: 'Badge', alert: 'Alert', toast: 'Toast',
  tabs: 'Tabs', tab: 'Tabs', table: 'Table', tooltip: 'Tooltip', menu: 'Menu', breadcrumb: 'Breadcrumb', pagination: 'Pagination',
  dialog: 'Dialog', modal: 'Modal', checkbox: 'Checkbox', radio: 'Radio', toggle: 'Toggle', switch: 'Switch', avatar: 'Avatar',
  check: 'Checkbox', sidenav: 'Side navigation', page: 'Pagination', chip: 'Chip', tag: 'Tag', progress: 'Progress', sidebar: 'Sidebar', nav: 'Navigation', stat: 'Stat', empty: 'Empty state', list: 'List',
}

function build(css: string): Map<string, string[]> {
  const uses = new Map<string, Set<string>>()
  const rule = /([^{}]+)\{([^{}]*)\}/g
  for (let m = rule.exec(css); m; m = rule.exec(css)) {
    const styles = [...m[2].matchAll(/--ds-text-([a-z0-9-]+?)-size/g)].map((x) => x[1])
    if (!styles.length) continue
    // The component is the first segment of its class: .ds-card__header → card, .ds-h3 → h3 (a type class, skipped)
    const cls = m[1].match(/\.ds-([a-z0-9]+)/)?.[1]
    if (!cls || TYPE_CLASSES.has(cls)) continue
    const name = NAMES[cls] ?? cls.charAt(0).toUpperCase() + cls.slice(1)
    for (const s of styles) (uses.get(s) ?? uses.set(s, new Set()).get(s)!).add(name)
  }
  return new Map([...uses].map(([k, v]) => [k, [...v].sort()]))
}

let cache: Map<string, string[]> | null = null
export function componentsUsing(styleId: string): string[] {
  cache ??= build(previewCss)
  return cache.get(styleId) ?? []
}
