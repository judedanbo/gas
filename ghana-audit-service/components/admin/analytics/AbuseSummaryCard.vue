<template>
  <button
    type="button"
    :disabled="current === null"
    :class="[
      'group flex w-full flex-col rounded-lg border p-4 text-left shadow-sm transition-colors',
      'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900',
      'disabled:cursor-default',
      highlighted
        ? 'border-red-300 bg-red-50 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/40 dark:hover:bg-red-950/70'
        : 'border-gray-200 bg-white hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:hover:bg-gray-700/60'
    ]"
    @click="emit('select')"
  >
    <span class="text-xs font-medium uppercase tracking-wider text-gray-600 dark:text-gray-300">
      {{ label }}
    </span>
    <span class="mt-1 text-2xl font-semibold tabular-nums text-gray-900 dark:text-white">
      {{ current === null ? '…' : formatNumber(current) }}
    </span>
    <span v-if="detail" class="mt-0.5 text-xs text-gray-700 dark:text-gray-200">
      {{ detail }}
    </span>
    <span v-if="delta" :class="['mt-1 text-xs', delta.tone]">
      <span v-if="delta.arrow" aria-hidden="true">{{ delta.arrow }}</span>
      {{ delta.text }}
    </span>
    <span
      class="mt-2 text-xs font-medium text-primary underline-offset-2 group-hover:underline group-disabled:no-underline dark:text-green-400"
    >
      {{ actionLabel }}
    </span>
  </button>
</template>

<script setup lang="ts">
  /**
   * One figure at the top of the Abuse tab: the last 24 hours, how that
   * compares with the 24 hours before, and a button that sets the lists
   * below to show what it counts. An increase reads as bad news (red), a
   * decrease as good (green); the words carry the meaning, the colour and
   * arrow only repeat it.
   */
  const props = defineProps<{
    label: string
    /** null while loading. */
    current: number | null
    previous: number | null
    /** A second line under the figure, e.g. how many were lockouts. */
    detail?: string
    /** What clicking does, e.g. "Show in the timeline". */
    actionLabel: string
    /** Draw attention to the card while its figure is above zero. */
    alert?: boolean
  }>()

  const emit = defineEmits<{ select: [] }>()

  const { t } = useI18n()

  const highlighted = computed(() => !!props.alert && (props.current ?? 0) > 0)

  const delta = computed(() => {
    if (props.current === null || props.previous === null) return null
    const diff = props.current - props.previous
    if (diff > 0) {
      return {
        arrow: '▲',
        text: t('analytics.abuse.summary.deltaUp', { count: formatNumber(diff) }),
        tone: 'text-red-700 dark:text-red-300'
      }
    }
    if (diff < 0) {
      return {
        arrow: '▼',
        text: t('analytics.abuse.summary.deltaDown', { count: formatNumber(-diff) }),
        tone: 'text-emerald-700 dark:text-emerald-300'
      }
    }
    return {
      arrow: '',
      text: t('analytics.abuse.summary.deltaSame'),
      tone: 'text-gray-600 dark:text-gray-300'
    }
  })

  function formatNumber(n: number): string {
    return new Intl.NumberFormat().format(n)
  }
</script>
