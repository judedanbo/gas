<template>
  <div>
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900 dark:text-white">Auditor-General</h1>
      <p class="text-gray-600 dark:text-gray-400 mt-1">
        The serving Auditor-General: the "Message from the Auditor-General" section on the home
        page, the full message on the About page, and the "Current Auditor-General" card on the Past
        Auditors-General page.
      </p>
    </div>

    <div v-if="loading" class="flex items-center justify-center py-12">
      <div class="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
    </div>

    <div
      v-else-if="loadError"
      class="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-6 text-red-700 dark:text-red-400"
    >
      {{ loadError }}
    </div>

    <form v-else class="space-y-6" novalidate @submit.prevent="handleSubmit">
      <!-- Just moved to the past list: what to do next -->
      <div
        v-if="movedEntry"
        role="status"
        class="rounded-lg border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20 p-4 text-green-900 dark:text-green-100"
      >
        <p class="font-semibold">
          {{ movedEntry.translations.en.name }} is now listed under Past Auditors-General ({{
            formatTenure(movedEntry.tenureStart, movedEntry.tenureEnd)
          }}).
        </p>
        <p class="mt-1 text-sm">
          <NuxtLink
            :to="`/admin/past-auditors-general/${movedEntry.id}/edit`"
            class="underline font-medium"
            >Review that entry</NuxtLink
          >, then replace everything below — name, title, photo, year and message — with the new
          Auditor-General's and switch <strong>Active</strong> back on.
          <template v-if="hiddenProfiles > 0">
            Their Management Team profile was switched off too —
            <NuxtLink to="/admin/management-team" class="underline font-medium"
              >add the new Auditor-General there</NuxtLink
            >.
          </template>
        </p>
      </div>

      <!-- Switched off: nothing below is public -->
      <div
        v-else-if="!stored.isActive"
        role="status"
        class="rounded-lg border border-yellow-200 dark:border-yellow-800 bg-yellow-50 dark:bg-yellow-900/20 p-4 text-sm text-yellow-900 dark:text-yellow-100"
      >
        <p class="font-semibold">No Auditor-General is shown on the public site.</p>
        <p class="mt-1">
          This record is switched off, so nothing below is public. Before switching
          <strong>Active</strong> on, make sure the name, title, photo, year and message are all the
          serving Auditor-General's.
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <!-- Content -->
        <div class="lg:col-span-2">
          <div class="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
            <h2 class="text-lg font-semibold text-gray-900 dark:text-white mb-4">Content</h2>
            <AdminFormAdminTranslationTabs
              v-model="form.translations"
              :fields="translationFields"
              :errors="translationErrors"
            />
          </div>
        </div>

        <!-- Settings -->
        <div class="lg:col-span-1 space-y-6">
          <div class="bg-white dark:bg-gray-800 rounded-lg shadow p-6 space-y-6">
            <h2 class="text-lg font-semibold text-gray-900 dark:text-white">Settings</h2>
            <AdminFormAdminFileUpload
              v-model="form.photo"
              type="image"
              label="Photo"
              help-text="Upload a professional photo (max 5MB, JPG/PNG/WebP)"
              :error="errors.photo"
            />
            <AdminFormAdminInput
              id="ag-tenure-start"
              v-model="form.tenureStart"
              label="In office since"
              placeholder="e.g. 2021"
              help-text='The year they took office, shown as "2021 - Present" on the Past Auditors-General page. Leave empty to show no years.'
              :error="errors.tenureStart"
              @update:model-value="clearFieldError('tenureStart')"
            />
            <AdminFormAdminSwitch
              v-model="form.isActive"
              label="Active"
              description="Show the Auditor-General on the public website"
            />
          </div>

          <!-- Handover -->
          <div
            v-if="stored.isActive && canMove"
            class="bg-white dark:bg-gray-800 rounded-lg shadow p-6"
          >
            <h2 class="text-lg font-semibold text-gray-900 dark:text-white">
              Change of Auditor-General
            </h2>
            <p class="mt-2 text-sm text-gray-600 dark:text-gray-400">
              When {{ stored.name }} leaves office, move them to the
              <NuxtLink to="/admin/past-auditors-general" class="text-primary hover:underline"
                >Past Auditors-General</NuxtLink
              >
              list, then enter the successor's details here.
            </p>
            <button
              type="button"
              class="btn btn-outline mt-4 w-full"
              @click="showMoveDialog = true"
            >
              Move to Past Auditors-General
            </button>
          </div>
        </div>
      </div>

      <div
        class="flex items-center justify-end gap-4 pt-6 border-t border-gray-200 dark:border-gray-700"
      >
        <button type="submit" class="btn btn-primary" :disabled="saving">
          {{ saving ? 'Saving...' : 'Save Changes' }}
        </button>
      </div>
    </form>

    <AdminAuditorGeneralMoveToPastDialog
      v-model="showMoveDialog"
      :name="stored.name"
      :photo="stored.photo"
      :tenure-start="stored.tenureStart"
      @moved="handleMoved"
    />
  </div>
