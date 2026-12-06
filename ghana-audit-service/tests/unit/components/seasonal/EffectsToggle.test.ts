import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import EffectsToggle from '~/components/seasonal/EffectsToggle.vue'

const CHRISTMAS = {
  icon: 'heroicons:sparkles',
  labelKey: 'seasonal.effects',
  turnOffKey: 'seasonal.turnOff',
  turnOnKey: 'seasonal.turnOn'
}
const LAUNCH = {
  icon: 'heroicons:rocket-launch',
  labelKey: 'seasonal.launch.effects',
  turnOffKey: 'seasonal.launch.turnOff',
  turnOnKey: 'seasonal.launch.turnOn'
}

const optedOut = ref(false)
const toggle = ref(CHRISTMAS)
const setEffectsOn = vi.fn((on: boolean) => {
  optedOut.value = !on
})
vi.stubGlobal('useSeasonalTheme', () => ({ optedOut, setEffectsOn, toggle }))

const mountToggle = () =>
  mount(EffectsToggle, {
    global: {
      mocks: { $t: (key: string) => key },
      stubs: { Icon: { props: ['name'], template: '<i :data-icon="name" />' } }
    }
  })

describe('SeasonalEffectsToggle', () => {
  beforeEach(() => {
    optedOut.value = false
    toggle.value = CHRISTMAS
    setEffectsOn.mockClear()
  })

  it('is a toggle button named "Festive effects", pressed while the effects are on', () => {
    const button = mountToggle().get('button')
    expect(button.attributes('type')).toBe('button')
    expect(button.attributes('aria-pressed')).toBe('true')
    expect(button.text()).toBe('seasonal.effects')
    expect(button.attributes('title')).toBe('seasonal.turnOff')
    expect(button.get('[data-icon]').attributes('data-icon')).toBe('heroicons:sparkles')
  })

  it('takes its name, tooltips and icon from the live theme (the launch: "Celebration effects")', async () => {
    toggle.value = LAUNCH
    const wrapper = mountToggle()
    const button = wrapper.get('button')
    expect(button.text()).toBe('seasonal.launch.effects')
    expect(button.attributes('title')).toBe('seasonal.launch.turnOff')
    expect(button.get('[data-icon]').attributes('data-icon')).toBe('heroicons:rocket-launch')

    await button.trigger('click')
    expect(wrapper.get('button').text()).toBe('seasonal.launch.effects')
    expect(wrapper.get('button').attributes('aria-pressed')).toBe('false')
    expect(wrapper.get('button').attributes('title')).toBe('seasonal.launch.turnOn')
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
