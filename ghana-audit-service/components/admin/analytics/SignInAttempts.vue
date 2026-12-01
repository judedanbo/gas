<template>
  <section
    class="rounded-lg border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800"
    aria-labelledby="abuse-sign-ins-heading"
  >
    <div
      class="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-4 py-3 dark:border-gray-700"
    >
      <div>
        <h2
          id="abuse-sign-ins-heading"
          ref="heading"
          tabindex="-1"
          class="rounded text-base font-semibold text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:text-white"
        >
          {{ $t('analytics.abuse.signIns.title') }}
        </h2>
        <p class="text-xs text-gray-600 dark:text-gray-300">
          {{ $t('analytics.abuse.signIns.subtitle') }}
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
    <div class="overflow-x-auto">
      <table class="min-w-full divide-y divide-gray-200 text-xs dark:divide-gray-700">
        <thead class="bg-gray-50 dark:bg-gray-900/50">
          <tr>
            <th class="px-3 py-2 text-left font-medium text-gray-600 dark:text-gray-300">
              {{ $t('analytics.abuse.signIns.cols.account') }}
            </th>
            <th class="px-3 py-2 text-right font-medium text-gray-600 dark:text-gray-300">
              {{ $t('analytics.abuse.signIns.cols.attempts') }}
            </th>
            <th class="px-3 py-2 text-right font-medium text-gray-600 dark:text-gray-300">
              {{ $t('analytics.abuse.signIns.cols.ips') }}
            </th>
            <th class="px-3 py-2 text-right font-medium text-gray-600 dark:text-gray-300">
              {{ $t('analytics.abuse.signIns.cols.lockouts') }}
            </th>
            <th class="px-3 py-2 text-left font-medium text-gray-600 dark:text-gray-300">
              {{ $t('analytics.abuse.signIns.cols.lastAttempt') }}
            </th>
            <th class="px-3 py-2 text-left font-medium text-gray-600 dark:text-gray-300">
              {{ $t('analytics.abuse.signIns.cols.status') }}
            </th>
          </tr>
        </thead>
        <tbody
          class="divide-y divide-gray-200 dark:divide-gray-700"
          :aria-busy="loading ? 'true' : undefined"
        >
          <tr v-if="!data?.accounts.length">
            <td class="px-3 py-3 text-center text-gray-600 dark:text-gray-300" colspan="6">
              {{ loading ? $t('analytics.loading') : $t('analytics.abuse.signIns.empty') }}
            </td>
          </tr>
          <tr v-for="a in data?.accounts" :key="a.userId">
            <td class="px-3 py-2 text-gray-900 dark:text-gray-100">
              <span class="font-medium">
                {{ a.name || $t('analytics.abuse.signIns.removedAccount', { id: a.userId }) }}
              </span>
              <span v-if="a.role" class="ml-1 text-gray-600 dark:text-gray-300"
                >({{ a.role }})</span
              >
              <span
                v-if="a.ips >= SPREAD_IPS"
                class="ml-2 whitespace-nowrap rounded bg-red-100 px-1.5 py-0.5 text-red-800 dark:bg-red-950/40 dark:text-red-300"
              >
                {{ $t('analytics.abuse.signIns.spread') }}
              </span>
            </td>
            <td
              class="px-3 py-2 text-right tabular-nums font-semibold text-gray-900 dark:text-white"
            >
              {{ a.attempts.toLocaleString('en') }}
            </td>
            <td class="px-3 py-2 text-right tabular-nums text-gray-700 dark:text-gray-200">
              {{ a.ips.toLocaleString('en') }}
            </td>
            <td class="px-3 py-2 text-right tabular-nums text-gray-700 dark:text-gray-200">
              {{ a.lockouts.toLocaleString('en') }}
            </td>
            <td class="px-3 py-2 text-gray-700 dark:text-gray-200">
              {{ formatDateTime(a.lastAttempt) }}
            </td>
            <td class="px-3 py-2">
              <span
                v-if="a.lockedUntil"
                class="whitespace-nowrap rounded bg-red-100 px-1.5 py-0.5 text-red-800 dark:bg-red-950/40 dark:text-red-300"
              >
                {{
                  $t('analytics.abuse.signIns.lockedUntil', { when: formatDateTime(a.lockedUntil) })
                }}
              </span>
              <span v-else class="text-gray-600 dark:text-gray-300">
                {{ $t('analytics.abuse.signIns.notLocked') }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p
      v-if="data"
      class="border-t border-gray-200 px-4 py-2 text-xs text-gray-600 dark:border-gray-700 dark:text-gray-300"
    >
      {{
        $t('analytics.abuse.signIns.unattributed', {
          unknown: data.unknownAccount.attempts.toLocaleString('en'),
          unknownIps: data.unknownAccount.ips.toLocaleString('en'),
          refused: data.refused.toLocaleString('en')
        })
      }}
    </p>
  </section>
</template>

<script setup lang="ts">
  /**
   * Failed admin sign-ins grouped by the account they were aimed at. The
   * per-visitor leaderboard can't see one account being guessed from many
   * IPs; this can — those rows are tagged.
   */
  import type { SignInAttemptsResponse, TrendWindow } from '~/composables/useAnalytics'

  const props = defineProps<{
    /** Bump to reload in the background (the page's auto-refresh). */
    refreshToken?: number
  }>()

  /** From this many IPs, an account's attempts are flagged as spread out. */
  const SPREAD_IPS = 3

  const { fetchSignInAttempts } = useAnalytics()
  const period = ref<TrendWindow>('7d')
  const data = ref<SignInAttemptsResponse | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const heading = ref<HTMLElement | null>(null)
  let request = 0

  async function load(options: { background?: boolean } = {}) {
    const id = ++request
    if (!options.background) loading.value = true
    try {
      const result = await fetchSignInAttempts(period.value, options)
      if (id !== request) return
      data.value = result
      error.value = null
    } catch (err) {
      if (id === request && !options.background) {
        error.value = (err as { message?: string })?.message ?? 'Failed to load sign-in attempts'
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

  /** Show the last 24 hours and move focus here (from a summary card). */
  async function showLastDay() {
    period.value = '24h'
    await load()
    heading.value?.focus()
  }
  defineExpose({ showLastDay })

  const DATE_TIME = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  function formatDateTime(iso: string): string {
    return DATE_TIME.format(new Date(iso))
  }
</script>
