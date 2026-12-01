<template>
  <div>
    <!-- Header -->
    <div class="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-gray-900 dark:text-white">
          {{ $t('analytics.abuse.title') }}
        </h1>
        <p class="mt-1 text-sm text-gray-600 dark:text-gray-400">
          {{ $t('analytics.abuse.subtitle') }}
        </p>
      </div>
      <div class="flex items-center gap-2">
        <NuxtLink
          to="/admin/analytics/report"
          class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
        >
          {{ $t('analytics.report.fullReport') }}
        </NuxtLink>
        <NuxtLink
          to="/admin/analytics"
          class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
        >
          ← {{ $t('analytics.abuse.backToOverview') }}
        </NuxtLink>
      </div>
    </div>

    <!-- Last 24 hours at a glance -->
    <section class="mb-6" aria-labelledby="abuse-summary-heading">
      <h2
        id="abuse-summary-heading"
        class="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-200"
      >
        {{ $t('analytics.abuse.summary.title') }}
      </h2>
      <div
        v-if="summaryError"
        role="alert"
        class="mb-3 rounded-md border border-red-300 bg-red-50 p-3 text-xs text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
      >
        {{ summaryError }}
      </div>
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminAnalyticsAbuseSummaryCard
          :label="$t('analytics.abuse.summary.critical')"
          :current="summary?.critical.current ?? null"
          :previous="summary?.critical.previous ?? null"
          :action-label="$t('analytics.abuse.summary.showInTimeline')"
          alert
          @select="showIncidents({ severity: 'critical' })"
        />
        <AdminAnalyticsAbuseSummaryCard
          :label="$t('analytics.abuse.summary.newlyAbusive')"
          :current="summary?.newlyAbusive.current ?? null"
          :previous="summary?.newlyAbusive.previous ?? null"
          :action-label="$t('analytics.abuse.summary.showInTimeline')"
          @select="showIncidents({ kind: 'signature_abusive' })"
        />
        <AdminAnalyticsAbuseSummaryCard
          :label="$t('analytics.abuse.summary.failedLogins')"
          :current="summary?.failedLogins.current ?? null"
          :previous="summary?.failedLogins.previous ?? null"
          :detail="
            summary
              ? $t(
                  'analytics.abuse.summary.lockouts',
                  { count: summary.failedLogins.lockouts.current },
                  summary.failedLogins.lockouts.current
                )
              : undefined
          "
          :action-label="$t('analytics.abuse.summary.showInTimeline')"
          :alert="(summary?.failedLogins.lockouts.current ?? 0) > 0"
          @select="showIncidents({ kind: 'failed_login' })"
        />
        <AdminAnalyticsAbuseSummaryCard
          :label="$t('analytics.abuse.summary.fuzzSenders')"
          :current="summary?.fuzzSenders.current ?? null"
          :previous="summary?.fuzzSenders.previous ?? null"
          :action-label="$t('analytics.abuse.summary.showInFuzz')"
          @select="showFuzzSenders"
        />
      </div>
    </section>

    <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <!-- Suspect leaderboard -->
      <section
        class="rounded-lg border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800"
        aria-labelledby="abuse-leaderboard-heading"
      >
        <div
          class="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-700"
        >
          <h2
            id="abuse-leaderboard-heading"
            ref="botsHeading"
            tabindex="-1"
            class="rounded text-base font-semibold text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:text-white"
          >
            {{ $t('analytics.abuse.leaderboard.title') }}
          </h2>
          <select
            v-model="botFilter"
            :aria-label="$t('analytics.abuse.leaderboard.filterLabel')"
            class="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200"
            @change="loadBots"
          >
            <option value="">{{ $t('analytics.abuse.leaderboard.suspiciousAndAbusive') }}</option>
            <option value="all">{{ $t('analytics.abuse.leaderboard.allClasses') }}</option>
            <option value="suspicious">suspicious</option>
            <option value="abusive">abusive</option>
            <option value="safe-allowlist">safe-allowlist</option>
            <option value="crawler">crawler</option>
            <option value="clean">clean</option>
          </select>
        </div>
        <form
          role="search"
          class="flex flex-wrap items-end gap-2 border-b border-gray-200 px-4 py-2 dark:border-gray-700"
          @submit.prevent="applyBotSearch(botSearchInput)"
        >
          <div class="flex min-w-[12rem] flex-1 flex-col gap-1">
            <label
              for="abuse-visitor-search"
              class="text-xs font-medium text-gray-700 dark:text-gray-200"
            >
              {{ $t('analytics.abuse.leaderboard.searchLabel') }}
            </label>
            <input
              id="abuse-visitor-search"
              v-model="botSearchInput"
              type="search"
              autocomplete="off"
              spellcheck="false"
              :placeholder="$t('analytics.abuse.leaderboard.searchPlaceholder')"
              class="rounded-md border border-gray-300 bg-white px-2 py-1 font-mono text-xs text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
            />
          </div>
          <button
            type="submit"
            class="rounded-md border border-gray-300 bg-white px-3 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-700"
          >
            {{ $t('analytics.abuse.leaderboard.search') }}
          </button>
          <button
            v-if="botSearch"
            type="button"
            class="rounded-md px-2 py-1 text-xs font-medium text-primary hover:underline dark:text-green-400"
            @click="clearBotSearch"
          >
            {{ $t('analytics.abuse.clearFilter') }}
          </button>
        </form>
        <p
          class="border-b border-gray-200 bg-gray-50 px-4 py-2 text-xs text-gray-700 dark:border-gray-700 dark:bg-gray-900/40 dark:text-gray-200"
        >
          {{ $t('analytics.abuse.leaderboard.classificationNote') }}
        </p>
        <div
          v-if="botsError"
          role="alert"
          class="border-b border-red-300 bg-red-50 p-3 text-xs text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {{ botsError }}
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-gray-200 text-xs dark:divide-gray-700">
            <thead class="bg-gray-50 dark:bg-gray-900/50">
              <tr>
                <th class="px-2 py-2 text-left font-medium text-gray-600 dark:text-gray-300">
                  {{ $t('analytics.abuse.leaderboard.cols.classification') }}
                </th>
                <th class="px-2 py-2 text-right font-medium text-gray-600 dark:text-gray-300">
                  {{ $t('analytics.abuse.leaderboard.cols.score') }}
                </th>
                <th class="px-2 py-2 text-left font-medium text-gray-600 dark:text-gray-300">IP</th>
                <th class="px-2 py-2 text-left font-medium text-gray-600 dark:text-gray-300">CC</th>
                <th class="px-2 py-2 text-right font-medium text-gray-600 dark:text-gray-300">
                  ASN
                </th>
                <th class="px-2 py-2 text-left font-medium text-gray-600 dark:text-gray-300">UA</th>
                <th class="px-2 py-2 text-right font-medium text-gray-600 dark:text-gray-300">
                  {{ $t('analytics.abuse.leaderboard.cols.requests') }}
                </th>
                <th class="px-2 py-2 text-right font-medium text-gray-600 dark:text-gray-300">
                  {{ $t('analytics.abuse.leaderboard.cols.routes') }}
                </th>
                <th class="px-2 py-2 text-right font-medium text-gray-600 dark:text-gray-300">
                  {{ $t('analytics.abuse.leaderboard.cols.rateLimit') }}
                </th>
                <th class="px-2 py-2 text-left font-medium text-gray-600 dark:text-gray-300">
                  {{ $t('analytics.abuse.leaderboard.cols.lastSeen') }}
                </th>
                <th class="px-2 py-2 text-left font-medium text-gray-600 dark:text-gray-300">
                  {{ $t('analytics.abuse.leaderboard.cols.actions') }}
                </th>
              </tr>
            </thead>
            <tbody
              class="divide-y divide-gray-200 dark:divide-gray-700"
              :class="{ 'opacity-60': botsLoading && bots?.items.length }"
              :aria-busy="botsLoading ? 'true' : undefined"
            >
              <tr v-if="!bots?.items.length">
                <td class="px-2 py-3 text-center text-gray-600 dark:text-gray-300" colspan="11">
                  {{ botsLoading ? $t('analytics.loading') : $t('analytics.noData') }}
                </td>
              </tr>
              <template v-for="b in bots?.items" :key="b.id">
                <tr>
                  <td class="px-2 py-2 align-top">
                    <div class="flex items-start gap-1">
                      <button
                        type="button"
                        class="-ml-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-sm text-gray-600 hover:bg-gray-100 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white"
                        :aria-expanded="openBots.has(b.id) ? 'true' : 'false'"
                        :aria-controls="`abuse-visitor-${b.id}`"
                        :aria-label="
                          $t('analytics.abuse.leaderboard.details', { ip: visitorLabel(b) })
                        "
                        @click="toggleBot(b.id)"
                      >
                        <span
                          aria-hidden="true"
                          :class="[
                            'inline-block transition-transform motion-reduce:transition-none',
                            openBots.has(b.id) ? 'rotate-90' : ''
                          ]"
                          >▸</span
                        >
                      </button>
                      <div class="flex flex-col items-start gap-1">
                        <span :class="['rounded px-1.5 py-0.5', classBadge(b.classification)]">
                          {{ b.classification }}
                        </span>
                        <span v-if="b.decidedBy" class="text-gray-700 dark:text-gray-200">
                          {{ $t('analytics.abuse.leaderboard.setManually') }}
                        </span>
                        <span
                          v-if="b.failedLogins24h > 0"
                          class="whitespace-nowrap font-medium text-red-700 dark:text-red-300"
                        >
                          {{
                            $t(
                              'analytics.abuse.leaderboard.failedSignIns',
                              { count: b.failedLogins24h },
                              b.failedLogins24h
                            )
                          }}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td
                    class="px-2 py-2 text-right align-top tabular-nums font-semibold text-gray-900 dark:text-white"
                  >
                    {{ b.score }}
                  </td>
                  <td class="px-2 py-2 align-top">
                    <button
                      type="button"
                      :class="ipLinkClass"
                      :aria-label="
                        $t('analytics.abuse.leaderboard.showIncidents', { ip: visitorLabel(b) })
                      "
                      @click="showIncidentsFor(b)"
                    >
                      {{ visitorLabel(b) }}
                    </button>
                    <span v-if="!b.ip" :class="anonymisedTagClass">
                      {{ $t('analytics.abuse.anonymised') }}
                    </span>
                  </td>
                  <td class="px-2 py-2 align-top text-gray-700 dark:text-gray-200">
                    {{ b.country || '—' }}
                  </td>
                  <td
                    class="px-2 py-2 text-right align-top tabular-nums text-gray-700 dark:text-gray-200"
                  >
                    {{ b.asn ?? '—' }}
                  </td>
                  <td class="px-2 py-2 align-top text-gray-700 dark:text-gray-200">
                    {{ b.uaFamily }}
                  </td>
                  <td
                    class="px-2 py-2 text-right align-top tabular-nums text-gray-700 dark:text-gray-300"
                  >
                    {{ formatNumber(b.totalRequests) }}
                  </td>
                  <td
                    class="px-2 py-2 text-right align-top tabular-nums text-gray-700 dark:text-gray-300"
                  >
                    {{ b.distinctRoutes24h }}
                  </td>
                  <td
                    class="px-2 py-2 text-right align-top tabular-nums text-gray-700 dark:text-gray-300"
                  >
                    {{ b.rateLimitHits24h }}
                  </td>
                  <td class="px-2 py-2 align-top text-gray-700 dark:text-gray-300">
                    {{ formatRelative(b.lastSeen) }}
                  </td>
                  <td class="px-2 py-2 align-top">
                    <div class="flex gap-1">
                      <button
                        type="button"
                        class="rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                        :disabled="actingId === b.id"
                        :aria-label="
                          $t('analytics.abuse.leaderboard.markSafeFor', { ip: visitorLabel(b) })
                        "
                        @click="markBot(b.id, 'safe-allowlist')"
                      >
                        {{ $t('analytics.abuse.leaderboard.markSafe') }}
                      </button>
                      <button
                        type="button"
                        class="rounded border border-red-300 bg-red-50 px-2 py-0.5 text-xs text-red-800 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
                        :disabled="actingId === b.id"
                        :aria-label="
                          $t('analytics.abuse.leaderboard.forceAbusiveFor', { ip: visitorLabel(b) })
                        "
                        @click="markBot(b.id, 'abusive')"
                      >
                        {{ $t('analytics.abuse.leaderboard.forceAbusive') }}
                      </button>
                    </div>
                  </td>
                </tr>
                <tr
                  v-show="openBots.has(b.id)"
                  :id="`abuse-visitor-${b.id}`"
                  class="bg-gray-50 dark:bg-gray-900/40"
                >
                  <td class="px-4 py-3" colspan="11">
                    <dl class="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
                      <div>
                        <dt class="font-medium text-gray-600 dark:text-gray-300">
                          {{ $t('analytics.abuse.leaderboard.firstSeen') }}
                        </dt>
                        <dd class="text-gray-900 dark:text-gray-100">
                          {{ formatRelative(b.firstSeen) }} · {{ formatDateTime(b.firstSeen) }}
                        </dd>
                      </div>
                      <div>
                        <dt class="font-medium text-gray-600 dark:text-gray-300">
                          {{ $t('analytics.abuse.leaderboard.failedSignIns24h') }}
                        </dt>
                        <dd class="tabular-nums text-gray-900 dark:text-gray-100">
                          {{ formatNumber(b.failedLogins24h) }}
                        </dd>
                      </div>
                      <div class="sm:col-span-2">
                        <dt class="font-medium text-gray-600 dark:text-gray-300">
                          {{ $t('analytics.abuse.leaderboard.filterLabel') }}
                        </dt>
                        <dd class="text-gray-900 dark:text-gray-100">
                          <template v-if="b.decidedBy">
                            {{
                              $t('analytics.abuse.leaderboard.decidedBy', {
                                name: b.decidedByName || $t('analytics.abuse.leaderboard.anAdmin'),
                                when: formatDateTime(b.decidedAt)
                              })
                            }}
                          </template>
                          <template v-else>
                            {{ $t('analytics.abuse.leaderboard.automatic', { score: b.score }) }}
                          </template>
                        </dd>
                      </div>
                      <div v-if="b.notes" class="sm:col-span-2">
                        <dt class="font-medium text-gray-600 dark:text-gray-300">
                          {{ $t('analytics.abuse.leaderboard.note') }}
                        </dt>
                        <dd class="whitespace-pre-wrap text-gray-900 dark:text-gray-100">
                          {{ b.notes }}
                        </dd>
                      </div>
                      <div class="sm:col-span-2">
                        <dt class="font-medium text-gray-600 dark:text-gray-300">
                          {{ $t('analytics.abuse.leaderboard.userAgent') }}
                        </dt>
                        <dd
                          v-if="b.uaSample"
                          class="break-all font-mono text-gray-900 dark:text-gray-100"
                        >
                          {{ b.uaSample }}
                        </dd>
                        <dd v-else class="text-gray-600 dark:text-gray-300">
                          {{ $t('analytics.abuse.leaderboard.userAgentMissing') }}
                        </dd>
                      </div>
                      <div class="sm:col-span-2">
                        <dt class="font-medium text-gray-600 dark:text-gray-300">
                          {{ $t('analytics.abuse.leaderboard.ipHash') }}
                        </dt>
                        <dd class="break-all font-mono text-gray-900 dark:text-gray-100">
                          {{ b.ipHash }}
                        </dd>
                      </div>
                      <div class="sm:col-span-2">
                        <dt class="font-medium text-gray-600 dark:text-gray-300">
                          {{ $t('analytics.abuse.leaderboard.uaHash') }}
                        </dt>
                        <dd class="break-all font-mono text-gray-900 dark:text-gray-100">
                          {{ b.uaHash }}
                        </dd>
                      </div>
                    </dl>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
        <p
          class="border-t border-gray-200 px-4 py-2 text-xs text-gray-600 dark:border-gray-700 dark:text-gray-300"
          aria-live="polite"
        >
          <template v-if="botsLoading">{{ $t('analytics.loading') }}</template>
          <template v-else-if="bots?.meta.total">
            {{
              $t('analytics.abuse.leaderboard.showing', {
                shown: formatNumber(bots.items.length),
                total: formatNumber(bots.meta.total)
              })
            }}
          </template>
        </p>
      </section>

      <!-- Incident timeline -->
      <section
        class="flex flex-col rounded-lg border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800"
        aria-labelledby="abuse-timeline-heading"
      >
        <div
          class="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-4 py-3 dark:border-gray-700"
        >
          <h2
            id="abuse-timeline-heading"
            ref="timelineHeading"
            tabindex="-1"
            class="rounded text-base font-semibold text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:text-white"
          >
            {{ $t('analytics.abuse.incidents.title') }}
          </h2>
          <div class="flex flex-wrap gap-2">
            <select
              v-model="incidentKindFilter"
              :aria-label="$t('analytics.abuse.incidents.kindLabel')"
              class="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200"
              @change="reloadIncidents"
            >
              <option value="">{{ $t('analytics.abuse.incidents.allKinds') }}</option>
              <option value="signature_abusive">signature_abusive</option>
              <option value="rate_limit_api">rate_limit_api</option>
              <option value="rate_limit_download">rate_limit_download</option>
              <option value="rate_limit_form">rate_limit_form</option>
              <option value="probing_path">probing_path</option>
              <option value="crawl_burst">crawl_burst</option>
              <option value="failed_login">failed_login</option>
              <option value="fuzz_attempt">fuzz_attempt</option>
            </select>
            <select
              v-model="incidentSeverityFilter"
              :aria-label="$t('analytics.abuse.incidents.severityLabel')"
              class="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200"
              @change="reloadIncidents"
            >
              <option value="warningUp">
                {{ $t('analytics.abuse.incidents.warningAndCritical') }}
              </option>
              <option value="">{{ $t('analytics.abuse.incidents.allSeverities') }}</option>
              <option value="critical">critical</option>
              <option value="warning">warning</option>
              <option value="info">info</option>
            </select>
            <select
              v-model="incidentWindow"
              :aria-label="$t('analytics.abuse.windowLabel')"
              class="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200"
              @change="reloadIncidents"
            >
              <option value="24h">24h</option>
              <option value="7d">7d</option>
              <option value="30d">30d</option>
              <option value="90d">90d</option>
            </select>
          </div>
        </div>
        <div
          v-if="incidentVisitor"
          class="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200 bg-blue-50 px-4 py-2 text-xs text-blue-900 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-100"
        >
          <span>
            {{ $t('analytics.abuse.incidents.onlyVisitor') }}
            <span class="font-mono">{{ incidentVisitor.label }}</span>
          </span>
          <button
            type="button"
            class="font-medium text-blue-900 underline hover:no-underline dark:text-blue-100"
            @click="clearIncidentVisitor"
          >
            {{ $t('analytics.abuse.clearFilter') }}
          </button>
        </div>
        <div
          v-if="incError"
          role="alert"
          class="border-b border-red-300 bg-red-50 p-3 text-xs text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {{ incError }}
        </div>
        <ul
          ref="incidentList"
          class="max-h-[640px] divide-y divide-gray-200 overflow-y-auto text-xs dark:divide-gray-700"
          :class="{ 'opacity-60': incLoading && incidents?.items.length }"
          :aria-busy="incLoading ? 'true' : undefined"
        >
          <li
            v-if="!incidents?.items.length"
            class="px-4 py-3 text-center text-gray-600 dark:text-gray-300"
          >
            {{ incLoading ? $t('analytics.loading') : $t('analytics.noData') }}
          </li>
          <li v-for="i in incidents?.items" :key="i.id" class="px-4 py-2">
            <div class="flex items-start justify-between gap-2">
              <div class="flex-1">
                <div class="flex items-center gap-2">
                  <span :class="['rounded px-1.5 py-0.5 text-xs', sevBadge(i.severity)]">
                    {{ i.severity }}
                  </span>
                  <span class="font-mono text-xs text-gray-700 dark:text-gray-200">
                    {{ i.kind }}
                  </span>
                  <span class="text-gray-500 dark:text-gray-400">
                    {{ formatRelative(i.ts) }}
                  </span>
                </div>
                <div class="mt-1 break-words text-gray-700 dark:text-gray-200">
                  <span v-if="i.routePath" class="font-mono text-xs">
                    {{ i.routePath }}
                  </span>
                </div>
                <div
                  v-if="i.ip || i.ipHash"
                  class="mt-1 font-mono text-xs text-gray-500 dark:text-gray-400"
                >
                  ip:<button
                    type="button"
                    :class="ipLinkClass"
                    :aria-label="
                      $t('analytics.abuse.incidents.findVisitor', { ip: visitorLabel(i) })
                    "
                    @click="findVisitor(i)"
                  >
                    {{ visitorLabel(i) }}
                  </button>
                  <span v-if="!i.ip" :class="anonymisedTagClass">
                    {{ $t('analytics.abuse.anonymised') }}
                  </span>
                </div>
              </div>
            </div>
            <details v-if="i.details" class="mt-1">
              <summary
                class="cursor-pointer text-xs text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
              >
                {{ $t('analytics.abuse.incidents.details') }}
              </summary>
              <pre
                class="mt-1 max-h-40 overflow-auto rounded bg-gray-50 p-2 text-xs dark:bg-gray-900/50"
                >{{ JSON.stringify(i.details, null, 2) }}</pre>
            </details>
          </li>
        </ul>
        <div
          class="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 px-4 py-2 text-xs dark:border-gray-700"
        >
          <p class="text-gray-600 dark:text-gray-300" aria-live="polite">
            <template v-if="incLoading">{{ $t('analytics.loading') }}</template>
            <template v-else-if="incidentRange">
              {{
                $t('analytics.abuse.incidents.showing', {
                  from: formatNumber(incidentRange.from),
                  to: formatNumber(incidentRange.to),
                  total: formatNumber(incidentRange.total)
                })
              }}
            </template>
          </p>
          <div v-if="incidentRange && incidentRange.lastPage > 1" class="flex gap-2">
            <button
              type="button"
              :class="pagerClass"
              :disabled="incLoading || incidentRange.page <= 1"
              @click="goToIncidentPage(incidentRange.page - 1)"
            >
              ← {{ $t('analytics.abuse.incidents.previous') }}
            </button>
            <button
              type="button"
              :class="pagerClass"
              :disabled="incLoading || incidentRange.page >= incidentRange.lastPage"
              @click="goToIncidentPage(incidentRange.page + 1)"
            >
              {{ $t('analytics.abuse.incidents.next') }} →
            </button>
          </div>
        </div>
      </section>
    </div>

    <!-- Fuzz-attempts leaderboard -->
    <section
      class="mt-6 rounded-lg border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800"
      aria-labelledby="abuse-fuzz-heading"
    >
      <div
        class="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-700"
      >
        <div>
          <h2
            id="abuse-fuzz-heading"
            ref="fuzzHeading"
            tabindex="-1"
            class="rounded text-base font-semibold text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:text-white"
          >
            {{ $t('analytics.abuse.fuzz.title') }}
          </h2>
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ $t('analytics.abuse.fuzz.subtitle') }}
          </p>
        </div>
        <select
          v-model="fuzzWindow"
          :aria-label="$t('analytics.abuse.windowLabel')"
          class="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200"
          @change="loadFuzz"
        >
          <option value="24h">24h</option>
          <option value="7d">7d</option>
          <option value="30d">30d</option>
        </select>
      </div>
      <div
        v-if="fuzzError"
        role="alert"
        class="border-b border-red-300 bg-red-50 p-3 text-xs text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
      >
        {{ fuzzError }}
      </div>
      <div class="overflow-x-auto">
        <table class="min-w-full divide-y divide-gray-200 text-xs dark:divide-gray-700">
          <thead class="bg-gray-50 dark:bg-gray-900/50">
            <tr>
              <th class="px-2 py-2 text-left font-medium text-gray-600 dark:text-gray-300">
                {{ $t('analytics.abuse.fuzz.cols.severity') }}
              </th>
              <th class="px-2 py-2 text-left font-medium text-gray-600 dark:text-gray-300">
                {{ $t('analytics.abuse.fuzz.cols.kind') }}
              </th>
              <th class="px-2 py-2 text-right font-medium text-gray-600 dark:text-gray-300">
                {{ $t('analytics.abuse.fuzz.cols.count') }}
              </th>
              <th class="px-2 py-2 text-left font-medium text-gray-600 dark:text-gray-300">IP</th>
              <th class="px-2 py-2 text-left font-medium text-gray-600 dark:text-gray-300">CC</th>
              <th class="px-2 py-2 text-left font-medium text-gray-600 dark:text-gray-300">UA</th>
              <th class="px-2 py-2 text-left font-medium text-gray-600 dark:text-gray-300">
                {{ $t('analytics.abuse.fuzz.cols.classification') }}
              </th>
              <th class="px-2 py-2 text-left font-medium text-gray-600 dark:text-gray-300">
                {{ $t('analytics.abuse.fuzz.cols.lastSeen') }}
              </th>
            </tr>
          </thead>
          <tbody
            class="divide-y divide-gray-200 dark:divide-gray-700"
            :class="{ 'opacity-60': fuzzLoading && fuzz?.items.length }"
            :aria-busy="fuzzLoading ? 'true' : undefined"
          >
            <tr v-if="!fuzz?.items.length">
              <td class="px-2 py-3 text-center text-gray-600 dark:text-gray-300" colspan="8">
                {{ fuzzLoading ? $t('analytics.loading') : $t('analytics.abuse.fuzz.empty') }}
              </td>
            </tr>
            <tr v-for="f in fuzz?.items" :key="`${f.ipHash}-${f.uaHash}`">
              <td class="px-2 py-2">
                <span :class="['rounded px-1.5 py-0.5 text-xs', sevBadge(f.topSeverity)]">
                  {{ f.topSeverity }}
                </span>
              </td>
              <td class="px-2 py-2 font-mono text-xs text-gray-700 dark:text-gray-200">
                {{ f.topKind || '—' }}
              </td>
              <td
                class="px-2 py-2 text-right tabular-nums font-semibold text-gray-900 dark:text-white"
              >
                {{ f.count }}
              </td>
              <td class="px-2 py-2">
                <button
                  type="button"
                  :class="ipLinkClass"
                  :aria-label="
                    $t('analytics.abuse.leaderboard.showIncidents', { ip: visitorLabel(f) })
                  "
                  @click="showIncidentsFor(f)"
                >
                  {{ visitorLabel(f) }}
                </button>
                <span v-if="!f.ip" :class="anonymisedTagClass">
                  {{ $t('analytics.abuse.anonymised') }}
                </span>
              </td>
              <td class="px-2 py-2 text-gray-700 dark:text-gray-200">
                {{ f.country || '—' }}
              </td>
              <td class="px-2 py-2 text-gray-700 dark:text-gray-200">
                {{ f.uaFamily }}
              </td>
              <td class="px-2 py-2">
                <span
                  v-if="f.classification"
                  :class="[
                    'rounded px-1.5 py-0.5 text-xs',
                    classBadge(f.classification as Classification)
                  ]"
                >
                  {{ f.classification }}
                </span>
                <span v-else class="text-gray-400">—</span>
              </td>
              <td class="px-2 py-2 text-gray-700 dark:text-gray-300">
                {{ formatRelative(f.lastSeen) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
  import type {
    AbuseIncident,
    AbuseSummaryResponse,
    BotSignaturesResponse,
    IncidentsResponse,
    IncidentSeverity,
    Classification,
    IncidentWindow,
    FuzzAttemptsResponse,
    InsightsWindow
  } from '~/composables/useAnalytics'

  definePageMeta({ layout: 'admin' })

  const {
    fetchBots,
    fetchIncidents,
    updateBotClassification,
    fetchFuzzAttempts,
    fetchAbuseSummary
  } = useAnalytics()

  const ipLinkClass =
    'rounded font-mono text-xs text-primary underline underline-offset-2 hover:no-underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:text-green-400'
  const anonymisedTagClass =
    'ml-1 whitespace-nowrap rounded bg-gray-100 px-1 py-0.5 text-xs text-gray-700 dark:bg-gray-700 dark:text-gray-200'
  const pagerClass =
    'rounded-md border border-gray-300 bg-white px-2 py-1 font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-700'

  /** The IP when we have it, otherwise the start of its hash. */
  function visitorLabel(v: { ip: string | null; ipHash: string | null }): string {
    return v.ip || (v.ipHash ? `${v.ipHash.slice(0, 10)}…` : '—')
  }

  // Section headings the cards and IP links move focus to, so keyboard and
  // screen-reader users land on the list that just changed.
  const botsHeading = ref<HTMLElement | null>(null)
  const timelineHeading = ref<HTMLElement | null>(null)
  const fuzzHeading = ref<HTMLElement | null>(null)

  async function focusHeading(heading: Ref<HTMLElement | null>) {
    await nextTick()
    heading.value?.focus()
  }

  // ── last 24 hours ──────────────────────────────────────────────────────
  const summary = ref<AbuseSummaryResponse | null>(null)
  const summaryError = ref<string | null>(null)

  async function loadSummary() {
    summaryError.value = null
    try {
      summary.value = await fetchAbuseSummary()
    } catch (err) {
      summaryError.value =
        (err as { message?: string })?.message ?? 'Failed to load the last 24 hours'
    }
  }

  // ── bots leaderboard ───────────────────────────────────────────────────
  const bots = ref<BotSignaturesResponse | null>(null)
  const botsLoading = ref(false)
  const botsError = ref<string | null>(null)
  const botFilter = ref<Classification | '' | 'all'>('')
  const actingId = ref<number | null>(null)
  /** What is typed in the search box, and what the list is searched by. */
  const botSearchInput = ref('')
  const botSearch = ref('')
  /** The class filter a search replaced with 'all', restored on clearing. */
  let botFilterBeforeSearch: Classification | '' | null = null
  let botsRequest = 0
  /** Leaderboard rows whose details are open. */
  const openBots = ref(new Set<number>())

  function toggleBot(id: number) {
    const next = new Set(openBots.value)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    openBots.value = next
  }

  async function loadBots() {
    const request = ++botsRequest
    botsLoading.value = true
    botsError.value = null
    try {
      const result = await fetchBots({
        classification: botFilter.value || undefined,
        q: botSearch.value || undefined,
        page: 1,
        perPage: 50
      })
      if (request === botsRequest) bots.value = result
    } catch (err) {
      if (request === botsRequest) {
        botsError.value = (err as { message?: string })?.message ?? 'Failed to load bot signatures'
      }
    } finally {
      if (request === botsRequest) botsLoading.value = false
    }
  }

  function applyBotSearch(term: string) {
    botSearchInput.value = term
    botSearch.value = term.trim()
    // The default view leaves out clean visitors, crawlers and those marked
    // safe; a search looks through every class unless one was chosen.
    if (botSearch.value && botFilter.value === '') {
      botFilterBeforeSearch = ''
      botFilter.value = 'all'
    }
    void loadBots()
  }

  function clearBotSearch() {
    botSearchInput.value = ''
    botSearch.value = ''
    if (botFilterBeforeSearch !== null && botFilter.value === 'all') {
      botFilter.value = botFilterBeforeSearch
    }
    botFilterBeforeSearch = null
    void loadBots()
  }

  async function markBot(id: number, classification: Classification) {
    actingId.value = id
    try {
      await updateBotClassification(id, { classification })
      await loadBots()
    } catch (err) {
      botsError.value = (err as { message?: string })?.message ?? 'Action failed'
    } finally {
      actingId.value = null
    }
  }

  // ── incident timeline ──────────────────────────────────────────────────
  /** 'warningUp' = warning and critical, the default view. */
  type SeverityChoice = 'warningUp' | '' | IncidentSeverity

  const INCIDENTS_PER_PAGE = 50

  const incidents = ref<IncidentsResponse | null>(null)
  const incLoading = ref(false)
  const incError = ref<string | null>(null)
  const incidentKindFilter = ref<string>('')
  const incidentSeverityFilter = ref<SeverityChoice>('warningUp')
  const incidentWindow = ref<IncidentWindow>('7d')
  const incidentPage = ref(1)
  /** Set when an IP was clicked: only that visitor's incidents. */
  const incidentVisitor = ref<{ ipHash: string; label: string } | null>(null)
  const incidentList = ref<HTMLElement | null>(null)
  let incidentsRequest = 0

  async function loadIncidents() {
    const request = ++incidentsRequest
    const severity = incidentSeverityFilter.value
    incLoading.value = true
    incError.value = null
    try {
      const result = await fetchIncidents({
        kind: incidentKindFilter.value || undefined,
        severity: severity && severity !== 'warningUp' ? severity : undefined,
        minSeverity: severity === 'warningUp' ? 'warning' : undefined,
        window: incidentWindow.value,
        ipHash: incidentVisitor.value?.ipHash,
        page: incidentPage.value,
        perPage: INCIDENTS_PER_PAGE
      })
      if (request !== incidentsRequest) return
      incidents.value = result
      if (incidentList.value) incidentList.value.scrollTop = 0
    } catch (err) {
      if (request === incidentsRequest) {
        incError.value = (err as { message?: string })?.message ?? 'Failed to load incidents'
      }
    } finally {
      if (request === incidentsRequest) incLoading.value = false
    }
  }

  /** After a filter changes: back to the first page. */
  function reloadIncidents() {
    incidentPage.value = 1
    void loadIncidents()
  }

  function goToIncidentPage(page: number) {
    incidentPage.value = page
    void loadIncidents()
  }

  const incidentRange = computed(() => {
    const meta = incidents.value?.meta
    if (!meta || meta.total === 0) return null
    return {
      from: (meta.page - 1) * meta.perPage + 1,
      to: Math.min(meta.page * meta.perPage, meta.total),
      total: meta.total,
      page: meta.page,
      lastPage: meta.lastPage
    }
  })

  /** From a summary card: the last 24 hours of what it counts. */
  function showIncidents(filters: { kind?: string; severity?: SeverityChoice }) {
    incidentKindFilter.value = filters.kind ?? ''
    incidentSeverityFilter.value = filters.severity ?? ''
    incidentWindow.value = '24h'
    incidentVisitor.value = null
    reloadIncidents()
    void focusHeading(timelineHeading)
  }

  /** From an IP in either leaderboard: everything recorded for that IP. */
  function showIncidentsFor(v: { ipHash: string; ip: string | null }) {
    incidentVisitor.value = { ipHash: v.ipHash, label: visitorLabel(v) }
    incidentKindFilter.value = ''
    incidentSeverityFilter.value = ''
    incidentWindow.value = '90d'
    reloadIncidents()
    void focusHeading(timelineHeading)
  }

  function clearIncidentVisitor() {
    incidentVisitor.value = null
    reloadIncidents()
  }

  /** From an incident's IP: that visitor in the leaderboard. */
  function findVisitor(i: AbuseIncident) {
    const term = i.ip || i.ipHash
    if (!term) return
    applyBotSearch(term)
    void focusHeading(botsHeading)
  }

  // ── fuzz-attempts leaderboard ─────────────────────────────────────────
  const fuzz = ref<FuzzAttemptsResponse | null>(null)
  const fuzzLoading = ref(false)
  const fuzzError = ref<string | null>(null)
  const fuzzWindow = ref<InsightsWindow>('7d')

  async function loadFuzz() {
    fuzzLoading.value = true
    fuzzError.value = null
    try {
      fuzz.value = await fetchFuzzAttempts(fuzzWindow.value)
    } catch (err) {
      fuzzError.value = (err as { message?: string })?.message ?? 'Failed to load fuzz attempts'
    } finally {
      fuzzLoading.value = false
    }
  }

  function showFuzzSenders() {
    fuzzWindow.value = '24h'
    void loadFuzz()
    void focusHeading(fuzzHeading)
  }

  onMounted(() => {
    void loadSummary()
    void loadBots()
    void loadIncidents()
    void loadFuzz()
  })

  function formatNumber(n: number | undefined): string {
    if (n == null) return '—'
    return new Intl.NumberFormat().format(n)
  }

  const DATE_TIME = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  function formatDateTime(iso: string | null | undefined): string {
    return iso ? DATE_TIME.format(new Date(iso)) : '—'
  }

  const RTF = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  function formatRelative(iso: string | null | undefined): string {
    if (!iso) return '—'
    const diffMs = new Date(iso).getTime() - Date.now()
    const diffMin = Math.round(diffMs / 60_000)
    if (Math.abs(diffMin) < 60) return RTF.format(diffMin, 'minute')
    const diffHr = Math.round(diffMin / 60)
    if (Math.abs(diffHr) < 48) return RTF.format(diffHr, 'hour')
    const diffDay = Math.round(diffHr / 24)
    return RTF.format(diffDay, 'day')
  }

  function classBadge(c: Classification): string {
    switch (c) {
      case 'abusive':
        return 'bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-300'
      case 'suspicious':
        return 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
      case 'crawler':
        return 'bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300'
      case 'safe-allowlist':
        return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
      default:
        return 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200'
    }
  }

  function sevBadge(s: IncidentSeverity): string {
    switch (s) {
      case 'critical':
        return 'bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-300'
      case 'warning':
        return 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
      default:
        return 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200'
    }
  }
</script>
