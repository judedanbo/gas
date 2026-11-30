import type { PastAuditorGeneral } from '~/types'
import { listPastAuditorsGeneral } from '../utils/pastAuditorsGeneral'
import { transformPastAuditorsGeneral } from '../utils/transformPastAuditorsGeneral'
import { getLocaleFromRequest } from '../utils/locale'

/**
 * The list on /about/past-auditors-general, most recent holder first. Managed
 * at /admin/past-auditors-general. Like /api/auditor-general it is not
 * edge-cached: the page that consumes it is, and the response varies by
 * Accept-Language.
 */
export default defineEventHandler(async (event): Promise<PastAuditorGeneral[]> => {
  const locale = getLocaleFromRequest(event)
  return transformPastAuditorsGeneral(await listPastAuditorsGeneral(), locale)
})
