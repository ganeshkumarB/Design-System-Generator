import { describe, expect, it } from 'vitest'
import { GALLERY } from '../../component-generator/gallery'
import { CATALOG } from '../catalog'
import { normaliseStyles, stylesForComponent } from '../useComponentStyles'

describe('component styles', () => {
  it('offers only that component’s styles, every one of them a real gallery item', () => {
    expect(stylesForComponent('button').map((g) => g.category)).toEqual(Array(10).fill('buttons'))
    expect(stylesForComponent('button').some((g) => /tooltip|pagination|dropdown|icon/i.test(g.id))).toBe(false)
    expect(stylesForComponent('icon-button').map((g) => g.id)).toEqual(['btn-icon'])
    expect(stylesForComponent('switch')).toEqual([])
  })

  it('maps every gallery style to at least one catalog component', () => {
    const offered = new Set(CATALOG.flatMap((c) => stylesForComponent(c.id).map((g) => g.id)))
    expect(GALLERY.filter((g) => !offered.has(g.id)).map((g) => g.id)).toEqual([])
  })

  it('drops choices for unknown components or styles', () => {
    expect(normaliseStyles({ button: { galleryId: 'btn-pill', variant: 'primary' }, nope: { galleryId: 'btn-pill', variant: 'x' }, card: { galleryId: 'gone', variant: 'x' } })).toEqual({ button: { galleryId: 'btn-pill', variant: 'primary' } })
    expect(normaliseStyles(undefined)).toEqual({})
  })
})
