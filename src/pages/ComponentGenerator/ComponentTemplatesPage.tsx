import { useMemo } from 'react'
import { Sparkles } from 'lucide-react'
import type { RouteId } from '../../hooks/useHashRoute'
import { useDesignSystem } from '../../store/designSystemStore'
import { Badge, Button, Card, DsPreview, PageHeader } from '../../components/common'
import { GEN_CATEGORIES } from '../../component-generator/types/component.types'
import { TEMPLATES } from '../../component-generator/templates'
import { ComponentRenderer } from '../../component-generator/render/ComponentRenderer'

export default function ComponentTemplatesPage(_props: { onNavigate: (id: RouteId) => void }) {
  const { active, activeTheme } = useDesignSystem()
  const built = useMemo(() => TEMPLATES.map((t) => ({ t, def: t.build() })), [])
  return (
    <>
      <PageHeader title="Component templates" description={`${TEMPLATES.length} starting points, every value bound to tokens. Previews are the real components rendered with the active system.`} />
      {GEN_CATEGORIES.map((cat) => {
        const items = built.filter((x) => x.t.category === cat.id)
        if (!items.length) return null
        return (
          <section key={cat.id} className="mb-8" aria-labelledby={`tpl-${cat.id}`}>
            <h2 id={`tpl-${cat.id}`} className="mb-3 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-3">{cat.name}</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {items.map(({ t, def }) => (
                <Card key={t.id} padded={false} title={<span className="inline-flex items-center gap-2">{t.name}{t.composition && <Badge tone="accent"><Sparkles size={10} className="mr-1" aria-hidden />composition</Badge>}</span>} description={t.description} actions={<Button size="xs" variant="primary" onClick={() => { window.location.hash = `#/cg-builder?template=${t.id}` }}>Use template</Button>}>
                  <DsPreview ds={active} theme={activeTheme} className="flex min-h-[150px] items-center justify-center overflow-hidden p-5">
                    <ComponentRenderer def={def} ds={active} theme={activeTheme} ctx={{ variantId: def.defaultVariantId, sizeId: def.defaultSizeId, state: 'default', viewportWidth: 600, library: {} }} />
                  </DsPreview>
                  <p className="border-t border-line px-4 py-2 text-[11.5px] text-ink-4">{def.variants.length} variants · {def.sizes.length} sizes · {def.states.length} states</p>
                </Card>
              ))}
            </div>
          </section>
        )
      })}
    </>
  )
}
