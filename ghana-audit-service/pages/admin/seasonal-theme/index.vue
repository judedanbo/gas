<template>
  <div>
    <header class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900 dark:text-white">Seasonal Theme</h1>
      <p class="mt-1 max-w-3xl text-sm text-gray-600 dark:text-gray-400">
        Festive decorations on the public website — falling snow, string lights along the green bar
        at the top and a short greeting — for the dates you set. Visitors see changes within about
        30 seconds, on their next page load.
      </p>
    </header>

    <div v-if="loading" class="flex justify-center py-12">
      <UiLoadingSpinner />
    </div>

    <form v-else class="grid gap-6 lg:grid-cols-3" novalidate @submit.prevent="save">
      <div class="space-y-6 lg:col-span-2">
        <!-- Status: what visitors see now (the saved settings) -->
        <section class="rounded-lg bg-white p-6 shadow dark:bg-gray-800">
          <h2 class="mb-2 text-lg font-semibold text-gray-900 dark:text-white">Status</h2>
          <p
            role="status"
            data-testid="seasonal-status"
            class="text-sm font-medium text-gray-800 dark:text-gray-100"
          >
            {{ statusText }}
          </p>
          <p v-if="noEndWarning" class="mt-2 text-sm text-amber-800 dark:text-amber-300">
            No end date — the decorations stay up until someone switches them off.
          </p>
          <p v-if="hasChanges" class="mt-2 text-sm text-gray-600 dark:text-gray-400">
            You have unsaved changes. The status shows what visitors see now.
          </p>
        </section>

        <!-- Theme and dates -->
        <section class="space-y-4 rounded-lg bg-white p-6 shadow dark:bg-gray-800">
          <h2 class="text-lg font-semibold text-gray-900 dark:text-white">Theme and dates</h2>
          <AdminFormAdminSwitch
            id="seasonal-enabled"
            v-model="form.isEnabled"
            label="Show the seasonal theme"
            description="Switch off to take the decorations down, whatever the dates say."
            :disabled="!canEdit"
          />
          <AdminFormAdminSelect
            v-model="themeKey"
            label="Theme"
            :options="themeOptions"
            :disabled="!canEdit"
          />
          <UiDateTimePicker
            v-model="form.startsAt"
            label="Starts"
            mode="datetime"
            help-text="Ghana time (GMT). Leave empty to start as soon as it is switched on."
            :error="errors.startsAt"
            :disabled="!canEdit"
          />
          <UiDateTimePicker
            v-model="form.endsAt"
            label="Ends"
            mode="datetime"
            help-text="Ghana time (GMT). The decorations come down at this moment. Leave empty to keep them up until switched off."
            :error="errors.endsAt"
            :disabled="!canEdit"
          />
          <div class="flex flex-wrap items-center gap-3">
            <button
              type="button"
              class="btn btn-outline btn-sm"
              :disabled="!canEdit"
              @click="fillSeasonDates"
            >
              Use {{ datesLabel }} ({{ seasonLabel }})
            </button>
            <button
              v-if="form.startsAt || form.endsAt"
              type="button"
              class="btn btn-ghost btn-sm"
              :disabled="!canEdit"
              @click="clearDates"
            >
              Clear dates
            </button>
          </div>
        </section>

        <!-- Effects -->
        <section class="space-y-4 rounded-lg bg-white p-6 shadow dark:bg-gray-800">
          <h2 class="text-lg font-semibold text-gray-900 dark:text-white">Effects</h2>
          <p v-if="errors.effects" role="alert" class="text-sm text-red-700 dark:text-red-400">
            {{ errors.effects }}
          </p>

          <AdminFormAdminSwitch
            id="seasonal-snow"
            v-model="form.effects.snow.enabled"
            label="Falling snow"
            description="Light snow over the page. Never shown to visitors whose device asks for less motion, and visitors can turn it off."
            :disabled="!canEdit"
          />
          <fieldset v-if="form.effects.snow.enabled" class="ml-14 space-y-2">
            <legend class="text-sm font-medium text-gray-700 dark:text-gray-300">
              Where the snow falls
            </legend>
            <label
              v-for="option in PAGE_OPTIONS"
              :key="option.value"
              class="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200"
            >
              <input
                v-model="form.effects.snow.pages"
                type="radio"
                name="seasonal-snow-pages"
                :value="option.value"
                :disabled="!canEdit"
              />
              {{ option.label }}
            </label>
          </fieldset>

          <AdminFormAdminSwitch
            id="seasonal-confetti-burst"
            v-model="form.effects.confetti.burst"
            label="Confetti burst when a visitor arrives"
            description="A few seconds of confetti in the flag colours, once per visit. Never shown to visitors whose device asks for less motion."
            :disabled="!canEdit"
          />

          <AdminFormAdminSwitch
            id="seasonal-confetti"
            v-model="form.effects.confetti.continuous"
            label="Falling confetti"
            description="Confetti drifting down the whole time, like the snow. Never shown to visitors whose device asks for less motion, and visitors can turn it off."
            :disabled="!canEdit"
          />
          <fieldset v-if="form.effects.confetti.continuous" class="ml-14 space-y-2">
            <legend class="text-sm font-medium text-gray-700 dark:text-gray-300">
              Where the confetti falls
            </legend>
            <label
              v-for="option in PAGE_OPTIONS"
              :key="option.value"
              class="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200"
            >
              <input
                v-model="form.effects.confetti.pages"
                type="radio"
                name="seasonal-confetti-pages"
                :value="option.value"
                :disabled="!canEdit"
              />
              {{ option.label }}
            </label>
          </fieldset>

          <!-- Both hang from the top bar's bottom edge, so it is one or the other. -->
          <fieldset class="space-y-2">
            <legend class="text-sm font-medium text-gray-900 dark:text-white">
              Along the top bar
            </legend>
            <label
              v-for="option in TOP_BAR_OPTIONS"
              :key="option.value"
              class="flex items-start gap-2 text-sm text-gray-800 dark:text-gray-200"
            >
              <input
                v-model="topBar"
                type="radio"
                name="seasonal-top-bar"
                class="mt-0.5"
                :value="option.value"
                :disabled="!canEdit"
              />
              <span>
                {{ option.label }}
                <span
                  v-if="option.description"
                  class="block text-xs text-gray-600 dark:text-gray-400"
                >
                  {{ option.description }}
                </span>
              </span>
            </label>
          </fieldset>

          <AdminFormAdminSwitch
            id="seasonal-greeting"
            v-model="form.effects.greeting.enabled"
            label="Greeting"
            description="A short line of text in the green bar at the top of every page."
            :disabled="!canEdit"
          />
          <div v-if="form.effects.greeting.enabled" class="ml-14 space-y-4">
            <AdminFormAdminInput
              v-model="greetingEn"
              label="Greeting (English)"
              required
              :hint="`${greetingEn.length}/${SEASONAL_GREETING_MAX_LENGTH}`"
              :error="errors.greetingEn"
              :disabled="!canEdit"
            />
            <AdminFormAdminInput
              v-model="greetingAk"
              label="Greeting (Akan)"
              help-text="Optional. Pages in Akan show the English greeting while this is empty."
              :hint="`${greetingAk.length}/${SEASONAL_GREETING_MAX_LENGTH}`"
              :error="errors.greetingAk"
              :disabled="!canEdit"
            />
            <AdminFormAdminInput
              v-model="greetingLinkUrl"
              label="Link (optional)"
              help-text="A page on this site (e.g. /media/news/…) or a full web address. If you add a link, make the greeting say where it leads, e.g. “Read the Auditor-General’s Christmas message”."
              :error="errors.greetingLinkUrl"
              :disabled="!canEdit"
            />
          </div>
        </section>
      </div>

      <aside class="space-y-6">
        <!-- Preview: the public site's own components, with the form's values -->
        <section
          class="space-y-3 rounded-lg bg-white p-6 shadow dark:bg-gray-800"
          aria-labelledby="seasonal-preview-heading"
        >
          <h2
            id="seasonal-preview-heading"
            class="text-lg font-semibold text-gray-900 dark:text-white"
          >
            Preview
          </h2>
          <p class="text-sm text-gray-600 dark:text-gray-400">
            The decorations as set above, unsaved changes included.
          </p>
          <div class="overflow-hidden rounded-md border border-gray-200 dark:border-gray-700">
            <div
              class="relative flex min-h-[2.25rem] items-center justify-center bg-primary px-3 py-2 text-sm text-white"
            >
              <SeasonalGreeting
                v-if="form.effects.greeting.enabled && greetingEn"
                :text="greetingEn"
              />
              <SeasonalLights v-if="topBar === 'lights'" :animated="previewMotion" />
              <SeasonalBunting v-if="topBar === 'bunting'" />
            </div>
            <div class="relative h-48 bg-white dark:bg-gray-900">
              <SeasonalSnowfall v-if="form.effects.snow.enabled && previewMotion" contained />
              <SeasonalConfetti
                v-if="previewBurst && previewMotion"
                contained
                mode="burst"
                @done="previewBurst = false"
              />
              <SeasonalConfetti
                v-else-if="form.effects.confetti.continuous && previewMotion"
                contained
                mode="continuous"
              />
            </div>
          </div>
          <button
            v-if="form.effects.confetti.burst"
            type="button"
            class="btn btn-outline btn-sm"
            :disabled="!previewMotion"
            @click="playBurst"
          >
            Play the arrival burst
          </button>
          <AdminFormAdminSwitch
            id="seasonal-preview-motion"
            v-model="previewMotion"
            label="Animate the preview"
          />
        </section>

        <div class="space-y-2">
          <button
            type="submit"
            class="btn btn-primary w-full"
            :disabled="!canEdit || saving || !hasChanges"
          >
            {{ saving ? 'Saving…' : 'Save' }}
          </button>
          <p v-if="!canEdit" class="text-sm text-gray-600 dark:text-gray-400">
            You can view these settings but not change them.
          </p>
        </div>
      </aside>
    </form>
  </div>
