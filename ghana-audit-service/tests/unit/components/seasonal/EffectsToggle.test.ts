import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import EffectsToggle from '~/components/seasonal/EffectsToggle.vue'

const optedOut = ref(false)
const setEffectsOn = vi.fn((on: boolean) => {
  optedOut.value = !on
})
vi.stubGlobal('useSeasonalTheme', () => ({ optedOut, setEffectsOn }))

const mountToggle = () =>
  mount(EffectsToggle, {
    global: { mocks: { $t: (key: string) => key }, stubs: { Icon: true } }
  })

describe('SeasonalEffectsToggle', () => {
  beforeEach(() => {
    optedOut.value = false
    setEffectsOn.mockClear()
  })

  it('is a toggle button named "Festive effects", pressed while the effects are on', () => {
    const button = mountToggle().get('button')
    expect(button.attributes('type')).toBe('button')
    expect(button.attributes('aria-pressed')).toBe('true')
    expect(button.text()).toBe('seasonal.effects')
    expect(button.attributes('title')).toBe('seasonal.turnOff')
  })

  it('turns the effects off and on again, keeping its name', async () => {
    const wrapper = mountToggle()
    await wrapper.get('button').trigger('click')
    expect(setEffectsOn).toHaveBeenLastCalledWith(false)
    expect(wrapper.get('button').attributes('aria-pressed')).toBe('false')
    expect(wrapper.get('button').text()).toBe('seasonal.effects')
    expect(wrapper.get('button').attributes('title')).toBe('seasonal.turnOn')

    await wrapper.get('button').trigger('click')
    expect(setEffectsOn).toHaveBeenLastCalledWith(true)
  })
})
