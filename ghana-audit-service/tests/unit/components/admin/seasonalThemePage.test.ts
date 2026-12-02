import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import {
  computed,
  defineComponent,
  h,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref
} from 'vue'
import { useUnsavedChanges } from '../../../../composables/useUnsavedChanges'
import {
  SEASONAL_THEMES,
  defaultSeasonalThemeSettings,
  themeDefaultEffects,
  type SeasonalThemeSettings
} from '../../../../utils/seasonalTheme'
import type { AdminSeasonalTheme } from '../../../../types/admin'

const NOW = new Date('2026-12-01T10:00:00.000Z')

const api = { get: vi.fn(), put: vi.fn() }
const toast = { success: vi.fn(), error: vi.fn() }
let canUpdate = true

vi.stubGlobal('ref', ref)
vi.stubGlobal('reactive', reactive)
vi.stubGlobal('computed', computed)
vi.stubGlobal('nextTick', nextTick)
vi.stubGlobal('onMounted', onMounted)
vi.stubGlobal('onBeforeUnmount', onBeforeUnmount)
vi.stubGlobal('onBeforeRouteLeave', () => {})
vi.stubGlobal('definePageMeta', () => {})
vi.stubGlobal('useHead', () => {})
vi.stubGlobal('useAdminApi', () => api)
vi.stubGlobal('useAdminAuth', () => ({ hasPermission: () => canUpdate }))
vi.stubGlobal('useToast', () => toast)
vi.stubGlobal('useNow', () => ref(NOW))
vi.stubGlobal('useUnsavedChanges', useUnsavedChanges)

/** A control stub that renders its label and passes v-model through a plain input. */
function control(name: string, type: 'checkbox' | 'text') {
  return defineComponent({
    name,
    props: {
      modelValue: { type: [String, Number, Boolean, null], default: null },
      label: { type: String, default: '' },
      error: { type: String, default: undefined },
      disabled: { type: Boolean, default: false }
    },
    emits: ['update:modelValue'],
    setup(props, { emit }) {
      return () =>
        h('label', { 'data-label': props.label }, [
          props.label,
          type === 'checkbox'
            ? h('input', {
                type: 'checkbox',
                checked: props.modelValue,
                disabled: props.disabled,
                onChange: (e: Event) =>
                  emit('update:modelValue', (e.target as HTMLInputElement).checked)
              })
            : h('input', {
                value: props.modelValue ?? '',
                disabled: props.disabled,
                onInput: (e: Event) =>
                  emit('update:modelValue', (e.target as HTMLInputElement).value)
              }),
          props.error ? h('span', { class: 'field-error' }, props.error) : null
        ])
    }
  })
}

const stubs = {
  AdminFormAdminSwitch: control('AdminFormAdminSwitch', 'checkbox'),
  AdminFormAdminSelect: control('AdminFormAdminSelect', 'text'),
  AdminFormAdminInput: control('AdminFormAdminInput', 'text'),
  UiDateTimePicker: control('UiDateTimePicker', 'text'),
  UiLoadingSpinner: true,
  SeasonalGreeting: defineComponent({
    name: 'SeasonalGreeting',
    props: { text: { type: String, default: '' } },
    setup: (props) => () => h('span', { 'data-testid': 'preview-greeting' }, props.text)
  }),
  SeasonalLights: defineComponent({
    name: 'SeasonalLights',
    props: { animated: { type: Boolean, default: true } },
    setup: () => () => h('span', { 'data-testid': 'preview-lights' })
  }),
  SeasonalSnowfall: defineComponent({
    name: 'SeasonalSnowfall',
    setup: () => () => h('span', { 'data-testid': 'preview-snow' })
  }),
  SeasonalBunting: defineComponent({
    name: 'SeasonalBunting',
    setup: () => () => h('span', { 'data-testid': 'preview-bunting' })
  }),
  SeasonalConfetti: defineComponent({
    name: 'SeasonalConfetti',
    props: { mode: { type: String, default: 'continuous' } },
    emits: ['done'],
    setup: (props) => () => h('span', { 'data-testid': `preview-confetti-${props.mode}` })
  })
}

function response(
  settings: Partial<SeasonalThemeSettings> = {},
  isStored = true
): AdminSeasonalTheme {
  return {
    isStored,
    updatedAt: isStored ? NOW.toISOString() : null,
    settings: { ...defaultSeasonalThemeSettings(NOW), ...settings }
  }
}

