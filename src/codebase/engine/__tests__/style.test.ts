import { describe, expect, it } from 'vitest'
import { combine, notDefaultLook, stateOf, stylesheetFacts, templateDecls, utilityDecl } from '../style'
import { comp, file, scan } from './helpers'
import { catalogTypeOf, ownSlotValue } from '../../../engine/componentDetect'

describe('style facts', () => {
  it('reads utility classes with their states', () => {
    expect(utilityDecl('rounded-full')).toEqual({ state: 'base', prop: 'border-radius', value: '9999px' })
    expect(utilityDecl('hover:bg-blue-600')).toEqual({ state: 'hover', prop: 'background-color', value: 'tw:blue-600' })
    expect(utilityDecl('focus-visible:ring-2')).toEqual({ state: 'focus', prop: 'ring', value: '2px' })
    expect(utilityDecl('disabled:opacity-50')).toEqual({ state: 'disabled', prop: 'opacity', value: '0.5' })
    expect(utilityDecl('bg-white/10')?.value).toBe('tw:white/10')
    expect(utilityDecl('bg-cover')).toBeUndefined()
    expect(utilityDecl('px-4')).toEqual({ state: 'base', prop: 'padding-x', value: '16px' })
    expect(utilityDecl('border-b-2')).toEqual({ state: 'base', prop: 'border-bottom', value: '2px' })
    expect(utilityDecl('dark:bg-black')).toBeUndefined()
    expect(utilityDecl('text-center')).toBeUndefined()
    expect(utilityDecl('btn')).toBeUndefined()
  })

  it('reads the state from a selector', () => {
    expect(stateOf('.btn:hover')).toBe('hover')
    expect(stateOf('.btn:not(:disabled):hover')).toBe('hover')
    expect(stateOf('.btn[disabled]')).toBe('disabled')
    expect(stateOf('.tab.is-active')).toBe('active')
    expect(stateOf('.btn:focus-visible')).toBe('focus')
    expect(stateOf('.btn')).toBe('base')
  })

  it('keys stylesheet rules by the classes they select and keeps variables', () => {
    const { rules, vars } = stylesheetFacts(`
      $pad: 12px;
      :root { --radius-md: 6px; }
      .btn { border-radius: var(--radius-md); padding: 0 $pad; }
      .btn:hover { background: #2450d8; }
      .btn.btn--ghost { background: transparent; border: 1px solid currentColor; }
      .card .title { font-weight: 600; }
      .btn::after { box-shadow: 0 0 8px red; }
      .tab.active { border-bottom: 2px solid blue; }
    `)
    expect(rules.btn.base).toEqual({ 'border-radius': ['var(--radius-md)'], padding: ['0 $pad'] })
    expect(rules.btn.hover).toEqual({ 'background-color': ['#2450d8'] })
    expect(rules['btn.btn--ghost'].base?.['background-color']).toEqual(['transparent'])
    expect(rules.title.base).toEqual({ 'font-weight': ['600'] })
    expect(rules.card).toBeUndefined()
    expect(rules.btn.base?.['box-shadow']).toBeUndefined()
    expect(rules.tab.active).toEqual({ 'border-bottom': ['2px solid blue'] })
    expect(vars).toMatchObject({ '--radius-md': '6px', $pad: '12px' })
  })

  it('reads styled-components templates for the element itself only', () => {
    const d = templateDecls(`
      border-radius: 999px;
      background: linear-gradient(90deg, #f0f, #0ff);
      &:hover { box-shadow: 0 0 12px #f0f; }
      & svg { width: 16px; }
    `)
    expect(d.base).toEqual({ 'border-radius': ['999px'], 'background-image': ['linear-gradient(90deg, #f0f, #0ff)'] })
    expect(d.hover).toEqual({ 'box-shadow': ['0 0 12px #f0f'] })
    expect(d.base?.width).toBeUndefined()
  })
})

describe('style facts with awkward names', () => {
  it('treats class names like constructor as ordinary classes', () => {
    const { rules } = stylesheetFacts('.constructor { color: red; } .toString:hover { opacity: .5; }')
    expect(rules['constructor' as string].base).toEqual({ color: ['red'] })
    expect(rules['toString' as string].hover).toEqual({ opacity: ['.5'] })
  })
})

