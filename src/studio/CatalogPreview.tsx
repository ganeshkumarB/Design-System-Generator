import type { CSSProperties, ReactNode } from 'react'
import { Check, ChevronDown, ChevronLeft, ChevronRight, Clock, Copy, Folder, Home, Image as ImageIcon, Inbox, Info, Megaphone, Minus, Play, Plus, Search, Star, Upload, X } from 'lucide-react'

/**
 * Small drawings of each catalog component, in the active system's own colours, radii and
 * type (the parent sets the `--ds-*` variables). They are pictures, not working controls:
 * the card around them is the control, so they are hidden from assistive technology.
 */

const v = (name: string) => `var(--ds-${name})`
const PRIMARY = v('color-interactive-primary')
const ON_PRIMARY = v('color-text-on-primary')
const SUBTLE = v('color-interactive-primary-subtle')
const BORDER = v('color-border-default')
const SURFACE = v('color-surface-default')
const MUTED = v('color-background-muted')
const TEXT = v('color-text-primary')
const TEXT_2 = v('color-text-secondary')
const TEXT_3 = v('color-text-tertiary')

const font: CSSProperties = { fontFamily: v('font-body'), color: TEXT }
const bar = (w: number | string, h = 5, bg = MUTED, extra?: CSSProperties): CSSProperties => ({ width: w, height: h, borderRadius: 999, background: bg, ...extra })
const field: CSSProperties = { height: 26, borderRadius: v('input-radius'), border: `1px solid ${BORDER}`, background: SURFACE, display: 'flex', alignItems: 'center', padding: '0 8px', gap: 6 }

function Row({ children, gap = 6, style }: { children: ReactNode; gap?: number; style?: CSSProperties }) {
  return <div style={{ display: 'flex', alignItems: 'center', gap, ...style }}>{children}</div>
}
function Col({ children, gap = 5, style }: { children: ReactNode; gap?: number; style?: CSSProperties }) {
  return <div style={{ display: 'flex', flexDirection: 'column', gap, ...style }}>{children}</div>
}
const Dot = ({ size = 8, bg = PRIMARY }: { size?: number; bg?: string }) => <span style={{ width: size, height: size, borderRadius: 999, background: bg, flexShrink: 0 }} />

