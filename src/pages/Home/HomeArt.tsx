/**
 * Home's illustrations: soft 3D objects, glossy gradients with a top highlight and a soft shadow.
 * All decorative (aria-hidden at the call site). Gradient ids are prefixed per drawing because
 * SVG ids are document-wide.
 */

/**
 * Each object casts its own shadow in its own colour: a wide, soft tinted bloom below it and a
 * tight contact shadow for depth. A grey shadow over a whole group reads as dirt, not light.
 */
const SHADOW = (id: string, color: string, strength = 1, size = 1) => (
  <filter id={id} x="-60%" y="-60%" width="220%" height="240%" colorInterpolationFilters="sRGB">
    <feDropShadow dx="0" dy={14 * size} stdDeviation={11 * size} floodColor={color} floodOpacity={0.34 * strength} />
    <feDropShadow dx="0" dy="2" stdDeviation="1.5" floodColor={color} floodOpacity={0.18 * strength} />
  </filter>
)

/** A glossy sheen across the top half of a shape */
const Sheen = ({ id }: { id: string }) => (
  <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stopColor="#fff" stopOpacity=".55" />
    <stop offset=".45" stopColor="#fff" stopOpacity="0" />
  </linearGradient>
)

const Grad = ({ id, from, to, angle = 'v' }: { id: string; from: string; to: string; angle?: 'v' | 'd' }) => (
  <linearGradient id={id} x1="0" y1="0" x2={angle === 'd' ? '1' : '0'} y2="1">
    <stop offset="0" stopColor={from} />
    <stop offset="1" stopColor={to} />
  </linearGradient>
)

/** Hero, left: a fan of colour cards, a glossy sphere and a sparkle */
export function HeroArtLeft() {
  return (
    <svg width="250" height="270" viewBox="0 0 250 270">
      <defs>
        {SHADOW('hl-sh-peach', '#fb7185')}
        {SHADOW('hl-sh-teal', '#0d9488')}
        {SHADOW('hl-sh-indigo', '#4f46e5')}
        {SHADOW('hl-sh-sphere', '#9333ea')}
        <Grad id="hl-peach" from="#fed7aa" to="#fb7185" angle="d" />
        <Grad id="hl-teal" from="#99f6e4" to="#0d9488" angle="d" />
        <Grad id="hl-indigo" from="#a5b4fc" to="#4f46e5" angle="d" />
        <Sheen id="hl-sheen" />
        <radialGradient id="hl-sphere" cx=".35" cy=".3" r=".75">
          <stop offset="0" stopColor="#fdf4ff" />
          <stop offset=".35" stopColor="#f0abfc" />
          <stop offset="1" stopColor="#7c3aed" />
        </radialGradient>
      </defs>
      <g>
        <g transform="rotate(-20 95 150)" filter="url(#hl-sh-peach)">
          <rect x="40" y="70" width="104" height="140" rx="22" fill="url(#hl-peach)" />
          <rect x="40" y="70" width="104" height="140" rx="22" fill="url(#hl-sheen)" />
        </g>
        <g transform="rotate(-6 110 140)" filter="url(#hl-sh-teal)">
          <rect x="58" y="60" width="104" height="140" rx="22" fill="url(#hl-teal)" />
          <rect x="58" y="60" width="104" height="140" rx="22" fill="url(#hl-sheen)" />
        </g>
        <g transform="rotate(9 130 135)" filter="url(#hl-sh-indigo)">
          <rect x="78" y="56" width="104" height="140" rx="22" fill="url(#hl-indigo)" />
          <rect x="78" y="56" width="104" height="140" rx="22" fill="url(#hl-sheen)" />
          {/* swatches on the front card */}
          <rect x="94" y="152" width="22" height="22" rx="7" fill="#fff" opacity=".95" />
          <rect x="120" y="152" width="22" height="22" rx="7" fill="#fff" opacity=".6" />
          <rect x="146" y="152" width="22" height="22" rx="7" fill="#fff" opacity=".3" />
          <rect x="94" y="74" width="46" height="8" rx="4" fill="#fff" opacity=".7" />
        </g>
        <circle cx="196" cy="214" r="26" fill="url(#hl-sphere)" filter="url(#hl-sh-sphere)" />
      </g>
      <path d="M40 40c2 10 6 14 16 16-10 2-14 6-16 16-2-10-6-14-16-16 10-2 14-6 16-16Z" fill="#fbbf24" />
      <path d="M210 70c1 6 4 9 10 10-6 1-9 4-10 10-1-6-4-9-10-10 6-1 9-4 10-10Z" fill="#a5b4fc" />
    </svg>
  )
}

