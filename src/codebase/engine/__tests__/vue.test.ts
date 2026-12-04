import { describe, expect, it } from 'vitest'
import { emptyScanDescription } from '../../../pages/Codebase/helpers'
import { attrProp } from '../vue/analyzer'
import { splitBlocks } from '../vue/sfc'
import { comp, file, ids, scan } from './helpers'

describe('Vue Options API project', () => {
  const files = [
    file('package.json', JSON.stringify({ name: 'shop', dependencies: { vue: '^2.7.0', 'vue-router': '^3.6.0' } })),
    file('src/main.js', `import Vue from 'vue'
import App from './App.vue'
import BaseIcon from './components/BaseIcon.vue'
import router from './router'

Vue.component('base-icon', BaseIcon)
new Vue({ router, render: (h) => h(App) }).$mount('#app')
`),
    file('src/router.js', `import VueRouter from 'vue-router'
export default new VueRouter({
  routes: [
    { path: '/', component: () => import('./pages/Home.vue') },
  ],
})
`),
    file('src/App.vue', `<template>
  <div id="app" class="p-4 bg-white">
    <!-- <app-button>not rendered</app-button> -->
    <app-button size="lg" :disabled="busy" @click="save">Save {{ count < 3 ? 'few' : 'many' }}</app-button>
    <AppButton v-model="text" />
    <router-view />
  </div>
</template>

<script>
import AppButton from './components/AppButton'

export default {
  name: 'App',
  components: { AppButton },
  data: () => ({ busy: false, text: '', count: 0 }),
  methods: { save() {} },
}
</script>
`),
    file('src/components/AppButton.vue', `<template>
  <button :class="['btn', size === 'lg' ? 'px-6' : 'px-4']" :disabled="disabled" @click="$emit('click', $event)">
    <base-icon name="check" />
    <slot />
  </button>
</template>

<script>
export default {
  name: 'AppButton',
  props: {
    size: { type: String, default: 'md', validator: (v) => ['sm', 'md', 'lg'].includes(v) },
    disabled: Boolean,
    label: { type: [String, Number], required: true },
    items: { type: Array, default() { return [] } },
  },
}
</script>

<style scoped>
.btn { color: var(--btn-text); background: #ff6600; }
</style>
`),
    file('src/components/BaseIcon.vue', `<template><svg class="icon"><use :href="'#' + name" /></svg></template>
<script>
export default { props: ['name'] }
</script>
`),
    file('src/pages/Home.vue', `<template>
  <section>
    <app-button label="Go" />
    <el-button type="primary">Plugin button</el-button>
  </section>
</template>
<script>
import AppButton from '../components/AppButton.vue'
export default { components: { AppButton } }
</script>
`),
  ]

  it('finds every single-file component as a Vue SFC', async () => {
    const { result } = await scan(files)
    expect(ids(result)).toEqual([
      'src/App.vue#App',
      'src/components/AppButton.vue#AppButton',
      'src/components/BaseIcon.vue#BaseIcon',
      'src/pages/Home.vue#Home',
    ])
    expect(result.unsupported).toEqual([])
    expect(result.files.find((f) => f.path === 'src/App.vue')?.language).toBe('vue')
    for (const c of result.components) expect(c.kind).toBe('sfc')
  })

  it('reads runtime props, validator values, defaults and $emit events', async () => {
    const { result } = await scan(files)
    const button = comp(result, 'src/components/AppButton.vue#AppButton')
    expect(button.exported).toBe(true)
    expect(button.exportName).toBe('default')
    expect(button.props).toEqual([
      { name: 'size', type: 'string', required: false, defaultValue: "'md'", values: ['sm', 'md', 'lg'] },
      { name: 'disabled', type: 'boolean', required: false },
      { name: 'label', type: 'string | number', required: true },
      { name: 'items', type: 'array', required: false, defaultValue: '[]' },
      { name: '@click', type: 'event', required: false },
    ])
    expect(button.variants).toEqual([{ prop: 'size', values: ['sm', 'md', 'lg'], source: 'validator' }])
    expect(button.elements).toEqual({ button: 1 })
    expect(button.tokenRefs).toEqual(expect.arrayContaining([
      { kind: 'css-var', value: '--btn-text', count: 1 },
      { kind: 'hex-literal', value: '#ff6600', count: 1 },
      { kind: 'tailwind-class', value: 'px-6', count: 1 },
    ]))
    expect(comp(result, 'src/components/BaseIcon.vue#BaseIcon').props).toEqual([{ name: 'name', required: false }])
  })

  it('counts kebab-case and PascalCase template usages, ignoring comments and mustaches', async () => {
    const { result } = await scan(files)
    const button = comp(result, 'src/components/AppButton.vue#AppButton')
    expect(button.usageCount).toBe(3)
    const fromApp = button.usages.filter((u) => u.file === 'src/App.vue')
    expect(fromApp.map((u) => u.line)).toEqual([4, 5])
    expect(fromApp[0]).toMatchObject({ inComponent: 'src/App.vue#App', props: ['size', 'disabled', '@click'] })
    expect(fromApp[1].props).toEqual(['v-model'])
    expect(comp(result, 'src/App.vue#App').dependencies).toEqual(['src/components/AppButton.vue#AppButton'])
  })

  it('resolves globally registered components and extensionless .vue imports', async () => {
    const { result } = await scan(files)
    const icon = comp(result, 'src/components/BaseIcon.vue#BaseIcon')
    expect(icon.usageCount).toBe(1)
    expect(icon.usages[0]).toMatchObject({ file: 'src/components/AppButton.vue', inComponent: 'src/components/AppButton.vue#AppButton', props: ['name'] })
    expect(result.warnings.join(' ')).not.toMatch(/could not be matched/)
  })

  it('counts a lazily routed page as rendered by the router and notes plugin tags it cannot resolve', async () => {
    const { result } = await scan(files)
    const home = comp(result, 'src/pages/Home.vue#Home')
    expect(home.usageCount).toBe(1)
    expect(home.usages[0]).toMatchObject({ file: 'src/router.js', line: 4 })
    expect(result.unused.map((u) => u.id)).not.toContain('src/pages/Home.vue#Home')
    expect(comp(result, 'src/pages/Home.vue#Home').notes.join(' ')).toMatch(/<el-button>.*not registered anywhere/)
  })
})

