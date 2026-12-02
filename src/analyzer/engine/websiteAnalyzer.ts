/**
 * Website inspection without a backend. The default adapter fetches the page
 * under the browser's CORS rules and reads whatever HTML and CSS the origin
 * permits; it cannot compute styles or render. A second adapter describes how
 * a local inspection service would plug in, and stays unavailable until one
 * is configured. Nothing here pretends to have seen a page it could not load.
 */
import type { CountedValue, WebsiteAnalysisOutcome, WebsiteInspection, WebsiteInspectionAdapter } from '../types/analyzer.types'
import { normalizeHex } from '../utils/colorConversion'

export function validateUrl(value: string): { ok: true; url: URL } | { ok: false; message: string } {
  const v = value.trim()
  if (!v) return { ok: false, message: 'Enter a website address.' }
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, message: 'Only http and https addresses can be analysed.' }
    if (!u.hostname.includes('.') && u.hostname !== 'localhost') return { ok: false, message: 'That does not look like a reachable host name.' }
    return { ok: true, url: u }
  } catch {
    return { ok: false, message: 'Enter a full address such as https://example.com.' }
  }
}

const COLOR_RE = /#(?:[0-9a-f]{3}){1,2}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/gi
const FONT_RE = /font-family\s*:\s*([^;}"']+(?:"[^"]*"[^;}]*|'[^']*'[^;}]*)*)/gi
const SIZE_RE = /font-size\s*:\s*(\d+(?:\.\d+)?)(px|rem|em)/gi
const RADIUS_RE = /border-radius\s*:\s*(\d+(?:\.\d+)?)px/gi
const SHADOW_RE = /box-shadow\s*:\s*([^;}]+)/gi
const MAXW_RE = /max-width\s*:\s*(\d+(?:\.\d+)?)px/gi

function count<T>(map: Map<T, number>, key: T, n = 1) { map.set(key, (map.get(key) ?? 0) + n) }
const toCounted = <T,>(map: Map<T, number>): CountedValue<T>[] => [...map.entries()].map(([value, c]) => ({ value, count: c })).sort((a, b) => b.count - a.count)