async function mountPage(data: AdminSeasonalTheme) {
  api.get.mockResolvedValue(data)
  const Page = (await import('../../../../pages/admin/seasonal-theme/index.vue')).default
  const wrapper = mount(Page, { global: { stubs } })
  await flushPromises()
  return wrapper
}

function field(wrapper: Awaited<ReturnType<typeof mountPage>>, label: string) {
  return wrapper.get(`[data-label="${label}"] input`)
}

describe('Seasonal Theme admin page', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    canUpdate = true
    api.get.mockReset()
    api.put.mockReset()
    toast.success.mockReset()
    toast.error.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('reads "Off" before the first save, whatever the defaults say', async () => {
    const wrapper = await mountPage(response({ isEnabled: true }, false))
    expect(api.get).toHaveBeenCalledWith('seasonal-theme')
    expect(wrapper.get('[data-testid="seasonal-status"]').text()).toBe(
      'Off — visitors see no decorations.'
    )
  })

  it('describes a saved schedule in GMT', async () => {
    const wrapper = await mountPage(
      response({
        isEnabled: true,
        startsAt: '2026-12-15T00:00:00.000Z',
        endsAt: '2027-01-07T00:00:00.000Z'
      })
    )
    expect(wrapper.get('[data-testid="seasonal-status"]').text()).toBe(
      'Scheduled — the decorations go up on 15 Dec 2026, 00:00 GMT.'
    )
  })

  it('says when live decorations come down, and warns when they never do', async () => {
    const until = await mountPage(
      response({ isEnabled: true, startsAt: null, endsAt: '2027-01-07T00:00:00.000Z' })
    )
    expect(until.get('[data-testid="seasonal-status"]').text()).toBe(
      'Live — showing until 7 Jan 2027, 00:00 GMT.'
    )
    expect(until.text()).not.toContain('No end date')

    const forever = await mountPage(response({ isEnabled: true, startsAt: null, endsAt: null }))
    expect(forever.get('[data-testid="seasonal-status"]').text()).toBe(
      'Live — showing until switched off.'
    )
    expect(forever.text()).toContain('No end date')
  })

  it('fills the season dates, naming the last whole day', async () => {
    const wrapper = await mountPage(response({ startsAt: null, endsAt: null }))
    const button = wrapper
      .findAll('button')
      .find((b) => b.text().startsWith('Use Christmas season dates'))!
    expect(button.text()).toBe('Use Christmas season dates (15 Dec – 6 Jan)')
    await button.trigger('click')
    expect((field(wrapper, 'Starts').element as HTMLInputElement).value).toBe(
      '2026-12-15T00:00:00.000Z'
    )
    expect((field(wrapper, 'Ends').element as HTMLInputElement).value).toBe(
      '2027-01-07T00:00:00.000Z'
    )
  })

  it('enables Save only for a change, and saves the whole settings', async () => {
    const wrapper = await mountPage(response({ startsAt: null, endsAt: null }))
    const save = wrapper.get('button[type="submit"]')
    expect(save.attributes('disabled')).toBeDefined()

    await field(wrapper, 'Show the seasonal theme').setValue(true)
    expect(save.attributes('disabled')).toBeUndefined()

    const savedBack = response({ isEnabled: true, startsAt: null, endsAt: null })
    api.put.mockResolvedValue(savedBack)
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.put).toHaveBeenCalledWith(
      'seasonal-theme',
      expect.objectContaining({ isEnabled: true, startsAt: null, endsAt: null, theme: 'christmas' })
    )
    expect(toast.success).toHaveBeenCalled()
    expect(wrapper.get('[data-testid="seasonal-status"]').text()).toBe(
      'Live — showing until switched off.'
    )
    expect(save.attributes('disabled')).toBeDefined()
  })

  it('shows the server’s field errors next to the fields', async () => {
    const wrapper = await mountPage(response())
    await field(wrapper, 'Greeting (English)').setValue('')
    api.put.mockRejectedValue({
      data: { data: { errors: { greetingEn: 'Enter the greeting in English.' } } }
    })
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[data-label="Greeting (English)"] .field-error').text()).toBe(
      'Enter the greeting in English.'
    )
    expect(toast.error).toHaveBeenCalledWith('Please correct the highlighted fields.')
  })

  it('previews unsaved changes with the public components', async () => {
    const wrapper = await mountPage(response())
    expect(wrapper.get('[data-testid="preview-greeting"]').text()).toBe(
      defaultSeasonalThemeSettings(NOW).greetingEn
    )
    await field(wrapper, 'Greeting (English)').setValue('Merry Christmas')
    expect(wrapper.get('[data-testid="preview-greeting"]').text()).toBe('Merry Christmas')

    expect(wrapper.find('[data-testid="preview-snow"]').exists()).toBe(true)
    await field(wrapper, 'Animate the preview').setValue(false)
    expect(wrapper.find('[data-testid="preview-snow"]').exists()).toBe(false)
  })

  it('is read-only without the update permission', async () => {
    canUpdate = false
    const wrapper = await mountPage(response())
    expect(field(wrapper, 'Show the seasonal theme').attributes('disabled')).toBeDefined()
    expect(field(wrapper, 'Starts').attributes('disabled')).toBeDefined()
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('You can view these settings but not change them.')
    // The preview stays usable.
    expect(field(wrapper, 'Animate the preview').attributes('disabled')).toBeUndefined()
  })

  describe('website launch theme', () => {
    const launch = () =>
      response({
        theme: 'launch',
        effects: themeDefaultEffects('launch'),
        greetingEn: SEASONAL_THEMES.launch.greeting
      })
    const checked = (wrapper: Awaited<ReturnType<typeof mountPage>>, selector: string) =>
      (wrapper.get(selector).element as HTMLInputElement).checked

    it("brings the launch theme's greeting, effects and dates while the form has Christmas's", async () => {
      const wrapper = await mountPage(response())
      await field(wrapper, 'Theme').setValue('launch')

      expect((field(wrapper, 'Greeting (English)').element as HTMLInputElement).value).toBe(
        'Welcome to the new Ghana Audit Service website'
      )
      expect((field(wrapper, 'Starts').element as HTMLInputElement).value).toBe(
        '2026-12-01T00:00:00.000Z'
      )
      expect((field(wrapper, 'Ends').element as HTMLInputElement).value).toBe(
        '2026-12-15T00:00:00.000Z'
      )
      expect(checked(wrapper, '[data-label="Confetti burst when a visitor arrives"] input')).toBe(
        true
      )
      expect(checked(wrapper, '[data-label="Falling snow"] input')).toBe(false)
      expect(checked(wrapper, 'input[name="seasonal-top-bar"][value="bunting"]')).toBe(true)
      expect(
        wrapper
          .findAll('button')
          .find((b) => b.text().startsWith('Use the next two weeks'))
          ?.text()
      ).toBe('Use the next two weeks (1 Dec – 14 Dec)')
    })

    it('keeps what the admin changed when the theme is switched', async () => {
      const wrapper = await mountPage(response())
      await field(wrapper, 'Greeting (English)').setValue('Welcome, and Merry Christmas')
      await field(wrapper, 'Falling snow').setValue(false)
      await field(wrapper, 'Theme').setValue('launch')

      expect((field(wrapper, 'Greeting (English)').element as HTMLInputElement).value).toBe(
        'Welcome, and Merry Christmas'
      )
      expect(checked(wrapper, '[data-label="Confetti burst when a visitor arrives"] input')).toBe(
        false
      )
    })

    it('takes one decoration for the top bar, and saves it as such', async () => {
      const wrapper = await mountPage(response())
      expect(checked(wrapper, 'input[name="seasonal-top-bar"][value="lights"]')).toBe(true)

      await wrapper.get('input[name="seasonal-top-bar"][value="bunting"]').setValue()
      api.put.mockResolvedValue(response())
      await wrapper.get('form').trigger('submit')
      await flushPromises()

      const [, body] = api.put.mock.calls[0] as [string, SeasonalThemeSettings]
      expect(body.effects.lights.enabled).toBe(false)
      expect(body.effects.bunting.enabled).toBe(true)
    })

    it('previews the bunting, and plays the arrival burst again on request', async () => {
      const wrapper = await mountPage(launch())
      expect(wrapper.find('[data-testid="preview-bunting"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="preview-lights"]').exists()).toBe(false)

      const play = wrapper.findAll('button').find((b) => b.text() === 'Play the arrival burst')!
      await play.trigger('click')
      await nextTick()
      expect(wrapper.find('[data-testid="preview-confetti-burst"]').exists()).toBe(true)

      wrapper.findComponent({ name: 'SeasonalConfetti' }).vm.$emit('done')
      await nextTick()
      expect(wrapper.find('[data-testid="preview-confetti-burst"]').exists()).toBe(false)
    })
  })
})
