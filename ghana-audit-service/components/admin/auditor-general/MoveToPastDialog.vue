<template>
  <UiBaseModal
    :model-value="modelValue"
    title="Move to Past Auditors-General"
    size="xl"
    :close-on-backdrop="!moving"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <form id="move-ag-form" class="space-y-5" novalidate @submit.prevent="confirm">
      <div class="flex items-center gap-4">
        <UiBaseImage
          v-if="photo"
          :src="photo"
          alt=""
          class="w-14 h-16 rounded-lg object-cover flex-shrink-0 bg-gray-100 dark:bg-gray-700"
        />
        <p class="text-gray-700 dark:text-gray-300">
          Use this when
          <strong class="text-gray-900 dark:text-white">{{ name }}</strong>
          has left office. They are added to the Past Auditors-General list with the years below.
        </p>
      </div>

      <div class="grid grid-cols-2 gap-4">
        <AdminFormAdminInput
          id="move-ag-tenure-start"
          v-model="form.tenureStart"
          label="In office from"
          placeholder="2021"
          required
          :disabled="moving"
          :error="errors.tenureStart"
          @update:model-value="clearFieldError('tenureStart')"
        />
        <AdminFormAdminInput
          id="move-ag-tenure-end"
          v-model="form.tenureEnd"
          label="Until"
          required
          :disabled="moving"
          :error="errors.tenureEnd"
          @update:model-value="clearFieldError('tenureEnd')"
        />
      </div>

      <AdminFormAdminTextarea
        id="move-ag-description"
        v-model="form.description"
        label="Description"
        :rows="2"
        placeholder="Optional. A sentence or two shown under their name in the list."
        :disabled="moving"
        :error="errors.description"
      />

      <p
        class="rounded-lg border border-yellow-200 dark:border-yellow-800 bg-yellow-50 dark:bg-yellow-900/20 p-4 text-sm text-yellow-900 dark:text-yellow-100"
      >
        <strong>This also changes the public site.</strong> The Auditor-General's message (home page
        and About) and the "Current Auditor-General" card are hidden until you enter the new
        Auditor-General's details and switch the record back on. Nothing is deleted.
      </p>

      <label
        v-if="profileNames.length > 0"
        class="flex items-start gap-3 text-sm text-gray-700 dark:text-gray-300"
      >
        <input
          v-model="form.hideManagementProfile"
          type="checkbox"
          class="mt-0.5 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
          :disabled="moving"
        />
        <span>
          Also take the Auditor-General profile ({{ profileNames.join(', ') }}) off the Management
          Team page. You can switch it back on, or replace it, under Management Team.
        </span>
      </label>

      <p v-if="error" role="alert" class="text-sm text-red-600 dark:text-red-400">{{ error }}</p>
    </form>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <button
          type="button"
          class="btn btn-ghost"
          :disabled="moving"
          @click="$emit('update:modelValue', false)"
        >
          Cancel
        </button>
        <button type="submit" form="move-ag-form" class="btn btn-primary" :disabled="moving">
          {{ moving ? 'Moving…' : 'Move to Past Auditors-General' }}
        </button>
      </div>
    </template>
  </UiBaseModal>
</template>

<script setup lang="ts">
  import type {
    AdminManagementTeamMember,
    AuditorGeneralHandoverInput,
    AuditorGeneralHandoverResult
  } from '~/types/admin'
  import { tenureRangeProblem, tenureYearProblem } from '~/utils/auditorGeneralTenure'

  /**
   * Confirms a change of Auditor-General: the serving holder (as stored — the
   * dialog never sends a name or photo) becomes a Past Auditors-General entry.
   * Used on /admin/auditor-general and /admin/past-auditors-general.
   */
  interface Props {
    modelValue: boolean
    /** The serving Auditor-General's stored name, photo and start year. */
    name: string
    photo?: string | null
    tenureStart?: string | null
  }

  const props = withDefaults(defineProps<Props>(), {
    photo: null,
    tenureStart: null
  })

  const emit = defineEmits<{
    'update:modelValue': [value: boolean]
    moved: [result: AuditorGeneralHandoverResult]
  }>()

  const api = useAdminApi()
  const { errors, validate, setErrors, clearErrors, clearFieldError, rules } = useFormValidation()

  const moving = ref(false)
  const error = ref<string | null>(null)
  /** Names on the active management-team profile(s) with the Auditor-General role. */
  const profileNames = ref<string[]>([])

  const form = reactive({
    tenureStart: '',
    tenureEnd: '',
    description: '',
    hideManagementProfile: true
  })

  // Keep in step with auditorGeneralHandoverSchema in server/utils/validation.ts
  const yearRule = (value: unknown): true | string => tenureYearProblem(value) ?? true
  const validationRules = {
    tenureStart: [yearRule],
    tenureEnd: [
      yearRule,
      (value: unknown): true | string =>
        tenureYearProblem(form.tenureStart)
          ? true
          : (tenureRangeProblem(form.tenureStart.trim(), String(value).trim()) ?? true)
    ],
    description: [rules.maxLength(2000)]
  }

  watch(
    () => props.modelValue,
    (isOpen) => {
      if (!isOpen) return
      clearErrors()
      error.value = null
      form.tenureStart = props.tenureStart ?? ''
      form.tenureEnd = String(new Date().getFullYear())
      form.description = ''
      form.hideManagementProfile = true
      loadProfiles()
    }
  )

  // Only offer to hide a management-team profile when there is one to hide. If
  // the lookup fails the option is simply not offered (the server then leaves
  // the profile alone).
  async function loadProfiles() {
    profileNames.value = []
    try {
      const response = await api.getList<AdminManagementTeamMember>('management-team', {
        role: 'auditor-general',
        isActive: 'true',
        perPage: 10
      })
      profileNames.value = response.data.map(
        (member) => member.translations?.en?.name || 'unnamed profile'
      )
    } catch {
      profileNames.value = []
    }
  }

  async function confirm() {
    if (moving.value || !validate(form, validationRules)) return

    moving.value = true
    error.value = null
    try {
      const body: AuditorGeneralHandoverInput = {
        tenureStart: form.tenureStart.trim(),
        tenureEnd: form.tenureEnd.trim(),
        description: form.description.trim() || null,
        hideManagementProfile: profileNames.value.length > 0 && form.hideManagementProfile
      }
      const result = await api.post<AuditorGeneralHandoverResult>(
        'auditor-general/move-to-past',
        body
      )
      emit('moved', result)
      emit('update:modelValue', false)
    } catch (e: unknown) {
      const err = e as {
        data?: { message?: string; data?: { errors?: Record<string, string> } }
        message?: string
      }
      const fieldErrors = err.data?.data?.errors
      if (fieldErrors) setErrors(fieldErrors)
      else error.value = err.data?.message || err.message || 'Could not move the Auditor-General'
    } finally {
      moving.value = false
    }
  }
</script>
