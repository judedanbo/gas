import type { Department } from '~/types'

/**
 * The departments managed at /admin/departments, in display order — the
 * Departmental Profile page. Department text exists in English and, where
 * entered, Akan; every other language shows the English.
 */
export function useDepartments() {
  const { locale } = useI18n()
  return useFetch<Department[]>('/api/departments', {
    query: computed(() => (locale.value === 'ak' ? { locale: 'ak' } : {})),
    default: () => []
  })
}
