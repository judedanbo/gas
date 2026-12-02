import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, useId } from 'vue'
import Bunting from '~/components/seasonal/Bunting.vue'

vi.stubGlobal('useId', useId)

describe('SeasonalBunting', () => {
  it('is decoration only: hidden from screen readers, the pointer and print', () => {
    const svg = mount(Bunting).get('[data-testid="seasonal-bunting"]')
    expect(svg.attributes('aria-hidden')).toBe('true')
    expect(svg.attributes('focusable')).toBe('false')
    expect(svg.classes()).toEqual(
      expect.arrayContaining(['pointer-events-none', 'print:hidden', 'absolute', 'top-full'])
    )
  })

  it('hangs pennants in the flag colours, with the black star', () => {
    const fills = mount(Bunting)
      .findAll('pattern path')
      .map((path) => path.attributes('fill'))
    expect(fills).toEqual(['#CE1126', '#FCD116', '#000000', '#006B3F'])
  })

  it('does not move', () => {
    const html = mount(Bunting).html()
    expect(html).not.toMatch(/animate|animation/)
  })

  // The header and the admin preview can both show it in one app.
  it('fills from its own pattern, so two on a page never clash', () => {
    const page = mount(defineComponent({ render: () => [h(Bunting), h(Bunting)] }))
    const ids = page.findAll('pattern').map((pattern) => pattern.attributes('id'))
    expect(ids).toHaveLength(2)
    expect(ids[0]).not.toBe(ids[1])
    expect(page.findAll('rect')[0].attributes('fill')).toBe(`url(#${ids[0]})`)
  })
})