/** Normalise rgb()/hsl()/hex literals to lowercase hex where possible; keyword and alpha colours are kept as written */
function normaliseColor(raw: string): string | null {
  const v = raw.trim().toLowerCase()
  if (/^#(?:[0-9a-f]{3}){1,2}$/.test(v)) return normalizeHex(v)
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(v)
  if (rgb) return `#${[rgb[1], rgb[2], rgb[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join('')}`
  return v.startsWith('hsl') ? v : null
}

function scanCss(css: string, source: WebsiteInspection['colors'][number]['source'], acc: Accumulator) {
  for (const m of css.matchAll(COLOR_RE)) { const c = normaliseColor(m[0]); if (c) count(acc.colors, `${source}|${c}`) }
  for (const m of css.matchAll(FONT_RE)) for (const fam of m[1].split(',')) { const f = fam.trim().replace(/^["']|["']$/g, ''); if (f && !/^(inherit|initial|unset|var\()/.test(f)) count(acc.fonts, f) }
  for (const m of css.matchAll(SIZE_RE)) { const n = Number(m[1]); const px = m[2] === 'px' ? n : n * 16; if (px >= 8 && px <= 120) count(acc.sizes, Math.round(px * 2) / 2) }
  for (const m of css.matchAll(RADIUS_RE)) { const n = Number(m[1]); if (n <= 64) count(acc.radii, n) }
  for (const m of css.matchAll(SHADOW_RE)) { const s = m[1].trim(); if (s !== 'none' && acc.shadows.size < 12) acc.shadows.add(s) }
  for (const m of css.matchAll(MAXW_RE)) { const n = Number(m[1]); if (n >= 320 && n <= 2400) count(acc.maxw, n) }
}

interface Accumulator { colors: Map<string, number>; fonts: Map<string, number>; sizes: Map<number, number>; radii: Map<number, number>; shadows: Set<string>; maxw: Map<number, number> }

async function fetchText(url: string, signal?: AbortSignal): Promise<{ ok: true; text: string; contentType: string } | { ok: false; reason: 'cors' | 'network' | 'http' }> {
  try {
    const res = await fetch(url, { mode: 'cors', redirect: 'follow', signal, headers: { Accept: 'text/html,text/css,*/*' } })
    if (!res.ok) return { ok: false, reason: 'http' }
    return { ok: true, text: await res.text(), contentType: res.headers.get('content-type') ?? '' }
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    // A CORS block surfaces as a TypeError with no status; the browser hides the detail on purpose
    return { ok: false, reason: typeof navigator !== 'undefined' && navigator.onLine === false ? 'network' : 'cors' }
  }
}

/** Default adapter: direct fetch, permitted HTML and linked CSS only */
export const corsFetchAdapter: WebsiteInspectionAdapter = {
  id: 'cors-fetch',
  name: 'Direct fetch (browser)',
  description: 'Loads the page with fetch() under the browser\'s cross-origin rules and reads the HTML and any stylesheets the origin allows. It cannot render the page or compute styles.',
  available: () => typeof fetch === 'function',
  async inspect(input, signal) {
    const v = validateUrl(input)
    if (!v.ok) return { ok: false, reason: 'invalid-url', message: v.message, adapter: 'cors-fetch' }
    const url = v.url.toString()
    const page = await fetchText(url, signal)
    if (!page.ok) {
      const message = page.reason === 'network'
        ? 'You appear to be offline, so the page could not be requested.'
        : page.reason === 'http'
          ? 'The server answered with an error status, so there is no page to read.'
          : 'The browser blocked this request: the site does not allow cross-origin reads (CORS). This is a browser rule, not a fault in the address. You can analyse a screenshot of the page instead, or enter the brand details by hand.'
      return { ok: false, reason: page.reason === 'network' ? 'network' : 'cors', message, adapter: 'cors-fetch' }
    }
    if (!/html/i.test(page.contentType) && !/<html|<!doctype/i.test(page.text.slice(0, 2000))) return { ok: false, reason: 'not-html', message: 'The address returned something other than an HTML page.', adapter: 'cors-fetch' }

    const acc: Accumulator = { colors: new Map(), fonts: new Map(), sizes: new Map(), radii: new Map(), shadows: new Set(), maxw: new Map() }
    const doc = new DOMParser().parseFromString(page.text, 'text/html')
    const title = doc.querySelector('title')?.textContent?.trim() || null
    const themeColor = normaliseColor(doc.querySelector('meta[name="theme-color"]')?.getAttribute('content') ?? '')
    if (themeColor) count(acc.colors, `meta|${themeColor}`, 50)
    for (const el of Array.from(doc.querySelectorAll('style'))) scanCss(el.textContent ?? '', 'style-tag', acc)
    for (const el of Array.from(doc.querySelectorAll('[style]'))) scanCss(el.getAttribute('style') ?? '', 'inline-style', acc)

    const links = Array.from(doc.querySelectorAll('link[rel~="stylesheet"][href]')).map((l) => l.getAttribute('href')!).slice(0, 12)
    let fetched = 0, blocked = 0
    await Promise.all(links.map(async (href) => {
      try {
        const abs = new URL(href, url).toString()
        const css = await fetchText(abs, signal)
        if (css.ok) { fetched++; scanCss(css.text, 'stylesheet', acc) } else blocked++
      } catch { blocked++ }
    }))

    const colors = [...acc.colors.entries()].map(([k, c]) => { const [source, value] = k.split('|') as [WebsiteInspection['colors'][number]['source'], string]; return { value, count: c, source } }).sort((a, b) => b.count - a.count).slice(0, 40)
    const inspection: WebsiteInspection = {
      url, title, themeColor, colors,
      fontFamilies: toCounted(acc.fonts).slice(0, 12),
      fontSizesPx: toCounted(acc.sizes).slice(0, 16),
      radiiPx: toCounted(acc.radii).slice(0, 10),
      shadows: [...acc.shadows],
      maxWidthsPx: toCounted(acc.maxw).slice(0, 8),
      stylesheets: { found: links.length, fetched, blocked },
      computed: false,
      fetchedAt: new Date().toISOString(),
    }
    return { ok: true, inspection, adapter: 'cors-fetch' }
  },
}

/**
 * Placeholder for a local inspection service (for example a small Node or
 * Playwright process on localhost) that could render pages and return computed
 * styles. It reports itself unavailable until an endpoint is configured; no
 * paid or hosted dependency is involved.
 */
export function localServiceAdapter(endpoint: string | null): WebsiteInspectionAdapter {
  return {
    id: 'local-service',
    name: 'Local inspection service',
    description: 'A browser-based inspector running on your machine could render the page and return computed styles. Configure its endpoint to enable it.',
    available: () => !!endpoint,
    async inspect(input, signal) {
      if (!endpoint) return { ok: false, reason: 'adapter-unavailable', message: 'No local inspection service is configured.', adapter: 'local-service' }
      const v = validateUrl(input)
      if (!v.ok) return { ok: false, reason: 'invalid-url', message: v.message, adapter: 'local-service' }
      try {
        const res = await fetch(`${endpoint.replace(/\/$/, '')}/inspect?url=${encodeURIComponent(v.url.toString())}`, { signal })
        if (!res.ok) return { ok: false, reason: 'network', message: `The local service answered ${res.status}.`, adapter: 'local-service' }
        const inspection = (await res.json()) as WebsiteInspection
        return { ok: true, inspection: { ...inspection, computed: true, fetchedAt: new Date().toISOString() }, adapter: 'local-service' }
      } catch {
        return { ok: false, reason: 'network', message: 'The local inspection service did not respond.', adapter: 'local-service' }
      }
    },
  }
}

export const LOCAL_SERVICE_KEY = 'dsg.analyzer.localService'

export function adapters(): WebsiteInspectionAdapter[] {
  let endpoint: string | null = null
  try { endpoint = localStorage.getItem(LOCAL_SERVICE_KEY) } catch { /* no storage */ }
  return [corsFetchAdapter, localServiceAdapter(endpoint)]
}

/** Tries adapters in order and returns the first success, else the most informative failure */
export async function analyzeWebsite(input: string, signal?: AbortSignal): Promise<WebsiteAnalysisOutcome> {
  const v = validateUrl(input)
  if (!v.ok) return { ok: false, reason: 'invalid-url', message: v.message, adapter: 'none' }
  let last: WebsiteAnalysisOutcome | null = null
  for (const a of adapters()) {
    if (!a.available()) continue
    const out = await a.inspect(v.url.toString(), signal)
    if (out.ok) return out
    if (!last || last.reason === 'adapter-unavailable') last = out
  }
  return last ?? { ok: false, reason: 'adapter-unavailable', message: 'No inspection method is available in this browser.', adapter: 'none' }
}