const PREVIEWS: Record<string, () => ReactNode> = {
  button: () => <span style={{ background: PRIMARY, color: ON_PRIMARY, borderRadius: v('button-radius'), padding: '6px 14px', fontSize: 11, fontWeight: 600 }}>Button</span>,
  'icon-button': () => <span style={{ width: 30, height: 30, borderRadius: v('button-radius'), background: SUBTLE, color: PRIMARY, display: 'grid', placeItems: 'center' }}><Plus size={16} strokeWidth={2.25} /></span>,
  link: () => <span style={{ color: v('color-text-link'), fontSize: 12, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 3 }}>Read more</span>,
  tabs: () => (
    <Row gap={12} style={{ fontSize: 11, borderBottom: `1px solid ${BORDER}`, paddingBottom: 0 }}>
      <span style={{ color: PRIMARY, fontWeight: 600, paddingBottom: 5, boxShadow: `inset 0 -2px 0 ${PRIMARY}` }}>Tab 1</span>
      <span style={{ color: TEXT_2, paddingBottom: 5 }}>Tab 2</span>
      <span style={{ color: TEXT_2, paddingBottom: 5 }}>Tab 3</span>
    </Row>
  ),
  breadcrumb: () => (
    <Row gap={4} style={{ fontSize: 10.5, color: TEXT_2 }}>
      <Home size={11} /><span>/</span><span>Docs</span><span>/</span><span style={{ color: TEXT, fontWeight: 600 }}>Page</span>
    </Row>
  ),
  pagination: () => (
    <Row gap={3} style={{ fontSize: 10.5 }}>
      <ChevronLeft size={12} color={TEXT_3} />
      <span style={{ width: 20, height: 20, borderRadius: v('radius-sm'), background: PRIMARY, color: ON_PRIMARY, display: 'grid', placeItems: 'center', fontWeight: 600 }}>1</span>
      <span style={{ width: 20, height: 20, display: 'grid', placeItems: 'center', color: TEXT_2 }}>2</span>
      <span style={{ width: 20, height: 20, display: 'grid', placeItems: 'center', color: TEXT_2 }}>3</span>
      <ChevronRight size={12} color={TEXT_2} />
    </Row>
  ),
  menu: () => (
    <Col gap={2} style={{ width: 92, padding: 4, borderRadius: v('menu-radius'), background: SURFACE, border: `1px solid ${BORDER}`, boxShadow: v('menu-shadow'), fontSize: 10 }}>
      <span style={{ padding: '3px 6px', borderRadius: 4, background: SUBTLE, color: PRIMARY, fontWeight: 600 }}>Edit</span>
      <span style={{ padding: '3px 6px', color: TEXT_2 }}>Duplicate</span>
      <span style={{ padding: '3px 6px', color: TEXT_2 }}>Archive</span>
    </Col>
  ),
  'navigation-bar': () => (
    <Row gap={8} style={{ width: 118, height: 26, padding: '0 8px', borderRadius: v('radius-md'), background: SURFACE, border: `1px solid ${BORDER}` }}>
      <Dot size={10} />
      <span style={bar(18, 4, PRIMARY)} /><span style={bar(16, 4)} /><span style={bar(16, 4)} />
      <span style={{ marginLeft: 'auto', width: 12, height: 12, borderRadius: 999, background: MUTED }} />
    </Row>
  ),
  input: () => <div style={{ ...field, width: 110 }}><span style={{ fontSize: 10.5, color: TEXT_3 }}>Email address</span></div>,
  textarea: () => (
    <div style={{ ...field, width: 110, height: 40, alignItems: 'flex-start', paddingTop: 6, position: 'relative' }}>
      <span style={{ fontSize: 10.5, color: TEXT_3 }}>Message…</span>
      <span style={{ position: 'absolute', right: 3, bottom: 3, width: 6, height: 6, borderRight: `1.5px solid ${TEXT_3}`, borderBottom: `1.5px solid ${TEXT_3}` }} />
    </div>
  ),
  select: () => <div style={{ ...field, width: 110, justifyContent: 'space-between' }}><span style={{ fontSize: 10.5 }}>Option</span><ChevronDown size={12} color={TEXT_2} /></div>,
  checkbox: () => (
    <Col gap={5} style={{ fontSize: 10.5 }}>
      <Row><span style={{ width: 13, height: 13, borderRadius: 3, background: PRIMARY, color: ON_PRIMARY, display: 'grid', placeItems: 'center', fontSize: 9, fontWeight: 700 }}>✓</span>Remember me</Row>
      <Row><span style={{ width: 13, height: 13, borderRadius: 3, border: `1.5px solid ${v('color-border-strong')}` }} />Subscribe</Row>
    </Col>
  ),
  radio: () => (
    <Col gap={5} style={{ fontSize: 10.5 }}>
      <Row><span style={{ width: 13, height: 13, borderRadius: 999, border: `4px solid ${PRIMARY}` }} />Monthly</Row>
      <Row><span style={{ width: 13, height: 13, borderRadius: 999, border: `1.5px solid ${v('color-border-strong')}` }} />Yearly</Row>
    </Col>
  ),
  switch: () => <span style={{ width: 34, height: 19, borderRadius: 999, background: PRIMARY, position: 'relative', display: 'block' }}><span style={{ position: 'absolute', right: 2, top: 2, width: 15, height: 15, borderRadius: 999, background: ON_PRIMARY, boxShadow: '0 1px 2px rgb(0 0 0 / 0.2)' }} /></span>,
  slider: () => (
    <div style={{ width: 104, position: 'relative', height: 14 }}>
      <span style={{ ...bar('100%', 4), position: 'absolute', top: 5 }} />
      <span style={{ ...bar('62%', 4, PRIMARY), position: 'absolute', top: 5 }} />
      <span style={{ position: 'absolute', left: 'calc(62% - 7px)', top: 0, width: 14, height: 14, borderRadius: 999, background: SURFACE, border: `2px solid ${PRIMARY}` }} />
    </div>
  ),
  'date-picker': () => (
    <Col gap={2} style={{ padding: 5, borderRadius: v('radius-md'), border: `1px solid ${BORDER}`, background: SURFACE }}>
      {[0, 1, 2].map((r) => (
        <Row key={r} gap={2}>
          {[0, 1, 2, 3, 4, 5, 6].map((c) => {
            const on = r === 1 && c === 3
            return <span key={c} style={{ width: 11, height: 9, borderRadius: 2, background: on ? PRIMARY : r * 7 + c < 2 ? 'transparent' : MUTED }} />
          })}
        </Row>
      ))}
    </Col>
  ),
  'file-upload': () => (
    <Col gap={3} style={{ width: 104, alignItems: 'center', padding: '6px 0', borderRadius: v('radius-md'), border: `1.5px dashed ${v('color-border-strong')}`, fontSize: 9.5, color: TEXT_2 }}>
      <Upload size={13} color={PRIMARY} />Drop files
    </Col>
  ),
  'search-field': () => <div style={{ ...field, width: 110 }}><Search size={11} color={TEXT_3} /><span style={{ fontSize: 10.5, color: TEXT_3 }}>Search…</span></div>,
  alert: () => (
    <Row gap={5} style={{ padding: '5px 8px', borderRadius: v('radius-md'), background: v('color-feedback-info-bg'), border: `1px solid ${v('color-feedback-info-border')}`, color: v('color-text-info'), fontSize: 10, fontWeight: 600 }}>
      <Info size={11} />This is an alert
    </Row>
  ),
  toast: () => (
    <Row gap={5} style={{ padding: '6px 9px', borderRadius: v('radius-md'), background: v('color-background-inverse'), color: v('color-text-inverse'), fontSize: 10, boxShadow: v('shadow-md') }}>
      <span style={{ color: v('color-success-400') }}>✓</span>Saved successfully
    </Row>
  ),
  modal: () => (
    <div style={{ width: 104, height: 50, borderRadius: v('radius-md'), background: v('color-background-subtle'), display: 'grid', placeItems: 'center' }}>
      <Col gap={4} style={{ width: 70, padding: 6, borderRadius: v('dialog-radius'), background: SURFACE, boxShadow: v('dialog-shadow') }}>
        <span style={bar('70%', 4, TEXT_2)} /><span style={bar('100%', 3)} />
        <span style={{ ...bar(22, 7, PRIMARY), alignSelf: 'flex-end' }} />
      </Col>
    </div>
  ),
  dialog: () => (
    <Col gap={4} style={{ width: 96, padding: 7, borderRadius: v('dialog-radius'), background: SURFACE, border: `1px solid ${BORDER}`, boxShadow: v('dialog-shadow') }}>
      <Row style={{ justifyContent: 'space-between' }}><span style={bar('55%', 4, TEXT_2)} /><X size={9} color={TEXT_3} /></Row>
      <span style={bar('100%', 3)} /><span style={bar('80%', 3)} />
      <Row gap={3} style={{ justifyContent: 'flex-end' }}><span style={bar(18, 7)} /><span style={bar(22, 7, PRIMARY)} /></Row>
    </Col>
  ),
  popover: () => (
    <Col gap={0} style={{ alignItems: 'center' }}>
      <Col gap={4} style={{ width: 84, padding: 6, borderRadius: v('radius-md'), background: SURFACE, border: `1px solid ${BORDER}`, boxShadow: v('shadow-md') }}>
        <span style={bar('60%', 4, TEXT_2)} /><span style={bar('90%', 3)} />
      </Col>
      <span style={{ width: 8, height: 8, marginTop: -4, transform: 'rotate(45deg)', background: SURFACE, borderRight: `1px solid ${BORDER}`, borderBottom: `1px solid ${BORDER}` }} />
    </Col>
  ),
  tooltip: () => (
    <Col gap={0} style={{ alignItems: 'center' }}>
      <span style={{ padding: '4px 8px', borderRadius: v('radius-sm'), background: v('color-background-inverse'), color: v('color-text-inverse'), fontSize: 10 }}>Tooltip</span>
      <span style={{ width: 7, height: 7, marginTop: -4, transform: 'rotate(45deg)', background: v('color-background-inverse') }} />
      <span style={{ marginTop: 3, width: 16, height: 16, borderRadius: 999, background: SUBTLE }} />
    </Col>
  ),
  card: () => (
    <Col gap={4} style={{ width: 84, padding: 6, borderRadius: v('card-radius'), background: SURFACE, border: `1px solid ${BORDER}`, boxShadow: v('card-shadow') }}>
      <span style={{ height: 18, borderRadius: 4, background: SUBTLE }} />
      <span style={bar('70%', 4, TEXT_2)} /><span style={bar('90%', 3)} />
    </Col>
  ),
  table: () => (
    <Col gap={0} style={{ width: 110, borderRadius: v('table-radius'), border: `1px solid ${BORDER}`, overflow: 'hidden', background: SURFACE }}>
      {[0, 1, 2].map((r) => (
        <Row key={r} gap={6} style={{ height: 13, padding: '0 6px', background: r === 0 ? MUTED : undefined, borderTop: r ? `1px solid ${BORDER}` : undefined }}>
          <span style={bar(28, 3, r === 0 ? TEXT_3 : MUTED)} /><span style={bar(22, 3, r === 0 ? TEXT_3 : MUTED)} /><span style={bar(18, 3, r === 0 ? TEXT_3 : MUTED)} />
        </Row>
      ))}
    </Col>
  ),
  badge: () => (
    <Row gap={4}>
      <span style={{ padding: '2px 7px', borderRadius: v('badge-radius'), background: SUBTLE, color: PRIMARY, fontSize: 9.5, fontWeight: 600 }}>New</span>
      <span style={{ padding: '2px 7px', borderRadius: v('badge-radius'), background: v('color-feedback-success-bg'), color: v('color-text-success'), fontSize: 9.5, fontWeight: 600 }}>Active</span>
    </Row>
  ),
  avatar: () => (
    <Row gap={0}>
      {[PRIMARY, v('color-feedback-success'), v('color-feedback-warning')].map((bg, i) => (
        <span key={i} style={{ width: 24, height: 24, marginLeft: i ? -7 : 0, borderRadius: 999, background: bg, border: `2px solid ${SURFACE}`, color: ON_PRIMARY, fontSize: 9, fontWeight: 700, display: 'grid', placeItems: 'center' }}>{['AK', 'MS', 'JD'][i]}</span>
      ))}
    </Row>
  ),
  list: () => (
    <Col gap={5} style={{ width: 100 }}>
      {[0, 1, 2].map((i) => <Row key={i} gap={5}><Dot size={9} bg={i === 0 ? PRIMARY : MUTED} /><span style={bar(i === 1 ? '60%' : '75%', 4, i === 0 ? TEXT_2 : MUTED)} /></Row>)}
    </Col>
  ),
  accordion: () => (
    <Col gap={0} style={{ width: 106, borderRadius: v('radius-md'), border: `1px solid ${BORDER}`, background: SURFACE, fontSize: 9.5 }}>
      <Row style={{ justifyContent: 'space-between', padding: '4px 6px', fontWeight: 600 }}>Section one<ChevronDown size={10} /></Row>
      <span style={{ ...bar('80%', 3), margin: '0 6px 5px' }} />
      <Row style={{ justifyContent: 'space-between', padding: '4px 6px', borderTop: `1px solid ${BORDER}`, color: TEXT_2 }}>Section two<ChevronRight size={10} /></Row>
    </Col>
  ),
  'progress-bar': () => (
    <Col gap={4} style={{ width: 104, fontSize: 9.5, color: TEXT_2 }}>
      <Row style={{ justifyContent: 'space-between' }}><span>Uploading</span><span>64%</span></Row>
      <span style={{ ...bar('100%', 6), position: 'relative', overflow: 'hidden' }}><span style={{ ...bar('64%', 6, PRIMARY), position: 'absolute', inset: 0 }} /></span>
    </Col>
  ),
  skeleton: () => (
    <Row gap={6} style={{ width: 104, opacity: 0.9 }}>
      <span style={{ width: 22, height: 22, borderRadius: 999, background: MUTED }} />
      <Col gap={4} style={{ flex: 1 }}><span style={bar('90%', 5)} /><span style={bar('60%', 5)} /></Col>
    </Row>
  ),
  container: () => (
    <div style={{ width: 110, height: 44, borderRadius: 4, background: MUTED, display: 'flex', justifyContent: 'center' }}>
      <Col gap={4} style={{ width: 64, padding: 6, background: SURFACE, borderLeft: `1px dashed ${PRIMARY}`, borderRight: `1px dashed ${PRIMARY}` }}>
        <span style={bar('80%', 4, TEXT_2)} /><span style={bar('100%', 3)} /><span style={bar('70%', 3)} />
      </Col>
    </div>
  ),
  grid: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 3, width: 92 }}>
      {Array.from({ length: 6 }, (_, i) => <span key={i} style={{ height: 15, borderRadius: 3, background: i === 0 ? PRIMARY : SUBTLE }} />)}
    </div>
  ),
  stack: () => (
    <Col gap={3} style={{ width: 80 }}>
      {[0, 1, 2].map((i) => <span key={i} style={{ height: 10, borderRadius: 3, background: i === 1 ? PRIMARY : SUBTLE }} />)}
    </Col>
  ),
  divider: () => (
    <Col gap={6} style={{ width: 100, alignItems: 'stretch' }}>
      <span style={bar('70%', 4)} />
      <Row gap={6} style={{ fontSize: 9, color: TEXT_3 }}><span style={{ flex: 1, height: 1, background: BORDER }} />or<span style={{ flex: 1, height: 1, background: BORDER }} /></Row>
      <span style={bar('55%', 4)} />
    </Col>
  ),
  sidebar: () => (
    <Row gap={0} style={{ width: 110, height: 48, borderRadius: v('radius-md'), border: `1px solid ${BORDER}`, overflow: 'hidden', background: SURFACE, alignItems: 'stretch' }}>
      <Col gap={4} style={{ width: 36, padding: 5, background: v('color-background-subtle'), borderRight: `1px solid ${BORDER}` }}>
        <span style={bar('100%', 5, PRIMARY)} /><span style={bar('80%', 4)} /><span style={bar('80%', 4)} />
      </Col>
      <Col gap={4} style={{ flex: 1, padding: 6 }}><span style={bar('60%', 4, TEXT_2)} /><span style={bar('90%', 3)} /></Col>
    </Row>
  ),
  image: () => (
    <div style={{ width: 84, height: 50, borderRadius: v('radius-md'), background: `linear-gradient(160deg, ${SUBTLE}, ${MUTED})`, display: 'grid', placeItems: 'center', color: PRIMARY }}>
      <ImageIcon size={18} strokeWidth={1.75} />
    </div>
  ),
  video: () => (
    <div style={{ width: 90, height: 50, borderRadius: v('radius-md'), background: v('color-background-inverse'), position: 'relative', display: 'grid', placeItems: 'center' }}>
      <span style={{ width: 20, height: 20, borderRadius: 999, background: ON_PRIMARY, display: 'grid', placeItems: 'center', color: TEXT }}><Play size={10} fill="currentColor" /></span>
      <span style={{ ...bar('80%', 3, 'rgb(255 255 255 / 0.3)'), position: 'absolute', bottom: 6, left: '10%' }} />
    </div>
  ),
  icon: () => (
    <Row gap={8} style={{ color: PRIMARY }}>
      <Star size={16} strokeWidth={2} /><Home size={16} strokeWidth={2} /><Search size={16} strokeWidth={2} />
    </Row>
  ),
  dropdown: () => (
    <Col gap={3} style={{ width: 100 }}>
      <div style={{ ...field, height: 22, justifyContent: 'space-between' }}><span style={{ fontSize: 10 }}>Actions</span><ChevronDown size={11} color={TEXT_2} /></div>
      <Col gap={2} style={{ padding: 3, borderRadius: v('menu-radius'), background: SURFACE, border: `1px solid ${BORDER}`, boxShadow: v('menu-shadow') }}>
        <span style={{ ...bar('100%', 8, SUBTLE), borderRadius: 3 }} /><span style={{ ...bar('70%', 4), margin: '2px 3px' }} />
      </Col>
    </Col>
  ),
  'command-menu': () => (
    <Col gap={4} style={{ width: 110, padding: 5, borderRadius: v('radius-md'), background: SURFACE, border: `1px solid ${BORDER}`, boxShadow: v('shadow-md'), fontSize: 9.5 }}>
      <Row gap={4} style={{ color: TEXT_3, paddingBottom: 3, borderBottom: `1px solid ${BORDER}` }}><Search size={10} />Type a command<span style={{ marginLeft: 'auto', padding: '0 3px', border: `1px solid ${BORDER}`, borderRadius: 3 }}>⌘K</span></Row>
      <span style={{ padding: '2px 4px', borderRadius: 3, background: SUBTLE, color: PRIMARY, fontWeight: 600 }}>New project</span>
    </Col>
  ),
  // ---- added components
  spinner: () => <span style={{ width: 22, height: 22, borderRadius: 999, border: `3px solid ${MUTED}`, borderTopColor: PRIMARY, display: 'block' }} />,
  chip: () => (
    <Row gap={4}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, padding: '3px 6px 3px 8px', borderRadius: 999, background: SUBTLE, color: PRIMARY, fontSize: 9.5, fontWeight: 600 }}>Design<X size={9} /></span>
      <span style={{ padding: '3px 8px', borderRadius: 999, border: `1px solid ${BORDER}`, color: TEXT_2, fontSize: 9.5 }}>Code</span>
    </Row>
  ),
  heading: () => (
    <Col gap={2} style={{ fontFamily: v('font-heading'), color: TEXT }}>
      <span style={{ fontSize: 17, fontWeight: 700, lineHeight: 1 }}>Heading</span>
      <span style={{ fontSize: 12, fontWeight: 600, color: TEXT_2 }}>Subheading</span>
    </Col>
  ),
  text: () => (
    <Col gap={2} style={{ width: 104, fontSize: 9, lineHeight: 1.35, color: TEXT_2 }}>
      <span><b style={{ color: TEXT }}>Body text</b> reads well at every size and weight.</span>
    </Col>
  ),
  'form-field': () => (
    <Col gap={3} style={{ width: 110, fontSize: 9.5 }}>
      <span style={{ fontWeight: 600 }}>Email</span>
      <div style={{ ...field, height: 20, borderColor: v('color-feedback-error') }}><span style={{ color: TEXT_3 }}>name@</span></div>
      <span style={{ color: v('color-text-error'), fontSize: 8.5 }}>Enter a full address</span>
    </Col>
  ),
  'empty-state': () => (
    <Col gap={4} style={{ alignItems: 'center', fontSize: 9.5, color: TEXT_2 }}>
      <span style={{ width: 24, height: 24, borderRadius: 999, background: MUTED, display: 'grid', placeItems: 'center', color: TEXT_3 }}><Inbox size={12} /></span>
      <span style={{ fontWeight: 600, color: TEXT }}>No items yet</span>
      <span style={bar(36, 7, PRIMARY)} />
    </Col>
  ),
  drawer: () => (
    <Row gap={0} style={{ width: 110, height: 50, borderRadius: v('radius-md'), background: v('color-background-subtle'), overflow: 'hidden', justifyContent: 'flex-end', alignItems: 'stretch' }}>
      <Col gap={4} style={{ width: 46, padding: 6, background: SURFACE, boxShadow: v('shadow-md'), borderLeft: `1px solid ${BORDER}` }}>
        <Row style={{ justifyContent: 'space-between' }}><span style={bar(18, 4, TEXT_2)} /><X size={8} color={TEXT_3} /></Row>
        <span style={bar('100%', 3)} /><span style={bar('80%', 3)} />
      </Col>
    </Row>
  ),
  combobox: () => (
    <Col gap={3} style={{ width: 106 }}>
      <div style={{ ...field, height: 22, borderColor: PRIMARY }}><span style={{ fontSize: 10 }}>Ber</span><span style={{ width: 1, height: 10, background: TEXT }} /></div>
      <Col gap={1} style={{ padding: 3, borderRadius: v('menu-radius'), background: SURFACE, border: `1px solid ${BORDER}`, boxShadow: v('menu-shadow'), fontSize: 9.5 }}>
        <span style={{ padding: '2px 4px', borderRadius: 3, background: SUBTLE, color: PRIMARY, fontWeight: 600 }}>Berlin</span>
        <span style={{ padding: '2px 4px', color: TEXT_2 }}>Bern</span>
      </Col>
    </Col>
  ),
  'segmented-control': () => (
    <Row gap={2} style={{ padding: 2, borderRadius: v('radius-md'), background: MUTED, fontSize: 10 }}>
      <span style={{ padding: '3px 8px', borderRadius: v('radius-sm'), background: SURFACE, fontWeight: 600, boxShadow: v('shadow-xs') }}>Day</span>
      <span style={{ padding: '3px 8px', color: TEXT_2 }}>Week</span>
      <span style={{ padding: '3px 8px', color: TEXT_2 }}>Month</span>
    </Row>
  ),
  stepper: () => (
    <Row gap={4} style={{ fontSize: 9 }}>
      {[0, 1, 2].map((i) => (
        <Row key={i} gap={4}>
          {i > 0 && <span style={{ width: 12, height: 1.5, background: i === 1 ? PRIMARY : BORDER }} />}
          <span style={{ width: 18, height: 18, borderRadius: 999, display: 'grid', placeItems: 'center', fontWeight: 700, background: i < 2 ? PRIMARY : SURFACE, color: i < 2 ? ON_PRIMARY : TEXT_3, border: i < 2 ? 'none' : `1.5px solid ${BORDER}` }}>{i === 0 ? <Check size={10} strokeWidth={3} /> : i + 1}</span>
        </Row>
      ))}
    </Row>
  ),
  'button-group': () => (
    <Row gap={0} style={{ borderRadius: v('button-radius'), border: `1px solid ${BORDER}`, overflow: 'hidden', fontSize: 10, background: SURFACE }}>
      {['Left', 'Center', 'Right'].map((t, i) => <span key={t} style={{ padding: '5px 8px', borderLeft: i ? `1px solid ${BORDER}` : undefined, background: i === 0 ? SUBTLE : undefined, color: i === 0 ? PRIMARY : TEXT_2, fontWeight: i === 0 ? 600 : 400 }}>{t}</span>)}
    </Row>
  ),
  banner: () => (
    <Row gap={5} style={{ width: 116, padding: '6px 8px', background: PRIMARY, color: ON_PRIMARY, fontSize: 9.5, fontWeight: 600, borderRadius: 3 }}>
      <Megaphone size={11} style={{ flexShrink: 0 }} /><span style={{ whiteSpace: 'nowrap' }}>Version 2 is live</span><X size={9} style={{ marginLeft: 'auto' }} />
    </Row>
  ),
  stat: () => (
    <Col gap={2} style={{ padding: '6px 9px', borderRadius: v('card-radius'), border: `1px solid ${BORDER}`, background: SURFACE }}>
      <span style={{ fontSize: 9, color: TEXT_2 }}>Revenue</span>
      <span style={{ fontSize: 15, fontWeight: 700, lineHeight: 1 }}>$12.4k</span>
      <span style={{ fontSize: 9, fontWeight: 600, color: v('color-text-success') }}>▲ 8%</span>
    </Col>
  ),
  'number-input': () => (
    <Row gap={0} style={{ ...field, padding: 0, width: 84, overflow: 'hidden' }}>
      <span style={{ width: 22, height: '100%', display: 'grid', placeItems: 'center', borderRight: `1px solid ${BORDER}`, color: TEXT_2 }}><Minus size={10} /></span>
      <span style={{ flex: 1, textAlign: 'center', fontSize: 10.5, fontWeight: 600 }}>3</span>
      <span style={{ width: 22, height: '100%', display: 'grid', placeItems: 'center', borderLeft: `1px solid ${BORDER}`, color: TEXT_2 }}><Plus size={10} /></span>
    </Row>
  ),
  'page-header': () => (
    <Row gap={6} style={{ width: 116, alignItems: 'flex-start', paddingBottom: 6, borderBottom: `1px solid ${BORDER}` }}>
      <Col gap={3} style={{ flex: 1 }}><span style={{ fontSize: 12, fontWeight: 700 }}>Projects</span><span style={bar('90%', 3)} /></Col>
      <span style={bar(24, 9, PRIMARY)} />
    </Row>
  ),
  'tag-input': () => (
    <div style={{ ...field, width: 116, gap: 3, padding: '0 4px' }}>
      {['UX', 'Web'].map((t) => <span key={t} style={{ display: 'inline-flex', alignItems: 'center', gap: 2, padding: '1px 4px', borderRadius: 4, background: SUBTLE, color: PRIMARY, fontSize: 9, fontWeight: 600 }}>{t}<X size={8} /></span>)}
      <span style={{ fontSize: 9.5, color: TEXT_3 }}>Add…</span>
    </div>
  ),
  timeline: () => (
    <Col gap={0} style={{ width: 96 }}>
      {[0, 1, 2].map((i) => (
        <Row key={i} gap={6} style={{ alignItems: 'stretch' }}>
          <Col gap={0} style={{ alignItems: 'center', width: 8 }}>
            <Dot size={8} bg={i === 0 ? PRIMARY : v('color-border-strong')} />
            {i < 2 && <span style={{ flex: 1, width: 1.5, background: BORDER, minHeight: 8 }} />}
          </Col>
          <span style={{ ...bar(i === 1 ? '55%' : '75%', 4, i === 0 ? TEXT_2 : MUTED), marginTop: 2 }} />
        </Row>
      ))}
    </Col>
  ),
  'description-list': () => (
    <Col gap={4} style={{ width: 104, fontSize: 9.5 }}>
      {[['Status', 'Active'], ['Owner', 'Ana'], ['Plan', 'Team']].map(([k, val]) => <Row key={k} style={{ justifyContent: 'space-between' }}><span style={{ color: TEXT_3 }}>{k}</span><span style={{ fontWeight: 600 }}>{val}</span></Row>)}
    </Col>
  ),
  'split-button': () => (
    <Row gap={0} style={{ borderRadius: v('button-radius'), overflow: 'hidden', background: PRIMARY, color: ON_PRIMARY, fontSize: 10.5, fontWeight: 600 }}>
      <span style={{ padding: '5px 10px' }}>Save</span>
      <span style={{ padding: '5px 5px', borderLeft: '1px solid rgb(255 255 255 / 0.35)', display: 'grid', placeItems: 'center' }}><ChevronDown size={11} /></span>
    </Row>
  ),
  'time-picker': () => <div style={{ ...field, width: 84 }}><Clock size={11} color={TEXT_3} /><span style={{ fontSize: 10.5 }}>09:30</span><span style={{ marginLeft: 'auto', fontSize: 9, color: TEXT_3 }}>AM</span></div>,
  'code-block': () => (
    <Col gap={3} style={{ width: 110, padding: 6, borderRadius: v('radius-md'), background: v('color-background-inverse'), position: 'relative' }}>
      <span style={bar('55%', 3.5, PRIMARY)} /><span style={bar('80%', 3.5, 'rgb(255 255 255 / 0.35)')} /><span style={bar('40%', 3.5, 'rgb(255 255 255 / 0.35)')} />
      <Copy size={9} color="rgb(255 255 255 / 0.6)" style={{ position: 'absolute', right: 5, top: 5 }} />
    </Col>
  ),
  kbd: () => (
    <Row gap={3} style={{ fontSize: 10.5, fontWeight: 600 }}>
      {['⌘', 'K'].map((k) => <span key={k} style={{ minWidth: 20, height: 20, padding: '0 5px', display: 'grid', placeItems: 'center', borderRadius: 4, border: `1px solid ${BORDER}`, borderBottomWidth: 2, background: SURFACE }}>{k}</span>)}
    </Row>
  ),
  'tree-view': () => (
    <Col gap={3} style={{ fontSize: 9.5 }}>
      <Row gap={3}><ChevronDown size={9} /><Folder size={10} color={PRIMARY} />src</Row>
      <Row gap={3} style={{ paddingLeft: 12 }}><ChevronRight size={9} color={TEXT_3} /><Folder size={10} color={TEXT_3} />pages</Row>
      <Row gap={3} style={{ paddingLeft: 25, color: TEXT_2 }}>app.tsx</Row>
    </Col>
  ),
  calendar: () => (
    <Col gap={2} style={{ padding: 5, borderRadius: v('radius-md'), border: `1px solid ${BORDER}`, background: SURFACE, fontSize: 8 }}>
      <Row style={{ justifyContent: 'space-between', fontWeight: 700, fontSize: 9 }}><ChevronLeft size={8} />May<ChevronRight size={8} /></Row>
      {[0, 1].map((r) => (
        <Row key={r} gap={2}>
          {[0, 1, 2, 3, 4, 5, 6].map((c) => { const n = r * 7 + c + 1; const on = n === 10; return <span key={c} style={{ width: 11, height: 11, borderRadius: 3, display: 'grid', placeItems: 'center', background: on ? PRIMARY : undefined, color: on ? ON_PRIMARY : TEXT_2 }}>{n}</span> })}
        </Row>
      ))}
    </Col>
  ),
  chart: () => (
    <Row gap={4} style={{ alignItems: 'flex-end', height: 44, paddingBottom: 2, borderBottom: `1px solid ${BORDER}` }}>
      {[18, 30, 22, 38, 27, 42].map((h, i) => <span key={i} style={{ width: 9, height: h, borderRadius: '3px 3px 0 0', background: i === 5 ? PRIMARY : `color-mix(in srgb, ${PRIMARY} 35%, transparent)` }} />)}
    </Row>
  ),
  carousel: () => (
    <Col gap={4} style={{ alignItems: 'center' }}>
      <Row gap={4}>
        <ChevronLeft size={11} color={TEXT_3} />
        <span style={{ width: 70, height: 36, borderRadius: v('radius-md'), background: `linear-gradient(160deg, ${SUBTLE}, ${MUTED})`, display: 'grid', placeItems: 'center', color: PRIMARY }}><ImageIcon size={14} /></span>
        <ChevronRight size={11} color={TEXT_2} />
      </Row>
      <Row gap={3}><Dot size={5} /><Dot size={5} bg={MUTED} /><Dot size={5} bg={MUTED} /></Row>
    </Col>
  ),
  'otp-input': () => (
    <Row gap={3}>
      {['4', '7', '', ''].map((d, i) => <span key={i} style={{ width: 18, height: 22, borderRadius: v('input-radius'), border: `1.5px solid ${i === 2 ? PRIMARY : BORDER}`, background: SURFACE, display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 700 }}>{d}</span>)}
    </Row>
  ),
  rating: () => (
    <Row gap={2}>
      {[0, 1, 2, 3, 4].map((i) => { const c = i < 4 ? v('color-feedback-warning') : v('color-border-strong'); return <Star key={i} size={14} color={c} fill={i < 4 ? c : 'none'} /> })}
    </Row>
  ),
  'color-picker': () => (
    <Col gap={6} style={{ width: 92 }}>
      <span style={{ display: 'block', height: 26, borderRadius: v('radius-sm'), background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${PRIMARY})` }} />
      <Row gap={3}>{[PRIMARY, v('color-feedback-success'), v('color-feedback-warning'), v('color-feedback-error')].map((c, i) => <span key={i} style={{ width: 12, height: 12, borderRadius: 999, background: c, outline: i === 0 ? `1.5px solid ${TEXT}` : undefined, outlineOffset: 1 }} />)}</Row>
    </Col>
  ),
  blockquote: () => (
    <Col gap={3} style={{ width: 100, paddingLeft: 8, borderLeft: `3px solid ${PRIMARY}`, fontSize: 9.5, fontStyle: 'italic', color: TEXT_2 }}>
      <span>“Simple things should be simple.”</span>
    </Col>
  ),
  footer: () => (
    <Col gap={5} style={{ width: 116, padding: 6, borderRadius: v('radius-md'), background: v('color-background-subtle'), border: `1px solid ${BORDER}` }}>
      <Row gap={10}>{[0, 1, 2].map((i) => <Col key={i} gap={3}><span style={bar(18, 3.5, TEXT_2)} /><span style={bar(14, 3)} /><span style={bar(16, 3)} /></Col>)}</Row>
      <span style={{ height: 1, background: BORDER }} />
      <span style={bar(40, 3)} />
    </Col>
  ),
  'bottom-navigation': () => (
    <Row gap={0} style={{ width: 110, height: 30, borderRadius: v('radius-md'), background: SURFACE, border: `1px solid ${BORDER}`, justifyContent: 'space-around' }}>
      {[Home, Search, Star].map((I, i) => <Col key={i} gap={2} style={{ alignItems: 'center', color: i === 0 ? PRIMARY : TEXT_3 }}><I size={12} /><span style={bar(12, 2.5, i === 0 ? PRIMARY : MUTED)} /></Col>)}
    </Row>
  ),
  'skip-link': () => (
    <Col gap={4} style={{ width: 110, alignItems: 'flex-start' }}>
      <span style={{ padding: '3px 7px', borderRadius: v('radius-sm'), background: SURFACE, color: v('color-text-link'), fontSize: 9.5, fontWeight: 600, outline: `2px solid ${v('color-focus-ring')}`, outlineOffset: 1 }}>Skip to content</span>
      <span style={bar('90%', 4)} /><span style={bar('70%', 4)} />
    </Col>
  ),
}

export function CatalogPreview({ id }: { id: string }) {
  const draw = PREVIEWS[id]
  return <div aria-hidden style={{ ...font, fontSize: 11, lineHeight: 1.2 }} className="pointer-events-none flex items-center justify-center select-none">{draw ? draw() : null}</div>
}
