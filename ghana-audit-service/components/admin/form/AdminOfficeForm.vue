<template>
  <form class="space-y-6" novalidate @submit.prevent="handleSubmit">
    <div
      v-if="error"
      role="alert"
      class="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-400"
    >
      {{ error }}
    </div>

    <!-- What the head office is used for on the public site -->
    <div
      v-if="siteContactNotice"
      id="office-site-contact-notice"
      role="note"
      class="p-4 rounded-lg border text-sm"
      :class="
        siteContactNotice.tone === 'warning'
          ? 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
          : 'bg-primary/5 dark:bg-primary/10 border-primary/20 dark:border-primary/30 text-gray-700 dark:text-gray-200'
      "
    >
      <p class="font-semibold mb-1">{{ siteContactNotice.title }}</p>
      <p>{{ siteContactNotice.text }}</p>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="lg:col-span-2 space-y-6">
        <div class="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
          <h2 class="text-lg font-semibold text-gray-900 dark:text-white mb-4">Office Details</h2>
          <AdminFormAdminTranslationTabs
            v-model="form.translations"
            :fields="translationFields"
            :errors="translationErrors"
          />
          <p class="mt-3 text-sm text-gray-500 dark:text-gray-400">
            Akan is optional. Anything left empty there is shown in English.
          </p>
        </div>

        <div class="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
          <h2 class="text-lg font-semibold text-gray-900 dark:text-white mb-1">
            Phone numbers and email
          </h2>
          <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">
            Add as many as the office has. They are shown in this order.
          </p>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <AdminFormAdminEntryList
              v-model="form.phones"
              label="Phone numbers"
              item-label="Phone number"
              add-label="Add phone number"
              id-prefix="office-phone"
              type="tel"
              placeholder="+233 (302) 664929"
              empty-text="No phone number added yet."
              :max="limits.entries"
              :max-length="limits.phone"
              :error="errors.phones"
              :errors="entryErrors('phones')"
              @change="clearEntryErrors('phones')"
            />
            <AdminFormAdminEntryList
              v-model="form.emails"
              label="Email addresses"
              item-label="Email address"
              add-label="Add email address"
              id-prefix="office-email"
              type="email"
              placeholder="info@audit.gov.gh"
              empty-text="No email address added yet."
              :max="limits.entries"
              :max-length="limits.email"
              :error="errors.emails"
              :errors="entryErrors('emails')"
              @change="clearEntryErrors('emails')"
            />
          </div>
        </div>
      </div>

      <div class="space-y-6">
        <div class="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
          <h2 class="text-lg font-semibold text-gray-900 dark:text-white mb-4">Settings</h2>
          <div class="space-y-4">
            <div>
              <AdminFormAdminInput
                id="office-slug"
                v-model="form.slug"
                label="Slug"
                required
                :help-text="
                  isEdit
                    ? 'URL-friendly identifier'
                    : 'URL-friendly identifier (auto-generated from name)'
                "
                :error="errors.slug || slugError"
                @update:model-value="handleSlugChange"
              >
                <template #suffix>
                  <span v-if="isCheckingSlug" class="text-gray-400">
                    <svg
                      class="w-4 h-4 animate-spin"
                      fill="none"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <circle
                        class="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        stroke-width="4"
                      />
                      <path
                        class="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                      />
                    </svg>
                  </span>
                  <span v-else-if="isSlugAvailable === true" class="text-green-500">
                    <svg
                      class="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                  </span>
                  <span v-else-if="isSlugAvailable === false" class="text-red-500">
                    <svg
                      class="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M6 18L18 6M6 6l12 12"
                      />
                    </svg>
                  </span>
                </template>
              </AdminFormAdminInput>
              <p v-if="slugSuggestion" class="mt-1 text-sm text-gray-500 dark:text-gray-400">
                Suggestion:
                <button
                  type="button"
                  class="text-primary hover:underline"
                  @click="useSlugSuggestion"
                >
                  {{ slugSuggestion }}
                </button>
              </p>
            </div>
            <AdminFormAdminSelect
              id="office-type"
              v-model="form.typeId"
              label="Office Type"
              :options="officeTypeOptions"
              required
              :error="errors.typeId"
              help-text="The Head Office supplies the contact details shown on the public site."
            />
            <AdminFormAdminSelect
              v-if="parentTypeSlug"
              id="office-parent"
              v-model="form.parentId"
              label="Parent Office"
              :options="parentOfficeOptions"
              :help-text="parentHelpText"
            />
            <AdminFormAdminSelect
              id="office-region"
              v-model="form.region"
              label="Region"
              :options="regionOptions"
              required
              :error="errors.region"
            />
            <AdminFormAdminInput
              id="office-display-order"
              v-model.number="form.displayOrder"
              label="Display Order"
              type="number"
            />
          </div>
        </div>
        <div class="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
          <h2 class="text-lg font-semibold text-gray-900 dark:text-white mb-4">Location</h2>
          <div class="space-y-4">
            <AdminFormAdminInput
              id="office-digital-address"
              v-model="form.digitalAddress"
              label="Digital Address"
              placeholder="GA-110-8787"
              help-text="The GhanaPost GPS address, if the office has one."
              :error="errors.digitalAddress"
              @update:model-value="clearFieldError('digitalAddress')"
            />
            <!-- Text fields, not type="number": a number field reports a
                 half-typed "-" as empty, which would wipe the minus sign. -->
            <AdminFormAdminInput
              id="office-latitude"
              v-model="form.latitude"
              label="Latitude"
              placeholder="e.g., 5.5600"
              help-text="Optional. In Google Maps, right-click the office and click the numbers at the top of the menu to copy both, then paste them here."
              :error="errors.latitude"
              @update:model-value="clearFieldError('latitude')"
            />
            <AdminFormAdminInput
              id="office-longitude"
              v-model="form.longitude"
              label="Longitude"
              placeholder="e.g., -0.1969"
              help-text="Negative west of Greenwich, as for most of Ghana (Accra is about -0.20)."
              :error="errors.longitude"
              @update:model-value="clearFieldError('longitude')"
            />
            <AdminFormAdminOfficeLocationPreview
              :latitude="form.latitude"
              :longitude="form.longitude"
            />
          </div>
        </div>
      </div>
    </div>

    <div
      class="flex items-center justify-end gap-4 pt-6 border-t border-gray-200 dark:border-gray-700"
    >
      <NuxtLink to="/admin/offices" class="btn btn-ghost">Cancel</NuxtLink>
      <button type="submit" class="btn btn-primary" :disabled="saving">
        {{ saving ? savingLabel : submitLabel }}
      </button>
    </div>
  </form>
