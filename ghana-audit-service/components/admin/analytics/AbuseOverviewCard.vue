<template>
  <section
    aria-labelledby="overview-abuse-heading"
    :class="[
      'rounded-lg border p-4 shadow-sm',
      needsAttention
        ? 'border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950/40'
        : 'border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800'
    ]"
  >
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 id="overview-abuse-heading" class="text-sm font-semibold text-gray-900 dark:text-white">
          {{ $t('analytics.overview.abuse.title') }}
        </h2>
        <p v-if="!summary" class="mt-1 text-sm text-gray-700 dark:text-gray-200">
          {{ error || $t('analytics.loading') }}
        </p>
        <p v-else-if="quiet" class="mt-1 text-sm text-gray-700 dark:text-gray-200">
          {{ $t('analytics.overview.abuse.quiet') }}
        </p>
        <ul
          v-else
          class="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-800 dark:text-gray-100"
        >
          <li :class="{ 'font-semibold text-red-800 dark:text-red-200': critical > 0 }">
            {{ $t('analytics.overview.abuse.critical', { count: critical }, critical) }}
          </li>
          <li :class="{ 'font-semibold text-red-800 dark:text-red-200': lockouts > 0 }">
            {{ $t('analytics.overview.abuse.lockouts', { count: lockouts }, lockouts) }}
          </li>
          <li>
            {{ $t('analytics.overview.abuse.newlyAbusive', { count: newlyAbusive }, newlyAbusive) }}
          </li>
          <li>
            {{ $t('analytics.overview.abuse.fuzzSenders', { count: fuzzSenders }, fuzzSenders) }}
          </li>
        </ul>
      </div>
      <NuxtLink
        to="/admin/analytics/abuse"
        class="whitespace-nowrap rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
      >
        {{ $t('analytics.overview.abuse.open') }} →
      </NuxtLink>
    </div>
  </section>
</template>

<script setup lang="ts">
  /**
   * The Abuse tab's last-24-hours figures on the Analytics overview, so a
   * problem is seen without opening that tab. Shares useAbuseSummary() with
   * the sidebar badge.
   */
  const { summary, error, refresh } = useAbuseSummary()

  onMounted(() => void refresh())

  const critical = computed(() => summary.value?.critical.current ?? 0)
  const lockouts = computed(() => summary.value?.failedLogins.lockouts.current ?? 0)
  const newlyAbusive = computed(() => summary.value?.newlyAbusive.current ?? 0)
  const fuzzSenders = computed(() => summary.value?.fuzzSenders.current ?? 0)
  const needsAttention = computed(() => critical.value > 0 || lockouts.value > 0)
  const quiet = computed(
    () => !critical.value && !lockouts.value && !newlyAbusive.value && !fuzzSenders.value
  )
</script>
