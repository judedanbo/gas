import type { H3Event } from 'h3'
import { eq } from 'drizzle-orm'
import { getDatabase, schema } from '../../../database'
import { requirePermission } from '../../../utils/adminHelpers'
import { logAuditAction, createChangesObject, sanitizeForAudit } from '../../../utils/auditLogger'
import { pastAGSchema, validateBody } from '../../../utils/validation'
import { safeError } from '../../../utils/errors'
import {
  findPastAuditorGeneral,
  updatePastAuditorGeneral
} from '../../../utils/pastAuditorsGeneral'

export default defineEventHandler(async (event) => {
  const method = event.method
  const id = Number(getRouterParam(event, 'id'))

  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid ID' })
  }

  if (method === 'GET') return handleGet(event, id)
  if (method === 'PUT') return handleUpdate(event, id)
  if (method === 'DELETE') return handleDelete(event, id)

  throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
})

async function findEntry(id: number) {
  const entry = await findPastAuditorGeneral(id)
  if (!entry) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Not Found',
      message: 'Past Auditor-General not found'
    })
  }
  return entry
}

async function handleGet(event: H3Event, id: number) {
  requirePermission(event, 'read')
  return findEntry(id)
}

async function handleUpdate(event: H3Event, id: number) {
  requirePermission(event, 'update')

  const existing = await findEntry(id)
  const input = validateBody(pastAGSchema, await readBody(event))

  try {
    await getDatabase().transaction((tx) => updatePastAuditorGeneral(tx, id, input))
    const updated = await findEntry(id)

    await logAuditAction(
      event,
      'update',
      'past_auditor_general',
      id,
      createChangesObject(
        sanitizeForAudit(existing as unknown as Record<string, unknown>),
        sanitizeForAudit(updated as unknown as Record<string, unknown>)
      )
    )

    return updated
  } catch (error) {
    throw safeError('admin:past-auditors-general', error)
  }
}

async function handleDelete(event: H3Event, id: number) {
  requirePermission(event, 'delete')

  const existing = await findEntry(id)

  try {
    await getDatabase()
      .update(schema.pastAuditorsGeneral)
      .set({ deletedAt: new Date() })
      .where(eq(schema.pastAuditorsGeneral.id, id))

    await logAuditAction(event, 'delete', 'past_auditor_general', id, {
      before: sanitizeForAudit(existing as unknown as Record<string, unknown>)
    })

    return { success: true, message: 'Past Auditor-General deleted successfully' }
  } catch (error) {
    throw safeError('admin:past-auditors-general', error)
  }
}