describe('Vue <script setup> with TypeScript', () => {
  const files = [
    file('src/components/StatusCard.vue', `<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

type Tone = 'info' | 'success' | 'danger'
interface Props {
  /** Card heading */
  title: string
  tone?: Tone
  count?: number
}
const props = withDefaults(defineProps<Props>(), { tone: 'info', count: () => 0 })
const emit = defineEmits<{ (e: 'close'): void; (e: 'select', id: string): void }>()
const model = defineModel<string>('query')
const { t } = useI18n()
const label = computed(() => t(props.title))
</script>

<template>
  <article :class="{ 'bg-red-500': tone === 'danger' }">
    <template v-if="count > 0">
      <h2>{{ label }}</h2>
    </template>
    <template #footer><button @click="emit('close')">Close</button></template>
  </article>
</template>
`),
    file('src/pages/Dashboard.vue', `<script setup lang="ts">
import StatusCard from '@/components/StatusCard.vue'
import * as Ui from '../ui'
const { size = 'md' } = defineProps<{ size?: 'sm' | 'md' }>()
</script>
<template>
  <main>
    <StatusCard title="Revenue" tone="success" @close="onClose" v-model:query="q" />
    <status-card title="Orders" />
    <Ui.Panel />
  </main>
</template>
`),
    file('src/ui/index.ts', `export { default as Panel } from './Panel.vue'\n`),
    file('src/ui/Panel.vue', `<script setup lang="ts">defineOptions({ name: 'UiPanel' })</script>\n<template><div class="panel"><slot /></div></template>\n`),
  ]

  it('reads typed props, withDefaults, typed emits and defineModel', async () => {
    const { result } = await scan(files)
    const card = comp(result, 'src/components/StatusCard.vue#StatusCard')
    expect(card.props).toEqual([
      { name: 'title', type: 'string', required: true, description: 'Card heading' },
      { name: 'tone', type: 'Tone', required: false, defaultValue: "'info'", values: ['info', 'success', 'danger'] },
      { name: 'count', type: 'number', required: false, defaultValue: '0' },
      { name: 'query', type: 'string', required: false },
      { name: '@close', type: 'event', required: false },
      { name: '@select', type: 'event', required: false },
      { name: '@update:query', type: 'event', required: false },
    ])
    expect(card.variants).toEqual([{ prop: 'tone', values: ['info', 'success', 'danger'], source: 'union-type' }])
    expect(card.hooks).toEqual(['useI18n'])
    expect(card.elements).toEqual({ article: 1, h2: 1, button: 1 })
    expect(card.tokenRefs).toContainEqual({ kind: 'tailwind-class', value: 'bg-red-500', count: 1 })
    expect(card.status).toBe('analyzed')
  })

  it('resolves @/ aliases, namespace members and defineOptions names', async () => {
    const { result } = await scan(files)
    const card = comp(result, 'src/components/StatusCard.vue#StatusCard')
    expect(card.usageCount).toBe(2)
    expect(card.usages[0].props).toEqual(['title', 'tone', '@close', 'query'])
    const panel = comp(result, 'src/ui/Panel.vue#UiPanel')
    expect(panel.usageCount).toBe(1)
    const page = comp(result, 'src/pages/Dashboard.vue#Dashboard')
    expect(page.props).toEqual([{ name: 'size', type: "'sm' | 'md'", required: false, defaultValue: "'md'", values: ['sm', 'md'] }])
  })
})

