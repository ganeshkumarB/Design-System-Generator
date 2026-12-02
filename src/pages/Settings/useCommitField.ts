import { useState, type ChangeEvent, type KeyboardEvent } from 'react'

/**
 * A text field that stores its value when it loses focus or Enter is pressed;
 * Escape restores the stored value. `commit` returns what was actually stored,
 * which may differ from what was typed (trimmed, cleaned, replaced by a default).
 * Focus stays in the field on Enter, so keyboard users keep their place.
 */
export function useCommitField(value: string, commit: (typed: string) => string) {
  const [draft, setDraft] = useState(value)
  const [synced, setSynced] = useState(value)
  // The stored value changed (here or elsewhere, e.g. the profile dialog): show it
  if (value !== synced) {
    setSynced(value)
    setDraft(value)
  }
  const apply = () => { if (draft !== value) setDraft(commit(draft)) }
  return {
    draft,
    inputProps: {
      value: draft,
      onChange: (e: ChangeEvent<HTMLInputElement>) => setDraft(e.target.value),
      onBlur: apply,
      onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') apply()
        else if (e.key === 'Escape' && draft !== value) setDraft(value)
      },
    },
  }
}