/** Hero, right: a 3D type block, a toggle, a ring and a cursor */
export function HeroArtRight() {
  return (
    <svg width="260" height="270" viewBox="0 0 260 270">
      <defs>
        {SHADOW('hr-sh-block', '#6d28d9')}
        {SHADOW('hr-sh-toggle', '#6366f1', 0.55)}
        {SHADOW('hr-sh-ring', '#0d9488', 0.8)}
        {SHADOW('hr-sh-cursor', '#111113', 0.5)}
        <Grad id="hr-block" from="#818cf8" to="#6d28d9" angle="d" />
        <Grad id="hr-side" from="#5b21b6" to="#4c1d95" />
        <Grad id="hr-knob" from="#5eead4" to="#0d9488" angle="d" />
        <Grad id="hr-ring" from="#99f6e4" to="#14b8a6" angle="d" />
        <Grad id="hr-glass" from="#ffffff" to="#eef2ff" />
        <Sheen id="hr-sheen" />
      </defs>
      <g>
        {/* type block with a visible side for depth */}
        <g transform="rotate(10 150 100)" filter="url(#hr-sh-block)">
          <rect x="94" y="44" width="124" height="124" rx="30" fill="url(#hr-side)" />
          <rect x="94" y="34" width="124" height="124" rx="30" fill="url(#hr-block)" />
          <rect x="94" y="34" width="124" height="124" rx="30" fill="url(#hr-sheen)" />
          <text x="156" y="114" textAnchor="middle" fontFamily="Inter, ui-sans-serif, system-ui" fontSize="54" fontWeight="700" letterSpacing="-2" fill="#fff">Aa</text>
        </g>
        {/* toggle */}
        <g transform="rotate(-8 90 200)" filter="url(#hr-sh-toggle)">
          <rect x="30" y="176" width="118" height="54" rx="27" fill="url(#hr-glass)" stroke="#e0e7ff" />
          <circle cx="121" cy="203" r="20" fill="url(#hr-knob)" />
          <circle cx="121" cy="203" r="20" fill="url(#hr-sheen)" />
        </g>
        {/* ring */}
        <circle cx="52" cy="66" r="22" fill="none" stroke="url(#hr-ring)" strokeWidth="13" filter="url(#hr-sh-ring)" />
      </g>
      {/* cursor */}
      <path d="M176 178l30 58 7-24 24-7-61-27Z" fill="#111113" stroke="#fff" strokeWidth="3" strokeLinejoin="round" filter="url(#hr-sh-cursor)" />
      <path d="M232 28c2 10 6 14 16 16-10 2-14 6-16 16-2-10-6-14-16-16 10-2 14-6 16-16Z" fill="#f472b6" />
    </svg>
  )
}

/* ---- Tile icons: the same material at 64px ---- */

export function TemplatesArt() {
  return (
    <svg width="72" height="56" viewBox="0 0 72 56">
      <defs>
        {SHADOW('ta-sh', '#4f46e5', 0.7, 0.45)}
        <Grad id="ta-a" from="#c7d2fe" to="#818cf8" angle="d" />
        <Grad id="ta-b" from="#a5b4fc" to="#6366f1" angle="d" />
        <Grad id="ta-c" from="#818cf8" to="#4f46e5" angle="d" />
        <Sheen id="ta-sheen" />
      </defs>
      <g filter="url(#ta-sh)">
        <rect x="22" y="4" width="44" height="32" rx="9" fill="url(#ta-a)" transform="rotate(8 44 20)" />
        <rect x="14" y="10" width="44" height="32" rx="9" fill="url(#ta-b)" transform="rotate(-2 36 26)" />
        <rect x="6" y="16" width="44" height="32" rx="9" fill="url(#ta-c)" />
        <rect x="6" y="16" width="44" height="32" rx="9" fill="url(#ta-sheen)" />
        <circle cx="17" cy="38" r="4.5" fill="#fff" />
        <circle cx="29" cy="38" r="4.5" fill="#fff" opacity=".7" />
        <circle cx="41" cy="38" r="4.5" fill="#fff" opacity=".45" />
      </g>
    </svg>
  )
}

