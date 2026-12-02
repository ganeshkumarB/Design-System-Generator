import { useId } from 'react'
import type { AccessibilityTarget, Density, ProductCategory, ThemePreference, TypographyPreference } from '../../types/designSystem'
import { CATEGORIES, DENSITIES, TYPOGRAPHY_PREFS } from '../../engine/generator'
import { Field, Select, SegmentedControl } from '../../components/common'
import { ColorFields } from './ColorFields'
import { BrandNameField } from './ModeBlocks'
import { StyleCards } from './StyleCards'
import type { GeneratorForm } from './useGeneratorForm'

const A11Y_HINT: Record<AccessibilityTarget, string> = {
  aa: 'AA: 4.5:1 for body text, 3:1 for large text and UI parts. The usual product target.',
  aaa: 'AAA: 7:1 for body text, 4.5:1 for large text. Text tokens are pushed darker or lighter to reach it.',
}

/** Step 1 fields shared by every input mode: name (where the mode does not own it) and category */
export function ProductFields({ form, showBrandName }: { form: GeneratorForm; showBrandName: boolean }) {
  const { input, update } = form
  const categoryId = useId()
  const category = CATEGORIES.find((c) => c.id === input.category)
  return (
    <div className="grid gap-4 @md:grid-cols-2">
      {showBrandName && <BrandNameField form={form} />}
      <Field label="Product category" htmlFor={categoryId} hint={category?.hint}>
        <Select id={categoryId} value={input.category} onChange={(e) => update({ category: e.target.value as ProductCategory })} options={CATEGORIES.map((c) => ({ value: c.id, label: c.name }))} />
      </Field>
    </div>
  )
}

/** Step 2: everything about the look. Colour fields move into the mode block where that mode owns them. */
export function StyleFields({ form, showColors }: { form: GeneratorForm; showColors: boolean }) {
  const { input, validInput, update } = form
  const typographyId = useId()
  const styleLabelId = useId()
  const density = DENSITIES.find((d) => d.id === input.density)
  const typography = TYPOGRAPHY_PREFS.find((t) => t.id === input.typography)

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <p id={styleLabelId} className="text-[12.5px] font-medium text-ink-2">Design style</p>
        <StyleCards input={validInput} value={input.style} onChange={(style) => update({ style })} labelId={styleLabelId} />
        <p className="text-[12px] text-ink-3">Sets radii, shadow depth, status chroma and how the secondary colour is derived.</p>
      </div>

      {showColors && <ColorFields form={form} />}

      <div className="grid gap-4 @md:grid-cols-2">
        <Field label="Typography" htmlFor={typographyId} hint={typography?.description}>
          <Select id={typographyId} value={input.typography} onChange={(e) => update({ typography: e.target.value as TypographyPreference })} options={TYPOGRAPHY_PREFS.map((t) => ({ value: t.id, label: t.name }))} />
        </Field>
        <Field label="Density" hint={density?.description}>
          <SegmentedControl<Density>
            ariaLabel="Density"
            value={input.density}
            onChange={(density) => update({ density })}
            options={DENSITIES.map((d) => ({ value: d.id, label: d.name }))}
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
        <Field label="Accessibility target" hint={A11Y_HINT[input.accessibility]}>
          <SegmentedControl<AccessibilityTarget>
            ariaLabel="Accessibility target"
            value={input.accessibility}
            onChange={(accessibility) => update({ accessibility })}
            options={[{ value: 'aa', label: 'AA' }, { value: 'aaa', label: 'AAA' }]}
          />
        </Field>
      </div>
    </div>
  )
}
