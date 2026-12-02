import { useId } from 'react'
import type { AccessibilityTarget, Density, ProductCategory, ThemePreference, TypographyPreference } from '../../types/designSystem'
import { CATEGORIES, DENSITIES, TYPOGRAPHY_PREFS } from '../../engine/generator'
import { Field, SectionTitle, Select, SegmentedControl } from '../../components/common'
import { ColorFields } from './ColorFields'
import { BrandNameField } from './ModeBlocks'
import { StyleCards } from './StyleCards'
import type { GeneratorForm } from './useGeneratorForm'

const A11Y_HINT: Record<AccessibilityTarget, string> = {
  aa: 'AA: 4.5:1 for body text, 3:1 for large text and UI parts. The usual product target.',
  aaa: 'AAA: 7:1 for body text, 4.5:1 for large text. Text tokens are pushed darker or lighter to reach it.',
}

/** Shared configuration below every input mode. Colour and brand-name fields move into the mode block where that mode owns them. */
export function ConfigSection({ form, showBrandName, showColors }: { form: GeneratorForm; showBrandName: boolean; showColors: boolean }) {
  const { input, validInput, update } = form
  const categoryId = useId()
  const typographyId = useId()
  const styleLabelId = useId()
  const category = CATEGORIES.find((c) => c.id === input.category)
  const density = DENSITIES.find((d) => d.id === input.density)
  const typography = TYPOGRAPHY_PREFS.find((t) => t.id === input.typography)

  return (
    <section aria-labelledby="config-title" className="flex flex-col gap-5">
      <SectionTitle className="mb-0"><span id="config-title">Configuration</span></SectionTitle>

      {showBrandName && <BrandNameField form={form} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Product category" htmlFor={categoryId} hint={category?.hint}>
          <Select id={categoryId} value={input.category} onChange={(e) => update({ category: e.target.value as ProductCategory })} options={CATEGORIES.map((c) => ({ value: c.id, label: c.name }))} />
        </Field>
        <Field label="Typography" htmlFor={typographyId} hint={typography?.description}>
          <Select id={typographyId} value={input.typography} onChange={(e) => update({ typography: e.target.value as TypographyPreference })} options={TYPOGRAPHY_PREFS.map((t) => ({ value: t.id, label: t.name }))} />
        </Field>
      </div>

      <div className="flex flex-col gap-1.5">
        <p id={styleLabelId} className="text-[12.5px] font-medium text-ink-2">Design style</p>
        <StyleCards input={validInput} value={input.style} onChange={(style) => update({ style })} labelId={styleLabelId} />
        <p className="text-[12px] text-ink-3">Sets radii, shadow depth, status chroma and how the secondary colour is derived.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Density" hint={density?.description}>
          <SegmentedControl<Density>
            ariaLabel="Density"
            value={input.density}
            onChange={(density) => update({ density })}
            options={DENSITIES.map((d) => ({ value: d.id, label: d.name }))}
          />
        </Field>
        <Field label="Accessibility target" hint={A11Y_HINT[input.accessibility]}>
          <SegmentedControl<AccessibilityTarget>
            ariaLabel="Accessibility target"
            value={input.accessibility}
            onChange={(accessibility) => update({ accessibility })}
            options={[{ value: 'aa', label: 'AA' }, { value: 'aaa', label: 'AAA' }]}
          />
        </Field>
        <Field label="Theme preference" hint={input.themePreference === 'dark' ? 'Both themes are generated; dark opens first.' : 'Both themes are generated; light opens first.'}>
          <SegmentedControl<ThemePreference>
            ariaLabel="Theme preference"
            value={input.themePreference}
            onChange={(themePreference) => update({ themePreference })}
            options={[{ value: 'both', label: 'Light & dark' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]}
          />
        </Field>
      </div>

      {showColors && <ColorFields form={form} />}
    </section>
  )
}
