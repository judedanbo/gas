<template>
  <section
    class="rounded-lg border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800"
    aria-labelledby="abuse-trend-heading"
  >
    <div
      class="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-4 py-3 dark:border-gray-700"
    >
      <div>
        <h2 id="abuse-trend-heading" class="text-base font-semibold text-gray-900 dark:text-white">
          {{ $t('analytics.abuse.trend.title') }}
        </h2>
        <p class="text-xs text-gray-600 dark:text-gray-300" aria-live="polite">
          <template v-if="loading && !data">{{ $t('analytics.loading') }}</template>
          <template v-else-if="data">{{ summaryText }}</template>
        </p>
      </div>
      <select
        v-model="period"
        :aria-label="$t('analytics.abuse.windowLabel')"
        class="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200"
        @change="load()"
      >
        <option value="24h">24h</option>
        <option value="7d">7d</option>
        <option value="30d">30d</option>
      </select>
    </div>
    <div
      v-if="error"
      role="alert"
      class="border-b border-red-300 bg-red-50 p-3 text-xs text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
    >
      {{ error }}
    </div>
    <div class="h-56 px-2 py-2">
      <AdminAnalyticsEChart :option="option" :loading="loading && !data" />
    </div>
  </section>
</template>

<script setup lang="ts">
  /**
   * Incidents over time, stacked by severity, for the Abuse tab. A spike
   * stands out here before anyone reads the timeline. The line above the
   * chart says the same in words (total, busiest period), and ECharts' aria
   * option adds a description and fill patterns for screen readers and
   * colour-blind readers.
   */
  import type { EChartsOption } from 'echarts'
  import type { IncidentTrendResponse, TrendWindow } from '~/composables/useAnalytics'

  const props = defineProps<{
    /** Bump to reload in the background (the page's auto-refresh). */
    refreshToken?: number
  }>()

  const { t } = useI18n()
  const { fetchIncidentTrend } = useAnalytics()

  const period = ref<TrendWindow>('7d')
  const data = ref<IncidentTrendResponse | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)
  let request = 0

  async function load(options: { background?: boolean } = {}) {
    const id = ++request
    if (!options.background) loading.value = true
    try {
      const result = await fetchIncidentTrend(period.value, options)
      if (id !== request) return
      data.value = result
      error.value = null
    } catch (err) {
      if (id === request && !options.background) {
        error.value = (err as { message?: string })?.message ?? 'Failed to load the chart'
      }
    } finally {
      if (id === request) loading.value = false
    }
  }

  onMounted(() => void load())
  watch(
    () => props.refreshToken,
    () => void load({ background: true })
  )

  const LABEL_FORMATS: Record<TrendWindow, Intl.DateTimeFormatOptions> = {
    '24h': { hour: '2-digit', minute: '2-digit' },
    '7d': { weekday: 'short', hour: '2-digit', minute: '2-digit' },
    '30d': { day: 'numeric', month: 'short' }
  }

  function bucketLabel(iso: string): string {
    return new Intl.DateTimeFormat('en-GB', LABEL_FORMATS[period.value]).format(new Date(iso))
  }

  const SERIES = [
    { key: 'critical', color: '#b91c1c' },
    { key: 'warning', color: '#d97706' },
    { key: 'info', color: '#9ca3af' }
  ] as const

  const option = computed<EChartsOption>(() => {
    const buckets = data.value?.buckets ?? []
    return {
      // Our own sentence as the description: ECharts' generated one reads
      // stacked category bars poorly ("the data for 14:00 is 0, 0, 0, NaN").
      aria: { enabled: true, label: { description: summaryText.value }, decal: { show: true } },
      grid: { left: 40, right: 16, top: 32, bottom: 28 },
      legend: { top: 0, data: SERIES.map((s) => s.key) },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      xAxis: { type: 'category', data: buckets.map((b) => bucketLabel(b.start)) },
      yAxis: { type: 'value', minInterval: 1 },
      series: SERIES.map((s) => ({
        name: s.key,
        type: 'bar',
        stack: 'severity',
        color: s.color,
        data: buckets.map((b) => b[s.key])
      }))
    }
  })

  const summaryText = computed(() => {
    const buckets = data.value?.buckets ?? []
    const total = buckets.reduce((sum, b) => sum + b.info + b.warning + b.critical, 0)
    const critical = buckets.reduce((sum, b) => sum + b.critical, 0)
    if (!total) return t('analytics.abuse.trend.none')
    const busiest = buckets.reduce((best, b) =>
      b.info + b.warning + b.critical > best.info + best.warning + best.critical ? b : best
    )
    return t('analytics.abuse.trend.summary', {
      incidents: t('analytics.abuse.trend.incidents', { count: total.toLocaleString('en') }, total),
      critical: critical.toLocaleString('en'),
      busiest: bucketLabel(busiest.start),
      busiestCount: (busiest.info + busiest.warning + busiest.critical).toLocaleString('en')
    })
  })
</script>