describe('style resolution in a React project', () => {
  const files = [
    file('package.json', JSON.stringify({ name: 'app', dependencies: { react: '^19.0.0', tailwindcss: '^4.0.0', 'styled-components': '^6.0.0' } })),
    file('src/styles/global.css', `:root { --brand: #2450d8; --radius-lg: 12px; }
.panel { border-radius: var(--radius-lg); box-shadow: 0 8px 24px rgba(0,0,0,.12); }
`),
    file('src/main.tsx', `import './styles/global.css'
import { App } from './App'
export default App
`),
    file('src/components/Button.tsx', `import { cva } from 'class-variance-authority'
const button = cva('inline-flex h-9 items-center rounded-full px-4 font-medium focus-visible:ring-2 disabled:opacity-50', {
  variants: { variant: { primary: 'bg-blue-600 hover:bg-blue-700 text-white', ghost: 'bg-transparent hover:bg-slate-100' } },
})
export function Button({ variant = 'primary', ...props }: { variant?: 'primary' | 'ghost' }) {
  return <button className={button({ variant })} {...props} />
}
`),
    file('src/components/Card.module.css', `.card { border: 1px solid var(--line, #e5e7eb); border-radius: 8px; }
.card:hover { box-shadow: 0 4px 12px rgba(0,0,0,.08); }
.unused { color: red; }
`),
    file('src/components/Card.tsx', `import styles from './Card.module.css'
export function Card({ children }: { children: React.ReactNode }) {
  return <div className={styles.card}>{children}</div>
}
`),
    file('src/components/Glass.tsx', `import styled from 'styled-components'
export const Glass = styled.div\`
  background: rgba(255, 255, 255, 0.12);
  backdrop-filter: blur(12px);
  border-radius: 16px;
\`
`),
    file('src/components/Panel.tsx', `export function Panel({ children }: { children: React.ReactNode }) {
  return <section className="panel vendor-widget" style={{ padding: 16, borderRadius: 4 }}>{children}</section>
}
`),
    file('src/App.tsx', `import { Button } from './components/Button'
import { Card } from './components/Card'
import { Glass } from './components/Glass'
import { Panel } from './components/Panel'
export function App() {
  return <Panel><Card><Glass><Button variant="ghost" /></Glass></Card></Panel>
}
`),
  ]

  it('translates utility classes from a cva definition, with states', async () => {
    const { result } = await scan(files)
    const b = comp(result, 'src/components/Button.tsx#Button')
    expect(b.style?.decls.base?.['border-radius']).toEqual(['9999px'])
    expect(b.style?.decls.base?.['background-color']).toEqual(expect.arrayContaining(['tw:blue-600', 'transparent']))
    expect(b.style?.decls.hover?.['background-color']).toEqual(expect.arrayContaining(['tw:blue-700', 'tw:slate-100']))
    expect(b.style?.decls.focus?.ring).toEqual(['2px'])
    expect(b.style?.decls.disabled?.opacity).toEqual(['0.5'])
    expect(b.style?.sources.map((s) => s.kind)).toEqual(['tailwind'])
    expect(b.semantics).toBeUndefined()
  })

  it('matches CSS module keys to the module file only', async () => {
    const { result } = await scan(files)
    const c = comp(result, 'src/components/Card.tsx#Card')
    expect(c.style?.decls.base).toEqual({ border: ['1px solid #e5e7eb'], 'border-radius': ['8px'] })
    expect(c.style?.decls.hover?.['box-shadow']).toEqual(['0 4px 12px rgba(0,0,0,.08)'])
    expect(c.style?.sources).toEqual([{ kind: 'css-module', file: 'src/components/Card.module.css', detail: '.card', count: 3 }])
  })

  it('reads styled-components declarations', async () => {
    const { result } = await scan(files)
    const g = comp(result, 'src/components/Glass.tsx#Glass')
    expect(g.style?.decls.base?.['backdrop-filter']).toEqual(['blur(12px)'])
    expect(g.style?.sources[0].kind).toBe('styled')
  })

  it('falls back to global stylesheets, resolves variables, and lists what it could not find', async () => {
    const { result } = await scan(files)
    const p = comp(result, 'src/components/Panel.tsx#Panel')
    expect(p.style?.decls.base?.['border-radius']).toEqual(expect.arrayContaining(['4px', '12px']))
    expect(p.style?.decls.base?.padding).toEqual(['16px'])
    expect(p.style?.sources.map((s) => s.kind)).toEqual(['inline', 'global-class'])
    expect(p.style?.unmatched).toEqual(['vendor-widget'])
  })
})

