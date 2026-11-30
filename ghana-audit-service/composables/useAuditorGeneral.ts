import type { AuditorGeneralMessage, PastAuditorGeneral } from '~/types'

/**
 * Public consumer of the serving Auditor-General (home page section,
 * /about/auditor-general full-message page and the current card on
 * /about/past-auditors-general), edited at /admin/auditor-general.
 *
 * `message` is null when there is nothing to show: the record is unseeded, an
 * admin has switched it off (as a handover does until the successor is
 * entered), or the request failed. There is deliberately no built-in fallback
 * person — the holder of the office changes, and a stale name is worse than a
 * section left out for the length of an outage.
 */
export function useAuditorGeneral() {
  const { data, pending, error } = useFetch<AuditorGeneralMessage | null>('/api/auditor-general', {
    key: 'auditor-general',
    default: () => null
  })

  const message = computed<AuditorGeneralMessage | null>(() => (error.value ? null : data.value))

  return { message, pending, error }
}

/**
 * The list on /about/past-auditors-general, most recent holder first; edited
 * at /admin/past-auditors-general. Empty when the request fails.
 */
export function usePastAuditorsGeneral() {
  const { data, pending, error } = useFetch<PastAuditorGeneral[]>('/api/past-auditors-general', {
    key: 'past-auditors-general',
    default: () => []
  })

  const pastAuditorsGeneral = computed<PastAuditorGeneral[]>(() =>
    error.value ? [] : (data.value ?? [])
  )

  return { pastAuditorsGeneral, pending, error }
}
