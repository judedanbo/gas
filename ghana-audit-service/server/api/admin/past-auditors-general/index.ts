/**
 * Admin API for the Past Auditors-General list shown on
 * /about/past-auditors-general. The serving Auditor-General is a separate
 * record (/api/admin/auditor-general), moved here on a handover by
 * /api/admin/auditor-general/move-to-past.
 */
import type { H3Event } from 'h3'
import { getDatabase } from '../../../database'
import {
  requirePermission,
  parsePagination,
  buildPaginationMeta
} from '../../../utils/adminHelpers'
import { logAuditAction, sanitizeForAudit } from '../../../utils/auditLogger'
import { pastAGSchema, validateBody } from '../../../utils/validation'
import { safeError } from '../../../utils/errors'
import {
  countPastAuditorsGeneral,
  findPastAuditorGeneral,
  insertPastAuditorGeneral,
  listPastAuditorsGeneral
} from '../../../utils/pastAuditorsGeneral'

export default defineEventHandler(async (event) => {
  const method = event.method

  if (method === 'GET') return handleList(event)
  if (method === 'POST') return handleCreate(event)

  throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
})

async function handleList(event: H3Event) {
  requirePermission(event, 'read')

  const { page, perPage, offset } = parsePagination(getQuery(event) as Record<string, unknown>)

  try {
    const [total, data] = await Promise.all([
      countPastAuditorsGeneral(),
      listPastAuditorsGeneral({ limit: perPage, offset })
    ])
    return { data, meta: buildPaginationMeta(total, page, perPage) }
  } catch (error) {
    throw safeError('admin:past-auditors-general', error)
  }
}

async function handleCreate(event: H3Event) {
  requirePermission(event, 'create')

  const input = validateBody(pastAGSchema, await readBody(event))

  try {
    const id = await getDatabase().transaction((tx) => insertPastAuditorGeneral(tx, input))
    const created = await findPastAuditorGeneral(id)

    await logAuditAction(event, 'create', 'past_auditor_general', id, {
      after: sanitizeForAudit(created as unknown as Record<string, unknown>)
    })

    return created
  } catch (error) {
    throw safeError('admin:past-auditors-general', error)
  }
}
