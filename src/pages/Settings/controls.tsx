import { Input, Select, type InputProps } from '../../components/common'
import { cx } from '../../utils/format'
import { useCommitField } from './useCommitField'

/** Width shared by selects and text inputs in setting rows: full width when stacked */
export const CONTROL_WIDTH = 'w-full @xl:w-[260px]'

/** A native select whose values keep their type, so callers never cast `event.target.value` */
export function ChoiceSelect<T extends string | number>({ id, value, options, onChange, disabled, describedBy, className }: {
  id: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
  disabled?: boolean
  describedBy?: string
  className?: string
}) {
  return (
    <Select
      id={id}
      value={String(value)}
      disabled={disabled}
      aria-describedby={describedBy}
      className={cx(CONTROL_WIDTH, className)}
      options={options.map((o) => ({ value: String(o.value), label: o.label }))}
      onChange={(e) => {
        const next = options.find((o) => String(o.value) === e.target.value)
        if (next) onChange(next.value)
      }}
    />
  )
}

/** Text input that stores its value on blur or Enter; see `useCommitField` */
export function CommitInput({ value, onCommit, className, ...rest }: Omit<InputProps, 'value' | 'onChange' | 'onBlur' | 'onKeyDown'> & {
  value: string
  onCommit: (typed: string) => string
}) {
  const field = useCommitField(value, onCommit)
  return <Input {...rest} {...field.inputProps} className={cx(CONTROL_WIDTH, className)} />
}