describe('Vue mixins', () => {
  const files = [
    file('package.json', JSON.stringify({ name: 'app', dependencies: { vue: '^2.7.0', 'vue-mixins-kit': '1.0.0' } })),
    file('src/mixins/base.js', `export const baseMixin = { props: { qa: { type: String, default: '' } } }\n`),
    file('src/mixins/sizable.js', `import { baseMixin } from './base'
export default {
  mixins: [baseMixin],
  props: {
    size: { type: String, default: 'md', validator: (v) => ['sm', 'md', 'lg'].includes(v) },
    label: String,
  },
}
`),
    file('src/components/BaseField.vue', `<template><div><slot /></div></template>
<script>
export default { name: 'BaseField', props: { name: { type: String, required: true } } }
</script>
`),
    file('src/components/TextField.vue', `<template><base-field :name="name"><input :value="value" /></base-field></template>
<script>
import Sizable from '../mixins/sizable'
import BaseField from './BaseField.vue'
import { tracking } from 'vue-mixins-kit'
export default {
  extends: BaseField,
  mixins: [Sizable, tracking, makeMixin('x')],
  components: { BaseField },
  props: { value: String, label: { type: String, required: true } },
}
</script>
`),
  ]

  it('merges props from nested mixins and extends, keeping the component’s own declarations', async () => {
    const { result } = await scan(files)
    const field = comp(result, 'src/components/TextField.vue#TextField')
    expect(field.props.map((p) => p.name)).toEqual(['value', 'label', 'name', 'size', 'qa'])
    expect(field.props.find((p) => p.name === 'label')).toEqual({ name: 'label', type: 'string', required: true })
    expect(field.props.find((p) => p.name === 'name')).toMatchObject({ required: true })
    expect(field.variants).toEqual([{ prop: 'size', values: ['sm', 'md', 'lg'], source: 'validator' }])
    expect(field.notes.join(' | ')).toMatch(/Includes props from mixins BaseField, Sizable/)
  })

  it('marks mixins it cannot read as partial, saying which and why', async () => {
    const { result } = await scan(files)
    const field = comp(result, 'src/components/TextField.vue#TextField')
    expect(field.status).toBe('partial')
    const notes = field.notes.join(' | ')
    expect(notes).toMatch(/Mixin tracking \(vue-mixins-kit\) comes from a package and is not read/)
    expect(notes).toMatch(/Mixins makeMixin\('x'\) are built at runtime/)
  })

  it('leaves a component whose mixins all resolve fully analysed', async () => {
    const { result } = await scan([
      ...files.slice(0, 3),
      file('src/components/Chip.vue', `<template><span /></template>\n<script>\nimport Sizable from '../mixins/sizable'\nexport default { mixins: [Sizable] }\n</script>\n`),
    ])
    const chip = comp(result, 'src/components/Chip.vue#Chip')
    expect(chip.status).toBe('analyzed')
    expect(chip.props.map((p) => p.name)).toEqual(['size', 'label', 'qa'])
  })
})

describe('Vue class components', () => {
  it('reads @Component options and @Prop decorators', async () => {
    const { result } = await scan([
      file('src/Toggle.vue', `<template><label><input type="checkbox" :checked="value"><child-thing /></label></template>
<script lang="ts">
import { Component, Prop, Vue } from 'vue-property-decorator'
import ChildThing from './ChildThing.vue'

@Component({ components: { ChildThing } })
export default class Toggle extends Vue {
  @Prop({ type: Boolean, default: false }) readonly value!: boolean
  @Prop() readonly size?: 'sm' | 'lg'
}
</script>
`),
      file('src/ChildThing.vue', `<template><span /></template>`),
    ])
    const toggle = comp(result, 'src/Toggle.vue#Toggle')
    expect(toggle.props).toEqual([
      { name: 'value', type: 'boolean', required: false, defaultValue: 'false' },
      { name: 'size', type: "'sm' | 'lg'", required: false, values: ['sm', 'lg'] },
    ])
    expect(comp(result, 'src/ChildThing.vue#ChildThing').usageCount).toBe(1)
  })
})

