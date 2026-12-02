import type { FontSlot, Typography } from '../../types/designSystem'
import { useDesignSystem } from '../../store/designSystemStore'
import { preloadFont } from '../../hooks/useFontLoader'
import { Card, Field } from '../../components/common'
import { FontSelect } from './FontSelect'

const SLOTS: { slot: FontSlot; label: string; hint: string }[] = [
  { slot: 'heading', label: 'Heading', hint: 'Display and Heading 1–4' },
  { slot: 'body', label: 'Body', hint: 'Body, caption and label styles' },
  { slot: 'mono', label: 'Mono', hint: 'Code, numbers in tables' },
]

export function FamiliesCard({ typography }: { typography: Typography }) {
  const { updateActive } = useDesignSystem()
  return (
    <Card title="Families" description="One family per slot. Type styles pick a slot, not a family, so swapping here updates every style.">
      <div className="flex flex-col gap-4">
        {SLOTS.map(({ slot, label, hint }) => (
          <Field key={slot} label={label} htmlFor={`font-${slot}`} hint={hint}>
            <FontSelect
              id={`font-${slot}`}
              value={typography[slot].family}
              onChange={(choice) => {
                preloadFont(choice.googleQuery)
                updateActive((ds) => ({ ...ds, typography: { ...ds.typography, [slot]: choice } }))
              }}
            />
          </Field>
        ))}
      </div>
    </Card>
  )
}
