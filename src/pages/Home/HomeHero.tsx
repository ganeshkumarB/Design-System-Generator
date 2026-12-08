import { useId, useState, type ReactNode } from 'react'
import { ArrowRight, ArrowUp } from 'lucide-react'
import { safeRatio } from '../../components/tokens/contrast'
import { BlankArt, HeroArtLeft, HeroArtRight, ImportArt, ScreenshotArt, TemplatesArt, TokenChipsArt } from './HomeArt'

/** One-tap starting sentences; they fill the box rather than generate, so the user can still edit */
const SUGGESTIONS = [
  'Fintech app, trustworthy and calm',
  'Dense admin console for operations',
  'Playful consumer app, rounded and bright',
  'Healthcare portal, accessible first',
]

/**
 * Home's opening: the fastest way to a new system is to describe it, so the question and the box
 * lead. The workspace numbers sit under the question as context, not as a dashboard.
 */
export function HomeHero({ name, summary, onPrompt }: {
  name: string
  summary: string
  /** Opens the Studio in prompt mode, with the text when there is some */
  onPrompt: (text: string) => void
}) {
  const [text, setText] = useState('')
  const inputId = useId()
  return (
    <header className="home-hero relative overflow-hidden border-b border-line bg-surface px-5 pb-14 pt-14 text-center sm:px-10 sm:pb-20 sm:pt-20">
      {/* Floating objects in the empty sides; only where there is room beside the centred column */}
      <div aria-hidden className="pointer-events-none absolute left-[max(2%,calc(50%-640px))] top-1/2 hidden -translate-y-1/2 xl:block">
        <div className="float-y" style={{ animationDelay: '-1.5s' }}><HeroArtLeft /></div>
      </div>
      <div aria-hidden className="pointer-events-none absolute right-[max(2%,calc(50%-640px))] top-1/2 hidden -translate-y-1/2 xl:block">
        <div className="float-y" style={{ animationDelay: '-3.5s' }}><HeroArtRight /></div>
      </div>
      <p className="text-[13px] font-medium text-ink-2">Welcome back, {name}</p>
      <h1 className="mx-auto mt-2 max-w-[720px] text-[30px] font-semibold leading-[1.1] tracking-[-0.035em] text-ink sm:text-[44px]">
        What are you designing today?
      </h1>
      <p className="tabular mt-3 text-[13.5px] text-ink-3">{summary}</p>

      <form className="mx-auto mt-8 max-w-[660px]" onSubmit={(e) => { e.preventDefault(); onPrompt(text.trim()) }}>
        <label htmlFor={inputId} className="sr-only">Describe a new design system</label>
        <div className="flex items-center gap-2 rounded-[16px] border border-line bg-surface p-1.5 pl-4 text-left shadow-[0_12px_32px_-12px_rgb(40_30_90/0.25),0_0_0_4px_rgb(91_91_214/0.06)] focus-within:border-accent-500 focus-within:ring-4 focus-within:ring-accent-500/15">
          <input
            id={inputId}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={500}
            placeholder="Describe your product: a logistics dashboard with dense tables…"
            className="h-11 min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-3"
          />
          <button
            type="submit"
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[11px] bg-ink px-4 text-[13.5px] font-semibold text-on-ink outline-none hover:bg-ink-2 focus-visible:ring-2 focus-visible:ring-accent-600 focus-visible:ring-offset-2"
          >
            <ArrowUp size={15} aria-hidden />
            Generate
          </button>
        </div>
        <ul aria-label="Example descriptions" className="mt-3.5 flex flex-wrap justify-center gap-1.5">
          {SUGGESTIONS.map((s) => (
            <li key={s}>
              <button
                type="button"
                onClick={() => { setText(s); document.getElementById(inputId)?.focus() }}
                className="rounded-full border border-line bg-surface/85 px-2.5 py-1 text-[12px] text-ink-2 outline-none hover:border-line-strong hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-500"
              >
                {s}
              </button>
            </li>
          ))}
        </ul>
      </form>
    </header>
  )
}

/* ---- Bento: the other ways in, each a tile with its own picture ---- */

