import type { DesignSystem, Theme } from '../../types/designSystem'
import type { StyleProps } from '../types/component.types'
import { Field, Select, Switch } from '../../components/common'
import { TokenField } from './TokenField'
import { GradientField } from './GradientField'

function SelectField<T extends string>({ value, options, onChange, id, label }: { value: T | undefined; options: Array<{ value: T | ''; label: string }>; onChange: (v: T | undefined) => void; id: string; label: string }) {
  return <Field label={label} htmlFor={id}><Select id={id} selectSize="sm" value={value ?? ''} onChange={(e) => onChange((e.target.value || undefined) as T | undefined)} options={options} /></Field>
}

const NO_TOKENS: [] = []

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="flex flex-col gap-2"><h4 className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-4">{title}</h4>{children}</section>
}

/** Every StyleProps field, grouped; `value` is one layer (variant base/md/lg, size, node, or a state override) */
export function StyleFields({ value, onChange, ds, theme, idPrefix, compact }: { value: StyleProps; onChange: (patch: Partial<StyleProps>) => void; ds: DesignSystem; theme: Theme; idPrefix: string; compact?: boolean }) {
  const p = (k: keyof StyleProps) => (v: string | undefined) => onChange({ [k]: v } as Partial<StyleProps>)
  return (
    <div className="flex flex-col gap-4">
      {!compact && (
        <Section title="Layout">
          <div className="grid grid-cols-2 gap-2">
            <SelectField value={value.display} options={[{ value: '', label: 'inherit' }, { value: 'flex', label: 'flex' }, { value: 'inline-flex', label: 'inline-flex' }, { value: 'grid', label: 'grid' }, { value: 'block', label: 'block' }, { value: 'inline-block', label: 'inline-block' }]} onChange={p('display')} id={`${idPrefix}-display`} label='Display' />
            <SelectField value={value.direction} options={[{ value: '', label: 'inherit' }, { value: 'row', label: 'row' }, { value: 'column', label: 'column' }]} onChange={p('direction')} id={`${idPrefix}-dir`} label='Direction' />
            <SelectField value={value.justify} options={[{ value: '', label: 'inherit' }, { value: 'start', label: 'start' }, { value: 'center', label: 'center' }, { value: 'end', label: 'end' }, { value: 'space-between', label: 'space-between' }, { value: 'space-around', label: 'space-around' }]} onChange={p('justify')} id={`${idPrefix}-justify`} label='Justify' />
            <SelectField value={value.align} options={[{ value: '', label: 'inherit' }, { value: 'start', label: 'start' }, { value: 'center', label: 'center' }, { value: 'end', label: 'end' }, { value: 'stretch', label: 'stretch' }, { value: 'baseline', label: 'baseline' }]} onChange={p('align')} id={`${idPrefix}-align`} label='Align' />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <TokenField label="Gap" value={value.gap} onChange={p('gap')} ds={ds} theme={theme} categories={['Spacing']} />
            <Field label="Grid columns" htmlFor={`${idPrefix}-cols`}><Select id={`${idPrefix}-cols`} selectSize="sm" value={String(value.gridColumns ?? '')} onChange={(e) => onChange({ gridColumns: e.target.value ? Number(e.target.value) : undefined })} options={[{ value: '', label: 'auto' }, ...[1, 2, 3, 4, 6, 12].map((n) => ({ value: String(n), label: String(n) }))]} /></Field>
          </div>
          <Switch checked={!!value.wrap} onChange={(v) => onChange({ wrap: v || undefined })} label="Wrap children" />
        </Section>
      )}
      <Section title="Size">
        <div className="grid grid-cols-2 gap-2">
          <TokenField label="Width" value={value.width} onChange={p('width')} ds={ds} theme={theme} categories={['Sizing', 'Spacing', 'Layout']} placeholder="auto / 100% / {sizing.…}" />
          <TokenField label="Height" value={value.height} onChange={p('height')} ds={ds} theme={theme} categories={['Sizing']} />
          <TokenField label="Min height" value={value.minHeight} onChange={p('minHeight')} ds={ds} theme={theme} categories={['Sizing']} />
          <TokenField label="Max width" value={value.maxWidth} onChange={p('maxWidth')} ds={ds} theme={theme} categories={['Layout']} />
        </div>
      </Section>
      <Section title="Spacing">
        <div className="grid grid-cols-2 gap-2">
          <TokenField label="Padding" value={value.padding} onChange={p('padding')} ds={ds} theme={theme} categories={['Spacing']} placeholder="{spacing.3} {spacing.4}" />
          <TokenField label="Margin" value={value.margin} onChange={p('margin')} ds={ds} theme={theme} categories={['Spacing']} />
        </div>
      </Section>
      <Section title="Appearance">
        <div className="grid grid-cols-2 gap-2">
          <TokenField label="Background" value={value.background} onChange={p('background')} ds={ds} theme={theme} categories={['Colors']} swatch />
          <TokenField label="Text colour" value={value.color} onChange={p('color')} ds={ds} theme={theme} categories={['Colors']} swatch />
          <TokenField label="Border colour" value={value.borderColor} onChange={p('borderColor')} ds={ds} theme={theme} categories={['Colors']} swatch />
          <TokenField label="Border width" value={value.borderWidth} onChange={p('borderWidth')} ds={ds} theme={theme} categories={['Borders']} />
          <SelectField value={value.borderStyle} options={[{ value: '', label: 'inherit' }, { value: 'solid', label: 'solid' }, { value: 'dashed', label: 'dashed' }, { value: 'none', label: 'none' }]} onChange={p('borderStyle')} id={`${idPrefix}-bstyle`} label='Border style' />
          <TokenField label="Radius" value={value.radius} onChange={p('radius')} ds={ds} theme={theme} categories={['Radius']} />
          <TokenField label="Shadow" value={value.shadow} onChange={p('shadow')} ds={ds} theme={theme} categories={['Shadows']} />
          <TokenField label="Opacity" value={value.opacity} onChange={p('opacity')} ds={ds} theme={theme} categories={['Opacity']} />
        </div>
        <GradientField value={value.backgroundGradient} onChange={(g) => onChange({ backgroundGradient: g })} ds={ds} theme={theme} idPrefix={idPrefix} />
      </Section>
      <Section title="Effects and focus">
        <div className="grid grid-cols-2 gap-2">
          <TokenField label="Backdrop filter" value={value.backdropFilter} onChange={p('backdropFilter')} ds={ds} theme={theme} categories={NO_TOKENS} placeholder="blur(12px) saturate(140%)" />
          <TokenField label="Transform" value={value.transform} onChange={p('transform')} ds={ds} theme={theme} categories={NO_TOKENS} placeholder="translateY(-1px)" />
          <TokenField label="Transition" value={value.transition} onChange={p('transition')} ds={ds} theme={theme} categories={NO_TOKENS} placeholder="transform 150ms ease" />
          <SelectField value={value.textDecoration} options={[{ value: '', label: 'inherit' }, { value: 'none', label: 'none' }, { value: 'underline', label: 'underline' }]} onChange={p('textDecoration')} id={`${idPrefix}-tdeco`} label='Text decoration' />
          <TokenField label="Outline" value={value.outline} onChange={p('outline')} ds={ds} theme={theme} categories={['Colors', 'Borders']} placeholder="2px solid {color.focus.ring}" />
          <TokenField label="Outline offset" value={value.outlineOffset} onChange={p('outlineOffset')} ds={ds} theme={theme} categories={['Spacing', 'Borders']} placeholder="2px" />
        </div>
        <p className="text-[11.5px] leading-[1.45] text-ink-4">Glass needs a translucent background, for example color-mix(in srgb, {'{color.surface.default}'} 60%, transparent). A glow is a shadow with a colour token inside it. Transitions only run when the viewer allows motion.</p>
      </Section>
      <Section title="Typography">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Type style" htmlFor={`${idPrefix}-type`}><Select id={`${idPrefix}-type`} selectSize="sm" value={value.typography ?? ''} onChange={(e) => onChange({ typography: e.target.value || undefined })} options={[{ value: '', label: 'inherit' }, ...ds.typography.styles.map((s) => ({ value: s.id, label: `${s.name} · ${s.fontSize}px` }))]} /></Field>
          <TokenField label="Font weight" value={value.fontWeight} onChange={p('fontWeight')} ds={ds} theme={theme} categories={['Typography']} placeholder="600 or {text.label.weight}" />
          <SelectField value={value.textAlign} options={[{ value: '', label: 'inherit' }, { value: 'left', label: 'left' }, { value: 'center', label: 'center' }, { value: 'right', label: 'right' }]} onChange={p('textAlign')} id={`${idPrefix}-talign`} label='Text align' />
          <TokenField label="Icon size" value={value.iconSize} onChange={p('iconSize')} ds={ds} theme={theme} categories={['Sizing']} />
        </div>
      </Section>
    </div>
  )
}
