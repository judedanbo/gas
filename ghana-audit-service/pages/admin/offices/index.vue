<template>
  <div>
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
      <div>
        <h1 class="text-2xl font-bold text-gray-900 dark:text-white">Offices</h1>
        <p class="text-gray-600 dark:text-gray-400 mt-1">Manage office locations</p>
      </div>
      <NuxtLink to="/admin/offices/create" class="btn btn-primary inline-flex items-center gap-2">
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M12 4v16m8-8H4"
          />
        </svg>
        Add Office
      </NuxtLink>
    </div>

    <AdminUiAdminSearchFilter
      v-model:search="filters.search"
      search-placeholder="Search offices..."
      :has-active-filters="hasActiveFilters"
      @clear-filters="clearFilters"
    />

    <AdminUiAdminDataTable
      :columns="columns"
      :data="items"
      :loading="loading"
      :meta="meta"
      @page-change="handlePageChange"
      @row-click="(row) => navigateTo(`/admin/offices/${row.id}/edit`)"
    >
      <template #[`cell-translations.en.name`]="{ row }">
        <div class="max-w-xs">
          <p class="font-medium text-gray-900 dark:text-white truncate">
            {{ row.translations?.en?.name || 'Unnamed' }}
          </p>
          <p class="text-xs text-gray-500 truncate">
            {{ joinLines(row.translations?.en?.address) || 'No address' }}
          </p>
          <p v-if="row.isSiteContact" class="mt-1">
            <span
              class="badge badge-success"
              title="The Contact page and the footer show this office's contact details"
              >Shown on Contact page</span
            >
          </p>
        </div>
      </template>
      <template #cell-typeName="{ value }">
        <span class="badge badge-primary">{{ value || 'Unknown' }}</span>
      </template>
      <template #cell-region="{ value }">
        <span class="badge badge-secondary">{{ value }}</span>
      </template>
      <template #cell-contact="{ row }">
        <div class="text-sm text-gray-600 dark:text-gray-400">
          <p v-for="phone in row.phones" :key="phone">{{ phone }}</p>
          <p v-for="email in row.emails" :key="email" class="text-xs break-all">{{ email }}</p>
          <p v-if="!row.phones?.length && !row.emails?.length">-</p>
        </div>
      </template>
      <template #cell-displayOrder="{ value }">
        <span class="text-sm text-gray-600 dark:text-gray-400">{{ value }}</span>
      </template>
      <template #actions="{ row }">
        <div class="flex items-center justify-end gap-2">
          <NuxtLink
            :to="`/admin/offices/${row.id}/edit`"
            aria-label="Edit"
            class="p-2 text-gray-500 hover:text-primary rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
              />
            </svg>
          </NuxtLink>
          <button
            type="button"
            aria-label="Delete"
            class="p-2 text-gray-500 hover:text-red-600 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
            @click.stop="confirmDelete(row)"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
          title="No offices found"
          description="Get started by adding your first office."
          action-to="/admin/offices/create"
          action-label="Add Office"
      /></template>
    </AdminUiAdminDataTable>

    <AdminUiAdminConfirmDialog
      v-model="showDeleteDialog"
      title="Delete Office"
      :message="deleteMessage"
      confirm-text="Delete"
      :loading="deleting"
      @confirm="handleDelete"
    />
  </div>
</template>

<script setup lang="ts">
  import type { AdminOffice } from '~/types/admin'
  import { joinLines } from '~/utils/officeContact'
  definePageMeta({ layout: 'admin' })

  const { items, loading, deleting, meta, fetchAll, remove } = useAdminCrud<AdminOffice>('offices')

  const filters = reactive({ search: '' })
  const hasActiveFilters = computed(() => !!filters.search)
  function clearFilters() {
    filters.search = ''
  }

  const columns = [
    { key: 'translations.en.name', label: 'Office', sortable: true },
    { key: 'typeName', label: 'Type', width: '140px' },
    { key: 'region', label: 'Region', width: '140px' },
    { key: 'contact', label: 'Contact', width: '180px' },
    { key: 'displayOrder', label: 'Order', sortable: true, width: '80px' }
  ]

  const showDeleteDialog = ref(false)
  const itemToDelete = ref<AdminOffice | null>(null)

  const deleteMessage = computed(() => {
    const office = itemToDelete.value
    const question = `Are you sure you want to delete '${office?.translations?.en?.name}'?`
    return office?.isSiteContact
      ? `${question} The Contact page and the footer show this office's contact details; without a Head Office they show the site's built-in details.`
      : question
  })

  function confirmDelete(item: AdminOffice) {
    itemToDelete.value = item
    showDeleteDialog.value = true
  }
  async function handleDelete() {
    if (itemToDelete.value && (await remove(itemToDelete.value.id))) {
      showDeleteDialog.value = false
      itemToDelete.value = null
    }
  }
  function handlePageChange(page: number) {
    fetchData({ page })
  }

  function fetchData(overrides: Record<string, string | number | boolean | undefined> = {}) {
    const params: Record<string, string | number | boolean | undefined> = {
      page: meta.value.page,
      perPage: 20,
      ...overrides
    }
    if (filters.search) params.search = filters.search
    fetchAll(params)
  }

  watch(filters, () => fetchData({ page: 1 }), { deep: true })
  onMounted(() => fetchData())
</script>