function Tile({ title, hint, art, onClick, className = '' }: { title: string; hint: string; art: ReactNode; onClick: () => void; className?: string }) {
  return (
    <li className={className}>
      <button
        type="button"
        onClick={onClick}
        className="group flex h-full min-h-[148px] w-full flex-col justify-between gap-4 rounded-[18px] border border-line bg-surface p-4 text-left outline-none transition-[border-color,transform] hover:-translate-y-0.5 hover:border-line-strong focus-visible:ring-2 focus-visible:ring-accent-600 focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
      >
        <span aria-hidden className="self-end">{art}</span>
        <span>
          <span className="block text-[14px] font-semibold text-ink">{title}</span>
          <span className="mt-0.5 block text-[12px] text-ink-3">{hint}</span>
        </span>
      </button>
    </li>
  )
}

/**
 * The active project leads in its own colour, since most visits return to it; the four other
 * ways to start follow as equal tiles.
 */
export function HomeStartTiles({ project, primary, scale, tokens, onContinue, onTemplates, onImport, onScreenshot, onBlank }: {
  project: string
  primary: string
  /** The project's primary scale, for the tile's gradient; falls back to the base colour */
  scale?: Partial<Record<'200' | '300' | '400' | '800' | '900' | '950', string>>
  tokens: number
  onContinue: () => void
  onTemplates: () => void
  onImport: () => void
  onScreenshot: () => void
  onBlank: () => void
}) {
  // The project colour can be anything; pick whichever text colour reads on it
  const onPrimary = safeRatio('#ffffff', primary) >= 4.5 ? '#ffffff' : '#111113'
  const light = onPrimary === '#ffffff'
  // Text sits on the base colour (top-left and bottom-left), the one its contrast was checked against;
  // the glow lives in the top-right corner and the gradient deepens toward the bottom-right, away from it
  const deep = (light ? scale?.['900'] : scale?.['200']) ?? primary
  const glow = (light ? scale?.['400'] : '#ffffff') ?? primary
  const accent = light ? '#f0abfc' : '#a5b4fc'
  const tileBg = [
    `radial-gradient(70% 90% at 100% 0%, ${glow} 0%, transparent 60%)`,
    `radial-gradient(45% 60% at 80% 110%, ${accent}55 0%, transparent 70%)`,
    `linear-gradient(160deg, ${primary} 0%, ${primary} 45%, ${deep} 100%)`,
  ].join(', ')
  const chipShades = [scale?.['300'] ?? glow, scale?.['400'] ?? glow, scale?.['200'] ?? glow]
  return (
    <section aria-label="Start or continue">
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
        <li className="col-span-2 md:col-span-4 lg:col-span-2">
          <button
            type="button"
            onClick={onContinue}
            aria-label={`Continue ${project}, ${tokens.toLocaleString()} tokens`}
            style={{ background: tileBg, color: onPrimary }}
            className="group relative flex h-full min-h-[148px] w-full flex-col justify-between gap-4 overflow-hidden rounded-[18px] p-5 text-left outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-accent-600 focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
          >
            {/* Soft light on the colour so the tile reads as a surface, not a flat block */}
            <span aria-hidden className="pointer-events-none absolute right-3 top-3 opacity-95 transition-transform group-hover:-translate-y-0.5 motion-reduce:transition-none">
              <TokenChipsArt shades={chipShades} />
            </span>
            <span className="relative flex items-baseline gap-2">
              <span className="tabular text-[40px] font-semibold leading-none tracking-[-0.03em]">{tokens.toLocaleString()}</span>
              <span className="text-[13px] font-medium opacity-90">tokens</span>
            </span>
            <span className="relative flex items-end justify-between gap-3">
              <span className="min-w-0">
                <span className="block text-[12px] font-medium opacity-90">Continue</span>
                <span className="block truncate text-[15px] font-semibold">{project}</span>
              </span>
              <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/20 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none">
                <ArrowRight size={16} />
              </span>
            </span>
          </button>
        </li>
        <Tile title="Templates" hint="Configured starting points" art={<TemplatesArt />} onClick={onTemplates} />
        <Tile title="Import" hint="A file from this app" art={<ImportArt />} onClick={onImport} />
        <Tile title="From screenshot" hint="Read colours and type" art={<ScreenshotArt />} onClick={onScreenshot} />
        <Tile title="Start blank" hint="Neutral defaults" art={<BlankArt />} onClick={onBlank} />
      </ul>
    </section>
  )
}
