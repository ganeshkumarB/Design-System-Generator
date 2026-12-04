/**
 * Edits to the imported components of a codebase system. Pure: each function takes a system and
 * returns a new one. A component's visual values live in its component tokens, so editing a slot,
 * replacing the component or undoing a replace changes those tokens, and every export follows.
 * Nothing here touches product code; a replace is a decision recorded in the system.
 */
import type { ComponentReplacement, ComponentSlotKey, DesignSystem, ImportedComponent } from '../types/designSystem'

const withComponent = (ds: DesignSystem, id: string, fn: (c: ImportedComponent) => ImportedComponent): DesignSystem => ({
  ...ds,
  components: (ds.components ?? []).map((c) => (c.id === id ? fn(c) : c)),
})

const setTokens = (ds: DesignSystem, values: Record<string, string>): DesignSystem => ({
  ...ds,
  componentTokens: ds.componentTokens.map((t) => (Object.hasOwn(values, t.name) ? { ...t, value: values[t.name] } : t)),
})

export function findImported(ds: Pick<DesignSystem, 'components'>, id: string): ImportedComponent | undefined {
  return ds.components?.find((c) => c.id === id)
}

/** Current value of a slot's token */
export function slotValue(ds: DesignSystem, token: string): string | undefined {
  return ds.componentTokens.find((t) => t.name === token)?.value
}

export function setSlot(ds: DesignSystem, componentId: string, key: ComponentSlotKey, value: string): DesignSystem {
  const slot = findImported(ds, componentId)?.slots.find((s) => s.key === key)
  return slot ? setTokens(ds, { [slot.token]: value }) : ds
}

/** Restores the values the import set; one slot, or all of them */
export function resetToDetected(ds: DesignSystem, componentId: string, key?: ComponentSlotKey): DesignSystem {
  const c = findImported(ds, componentId)
  if (!c) return ds
  const slots = key ? c.slots.filter((s) => s.key === key) : c.slots
  return setTokens(ds, Object.fromEntries(slots.map((s) => [s.token, s.detected])))
}

/** Slots whose value differs from what the import detected */
export function editedSlots(ds: DesignSystem, c: ImportedComponent): ComponentSlotKey[] {
  return c.slots.filter((s) => slotValue(ds, s.token) !== s.detected).map((s) => s.key)
}

/** A person looked at the reasons and kept the component as it is */
export function markReady(ds: DesignSystem, componentId: string): DesignSystem {
  return withComponent(ds, componentId, (c) => ({ ...c, status: 'ready' }))
}

export function markForReview(ds: DesignSystem, componentId: string): DesignSystem {
  return withComponent(ds, componentId, (c) => ({ ...c, status: 'review' }))
}

const strip = (c: ImportedComponent): NonNullable<ImportedComponent['replacedFrom']> => {
  const { replacedFrom: _f, replacement: _r, replacedTokens: _t, ...rest } = c
  return rest
}

/**
 * Replaces a component in the system. `slots` are the replacement's values for this component's
 * slots; they overwrite the slot tokens. The component as it was before its first replace, and
 * its token values, are kept so `revertReplacement` can bring both back. Replacing a replaced
 * component again still reverts to the original import.
 */
export function replaceComponent(ds: DesignSystem, componentId: string, replacement: ComponentReplacement, slots: Partial<Record<ComponentSlotKey, string>> = {}): DesignSystem {
  const c = findImported(ds, componentId)
  if (!c) return ds
  const before = c.replacedTokens ?? c.slots.map((s) => ({ name: s.token, value: slotValue(ds, s.token) ?? s.detected }))
  const values: Record<string, string> = {}
  for (const s of c.slots) if (slots[s.key] !== undefined) values[s.token] = slots[s.key]!
  const next = withComponent(ds, componentId, (x) => ({
    ...x,
    status: 'replaced',
    replacement,
    replacedFrom: x.replacedFrom ?? strip(x),
    replacedTokens: before,
  }))
  return setTokens(next, values)
}

/** Undoes a replace: the component, its status and its token values return to what they were before it */
export function revertReplacement(ds: DesignSystem, componentId: string): DesignSystem {
  const c = findImported(ds, componentId)
  if (!c?.replacedFrom) return ds
  const restored = withComponent(ds, componentId, () => ({ ...c.replacedFrom! }))
  return setTokens(restored, Object.fromEntries((c.replacedTokens ?? []).map((t) => [t.name, t.value])))
}
