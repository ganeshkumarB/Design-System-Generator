/** Names that appear more than once (case-insensitive, trimmed) */
export function duplicateNames(items: { name: string }[]): Set<string> {
  const seen = new Map<string, number>()
  for (const it of items) {
    const key = it.name.trim().toLowerCase()
    seen.set(key, (seen.get(key) ?? 0) + 1)
  }
  return new Set([...seen.entries()].filter(([, n]) => n > 1).map(([k]) => k))
}

export function nameError(name: string, dupes: Set<string>): string | undefined {
  const t = name.trim()
  if (!t) return 'Name is required'
  if (!/^[a-z0-9][a-z0-9-]*$/i.test(t)) return 'Use letters, numbers and hyphens'
  if (dupes.has(t.toLowerCase())) return 'Duplicate name'
  return undefined
}
