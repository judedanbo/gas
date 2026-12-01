<template>
  <UiBaseModal
    :model-value="modelValue"
    :title="title"
    size="md"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="space-y-3 text-sm text-gray-700 dark:text-gray-200">
      <p>{{ explanation }}</p>
      <p class="text-gray-600 dark:text-gray-300">
        {{ $t('analytics.abuse.decision.blocksNothing') }}
      </p>
      <div v-if="decision !== 'automatic'">
        <label :for="noteId" class="block text-sm font-medium text-gray-800 dark:text-gray-100">
          {{ $t('analytics.abuse.decision.noteLabel') }}
        </label>
        <p :id="`${noteId}-hint`" class="text-xs text-gray-600 dark:text-gray-300">
          {{ $t('analytics.abuse.decision.noteHint') }}
        </p>
        <textarea
          :id="noteId"
          v-model="note"
          rows="3"
          maxlength="1000"
          :aria-describedby="`${noteId}-hint`"
          class="mt-1 w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
        />
      </div>
      <p
        v-if="error"
        role="alert"
        class="rounded-md border border-red-300 bg-red-50 p-2 text-xs text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
      >
        {{ error }}
      </p>
    </div>
    <template #footer>
      <div class="flex justify-end gap-3">
        <button
          type="button"
          class="btn btn-ghost"
          :disabled="busy"
          @click="emit('update:modelValue', false)"
        >
          {{ $t('analytics.abuse.decision.cancel') }}
        </button>
        <button
          type="button"
          :class="[
            'btn',
            decision === 'abusive' ? 'bg-red-600 text-white hover:bg-red-700' : 'btn-primary'
          ]"
          :disabled="busy"
          @click="emit('confirm', note.trim())"
        >
          {{ confirmLabel }}
        </button>
      </div>
    </template>
  </UiBaseModal>
</template>

<script setup lang="ts">
  /**
   * Confirms a decision on a visitor (mark safe, force abusive, return to
   * automatic) and takes an optional note, which the leaderboard shows to
   * other admins and the audit log keeps.
   */
  import type { BotSignature, VisitorDecision } from '~/composables/useAnalytics'

  const props = defineProps<{
    modelValue: boolean
    visitor: BotSignature | null
    decision: VisitorDecision | null
    /** IP, or the start of its hash. */
    label: string
    busy?: boolean
    error?: string | null
  }>()

  const emit = defineEmits<{
    'update:modelValue': [open: boolean]
    confirm: [note: string]
  }>()

  const { t } = useI18n()
  const noteId = useId()
  const note = ref('')

  // Each decision starts with an empty note: the actions offered always
  // differ from the current decision, so its note would not fit (the audit
  // log keeps it).
  watch(
    () => props.modelValue,
    (open) => {
      if (open) note.value = ''
    }
  )

  const title = computed(() => {
    switch (props.decision) {
      case 'safe-allowlist':
        return t('analytics.abuse.decision.safeTitle', { ip: props.label })
      case 'abusive':
        return t('analytics.abuse.decision.abusiveTitle', { ip: props.label })
      default:
        return t('analytics.abuse.decision.automaticTitle', { ip: props.label })
    }
  })

  const explanation = computed(() => {
    switch (props.decision) {
      case 'safe-allowlist':
        return t('analytics.abuse.decision.safeExplanation')
      case 'abusive':
        return t('analytics.abuse.decision.abusiveExplanation')
      default:
        return t('analytics.abuse.decision.automaticExplanation', {
          score: props.visitor?.score ?? 0
        })
    }
  })

  const confirmLabel = computed(() => {
    switch (props.decision) {
      case 'safe-allowlist':
        return t('analytics.abuse.leaderboard.markSafe')
      case 'abusive':
        return t('analytics.abuse.leaderboard.forceAbusive')
      default:
        return t('analytics.abuse.visitor.returnToAutomatic')
    }
  })
</script>
