<template>
  <div>
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
      <div>
        <h1 class="text-2xl font-bold text-gray-900 dark:text-white">Past Auditors-General</h1>
        <p class="text-gray-600 dark:text-gray-400 mt-1">
          Manage the
          <a
            href="/about/past-auditors-general"
            target="_blank"
            rel="noopener"
            class="text-primary hover:underline"
            >Past Auditors-General page<span class="sr-only"> (opens in a new tab)</span></a
          >: the serving Auditor-General at the top and the list of those who came before.
        </p>
      </div>
      <NuxtLink
        to="/admin/past-auditors-general/create"
        class="btn btn-primary inline-flex items-center gap-2 flex-shrink-0"
      >
        <svg
          class="w-5 h-5"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M12 4v16m8-8H4"
          />
        </svg>
        Add Past Auditor-General
      </NuxtLink>
    </div>

    <!-- Just moved to the past list: what to do next -->
    <div
      v-if="movedEntry"
      role="status"
      class="mb-6 rounded-lg border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20 p-4 text-green-900 dark:text-green-100"
    >
      <p class="font-semibold">
        {{ movedEntry.translations.en.name }} is now listed below ({{
          formatTenure(movedEntry.tenureStart, movedEntry.tenureEnd)
        }}).
      </p>
      <p class="mt-1 text-sm">
        Next,
        <NuxtLink to="/admin/auditor-general" class="underline font-medium"
          >enter the new Auditor-General's details</NuxtLink
        >
        and switch that record back on.
        <template v-if="hiddenProfiles > 0">
          Their Management Team profile was switched off too —
          <NuxtLink to="/admin/management-team" class="underline font-medium"
            >add the new Auditor-General there</NuxtLink
          >.
        </template>
      </p>
    </div>

    <!-- Serving Auditor-General (the card at the top of the public page) -->
    <section
      v-if="serving"
      aria-labelledby="serving-ag-heading"
      class="mb-6 bg-white dark:bg-gray-800 rounded-lg shadow p-6"
    >
      <h2
        id="serving-ag-heading"
        class="text-sm font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-4"
      >
        Current Auditor-General
      </h2>

      <div
        v-if="serving.isActive"
        class="flex flex-col sm:flex-row sm:items-center gap-4 sm:justify-between"
      >
        <div class="flex items-center gap-4 min-w-0">
          <UiBaseImage
            v-if="serving.photo"
            :src="serving.photo"
            alt=""
            class="w-14 h-16 rounded-lg object-cover flex-shrink-0 bg-gray-100 dark:bg-gray-700"
          />
          <div class="min-w-0">
            <p class="font-semibold text-gray-900 dark:text-white truncate">
              {{ serving.translations.en?.name }}
            </p>
            <p class="text-sm text-gray-500 dark:text-gray-400">
              {{
                serving.tenureStart
                  ? formatTenure(serving.tenureStart)
                  : 'Year they took office not set'
              }}
            </p>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2 flex-shrink-0">
          <NuxtLink to="/admin/auditor-general" class="btn btn-ghost">Edit details</NuxtLink>
          <button
            v-if="canMove"
            type="button"
            class="btn btn-outline"
            @click="showMoveDialog = true"
          >
            Move to Past Auditors-General
          </button>
        </div>
      </div>

      <div v-else class="flex flex-col sm:flex-row sm:items-center gap-4 sm:justify-between">
        <p class="text-gray-600 dark:text-gray-400">
          No Auditor-General is shown on the public site — the record is switched off.
        </p>
        <NuxtLink to="/admin/auditor-general" class="btn btn-outline flex-shrink-0">
          Enter the Auditor-General's details
        </NuxtLink>
      </div>
    </section>

    <AdminUiAdminDataTable
      :columns="columns"
      :data="items"
      :loading="loading"
      :meta="meta"
      @page-change="(page) => fetchData(page)"
      @row-click="(row) => navigateTo(`/admin/past-auditors-general/${row.id}/edit`)"
    >
      <template #cell-name="{ row }">
        <div class="flex items-center gap-3">
          <div class="flex-shrink-0">
            <UiBaseImage
              v-if="row.photo"
              :src="row.photo"
              alt=""
              class="w-10 h-10 rounded-full object-cover"
            />
            <div
              v-else
              class="w-10 h-10 rounded-full bg-gray-200 dark:bg-gray-700 flex items-center justify-center"
            >
              <svg
                class="w-5 h-5 text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
            </div>
          </div>
          <div class="min-w-0">
            <p class="font-medium text-gray-900 dark:text-white truncate">
              {{ row.translations?.en?.name || 'Unnamed' }}
            </p>
            <p
              v-if="row.translations?.en?.description"
              class="text-xs text-gray-500 truncate max-w-md"
            >
              {{ row.translations.en.description }}
            </p>
          </div>
        </div>
      </template>
      <template #cell-tenure="{ row }">
        <span class="whitespace-nowrap">{{ formatTenure(row.tenureStart, row.tenureEnd) }}</span>
      </template>
      <template #actions="{ row }">
        <div class="flex items-center justify-end gap-2">
          <NuxtLink
            :to="`/admin/past-auditors-general/${row.id}/edit`"
            :aria-label="`Edit ${row.translations?.en?.name}`"
            class="p-2 text-gray-500 hover:text-primary rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            <svg
              class="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
              />
            </svg>
          </NuxtLink>
          <button
            v-if="canDelete"
            type="button"
            :aria-label="`Delete ${row.translations?.en?.name}`"
            class="p-2 text-gray-500 hover:text-red-600 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
            @click.stop="confirmDelete(row)"
          >
            <svg
              class="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
              />
            </svg>
          </button>
        </div>
      </template>
      <template #empty
        ><AdminUiAdminEmptyState
          title="No past Auditors-General yet"
          description="Add the former holders of the office. The public page lists them most recent first."
          action-to="/admin/past-auditors-general/create"
          action-label="Add Past Auditor-General"
      /></template>
    </AdminUiAdminDataTable>

    <p class="mt-4 text-sm text-gray-500 dark:text-gray-400">
      The list is ordered by years in office, most recent first. The figures under "A Legacy of
      Excellence" on the same page are edited in
      <NuxtLink
        v-if="hasModule('content')"
        to="/admin/site-stats"
        class="text-primary hover:underline"
        >Site Statistics</NuxtLink
      ><template v-else>Site Statistics</template>.
    </p>

    <AdminUiAdminConfirmDialog
      v-model="showDeleteDialog"
      title="Delete Past Auditor-General"
      :message="`Remove '${itemToDelete?.translations?.en?.name}' from the Past Auditors-General page?`"
      confirm-text="Delete"
      :loading="deleting"
      @confirm="handleDelete"
    />

    <AdminAuditorGeneralMoveToPastDialog
      v-if="serving"
      v-model="showMoveDialog"
      :name="serving.translations.en?.name || ''"
      :photo="serving.photo"
      :tenure-start="serving.tenureStart"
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
  import { formatTenure } from '~/utils/auditorGeneralTenure'
  definePageMeta({ layout: 'admin' })

  const { items, loading, deleting, meta, error, fetchAll, remove } =
    useAdminCrud<AdminPastAuditorGeneral>('past-auditors-general')
  const { get } = useAdminApi()
  const { hasPermission, hasModule } = useAdminAuth()
  const toast = useToast()

  const columns = [
    { key: 'name', label: 'Name' },
    { key: 'tenure', label: 'Years in office', width: '180px' }
  ]

  // The serving Auditor-General; null while loading or before it is seeded.
  const serving = ref<AdminAuditorGeneralMessage | null>(null)
  // Moving adds a past entry and edits the serving record, so it needs both.
  const canMove = computed(() => hasPermission('create') && hasPermission('update'))
  const canDelete = computed(() => hasPermission('delete'))

  const showMoveDialog = ref(false)
  const movedEntry = ref<AdminPastAuditorGeneral | null>(null)
  const hiddenProfiles = ref(0)

  const showDeleteDialog = ref(false)
  const itemToDelete = ref<AdminPastAuditorGeneral | null>(null)

  function confirmDelete(item: AdminPastAuditorGeneral) {
    itemToDelete.value = item
    showDeleteDialog.value = true
  }

  async function handleDelete() {
    if (!itemToDelete.value) return
    if (await remove(itemToDelete.value.id)) {
      if (movedEntry.value?.id === itemToDelete.value.id) movedEntry.value = null
      showDeleteDialog.value = false
      itemToDelete.value = null
    } else {
      toast.error(error.value || 'Could not delete the entry')
    }
  }

  function fetchData(page = meta.value.page) {
    return fetchAll({ page, perPage: 50 })
  }

  async function loadServing() {
    try {
      serving.value = await get<AdminAuditorGeneralMessage>('auditor-general')
    } catch {
      // Not seeded yet, or unreachable: the list is still fully usable.
      serving.value = null
    }
  }

  async function handleMoved(result: AuditorGeneralHandoverResult) {
    movedEntry.value = result.pastAuditorGeneral
    hiddenProfiles.value = result.managementProfilesHidden
    toast.success('Moved to Past Auditors-General')
    await Promise.all([fetchData(1), loadServing()])
  }

  onMounted(() => {
    fetchData(1)
    loadServing()
  })
</script>