describe('Vue SFC reading', () => {
  it('splits blocks with nested templates and keeps offsets', () => {
    const src = `<template>\n  <div><template v-if="a"><p /></template></div>\n</template>\n<script setup>\nconst x = '</template>'\n</script>\n<style>a{}</style>`
    const blocks = splitBlocks(src)
    expect(blocks.map((b) => b.type)).toEqual(['template', 'script', 'style'])
    expect(src.slice(blocks[0].start, blocks[0].end)).toBe('\n  <div><template v-if="a"><p /></template></div>\n')
    expect(blocks[1].attrs.setup).toBe(true)
  })

  it('maps template attributes to the props they pass', () => {
    expect(['title', ':max-length', 'v-bind:items', '@update:model-value', 'v-on:click.stop', 'v-model', 'v-model:title', 'v-if', '#default', 'key', 'ref', ':title.sync', 'class'].map(attrProp))
      .toEqual(['title', 'maxLength', 'items', '@update:model-value', '@click', 'v-model', 'title', undefined, undefined, undefined, undefined, 'title', 'class'])
  })

  it('places a <script setup> component at its first block and an options component at its export', async () => {
    const { result } = await scan([
      file('src/A.vue', `<template>\n  <p />\n</template>\n\n<script setup>\nconst x = 1\n</script>\n`),
      file('src/B.vue', `<template><p /></template>\n<script>\nimport x from './x'\nexport default { name: 'B' }\n</script>\n`),
    ])
    expect(comp(result, 'src/A.vue#A').line).toBe(1)
    expect(comp(result, 'src/B.vue#B').line).toBe(4)
  })

  it('reports an empty .vue file as empty', async () => {
    const { result } = await scan([file('src/Empty.vue', ''), file('src/Notes.vue', '<i18n>{}</i18n>')])
    expect(result.unsupported).toEqual([
      { path: 'src/Empty.vue', reason: 'The file is empty' },
      { path: 'src/Notes.vue', reason: 'No <template> or <script> block was found, so there is no component to analyse' },
    ])
  })

  it('records a lang="pug" template as partial rather than failing', async () => {
    const { result } = await scan([file('src/Pug.vue', `<template lang="pug">div\n  Foo</template>\n<script>export default {}</script>`)])
    expect(comp(result, 'src/Pug.vue#Pug')).toMatchObject({ status: 'partial' })
  })
})

describe('empty scan description', () => {
  it('names the unsupported framework', () => {
    const stats = { files: 3, parsedFiles: 0 } as Parameters<typeof emptyScanDescription>[0]['stats']
    expect(emptyScanDescription({ unsupported: [{ path: 'a.svelte', reason: 'Svelte components are not analysed yet' }, { path: 'b.svelte', reason: 'Svelte components are not analysed yet' }], stats }))
      .toBe('This project uses a framework the scanner does not read yet: it found 2 Svelte files. The scanner reads React and Vue components.')
    expect(emptyScanDescription({ unsupported: [], stats: { ...stats, parsedFiles: 3 } })).toMatch(/no React or Vue components were recognised/)
  })
})

describe('an app scanned with its shared library', () => {
  const files = [
    file('package.json', JSON.stringify({ name: 'portal', dependencies: { vue: '^2.7.0', '@vue/composition-api': '1.0.0' } })),
    file('src/App.vue', `<template><div><SharedButton /></div></template>
<script>
import SharedButton from '@packages/ui/SharedButton.vue'
import api from '@vue/composition-api'
export default { name: 'App', components: { SharedButton } }
</script>
`),
    file('zrepository/packages/ui/SharedButton.vue', `<template><button class="btn"><slot /></button></template>
<script>
export default { name: 'SharedButton' }
</script>
`),
  ]

  it('maps an alias the scan cannot read to a folder of that name, and leaves declared packages alone', async () => {
    const { result } = await scan(files)
    const shared = comp(result, 'zrepository/packages/ui/SharedButton.vue#SharedButton')
    expect(shared.usages.map((u) => u.file)).toEqual(['src/App.vue'])
    expect(result.warnings.some((w) => w.includes('"@name/…" mapped to a folder'))).toBe(true)
  })
})
