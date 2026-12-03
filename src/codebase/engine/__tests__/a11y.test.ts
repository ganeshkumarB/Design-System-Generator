import { describe, expect, it } from 'vitest'
import type { CodeA11yFinding } from '../../types'
import { file, scan } from './helpers'

/** Scans one component body and returns the findings for one rule */
async function findings(rule: string, jsx: string, extra: Array<{ path: string; content: string }> = []): Promise<CodeA11yFinding[]> {
  const { result } = await scan([file('src/Sample.tsx', `export function Sample(props: any) {\n  return (\n    <div>\n${jsx}\n    </div>\n  )\n}\n`), ...extra])
  return result.a11y.filter((f) => f.rule === rule)
}
const severities = (list: CodeA11yFinding[]) => list.map((f) => f.severity)

describe('static accessibility rules', () => {
  it('img-alt: fails only when alt is absent', async () => {
    const bad = await findings('img-alt', `<img src="a.png" />`)
    expect(bad).toHaveLength(1)
    expect(bad[0]).toMatchObject({ wcag: '1.1.1', severity: 'fail', file: 'src/Sample.tsx', line: 4, column: 1, component: 'src/Sample.tsx#Sample', snippet: '<img src="a.png" />' })
    expect(bad[0].id).toBe('img-alt:src/Sample.tsx:4:1')
    expect(bad[0].message).toBeTruthy()
    expect(bad[0].suggestion).toBeTruthy()
    expect(await findings('img-alt', `<img src="a.png" alt="" /><img src="b.png" alt={props.alt} /><img {...props} /><img src="c.png" aria-hidden="true" />`)).toEqual([])
  })

  it('control-name: fails for empty controls, warns for icon-only components', async () => {
    const list = await findings('control-name', `<button type="button"></button>\n<a href="/x"><svg viewBox="0 0 1 1" /></a>\n<button type="button"><CloseIcon /></button>\n<button id="orphan" type="button" />`)
    // Findings are ordered by severity, then position
    expect(list.map((f) => [f.severity, f.line])).toEqual([['fail', 4], ['fail', 5], ['fail', 7], ['warn', 6]])
    expect(list[3].message).toMatch(/CloseIcon/)
    expect(await findings('control-name', [
      `<button type="button">Save</button>`,
      `<button type="button" aria-label="Close"><CloseIcon /></button>`,
      `<button type="button" title="Close"><CloseIcon /></button>`,
      `<button type="button">{props.label}</button>`,
      `<button type="button"><CloseIcon /><span className="sr-only">Close</span></button>`,
      `<a href="/x"><img src="logo.png" alt="Home" /></a>`,
      `<button {...props} />`,
      `<button type="button"><Icon aria-label="Search" /></button>`,
      `<button type="button">{props.busy ? <Spinner /> : 'Send'}</button>`,
      `<label htmlFor="sw">Dark mode</label><button id="sw" type="button" role="switch" aria-checked={props.on} />`,
      `<label htmlFor={props.swId}>Sync</label><button id={props.swId} type="button" role="switch" aria-checked={props.on} />`,
      `<label>Mute <button type="button" role="switch" aria-checked={props.on} /></label>`,
    ].join('\n'))).toEqual([])
  })

  it('form-label: fails with no label, warns for unmatched ids, passes when labelled', async () => {
    const list = await findings('form-label', `<input type="text" placeholder="Name" />\n<select id="country"><option>x</option></select>\n<textarea id={props.id} />`)
    expect(severities(list).sort()).toEqual(['fail', 'warn', 'warn'])
    expect(list.find((f) => f.severity === 'fail')!.message).toMatch(/placeholder is not a label/)
    expect(await findings('form-label', [
      `<label htmlFor="email">Email</label><input id="email" />`,
      `<label>Name <input /></label>`,
      `<input aria-label="Search" />`,
      `<input aria-labelledby="h" />`,
      `<input type="hidden" name="csrf" />`,
      `<input type="file" hidden onChange={props.pick} />`,
      `<input type="file" className="sr-only" tabIndex={-1} aria-hidden="true" />`,
      `<input type="submit" value="Go" />`,
      `<label htmlFor={props.fieldId}>X</label><textarea id={props.fieldId} />`,
      `<input {...props} />`,
      `<FormField label="City"><input /></FormField>`,
    ].join('\n'))).toEqual([])
  })

  it('interactive-semantics and keyboard-handler', async () => {
    const bad = await findings('interactive-semantics', `<div onClick={props.open}>Open</div>\n<span onClick={props.open} role="button">Open</span>\n<li onClick={props.open} tabIndex={0}>Open</li>`)
    expect(bad.map((f) => [f.severity, f.wcag])).toEqual([['fail', '4.1.2'], ['warn', '2.1.1'], ['warn', '4.1.2']])
    const keys = await findings('keyboard-handler', `<div onClick={props.open}>a</div>\n<div role="button" tabIndex={0} onClick={props.open}>b</div>\n<div role="button" tabIndex={0} onClick={props.open} onKeyDown={props.key}>c</div>`)
    expect(keys).toHaveLength(1)
    expect(keys[0]).toMatchObject({ severity: 'warn', wcag: '2.1.1', line: 5 })
    const ok = `<button type="button" onClick={props.open}>a</button>\n<div role="button" tabIndex={0} onClick={props.open} onKeyDown={props.key}>c</div>\n<div onClick={(e) => e.stopPropagation()}>x</div>\n<div role="presentation" onClick={props.close} />\n<div {...props} onClick={props.open} />\n<Card onClick={props.open} />`
    expect(await findings('interactive-semantics', ok)).toEqual([])
    expect(await findings('keyboard-handler', ok)).toEqual([])
  })

  it('dialog-semantics: warns when aria-modal or the name is missing', async () => {
    const list = await findings('dialog-semantics', `<div role="dialog">x</div>\n<div role="alertdialog" aria-modal="true">y</div>\n<dialog open>z</dialog>`)
    expect(severities(list)).toEqual(['warn', 'warn', 'warn'])
    expect(list[0].message).toMatch(/aria-modal and an accessible name/)
    expect(list[1].message).not.toMatch(/aria-modal and/)
    expect(await findings('dialog-semantics', `<div role="dialog" aria-modal="true" aria-labelledby="t"><h2 id="t">T</h2></div>\n<dialog aria-label="Settings" />\n<div role="dialog" {...props} />`)).toEqual([])
  })

  it('heading-order: warns when a level is skipped inside one component', async () => {
    const list = await findings('heading-order', `<h2>a</h2>\n<h4>b</h4>\n<h5>c</h5>\n<h2>d</h2>`)
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ severity: 'warn', wcag: '1.3.1', line: 5 })
    expect(list[0].message).toMatch(/h2 to h4/)
    expect(await findings('heading-order', `<h1>a</h1><h2>b</h2><h3>c</h3><h2>d</h2>`)).toEqual([])
  })

  it('focus-visible: stylesheets without a replacement, and inline styles as manual', async () => {
    const css = (content: string) => [file('src/sample.css', content)]
    const bad = await findings('focus-visible', '', css(`.btn { color: red; }\n.btn:focus {\n  outline: none;\n}\n.link { outline: 0 }\n`))
    expect(bad.map((f) => [f.file, f.line, f.severity, f.wcag])).toEqual([['src/sample.css', 2, 'warn', '2.4.7'], ['src/sample.css', 5, 'warn', '2.4.7']])
    expect(bad[0].component).toBeUndefined()
    expect(await findings('focus-visible', '', css(`.btn:focus { outline: none; box-shadow: 0 0 0 2px blue; }\n.link { outline: none }\n.link:focus-visible { outline: 2px solid blue }\n.x:focus:not(:focus-visible) { outline: none }\n/* .y { outline: none } */\n`))).toEqual([])
    expect(await findings('focus-visible', '', [file('src/s.scss', `.field {\n  outline: 0;\n  &:focus-visible { outline: 2px solid var(--ring); }\n}\n`)])).toEqual([])
    expect(await findings('focus-visible', '', css(`:focus-visible { outline: 2px solid Highlight }\nbutton { outline: none }\n`))).toEqual([])
    const inline = await findings('focus-visible', `<input aria-label="q" style={{ outline: 'none' }} />`)
    expect(severities(inline)).toEqual(['manual'])
    expect(await findings('focus-visible', `<input aria-label="q" style={{ outlineOffset: 2 }} />`)).toEqual([])
  })

  it('error-message: aria-invalid needs a described error', async () => {
    const list = await findings('error-message', `<input aria-label="Email" aria-invalid={props.bad} />`)
    expect(list.map((f) => [f.severity, f.wcag])).toEqual([['warn', '3.3.1']])
    expect(await findings('error-message', `<input aria-label="Email" aria-invalid={props.bad} aria-describedby="err" />\n<input aria-label="A" aria-invalid="false" />\n<input aria-label="B" aria-invalid aria-errormessage="e" />`)).toEqual([])
  })

  it('positive-tabindex, autofocus and link-href', async () => {
    expect((await findings('positive-tabindex', `<div tabIndex={3} />\n<p tabIndex="2" />`)).map((f) => [f.severity, f.wcag])).toEqual([['warn', '2.4.3'], ['warn', '2.4.3']])
    expect(await findings('positive-tabindex', `<div tabIndex={0} /><div tabIndex={-1} /><div tabIndex={props.t} />`)).toEqual([])
    expect(severities(await findings('autofocus', `<input aria-label="q" autoFocus />`))).toEqual(['warn'])
    expect(await findings('autofocus', `<input aria-label="q" autoFocus={false} /><input aria-label="r" />`)).toEqual([])
    expect(severities(await findings('link-href', `<a onClick={props.go}>Go</a>\n<a href="#" onClick={props.go}>Go</a>`))).toEqual(['warn', 'warn'])
    expect(await findings('link-href', `<a href="/x" onClick={props.track}>Go</a><a name="anchor">x</a>`)).toEqual([])
  })

  it('orders findings by severity and leaves test files out', async () => {
    const { result } = await scan([
      file('src/A.tsx', `export const A = () => <div><h1>t</h1><h3>s</h3><img src="x" /></div>\n`),
      file('src/A.test.tsx', `test('x', () => { render(<img src="x" />) })\n`),
    ])
    expect(result.a11y.map((f) => [f.rule, f.severity, f.file])).toEqual([['img-alt', 'fail', 'src/A.tsx'], ['heading-order', 'warn', 'src/A.tsx']])
  })
})
