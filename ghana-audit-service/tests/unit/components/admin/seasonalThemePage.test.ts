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
  defaultSettingsForTheme,
  type SeasonalThemeKey,
  type SeasonalThemeSettings
} from '../../../../utils/seasonalTheme'
import type { AdminSeasonalTheme, AdminSeasonalThemes } from '../../../../types/admin'

const NOW = new Date('2026-12-01T10:00:00.000Z')

const api = { get: vi.fn(), put: vi.fn() }
const toast = { success: vi.fn(), error: vi.fn() }
const route = reactive<{ query: Record<string, string> }>({ query: {} })
const router = { replace: vi.fn() }
let canUpdate = true
let leaveGuard: (() => boolean) | null = null

vi.stubGlobal('ref', ref)
vi.stubGlobal('reactive', reactive)
vi.stubGlobal('computed', computed)
vi.stubGlobal('nextTick', nextTick)
vi.stubGlobal('onMounted', onMounted)
vi.stubGlobal('onBeforeUnmount', onBeforeUnmount)
vi.stubGlobal('onBeforeRouteLeave', (guard: () => boolean) => {
  leaveGuard = guard
})
vi.stubGlobal('definePageMeta', () => {})
vi.stubGlobal('useHead', () => {})
vi.stubGlobal('useAdminApi', () => api)
vi.stubGlobal('useAdminAuth', () => ({ hasPermission: () => canUpdate }))
vi.stubGlobal('useToast', () => toast)
vi.stubGlobal('useNow', () => ref(NOW))
vi.stubGlobal('useRoute', () => route)
vi.stubGlobal('useRouter', () => router)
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
  AdminFormAdminInput: control('AdminFormAdminInput', 'text'),
  UiDateTimePicker: control('UiDateTimePicker', 'text'),
  UiLoadingSpinner: true,
  SeasonalGreeting: defineComponent({
    name: 'SeasonalGreeting',
    props: {
      text: { type: String, default: '' },
      badge: { type: String, default: undefined }
    },
    setup: (props) => () =>
      h('span', { 'data-testid': 'preview-greeting', 'data-badge': props.badge }, props.text)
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

function theme(
  key: SeasonalThemeKey,
  settings: Partial<SeasonalThemeSettings> = {},
  isStored = true
): AdminSeasonalTheme {
  return {
    isStored,
    updatedAt: isStored ? NOW.toISOString() : null,
    settings: { ...defaultSettingsForTheme(key, NOW), ...settings, theme: key }
  }
}

function themes(
  christmas: AdminSeasonalTheme = theme('christmas', {}, false),
  launch: AdminSeasonalTheme = theme('launch', {}, false)
): AdminSeasonalThemes {
  return { themes: [christmas, launch] }
}

async function mountPage(data: AdminSeasonalThemes = themes()) {
  api.get.mockResolvedValue(data)
  const Page = (await import('../../../../pages/admin/seasonal-theme/index.vue')).default
  const wrapper = mount(Page, {
    attachTo: document.body,
    global: { stubs, mocks: { $t: (key: string) => `t:${key}` } }
  })
  await flushPromises()
  return wrapper
}
type Wrapper = Awaited<ReturnType<typeof mountPage>>

function field(wrapper: Wrapper, label: string) {
  return wrapper.get(`[data-label="${label}"] input`)
}
const value = (wrapper: Wrapper, label: string) =>
  (field(wrapper, label).element as HTMLInputElement).value
const status = (wrapper: Wrapper, key: SeasonalThemeKey) =>
  wrapper.get(`[data-testid="seasonal-status-${key}"]`).text()
const tab = (wrapper: Wrapper, key: SeasonalThemeKey) => wrapper.get(`#seasonal-tab-${key}`)
const buttonStartingWith = (wrapper: Wrapper, text: string) =>
  wrapper.findAll('button').find((b) => b.text().startsWith(text))
const labels = (wrapper: Wrapper) =>
  wrapper.findAll('[data-label]').map((el) => el.attributes('data-label'))

async function openLaunch(wrapper: Wrapper) {
  await tab(wrapper, 'launch').trigger('click')
}

async function submit(wrapper: Wrapper) {
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

describe('Seasonal Theme admin page', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    canUpdate = true
    leaveGuard = null
    route.query = {}
    router.replace.mockReset()
    api.get.mockReset()
    api.put.mockReset()
    toast.success.mockReset()
    toast.error.mockReset()
    document.body.innerHTML = ''
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('status', () => {
    it('reads "Off" for a theme never saved, whatever its defaults say', async () => {
      const wrapper = await mountPage(
        themes(theme('christmas', { isEnabled: true }, false), theme('launch', {}, false))
      )
      expect(api.get).toHaveBeenCalledWith('seasonal-theme')
      expect(status(wrapper, 'christmas')).toBe('Off — visitors see no decorations.')
      expect(status(wrapper, 'launch')).toBe('Off — visitors see no decorations.')
    })

    it('gives each theme its own status, and says which visitors see when both are live', async () => {
      const wrapper = await mountPage(
        themes(
          theme('christmas', {
            isEnabled: true,
            startsAt: '2026-12-15T00:00:00.000Z',
            endsAt: '2027-01-07T00:00:00.000Z'
          }),
          theme('launch', { isEnabled: true, startsAt: null, endsAt: '2026-12-15T00:00:00.000Z' })
        )
      )
      expect(status(wrapper, 'christmas')).toBe(
        'Scheduled — the decorations go up on 15 Dec 2026, 00:00 GMT.'
      )
      expect(status(wrapper, 'launch')).toBe('Live — showing until 15 Dec 2026, 00:00 GMT.')
      expect(wrapper.get('[data-testid="seasonal-priority"]').text()).toBe(
        'If both are live at the same time, visitors see the website launch.'
      )
    })

    it('reads "Ended" and "until switched off", and warns about a missing end date', async () => {
      const wrapper = await mountPage(
        themes(
          theme('christmas', {
            isEnabled: true,
            startsAt: '2025-12-15T00:00:00.000Z',
            endsAt: '2026-01-07T00:00:00.000Z'
          }),
          theme('launch', { isEnabled: true, startsAt: null, endsAt: null })
        )
      )
      expect(status(wrapper, 'christmas')).toBe(
        'Ended — the end date has passed, so visitors see no decorations.'
      )
      expect(wrapper.text()).not.toContain('No end date')
      expect(status(wrapper, 'launch')).toBe('Live — showing until switched off.')
      await openLaunch(wrapper)
      expect(wrapper.text()).toContain('No end date')
    })
  })

  describe('tabs', () => {
    it('opens on Christmas, with accessible tabs', async () => {
      const wrapper = await mountPage()
      expect(wrapper.find('[role="tablist"]').exists()).toBe(true)
      expect(tab(wrapper, 'christmas').attributes('aria-selected')).toBe('true')
      expect(tab(wrapper, 'christmas').attributes('tabindex')).toBe('0')
      expect(tab(wrapper, 'launch').attributes('aria-selected')).toBe('false')
      expect(tab(wrapper, 'launch').attributes('tabindex')).toBe('-1')
      expect(tab(wrapper, 'christmas').text()).toBe('Christmas')
      expect(tab(wrapper, 'launch').text()).toBe('Website launch')

      const panel = wrapper.get('#seasonal-panel-christmas')
      expect(panel.attributes('role')).toBe('tabpanel')
      expect(panel.attributes('aria-labelledby')).toBe('seasonal-tab-christmas')
      expect(tab(wrapper, 'christmas').attributes('aria-controls')).toBe('seasonal-panel-christmas')
      expect(wrapper.get('#seasonal-panel-launch').attributes('hidden')).toBeDefined()
    })

    it('opens the launch from the deep link ?theme=launch', async () => {
      route.query = { theme: 'launch' }
      const wrapper = await mountPage()
      expect(tab(wrapper, 'launch').attributes('aria-selected')).toBe('true')
      expect(wrapper.get('#seasonal-panel-launch').attributes('hidden')).toBeUndefined()
      expect(labels(wrapper)).toContain('Show the website launch theme')
    })

    it('ignores an unknown theme in the link', async () => {
      route.query = { theme: 'easter' }
      const wrapper = await mountPage()
      expect(tab(wrapper, 'christmas').attributes('aria-selected')).toBe('true')
    })

    it('puts the open tab in the address', async () => {
      route.query = { other: 'x' }
      const wrapper = await mountPage()
      await openLaunch(wrapper)
      expect(router.replace).toHaveBeenLastCalledWith({ query: { other: 'x', theme: 'launch' } })
      await tab(wrapper, 'christmas').trigger('click')
      expect(router.replace).toHaveBeenLastCalledWith({ query: { other: 'x' } })
    })

    it('moves between tabs with the arrow keys, Home and End, and focuses the new tab', async () => {
      const wrapper = await mountPage()
      await tab(wrapper, 'christmas').trigger('keydown', { key: 'ArrowRight' })
      await nextTick()
      expect(tab(wrapper, 'launch').attributes('aria-selected')).toBe('true')
      expect(document.activeElement).toBe(tab(wrapper, 'launch').element)

      await tab(wrapper, 'launch').trigger('keydown', { key: 'ArrowRight' })
      expect(tab(wrapper, 'christmas').attributes('aria-selected')).toBe('true')

      await tab(wrapper, 'christmas').trigger('keydown', { key: 'ArrowLeft' })
      expect(tab(wrapper, 'launch').attributes('aria-selected')).toBe('true')

      await tab(wrapper, 'launch').trigger('keydown', { key: 'Home' })
      expect(tab(wrapper, 'christmas').attributes('aria-selected')).toBe('true')
      await tab(wrapper, 'christmas').trigger('keydown', { key: 'End' })
      expect(tab(wrapper, 'launch').attributes('aria-selected')).toBe('true')
    })

    it('has no theme select any more', async () => {
      const wrapper = await mountPage()
      expect(labels(wrapper)).not.toContain('Theme')
      expect(wrapper.find('input[name="seasonal-top-bar"]').exists()).toBe(false)
    })
  })

  describe('each theme offers only its own effects', () => {
    it('Christmas: snow, string lights and the greeting', async () => {
      const wrapper = await mountPage()
      const shown = labels(wrapper)
      expect(shown).toEqual(
        expect.arrayContaining([
          'Show the Christmas theme',
          'Falling snow',
          'String lights',
          'Greeting',
          'Greeting (English)',
          'Greeting (Akan)',
          'Link (optional)'
        ])
      )
      for (const other of [
        'Confetti burst when a visitor arrives',
        'Falling confetti',
        'Flag bunting',
        'Welcome banner'
      ]) {
        expect(shown).not.toContain(other)
      }
      expect(wrapper.text()).toContain('Where the snow falls')
      expect(buttonStartingWith(wrapper, 'Use Christmas season dates')?.text()).toBe(
        'Use Christmas season dates (15 Dec – 6 Jan)'
      )
    })

    it('Website launch: confetti, flag bunting and the welcome banner', async () => {
      const wrapper = await mountPage()
      await openLaunch(wrapper)
      await field(wrapper, 'Falling confetti').setValue(true)
      const shown = labels(wrapper)
      expect(shown).toEqual(
        expect.arrayContaining([
          'Show the website launch theme',
          'Confetti burst when a visitor arrives',
          'Falling confetti',
          'Flag bunting',
          'Welcome banner',
          'Welcome banner (English)',
          'Welcome banner (Akan)',
          'Link (optional)'
        ])
      )
      for (const other of [
        'Falling snow',
        'String lights',
        'Greeting',
        'Show the Christmas theme'
      ]) {
        expect(shown).not.toContain(other)
      }
      expect(wrapper.text()).toContain('Where the confetti falls')
      expect(value(wrapper, 'Welcome banner (English)')).toBe(SEASONAL_THEMES.launch.greeting)
    })

    it("fills each theme's own dates", async () => {
      const wrapper = await mountPage(
        themes(
          theme('christmas', { startsAt: null, endsAt: null }),
          theme('launch', { startsAt: null, endsAt: null })
        )
      )
      await buttonStartingWith(wrapper, 'Use Christmas season dates')!.trigger('click')
      expect(value(wrapper, 'Starts')).toBe('2026-12-15T00:00:00.000Z')
      expect(value(wrapper, 'Ends')).toBe('2027-01-07T00:00:00.000Z')

      await openLaunch(wrapper)
      const launchDates = buttonStartingWith(wrapper, 'Use the next two weeks')!
      expect(launchDates.text()).toBe('Use the next two weeks (1 Dec – 14 Dec)')
      expect(value(wrapper, 'Starts')).toBe('')
      await launchDates.trigger('click')
      expect(value(wrapper, 'Starts')).toBe('2026-12-01T00:00:00.000Z')
      expect(value(wrapper, 'Ends')).toBe('2026-12-15T00:00:00.000Z')
    })

    it("drops a stored effect the theme doesn't have", async () => {
      const stored = theme('christmas')
      stored.settings.effects.bunting.enabled = true
      stored.settings.effects.confetti.burst = true
      const wrapper = await mountPage(themes(stored))
      expect(wrapper.find('[data-testid="preview-bunting"]').exists()).toBe(false)
      expect(buttonStartingWith(wrapper, 'Save')!.attributes('disabled')).toBeDefined()
    })
  })

  describe('saving', () => {
    it('saves only the theme of the open tab', async () => {
      const wrapper = await mountPage()
      const save = wrapper.get('button[type="submit"]')
      expect(save.text()).toBe('Save Christmas')
      expect(save.attributes('disabled')).toBeDefined()

      await field(wrapper, 'Show the Christmas theme').setValue(true)
      expect(save.attributes('disabled')).toBeUndefined()

      api.put.mockResolvedValue(theme('christmas', { isEnabled: true }))
      await submit(wrapper)

      expect(api.put).toHaveBeenCalledTimes(1)
      const [path, body] = api.put.mock.calls[0] as [string, SeasonalThemeSettings]
      expect(path).toBe('seasonal-theme')
      expect(body).toEqual({ ...defaultSettingsForTheme('christmas', NOW), isEnabled: true })
      expect(toast.success).toHaveBeenCalled()
      expect(status(wrapper, 'christmas')).toBe(
        'Scheduled — the decorations go up on 15 Dec 2026, 00:00 GMT.'
      )
      expect(status(wrapper, 'launch')).toBe('Off — visitors see no decorations.')
      expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
    })

    it('saves the launch on its own, keeping Christmas’s unsaved changes', async () => {
      const wrapper = await mountPage()
      await field(wrapper, 'Show the Christmas theme').setValue(true)
      expect(tab(wrapper, 'christmas').text()).toContain('Unsaved')

      await openLaunch(wrapper)
      expect(wrapper.get('button[type="submit"]').text()).toBe('Save website launch')
      expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
      await field(wrapper, 'Flag bunting').setValue(false)
      expect(tab(wrapper, 'launch').text()).toContain('Unsaved')

      const savedBack = theme('launch')
      savedBack.settings.effects.bunting.enabled = false
      api.put.mockResolvedValue(savedBack)
      await submit(wrapper)

      const [, body] = api.put.mock.calls[0] as [string, SeasonalThemeSettings]
      expect(body.theme).toBe('launch')
      expect(body.isEnabled).toBe(false)
      expect(body.effects.bunting.enabled).toBe(false)
      expect(body.effects.confetti.burst).toBe(true)
      expect(body.effects.snow.enabled).toBe(false)
      expect(body.greetingEn).toBe(SEASONAL_THEMES.launch.greeting)

      expect(tab(wrapper, 'launch').text()).not.toContain('Unsaved')
      expect(tab(wrapper, 'christmas').text()).toContain('Unsaved')
      await tab(wrapper, 'christmas').trigger('click')
      expect((field(wrapper, 'Show the Christmas theme').element as HTMLInputElement).checked).toBe(
        true
      )
    })

    it('warns before leaving while either tab has unsaved changes', async () => {
      const confirm = vi.fn(() => false)
      vi.stubGlobal('confirm', confirm)
      const wrapper = await mountPage()
      expect(leaveGuard!()).toBe(true)
      expect(confirm).not.toHaveBeenCalled()

      await openLaunch(wrapper)
      await field(wrapper, 'Flag bunting').setValue(false)
      await tab(wrapper, 'christmas').trigger('click')
      expect(leaveGuard!()).toBe(false)
      expect(confirm).toHaveBeenCalledTimes(1)
    })

    it('shows the server’s field errors at the field', async () => {
      const wrapper = await mountPage()
      await openLaunch(wrapper)
      await field(wrapper, 'Welcome banner (English)').setValue('')
      api.put.mockRejectedValue({
        data: { data: { errors: { greetingEn: 'Enter the greeting in English.' } } }
      })
      await submit(wrapper)

      expect(wrapper.get('[data-label="Welcome banner (English)"] .field-error').text()).toBe(
        'Enter the greeting in English.'
      )
      expect(toast.error).toHaveBeenCalledWith('Please correct the highlighted fields.')

      // The other theme's form is not marked.
      await tab(wrapper, 'christmas').trigger('click')
      expect(wrapper.find('.field-error').exists()).toBe(false)
    })

    it('says so when a save fails for another reason', async () => {
      const wrapper = await mountPage()
      await field(wrapper, 'Show the Christmas theme').setValue(true)
      api.put.mockRejectedValue(new Error('network'))
      await submit(wrapper)
      expect(toast.error).toHaveBeenCalledWith(
        'The seasonal theme could not be saved. Try again shortly.'
      )
    })
  })

  it('is read-only without the update permission', async () => {
    canUpdate = false
    const wrapper = await mountPage()
    for (const key of ['christmas', 'launch'] as const) {
      if (key === 'launch') await openLaunch(wrapper)
      const switchLabel =
        key === 'christmas' ? 'Show the Christmas theme' : 'Show the website launch theme'
      expect(field(wrapper, switchLabel).attributes('disabled')).toBeDefined()
      expect(field(wrapper, 'Starts').attributes('disabled')).toBeDefined()
      expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
      expect(wrapper.text()).toContain('You can view these settings but not change them.')
      // The preview stays usable.
      expect(field(wrapper, 'Animate the preview').attributes('disabled')).toBeUndefined()
    }
  })

  describe('previews', () => {
    it('Christmas: lights, greeting and snow, unsaved changes included', async () => {
      const wrapper = await mountPage()
      expect(wrapper.find('[data-testid="preview-lights"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="preview-bunting"]').exists()).toBe(false)
      const greeting = wrapper.get('[data-testid="preview-greeting"]')
      expect(greeting.text()).toBe(SEASONAL_THEMES.christmas.greeting)
      expect(greeting.attributes('data-badge')).toBeUndefined()

      await field(wrapper, 'Greeting (English)').setValue('Merry Christmas')
      expect(wrapper.get('[data-testid="preview-greeting"]').text()).toBe('Merry Christmas')

      expect(wrapper.find('[data-testid="preview-snow"]').exists()).toBe(true)
      await field(wrapper, 'Animate the preview').setValue(false)
      expect(wrapper.find('[data-testid="preview-snow"]').exists()).toBe(false)

      await field(wrapper, 'String lights').setValue(false)
      expect(wrapper.find('[data-testid="preview-lights"]').exists()).toBe(false)
    })

    it('Website launch: bunting, the greeting with its "New website" label, and the burst replay', async () => {
      const wrapper = await mountPage()
      await openLaunch(wrapper)
      expect(wrapper.find('[data-testid="preview-bunting"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="preview-lights"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="preview-snow"]').exists()).toBe(false)

      const greeting = wrapper.get('[data-testid="preview-greeting"]')
      expect(greeting.text()).toBe(SEASONAL_THEMES.launch.greeting)
      expect(greeting.attributes('data-badge')).toBe('t:seasonal.launch.badge')

      const play = wrapper.findAll('button').find((b) => b.text() === 'Play the arrival burst')!
      await play.trigger('click')
      await nextTick()
      expect(wrapper.find('[data-testid="preview-confetti-burst"]').exists()).toBe(true)

      wrapper.findComponent({ name: 'SeasonalConfetti' }).vm.$emit('done')
      await nextTick()
      expect(wrapper.find('[data-testid="preview-confetti-burst"]').exists()).toBe(false)

      await field(wrapper, 'Falling confetti').setValue(true)
      expect(wrapper.find('[data-testid="preview-confetti-continuous"]').exists()).toBe(true)

      await field(wrapper, 'Confetti burst when a visitor arrives').setValue(false)
      expect(wrapper.findAll('button').some((b) => b.text() === 'Play the arrival burst')).toBe(
        false
      )
    })
  })
})