</template>

<script setup lang="ts">
  import type {
    AdminAuditorGeneralMessage,
    AdminPastAuditorGeneral,
    AuditorGeneralHandoverResult
  } from '~/types/admin'
  import { formatTenure, tenureYearProblem } from '~/utils/auditorGeneralTenure'
  definePageMeta({ layout: 'admin' })

  const { get, put } = useAdminApi()
  const { hasPermission } = useAdminAuth()
  const { errors, validate, setErrors, clearFieldError, rules } = useFormValidation()
  const toast = useToast()

  const loading = ref(true)
  const saving = ref(false)
  const loadError = ref<string | null>(null)

  const form = reactive({
    photo: '',
    tenureStart: '',
    isActive: true,
    translations: {
      en: { name: '', title: '', excerpt: '', fullMessage: '' },
      ak: { name: '', title: '', excerpt: '', fullMessage: '' }
    } as AdminAuditorGeneralMessage['translations']
  })

  // What is saved right now — the handover acts on this, not on unsaved edits.
  const stored = reactive({
    name: '',
    photo: null as string | null,
    tenureStart: null as string | null,
    isActive: true
  })

  // Moving adds a past entry and edits this record, so it needs both.
  const canMove = computed(() => hasPermission('create') && hasPermission('update'))
  const showMoveDialog = ref(false)
  const movedEntry = ref<AdminPastAuditorGeneral | null>(null)
  const hiddenProfiles = ref(0)

  const translationFields = [
    { key: 'name', label: 'Name', type: 'input' as const, required: true },
    { key: 'title', label: 'Title', type: 'input' as const, required: true },
    {
      key: 'excerpt',
      label: 'Message Excerpt (home page)',
      type: 'textarea' as const,
      rows: 5,
      required: true,
      placeholder: 'Short quote shown in the home page section'
    },
    {
      key: 'fullMessage',
      label: 'Full Message',
      type: 'richtext' as const,
      required: true,
      placeholder: 'The complete message shown on the About page'
    }
  ]

  const validationRules = {
    'translations.en.name': [rules.required],
    'translations.en.title': [rules.required],
    'translations.en.excerpt': [rules.required],
    'translations.en.fullMessage': [rules.requiredHtml],
    tenureStart: [
      (value: unknown): true | string => (value ? (tenureYearProblem(value) ?? true) : true)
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

  function rememberStored(item: AdminAuditorGeneralMessage) {
    stored.name = item.translations.en?.name || ''
    stored.photo = item.photo
    stored.tenureStart = item.tenureStart
    stored.isActive = item.isActive
  }

  onMounted(async () => {
    try {
      const item = await get<AdminAuditorGeneralMessage>('auditor-general')
      form.photo = item.photo || ''
      form.tenureStart = item.tenureStart || ''
      form.isActive = item.isActive
      form.translations = {
        en: {
          name: item.translations.en?.name || '',
          title: item.translations.en?.title || '',
          excerpt: item.translations.en?.excerpt || '',
          fullMessage: item.translations.en?.fullMessage || ''
        },
        ak: {
          name: item.translations.ak?.name || '',
          title: item.translations.ak?.title || '',
          excerpt: item.translations.ak?.excerpt || '',
          fullMessage: item.translations.ak?.fullMessage || ''
        }
      }
      rememberStored(item)
    } catch (err: unknown) {
      const fetchError = err as { statusCode?: number; data?: { message?: string } }
      loadError.value =
        fetchError.statusCode === 404
          ? 'The Auditor-General record has not been set up yet. Run the auditor-general database seed to create it.'
          : fetchError.data?.message || 'Failed to load the Auditor-General record.'
    } finally {
      loading.value = false
    }
  })

  async function handleSubmit() {
    if (!validate(form, validationRules)) return

    saving.value = true
    try {
      const updated = await put<AdminAuditorGeneralMessage>('auditor-general', {
        ...form,
        photo: form.photo || null,
        tenureStart: form.tenureStart.trim() || null
      })
      rememberStored(updated)
      movedEntry.value = null
      toast.success('Auditor-General updated')
    } catch (err: unknown) {
      const fetchError = err as {
        data?: {
          message?: string
          errors?: Record<string, string>
          data?: { errors?: Record<string, string> }
        }
      }
      const fieldErrors = fetchError.data?.data?.errors || fetchError.data?.errors
      if (fieldErrors) {
        setErrors(fieldErrors)
      } else {
        toast.error(fetchError.data?.message || 'Failed to save the Auditor-General')
      }
    } finally {
      saving.value = false
    }
  }

  // The server switched the record off and cleared its start year. Mirror just
  // those two fields so any unsaved edits to the rest of the form survive.
  function handleMoved(result: AuditorGeneralHandoverResult) {
    movedEntry.value = result.pastAuditorGeneral
    hiddenProfiles.value = result.managementProfilesHidden
    form.isActive = false
    form.tenureStart = ''
    stored.isActive = false
    stored.tenureStart = null
    toast.success('Moved to Past Auditors-General')
  }
</script>
