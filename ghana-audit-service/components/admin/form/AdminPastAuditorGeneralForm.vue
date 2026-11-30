<template>
  <form class="space-y-6" novalidate @submit.prevent="handleSubmit">
    <div
      v-if="error"
      role="alert"
      class="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-400"
    >
      {{ error }}
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="lg:col-span-2">
        <div class="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
          <h2 class="text-lg font-semibold text-gray-900 dark:text-white mb-4">Details</h2>
          <AdminFormAdminTranslationTabs
            v-model="form.translations"
            :fields="translationFields"
            :errors="translationErrors"
          />
          <p class="mt-3 text-sm text-gray-500 dark:text-gray-400">
            Akan is optional. Anything left empty there is shown in English.
          </p>
        </div>
      </div>

      <div class="space-y-6">
        <div class="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
          <h2 class="text-lg font-semibold text-gray-900 dark:text-white mb-4">Years in office</h2>
          <div class="grid grid-cols-2 gap-4">
            <AdminFormAdminInput
              id="past-ag-tenure-start"
              v-model="form.tenureStart"
              label="From"
              placeholder="2016"
              required
              :error="errors.tenureStart"
              @update:model-value="clearFieldError('tenureStart')"
            />
            <AdminFormAdminInput
              id="past-ag-tenure-end"
              v-model="form.tenureEnd"
              label="To"
              placeholder="2020"
              required
              :error="errors.tenureEnd"
              @update:model-value="clearFieldError('tenureEnd')"
            />
          </div>
          <p class="mt-3 text-sm text-gray-500 dark:text-gray-400">
            Four-digit years. The public list is ordered by these, most recent first.
          </p>
        </div>

        <div class="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
          <h2 class="text-lg font-semibold text-gray-900 dark:text-white mb-4">Photo</h2>
          <AdminFormAdminFileUpload
            v-model="form.photo"
            type="image"
            label="Portrait"
            help-text="Optional. Max 5MB, JPG/PNG/WebP. A placeholder is shown without one."
            :error="errors.photo"
          />
        </div>
      </div>
    </div>

    <div
      class="flex items-center justify-end gap-4 pt-6 border-t border-gray-200 dark:border-gray-700"
    >
      <NuxtLink to="/admin/past-auditors-general" class="btn btn-ghost">Cancel</NuxtLink>
      <button type="submit" class="btn btn-primary" :disabled="saving">
        {{ saving ? savingLabel : submitLabel }}
      </button>
    </div>
  </form>
</template>

<script setup lang="ts">
  import type { AdminPastAuditorGeneral, PastAuditorGeneralInput } from '~/types/admin'
  import { tenureRangeProblem, tenureYearProblem } from '~/utils/auditorGeneralTenure'

  interface Props {
    /** Existing entry to edit; omit to start empty. */
    initial?: AdminPastAuditorGeneral | null
    saving?: boolean
    error?: string | null
    /** Field errors returned by the API (dot-path keyed). */
    fieldErrors?: Record<string, string>
    submitLabel: string
    savingLabel: string
  }

  const props = withDefaults(defineProps<Props>(), {
    initial: null,
    saving: false,
    error: null,
    fieldErrors: () => ({})
  })

  const emit = defineEmits<{
    submit: [payload: PastAuditorGeneralInput]
  }>()

  const { errors, validate, setErrors, clearFieldError, rules } = useFormValidation()

  const form = reactive({
    tenureStart: props.initial?.tenureStart ?? '',
    tenureEnd: props.initial?.tenureEnd ?? '',
    photo: props.initial?.photo ?? '',
    translations: {
      en: {
        name: props.initial?.translations.en?.name ?? '',
        description: props.initial?.translations.en?.description ?? ''
      },
      ak: {
        name: props.initial?.translations.ak?.name ?? '',
        description: props.initial?.translations.ak?.description ?? ''
      }
    } as PastAuditorGeneralInput['translations']
  })

  const translationFields = [
    { key: 'name', label: 'Full Name', type: 'input' as const, required: true },
    {
      key: 'description',
      label: 'Description',
      type: 'textarea' as const,
      rows: 5,
      placeholder: 'Optional. A sentence or two shown under the name on the public page.'
    }
  ]

  // Keep in step with pastAGSchema in server/utils/validation.ts
  const yearRule = (value: unknown): true | string => tenureYearProblem(value) ?? true
  const validationRules = {
    'translations.en.name': [rules.required, rules.maxLength(255)],
    'translations.en.description': [rules.maxLength(2000)],
    'translations.ak.description': [rules.maxLength(2000)],
    tenureStart: [yearRule],
    tenureEnd: [
      yearRule,
      (value: unknown): true | string =>
        tenureYearProblem(form.tenureStart)
          ? true
          : (tenureRangeProblem(form.tenureStart.trim(), String(value).trim()) ?? true)
    ]
  }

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

  // Errors the API returns after a submit (e.g. a rule the client does not check)
  watch(
    () => props.fieldErrors,
    (fieldErrors) => {
      if (fieldErrors && Object.keys(fieldErrors).length > 0) setErrors(fieldErrors)
    }
  )

  function handleSubmit() {
    if (!validate(form, validationRules)) return

    emit('submit', {
      tenureStart: form.tenureStart.trim(),
      tenureEnd: form.tenureEnd.trim(),
      photo: form.photo || null,
      translations: {
        en: {
          name: form.translations.en.name.trim(),
          description: form.translations.en.description?.trim() || null
        },
        ak: {
          name: form.translations.ak?.name?.trim() ?? '',
          description: form.translations.ak?.description?.trim() || null
        }
      }
    })
  }
</script>
