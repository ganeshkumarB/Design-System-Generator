import type { SystemTemplate } from '../../templates/systemTemplates'

/** The template's two seed colours as a compact mark; decorative, the name carries the meaning */
export function TemplateSwatches({ template, size = 28 }: { template: SystemTemplate; size?: number }) {
  const secondary = template.input.secondaryColor
  return (
    <span aria-hidden className="relative block shrink-0 overflow-hidden rounded-[8px] border border-line" style={{ width: size, height: size, background: template.input.primaryColor }}>
      {secondary && <span className="absolute bottom-0 right-0 block" style={{ width: size * 0.45, height: size * 0.45, background: secondary, borderTopLeftRadius: 5 }} />}
    </span>
  )
}