describe('style resolution in a Vue project', () => {
  const files = [
    file('package.json', JSON.stringify({ name: 'portal', dependencies: { vue: '^2.7.0' } })),
    file('src/assets/theme.scss', `$radius-pill: 999px;
:root { --primary: #0a66c2; }
`),
    file('src/components/AppTabs.vue', `<template>
  <nav role="tablist" class="tabs">
    <a v-for="t in tabs" :key="t" :class="['tab', { 'is-active': t === value }]" :aria-selected="t === value" @click="$emit('input', t)">{{ t }}</a>
  </nav>
</template>
<script>
export default { name: 'AppTabs', props: { tabs: Array, value: String } }
</script>
<style scoped lang="scss">
.tab { padding: 8px 12px; border-bottom: 2px solid transparent; }
.tab.is-active { border-bottom-color: var(--primary); }
</style>
`),
    file('src/components/StatusPill.vue', `<template>
  <span :class="\`pill pill--\${tone}\`" style="font-size: 12px"><slot /></span>
</template>
<script>
export default { props: { tone: { type: String, default: 'info' } } }
</script>
<style lang="scss">
.pill { border-radius: $radius-pill; }
.pill--info { background: #e8f1fb; }
.pill--danger { background: #fdecec; }
</style>
`),
  ]

  it("matches the template classes to the component's own style block, with states and semantics", async () => {
    const { result } = await scan(files)
    const t = comp(result, 'src/components/AppTabs.vue#AppTabs')
    expect(t.style?.decls.base?.['border-bottom']).toEqual(['2px solid transparent'])
    expect(t.style?.decls.active?.['border-bottom']).toEqual(['#0a66c2'])
    expect(t.style?.sources[0]).toMatchObject({ kind: 'sfc-style', file: 'src/components/AppTabs.vue' })
    expect(t.semantics).toEqual(expect.arrayContaining(['role=tablist', 'aria-selected', 'onClick']))
  })

  it('follows a template-literal class prefix and SCSS variables', async () => {
    const { result } = await scan(files)
    const p = comp(result, 'src/components/StatusPill.vue#StatusPill')
    expect(p.style?.decls.base?.['border-radius']).toEqual(['999px'])
    expect(p.style?.decls.base?.['background-color']).toEqual(['#e8f1fb', '#fdecec'])
    expect(p.style?.decls.base?.['font-size']).toEqual(['12px'])
  })
})

describe('overrides are not the default look', () => {
  it('leaves out dark-theme ancestors and error states, and keeps the rest', () => {
    const { rules } = stylesheetFacts(`
      .dropdown { background-color: #ffffff; border-radius: 4px; }
      html.zsiqdark .dropdown { background-color: #333333; }
      [data-theme="dark"] .dropdown { color: #eeeeee; }
      .dropdown.error { border-color: #cc3939; }
      .field:invalid { border-color: #cc3939; }
      .dropdown:hover { background-color: #f3f4f6; }
      .btn-dark { background-color: #111111; }
    `)
    expect(rules.dropdown.base).toEqual({ 'background-color': ['#ffffff'], 'border-radius': ['4px'] })
    expect(rules.dropdown.hover).toEqual({ 'background-color': ['#f3f4f6'] })
    expect(rules['dropdown.error']).toBeUndefined()
    expect(rules.field).toBeUndefined()
    // a dark variant of a component is still that component's look
    expect(rules['btn-dark'].base).toEqual({ 'background-color': ['#111111'] })
  })

  it('recognises theme and error selectors', () => {
    expect(notDefaultLook('.dark .card', '.card')).toBe(true)
    expect(notDefaultLook('body.night-mode .card', '.card')).toBe(true)
    expect(notDefaultLook('.card', '.card')).toBe(false)
    expect(notDefaultLook('.darken .card', '.card')).toBe(false)
    expect(notDefaultLook('.input.has-error', '.input.has-error')).toBe(true)
  })
})

describe('the outermost element is the component surface', () => {
  const files = [
    file('package.json', JSON.stringify({ name: 'portal', dependencies: { vue: '^2.7.0' } })),
    file('src/components/DropDown.vue', `<template>
  <transition name="fade">
    <div class="dropdown" style="padding: 6px">
      <ul class="option-list"><li class="option">One</li></ul>
    </div>
  </transition>
</template>
<script>
export default { name: 'DropDown' }
</script>
<style>
.dropdown { background: #ffffff; border-radius: 4px; }
.option-list { background: #333333; color: #ffffff; }
</style>
`),
  ]

  it('records which values style the root, so an inner list does not colour the whole component', async () => {
    const { result } = await scan(files)
    const d = comp(result, 'src/components/DropDown.vue#DropDown')
    expect(d.style?.decls.base?.['background-color']).toEqual(['#ffffff', '#333333'])
    expect(d.style?.root).toEqual(expect.arrayContaining(['base|background-color|#ffffff', 'base|border-radius|4px', 'base|padding|6px']))
    expect(d.style?.root).not.toContain('base|background-color|#333333')
    expect(ownSlotValue(d, 'background')?.raw).toBe('#ffffff')
    expect(ownSlotValue(d, 'text')).toBeUndefined()
  })
})

describe('library match for loaders', () => {
  it('does not draw a spinner as a progress bar', () => {
    expect(catalogTypeOf({ name: 'LoadingIcon', elements: {} }, undefined)).toBeNull()
    expect(catalogTypeOf({ name: 'UploadProgress', elements: {} }, undefined)).toBe('progress-bar')
  })
})

