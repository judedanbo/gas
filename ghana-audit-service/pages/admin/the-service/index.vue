<template>
  <div>
    <div class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900 dark:text-white">The Service Page</h1>
        <p class="mt-1 max-w-3xl text-gray-600 dark:text-gray-400">
          The text of “The Service” under About Us. Saved changes reach the public page within about
          an hour; use Preview to check them straight away.
        </p>
      </div>
      <div v-if="page" class="flex flex-none flex-wrap gap-3">
        <button
          v-if="canEdit && !page.isDefault"
          type="button"
          class="btn btn-ghost btn-sm whitespace-nowrap"
          :disabled="saving"
          @click="resetOpen = true"
        >
          Reset to defaults
        </button>
        <a
          :href="THE_SERVICE_PAGE_PATH"
          target="_blank"
          rel="noopener noreferrer"
          class="btn btn-outline btn-sm whitespace-nowrap"
        >
          View page<span class="sr-only"> (opens in a new tab)</span>
        </a>
        <button
          id="the-service-preview-toggle"
          type="button"
          class="btn btn-outline btn-sm whitespace-nowrap"
          @click="previewing = !previewing"
        >
          {{ previewing ? 'Back to editing' : 'Preview' }}
        </button>
      </div>
    </div>

    <div v-if="loading" class="flex items-center justify-center py-12">
      <div class="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      <span class="sr-only">Loading</span>
    </div>

    <div
      v-else-if="loadError || !page"
      class="rounded-lg border border-red-200 bg-red-50 p-6 text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-400"
      role="alert"
    >
      {{ loadError || 'Failed to load the page' }}
    </div>

    <form v-else class="space-y-6" novalidate @submit.prevent="handleSubmit">
      <p
        class="rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
      >
        <template v-if="page.isDefault">
          The page is showing its built-in text. Nothing is stored until you save.
        </template>
        <template v-else>Last saved {{ formatSaved(page.updatedAt) }}.</template>
      </p>

      <div
        v-if="saveError || errorCount > 0"
        id="the-service-form-errors"
        role="alert"
        class="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-400"
      >
        <p v-if="saveError">{{ saveError }}</p>
        <p v-if="errorCount > 0">
          {{ errorCount === 1 ? '1 field needs' : `${errorCount} fields need` }} attention
          <template v-if="localesWithErrors.length">
            (in {{ localesWithErrors.map((l) => LOCALE_LABELS[l]).join(' and ') }})</template
          >.
        </p>
      </div>

      <!-- Language tabs -->
      <div class="rounded-lg bg-white shadow dark:bg-gray-800">
        <div
          role="tablist"
          aria-label="Language"
          class="flex border-b border-gray-200 dark:border-gray-700"
        >
          <button
            v-for="locale in LOCALES"
            :id="`the-service-tab-${locale}`"
            :key="locale"
            type="button"
            role="tab"
            :aria-selected="activeLocale === locale"
            :aria-controls="`the-service-panel-${locale}`"
            :tabindex="activeLocale === locale ? 0 : -1"
            :class="[
              'flex-1 px-4 py-3 text-sm font-medium transition-colors',
              activeLocale === locale
                ? '-mb-px border-b-2 border-primary text-primary'
                : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
            ]"
            @click="activeLocale = locale"
            @keydown.right.prevent="switchTab(1)"
            @keydown.left.prevent="switchTab(-1)"
          >
            {{ LOCALE_LABELS[locale] }}
            <span v-if="locale === 'en'" class="text-red-500" aria-hidden="true">*</span>
            <span v-if="localesWithErrors.includes(locale)" class="badge badge-error ml-2">
              Needs attention
            </span>
          </button>
        </div>
        <div class="p-4 text-sm text-gray-600 dark:text-gray-400">
          <p v-if="previewing">
            The {{ LOCALE_LABELS[activeLocale] }} page as it will look once saved, including changes
            you have not saved yet.
          </p>
          <p v-else-if="activeLocale === 'en'">
            English is required. It is shown in every language that has no text of its own. A
            heading left empty keeps its built-in wording; any other field or list left empty is not
            shown on the page.
          </p>
          <template v-else>
            <p>
              Optional. Anything left empty here shows the English text; a list with no items of its
              own shows the English items.
            </p>
            <button
              v-if="canEdit"
              type="button"
              class="mt-2 text-primary hover:underline"
              @click="copyEnglish"
            >
              {{ akIsEmpty ? 'Start from the English text' : 'Replace with the English text' }}
            </button>
          </template>
        </div>
      </div>

      <div
        v-for="locale in LOCALES"
        v-show="activeLocale === locale"
        :id="`the-service-panel-${locale}`"
        :key="locale"
        role="tabpanel"
        :aria-labelledby="`the-service-tab-${locale}`"
      >
        <!-- Preview: the public page's own component, with the text in the form. -->
        <section
          v-if="previewing && activeLocale === locale"
          aria-label="Preview"
          class="overflow-hidden rounded-lg border border-gray-200 bg-white text-gray-900 shadow dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
        >
          <AboutTheServiceContent embedded :content="previewContent" :stats="universeStats" />
        </section>

        <div v-show="!previewing" class="max-w-4xl space-y-6">
          <!-- Title band -->
          <div class="rounded-lg bg-white p-6 shadow dark:bg-gray-800">
            <h2 class="mb-4 text-lg font-semibold text-gray-900 dark:text-white">Page heading</h2>
            <div class="space-y-4">
              <AdminFormAdminInput
                :id="`the-service-${locale}-title`"
                v-model="form.translations[locale].title"
                label="Title"
                :required="locale === 'en'"
                :placeholder="DEFAULTS.title"
                help-text="The heading in the green band at the top, and the name of the browser tab."
                :error="errors[`translations.${locale}.title`]"
              />
              <AdminFormAdminTextarea
                :id="`the-service-${locale}-subtitle`"
                v-model="form.translations[locale].subtitle"
                label="Subtitle"
                :rows="2"
                help-text="One line under the title."
                :error="errors[`translations.${locale}.subtitle`]"
              />
              <AdminFormAdminTextarea
                :id="`the-service-${locale}-meta-description`"
                v-model="form.translations[locale].metaDescription"
                label="Summary for search engines"
                :rows="2"
                help-text="One or two sentences shown in search results. Leave empty to use the subtitle."
                :error="errors[`translations.${locale}.metaDescription`]"
              />
            </div>
          </div>

          <!-- Our Story -->
          <div class="rounded-lg bg-white p-6 shadow dark:bg-gray-800">
            <h2 class="mb-4 text-lg font-semibold text-gray-900 dark:text-white">Introduction</h2>
            <div class="space-y-4">
              <AdminFormAdminInput
                :id="`the-service-${locale}-story-title`"
                v-model="form.translations[locale].story.title"
                label="Heading"
                :placeholder="headingDefault(locale, 'story')"
                :help-text="`Leave empty to use “${headingDefault(locale, 'story')}”.`"
                :error="errors[`translations.${locale}.story.title`]"
              />
              <AdminFormAdminRichText
                :id="`the-service-${locale}-story-body`"
                v-model="form.translations[locale].story.body"
                label="Text"
                help-text="The history of the Service in a few paragraphs."
                :error="errors[`translations.${locale}.story.body`]"
              />
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <AdminFormAdminInput
                  :id="`the-service-${locale}-story-figure`"
                  v-model="form.translations[locale].story.figure"
                  label="Figure"
                  placeholder="115+"
                  help-text="The large number in the card beside the text. Leave empty for no card."
                  :error="errors[`translations.${locale}.story.figure`]"
                />
                <div class="sm:col-span-2">
                  <AdminFormAdminInput
                    :id="`the-service-${locale}-story-figure-label`"
                    v-model="form.translations[locale].story.figureLabel"
                    label="Figure caption"
                    placeholder="Years of Service to Ghana"
                    :error="errors[`translations.${locale}.story.figureLabel`]"
                  />
                </div>
              </div>
            </div>
          </div>

          <!-- Lists: timeline, functions, audit types, universe, independence -->
          <AdminFormAdminAppSection
            v-for="section in SECTIONS"
            :key="`${locale}-${section.key}`"
            :model-value="sectionOf(locale, section.key)"
            :heading="section.heading"
            :description="section.description"
            :default-title="headingDefault(locale, section.key)"
            :item-label="section.itemLabel"
            :fields="section.fields"
            :max="THE_SERVICE_SECTION_LIMITS[section.key]"
            :id-prefix="`the-service-${locale}-${section.key}`"
            :errors="errors"
            :error-prefix="`translations.${locale}.${section.key}`"
            :empty-hint="
              locale === 'en' ? section.emptyHint : 'No Akan items — the English items are shown.'
            "
            @update:model-value="setSection(locale, section.key, $event)"
          />

          <!-- Strategic Direction -->
          <div class="rounded-lg bg-white p-6 shadow dark:bg-gray-800">
            <h2 class="mb-4 text-lg font-semibold text-gray-900 dark:text-white">
              Strategic direction
            </h2>
            <div class="space-y-4">
              <AdminFormAdminInput
                :id="`the-service-${locale}-strategy-title`"
                v-model="form.translations[locale].strategy.title"
                label="Heading"
                :placeholder="headingDefault(locale, 'strategy')"
                :help-text="`Leave empty to use “${headingDefault(locale, 'strategy')}”.`"
                :error="errors[`translations.${locale}.strategy.title`]"
              />
              <AdminFormAdminTextarea
                :id="`the-service-${locale}-strategy-body`"
                v-model="form.translations[locale].strategy.body"
                label="Text"
                :rows="3"
                :error="errors[`translations.${locale}.strategy.body`]"
              />
              <AdminFormAdminTextarea
                :id="`the-service-${locale}-strategy-goals`"
                :model-value="form.translations[locale].strategy.goals.join('\n')"
                label="Goals"
                :rows="5"
                :help-text="`One per line, shown as a ticked list. At most ${THE_SERVICE_MAX_LINES}.`"
                :error="linesError(`translations.${locale}.strategy.goals`)"
                @update:model-value="form.translations[locale].strategy.goals = $event.split('\n')"
              />
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <AdminFormAdminInput
                  :id="`the-service-${locale}-strategy-link-label`"
                  v-model="form.translations[locale].strategy.linkLabel"
                  label="Button text"
                  placeholder="View Strategic Plan 2026-2030"
                  help-text="Leave the text and the link empty for no button."
                  :error="errors[`translations.${locale}.strategy.linkLabel`]"
                />
                <AdminFormAdminInput
                  :id="`the-service-${locale}-strategy-link-url`"
                  v-model="form.translations[locale].strategy.linkUrl"
                  label="Button link"
                  placeholder="/publications/strategic-plan or https://…"
                  help-text="A page on this site or a full web address."
                  :error="errors[`translations.${locale}.strategy.linkUrl`]"
                />
              </div>
              <AdminFormAdminFileUpload
                v-model="form.translations[locale].strategy.imageUrl"
                type="image"
                label="Picture"
                help-text="Shown beside the text; without one the cover of the Strategic Plan 2026-2030 is shown. JPEG, PNG, WebP or GIF, up to 5MB."
                :error="errors[`translations.${locale}.strategy.imageUrl`]"
              />
              <AdminFormAdminTextarea
                v-if="form.translations[locale].strategy.imageUrl"
                :id="`the-service-${locale}-strategy-image-alt`"
                v-model="form.translations[locale].strategy.imageAlt"
                label="Picture description"
                :rows="2"
                help-text="Describe the picture for visitors who cannot see it. Leave empty if it is only decoration."
                :error="errors[`translations.${locale}.strategy.imageAlt`]"
              />
            </div>
          </div>
        </div>
      </div>

      <div
        v-if="canEdit"
        class="flex items-center justify-end gap-4 border-t border-gray-200 pt-6 dark:border-gray-700"
      >
        <p v-if="hasChanges" class="text-sm text-gray-600 dark:text-gray-400" role="status">
          You have unsaved changes.
        </p>
        <button type="submit" class="btn btn-primary" :disabled="saving">
          {{ saving ? 'Saving...' : 'Save Changes' }}
        </button>
      </div>
      <p v-else class="text-sm text-gray-600 dark:text-gray-400">
        You can view this page’s text but not change it.
      </p>
    </form>

    <AdminUiAdminConfirmDialog
      v-model="resetOpen"
      title="Reset the page?"
      message="This discards the saved English and Akan text and returns the page to its built-in wording."
      confirm-text="Reset to defaults"
      variant="warning"
      :loading="saving"
      @confirm="confirmReset"
    />
  </div>
