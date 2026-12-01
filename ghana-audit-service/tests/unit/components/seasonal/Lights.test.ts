import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import Lights from '~/components/seasonal/Lights.vue'

describe('SeasonalLights', () => {
  it('is decoration only: hidden from screen readers, the pointer and print', () => {
    const root = mount(Lights).get('[data-testid="seasonal-lights"]')
    expect(root.attributes('aria-hidden')).toBe('true')
    expect(root.classes()).toEqual(expect.arrayContaining(['pointer-events-none', 'print:hidden']))
  })

  it('glows only when animated', () => {
    expect(mount(Lights, { props: { animated: true } }).classes()).toContain(
      'seasonal-lights--animated'
    )
    expect(mount(Lights, { props: { animated: false } }).classes()).not.toContain(
      'seasonal-lights--animated'
    )
  })
})