export function ImportArt() {
  return (
    <svg width="60" height="60" viewBox="0 0 60 60">
      <defs>
        {SHADOW('ia-sh', '#4f46e5', 0.6, 0.45)}
        <Grad id="ia-doc" from="#ffffff" to="#e0e7ff" />
        <Grad id="ia-btn" from="#818cf8" to="#4f46e5" angle="d" />
        <Sheen id="ia-sheen" />
      </defs>
      <g filter="url(#ia-sh)">
        <path d="M14 4h20l14 14v30a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6V10a6 6 0 0 1 6-6Z" fill="url(#ia-doc)" stroke="#c7d2fe" />
        <path d="M34 4v9a5 5 0 0 0 5 5h9" fill="#c7d2fe" />
        <circle cx="40" cy="42" r="14" fill="url(#ia-btn)" />
        <circle cx="40" cy="42" r="14" fill="url(#ia-sheen)" />
        <path d="M40 49V36m0 0-5 5m5-5 5 5" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="15" y="24" width="16" height="3.5" rx="1.75" fill="#a5b4fc" />
        <rect x="15" y="31" width="11" height="3.5" rx="1.75" fill="#c7d2fe" />
      </g>
    </svg>
  )
}

export function ScreenshotArt() {
  return (
    <svg width="72" height="56" viewBox="0 0 72 56">
      <defs>
        {SHADOW('sa-sh', '#0d9488', 0.65, 0.45)}
        <Grad id="sa-sky" from="#ccfbf1" to="#a5f3fc" />
        <Grad id="sa-hill" from="#2dd4bf" to="#0d9488" />
        <Grad id="sa-sun" from="#fdba74" to="#fb7185" angle="d" />
        <Sheen id="sa-sheen" />
      </defs>
      <g filter="url(#sa-sh)">
        <rect x="6" y="6" width="60" height="44" rx="11" fill="url(#sa-sky)" />
        <circle cx="22" cy="20" r="6" fill="url(#sa-sun)" />
        <path d="M6 42l17-13 11 9 10-7 22 15v-2 0a11 11 0 0 1-11 6H17a11 11 0 0 1-11-8Z" fill="url(#sa-hill)" />
        <rect x="6" y="6" width="60" height="44" rx="11" fill="url(#sa-sheen)" />
      </g>
      <path d="M52 2h12a6 6 0 0 1 6 6v10M20 54H8a6 6 0 0 1-6-6V38" stroke="#6366f1" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  )
}

export function BlankArt() {
  return (
    <svg width="60" height="60" viewBox="0 0 60 60">
      <defs>
        {SHADOW('ba-sh', '#18181b', 0.4, 0.45)}
        <Grad id="ba-tile" from="#ffffff" to="#f1f1f4" />
        <Grad id="ba-plus" from="#52525b" to="#18181b" angle="d" />
      </defs>
      <g filter="url(#ba-sh)">
        <rect x="6" y="6" width="48" height="48" rx="15" fill="url(#ba-tile)" stroke="#e4e4e7" />
        <circle cx="30" cy="30" r="12" fill="url(#ba-plus)" />
        <path d="M30 24v12M24 30h12" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      </g>
    </svg>
  )
}

/** Continue tile: token chips floating in white glass, tinted with the project's own scale */
export function TokenChipsArt({ shades }: { shades: string[] }) {
  return (
    <svg width="124" height="80" viewBox="0 0 150 96">
      <g>
        {[
          { x: 40, y: 6, w: 104, r: -6, c: shades[0] },
          { x: 18, y: 36, w: 116, r: 3, c: shades[1] },
          { x: 46, y: 64, w: 92, r: -3, c: shades[2] },
        ].map((p, i) => (
          <g key={i} transform={`rotate(${p.r} ${p.x + p.w / 2} ${p.y + 13})`}>
            <rect x={p.x} y={p.y} width={p.w} height="26" rx="13" fill="#fff" fillOpacity=".22" stroke="#fff" strokeOpacity=".45" />
            <circle cx={p.x + 13} cy={p.y + 13} r="7" fill={p.c} stroke="#fff" strokeOpacity=".8" strokeWidth="1.5" />
            <rect x={p.x + 26} y={p.y + 10} width={p.w - 44} height="6" rx="3" fill="#fff" fillOpacity=".75" />
          </g>
        ))}
      </g>
    </svg>
  )
}
