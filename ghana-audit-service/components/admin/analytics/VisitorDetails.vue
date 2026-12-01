<template>
  <div class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    <!-- Why the detector scored it -->
    <div>
      <h3 class="text-sm font-semibold text-gray-900 dark:text-white">
        {{ $t('analytics.abuse.visitor.whyTitle', { score: visitor.score }) }}
      </h3>
      <ul v-if="reasons.length" class="mt-1 space-y-1">
        <li v-for="(r, i) in reasons" :key="i" class="flex items-baseline justify-between gap-3">
          <span class="text-gray-800 dark:text-gray-100">{{ r.label }}</span>
          <span
            v-if="r.points"
            class="shrink-0 tabular-nums font-medium text-gray-900 dark:text-white"
            >{{ r.points }}</span
          >
        </li>
      </ul>
      <p v-else-if="visitor.reasons" class="mt-1 text-gray-600 dark:text-gray-300">
        {{ $t('analytics.abuse.visitor.noSignals') }}
      </p>
      <p v-else class="mt-1 text-gray-600 dark:text-gray-300">
        {{ $t('analytics.abuse.visitor.reasonsMissing') }}
      </p>

      <!-- Decide -->
      <div class="mt-4 border-t border-gray-200 pt-3 dark:border-gray-700">
        <template v-if="canDecide">
          <div class="flex flex-wrap gap-2">
            <button
              v-if="!(decided && visitor.classification === 'safe-allowlist')"
              type="button"
              class="rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
              :disabled="busy"
              :aria-label="$t('analytics.abuse.leaderboard.markSafeFor', { ip: label })"
              @click="emit('decide', 'safe-allowlist')"
            >
              {{ $t('analytics.abuse.leaderboard.markSafe') }}
            </button>
            <button
              v-if="!(decided && visitor.classification === 'abusive')"
              type="button"
              class="rounded border border-red-300 bg-red-50 px-2 py-1 text-xs font-medium text-red-800 hover:bg-red-100 disabled:opacity-50 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
              :disabled="busy"
              :aria-label="$t('analytics.abuse.leaderboard.forceAbusiveFor', { ip: label })"
              @click="emit('decide', 'abusive')"
            >
              {{ $t('analytics.abuse.leaderboard.forceAbusive') }}
            </button>
            <button
              v-if="decided"
              type="button"
              class="rounded border border-gray-300 bg-white px-2 py-1 text-xs font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 dark:hover:bg-gray-700"
              :disabled="busy"
              :aria-label="$t('analytics.abuse.visitor.returnToAutomaticFor', { ip: label })"
              @click="emit('decide', 'automatic')"
            >
              {{ $t('analytics.abuse.visitor.returnToAutomatic') }}
            </button>
          </div>
        </template>
        <p v-else class="text-gray-600 dark:text-gray-300">
          {{ $t('analytics.abuse.visitor.needsEditor') }}
        </p>
      </div>
    </div>

    <!-- What else is known -->
    <dl class="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
      <div>
        <dt class="font-medium text-gray-600 dark:text-gray-300">
          {{ $t('analytics.abuse.leaderboard.firstSeen') }}
        </dt>
        <dd class="text-gray-900 dark:text-gray-100">
          {{ formatRelative(visitor.firstSeen) }} · {{ formatDateTime(visitor.firstSeen) }}
        </dd>
      </div>
      <div>
        <dt class="font-medium text-gray-600 dark:text-gray-300">
          {{ $t('analytics.abuse.leaderboard.failedSignIns24h') }}
        </dt>
        <dd class="tabular-nums text-gray-900 dark:text-gray-100">
          {{ visitor.failedLogins24h.toLocaleString('en') }}
        </dd>
      </div>
      <div class="sm:col-span-2">
        <dt class="font-medium text-gray-600 dark:text-gray-300">
          {{ $t('analytics.abuse.leaderboard.filterLabel') }}
        </dt>
        <dd class="text-gray-900 dark:text-gray-100">
          <template v-if="decided">
            {{
              $t('analytics.abuse.leaderboard.decidedBy', {
                name: visitor.decidedByName || $t('analytics.abuse.leaderboard.anAdmin'),
                when: formatDateTime(visitor.decidedAt)
              })
            }}
          </template>
          <template v-else>
            {{ $t('analytics.abuse.leaderboard.automatic', { score: visitor.score }) }}
          </template>
        </dd>
      </div>
      <div v-if="visitor.notes" class="sm:col-span-2">
        <dt class="font-medium text-gray-600 dark:text-gray-300">
          {{ $t('analytics.abuse.leaderboard.note') }}
        </dt>
        <dd class="whitespace-pre-wrap text-gray-900 dark:text-gray-100">{{ visitor.notes }}</dd>
      </div>
      <div class="sm:col-span-2">
        <dt class="font-medium text-gray-600 dark:text-gray-300">
          {{ $t('analytics.abuse.leaderboard.userAgent') }}
        </dt>
        <dd v-if="visitor.uaSample" class="break-all font-mono text-gray-900 dark:text-gray-100">
          {{ visitor.uaSample }}
        </dd>
        <dd v-else class="text-gray-600 dark:text-gray-300">
          {{ $t('analytics.abuse.leaderboard.userAgentMissing') }}
        </dd>
      </div>
      <div class="sm:col-span-2">
        <dt class="font-medium text-gray-600 dark:text-gray-300">
          {{ $t('analytics.abuse.leaderboard.ipHash') }}
        </dt>
        <dd class="break-all font-mono text-gray-900 dark:text-gray-100">{{ visitor.ipHash }}</dd>
      </div>
      <div class="sm:col-span-2">
        <dt class="font-medium text-gray-600 dark:text-gray-300">
          {{ $t('analytics.abuse.leaderboard.uaHash') }}
        </dt>
        <dd class="break-all font-mono text-gray-900 dark:text-gray-100">{{ visitor.uaHash }}</dd>
      </div>
    </dl>
  </div>
</template>

<script setup lang="ts">
  /**
   * The open row of the Abuse tab's leaderboard: why the detector scored the
   * visitor what it did, the actions to decide on it, and everything else
   * recorded about it. Deciding happens here, next to the evidence, rather
   * than in the table.
   */
  import type { BotSignature, VisitorDecision } from '~/composables/useAnalytics'
  import { describeReason } from '~/utils/abuseReasons'

  const props = defineProps<{
    visitor: BotSignature
    /** IP, or the start of its hash, as the rest of the page shows it. */
    label: string
    /** Whether the signed-in admin may change classifications (editor+). */
    canDecide: boolean
    busy?: boolean
  }>()

  const emit = defineEmits<{ decide: [decision: VisitorDecision] }>()

  const decided = computed(() => props.visitor.decidedBy != null)
  const reasons = computed(() => (props.visitor.reasons ?? []).map(describeReason))

  const DATE_TIME = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  function formatDateTime(iso: string | null | undefined): string {
    return iso ? DATE_TIME.format(new Date(iso)) : '—'
  }

  const RTF = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  function formatRelative(iso: string): string {
    const minutes = Math.round((new Date(iso).getTime() - Date.now()) / 60_000)
    if (Math.abs(minutes) < 60) return RTF.format(minutes, 'minute')
    const hours = Math.round(minutes / 60)
    if (Math.abs(hours) < 48) return RTF.format(hours, 'hour')
    return RTF.format(Math.round(hours / 24), 'day')
  }
</script>
