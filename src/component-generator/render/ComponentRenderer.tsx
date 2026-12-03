/**
 * Renders a ComponentDefinition as real React elements. Styles come from
 * `effectiveStyle` (variant + size + node + state, responsive by viewport) and
 * resolve to concrete values from the active design system, so the canvas is
 * the same thing the generated code produces. Interactions are the predefined
 * declarative types only; nothing user-supplied ever executes.
 */
import { createElement, useCallback, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { DesignSystem, Theme } from '../../types/designSystem'
import type { ComponentDefinition, ComponentNode, InteractionDef, RenderContext } from '../types/component.types'
import { boxSide, effectiveStyle, hasLeadingIcon, hasTooltip, isFloatingLabel, resolveRefs, resolveTokenValue } from '../engine'
import { buildStateCss, nodeDeclarations } from './stateStyles'
import { ICONS } from './icons'
import { cx } from '../../utils/format'

export interface RendererProps {
  def: ComponentDefinition
  ds: DesignSystem
  theme: Theme
  ctx: RenderContext
  /** Highlight and select nodes on the canvas */
  selectedNodeId?: string | null
  onSelectNode?: (id: string) => void
  className?: string
}

interface RuntimeState {
  pressed: Record<string, boolean>
  checked: Record<string, boolean>
  open: Record<string, boolean>
  tab: Record<string, number>
  values: Record<string, string>
  tip: Record<string, boolean>
}

// Custom properties (`--cg-icon-size`) are passed to React as written; only real CSS properties are camel-cased
const camel = (k: string) => (k.startsWith('--') ? k : k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()))
const toCss = (map: Record<string, string>): CSSProperties => Object.fromEntries(Object.entries(map).map(([k, v]) => [camel(k), v])) as CSSProperties