</template>

<script setup lang="ts">
  import type { AdminTheServicePage, TheServicePageInput } from '~/types/admin'
  import type { AppSection } from '~/utils/serviceApps'
  import {
    THE_SERVICE_MAX_LINES,
    THE_SERVICE_PAGE_PATH,
    THE_SERVICE_SECTION_LIMITS,
    THE_SERVICE_TEXT_LIMITS,
    defaultTheServiceContent,
    emptyTheServiceContent,
    isEmptyTheServiceContent,
    isSitePath,
    resolveTheServiceContent,
    type TheServiceContent,
    type TheServiceLocale,
    type TheServiceSectionKey
  } from '~/utils/theServicePage'

  /**
   * Edits the text of /about/the-service (utils/theServicePage.ts). The page's
   * layout is fixed; an admin changes the wording, the items of each list and
   * the picture. Nothing is stored until the first save — the form starts from
   * the built-in text — and "Reset to defaults" removes what was saved.
   */
  definePageMeta({ layout: 'admin' })

  type Locale = TheServiceLocale
  type Rule = (value: unknown) => true | string

  const LOCALES: Locale[] = ['en', 'ak']
  const LOCALE_LABELS: Record<Locale, string> = { en: 'English', ak: 'Akan' }
  const DEFAULTS = defaultTheServiceContent()

  const HIDDEN_WHEN_EMPTY = 'No items — this section is hidden on the page.'

  const SECTIONS: Array<{
    key: TheServiceSectionKey
    heading: string
    description: string
    itemLabel: string
    emptyHint: string
    fields: Array<{
      key: string
      label: string
      type: 'input' | 'textarea' | 'icon' | 'lines'
      required?: boolean
    }>
  }> = [
    {
      key: 'timeline',
      heading: 'Historical timeline',
      description: 'Milestones in the history of the Service, in the order shown.',
      itemLabel: 'Milestone',
      emptyHint: HIDDEN_WHEN_EMPTY,
      fields: [
        {
          key: 'year',
          label: 'Year (or a short label, e.g. Present)',
          type: 'input',
          required: true
        },
        { key: 'title', label: 'Title', type: 'input', required: true },
        { key: 'description', label: 'Description', type: 'textarea' }
      ]
    },
    {
      key: 'functions',
      heading: 'Core functions',
      description: 'A card for each function, with a short list of what it covers.',
      itemLabel: 'Function',
      emptyHint: HIDDEN_WHEN_EMPTY,
      fields: [
        { key: 'icon', label: 'Icon', type: 'icon', required: true },
        { key: 'title', label: 'Title', type: 'input', required: true },
        { key: 'description', label: 'Description', type: 'textarea' },
        { key: 'points', label: 'What it covers', type: 'lines' }
      ]
    },
    {
      key: 'auditTypes',
      heading: 'Types of audits',
      description: 'A card for each type of audit the Service conducts.',
      itemLabel: 'Audit type',
      emptyHint: HIDDEN_WHEN_EMPTY,
      fields: [
        { key: 'icon', label: 'Icon', type: 'icon', required: true },
        { key: 'title', label: 'Title', type: 'input', required: true },
        { key: 'description', label: 'Description', type: 'textarea' }
      ]
    },
    {
      key: 'universe',
      heading: 'Audit universe',
      description:
        'Groups of audited entities. The figures shown above them are managed under Site Statistics.',
      itemLabel: 'Group',
      emptyHint: 'No groups — only the figures from Site Statistics are shown.',
      fields: [
        { key: 'title', label: 'Group', type: 'input', required: true },
        { key: 'entities', label: 'Entities', type: 'lines' }
      ]
    },
    {
      key: 'independence',
      heading: 'Independence',
      description:
        'The green band near the end of the page: a paragraph (the introduction) and the guarantees of independence.',
      itemLabel: 'Guarantee',
      emptyHint: 'No guarantees — only the introduction is shown.',
      fields: [
        { key: 'icon', label: 'Icon', type: 'icon', required: true },
        { key: 'title', label: 'Title', type: 'input', required: true },
        { key: 'description', label: 'Description', type: 'textarea' }
      ]
    }
  ]

  const { get, put, del } = useAdminApi()
  const { hasPermission } = useAdminAuth()
  const toast = useToast()

  const canEdit = computed(() => hasPermission('update'))

  const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T

  const page = ref<AdminTheServicePage | null>(null)
  const loading = ref(true)
  const loadError = ref<string | null>(null)
  const saving = ref(false)
  const saveError = ref<string | null>(null)
  const resetOpen = ref(false)

  const form = reactive({
    translations: {
      en: emptyTheServiceContent(),
      ak: emptyTheServiceContent()
    } as Record<Locale, TheServiceContent>
  })

  const { hasChanges, markSaved } = useUnsavedChanges(() => form.translations)

  // ── Language tabs and preview ───────────────────────────────────────────

  const activeLocale = ref<Locale>('en')
  const previewing = ref(false)

  function switchTab(step: number) {
    const index = (LOCALES.indexOf(activeLocale.value) + step + LOCALES.length) % LOCALES.length
    activeLocale.value = LOCALES[index]
    nextTick(() => document.getElementById(`the-service-tab-${activeLocale.value}`)?.focus())
  }

  /** The heading visitors see when this language leaves one empty. */
  function headingDefault(locale: Locale, key: TheServiceSectionKey | 'story' | 'strategy') {
    return (locale === 'ak' && form.translations.en[key].title.trim()) || DEFAULTS[key].title
  }

  function sectionOf(locale: Locale, key: TheServiceSectionKey) {
    return form.translations[locale][key] as AppSection<Record<string, unknown>>
  }

  function setSection(locale: Locale, key: TheServiceSectionKey, value: AppSection<unknown>) {
    ;(form.translations[locale] as unknown as Record<string, unknown>)[key] = value
  }

  const akIsEmpty = computed(() => isEmptyTheServiceContent(form.translations.ak))

  function copyEnglish() {
    if (
      !akIsEmpty.value &&
      !window.confirm('Replace everything entered in Akan with the English text?')
    ) {
      return
    }
    form.translations.ak = clone(form.translations.en)
  }

  /** Trim the one-per-line lists and drop their empty lines. */
  function cleanContent(text: TheServiceContent): TheServiceContent {
    const copy = clone(text)
    const tidy = (list: string[]) => list.map((line) => line.trim()).filter(Boolean)
    for (const item of copy.functions.items) item.points = tidy(item.points)
    for (const item of copy.universe.items) item.entities = tidy(item.entities)
    copy.strategy.goals = tidy(copy.strategy.goals)
    return copy
  }

  /** What the save sends: English always, Akan only when something was entered. */
  function buildPayload(): TheServicePageInput {
    const ak = cleanContent(form.translations.ak)
    return {
      translations: {
        en: cleanContent(form.translations.en),
        ...(isEmptyTheServiceContent(ak) ? {} : { ak })
      }
    }
  }

  // The figures in "Our Audit Universe", as the public page shows them.
  const { stats: universeStats } = useSiteStats('about_service')

  const previewContent = computed(() =>
    resolveTheServiceContent(buildPayload().translations, activeLocale.value)
  )

  // ── Validation ──────────────────────────────────────────────────────────

  const { errors, validate, setErrors, clearErrors, clearFieldError, rules } = useFormValidation()

  const errorCount = computed(() => Object.keys(errors).length)
  const localesWithErrors = computed(() =>
    LOCALES.filter((locale) =>
      Object.keys(errors).some((key) => key.startsWith(`translations.${locale}.`))
    )
  )

  /** A one-per-line list reports per line (…goals.2): show the first. */
  function linesError(path: string): string | undefined {
    if (errors[path]) return errors[path]
    const nested = Object.keys(errors).find((key) => key.startsWith(`${path}.`))
    return nested ? errors[nested] : undefined
  }

  // A field's error goes away as soon as the admin changes that field. The
  // text is nested (…timeline.items.2.title), so remember each errored value
  // and drop the error once it differs.
  const erroredValues = new Map<string, string>()

  function valueAt(path: string): string {
    const value = path
      .split('.')
      .reduce<unknown>(
        (current, key) =>
          current && typeof current === 'object'
            ? (current as Record<string, unknown>)[key]
            : undefined,
        form
      )
    return JSON.stringify(value) ?? ''
  }

  function rememberErrors() {
    erroredValues.clear()
    for (const key of Object.keys(errors)) erroredValues.set(key, valueAt(key))
  }

  watch(
    form,
    () => {
      for (const key of Object.keys(errors)) {
        if (valueAt(key) !== erroredValues.get(key)) clearFieldError(key)
      }
    },
    { deep: true }
  )

  const requiredText: Rule = (value) => !!String(value ?? '').trim() || 'This field is required'

  const linkRule: Rule = (value) => {
    const link = String(value ?? '').trim()
    return (
      !link ||
      isSitePath(link) ||
      /^https?:\/\/.+/.test(link) ||
      'Enter a path on this site (e.g. /publications/strategic-plan) or a full URL'
    )
  }

  function buildRules() {
    const english = form.translations.en.strategy
    const result: Record<string, Rule[]> = {
      'translations.en.title': [requiredText],
      // A button needs both its text and its link; Akan may leave either to English.
      'translations.en.strategy.linkLabel': [
        (value) =>
          !english.linkUrl.trim() || !!String(value ?? '').trim() || 'Enter the button text'
      ],
      'translations.en.strategy.linkUrl': [
        (value) =>
          !english.linkLabel.trim() ||
          !!String(value ?? '').trim() ||
          'Enter where the button leads',
        linkRule
      ],
      'translations.ak.strategy.linkUrl': [linkRule]
    }
    // Every item's required fields, in both languages.
    for (const locale of LOCALES) {
      for (const section of SECTIONS) {
        form.translations[locale][section.key].items.forEach((_item, index) => {
          for (const field of section.fields) {
            if (!field.required) continue
            result[`translations.${locale}.${section.key}.items.${index}.${field.key}`] = [
              requiredText,
              ...(field.key === 'year' ? [rules.maxLength(THE_SERVICE_TEXT_LIMITS.year)] : [])
            ]
          }
        })
      }
    }
    return result
  }

  async function showFirstError() {
    const first = Object.keys(errors)[0]
    if (!first) return
    const match = /^translations\.(en|ak)\./.exec(first)
    if (match) activeLocale.value = match[1] as Locale
    previewing.value = false
    await nextTick()
    document.getElementById('the-service-form-errors')?.scrollIntoView({ block: 'center' })
  }

  // ── Loading and saving ──────────────────────────────────────────────────

  function formatSaved(value: string | null): string {
    const date = value ? new Date(value) : null
    return date && !Number.isNaN(date.getTime())
      ? date.toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' })
      : 'earlier'
  }

  /** Show `next` in the form; it is now what is saved. */
  function applyPage(next: AdminTheServicePage) {
    page.value = next
    form.translations.en = clone(next.translations.en)
    form.translations.ak = clone(next.translations.ak ?? emptyTheServiceContent())
    clearErrors()
    erroredValues.clear()
    saveError.value = null
    markSaved()
  }

  type ApiError = {
    statusCode?: number
    data?: {
      message?: string
      errors?: Record<string, string>
      data?: { errors?: Record<string, string> }
    }
  }

  onMounted(async () => {
    try {
      applyPage(await get<AdminTheServicePage>('the-service'))
    } catch (err: unknown) {
      loadError.value = (err as ApiError).data?.message || 'Failed to load the page'
    } finally {
      loading.value = false
    }
  })

  async function handleSubmit() {
    if (!canEdit.value || saving.value) return
    saveError.value = null

    if (!validate(form, buildRules())) {
      rememberErrors()
      showFirstError()
      return
    }

    saving.value = true
    try {
      applyPage(await put<AdminTheServicePage>('the-service', buildPayload()))
      toast.success('The Service page saved')
    } catch (err: unknown) {
      const fetchError = err as ApiError
      const fieldErrors = fetchError.data?.data?.errors || fetchError.data?.errors
      if (fieldErrors && Object.keys(fieldErrors).length > 0) {
        setErrors(fieldErrors)
        rememberErrors()
        showFirstError()
      } else {
        saveError.value = fetchError.data?.message || 'Failed to save the page'
        await nextTick()
        document.getElementById('the-service-form-errors')?.scrollIntoView({ block: 'center' })
      }
    } finally {
      saving.value = false
    }
  }

  async function confirmReset() {
    saving.value = true
    try {
      applyPage(await del<AdminTheServicePage>('the-service'))
      resetOpen.value = false
      toast.success('The page is back to its built-in text')
    } catch (err: unknown) {
      resetOpen.value = false
      toast.error((err as ApiError).data?.message || 'Failed to reset the page')
    } finally {
      saving.value = false
    }
  }
</script>
