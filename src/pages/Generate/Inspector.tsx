import { useId, type ReactNode } from 'react'
import type { AccessibilityTarget, Density, DesignStyle, ProductCategory, ThemePreference, TypographyPreference } from '../../types/designSystem'
import { CATEGORIES, DENSITIES, TYPOGRAPHY_PREFS } from '../../engine/generator'
import { STYLE_TYPOGRAPHY } from '../../engine/typography'
import { Input, SegmentedControl, Select } from '../../components/common'
import { ColorFields } from './ColorFields'
import { ImageDrop } from './ImageDrop'
import { PromptBlock } from './ModeBlocks'
import { StyleCards } from './StyleCards'
import type { GeneratorForm } from './useGeneratorForm'

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 border-b border-line px-4 py-4 last:border-b-0">
      <div className="flex items-center justify-between gap-2">
        <h2 id={id} className="text-[12.5px] font-semibold text-ink">{title}</h2>
        {aside && <span className="truncate text-[12px] text-ink-3">{aside}</span>}
      </div>
      {children}
    </section>
  )
}

function Row({ label, htmlFor, hint, children }: { label: string; htmlFor?: string; hint?: string; children: ReactNode }) {
  const Label = htmlFor ? 'label' : 'span'
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={htmlFor} className="text-[12.5px] font-medium text-ink-2">{label}</Label>
      {children}
      {hint && <p className="text-[12px] leading-[1.45] text-ink-3">{hint}</p>}
    </div>
  )
}

const full = 'flex w-full [&>button]:flex-1'

/**
 * Every setting the generator uses, in one column beside the preview. The source block sits on top because
 * it fills the others; the rest is ordered from identity to detail. Hints are kept to the two that need them.
 */
export function Inspector({ form }: { form: GeneratorForm }) {
  const { input, validInput, update } = form
  const nameId = useId()
  const categoryId = useId()
  const typeId = useId()
  const styleLabel = useId()
  const density = DENSITIES.find((d) => d.id === input.density)
  const typography = TYPOGRAPHY_PREFS.find((t) => t.id === input.typography)
  // A style brings its typeface with it, unless the user has already chosen a different pairing
  const pickStyle = (style: DesignStyle) => update(input.typography === STYLE_TYPOGRAPHY[input.style] ? { style, typography: STYLE_TYPOGRAPHY[style] } : { style })
  const pick = (hex: string, target: 'primary' | 'secondary') => update(target === 'primary' ? { primaryColor: hex } : { secondaryColor: hex })

  return (
    <div className="@container flex flex-col">
      {input.mode === 'prompt' && (
        <Section title="Description"><PromptBlock form={form} /></Section>
      )}
      {input.mode === 'brand' && (
        <Section title="Logo" aside="Optional">
          <ImageDrop labelHidden label="Logo" hint="Colours are read from the logo's pixels. Pick one for the primary." onFile={(name) => update({ reference: name })} onPick={pick} currentPrimary={input.primaryColor} currentSecondary={input.secondaryColor} />
        </Section>
      )}
      {input.mode === 'screenshot' && (
        <Section title="Screenshot">
          <ImageDrop labelHidden label="Screenshot" hint="Dominant colours are counted from a small copy of the image." onFile={(name) => update({ reference: name })} onPick={pick} currentPrimary={input.primaryColor} currentSecondary={input.secondaryColor} />
        </Section>
      )}

      <Section title="Brand">
        <Row label="Name" htmlFor={nameId}>
          <Input id={nameId} inputSize="sm" value={input.brandName} onChange={(e) => update({ brandName: e.target.value })} placeholder="Built from style and category" autoComplete="off" />
        </Row>
        <Row label="Product" htmlFor={categoryId}>
          <Select id={categoryId} selectSize="sm" value={input.category} onChange={(e) => update({ category: e.target.value as ProductCategory })} options={CATEGORIES.map((c) => ({ value: c.id, label: c.name }))} />
        </Row>
      </Section>

      <Section title="Colour"><ColorFields form={form} /></Section>

      <Section title="Style">
        <span id={styleLabel} className="sr-only">Design style</span>
        <StyleCards compact input={validInput} value={input.style} onChange={pickStyle} labelId={styleLabel} />
      </Section>

      <Section title="Type">
        <Row label="Typeface pairing" htmlFor={typeId} hint={typography?.description}>
          <Select id={typeId} selectSize="sm" value={input.typography} onChange={(e) => update({ typography: e.target.value as TypographyPreference })} options={TYPOGRAPHY_PREFS.map((t) => ({ value: t.id, label: t.name }))} />
        </Row>
        <Row label="Density" hint={density?.description}>
          <SegmentedControl<Density> ariaLabel="Density" className={full} value={input.density} onChange={(d) => update({ density: d })} options={DENSITIES.map((d) => ({ value: d.id, label: d.name }))} />
        </Row>
      </Section>

      <Section title="Themes and contrast">
        {/* Both themes are always generated; the preference only decides which one opens first */}
        <Row label="Opens in" hint="Light and dark are both created.">
          <SegmentedControl<ThemePreference> ariaLabel="Theme the system opens in" className={full} value={input.themePreference === 'dark' ? 'dark' : 'light'} onChange={(t) => update({ themePreference: t })} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </Row>
        <Row label="Contrast target" hint={input.accessibility === 'aaa' ? 'AAA: 7:1 for body text.' : 'AA: 4.5:1 for body text. The usual product target.'}>
          <SegmentedControl<AccessibilityTarget> ariaLabel="Contrast target" className={full} value={input.accessibility} onChange={(a) => update({ accessibility: a })} options={[{ value: 'aa', label: 'AA' }, { value: 'aaa', label: 'AAA' }]} />
        </Row>
      </Section>
    </div>
  )
}
