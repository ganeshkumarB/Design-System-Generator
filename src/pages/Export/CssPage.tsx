import { useMemo, useState } from 'react'
import { prefsStore } from '../../workspace/prefs'
import { CircleAlert, CircleCheck } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import type { DesignSystem } from '../../types/designSystem'
import { exportCss, slugFilename, validateCss } from '../../engine/exporters'
import { TOKEN_CATEGORIES, buildTokenIndex, type TokenCategory } from '../../engine/tokenModel'
import { Badge, Button, CodeBlock, Switch } from '../../components/common'
import { cx } from '../../utils/format'
import { ExportLayout } from './ExportLayout'

export default function CssPage({ onNavigate }: { onNavigate: (id: RouteId) => void }) {
  return (
    <ExportLayout route="css" title="CSS variables" hint="Drop this file into your app's global stylesheet; themes switch by setting data-theme on <html>. Pick categories to export one slice at a time." onNavigate={onNavigate}>
      {(ds) => <CssContent ds={ds} />}
    </ExportLayout>
  )
}

function CssContent({ ds }: { ds: DesignSystem }) {
  const [selected, setSelected] = useState<Set<TokenCategory>>(() => new Set(TOKEN_CATEGORIES))
  const [utilities, setUtilities] = useState(() => prefsStore.get().export.utilities)
  const counts = useMemo(() => {
    const idx = buildTokenIndex(ds, ds.themes.find((t) => t.mode === 'light') ?? ds.themes[0])
    const map = new Map<TokenCategory, number>()
    for (const e of idx) map.set(e.category, (map.get(e.category) ?? 0) + 1)
    return map
  }, [ds])
  const cats = useMemo(() => TOKEN_CATEGORIES.filter((c) => selected.has(c)), [selected])
  const code = useMemo(() => exportCss(ds, { categories: cats, utilities }), [ds, cats, utilities])
  const validation = useMemo(() => validateCss(code), [code])
  const all = selected.size === TOKEN_CATEGORIES.length
  const filename = all ? slugFilename(ds, 'tokens.css') : slugFilename(ds, `tokens-${cats.map((c) => c.toLowerCase().replace(/[^a-z]+/g, '')).join('-')}.css`)

  const toggle = (c: TokenCategory) => setSelected((s) => { const n = new Set(s); if (n.has(c)) n.delete(c); else n.add(c); return n.size ? n : s })

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Categories to export">
        {TOKEN_CATEGORIES.filter((c) => (counts.get(c) ?? 0) > 0).map((c) => {
          const on = selected.has(c)
          return (
            <button key={c} type="button" aria-pressed={on} onClick={() => toggle(c)} className={cx('inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium transition-colors', on ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink-2 hover:border-line-strong')}>
              {c}<span className={cx('tabular', on ? 'text-white/70' : 'text-ink-4')}>{counts.get(c)}</span>
            </button>
          )
        })}
        <div className="ml-auto flex items-center gap-3">
          <Button size="xs" variant="ghost" onClick={() => setSelected(new Set(TOKEN_CATEGORIES))} disabled={all}>All</Button>
          <Switch checked={utilities} onChange={setUtilities} label="Type utilities" disabled={!selected.has('Typography')} />
        </div>
      </div>
      <CodeBlock
        code={code}
        filename={filename}
        language="css"
        mime="text/css"
        maxHeight={640}
        actions={validation.valid ? <Badge tone="success"><CircleCheck size={11} className="mr-1" aria-hidden />Valid CSS</Badge> : <Badge tone="danger"><CircleAlert size={11} className="mr-1" aria-hidden />{validation.problems.length} problem{validation.problems.length === 1 ? '' : 's'}</Badge>}
      />
      {!validation.valid && <ul className="text-[12px] text-red-700">{validation.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
      <p className="text-[12.5px] leading-[1.5] text-ink-3">
        Primitives, component aliases and the base theme's semantic colours sit on <span className="font-mono">:root</span>; each extra theme only overrides the semantic colours. The validity badge checks brace balance, property names and terminators on the generated text.
      </p>
    </div>
  )
}
