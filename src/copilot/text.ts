/** Small text helpers for the copilot's rule-based reading of prompts */

/** One fact read from a prompt and the words it was read from */
export interface Evidence { field: string; value: string; phrase: string }

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The first of `phrases` that appears in `text` as whole words (case-insensitive), as written in `text` */
export function findPhrase(text: string, phrases: string[]): string | null {
  for (const p of phrases) {
    const m = new RegExp(`(^|[^a-z0-9])(${escape(p)})(?=$|[^a-z0-9])`, 'i').exec(text)
    if (m) return m[2]
  }
  return null
}

export const hasPhrase = (text: string, phrases: string[]) => findPhrase(text, phrases) !== null

const STOP = new Set(('a an the and or of to for in on with without by from into onto at as is are be it its this that these those my our your their me us i we you ' +
  'create make build add give generate design need want please can could would should show me new one some any all each every which what where who how many much ' +
  'component components something thing like such also just very more less than then so has have having using use used get set up').split(' '))

/** Words of `text` that are not stop words and are not part of any `used` phrase */
export function leftoverWords(text: string, used: string[]): string[] {
  const usedWords = new Set(used.flatMap((u) => u.toLowerCase().split(/[^a-z0-9#-]+/)).filter(Boolean))
  const words = text.toLowerCase().replace(/["“”'‘’][^"“”'‘’]*["“”'‘’]/g, ' ').split(/[^a-z0-9#-]+/).filter(Boolean)
  return [...new Set(words.filter((w) => w.length > 2 && !STOP.has(w) && !usedWords.has(w) && !/^\d+$/.test(w)))]
}

/** `1.25`, `25%`, `20 percent` → a multiplier; "increase" and "decrease" pick the direction */
export function readFactor(text: string): { factor: number; phrase: string } | null {
  const pct = /(\d+(?:\.\d+)?)\s*(?:%|percent)/i.exec(text)
  const down = /\b(decrease|reduce|shrink|tighten|tighter|smaller|less|lower|denser|compact)\b/i.test(text)
  if (pct) {
    const p = Number(pct[1]) / 100
    return { factor: down ? 1 - p : 1 + p, phrase: pct[0] }
  }
  const times = /(?:by|to|x)\s*(\d+(?:\.\d+)?)\s*(?:x|times)?/i.exec(text)
  if (times && Number(times[1]) > 0 && Number(times[1]) <= 4) {
    const n = Number(times[1])
    return { factor: down && n > 1 ? 1 / n : n, phrase: times[0] }
  }
  return null
}

/** Named colours a prompt can use for a hue */
export const NAMED_COLOURS: Record<string, string> = {
  red: '#dc2626', crimson: '#be123c', rose: '#e11d48', pink: '#db2777', magenta: '#c026d3', purple: '#9333ea', violet: '#7c3aed', indigo: '#4f46e5',
  blue: '#2563eb', navy: '#1e3a8a', sky: '#0284c7', cyan: '#0891b2', teal: '#0d9488', turquoise: '#14b8a6', emerald: '#059669', green: '#16a34a',
  lime: '#65a30d', olive: '#4d7c0f', yellow: '#ca8a04', amber: '#d97706', gold: '#b45309', orange: '#ea580c', coral: '#f97316', brown: '#92400e',
  slate: '#475569', gray: '#4b5563', grey: '#4b5563', black: '#111827', charcoal: '#1f2937',
}

/** A hex colour or a named colour in `text` */
export function readColour(text: string): { hex: string; phrase: string } | null {
  const hex = /#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/i.exec(text)
  if (hex) {
    const v = hex[0].length === 4 ? `#${hex[0].slice(1).split('').map((c) => c + c).join('')}` : hex[0]
    return { hex: v.toLowerCase(), phrase: hex[0] }
  }
  const name = findPhrase(text, Object.keys(NAMED_COLOURS))
  return name ? { hex: NAMED_COLOURS[name.toLowerCase()], phrase: name } : null
}
