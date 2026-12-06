<template>
  <div>
    <header class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900 dark:text-white">Seasonal Theme</h1>
      <p class="mt-1 max-w-3xl text-sm text-gray-600 dark:text-gray-400">
        Festive decorations on the public website for the dates you set. Christmas and the website
        launch are set up separately, each with its own switch, dates and effects. Visitors see
        changes within about 30 seconds, on their next page load.
      </p>
    </header>

    <div v-if="loading" class="flex justify-center py-12">
      <UiLoadingSpinner />
    </div>

    <template v-else>
      <!-- Status: what visitors see now (the saved settings of each theme) -->
      <section
        class="mb-6 rounded-lg bg-white p-6 shadow dark:bg-gray-800"
        aria-labelledby="seasonal-status-heading"
      >
        <h2
          id="seasonal-status-heading"
          class="mb-2 text-lg font-semibold text-gray-900 dark:text-white"
        >
          Status
        </h2>
        <dl class="space-y-1 text-sm">
          <div v-for="key in SEASONAL_THEME_KEYS" :key="key" class="flex flex-wrap gap-x-2">
            <dt class="font-semibold text-gray-900 dark:text-white">
              {{ SEASONAL_THEMES[key].label }}:
            </dt>
            <dd
              role="status"
              :data-testid="`seasonal-status-${key}`"
              class="font-medium text-gray-800 dark:text-gray-100"
            >
              {{ statusText(key) }}
            </dd>
          </div>
        </dl>
        <p class="mt-3 text-sm text-gray-600 dark:text-gray-400" data-testid="seasonal-priority">
          If both are live at the same time, visitors see the website launch.
        </p>
      </section>

      <div class="rounded-lg bg-white shadow dark:bg-gray-800">
        <div
          role="tablist"
          aria-label="Theme"
          class="flex border-b border-gray-200 dark:border-gray-700"
        >
          <button
            v-for="key in SEASONAL_THEME_KEYS"
            :id="`seasonal-tab-${key}`"
            :key="key"
            :ref="(el) => setTabRef(key, el)"
            type="button"
            role="tab"
            :aria-selected="activeTheme === key"
            :aria-controls="`seasonal-panel-${key}`"
            :tabindex="activeTheme === key ? 0 : -1"
            :class="[
              'flex-1 px-4 py-3 text-sm font-medium transition-colors',
              activeTheme === key
                ? '-mb-px border-b-2 border-primary text-primary'
                : 'text-gray-600 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
            ]"
            @click="selectTab(key)"
            @keydown="onTabKeydown($event, key)"
          >
            {{ SEASONAL_THEMES[key].label }}
            <span v-if="isDirty(key)" class="badge badge-warning ml-2">Unsaved</span>
          </button>
        </div>

        <div
          v-for="key in SEASONAL_THEME_KEYS"
          :id="`seasonal-panel-${key}`"
          :key="key"
          role="tabpanel"
          :aria-labelledby="`seasonal-tab-${key}`"
          :hidden="activeTheme !== key"
          tabindex="0"
          class="p-6"
        >
          <form
            v-if="activeTheme === key"
            class="grid gap-6 lg:grid-cols-3"
            novalidate
            :data-testid="`seasonal-form-${key}`"
            @submit.prevent="save(key)"
          >
            <div class="space-y-6 lg:col-span-2">
              <p v-if="noEndWarning(key)" class="text-sm text-amber-800 dark:text-amber-300">
                No end date — the decorations stay up until someone switches them off.
              </p>
              <p v-if="isDirty(key)" class="text-sm text-gray-600 dark:text-gray-400">
                You have unsaved changes. The status shows what visitors see now.
              </p>

              <!-- Switch and dates -->
              <section class="space-y-4">
                <h2 class="text-lg font-semibold text-gray-900 dark:text-white">
                  Switch and dates
                </h2>
                <AdminFormAdminSwitch
                  :id="`seasonal-${key}-enabled`"
                  v-model="forms[key].isEnabled"
                  :label="COPY[key].switchLabel"
                  description="Switch off to take the decorations down, whatever the dates say."
                  :disabled="!canEdit"
                />
                <UiDateTimePicker
                  v-model="forms[key].startsAt"
                  label="Starts"
                  mode="datetime"
                  help-text="Ghana time (GMT). Leave empty to start as soon as it is switched on."
                  :error="errors[key].startsAt"
                  :disabled="!canEdit"
                />
                <UiDateTimePicker
                  v-model="forms[key].endsAt"
                  label="Ends"
                  mode="datetime"
                  help-text="Ghana time (GMT). The decorations come down at this moment. Leave empty to keep them up until switched off."
                  :error="errors[key].endsAt"
                  :disabled="!canEdit"
                />
                <div class="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    class="btn btn-outline btn-sm"
                    :disabled="!canEdit"
                    @click="fillSeasonDates(key)"
                  >
                    Use {{ SEASONAL_THEMES[key].datesLabel }} ({{ seasonLabel(key) }})
                  </button>
                  <button
                    v-if="forms[key].startsAt || forms[key].endsAt"
                    type="button"
                    class="btn btn-ghost btn-sm"
                    :disabled="!canEdit"
                    @click="clearDates(key)"
                  >
                    Clear dates
                  </button>
                </div>
              </section>

              <!-- Effects: only this theme's own -->
              <section class="space-y-4">
                <h2 class="text-lg font-semibold text-gray-900 dark:text-white">Effects</h2>
                <p
                  v-if="errors[key].effects"
                  role="alert"
                  class="text-sm text-red-700 dark:text-red-400"
                >
                  {{ errors[key].effects }}
                </p>

                <template v-if="offers(key, 'snow')">
                  <AdminFormAdminSwitch
                    :id="`seasonal-${key}-snow`"
                    v-model="forms[key].effects.snow.enabled"
                    label="Falling snow"
                    description="Light snow over the page. Never shown to visitors whose device asks for less motion, and visitors can turn it off."
                    :disabled="!canEdit"
                  />
                  <fieldset v-if="forms[key].effects.snow.enabled" class="ml-14 space-y-2">
                    <legend class="text-sm font-medium text-gray-700 dark:text-gray-300">
                      Where the snow falls
                    </legend>
                    <label
                      v-for="option in PAGE_OPTIONS"
                      :key="option.value"
                      class="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200"
                    >
                      <input
                        v-model="forms[key].effects.snow.pages"
                        type="radio"
                        :name="`seasonal-${key}-snow-pages`"
                        :value="option.value"
                        :disabled="!canEdit"
                      />
                      {{ option.label }}
                    </label>
                  </fieldset>
                </template>

                <AdminFormAdminSwitch
                  v-if="offers(key, 'lights')"
                  :id="`seasonal-${key}-lights`"
                  v-model="forms[key].effects.lights.enabled"
                  label="String lights"
                  description="Slowly glowing bulbs along the bottom edge of the green bar at the top. They stand still for visitors whose device asks for less motion."
                  :disabled="!canEdit"
                />

                <template v-if="offers(key, 'confetti')">
                  <AdminFormAdminSwitch
                    :id="`seasonal-${key}-confetti-burst`"
                    v-model="forms[key].effects.confetti.burst"
                    label="Confetti burst when a visitor arrives"
                    description="A few seconds of confetti in the flag colours, once per visit. Never shown to visitors whose device asks for less motion."
                    :disabled="!canEdit"
                  />
                  <AdminFormAdminSwitch
                    :id="`seasonal-${key}-confetti`"
                    v-model="forms[key].effects.confetti.continuous"
                    label="Falling confetti"
                    description="Confetti drifting down the whole time. Never shown to visitors whose device asks for less motion, and visitors can turn it off."
                    :disabled="!canEdit"
                  />
                  <fieldset v-if="forms[key].effects.confetti.continuous" class="ml-14 space-y-2">
                    <legend class="text-sm font-medium text-gray-700 dark:text-gray-300">
                      Where the confetti falls
                    </legend>
                    <label
                      v-for="option in PAGE_OPTIONS"
                      :key="option.value"
                      class="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200"
                    >
                      <input
                        v-model="forms[key].effects.confetti.pages"
                        type="radio"
                        :name="`seasonal-${key}-confetti-pages`"
                        :value="option.value"
                        :disabled="!canEdit"
                      />
                      {{ option.label }}
                    </label>
                  </fieldset>
                </template>

                <AdminFormAdminSwitch
                  v-if="offers(key, 'bunting')"
                  :id="`seasonal-${key}-bunting`"
                  v-model="forms[key].effects.bunting.enabled"
                  label="Flag bunting"
                  description="Red, gold and green pennants along the bottom edge of the green bar at the top. They stay still."
                  :disabled="!canEdit"
                />

                <template v-if="offers(key, 'greeting')">
                  <AdminFormAdminSwitch
                    :id="`seasonal-${key}-greeting`"
                    v-model="forms[key].effects.greeting.enabled"
                    :label="COPY[key].greeting"
                    :description="COPY[key].greetingDescription"
                    :disabled="!canEdit"
                  />
                  <div v-if="forms[key].effects.greeting.enabled" class="ml-14 space-y-4">
                    <AdminFormAdminInput
                      :model-value="forms[key].greetingEn ?? ''"
                      :label="`${COPY[key].greeting} (English)`"
                      required
                      :hint="`${(forms[key].greetingEn ?? '').length}/${SEASONAL_GREETING_MAX_LENGTH}`"
                      :error="errors[key].greetingEn"
                      :disabled="!canEdit"
                      @update:model-value="setText(key, 'greetingEn', $event)"
                    />
                    <AdminFormAdminInput
                      :model-value="forms[key].greetingAk ?? ''"
                      :label="`${COPY[key].greeting} (Akan)`"
                      :help-text="`Optional. Pages in Akan show the English text while this is empty.`"
                      :hint="`${(forms[key].greetingAk ?? '').length}/${SEASONAL_GREETING_MAX_LENGTH}`"
                      :error="errors[key].greetingAk"
                      :disabled="!canEdit"
                      @update:model-value="setText(key, 'greetingAk', $event)"
                    />
                    <AdminFormAdminInput
                      :model-value="forms[key].greetingLinkUrl ?? ''"
                      label="Link (optional)"
                      :help-text="COPY[key].linkHelp"
                      :error="errors[key].greetingLinkUrl"
                      :disabled="!canEdit"
                      @update:model-value="setText(key, 'greetingLinkUrl', $event)"
                    />
                  </div>
                </template>
              </section>
            </div>

            <aside class="space-y-6">
              <!-- Preview: the public site's own components, with this theme's form values -->
              <section
                class="space-y-3 rounded-md border border-gray-200 p-4 dark:border-gray-700"
                :aria-labelledby="`seasonal-${key}-preview-heading`"
              >
                <h2
                  :id="`seasonal-${key}-preview-heading`"
                  class="text-lg font-semibold text-gray-900 dark:text-white"
                >
                  Preview
                </h2>
                <p class="text-sm text-gray-600 dark:text-gray-400">
                  The {{ COPY[key].previewName }} as set here, unsaved changes included.
                </p>
                <div
                  class="overflow-hidden rounded-md border border-gray-200 dark:border-gray-700"
                  :data-testid="`seasonal-preview-${key}`"
                >
                  <div
                    class="relative flex min-h-[2.25rem] items-center justify-center bg-primary px-3 py-2 text-sm text-white"
                  >
                    <template v-if="forms[key].effects.greeting.enabled && forms[key].greetingEn">
                      <SeasonalGreeting
                        v-if="key === 'launch'"
                        :text="forms[key].greetingEn as string"
                        :badge="$t('seasonal.launch.badge')"
                      />
                      <SeasonalGreeting v-else :text="forms[key].greetingEn as string" />
                    </template>
                    <SeasonalLights
                      v-if="offers(key, 'lights') && forms[key].effects.lights.enabled"
                      :animated="previewMotion"
                    />
                    <SeasonalBunting
                      v-if="offers(key, 'bunting') && forms[key].effects.bunting.enabled"
                    />
                  </div>
                  <div class="relative h-48 bg-white dark:bg-gray-900">
                    <SeasonalSnowfall
                      v-if="offers(key, 'snow') && forms[key].effects.snow.enabled && previewMotion"
                      contained
                    />
                    <template v-if="offers(key, 'confetti') && previewMotion">
                      <SeasonalConfetti
                        v-if="previewBurst"
                        contained
                        mode="burst"
                        @done="previewBurst = false"
                      />
                      <SeasonalConfetti
                        v-else-if="forms[key].effects.confetti.continuous"
                        contained
                        mode="continuous"
                      />
                    </template>
                  </div>
                </div>
                <button
                  v-if="offers(key, 'confetti') && forms[key].effects.confetti.burst"
                  type="button"
                  class="btn btn-outline btn-sm"
                  :disabled="!previewMotion"
                  @click="playBurst"
                >
                  Play the arrival burst
                </button>
                <AdminFormAdminSwitch
                  :id="`seasonal-${key}-preview-motion`"
                  v-model="previewMotion"
                  label="Animate the preview"
                />
              </section>

              <div class="space-y-2">
                <button
                  type="submit"
                  class="btn btn-primary w-full"
                  :disabled="!canEdit || saving[key] || !isDirty(key)"
                >
                  {{ saving[key] ? 'Saving…' : `Save ${COPY[key].saveName}` }}
                </button>
                <p v-if="!canEdit" class="text-sm text-gray-600 dark:text-gray-400">
                  You can view these settings but not change them.
                </p>
              </div>
            </aside>
          </form>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
  import type { AdminSeasonalTheme, AdminSeasonalThemes } from '~/types/admin'
  import {
    SEASONAL_GREETING_MAX_LENGTH,
    SEASONAL_THEMES,
    SEASONAL_THEME_KEYS,
    defaultSettingsForTheme,
    isSeasonalThemeKey,
    restrictEffectsToTheme,
    seasonDates,
    seasonalThemeStatus,
    type SeasonalEffectKey,
    type SeasonalThemeKey,
    type SeasonalThemeSettings
  } from '~/utils/seasonalTheme'

  definePageMeta({ layout: 'admin' })
  useHead({ title: 'Seasonal Theme' })

  const { get, put } = useAdminApi()
  const { hasPermission } = useAdminAuth()
  const toast = useToast()
  const route = useRoute()
  const router = useRouter()
  const canEdit = computed(() => hasPermission('update'))

  const PAGE_OPTIONS = [
    { value: 'home', label: 'Home page only' },
    { value: 'all', label: 'Every page' }
  ] as const

  /** Wording that differs between the two set-ups. */
  const COPY: Record<
    SeasonalThemeKey,
    {
      switchLabel: string
      greeting: string
      greetingDescription: string
      linkHelp: string
      previewName: string
      saveName: string
    }
  > = {
    christmas: {
      switchLabel: 'Show the Christmas theme',
      greeting: 'Greeting',
      greetingDescription: 'A short line of text in the green bar at the top of every page.',
      linkHelp:
        'A page on this site (e.g. /media/news/…) or a full web address. If you add a link, make the greeting say where it leads, e.g. “Read the Auditor-General’s Christmas message”.',
      previewName: 'Christmas decorations',
      saveName: 'Christmas'
    },
    launch: {
      switchLabel: 'Show the website launch theme',
      greeting: 'Welcome banner',
      greetingDescription:
        'A short line of text in the green bar at the top of every page, after a gold “New website” label.',
      linkHelp:
        'A page on this site (e.g. /about) or a full web address. If you add a link, make the banner say where it leads, e.g. “See what’s new on the website”.',
      previewName: 'launch decorations',
      saveName: 'website launch'
    }
  }

  const offers = (key: SeasonalThemeKey, effect: SeasonalEffectKey) =>
    SEASONAL_THEMES[key].offers.includes(effect)

  function clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T
  }

  /** Each theme's settings as a form: what this theme has, nothing else. */
  function asForm(key: SeasonalThemeKey, settings: SeasonalThemeSettings): SeasonalThemeSettings {
    const copy = clone(settings)
    return { ...copy, theme: key, effects: restrictEffectsToTheme(key, copy.effects) }
  }

  function byTheme<T>(make: (key: SeasonalThemeKey) => T): Record<SeasonalThemeKey, T> {
    return Object.fromEntries(SEASONAL_THEME_KEYS.map((key) => [key, make(key)])) as Record<
      SeasonalThemeKey,
      T
    >
  }

  const loading = ref(true)
  const saving = reactive(byTheme(() => false))
  const errors = reactive(byTheme(() => ({}) as Record<string, string>))
  const previewMotion = ref(true)
  /** The launch preview's arrival burst is playing. */
  const previewBurst = ref(false)
  const forms = reactive(byTheme((key) => defaultSettingsForTheme(key)))
  /** What visitors see now: each theme's saved settings (null before its first save). */
  const saved = ref(byTheme<SeasonalThemeSettings | null>(() => null))
  /** Each form as last loaded or saved, to tell its own unsaved changes. */
  const snapshots = ref(byTheme(() => ''))

  const isDirty = (key: SeasonalThemeKey) =>
    snapshots.value[key] !== '' && JSON.stringify(forms[key]) !== snapshots.value[key]
  const anyDirty = computed(() => SEASONAL_THEME_KEYS.some(isDirty))

  // One warning for the page, whichever tab holds the unsaved changes.
  const { markSaved } = useUnsavedChanges(() => ({ changed: anyDirty.value }))

  function setText(
    key: SeasonalThemeKey,
    field: 'greetingEn' | 'greetingAk' | 'greetingLinkUrl',
    value: string | number
  ) {
    forms[key][field] = String(value)
  }

  function playBurst() {
    previewBurst.value = false
    // A fresh canvas on the next tick, so a burst can be replayed.
    nextTick(() => {
      previewBurst.value = true
    })
  }

  // ── Tabs (deep link: ?theme=launch) ──
  const fromQuery = (value: unknown): SeasonalThemeKey =>
    isSeasonalThemeKey(value) ? value : SEASONAL_THEME_KEYS[0]
  const activeTheme = ref<SeasonalThemeKey>(fromQuery(route.query.theme))
  const tabRefs: Partial<Record<SeasonalThemeKey, HTMLElement>> = {}

  function setTabRef(key: SeasonalThemeKey, el: unknown) {
    if (el instanceof HTMLElement) tabRefs[key] = el
  }

  function selectTab(key: SeasonalThemeKey) {
    if (activeTheme.value === key) return
    activeTheme.value = key
    previewBurst.value = false
    const query = { ...route.query }
    if (key === SEASONAL_THEME_KEYS[0]) delete query.theme
    else query.theme = key
    router.replace({ query })
  }

  function onTabKeydown(event: KeyboardEvent, key: SeasonalThemeKey) {
    const index = SEASONAL_THEME_KEYS.indexOf(key)
    const last = SEASONAL_THEME_KEYS.length - 1
    const target =
      event.key === 'ArrowRight'
        ? index === last
          ? 0
          : index + 1
        : event.key === 'ArrowLeft'
          ? index === 0
            ? last
            : index - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null
    if (target === null) return
    event.preventDefault()
    const next = SEASONAL_THEME_KEYS[target]
    selectTab(next)
    nextTick(() => tabRefs[next]?.focus())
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

  function statusText(key: SeasonalThemeKey): string {
    const current = saved.value[key]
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
  }
  const noEndWarning = (key: SeasonalThemeKey) => forms[key].isEnabled && !forms[key].endsAt

  // ── Dates ──
  const dayMonth = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC'
  })
  function seasonLabel(key: SeasonalThemeKey): string {
    const { startsAt, endsAt } = seasonDates(key, now.value)
    // The end is exclusive: name the last whole day.
    return `${dayMonth.format(new Date(startsAt))} – ${dayMonth.format(new Date(Date.parse(endsAt) - 1))}`
  }

  function fillSeasonDates(key: SeasonalThemeKey) {
    Object.assign(forms[key], seasonDates(key, now.value))
  }

  function clearDates(key: SeasonalThemeKey) {
    forms[key].startsAt = null
    forms[key].endsAt = null
  }

  // ── Load and save ──
  function apply(key: SeasonalThemeKey, data: AdminSeasonalTheme) {
    forms[key] = asForm(key, data.settings)
    saved.value[key] = data.isStored ? clone(data.settings) : null
    snapshots.value[key] = JSON.stringify(forms[key])
  }

  onMounted(async () => {
    try {
      const { themes } = await get<AdminSeasonalThemes>('seasonal-theme')
      for (const entry of themes) {
        if (isSeasonalThemeKey(entry.settings.theme)) apply(entry.settings.theme, entry)
      }
      markSaved()
    } catch {
      toast.error('The seasonal theme could not be loaded. Try again shortly.')
    } finally {
      loading.value = false
    }
  })

  async function save(key: SeasonalThemeKey) {
    if (!canEdit.value) return
    errors[key] = {}
    saving[key] = true
    try {
      const form = forms[key]
      apply(
        key,
        await put<AdminSeasonalTheme>('seasonal-theme', {
          ...form,
          theme: key,
          startsAt: form.startsAt || null,
          endsAt: form.endsAt || null
        })
      )
      toast.success(
        `${SEASONAL_THEMES[key].label} saved. Visitors see the change within about 30 seconds.`
      )
    } catch (error) {
      const fetchError = error as {
        data?: { data?: { errors?: Record<string, string> }; errors?: Record<string, string> }
      }
      const fieldErrors = fetchError.data?.data?.errors || fetchError.data?.errors
      if (fieldErrors && Object.keys(fieldErrors).length > 0) {
        errors[key] = fieldErrors
        toast.error('Please correct the highlighted fields.')
      } else {
        toast.error('The seasonal theme could not be saved. Try again shortly.')
      }
    } finally {
      saving[key] = false
    }
  }
</script>