</template>

<script setup lang="ts">
  import type { AdminOffice, OfficeInput } from '~/types/admin'
  import {
    HEAD_OFFICE_TYPE_SLUG,
    OFFICE_CONTACT_LIMITS,
    cleanEntries,
    phoneProblem
  } from '~/utils/officeContact'
  import {
    coordinateProblem,
    parseCoordinate,
    splitCoordinatePair,
    type CoordinateAxis
  } from '~/utils/officeLocation'

  interface Props {
    /** Existing office to edit; omit to start empty. */
    initial?: AdminOffice | null
    saving?: boolean
    error?: string | null
    /** Field errors returned by the API (dot-path keyed). */
    fieldErrors?: Record<string, string> | null
    submitLabel: string
    savingLabel: string
  }

  const props = withDefaults(defineProps<Props>(), {
    initial: null,
    saving: false,
    error: null,
    fieldErrors: null
  })

  const emit = defineEmits<{
    submit: [payload: OfficeInput]
  }>()

  type OfficeType = { id: number; slug: string; name: string }
  type EntryField = 'phones' | 'emails'

  const limits = OFFICE_CONTACT_LIMITS
  const isEdit = computed(() => Boolean(props.initial))

  const { get, getList } = useAdminApi()
  const { errors, validate, setErrors, clearFieldError, rules } = useFormValidation()

  const text = (value: string | null | undefined) => value ?? ''
  const initialText = (locale: 'en' | 'ak') => {
    const stored = props.initial?.translations?.[locale]
    return {
      name: text(stored?.name),
      address: text(stored?.address),
      postalAddress: text(stored?.postalAddress),
      workingHours: text(stored?.workingHours),
      workingHoursNote: text(stored?.workingHoursNote)
    }
  }

  // Seeded once from the loaded office, so a failed save keeps the admin's edits.
  const form = reactive({
    slug: props.initial?.slug ?? '',
    typeId: (props.initial?.typeId ?? 0) as number | string,
    parentId: (props.initial?.parentId ?? null) as number | string | null,
    region: props.initial?.region ?? '',
    phones: [...(props.initial?.phones ?? [])],
    emails: [...(props.initial?.emails ?? [])],
    digitalAddress: props.initial?.digitalAddress ?? '',
    // Held as typed; parsed on submit. 0 is a real coordinate, so only null is "none".
    latitude: props.initial?.latitude == null ? '' : String(props.initial.latitude),
    longitude: props.initial?.longitude == null ? '' : String(props.initial.longitude),
    displayOrder: props.initial?.displayOrder ?? 0,
    translations: { en: initialText('en'), ak: initialText('ak') } as OfficeInput['translations']
  })

  // ── Office type, parent office, region ───────────────────────────────────

  const officeTypesData = ref<OfficeType[]>([])
  const allOffices = ref<AdminOffice[]>([])

  const parentTypeMap: Record<string, string> = {
    'district-office': 'regional-office',
    branch: 'sector',
    unit: 'branch'
  }

  const selectedTypeSlug = computed(
    () => officeTypesData.value.find((type) => type.id === Number(form.typeId))?.slug || ''
  )

  const parentTypeSlug = computed(() => parentTypeMap[selectedTypeSlug.value] || '')

  const parentHelpText = computed(() => {
    const labels: Record<string, string> = {
      'regional-office': 'Select the parent regional office',
      sector: 'Select the parent sector',
      branch: 'Select the parent branch'
    }
    return labels[parentTypeSlug.value] || 'Select the parent office'
  })

  const parentOfficeOptions = computed(() => {
    if (!parentTypeSlug.value) return []
    const parentType = officeTypesData.value.find((type) => type.slug === parentTypeSlug.value)
    if (!parentType) return []
    return allOffices.value
      .filter((office) => office.typeId === parentType.id && office.id !== props.initial?.id)
      .map((office) => ({ value: office.id, label: office.translations?.en?.name || office.slug }))
  })

  const officeTypeOptions = computed(() =>
    officeTypesData.value.map((type) => ({ value: type.id, label: type.name }))
  )

  const regionOptions = [
    'Greater Accra',
    'Ashanti',
    'Western',
    'Eastern',
    'Central',
    'Northern',
    'Upper East',
    'Upper West',
    'Volta',
    'Brong Ahafo',
    'Bono',
    'Bono East',
    'Ahafo',
    'Oti',
    'North East',
    'Savannah',
    'Western North'
  ].map((region) => ({ value: region, label: region }))

  // A parent only makes sense for the type it was chosen under.
  watch(
    () => Number(form.typeId),
    () => {
      form.parentId = null
    }
  )

  /**
   * The head office is the organisation's public contact; say so where the
   * admin is about to change it (or stop it being the one).
   */
  const siteContactNotice = computed<{
    tone: 'info' | 'warning'
    title: string
    text: string
  } | null>(() => {
    const isHeadOfficeType = selectedTypeSlug.value === HEAD_OFFICE_TYPE_SLUG
    if (props.initial?.isSiteContact) {
      if (!officeTypesData.value.length || isHeadOfficeType) {
        return {
          tone: 'info',
          title: 'These details are shown on the public site',
          text: 'This office’s phone numbers, email addresses, physical and postal address, digital address and working hours are the “Get In Touch” section of the Contact page and the contact details in the footer of every page. Anything left empty is not shown. A change can take up to an hour to appear on the public site.'
        }
      }
      return {
        tone: 'warning',
        title: 'This office supplies the contact details on the public site',
        text: 'Saved with another type, it no longer does: the Contact page and footer show the next Head Office instead, or the site’s built-in details when there is none.'
      }
    }
    if (isHeadOfficeType) {
      return {
        tone: 'info',
        title: 'Head Office',
        text: 'The “Get In Touch” section of the Contact page and the footer show the contact details of the Head Office. When there is more than one, the one with the lowest display order is used.'
      }
    }
    return null
  })

  // ── Slug ─────────────────────────────────────────────────────────────────

  const isCheckingSlug = ref(false)
  const isSlugAvailable = ref<boolean | null>(null)
  const slugSuggestion = ref<string | null>(null)
  const slugError = computed(() =>
    isSlugAvailable.value === false ? 'This slug is already taken' : undefined
  )

  let slugCheckTimeout: ReturnType<typeof setTimeout> | null = null

  function generateSlug(value: string): string {
    return value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
  }

  async function checkSlugAvailability(slug: string) {
    if (!slug) {
      isSlugAvailable.value = null
      slugSuggestion.value = null
      return
    }

    isCheckingSlug.value = true
    isSlugAvailable.value = null
    slugSuggestion.value = null

    try {
      const response = await get<{ available: boolean; suggestion?: string }>(
        'offices/check-slug',
        props.initial ? { slug, excludeId: props.initial.id } : { slug }
      )
      isSlugAvailable.value = response.available
      slugSuggestion.value = response.suggestion || null
    } catch {
      isSlugAvailable.value = null
    } finally {
      isCheckingSlug.value = false
    }
  }

  function handleSlugChange(value: string | number) {
    clearFieldError('slug')
    if (slugCheckTimeout) clearTimeout(slugCheckTimeout)
    slugCheckTimeout = setTimeout(() => checkSlugAvailability(String(value)), 300)
  }

  function useSlugSuggestion() {
    if (slugSuggestion.value) {
      form.slug = slugSuggestion.value
      isSlugAvailable.value = true
      slugSuggestion.value = null
    }
  }

  // A new office takes its slug from its name; an existing one keeps its slug.
  watch(
    () => form.translations.en?.name,
    (name) => {
      if (isEdit.value || !name) return
      form.slug = generateSlug(name)
      handleSlugChange(form.slug)
    }
  )

  onBeforeUnmount(() => {
    if (slugCheckTimeout) clearTimeout(slugCheckTimeout)
  })

  // ── Text fields and validation ───────────────────────────────────────────

  const translationFields = [
    { key: 'name', label: 'Office Name', type: 'input' as const, required: true },
    {
      key: 'address',
      label: 'Physical Address',
      type: 'textarea' as const,
      rows: 3,
      placeholder: 'No. 12 Starlets 91 Road\nOpposite African Union\nAccra, Ghana',
      helpText: 'Where the office is. One line of the address per row.'
    },
    {
      key: 'postalAddress',
      label: 'Postal Address',
      type: 'textarea' as const,
      rows: 2,
      placeholder: 'P.O. Box MB 96\nAccra, Ghana',
      helpText: 'Where post is sent. One line of the address per row.'
    },
    {
      key: 'workingHours',
      label: 'Working Hours',
      type: 'textarea' as const,
      rows: 2,
      placeholder: 'Monday - Friday: 8:00 AM - 5:00 PM',
      helpText: 'One row per set of hours, e.g. a second row for Saturday.'
    },
    {
      key: 'workingHoursNote',
      label: 'Working hours note',
      type: 'input' as const,
      placeholder: 'Closed on weekends and public holidays',
      helpText: 'Optional. Shown under the hours in smaller text.'
    }
  ]

  const translationErrors = computed(() => {
    const result: Record<string, Record<string, string>> = {}
    for (const [key, message] of Object.entries(errors)) {
      const match = key.match(/^translations\.(\w+)\.(\w+)$/)
      if (match) {
        const [, locale, field] = match
        if (!result[locale]) result[locale] = {}
        result[locale][field] = message
      }
    }
    return result
  })

  /** Errors for one list, by entry position ("phones.1" → { 1: … }). */
  function entryErrors(field: EntryField): Record<number, string> {
    const result: Record<number, string> = {}
    for (const [key, message] of Object.entries(errors)) {
      if (key.startsWith(`${field}.`)) result[Number(key.slice(field.length + 1))] = message
    }
    return result
  }

  function clearEntryErrors(field: EntryField) {
    for (const key of Object.keys(errors)) {
      if (key === field || key.startsWith(`${field}.`)) clearFieldError(key)
    }
  }

  // Keep in step with officeSchema in server/utils/validation.ts
  function validationRules() {
    const phoneRule = (value: unknown): true | string => phoneProblem(String(value ?? '')) ?? true
    const fieldRules: Record<string, ((value: unknown) => true | string)[]> = {
      'translations.en.name': [rules.required, rules.maxLength(255)],
      'translations.ak.name': [rules.maxLength(255)],
      slug: [rules.required],
      typeId: [(value) => Number(value) > 0 || 'This field is required'],
      region: [rules.required],
      digitalAddress: [rules.maxLength(limits.digitalAddress)],
      latitude: [coordinateRule('latitude')],
      longitude: [coordinateRule('longitude')]
    }
    for (const locale of ['en', 'ak']) {
      for (const key of ['address', 'postalAddress', 'workingHours']) {
        fieldRules[`translations.${locale}.${key}`] = [rules.maxLength(limits.text)]
      }
      fieldRules[`translations.${locale}.workingHoursNote`] = [
        rules.maxLength(limits.workingHoursNote)
      ]
    }
    form.phones.forEach((_, index) => (fieldRules[`phones.${index}`] = [phoneRule]))
    form.emails.forEach(
      (_, index) => (fieldRules[`emails.${index}`] = [rules.email, rules.maxLength(limits.email)])
    )
    return fieldRules
  }

  // ── Location ─────────────────────────────────────────────────────────────

  // Google Maps copies "5.560014, -0.205744": pasted into either field, it
  // fills both, latitude first.
  watch(
    () => [form.latitude, form.longitude],
    ([latitude, longitude]) => {
      const pair = splitCoordinatePair(latitude) ?? splitCoordinatePair(longitude)
      if (!pair) return
      ;[form.latitude, form.longitude] = pair
      clearFieldError('latitude')
      clearFieldError('longitude')
    }
  )

  /** A coordinate's rule: a number in range, and not one without the other. */
  function coordinateRule(axis: CoordinateAxis) {
    const other: CoordinateAxis = axis === 'latitude' ? 'longitude' : 'latitude'
    return (value: unknown): true | string => {
      const problem = coordinateProblem(value, axis)
      if (problem) return problem
      if (!String(value ?? '').trim() && String(form[other]).trim()) {
        return `Enter the ${axis} as well, or clear the ${other}`
      }
      return true
    }
  }

  // Errors the API returns after a submit (e.g. a rule the client does not check)
  watch(
    () => props.fieldErrors,
    (fieldErrors) => {
      if (fieldErrors && Object.keys(fieldErrors).length > 0) setErrors(fieldErrors)
    }
  )

  onMounted(async () => {
    try {
      const types = await getList<OfficeType>('offices/types')
      officeTypesData.value = (types as unknown as OfficeType[]) || []

      const parents: AdminOffice[] = []
      for (const slug of new Set(Object.values(parentTypeMap))) {
        const result = await getList<AdminOffice>('offices', { typeSlug: slug })
        parents.push(...(result.data || []))
      }
      allOffices.value = parents
    } catch {
      // Types stay empty; validation asks for one.
    }
  })

  function handleSubmit() {
    // Rows left blank are dropped, so entry positions match what is sent.
    form.phones = cleanEntries(form.phones)
    form.emails = cleanEntries(form.emails)

    if (!validate(form, validationRules())) return

    const textOf = (locale: 'en' | 'ak') => {
      const value = form.translations[locale]
      return {
        name: text(value?.name).trim(),
        address: text(value?.address),
        postalAddress: text(value?.postalAddress),
        workingHours: text(value?.workingHours),
        workingHoursNote: text(value?.workingHoursNote).trim()
      }
    }

    emit('submit', {
      slug: form.slug,
      typeId: Number(form.typeId),
      parentId: form.parentId ? Number(form.parentId) : null,
      region: form.region,
      phones: form.phones,
      emails: form.emails,
      digitalAddress: form.digitalAddress.trim() || null,
      latitude: parseCoordinate(form.latitude),
      longitude: parseCoordinate(form.longitude),
      displayOrder: form.displayOrder,
      translations: { en: textOf('en'), ak: textOf('ak') }
    })
  }
</script>