export function ComponentRenderer({ def, ds, theme, ctx, selectedNodeId, onSelectNode, className }: RendererProps) {
  const [rt, setRt] = useState<RuntimeState>({ pressed: {}, checked: {}, open: {}, tab: {}, values: {}, tip: {} })
  const dialogRef = useRef<Record<string, HTMLDialogElement | null>>({})
  const uid = useId()
  const scope = uid.replace(/[^\w-]/g, '')
  const resolved = useMemo(() => resolveRefs(def, ctx.library), [def, ctx.library])
  // Real :hover, :focus-visible and :active feedback from the definition's state overrides
  const stateCss = useMemo(() => buildStateCss(resolved, ds, theme, ctx, scope), [resolved, ds, theme, ctx, scope])

  const fire = useCallback((node: ComponentNode, trigger: InteractionDef['trigger'], e?: { value?: string }) => {
    for (const i of node.interactions ?? []) {
      if (i.trigger !== trigger) continue
      const target = i.target ?? node.id
      switch (i.type) {
        case 'toggle-pressed': setRt((s) => ({ ...s, pressed: { ...s.pressed, [target]: !s.pressed[target] } })); break
        case 'toggle-checked': setRt((s) => ({ ...s, checked: { ...s.checked, [target]: !s.checked[target] } })); break
        case 'open-dropdown':
        case 'expand-collapse': setRt((s) => ({ ...s, open: { ...s.open, [target]: !s.open[target] } })); break
        case 'switch-tab': setRt((s) => ({ ...s, tab: { ...s.tab, [target]: Number(i.payload?.index ?? 0) } })); break
        case 'open-dialog': dialogRef.current[target]?.showModal(); break
        case 'focus-field': document.getElementById(`${uid}-${target}`)?.focus(); break
        case 'set-value': setRt((s) => ({ ...s, values: { ...s.values, [target]: String(e?.value ?? i.payload?.value ?? '') } })); break
        case 'submit-form': break
        case 'none': break
      }
    }
  }, [uid])

  const render = (node: ComponentNode, depth: number): ReactNode => {
    const styleProps = effectiveStyle(resolved, node, ctx, ds)
    const declarations = nodeDeclarations(ds, theme, node, styleProps)
    // Transitions live in the scoped stylesheet so they respect prefers-reduced-motion
    delete declarations.transition
    const css = toCss(declarations)
    const isRoot = depth === 0
    const selected = selectedNodeId === node.id
    const hidden = node.hidden && !rt.open[node.id] && !Object.entries(rt.open).some(([k, v]) => v && (def.root.children ?? []).some(() => k && node.id.startsWith(k)))
    const common = {
      'data-node': node.id,
      className: cx('cg-node', selected && 'cg-node--selected', ctx.state !== 'default' && isRoot && `is-${ctx.state}`),
      style: css,
      onClick: onSelectNode ? (e: React.MouseEvent) => { e.stopPropagation(); onSelectNode(node.id) } : undefined,
    }
    const disabled = ctx.state === 'disabled' || ctx.state === 'loading'
    const Icon = node.content.icon ? ICONS[node.content.icon] : null
    const iconEl = Icon ? <Icon className="cg-icon" aria-hidden /> : null
    const place = node.content.iconPlacement ?? (node.content.icon ? 'left' : 'none')
    const children = (node.children ?? []).map((c) => render(c, depth + 1))
    const label = node.content.label ?? ''

    switch (node.kind) {
      case 'button':
      case 'icon-button': {
        const pressed = rt.pressed[node.id]
        const tip = hasTooltip(node) ? node.content.tooltip : undefined
        const tipId = `${uid}-${node.id}-tip`
        const setTip = (open: boolean) => setRt((s) => (Boolean(s.tip[node.id]) === open ? s : { ...s, tip: { ...s.tip, [node.id]: open } }))
        const button = (
          <button key={node.id} type="button" {...common} disabled={disabled} aria-describedby={tip ? tipId : undefined} aria-busy={ctx.state === 'loading' || undefined} aria-pressed={node.interactions?.some((i) => i.type === 'toggle-pressed') ? !!pressed : undefined} aria-label={node.a11y?.label ?? (place === 'only' ? label : undefined)} aria-expanded={node.interactions?.some((i) => i.type === 'open-dropdown' || i.type === 'expand-collapse') ? !!rt.open[node.interactions.find((i) => i.type === 'open-dropdown' || i.type === 'expand-collapse')?.target ?? node.id] : undefined}
            onClick={(e) => { common.onClick?.(e); if (!onSelectNode || e.altKey) fire(node, 'click') }}>
            {ctx.state === 'loading' ? <span className="cg-spinner" aria-hidden /> : place === 'left' || place === 'only' ? iconEl : null}
            {place !== 'only' && label}
            {place === 'right' && iconEl}
            {children}
          </button>
        )
        if (!tip) return button
        const tipOpen = rt.tip[node.id] || ctx.state === 'hover' || ctx.state === 'focus'
        return (
          <span key={node.id} className="cg-tipwrap" onMouseEnter={() => setTip(true)} onMouseLeave={() => setTip(false)} onFocus={() => setTip(true)} onBlur={() => setTip(false)} onKeyDown={(e) => { if (e.key === 'Escape') setTip(false) }}>
            {button}
            <span id={tipId} role="tooltip" className="cg-tip" data-placement={node.content.tooltipPlacement ?? 'top'} hidden={!tipOpen}>{tip}</span>
          </span>
        )
      }
      case 'link':
        return <a key={node.id} href={node.content.href ?? '#'} {...common} onClick={(e) => { e.preventDefault(); common.onClick?.(e) }} aria-label={node.a11y?.label}>{place === 'left' && iconEl}{label}{place === 'right' && iconEl}</a>
      case 'input':
      case 'textarea':
      case 'select': {
        const id = `${uid}-${node.id}`
        const value = rt.values[node.id] ?? (node.content.value !== undefined ? String(node.content.value) : '')
        const floating = isFloatingLabel(node)
        const leading = node.kind === 'input' ? hasLeadingIcon(node) : place === 'left' && !!iconEl
        const controlClass = cx('cg-control', leading && 'cg-control--icon')
        const control = node.kind === 'textarea'
          ? <textarea id={id} className={controlClass} style={css} placeholder={node.content.placeholder} value={value} disabled={disabled} aria-label={node.a11y?.label ?? (label ? undefined : node.content.placeholder)} onChange={(e) => { setRt((s) => ({ ...s, values: { ...s.values, [node.id]: e.target.value } })); fire(node, 'change', { value: e.target.value }) }} onFocus={() => fire(node, 'focus')} />
          : node.kind === 'select'
            ? <select id={id} className={controlClass} style={css} value={value} disabled={disabled} aria-label={node.a11y?.label} onChange={(e) => { setRt((s) => ({ ...s, values: { ...s.values, [node.id]: e.target.value } })); fire(node, 'change', { value: e.target.value }) }}>{(node.content.items ?? ['Option A', 'Option B']).map((o) => <option key={o}>{o}</option>)}</select>
            : <input id={id} className={controlClass} style={css} type="text" placeholder={floating ? ' ' : node.content.placeholder} value={value} disabled={disabled} aria-label={node.a11y?.label ?? (label ? undefined : node.content.placeholder)} onChange={(e) => { setRt((s) => ({ ...s, values: { ...s.values, [node.id]: e.target.value } })); fire(node, 'change', { value: e.target.value }) }} onFocus={() => fire(node, 'focus')} />
        return (
          <div key={node.id} data-node={node.id} className={cx('cg-node cg-field', selected && 'cg-node--selected')} style={{ display: 'flex', flexDirection: 'column', gap: 4 }} onClick={common.onClick}>
            {label && !floating && <label htmlFor={id} style={{ fontSize: 13, fontWeight: 500 }}>{label}</label>}
            <div className={cx('cg-field-box', floating && 'cg-float', floating && ctx.state === 'focus' && 'cg-float--up')}>
              {leading && <span className="cg-field-icon">{iconEl}</span>}
              {control}
              {floating && <label htmlFor={id} className="cg-float-label" style={{ left: resolveTokenValue(ds, theme, boxSide(styleProps.padding, 'left') ?? '{spacing.3}'), fontFamily: css.fontFamily, fontSize: css.fontSize, lineHeight: css.lineHeight }}>{label}</label>}
            </div>
            {node.content.description && <span style={{ fontSize: 12, opacity: 0.7 }}>{node.content.description}</span>}
          </div>
        )
      }
      case 'checkbox':
      case 'radio': {
        const id = `${uid}-${node.id}`
        const checked = rt.checked[node.id] ?? Boolean(node.content.value)
        return (
          <label key={node.id} htmlFor={id} {...common} style={{ ...css, display: 'inline-flex', alignItems: 'center', gap: 8, cursor: disabled ? 'not-allowed' : 'pointer' }}>
            <input id={id} type={node.kind} checked={checked} disabled={disabled} onChange={() => { setRt((s) => ({ ...s, checked: { ...s.checked, [node.id]: !checked } })); fire(node, 'change') }} />
            {label}
          </label>
        )
      }
      case 'toggle': {
        const checked = rt.checked[node.id] ?? Boolean(node.content.value)
        return (
          <span key={node.id} {...common} style={{ ...css, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <button type="button" role="switch" aria-checked={checked} disabled={disabled} aria-label={node.a11y?.label ?? label} className="cg-toggle" data-checked={checked} onClick={(e) => { e.stopPropagation(); onSelectNode?.(node.id); setRt((s) => ({ ...s, checked: { ...s.checked, [node.id]: !checked } })); fire(node, 'change') }} />
            {label && <span>{label}</span>}
          </span>
        )
      }
      case 'text': return <p key={node.id} {...common} style={{ margin: 0, ...css }}>{label || node.content.description}</p>
      case 'heading': return createElement(`h${node.content.level ?? 3}`, { key: node.id, ...common, style: { margin: 0, ...css } }, label)
      case 'icon': return <span key={node.id} {...common} style={{ display: 'inline-flex', ...css }} role={node.a11y?.label ? 'img' : undefined} aria-label={node.a11y?.label} aria-hidden={node.a11y?.label ? undefined : true}>{Icon ? <Icon className="cg-icon cg-icon--md" /> : null}</span>
      case 'image': return node.content.src ? <img key={node.id} src={node.content.src} alt={node.content.alt ?? ''} {...common} style={{ display: 'block', objectFit: 'cover', ...css }} /> : <div key={node.id} {...common} role="img" aria-label={node.content.alt ?? 'Image placeholder'} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', ...css }}><ICONS.image size={24} aria-hidden /></div>
      case 'avatar': return <span key={node.id} {...common} role="img" aria-label={node.a11y?.label ?? `Avatar ${node.content.initials ?? ''}`} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', ...css }}>{(node.content.initials ?? 'AB').slice(0, 2).toUpperCase()}</span>
      case 'badge': return <span key={node.id} {...common} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, ...css }}>{place === 'left' && iconEl}{label}</span>
      case 'divider': return <hr key={node.id} {...common} style={{ border: 0, height: 1, width: '100%', ...css }} />
      case 'spacer': return <span key={node.id} {...common} aria-hidden style={{ display: 'block', ...css }} />
      case 'progress': { const v = Math.max(0, Math.min(100, node.content.number ?? 50)); return <div key={node.id} {...common} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} aria-label={node.a11y?.label ?? label} style={{ overflow: 'hidden', ...css }}><div className="cg-progress-bar" style={{ width: `${v}%`, height: '100%', background: 'currentColor' }} /></div> }
      case 'skeleton': return <span key={node.id} {...common} aria-hidden style={{ display: 'block', ...css }} />
      case 'alert':
      case 'toast': return <div key={node.id} role={node.content.tone === 'error' || node.content.tone === 'warning' ? 'alert' : 'status'} {...common} style={{ display: 'flex', gap: 12, ...css }}>{iconEl}<div>{node.content.title && <p style={{ margin: 0, fontWeight: 600 }}>{node.content.title}</p>}{node.content.description && <p style={{ margin: 0 }}>{node.content.description}</p>}</div>{children}</div>
      case 'tabs': {
        const items = node.content.items ?? ['Tab one', 'Tab two', 'Tab three']
        const active = rt.tab[node.id] ?? node.content.number ?? 0
        return (
          <div key={node.id} role="tablist" aria-label={node.a11y?.label ?? 'Tabs'} data-tab-style={node.content.tabStyle ?? 'underline'} {...common} style={{ display: 'flex', ...css }} onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); setRt((s) => ({ ...s, tab: { ...s.tab, [node.id]: (active + (e.key === 'ArrowRight' ? 1 : items.length - 1)) % items.length } })) } }}>
            {items.map((t, i) => <button key={t} type="button" role="tab" aria-selected={i === active} tabIndex={i === active ? 0 : -1} className="cg-tab" data-active={i === active} disabled={disabled} onClick={(e) => { e.stopPropagation(); onSelectNode?.(node.id); setRt((s) => ({ ...s, tab: { ...s.tab, [node.id]: i } })) }}>{t}</button>)}
          </div>
        )
      }
      case 'breadcrumb': { const items = node.content.items ?? ['Home', 'Section', 'Page']; return <nav key={node.id} aria-label="Breadcrumb" {...common}><ol style={{ display: 'flex', gap: 8, listStyle: 'none', margin: 0, padding: 0, ...css }}>{items.map((t, i) => <li key={t} style={{ display: 'inline-flex', gap: 8 }}>{i === items.length - 1 ? <span aria-current="page">{t}</span> : <a href="#" onClick={(e) => e.preventDefault()}>{t}</a>}{i < items.length - 1 && <span aria-hidden>/</span>}</li>)}</ol></nav> }
      case 'pagination': { const total = node.content.number ?? 5; const cur = rt.tab[node.id] ?? 1; return <nav key={node.id} aria-label="Pagination" {...common}><ul style={{ display: 'flex', gap: 4, listStyle: 'none', margin: 0, padding: 0, ...css }}>{Array.from({ length: Math.min(total, 7) }, (_, i) => i + 1).map((p) => <li key={p}><button type="button" className="cg-page" aria-current={p === cur ? 'page' : undefined} data-active={p === cur} onClick={(e) => { e.stopPropagation(); setRt((s) => ({ ...s, tab: { ...s.tab, [node.id]: p } })) }}>{p}</button></li>)}</ul></nav> }
      case 'menu': { const items = node.content.items ?? ['Rename', 'Duplicate', 'Delete']; return <div key={node.id} role="menu" aria-label={node.a11y?.label ?? 'Menu'} {...common} hidden={hidden} style={{ display: hidden ? 'none' : 'flex', flexDirection: 'column', ...css }}>{items.map((t) => <button key={t} type="button" role="menuitem" className="cg-menuitem">{t}</button>)}</div> }
      case 'table': {
        // Same structure as the generated code: headers from `items`, records from `rows`, optional caption
        const headers = node.content.items ?? ['Name', 'Role', 'Status']
        const rows = node.content.rows ?? [['Amara Okafor', 'Owner', 'Active'], ['Jonas Lindqvist', 'Editor', 'Invited']]
        return <table key={node.id} {...common} className={cx(common.className, 'cg-table')} style={{ width: '100%', ...css }}>{node.content.title && <caption>{node.content.title}</caption>}<thead><tr>{headers.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table>
      }
      case 'dialog': return (
        <dialog key={node.id} ref={(el) => { dialogRef.current[node.id] = el }} aria-labelledby={`${uid}-${node.id}-t`} {...common} style={{ ...css }} onClick={(e) => { if (e.target === e.currentTarget) (e.currentTarget as HTMLDialogElement).close() }}>
          {node.content.title && <h2 id={`${uid}-${node.id}-t`} style={{ marginTop: 0 }}>{node.content.title}</h2>}
          {node.content.description && <p>{node.content.description}</p>}
          {children}
          <form method="dialog" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}><button type="submit" className="cg-dialog-close">Close</button></form>
        </dialog>
      )
      case 'collapsible':
      case 'dropdown':
        return <div key={node.id} {...common} hidden={hidden} style={{ ...css, display: hidden ? 'none' : (css.display ?? 'flex'), flexDirection: css.flexDirection ?? 'column' }}>{children}</div>
      case 'ref':
        return <div key={node.id} {...common} style={css}>{children.length ? children : <span style={{ opacity: 0.6 }}>Missing component</span>}</div>
      case 'card':
      case 'stack':
      case 'grid':
      case 'box':
      default:
        return <div key={node.id} {...common} hidden={hidden} style={{ ...css, display: hidden ? 'none' : (css.display ?? (node.kind === 'grid' ? 'grid' : 'flex')), flexDirection: css.flexDirection ?? (node.kind === 'stack' ? 'column' : undefined) }}>{children}</div>
    }
  }

  return <div className={cx('cg-root', className)} data-theme={theme.mode} data-cg={scope}>{stateCss && <style>{stateCss}</style>}{render(resolved.root, 0)}</div>
}