describe('a codebase styled with global LESS and a dark theme', () => {
  const files = [
    file('package.json', JSON.stringify({ name: 'portal', dependencies: { vue: '^2.7.0' } })),
    file('src/styles/dark-variables.less', `:root.zsiqdark { --field-bg: #101019; --field-bdr: #333538; }
`),
    file('src/styles/lite-variables.less', `:root { --field-bg: #fff; --field-bdr: #e8e8e8; }
`),
    file('src/styles/settings.less', `.drpdwn-input { background-color: var(--field-bg); border: 1px solid var(--field-bdr); border-radius: 4px; }
.drpdwn-list { background-color: #292e45; }
`),
    file('src/components/AutoComplete.vue', `<template>
  <div class="drpdwn-input">
    <ul class="drpdwn-list"><li>One</li></ul>
  </div>
</template>
<script>
export default { name: 'AutoComplete' }
</script>
`),
  ]

  it('reads variables from the light theme and takes the shared class on the root as the look', async () => {
    const { result } = await scan(files)
    const a = comp(result, 'src/components/AutoComplete.vue#AutoComplete')
    expect(a.style?.decls.base?.['background-color']).toContain('#fff')
    expect(a.style?.decls.base?.['background-color']).not.toContain('#101019')
    expect(ownSlotValue(a, 'background')?.raw).toBe('#fff')
    expect(ownSlotValue(a, 'border')?.raw).toBe('1px solid #e8e8e8')
    expect(ownSlotValue(a, 'radius')?.raw).toBe('4px')
  })
})

describe('nested selector lists', () => {
  it('combines every child with every parent, so an override in context stays in context', () => {
    expect(combine('.a, .b', '.c, &:hover')).toBe('.a .c, .b .c, .a:hover, .b:hover')
    const f = stylesheetFacts(`.btn { background: blue; }
.popup { .btn, .btn:hover { background: grey; } }
.chip { color: red; }
.panel .tag { color: green; }`)
    expect(f.rules.btn.base?.['background-color']).toEqual(['blue'])
    expect(f.rules.btn.hover).toBeUndefined()
    expect(f.bare).toEqual(expect.arrayContaining(['btn', 'chip']))
    expect(f.bare).not.toContain('tag')
    // A class styled only in context still has those values
    expect(f.rules.tag.base?.color).toEqual(['green'])
  })
})

describe('classes that come from props, computed properties and wrapper children', () => {
  const files = [
    file('package.json', JSON.stringify({ name: 'portal', dependencies: { vue: '^2.7.0' } })),
    file('src/styles/style.less', `.siq-btn { background-color: #0080ff; border-radius: 4px; }
.popup .siq-btn { background-color: #8d9398; }
.modal .siq-btn { background-color: #8d9398; }
.sheet .siq-btn { background-color: #8d9398; }
.drawer .siq-btn { background-color: #8d9398; }
`),
    file('src/components/ButtonComponent.vue', `<template>
  <div :class="[className, { 'btn-disabled': isDisabled }]"><span>{{ content }}</span></div>
</template>
<script>
export default { name: 'ButtonComponent', props: { className: { type: String, default: 'siq-btn' }, isDisabled: Boolean, content: String } }
</script>
`),
    file('src/components/InputComponent.vue', `<template>
  <div class="input-wrapper">
    <slot name="pre" />
    <div :class="[containerClass]"><input /></div>
    <div class="emoji-cont">:)</div>
  </div>
</template>
<script>
export default {
  name: 'InputComponent',
  props: { hasError: Boolean },
  computed: {
    containerClass() {
      let list = ['input-container']
      if (this.hasError) list.push('input-error')
      return list
    }
  }
}
</script>
<style scoped>
.input-wrapper { line-height: 1; }
.input-container { background-color: #ffffff; border: 1px solid #d6d6d6; border-radius: 4px; }
.input-error { border-color: #cc3939; }
.emoji-cont { box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25); }
.line-input .input-container { border-radius: 0; }
</style>
`),
  ]

  it('reads the class a prop defaults to, and its plain rule over overrides elsewhere', async () => {
    const { result } = await scan(files)
    const b = comp(result, 'src/components/ButtonComponent.vue#ButtonComponent')
    expect(ownSlotValue(b, 'background')?.raw).toBe('#0080ff')
    expect(ownSlotValue(b, 'radius')?.raw).toBe('4px')
  })

  it('takes a wrapper’s first classed child as the surface, with classes a computed property always returns', async () => {
    const { result } = await scan(files)
    const i = comp(result, 'src/components/InputComponent.vue#InputComponent')
    expect(ownSlotValue(i, 'background')?.raw).toBe('#ffffff')
    expect(ownSlotValue(i, 'border')?.raw).toBe('1px solid #d6d6d6')
    expect(ownSlotValue(i, 'radius')?.raw).toBe('4px')
    expect(ownSlotValue(i, 'shadow')).toBeUndefined()
  })
})