</template>

<script setup lang="ts">
  import type { AdminSeasonalTheme } from '~/types/admin'
  import {
    SEASONAL_GREETING_MAX_LENGTH,
    SEASONAL_THEMES,
    SEASONAL_THEME_KEYS,
    defaultSeasonalThemeSettings,
    isSeasonalThemeKey,
    normalizeSeasonalEffects,
    seasonDates,
    seasonalThemeStatus,
    themeDefaultEffects,
    type SeasonalEffects,
    type SeasonalThemeKey,
    type SeasonalThemeSettings
  } from '~/utils/seasonalTheme'

  definePageMeta({ layout: 'admin' })
  useHead({ title: 'Seasonal Theme' })

  const { get, put } = useAdminApi()
  const { hasPermission } = useAdminAuth()
  const toast = useToast()
  const canEdit = computed(() => hasPermission('update'))

  const PAGE_OPTIONS = [
    { value: 'home', label: 'Home page only' },
    { value: 'all', label: 'Every page' }
  ] as const
  type TopBarDecoration = 'none' | 'lights' | 'bunting'
  const TOP_BAR_OPTIONS: Array<{ value: TopBarDecoration; label: string; description?: string }> = [
    { value: 'none', label: 'Nothing' },
    {
      value: 'lights',
      label: 'String lights',
      description: 'Slowly glowing bulbs (Christmas).'
    },
    {
      value: 'bunting',
      label: 'Flag bunting',
      description: 'Red, gold and green pennants that stay still (website launch).'
    }
  ]
  const themeOptions = SEASONAL_THEME_KEYS.map((key) => ({
    value: key,
    label: SEASONAL_THEMES[key].label
  }))

  const loading = ref(true)
  const saving = ref(false)
  const errors = ref<Record<string, string>>({})
  const previewMotion = ref(true)
  /** The preview's arrival burst is playing. */
  const previewBurst = ref(false)
  const form = reactive<SeasonalThemeSettings>(defaultSeasonalThemeSettings())
  /** What visitors see now: the saved settings (null before the first save). */
  const saved = ref<SeasonalThemeSettings | null>(null)

  const { hasChanges, markSaved } = useUnsavedChanges(() => ({ ...form }))

  /** Text fields edited as strings; empty is stored as null. */
  function textField(key: 'greetingEn' | 'greetingAk' | 'greetingLinkUrl') {
    return computed({
      get: () => form[key] ?? '',
      set: (value: string | number) => {
        form[key] = String(value)
      }
    })
  }
  const greetingEn = textField('greetingEn')
  const greetingAk = textField('greetingAk')
  const greetingLinkUrl = textField('greetingLinkUrl')

  /** The select hands back a string; only known theme keys are taken. */
  const themeKey = computed({
    get: () => form.theme,
    set: (value: string | number) => {
      if (isSeasonalThemeKey(value)) switchTheme(value)
    }
  })

  const sameEffects = (a: SeasonalEffects, b: SeasonalEffects) =>
    JSON.stringify(normalizeSeasonalEffects(a)) === JSON.stringify(normalizeSeasonalEffects(b))

  /**
   * A new theme brings its greeting, effects and dates — each only where the
   * form still has the previous theme's, so nothing the admin chose is lost.
   */
  function switchTheme(next: SeasonalThemeKey) {
    const previous = form.theme
    if (next === previous) return
    const before = SEASONAL_THEMES[previous]
    const after = SEASONAL_THEMES[next]
    if (!form.greetingEn || form.greetingEn === before.greeting) form.greetingEn = after.greeting
    if (sameEffects(form.effects, before.effects)) form.effects = themeDefaultEffects(next)
    const usualDates = seasonDates(previous)
    if (form.startsAt === usualDates.startsAt && form.endsAt === usualDates.endsAt) {
      Object.assign(form, seasonDates(next))
    }
    form.theme = next
  }

  /** The lights and the bunting hang from the same edge: one choice, two settings. */
  const topBar = computed<TopBarDecoration>({
    get: () =>
      form.effects.bunting.enabled ? 'bunting' : form.effects.lights.enabled ? 'lights' : 'none',
    set: (value) => {
      form.effects.lights.enabled = value === 'lights'
      form.effects.bunting.enabled = value === 'bunting'
    }
  })

  function playBurst() {
    previewBurst.value = false
    // A fresh canvas on the next tick, so a burst can be replayed.
    nextTick(() => {
      previewBurst.value = true
    })
  }

  // ── Status (re-checked as time passes, so "Scheduled" turns into "Live") ──
  const now = useNow({ interval: 30_000 })
  const gmt = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC'
  })
  const atGmt = (iso: string) => `${gmt.format(new Date(iso))} GMT`

  const statusText = computed(() => {
    const current = saved.value
    if (!current) return 'Off — visitors see no decorations.'
    switch (seasonalThemeStatus(current, now.value)) {
      case 'scheduled':
        return `Scheduled — the decorations go up on ${atGmt(current.startsAt as string)}.`
      case 'live':
        return current.endsAt
          ? `Live — showing until ${atGmt(current.endsAt)}.`
          : 'Live — showing until switched off.'
      case 'ended':
        return 'Ended — the end date has passed, so visitors see no decorations.'
      default:
        return 'Off — visitors see no decorations.'
    }
  })
  const noEndWarning = computed(() => form.isEnabled && !form.endsAt)

  // ── Dates ──
  const datesLabel = computed(() => SEASONAL_THEMES[form.theme].datesLabel)
  const dayMonth = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC'
  })
  const seasonLabel = computed(() => {
    const { startsAt, endsAt } = seasonDates(form.theme)
    // The end is exclusive: name the last whole day.
    return `${dayMonth.format(new Date(startsAt))} – ${dayMonth.format(new Date(Date.parse(endsAt) - 1))}`
  })

  function fillSeasonDates() {
    Object.assign(form, seasonDates(form.theme))
  }

  function clearDates() {
    form.startsAt = null
    form.endsAt = null
  }

  // ── Load and save ──
  function apply(data: AdminSeasonalTheme) {
    Object.assign(form, JSON.parse(JSON.stringify(data.settings)) as SeasonalThemeSettings)
    saved.value = data.isStored
      ? (JSON.parse(JSON.stringify(data.settings)) as SeasonalThemeSettings)
      : null
    markSaved()
  }

  onMounted(async () => {
    try {
      apply(await get<AdminSeasonalTheme>('seasonal-theme'))
    } catch {
      toast.error('The seasonal theme could not be loaded. Try again shortly.')
    } finally {
      loading.value = false
    }
  })

  async function save() {
    if (!canEdit.value) return
    errors.value = {}
    saving.value = true
    try {
      apply(
        await put<AdminSeasonalTheme>('seasonal-theme', {
          ...form,
          startsAt: form.startsAt || null,
          endsAt: form.endsAt || null
        })
      )
      toast.success('Saved. Visitors see the change within about 30 seconds.')
    } catch (error) {
      const fetchError = error as {
        data?: { data?: { errors?: Record<string, string> }; errors?: Record<string, string> }
      }
      const fieldErrors = fetchError.data?.data?.errors || fetchError.data?.errors
      if (fieldErrors && Object.keys(fieldErrors).length > 0) {
        errors.value = fieldErrors
        toast.error('Please correct the highlighted fields.')
      } else {
        toast.error('The seasonal theme could not be saved. Try again shortly.')
      }
    } finally {
      saving.value = false
    }
  }
</script>
